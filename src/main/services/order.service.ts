import type { OrderRecord, OrderType, OrderWriteInput } from '../../shared/api'
import { AuthService } from '../auth/auth.service'
import { AppError } from '../errors/app-error'
import type { Prisma, PrismaClient } from '../generated/prisma/client'
import { calculatePaymentTotals, getPaymentStatus } from './financial-math'

const orderInclude = {
  table: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true } },
  items: {
    orderBy: { createdAt: 'asc' },
    include: { modifiers: { orderBy: { id: 'asc' } } }
  },
  payments: {
    include: { user: { select: { name: true } }, refunds: true },
    orderBy: { createdAt: 'asc' }
  }
} satisfies Prisma.OrderInclude

const itemForPricing = {
  category: { select: { isActive: true } },
  modifierGroups: {
    where: { modifierGroup: { isActive: true } },
    include: {
      modifierGroup: {
        include: { options: { where: { isActive: true } } }
      }
    }
  }
} satisfies Prisma.MenuItemInclude

type OrderEntity = Prisma.OrderGetPayload<{ include: typeof orderInclude }>
type PreparedModifier = {
  modifierOptionId: string | null
  nameSnapshot: string
  extraPriceMinor: number
  quantity: number
}
type PreparedItem = {
  menuItemId: string | null
  nameSnapshot: string
  unitPriceMinor: number
  quantity: number
  lineTotalMinor: number
  notes: string | null
  modifiers: PreparedModifier[]
}

