import test from 'node:test'
import assert from 'node:assert/strict'
import {
  calculateExpectedCash,
  calculatePaymentTotals,
  calculatePurchaseLineTotal,
  calculateStockBalance,
  getPaymentStatus,
  StockBalanceError
} from '../../src/main/services/financial-math.ts'

test('partial payments and refunds produce an exact centime balance', () => {
  const totals = calculatePaymentTotals(12_500, [
    { amountMinor: 5_000, refunds: [] },
    { amountMinor: 4_000, refunds: [{ amountMinor: 1_000 }] }
  ])
  assert.deepEqual(totals, {
    paidMinor: 9_000,
    refundedMinor: 1_000,
    netPaidMinor: 8_000,
    dueMinor: 4_500
  })
  assert.equal(getPaymentStatus(totals), 'PARTIALLY_REFUNDED')
})

test('fully refunded, paid, partial, and unpaid states are distinct', () => {
  assert.equal(getPaymentStatus(calculatePaymentTotals(2_000, [])), 'UNPAID')
  assert.equal(
    getPaymentStatus(calculatePaymentTotals(2_000, [{ amountMinor: 500, refunds: [] }])),
    'PARTIALLY_PAID'
  )
  assert.equal(
    getPaymentStatus(calculatePaymentTotals(2_000, [{ amountMinor: 2_000, refunds: [] }])),
    'PAID'
  )
  assert.equal(
    getPaymentStatus(
      calculatePaymentTotals(2_000, [{ amountMinor: 2_000, refunds: [{ amountMinor: 2_000 }] }])
    ),
    'REFUNDED'
  )
})

test('refund totals cannot exceed successful payments', () => {
  assert.throws(
    () => calculatePaymentTotals(1_000, [{ amountMinor: 400, refunds: [{ amountMinor: 401 }] }]),
    RangeError
  )
})

test('cash session expected balance includes sales, refunds, additions, and withdrawals', () => {
  assert.equal(calculateExpectedCash(5_000, 12_000, 2_500, 700, 1_200), 14_000)
  assert.equal(calculateExpectedCash(0, 0, 1_500, 0, 0), -1_500)
})

test('stock adjustment rejects below-zero and over-limit balances', () => {
  assert.equal(calculateStockBalance(15, -5), 10)
  assert.throws(
    () => calculateStockBalance(4, -5),
    (error) => error instanceof StockBalanceError && error.code === 'INSUFFICIENT'
  )
  assert.throws(
    () => calculateStockBalance(2_000_000_000, 1),
    (error) => error instanceof StockBalanceError && error.code === 'TOO_LARGE'
  )
})

test('purchase line multiplication remains exact and rejects overflow', () => {
  assert.equal(calculatePurchaseLineTotal(3, 125), 375)
  assert.throws(() => calculatePurchaseLineTotal(2_000_000_000, 2_000_000_000), RangeError)
})
