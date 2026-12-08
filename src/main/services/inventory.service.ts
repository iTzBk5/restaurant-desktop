import type {
  IngredientInput,
  InventoryCatalog,
  StockMovementReason,
  StockMovementRecord,
  IngredientRecord
} from '../../shared/api'
import { AuthService } from '../auth/auth.service'
import { AppError } from '../errors/app-error'
import type { Prisma, PrismaClient } from '../generated/prisma/client'
import { calculateStockBalance, StockBalanceError } from './financial-math'

const movementInclude = {
  ingredient: { select: { id: true, name: true, baseUnit: true } },
  createdBy: { select: { name: true } }
} satisfies Prisma.StockMovementInclude

export class InventoryService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly auth: AuthService
  ) {}

  async getCatalog(input: { search?: string } = {}): Promise<InventoryCatalog> {
    this.auth.requirePermission('inventory')
    const query = input.search?.trim().toLowerCase() ?? ''
    const [allItems, movements] = await Promise.all([
      this.prisma.ingredient.findMany({ orderBy: [{ isActive: 'desc' }, { name: 'asc' }] }),
      this.prisma.stockMovement.findMany({
        include: movementInclude,
        orderBy: { createdAt: 'desc' },
        take: 100
      })
    ])
    const active = allItems.filter((item) => item.isActive)
    const items = query
      ? allItems.filter((item) => item.name.toLowerCase().includes(query))
      : allItems
    return {
      items: items.map(toIngredient),
      recentMovements: movements
        .filter((movement) => !query || movement.ingredient.name.toLowerCase().includes(query))
        .map(toMovement),
      lowStockCount: active.filter((item) => item.stockQuantityBase <= item.minimumStockBase).length
    }
  }

  async saveIngredient(input: IngredientInput): Promise<IngredientRecord> {
    const actor = this.auth.requireRole(['ADMIN', 'MANAGER'])
    const name = input.name.trim()
    const baseUnit = input.baseUnit.trim()
    try {
      const ingredient = await this.prisma.$transaction(async (tx) => {
        const duplicate = await tx.ingredient.findFirst({ where: { name: { equals: name } } })
        if (duplicate && duplicate.id !== input.id)
          throw new AppError('INGREDIENT_NAME_TAKEN', 'An inventory item already uses that name.')
        if (input.id) {
          const existing = await tx.ingredient.findUnique({
            where: { id: input.id },
            include: { _count: { select: { movements: true, purchaseItems: true } } }
          })
          if (!existing) throw new AppError('NOT_FOUND', 'Inventory item was not found.')
          if (
            existing.baseUnit !== baseUnit &&
            existing._count.movements + existing._count.purchaseItems > 0
          ) {
            throw new AppError(
              'BASE_UNIT_LOCKED',
              'The base unit cannot change after stock or purchase history exists.'
            )
          }
        }
        const record = input.id
          ? await tx.ingredient.update({
              where: { id: input.id },
              data: { name, baseUnit, minimumStockBase: input.minimumStockBase }
            })
          : await tx.ingredient.create({
              data: { name, baseUnit, minimumStockBase: input.minimumStockBase }
            })
        await tx.auditLog.create({
          data: {
            userId: actor.id,
            action: input.id ? 'INGREDIENT_UPDATED' : 'INGREDIENT_CREATED',
            entityType: 'INGREDIENT',
            entityId: record.id
          }
        })
        return record
      })
      return toIngredient(ingredient)
    } catch (error) {
      if (isMissing(error)) throw new AppError('NOT_FOUND', 'Inventory item was not found.')
      if (isUnique(error))
        throw new AppError('INGREDIENT_NAME_TAKEN', 'An inventory item already uses that name.')
      throw error
    }
  }

  async setActive(input: { id: string; isActive: boolean }): Promise<IngredientRecord> {
    const actor = this.auth.requireRole(['ADMIN', 'MANAGER'])
    try {
      const ingredient = await this.prisma.$transaction(async (tx) => {
        const next = await tx.ingredient.update({
          where: { id: input.id },
          data: { isActive: input.isActive }
        })
        await tx.auditLog.create({
          data: {
            userId: actor.id,
            action: input.isActive ? 'INGREDIENT_ACTIVATED' : 'INGREDIENT_ARCHIVED',
            entityType: 'INGREDIENT',
            entityId: next.id
          }
        })
        return next
      })
      return toIngredient(ingredient)
    } catch (error) {
      if (isMissing(error)) throw new AppError('NOT_FOUND', 'Inventory item was not found.')
      throw error
    }
  }

  async adjust(input: {
    ingredientId: string
    quantityDeltaBase: number
    reason: Exclude<StockMovementReason, 'PURCHASE'>
    note: string
  }): Promise<StockMovementRecord> {
    const actor = this.auth.requireRole(['ADMIN', 'MANAGER'])
    const note = input.note.trim()
    if (note.length < 3)
      throw new AppError('REASON_REQUIRED', 'Enter a reason for the stock adjustment.')
    if (input.quantityDeltaBase === 0)
      throw new AppError('INVALID_QUANTITY', 'Stock adjustment cannot be zero.')
    if (input.reason === 'MANUAL_INCREASE' && input.quantityDeltaBase < 0)
      throw new AppError('INVALID_QUANTITY', 'An increase must add stock.')
    if (['MANUAL_DECREASE', 'WASTE'].includes(input.reason) && input.quantityDeltaBase > 0)
      throw new AppError('INVALID_QUANTITY', 'A decrease or waste entry must remove stock.')
    const movement = await this.prisma.$transaction(async (tx) => {
      const ingredient = await tx.ingredient.findUnique({ where: { id: input.ingredientId } })
      if (!ingredient || !ingredient.isActive)
        throw new AppError('NOT_FOUND', 'Active inventory item was not found.')
      let nextStock: number
      try {
        nextStock = calculateStockBalance(ingredient.stockQuantityBase, input.quantityDeltaBase)
      } catch (error) {
        if (error instanceof StockBalanceError && error.code === 'INSUFFICIENT')
          throw new AppError('INSUFFICIENT_STOCK', 'Stock cannot be reduced below zero.')
        if (error instanceof StockBalanceError && error.code === 'TOO_LARGE')
          throw new AppError('STOCK_TOO_LARGE', 'Stock exceeds the supported limit.')
        throw new AppError('INVALID_QUANTITY', 'Enter a valid whole-unit stock adjustment.')
      }
      await tx.ingredient.update({
        where: { id: ingredient.id },
        data: { stockQuantityBase: nextStock }
      })
      const created = await tx.stockMovement.create({
        data: {
          ingredientId: ingredient.id,
          createdById: actor.id,
          quantityDeltaBase: input.quantityDeltaBase,
          reason: input.reason,
          note
        },
        include: movementInclude
      })
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: 'STOCK_ADJUSTED',
          entityType: 'INGREDIENT',
          entityId: ingredient.id,
          details: JSON.stringify({
            quantityDeltaBase: input.quantityDeltaBase,
            reason: input.reason,
            note
          })
        }
      })
      return created
    })
    return toMovement(movement)
  }
}

function toIngredient(item: {
  id: string
  name: string
  baseUnit: string
  stockQuantityBase: number
  minimumStockBase: number
  isActive: boolean
  updatedAt: Date
}): IngredientRecord {
  return {
    id: item.id,
    name: item.name,
    baseUnit: item.baseUnit,
    stockQuantityBase: item.stockQuantityBase,
    minimumStockBase: item.minimumStockBase,
    isActive: item.isActive,
    lowStock: item.stockQuantityBase <= item.minimumStockBase,
    updatedAt: item.updatedAt.toISOString()
  }
}

function toMovement(
  item: Prisma.StockMovementGetPayload<{ include: typeof movementInclude }>
): StockMovementRecord {
  return {
    id: item.id,
    ingredientId: item.ingredient.id,
    ingredientName: item.ingredient.name,
    baseUnit: item.ingredient.baseUnit,
    quantityDeltaBase: item.quantityDeltaBase,
    reason: item.reason as StockMovementReason,
    referenceType: item.referenceType,
    referenceId: item.referenceId,
    note: item.note,
    createdAt: item.createdAt.toISOString(),
    createdByName: item.createdBy.name
  }
}

function isMissing(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025'
}
function isUnique(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'
}
