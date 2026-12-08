import type {
  DashboardOverview,
  PaymentMethod,
  ReportDateRange,
  SalesReport,
  StockMovementReason
} from '../../shared/api'
import { AuthService } from '../auth/auth.service'
import { AppError } from '../errors/app-error'
import type { PrismaClient } from '../generated/prisma/client'
import { businessDateBounds, businessDateString, businessTimeZone } from '../utils/business-date'

export class ReportsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly auth: AuthService
  ) {}

  async dashboard(): Promise<DashboardOverview> {
    this.auth.requirePermission('dashboard')
    const date = businessDateString(new Date())
    const bounds = businessDateBounds(date, date)
    const [completed, openOrders, activities] = await Promise.all([
      this.prisma.order.findMany({
        where: { status: 'COMPLETED', completedAt: { gte: bounds.from, lt: bounds.toExclusive } },
        include: { items: true }
      }),
      this.prisma.order.findMany({
        where: { status: 'OPEN' },
        select: {
          totalMinor: true,
          payments: { select: { amountMinor: true, refunds: { select: { amountMinor: true } } } }
        }
      }),
      this.prisma.auditLog.findMany({
        take: 8,
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { name: true } } }
      })
    ])
    const completedRevenue = completed.reduce((sum, order) => sum + order.totalMinor, 0)
    const lowStockItems = await this.prisma.ingredient.findMany({
      where: { isActive: true },
      select: { stockQuantityBase: true, minimumStockBase: true }
    })
    const best = new Map<string, { quantity: number; revenueMinor: number }>()
    for (const order of completed)
      for (const item of order.items) {
        const row = best.get(item.nameSnapshot) ?? { quantity: 0, revenueMinor: 0 }
        row.quantity += item.quantity
        row.revenueMinor += item.lineTotalMinor
        best.set(item.nameSnapshot, row)
      }
    let unpaidOrderCount = 0
    let partiallyPaidOrderCount = 0
    for (const order of openOrders) {
      const paid = order.payments.reduce((sum, payment) => sum + payment.amountMinor, 0)
      const refunded = order.payments
        .flatMap((payment) => payment.refunds)
        .reduce((sum, refund) => sum + refund.amountMinor, 0)
      const netPaid = paid - refunded
      if (netPaid <= 0) unpaidOrderCount++
      else if (netPaid < order.totalMinor) partiallyPaidOrderCount++
    }
    return {
      businessDate: date,
      revenueMinor: completedRevenue,
      completedOrderCount: completed.length,
      averageOrderMinor: completed.length ? Math.round(completedRevenue / completed.length) : 0,
      unpaidOrderCount,
      partiallyPaidOrderCount,
      lowStockCount: lowStockItems.filter((item) => item.stockQuantityBase <= item.minimumStockBase)
        .length,
      bestSellingItems: [...best.entries()]
        .map(([name, data]) => ({ name, ...data }))
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 5),
      recentActivity: activities.map((activity) => ({
        action: activity.action,
        entityType: activity.entityType,
        userName: activity.user?.name ?? null,
        createdAt: activity.createdAt.toISOString()
      }))
    }
  }

  async sales(input: ReportDateRange): Promise<SalesReport> {
    this.auth.requirePermission('reports')
    const bounds = businessDateBounds(input.from, input.to)
    if (bounds.toExclusive.getTime() - bounds.from.getTime() > 367 * 24 * 60 * 60 * 1000) {
      throw new AppError('DATE_RANGE_TOO_LARGE', 'Choose a reporting range of one year or less.')
    }
    const [
      orders,
      cancelledOrders,
      payments,
      refunds,
      expenses,
      purchases,
      movements,
      stock,
      sessions
    ] = await Promise.all([
      this.prisma.order.findMany({
        where: { status: 'COMPLETED', completedAt: { gte: bounds.from, lt: bounds.toExclusive } },
        include: {
          items: { include: { menuItem: { include: { category: { select: { name: true } } } } } }
        }
      }),
      this.prisma.order.count({
        where: { status: 'CANCELLED', cancelledAt: { gte: bounds.from, lt: bounds.toExclusive } }
      }),
      this.prisma.payment.findMany({
        where: { createdAt: { gte: bounds.from, lt: bounds.toExclusive } },
        select: { method: true, amountMinor: true }
      }),
      this.prisma.refund.findMany({
        where: { createdAt: { gte: bounds.from, lt: bounds.toExclusive } },
        include: { payment: { select: { method: true } } }
      }),
      this.prisma.expense.findMany({
        where: { date: { gte: bounds.from, lt: bounds.toExclusive } },
        select: { category: true, amountMinor: true }
      }),
      this.prisma.purchase.findMany({
        where: { status: 'RECEIVED', receivedAt: { gte: bounds.from, lt: bounds.toExclusive } },
        select: { totalMinor: true }
      }),
      this.prisma.stockMovement.findMany({
        where: { createdAt: { gte: bounds.from, lt: bounds.toExclusive } },
        include: { ingredient: { select: { name: true, baseUnit: true } } }
      }),
      this.prisma.ingredient.findMany({
        where: { isActive: true },
        orderBy: { name: 'asc' },
        select: { name: true, baseUnit: true, stockQuantityBase: true, minimumStockBase: true }
      }),
      this.prisma.cashSession.findMany({
        where: { status: 'CLOSED', closedAt: { gte: bounds.from, lt: bounds.toExclusive } },
        orderBy: { closedAt: 'desc' },
        select: {
          openedAt: true,
          closedAt: true,
          expectedCashMinor: true,
          closingCashMinor: true,
          differenceMinor: true
        }
      })
    ])

    const paymentMethods = new Map<PaymentMethod, { grossMinor: number; refundedMinor: number }>()
    for (const method of ['CASH', 'CARD', 'OTHER'] as const)
      paymentMethods.set(method, { grossMinor: 0, refundedMinor: 0 })
    for (const payment of payments)
      paymentMethods.get(payment.method as PaymentMethod)!.grossMinor += payment.amountMinor
    for (const refund of refunds)
      paymentMethods.get(refund.payment.method as PaymentMethod)!.refundedMinor +=
        refund.amountMinor
    const paymentsByMethod = [...paymentMethods.entries()].map(([method, data]) => ({
      method,
      ...data,
      netMinor: data.grossMinor - data.refundedMinor
    }))

    const expensesByCategory = new Map<string, number>()
    for (const expense of expenses)
      expensesByCategory.set(
        expense.category,
        (expensesByCategory.get(expense.category) ?? 0) + expense.amountMinor
      )
    const itemSales = new Map<
      string,
      { categoryName: string | null; quantity: number; revenueMinor: number }
    >()
    for (const order of orders)
      for (const line of order.items) {
        const key = `${line.nameSnapshot}\u0000${line.menuItem?.category.name ?? ''}`
        const row = itemSales.get(key) ?? {
          categoryName: line.menuItem?.category.name ?? null,
          quantity: 0,
          revenueMinor: 0
        }
        row.quantity += line.quantity
        row.revenueMinor += line.lineTotalMinor
        itemSales.set(key, row)
      }
    const movementGroups = new Map<
      string,
      {
        reason: StockMovementReason
        ingredientName: string
        baseUnit: string
        quantityDeltaBase: number
        movementCount: number
      }
    >()
    for (const movement of movements) {
      const reason = movement.reason as StockMovementReason
      const key = `${reason}\u0000${movement.ingredient.name}\u0000${movement.ingredient.baseUnit}`
      const row = movementGroups.get(key) ?? {
        reason,
        ingredientName: movement.ingredient.name,
        baseUnit: movement.ingredient.baseUnit,
        quantityDeltaBase: 0,
        movementCount: 0
      }
      row.quantityDeltaBase += movement.quantityDeltaBase
      row.movementCount++
      movementGroups.set(key, row)
    }

    const revenueMinor = orders.reduce((sum, order) => sum + order.totalMinor, 0)
    const grossCollected = payments.reduce((sum, payment) => sum + payment.amountMinor, 0)
    const refundedMinor = refunds.reduce((sum, refund) => sum + refund.amountMinor, 0)
    return {
      from: input.from,
      to: input.to,
      timeZone: businessTimeZone,
      revenueMinor,
      completedOrderCount: orders.length,
      averageOrderMinor: orders.length ? Math.round(revenueMinor / orders.length) : 0,
      discountMinor: orders.reduce((sum, order) => sum + order.discountMinor, 0),
      taxMinor: orders.reduce((sum, order) => sum + order.taxMinor, 0),
      cancelledOrderCount: cancelledOrders,
      collectedMinor: grossCollected - refundedMinor,
      refundedMinor,
      cashCollectedMinor: paymentsByMethod.find((row) => row.method === 'CASH')!.netMinor,
      paymentsByMethod,
      expensesMinor: expenses.reduce((sum, item) => sum + item.amountMinor, 0),
      expensesByCategory: [...expensesByCategory]
        .map(([category, amountMinor]) => ({ category, amountMinor }))
        .sort((a, b) => b.amountMinor - a.amountMinor),
      receivedPurchaseCostMinor: purchases.reduce((sum, purchase) => sum + purchase.totalMinor, 0),
      salesByItem: [...itemSales.entries()]
        .map(([key, item]) => ({ name: key.split('\u0000')[0], ...item }))
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 100),
      stockMovements: [...movementGroups.values()].sort((a, b) =>
        a.ingredientName.localeCompare(b.ingredientName)
      ),
      currentStock: stock.map((item) => ({
        name: item.name,
        baseUnit: item.baseUnit,
        stockQuantityBase: item.stockQuantityBase,
        minimumStockBase: item.minimumStockBase,
        lowStock: item.stockQuantityBase <= item.minimumStockBase
      })),
      closedCashSessions: sessions.map((session) => ({
        openedAt: session.openedAt.toISOString(),
        closedAt: session.closedAt?.toISOString() ?? null,
        expectedCashMinor: session.expectedCashMinor,
        countedCashMinor: session.closingCashMinor,
        differenceMinor: session.differenceMinor
      }))
    }
  }
}