export class OrderService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly auth: AuthService
  ) {}

  async list(input: { search?: string } = {}): Promise<OrderRecord[]> {
    this.auth.requirePermission('orders')
    const search = input.search?.trim()
    const orders = await this.prisma.order.findMany({
      where: search
        ? {
            OR: [
              { orderNumber: { contains: search } },
              { customerName: { contains: search } },
              { table: { name: { contains: search } } }
            ]
          }
        : undefined,
      include: orderInclude,
      orderBy: { createdAt: 'desc' },
      take: 100
    })
    return orders.map(toOrderRecord)
  }

  async get(input: { id: string }): Promise<OrderRecord> {
    this.auth.requirePermission('orders')
    const order = await this.prisma.order.findUnique({
      where: { id: input.id },
      include: orderInclude
    })
    if (!order) throw new AppError('NOT_FOUND', 'Order was not found.')
    return toOrderRecord(order)
  }

  async save(input: OrderWriteInput): Promise<OrderRecord> {
    const actor = this.auth.requirePermission('pos')
    if (!input.items.length)
      throw new AppError('EMPTY_ORDER', 'Add at least one item before saving.')
    if (input.items.length > 100)
      throw new AppError('ORDER_TOO_LARGE', 'An order can contain up to 100 lines.')
    if (input.discountMinor > 0 && actor.role === 'CASHIER') {
      throw new AppError('DISCOUNT_FORBIDDEN', 'A manager or administrator must apply a discount.')
    }
    if (input.type === 'DINE_IN' && !input.tableId) {
      throw new AppError('TABLE_REQUIRED', 'Choose a table for a dine-in order.')
    }
    if (input.type !== 'DINE_IN' && input.tableId) {
      throw new AppError('TABLE_NOT_ALLOWED', 'Only dine-in orders can be assigned to a table.')
    }
    if (input.type === 'DELIVERY' && !input.deliveryAddress?.trim()) {
      throw new AppError('ADDRESS_REQUIRED', 'Enter a delivery address.')
    }

    return this.prisma.$transaction(async (tx) => {
      let existing: OrderEntity | null = null
      if (input.id) {
        existing = await tx.order.findUnique({ where: { id: input.id }, include: orderInclude })
        if (!existing) throw new AppError('NOT_FOUND', 'Order was not found.')
        if (existing.status !== 'OPEN')
          throw new AppError('ORDER_LOCKED', 'Only open orders can be edited.')
        if (existing.payments.length > 0)
          throw new AppError('ORDER_HAS_PAYMENTS', 'Orders with payment history cannot be edited.')
        if (actor.role === 'CASHIER' && existing.createdById !== actor.id) {
          throw new AppError('FORBIDDEN', 'Cashiers can only edit their own open orders.')
        }
      }

      if (input.tableId) {
        const table = await tx.restaurantTable.findUnique({ where: { id: input.tableId } })
        if (!table?.isActive) throw new AppError('TABLE_UNAVAILABLE', 'Choose an active table.')
        const activeOrder = await tx.order.findFirst({
          where: {
            type: 'DINE_IN',
            tableId: input.tableId,
            status: 'OPEN',
            ...(input.id ? { id: { not: input.id } } : {})
          },
          select: { id: true }
        })
        if (activeOrder)
          throw new AppError('TABLE_OCCUPIED', 'That table already has an open order.')
      }

      const existingItems = new Map(existing?.items.map((item) => [item.id, item]) ?? [])
      const preparedItems: PreparedItem[] = []
      for (const item of input.items) {
        const previous = item.orderItemId ? existingItems.get(item.orderItemId) : undefined
        if (item.orderItemId && !previous) {
          throw new AppError('INVALID_ORDER_ITEM', 'An order line does not belong to this order.')
        }
        if (previous) {
          if (previous.menuItemId && previous.menuItemId !== item.menuItemId) {
            throw new AppError(
              'INVALID_ORDER_ITEM',
              'An order line cannot be changed to another menu item.'
            )
          }
          const modifiers: PreparedModifier[] = previous.modifiers.map((modifier) => ({
            modifierOptionId: modifier.modifierOptionId,
            nameSnapshot: modifier.nameSnapshot,
            extraPriceMinor: modifier.extraPriceMinor,
            quantity: modifier.quantity
          }))
          preparedItems.push({
            menuItemId: previous.menuItemId,
            nameSnapshot: previous.nameSnapshot,
            unitPriceMinor: previous.unitPriceMinor,
            quantity: item.quantity,
            lineTotalMinor: calculateLine(previous.unitPriceMinor, modifiers, item.quantity),
            notes: cleanOptional(item.notes),
            modifiers
          })
          existingItems.delete(previous.id)
        } else {
          if (item.orderItemId)
            throw new AppError('INVALID_ORDER_ITEM', 'An order line is invalid.')
          preparedItems.push(await this.prepareNewItem(tx, item))
        }
      }

      const subtotalMinor = preparedItems.reduce(
        (sum, item) => safeAdd(sum, item.lineTotalMinor),
        0
      )
      if (input.discountMinor > subtotalMinor) {
        throw new AppError('DISCOUNT_TOO_LARGE', 'The discount cannot exceed the order subtotal.')
      }
      const totalMinor = subtotalMinor - input.discountMinor
      const now = new Date()
      let orderId: string
      let orderNumber: string

      if (existing) {
        orderId = existing.id
        orderNumber = existing.orderNumber
        await tx.orderItem.deleteMany({ where: { orderId } })
        await tx.order.update({
          where: { id: orderId },
          data: {
            type: input.type,
            tableId: input.tableId ?? null,
            subtotalMinor,
            discountMinor: input.discountMinor,
            taxMinor: 0,
            totalMinor,
            customerName: cleanOptional(input.customerName),
            customerPhone: cleanOptional(input.customerPhone),
            deliveryAddress: cleanOptional(input.deliveryAddress),
            notes: cleanOptional(input.notes)
          }
        })
        await createOrderItems(tx, orderId, preparedItems)
        await tx.auditLog.create({
          data: {
            userId: actor.id,
            action: 'ORDER_UPDATED',
            entityType: 'ORDER',
            entityId: orderId,
            details: JSON.stringify({ orderNumber })
          }
        })
      } else {
        orderNumber = await nextOrderNumber(tx, now)
        const order = await tx.order.create({
          data: {
            orderNumber,
            type: input.type,
            tableId: input.tableId ?? null,
            createdById: actor.id,
            status: 'OPEN',
            subtotalMinor,
            discountMinor: input.discountMinor,
            taxMinor: 0,
            totalMinor,
            customerName: cleanOptional(input.customerName),
            customerPhone: cleanOptional(input.customerPhone),
            deliveryAddress: cleanOptional(input.deliveryAddress),
            notes: cleanOptional(input.notes)
          }
        })
        orderId = order.id
        await createOrderItems(tx, orderId, preparedItems)
        await tx.auditLog.create({
          data: {
            userId: actor.id,
            action: 'ORDER_CREATED',
            entityType: 'ORDER',
            entityId: orderId,
            details: JSON.stringify({ orderNumber })
          }
        })
      }

      const saved = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: orderInclude
      })
      return toOrderRecord(saved)
    })
  }

  private async prepareNewItem(
    tx: Prisma.TransactionClient,
    input: OrderWriteInput['items'][number]
  ): Promise<PreparedItem> {
    const item = await tx.menuItem.findUnique({
      where: { id: input.menuItemId },
      include: itemForPricing
    })
    if (!item || !item.isActive || !item.isAvailable || !item.category.isActive) {
      throw new AppError(
        'ITEM_UNAVAILABLE',
        'One of the selected menu items is no longer available.'
      )
    }
    if (new Set(input.modifierOptionIds).size !== input.modifierOptionIds.length) {
      throw new AppError('INVALID_MODIFIERS', 'A modifier can only be selected once.')
    }

    const selectedOptions = new Map<
      string,
      (typeof item.modifierGroups)[number]['modifierGroup']['options'][number]
    >()
    for (const link of item.modifierGroups) {
      const group = link.modifierGroup
      const selected = input.modifierOptionIds
        .map((id) => group.options.find((option) => option.id === id))
        .filter((option): option is (typeof group.options)[number] => Boolean(option))
      const min = group.isRequired ? Math.max(group.minSelections, 1) : group.minSelections
      if (selected.length < min || selected.length > group.maxSelections) {
        throw new AppError(
          'INVALID_MODIFIERS',
          `Choose ${min === group.maxSelections ? min : `between ${min} and ${group.maxSelections}`} option(s) for ${group.name}.`
        )
      }
      selected.forEach((option) => selectedOptions.set(option.id, option))
    }
    if (selectedOptions.size !== input.modifierOptionIds.length) {
      throw new AppError('INVALID_MODIFIERS', 'A selected modifier is not available for this item.')
    }

    const modifiers = [...selectedOptions.values()].map((option) => ({
      modifierOptionId: option.id,
      nameSnapshot: option.name,
      extraPriceMinor: option.extraPriceMinor,
      quantity: 1
    }))
    return {
      menuItemId: item.id,
      nameSnapshot: item.name,
      unitPriceMinor: item.priceMinor,
      quantity: input.quantity,
      lineTotalMinor: calculateLine(item.priceMinor, modifiers, input.quantity),
      notes: cleanOptional(input.notes),
      modifiers
    }
  }
}

