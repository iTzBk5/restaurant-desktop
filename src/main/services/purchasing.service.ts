import type { PurchaseInput, PurchaseRecord, SupplierInput, SupplierRecord } from '../../shared/api'
import { AuthService } from '../auth/auth.service'
import { AppError } from '../errors/app-error'
import type { Prisma, PrismaClient } from '../generated/prisma/client'
import {
  calculatePurchaseLineTotal,
  calculateStockBalance,
  StockBalanceError
} from './financial-math'

const purchaseInclude = {
  supplier: { select: { id: true, name: true } },
  createdBy: { select: { name: true } },
  items: {
    include: { ingredient: { select: { id: true, name: true, baseUnit: true } } },
    orderBy: { id: 'asc' }
  }
} satisfies Prisma.PurchaseInclude

export class PurchasingService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly auth: AuthService
  ) {}

  async listSuppliers(input: { search?: string } = {}): Promise<SupplierRecord[]> {
    this.auth.requirePermission('purchases')
    const query = input.search?.trim()
    const suppliers = await this.prisma.supplier.findMany({
      where: query ? { name: { contains: query } } : undefined,
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }]
    })
    return suppliers.map(toSupplier)
  }

  async saveSupplier(input: SupplierInput): Promise<SupplierRecord> {
    const actor = this.auth.requireRole(['ADMIN', 'MANAGER'])
    try {
      return await this.prisma.$transaction(async (tx) => {
        const data = {
          name: input.name.trim(),
          phone: clean(input.phone),
          email: clean(input.email),
          address: clean(input.address),
          notes: clean(input.notes)
        }
        const supplier = input.id
          ? await tx.supplier.update({ where: { id: input.id }, data })
          : await tx.supplier.create({ data })
        await tx.auditLog.create({
          data: {
            userId: actor.id,
            action: input.id ? 'SUPPLIER_UPDATED' : 'SUPPLIER_CREATED',
            entityType: 'SUPPLIER',
            entityId: supplier.id
          }
        })
        return toSupplier(supplier)
      })
    } catch (error) {
      if (isMissing(error)) throw new AppError('NOT_FOUND', 'Supplier was not found.')
      throw error
    }
  }

  async setSupplierActive(input: { id: string; isActive: boolean }): Promise<SupplierRecord> {
    const actor = this.auth.requireRole(['ADMIN', 'MANAGER'])
    try {
      const supplier = await this.prisma.$transaction(async (tx) => {
        const record = await tx.supplier.update({
          where: { id: input.id },
          data: { isActive: input.isActive }
        })
        await tx.auditLog.create({
          data: {
            userId: actor.id,
            action: input.isActive ? 'SUPPLIER_ACTIVATED' : 'SUPPLIER_ARCHIVED',
            entityType: 'SUPPLIER',
            entityId: record.id
          }
        })
        return record
      })
      return toSupplier(supplier)
    } catch (error) {
      if (isMissing(error)) throw new AppError('NOT_FOUND', 'Supplier was not found.')
      throw error
    }
  }

  async listPurchases(input: { search?: string } = {}): Promise<PurchaseRecord[]> {
    this.auth.requirePermission('purchases')
    const query = input.search?.trim()
    const records = await this.prisma.purchase.findMany({
      where: query
        ? { OR: [{ supplier: { name: { contains: query } } }, { notes: { contains: query } }] }
        : undefined,
      include: purchaseInclude,
      orderBy: { createdAt: 'desc' },
      take: 200
    })
    return records.map(toPurchase)
  }

  async saveDraft(input: PurchaseInput): Promise<PurchaseRecord> {
    const actor = this.auth.requireRole(['ADMIN', 'MANAGER'])
    if (input.items.length < 1 || input.items.length > 100)
      throw new AppError('INVALID_LINES', 'A purchase must contain between 1 and 100 lines.')
    if (new Set(input.items.map((line) => line.ingredientId)).size !== input.items.length)
      throw new AppError('DUPLICATE_INGREDIENT', 'Add each inventory item only once per purchase.')
    const prepared = input.items.map((line) => {
      let lineTotalMinor: number
      try {
        lineTotalMinor = calculatePurchaseLineTotal(line.quantityBase, line.unitCostMinor)
      } catch {
        throw new AppError(
          'PURCHASE_TOO_LARGE',
          'A purchase line total exceeds the supported limit.'
        )
      }
      return { ...line, lineTotalMinor }
    })
    const totalMinor = prepared.reduce((sum, line) => sum + line.lineTotalMinor, 0)
    if (!Number.isSafeInteger(totalMinor) || totalMinor > 2_000_000_000)
      throw new AppError('PURCHASE_TOO_LARGE', 'Purchase total exceeds the supported limit.')
    const record = await this.prisma.$transaction(async (tx) => {
      if (input.supplierId) {
        const supplier = await tx.supplier.findUnique({ where: { id: input.supplierId } })
        if (!supplier?.isActive)
          throw new AppError('SUPPLIER_UNAVAILABLE', 'Choose an active supplier.')
      }
      for (const line of prepared) {
        const ingredient = await tx.ingredient.findUnique({ where: { id: line.ingredientId } })
        if (!ingredient?.isActive)
          throw new AppError('INGREDIENT_UNAVAILABLE', 'A selected inventory item is unavailable.')
      }
      let purchaseId: string
      if (input.id) {
        const old = await tx.purchase.findUnique({ where: { id: input.id } })
        if (!old) throw new AppError('NOT_FOUND', 'Purchase was not found.')
        if (old.status !== 'DRAFT')
          throw new AppError('PURCHASE_LOCKED', 'Only draft purchases can be edited.')
        purchaseId = old.id
        await tx.purchaseItem.deleteMany({ where: { purchaseId } })
        await tx.purchase.update({
          where: { id: purchaseId },
          data: { supplierId: input.supplierId ?? null, notes: clean(input.notes), totalMinor }
        })
      } else {
        const created = await tx.purchase.create({
          data: {
            supplierId: input.supplierId ?? null,
            createdById: actor.id,
            notes: clean(input.notes),
            totalMinor
          }
        })
        purchaseId = created.id
      }
      for (const line of prepared)
        await tx.purchaseItem.create({
          data: {
            purchaseId,
            ingredientId: line.ingredientId,
            quantityBase: line.quantityBase,
            unitCostMinor: line.unitCostMinor,
            lineTotalMinor: line.lineTotalMinor
          }
        })
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: input.id ? 'PURCHASE_DRAFT_UPDATED' : 'PURCHASE_DRAFT_CREATED',
          entityType: 'PURCHASE',
          entityId: purchaseId
        }
      })
      return tx.purchase.findUniqueOrThrow({ where: { id: purchaseId }, include: purchaseInclude })
    })
    return toPurchase(record)
  }

  async receive(input: { id: string }): Promise<PurchaseRecord> {
    const actor = this.auth.requireRole(['ADMIN', 'MANAGER'])
    const record = await this.prisma.$transaction(async (tx) => {
      const purchase = await tx.purchase.findUnique({
        where: { id: input.id },
        include: purchaseInclude
      })
      if (!purchase) throw new AppError('NOT_FOUND', 'Purchase was not found.')
      if (purchase.status === 'RECEIVED') return purchase
      if (purchase.status !== 'DRAFT')
        throw new AppError('PURCHASE_LOCKED', 'Only draft purchases can be received.')
      if (!purchase.items.length)
        throw new AppError('EMPTY_PURCHASE', 'Add purchase lines before receiving.')
      for (const line of purchase.items) {
        const ingredient = await tx.ingredient.findUnique({ where: { id: line.ingredientId } })
        if (!ingredient)
          throw new AppError('NOT_FOUND', 'An inventory item on this purchase no longer exists.')
        let nextStock: number
        try {
          nextStock = calculateStockBalance(ingredient.stockQuantityBase, line.quantityBase)
        } catch (error) {
          if (error instanceof StockBalanceError && error.code === 'TOO_LARGE')
            throw new AppError(
              'STOCK_TOO_LARGE',
              `Receiving ${ingredient.name} would exceed the supported stock limit.`
            )
          throw new AppError(
            'INVALID_QUANTITY',
            `The purchase quantity for ${ingredient.name} is invalid.`
          )
        }
        await tx.ingredient.update({
          where: { id: ingredient.id },
          data: { stockQuantityBase: nextStock }
        })
        await tx.stockMovement.create({
          data: {
            ingredientId: ingredient.id,
            createdById: actor.id,
            quantityDeltaBase: line.quantityBase,
            reason: 'PURCHASE',
            referenceType: 'PURCHASE',
            referenceId: purchase.id,
            note: `Received purchase ${purchase.id}`
          }
        })
      }
      const received = await tx.purchase.update({
        where: { id: purchase.id },
        data: { status: 'RECEIVED', receivedAt: new Date() },
        include: purchaseInclude
      })
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: 'PURCHASE_RECEIVED',
          entityType: 'PURCHASE',
          entityId: purchase.id,
          details: JSON.stringify({
            totalMinor: purchase.totalMinor,
            lineCount: purchase.items.length
          })
        }
      })
      return received
    })
    return toPurchase(record)
  }

  async cancel(input: { id: string }): Promise<PurchaseRecord> {
    const actor = this.auth.requireRole(['ADMIN', 'MANAGER'])
    const record = await this.prisma.$transaction(async (tx) => {
      const purchase = await tx.purchase.findUnique({ where: { id: input.id } })
      if (!purchase) throw new AppError('NOT_FOUND', 'Purchase was not found.')
      if (purchase.status !== 'DRAFT')
        throw new AppError('PURCHASE_LOCKED', 'Only draft purchases can be cancelled.')
      const cancelled = await tx.purchase.update({
        where: { id: purchase.id },
        data: { status: 'CANCELLED' },
        include: purchaseInclude
      })
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: 'PURCHASE_CANCELLED',
          entityType: 'PURCHASE',
          entityId: purchase.id
        }
      })
      return cancelled
    })
    return toPurchase(record)
  }
}

