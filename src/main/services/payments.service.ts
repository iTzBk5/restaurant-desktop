import type { CashSessionRecord, OrderRecord, PaymentMethod } from '../../shared/api'
import type { Prisma, PrismaClient } from '../generated/prisma/client'
import { AuthService } from '../auth/auth.service'
import { AppError } from '../errors/app-error'
import { OrderService } from './order.service'
import { calculateExpectedCash, calculatePaymentTotals } from './financial-math'

const orderInclude = { payments: { include: { refunds: true } } } as const

export class PaymentsService {
  private readonly orders: OrderService

  constructor(
    private readonly prisma: PrismaClient,
    private readonly auth: AuthService
  ) {
    this.orders = new OrderService(prisma, auth)
  }

  async record(input: {
    orderId: string
    method: PaymentMethod
    amountMinor: number
    tenderedMinor?: number
    reference?: string
  }): Promise<OrderRecord> {
    const actor = this.auth.requirePermission('pos')
    await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: input.orderId },
        include: orderInclude
      })
      if (!order) throw new AppError('NOT_FOUND', 'Order was not found.')
      if (order.status !== 'OPEN')
        throw new AppError('ORDER_LOCKED', 'Only open orders can be paid.')
      const due = calculatePaymentTotals(order.totalMinor, order.payments).dueMinor
      if (input.amountMinor > due)
        throw new AppError('OVERPAYMENT', 'Payment cannot exceed the amount due.')
      if (input.method !== 'CASH' && input.tenderedMinor !== undefined)
        throw new AppError(
          'INVALID_TENDER',
          'Only cash payments can include a cash received amount.'
        )
      const tenderedMinor =
        input.method === 'CASH' ? (input.tenderedMinor ?? input.amountMinor) : null
      if (tenderedMinor !== null && tenderedMinor < input.amountMinor)
        throw new AppError(
          'INVALID_TENDER',
          'Cash received cannot be less than the payment amount.'
        )
      const changeMinor = tenderedMinor === null ? 0 : tenderedMinor - input.amountMinor
      await tx.payment.create({
        data: {
          orderId: order.id,
          sessionId: null,
          userId: actor.id,
          method: input.method,
          amountMinor: input.amountMinor,
          tenderedMinor,
          changeMinor,
          reference: clean(input.reference)
        }
      })
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: 'PAYMENT_RECORDED',
          entityType: 'ORDER',
          entityId: order.id,
          details: JSON.stringify({ amountMinor: input.amountMinor, method: input.method })
        }
      })
    })
    return this.orders.get({ id: input.orderId })
  }

  async refund(input: {
    paymentId: string
    amountMinor: number
    reason: string
  }): Promise<OrderRecord> {
    const actor = this.auth.requireRole(['ADMIN', 'MANAGER'])
    const reason = input.reason.trim()
    if (reason.length < 3) throw new AppError('REASON_REQUIRED', 'Enter a refund reason.')
    const orderId = await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { id: input.paymentId },
        include: { refunds: true }
      })
      if (!payment) throw new AppError('NOT_FOUND', 'Payment was not found.')
      const available =
        payment.amountMinor - payment.refunds.reduce((sum, refund) => sum + refund.amountMinor, 0)
      if (input.amountMinor > available)
        throw new AppError('REFUND_TOO_LARGE', 'Refund cannot exceed the remaining payment amount.')
      await tx.refund.create({
        data: {
          paymentId: payment.id,
          sessionId: null,
          userId: actor.id,
          amountMinor: input.amountMinor,
          reason
        }
      })
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: 'PAYMENT_REFUNDED',
          entityType: 'ORDER',
          entityId: payment.orderId,
          details: JSON.stringify({ paymentId: payment.id, amountMinor: input.amountMinor, reason })
        }
      })
      return payment.orderId
    })
    return this.orders.get({ id: orderId })
  }

  async complete(input: { orderId: string }): Promise<OrderRecord> {
    const actor = this.auth.requirePermission('pos')
    await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: input.orderId },
        include: orderInclude
      })
      if (!order) throw new AppError('NOT_FOUND', 'Order was not found.')
      if (order.status !== 'OPEN')
        throw new AppError('ORDER_LOCKED', 'Only open orders can be completed.')
      const balance = calculatePaymentTotals(order.totalMinor, order.payments).dueMinor
      if (balance !== 0)
        throw new AppError(
          'BALANCE_DUE',
          'Record payment for the full balance before completing this order.'
        )
      await tx.order.update({
        where: { id: order.id },
        data: { status: 'COMPLETED', completedAt: new Date() }
      })
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: 'ORDER_COMPLETED',
          entityType: 'ORDER',
          entityId: order.id
        }
      })
    })
    return this.orders.get({ id: input.orderId })
  }

  async cancel(input: { orderId: string; reason: string }): Promise<OrderRecord> {
    const actor = this.auth.requireUser()
    const reason = input.reason.trim()
    if (reason.length < 3) throw new AppError('REASON_REQUIRED', 'Enter a cancellation reason.')
    await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: input.orderId },
        include: orderInclude
      })
      if (!order) throw new AppError('NOT_FOUND', 'Order was not found.')
      if (actor.role === 'CASHIER' && order.createdById !== actor.id)
        throw new AppError('FORBIDDEN', 'Cashiers can only cancel their own orders.')
      if (order.status !== 'OPEN')
        throw new AppError('ORDER_LOCKED', 'Only open orders can be cancelled.')
      const totals = calculatePaymentTotals(order.totalMinor, order.payments)
      if (totals.paidMinor !== totals.refundedMinor)
        throw new AppError(
          'REFUND_REQUIRED',
          'Refund all recorded payments before cancelling this order.'
        )
      await tx.order.update({
        where: { id: order.id },
        data: { status: 'CANCELLED', cancelledAt: new Date(), cancellationReason: reason }
      })
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: 'ORDER_CANCELLED',
          entityType: 'ORDER',
          entityId: order.id,
          details: JSON.stringify({ reason })
        }
      })
    })
    return this.orders.get({ id: input.orderId })
  }

  async current(): Promise<CashSessionRecord | null> {
    this.auth.requirePermission('pos')
    const session = await this.prisma.cashSession.findFirst({
      where: { status: 'OPEN' },
      include: { openedBy: { select: { name: true } } }
    })
    return session ? this.toSession(session.id) : null
  }

  async open(input: { openingCashMinor: number }): Promise<CashSessionRecord> {
    const actor = this.auth.requirePermission('pos')
    const session = await this.prisma.$transaction(async (tx) => {
      if (await tx.cashSession.findFirst({ where: { status: 'OPEN' } }))
        throw new AppError('SESSION_ALREADY_OPEN', 'A cash session is already open.')
      const created = await tx.cashSession.create({
        data: { openedById: actor.id, openingCashMinor: input.openingCashMinor }
      })
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: 'CASH_SESSION_OPENED',
          entityType: 'CASH_SESSION',
          entityId: created.id
        }
      })
      return created
    })
    return this.toSession(session.id)
  }

  async movement(input: {
    type: 'ADDITION' | 'WITHDRAWAL'
    amountMinor: number
    reason: string
  }): Promise<CashSessionRecord> {
    const actor = this.auth.requirePermission('pos')
    const reason = input.reason.trim()
    if (reason.length < 3)
      throw new AppError('REASON_REQUIRED', 'Enter a reason for the cash movement.')
    const sessionId = await this.prisma.$transaction(async (tx) => {
      const session = await requireOpenSession(tx)
      if (input.type === 'WITHDRAWAL') {
        const [drawer, payments, refunds, movements] = await Promise.all([
          tx.cashSession.findUniqueOrThrow({ where: { id: session } }),
          tx.payment.aggregate({
            where: { sessionId: session, method: 'CASH' },
            _sum: { amountMinor: true }
          }),
          tx.refund.aggregate({ where: { sessionId: session }, _sum: { amountMinor: true } }),
          tx.cashMovement.findMany({ where: { sessionId: session } })
        ])
        const expected = calculateExpectedCash(
          drawer.openingCashMinor,
          payments._sum.amountMinor ?? 0,
          refunds._sum.amountMinor ?? 0,
          movements
            .filter((movement) => movement.type === 'ADDITION')
            .reduce((sum, movement) => sum + movement.amountMinor, 0),
          movements
            .filter((movement) => movement.type === 'WITHDRAWAL')
            .reduce((sum, movement) => sum + movement.amountMinor, 0)
        )
        if (input.amountMinor > expected)
          throw new AppError(
            'WITHDRAWAL_TOO_LARGE',
            'The withdrawal cannot exceed the expected cash in the drawer.'
          )
      }
      await tx.cashMovement.create({
        data: {
          sessionId: session,
          userId: actor.id,
          type: input.type,
          amountMinor: input.amountMinor,
          reason
        }
      })
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: `CASH_${input.type}`,
          entityType: 'CASH_SESSION',
          entityId: session,
          details: JSON.stringify({ amountMinor: input.amountMinor, reason })
        }
      })
      return session
    })
    return this.toSession(sessionId)
  }

  async close(input: { closingCashMinor: number }): Promise<CashSessionRecord> {
    const actor = this.auth.requirePermission('pos')
    const sessionId = await this.prisma.$transaction(async (tx) => {
      const session = await tx.cashSession.findFirst({ where: { status: 'OPEN' } })
      if (!session) throw new AppError('NO_OPEN_SESSION', 'Open a cash session first.')
      const [cashPayments, cashRefunds, additions, withdrawals] = await Promise.all([
        tx.payment.aggregate({
          where: { sessionId: session.id, method: 'CASH' },
          _sum: { amountMinor: true }
        }),
        tx.refund.aggregate({ where: { sessionId: session.id }, _sum: { amountMinor: true } }),
        tx.cashMovement.aggregate({
          where: { sessionId: session.id, type: 'ADDITION' },
          _sum: { amountMinor: true }
        }),
        tx.cashMovement.aggregate({
          where: { sessionId: session.id, type: 'WITHDRAWAL' },
          _sum: { amountMinor: true }
        })
      ])
      const expected = calculateExpectedCash(
        session.openingCashMinor,
        cashPayments._sum.amountMinor ?? 0,
        cashRefunds._sum.amountMinor ?? 0,
        additions._sum.amountMinor ?? 0,
        withdrawals._sum.amountMinor ?? 0
      )
      await tx.cashSession.update({
        where: { id: session.id },
        data: {
          status: 'CLOSED',
          closedById: actor.id,
          closedAt: new Date(),
          closingCashMinor: input.closingCashMinor,
          expectedCashMinor: expected,
          differenceMinor: input.closingCashMinor - expected
        }
      })
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: 'CASH_SESSION_CLOSED',
          entityType: 'CASH_SESSION',
          entityId: session.id,
          details: JSON.stringify({ expected, counted: input.closingCashMinor })
        }
      })
      return session.id
    })
    return this.toSession(sessionId)
  }

  private async toSession(id: string): Promise<CashSessionRecord> {
    const session = await this.prisma.cashSession.findUnique({
      where: { id },
      include: {
        openedBy: { select: { name: true } },
        payments: { where: { method: 'CASH' } },
        refunds: true,
        movements: true
      }
    })
    if (!session) throw new AppError('NOT_FOUND', 'Cash session was not found.')
    const expectedCashMinor =
      session.expectedCashMinor ??
      calculateExpectedCash(
        session.openingCashMinor,
        session.payments.reduce((sum, payment) => sum + payment.amountMinor, 0),
        session.refunds.reduce((sum, refund) => sum + refund.amountMinor, 0),
        session.movements
          .filter((movement) => movement.type === 'ADDITION')
          .reduce((sum, movement) => sum + movement.amountMinor, 0),
        session.movements
          .filter((movement) => movement.type === 'WITHDRAWAL')
          .reduce((sum, movement) => sum + movement.amountMinor, 0)
      )
    return {
      id: session.id,
      status: session.status,
      openingCashMinor: session.openingCashMinor,
      expectedCashMinor,
      closingCashMinor: session.closingCashMinor,
      differenceMinor: session.differenceMinor,
      openedAt: session.openedAt.toISOString(),
      openedByName: session.openedBy.name
    }
  }
}

async function requireOpenSession(tx: Prisma.TransactionClient): Promise<string> {
  const session = await tx.cashSession.findFirst({ where: { status: 'OPEN' } })
  if (!session) throw new AppError('NO_OPEN_SESSION', 'Open a cash session before handling cash.')
  return session.id
}

function clean(value?: string): string | null {
  return value?.trim() || null
}
