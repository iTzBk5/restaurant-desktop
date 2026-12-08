import type { RestaurantTableInput, RestaurantTableRecord } from '../../shared/api'
import { AuthService } from '../auth/auth.service'
import { AppError } from '../errors/app-error'
import type { Prisma, PrismaClient } from '../generated/prisma/client'

const tableInclude = {
  orders: {
    where: { status: 'OPEN', type: 'DINE_IN' },
    select: { id: true, orderNumber: true, totalMinor: true },
    orderBy: { createdAt: 'desc' },
    take: 1
  }
} satisfies Prisma.RestaurantTableInclude

export class TablesService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly auth: AuthService
  ) {}

  async list(): Promise<RestaurantTableRecord[]> {
    const user = this.auth.requirePermission('tables')
    const tables = await this.prisma.restaurantTable.findMany({
      where: user.role === 'CASHIER' ? { isActive: true } : undefined,
      include: tableInclude,
      orderBy: [{ sectionName: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }]
    })
    return tables.map((table) => ({
      id: table.id,
      name: table.name,
      capacity: table.capacity,
      sectionName: table.sectionName,
      sortOrder: table.sortOrder,
      isActive: table.isActive,
      activeOrder: table.orders[0] ?? null
    }))
  }

  async save(input: RestaurantTableInput): Promise<RestaurantTableRecord> {
    const actor = this.auth.requireRole(['ADMIN', 'MANAGER'])
    const name = input.name.trim()
    const sectionName = input.sectionName?.trim() || null
    try {
      return await this.prisma.$transaction(async (tx) => {
        const data = {
          name,
          capacity: input.capacity,
          sectionName,
          sortOrder: input.sortOrder,
          isActive: input.isActive
        }
        const table = input.id
          ? await tx.restaurantTable.update({
              where: { id: input.id },
              data,
              include: tableInclude
            })
          : await tx.restaurantTable.create({ data, include: tableInclude })
        if (!input.isActive && table.orders.length) {
          throw new AppError(
            'TABLE_HAS_OPEN_ORDER',
            'This table has an open order. Close it before archiving the table.'
          )
        }
        await tx.auditLog.create({
          data: {
            userId: actor.id,
            action: input.id ? 'TABLE_UPDATED' : 'TABLE_CREATED',
            entityType: 'TABLE',
            entityId: table.id
          }
        })
        return toTable(table)
      })
    } catch (error) {
      if (isUniqueConstraint(error))
        throw new AppError('DUPLICATE_TABLE', 'That table name is already in use.')
      if (isMissingRecord(error)) throw new AppError('NOT_FOUND', 'Table was not found.')
      throw error
    }
  }

  async setActive(input: { id: string; isActive: boolean }): Promise<RestaurantTableRecord> {
    const actor = this.auth.requireRole(['ADMIN', 'MANAGER'])
    try {
      return await this.prisma.$transaction(async (tx) => {
        const table = await tx.restaurantTable.update({
          where: { id: input.id },
          data: { isActive: input.isActive },
          include: tableInclude
        })
        if (!input.isActive && table.orders.length) {
          throw new AppError(
            'TABLE_HAS_OPEN_ORDER',
            'This table has an open order. Close it before archiving the table.'
          )
        }
        await tx.auditLog.create({
          data: {
            userId: actor.id,
            action: input.isActive ? 'TABLE_ACTIVATED' : 'TABLE_ARCHIVED',
            entityType: 'TABLE',
            entityId: table.id
          }
        })
        return toTable(table)
      })
    } catch (error) {
      if (isMissingRecord(error)) throw new AppError('NOT_FOUND', 'Table was not found.')
      throw error
    }
  }
}

function toTable(
  table: Prisma.RestaurantTableGetPayload<{ include: typeof tableInclude }>
): RestaurantTableRecord {
  return {
    id: table.id,
    name: table.name,
    capacity: table.capacity,
    sectionName: table.sectionName,
    sortOrder: table.sortOrder,
    isActive: table.isActive,
    activeOrder: table.orders[0] ?? null
  }
}

function isUniqueConstraint(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'
}

function isMissingRecord(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025'
}