async function createOrderItems(
  tx: Prisma.TransactionClient,
  orderId: string,
  items: PreparedItem[]
): Promise<void> {
  for (const item of items) {
    await tx.orderItem.create({
      data: {
        orderId,
        menuItemId: item.menuItemId,
        nameSnapshot: item.nameSnapshot,
        unitPriceMinor: item.unitPriceMinor,
        quantity: item.quantity,
        lineTotalMinor: item.lineTotalMinor,
        notes: item.notes,
        modifiers: { create: item.modifiers }
      }
    })
  }
}

async function nextOrderNumber(tx: Prisma.TransactionClient, now: Date): Promise<string> {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  const count = await tx.order.count({ where: { createdAt: { gte: start, lt: end } } })
  const date = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
  return `R-${date}-${String(count + 1).padStart(4, '0')}`
}

function calculateLine(
  unitPriceMinor: number,
  modifiers: PreparedModifier[],
  quantity: number
): number {
  const modifierPrice = modifiers.reduce(
    (sum, modifier) => safeAdd(sum, modifier.extraPriceMinor * modifier.quantity),
    0
  )
  return safeMultiply(safeAdd(unitPriceMinor, modifierPrice), quantity)
}

function safeAdd(left: number, right: number): number {
  const value = left + right
  if (!Number.isSafeInteger(value) || value > 2_000_000_000) {
    throw new AppError('TOTAL_TOO_LARGE', 'The order total exceeds the supported limit.')
  }
  return value
}

function safeMultiply(left: number, right: number): number {
  const value = left * right
  if (!Number.isSafeInteger(value) || value > 2_000_000_000) {
    throw new AppError('TOTAL_TOO_LARGE', 'The order total exceeds the supported limit.')
  }
  return value
}

function cleanOptional(value: string | undefined): string | null {
  const clean = value?.trim()
  return clean ? clean : null
}

function toOrderRecord(order: OrderEntity): OrderRecord {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    type: order.type as OrderType,
    tableId: order.tableId,
    tableName: order.table?.name ?? null,
    createdById: order.createdById,
    createdByName: order.createdBy.name,
    status: order.status,
    subtotalMinor: order.subtotalMinor,
    discountMinor: order.discountMinor,
    taxMinor: order.taxMinor,
    totalMinor: order.totalMinor,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    deliveryAddress: order.deliveryAddress,
    notes: order.notes,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    items: order.items.map((item) => ({
      id: item.id,
      menuItemId: item.menuItemId,
      nameSnapshot: item.nameSnapshot,
      unitPriceMinor: item.unitPriceMinor,
      quantity: item.quantity,
      lineTotalMinor: item.lineTotalMinor,
      notes: item.notes,
      modifiers: item.modifiers.map((modifier) => ({
        id: modifier.id,
        modifierOptionId: modifier.modifierOptionId,
        nameSnapshot: modifier.nameSnapshot,
        extraPriceMinor: modifier.extraPriceMinor,
        quantity: modifier.quantity
      }))
    })),
    payment: summarizePayment(order)
  }
}

function summarizePayment(order: OrderEntity): OrderRecord['payment'] {
  const payments = order.payments.map((payment) => ({
    id: payment.id,
    method: payment.method as OrderRecord['payment']['payments'][number]['method'],
    amountMinor: payment.amountMinor,
    tenderedMinor: payment.tenderedMinor,
    changeMinor: payment.changeMinor,
    refundedMinor: payment.refunds.reduce((sum, refund) => sum + refund.amountMinor, 0),
    reference: payment.reference,
    createdAt: payment.createdAt.toISOString(),
    userName: payment.user.name
  }))
  const totals = calculatePaymentTotals(
    order.totalMinor,
    payments.map((payment) => ({
      amountMinor: payment.amountMinor,
      refunds: [{ amountMinor: payment.refundedMinor }]
    }))
  )
  return {
    status: getPaymentStatus(totals),
    paidMinor: totals.paidMinor,
    refundedMinor: totals.refundedMinor,
    dueMinor: Math.max(0, totals.dueMinor),
    payments
  }
}
