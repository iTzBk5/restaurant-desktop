import type { PaymentStatus } from '../../shared/api'

export interface PaymentLine {
  amountMinor: number
  refunds: readonly { amountMinor: number }[]
}

export interface PaymentTotals {
  paidMinor: number
  refundedMinor: number
  netPaidMinor: number
  dueMinor: number
}

export function calculatePaymentTotals(
  totalMinor: number,
  payments: readonly PaymentLine[]
): PaymentTotals {
  assertMoney(totalMinor)
  let paidMinor = 0
  let refundedMinor = 0
  for (const payment of payments) {
    assertMoney(payment.amountMinor)
    paidMinor = safeAdd(paidMinor, payment.amountMinor)
    for (const refund of payment.refunds) {
      assertMoney(refund.amountMinor)
      refundedMinor = safeAdd(refundedMinor, refund.amountMinor)
    }
  }
  if (refundedMinor > paidMinor) throw new RangeError('Refund total cannot exceed payments.')
  const netPaidMinor = paidMinor - refundedMinor
  return { paidMinor, refundedMinor, netPaidMinor, dueMinor: totalMinor - netPaidMinor }
}

export function getPaymentStatus(totals: PaymentTotals): PaymentStatus {
  if (totals.refundedMinor > 0) {
    return totals.refundedMinor >= totals.paidMinor ? 'REFUNDED' : 'PARTIALLY_REFUNDED'
  }
  if (totals.paidMinor === 0) return 'UNPAID'
  return totals.dueMinor <= 0 ? 'PAID' : 'PARTIALLY_PAID'
}

export function calculateExpectedCash(
  openingCashMinor: number,
  cashSalesMinor: number,
  cashRefundsMinor: number,
  additionsMinor: number,
  withdrawalsMinor: number
): number {
  for (const amount of [
    openingCashMinor,
    cashSalesMinor,
    cashRefundsMinor,
    additionsMinor,
    withdrawalsMinor
  ]) {
    assertMoney(amount)
  }
  const expected =
    openingCashMinor + cashSalesMinor - cashRefundsMinor + additionsMinor - withdrawalsMinor
  if (!Number.isSafeInteger(expected) || Math.abs(expected) > 2_000_000_000) {
    throw new RangeError('Expected drawer cash is outside the supported range.')
  }
  return expected
}

export type StockBalanceErrorCode = 'INVALID' | 'INSUFFICIENT' | 'TOO_LARGE'

export class StockBalanceError extends RangeError {
  readonly code: StockBalanceErrorCode

  constructor(code: StockBalanceErrorCode) {
    super(code)
    this.code = code
  }
}

export function calculateStockBalance(currentBase: number, deltaBase: number): number {
  if (
    !Number.isSafeInteger(currentBase) ||
    currentBase < 0 ||
    !Number.isSafeInteger(deltaBase) ||
    deltaBase === 0
  ) {
    throw new StockBalanceError('INVALID')
  }
  const next = currentBase + deltaBase
  if (next < 0) throw new StockBalanceError('INSUFFICIENT')
  if (!Number.isSafeInteger(next) || next > 2_000_000_000) throw new StockBalanceError('TOO_LARGE')
  return next
}

export function calculatePurchaseLineTotal(quantityBase: number, unitCostMinor: number): number {
  if (
    !Number.isSafeInteger(quantityBase) ||
    quantityBase < 1 ||
    !Number.isSafeInteger(unitCostMinor) ||
    unitCostMinor < 0
  ) {
    throw new RangeError('Purchase quantity and unit cost must be valid non-negative integers.')
  }
  const total = quantityBase * unitCostMinor
  if (!Number.isSafeInteger(total) || total > 2_000_000_000)
    throw new RangeError('Purchase line total is too large.')
  return total
}

function assertMoney(value: number): void {
  if (!Number.isSafeInteger(value) || value < 0)
    throw new RangeError('Money values must be non-negative safe integers.')
}

function safeAdd(left: number, right: number): number {
  const value = left + right
  if (!Number.isSafeInteger(value)) throw new RangeError('Total exceeds safe integer precision.')
  return value
}