function toSupplier(item: {
  id: string
  name: string
  phone: string | null
  email: string | null
  address: string | null
  notes: string | null
  isActive: boolean
}): SupplierRecord {
  return {
    id: item.id,
    name: item.name,
    phone: item.phone,
    email: item.email,
    address: item.address,
    notes: item.notes,
    isActive: item.isActive
  }
}

function toPurchase(
  item: Prisma.PurchaseGetPayload<{ include: typeof purchaseInclude }>
): PurchaseRecord {
  return {
    id: item.id,
    supplierId: item.supplier?.id ?? null,
    supplierName: item.supplier?.name ?? null,
    createdByName: item.createdBy.name,
    status: item.status,
    totalMinor: item.totalMinor,
    notes: item.notes,
    createdAt: item.createdAt.toISOString(),
    receivedAt: item.receivedAt?.toISOString() ?? null,
    items: item.items.map((line) => ({
      id: line.id,
      ingredientId: line.ingredient.id,
      ingredientName: line.ingredient.name,
      baseUnit: line.ingredient.baseUnit,
      quantityBase: line.quantityBase,
      unitCostMinor: line.unitCostMinor,
      lineTotalMinor: line.lineTotalMinor
    }))
  }
}

function clean(value?: string): string | null {
  return value?.trim() || null
}
function isMissing(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025'
}
