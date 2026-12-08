import { useCallback, useEffect, useState } from 'react'
import {
  BarChart3,
  CalendarDays,
  CircleDollarSign,
  PackageCheck,
  Printer,
  ShoppingBag
} from 'lucide-react'
import type { ApiResult, ReportDateRange, SalesReport } from '../../../shared/api'
import { formatMoney } from '../utils/money'

function value<T>(result: ApiResult<T>): T {
  if (!result.success) throw new Error(result.error.message)
  return result.data
}
function today(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Algiers',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date())
}
function shiftDate(date: string, delta: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const next = new Date(Date.UTC(y, m - 1, d + delta))
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`
}

export function ReportsPage(): React.JSX.Element {
  const current = today()
  const [from, setFrom] = useState(`${current.slice(0, 7)}-01`)
  const [to, setTo] = useState(current)
  const [report, setReport] = useState<SalesReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const load = useCallback(async (range: ReportDateRange) => {
    setLoading(true)
    try {
      setReport(value(await window.restaurant.reports.sales(range)))
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load report.')
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    const handle = window.setTimeout(() => void load({ from, to }), 100)
    return () => window.clearTimeout(handle)
  }, [from, to, load])
  function preset(kind: 'today' | 'week' | 'month' | 'full-month'): void {
    const date = today()
    if (kind === 'full-month') {
      const [year, month] = date.split('-').map(Number)
      setFrom(`${date.slice(0, 7)}-01`)
      setTo(
        `${date.slice(0, 7)}-${String(new Date(Date.UTC(year, month, 0)).getUTCDate()).padStart(2, '0')}`
      )
      return
    }
    setTo(date)
    if (kind === 'today') setFrom(date)
    else if (kind === 'week') setFrom(shiftDate(date, -6))
    else setFrom(`${date.slice(0, 7)}-01`)
  }
  return (
    <div className="phase-page reports-page">
      <div className="phase-heading report-page-heading">
        <div>
          <div className="eyebrow dashboard-eyebrow">
            ANALYSIS <span className="eyebrow-dot" /> PHASE 05
          </div>
          <h1>Reports</h1>
          <p>
            Revenue, cash collected, expenses, purchase costs, and stock activity are reported
            separately.
          </p>
        </div>
        <div className="report-heading-actions">
          <span className="report-timezone">
            <CalendarDays size={14} />
            Africa/Algiers business dates
          </span>
          <button
            className="primary-button report-print-action"
            disabled={loading || !report}
            onClick={() => window.print()}
          >
            <Printer size={16} />
            Print monthly report
          </button>
        </div>
      </div>
      <section className="phase-panel report-range-panel">
        <div className="report-range-toolbar">
          <label className="phase-field">
            From
            <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="phase-field">
            To
            <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          </label>
          <div className="report-presets">
            <button className="quiet-button" onClick={() => preset('today')}>
              Today
            </button>
            <button className="quiet-button" onClick={() => preset('week')}>
              Last 7 days
            </button>
            <button className="quiet-button" onClick={() => preset('month')}>
              This month
            </button>
            <button className="quiet-button" onClick={() => preset('full-month')}>
              Full month
            </button>
          </div>
          <div className="report-range-label">
            {from} — {to}
          </div>
        </div>
      </section>
      {error && (
        <div className="phase-error" role="alert">
          {error}
          <button onClick={() => void load({ from, to })}>Retry</button>
        </div>
      )}
      {loading ? (
        <div className="phase-panel phase-empty-row">
          <span className="spinner" />
          Calculating report…
        </div>
      ) : (
        report && (
          <>
            <section className="report-print-summary" aria-label="Printable monthly summary">
              <header>
                <span>RESTAURANT DESK</span>
                <h1>Monthly summary</h1>
                <p>
                  {report.from} — {report.to}
                </p>
              </header>
              <div className="print-summary-section">
                <h2>Sales</h2>
                <SummaryLine
                  label="Sales before discounts and tax"
                  value={formatMoney(report.revenueMinor + report.discountMinor - report.taxMinor)}
                />
                <SummaryLine label="Discounts" value={`− ${formatMoney(report.discountMinor)}`} />
                <SummaryLine label="Sales tax" value={formatMoney(report.taxMinor)} />
                <SummaryLine label="Revenue" value={formatMoney(report.revenueMinor)} strong />
                <SummaryLine label="Completed orders" value={String(report.completedOrderCount)} />
                <SummaryLine label="Cancelled orders" value={String(report.cancelledOrderCount)} />
                <SummaryLine label="Average order" value={formatMoney(report.averageOrderMinor)} />
              </div>
              <div className="print-summary-section">
                <h2>Payments</h2>
                {report.paymentsByMethod.map((row) => (
                  <SummaryLine
                    key={row.method}
                    label={`${row.method} collected`}
                    value={formatMoney(row.netMinor)}
                  />
                ))}
                <SummaryLine label="Refunds" value={`− ${formatMoney(report.refundedMinor)}`} />
                <SummaryLine
                  label="Net collected"
                  value={formatMoney(report.collectedMinor)}
                  strong
                />
              </div>
              <div className="print-summary-section">
                <h2>Costs</h2>
                {report.expensesByCategory.map((row) => (
                  <SummaryLine
                    key={row.category}
                    label={`Expense · ${row.category}`}
                    value={formatMoney(row.amountMinor)}
                  />
                ))}
                <SummaryLine
                  label="Total expenses"
                  value={formatMoney(report.expensesMinor)}
                  strong
                />
                <SummaryLine
                  label="Received purchases"
                  value={formatMoney(report.receivedPurchaseCostMinor)}
                />
                <SummaryLine
                  label="Final result"
                  value={formatMoney(
                    report.revenueMinor - report.expensesMinor - report.receivedPurchaseCostMinor
                  )}
                  strong
                />
                <p className="print-result-formula">Revenue − expenses − received purchases</p>
              </div>
              {report.taxMinor === 0 && (
                <p className="print-tax-note">
                  No sales tax is configured. Tax shown is the amount recorded in the system.
                </p>
              )}
              <footer>
                Generated{' '}
                {new Intl.DateTimeFormat('en-GB', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                  timeZone: 'Africa/Algiers'
                }).format(new Date())}{' '}
                · Africa/Algiers
              </footer>
            </section>
            <div className="report-metric-grid">
              <Metric
                icon={<CircleDollarSign size={16} />}
                label="REVENUE"
                value={formatMoney(report.revenueMinor)}
                detail="Completed orders"
              />
              <Metric
                icon={<BanknoteIcon />}
                label="CASH COLLECTED"
                value={formatMoney(report.cashCollectedMinor)}
                detail="Cash payments less cash refunds"
              />
              <Metric
                icon={<ShoppingBag size={16} />}
                label="ALL METHODS · NET"
                value={formatMoney(report.collectedMinor)}
                detail={`${formatMoney(report.refundedMinor)} refunded in range`}
              />
              <Metric
                icon={<BarChart3 size={16} />}
                label="COMPLETED ORDERS"
                value={String(report.completedOrderCount)}
                detail={`Average ${formatMoney(report.averageOrderMinor)}`}
              />
              <Metric
                icon={<CircleDollarSign size={16} />}
                label="EXPENSES"
                value={formatMoney(report.expensesMinor)}
                detail="Operating costs"
              />
              <Metric
                icon={<PackageCheck size={16} />}
                label="PURCHASE COSTS"
                value={formatMoney(report.receivedPurchaseCostMinor)}
                detail="Received purchases"
              />
            </div>
            <div className="report-note-strip">
              Revenue is the total of completed orders. Collected amounts come from payment records,
              net of refunds. Purchase costs and expenses are shown separately; this app does not
              calculate profit, food cost, or ingredient consumption.
            </div>
            <div className="report-grid-two">
              <ReportPanel
                title="Payments by method"
                caption="Payment and refund dates within the selected range."
              >
                <div className="phase-table-wrap">
                  <table className="phase-table">
                    <thead>
                      <tr>
                        <th>METHOD</th>
                        <th>GROSS</th>
                        <th>REFUNDED</th>
                        <th>NET COLLECTED</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.paymentsByMethod.map((row) => (
                        <tr key={row.method}>
                          <td>{row.method}</td>
                          <td>{formatMoney(row.grossMinor)}</td>
                          <td>{formatMoney(row.refundedMinor)}</td>
                          <td className="money-cell">{formatMoney(row.netMinor)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </ReportPanel>
              <ReportPanel
                title="Sales adjustments"
                caption="Completed order discounts and cancelled orders."
              >
                <div className="report-stat-list">
                  <div>
                    <span>Order discounts</span>
                    <strong>{formatMoney(report.discountMinor)}</strong>
                  </div>
                  <div>
                    <span>Cancelled orders</span>
                    <strong>{report.cancelledOrderCount}</strong>
                  </div>
                  <div>
                    <span>Range</span>
                    <strong>
                      {report.from} – {report.to}
                    </strong>
                  </div>
                </div>
              </ReportPanel>
            </div>
            <div className="report-grid-two">
              <ReportPanel
                title="Sales by item"
                caption="Item line totals before order-level discounts. Category is the item’s current category assignment."
              >
                {report.salesByItem.length === 0 ? (
                  <p className="report-empty">No completed item sales in this range.</p>
                ) : (
                  <div className="phase-table-wrap">
                    <table className="phase-table">
                      <thead>
                        <tr>
                          <th>ITEM</th>
                          <th>CATEGORY</th>
                          <th>QUANTITY</th>
                          <th>LINE TOTAL</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.salesByItem.map((row, index) => (
                          <tr key={`${row.name}-${row.categoryName}-${index}`}>
                            <td>
                              <strong>{row.name}</strong>
                            </td>
                            <td>{row.categoryName ?? '—'}</td>
                            <td>{row.quantity}</td>
                            <td className="money-cell">{formatMoney(row.revenueMinor)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </ReportPanel>
              <ReportPanel
                title="Expenses by category"
                caption="Expense dates within the selected range."
              >
                {report.expensesByCategory.length === 0 ? (
                  <p className="report-empty">No expense records in this range.</p>
                ) : (
                  <div className="report-stat-list">
                    {report.expensesByCategory.map((row) => (
                      <div key={row.category}>
                        <span>{row.category}</span>
                        <strong>{formatMoney(row.amountMinor)}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </ReportPanel>
            </div>
            <div className="report-grid-two">
              <ReportPanel
                title="Stock movements"
                caption="Quantities stay grouped by item and base unit; different units are not added together."
              >
                {report.stockMovements.length === 0 ? (
                  <p className="report-empty">No stock movements in this range.</p>
                ) : (
                  <div className="phase-table-wrap">
                    <table className="phase-table">
                      <thead>
                        <tr>
                          <th>ITEM</th>
                          <th>REASON</th>
                          <th>NET CHANGE</th>
                          <th>ENTRIES</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.stockMovements.map((row, index) => (
                          <tr key={`${row.ingredientName}-${row.reason}-${index}`}>
                            <td>{row.ingredientName}</td>
                            <td>{row.reason.replaceAll('_', ' ').toLowerCase()}</td>
                            <td>
                              {row.quantityDeltaBase > 0 ? '+' : ''}
                              {row.quantityDeltaBase.toLocaleString()} {row.baseUnit}
                            </td>
                            <td>{row.movementCount}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </ReportPanel>
              <ReportPanel
                title="Current stock levels"
                caption="Snapshot now; low stock means at or below the item threshold."
              >
                {report.currentStock.length === 0 ? (
                  <p className="report-empty">No active inventory items.</p>
                ) : (
                  <div className="phase-table-wrap">
                    <table className="phase-table">
                      <thead>
                        <tr>
                          <th>ITEM</th>
                          <th>ON HAND</th>
                          <th>MINIMUM</th>
                          <th>STATUS</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.currentStock.map((row) => (
                          <tr key={row.name}>
                            <td>{row.name}</td>
                            <td>
                              {row.stockQuantityBase.toLocaleString()} {row.baseUnit}
                            </td>
                            <td>
                              {row.minimumStockBase.toLocaleString()} {row.baseUnit}
                            </td>
                            <td>{row.lowStock ? 'Low stock' : 'In stock'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </ReportPanel>
            </div>
          </>
        )
      )}
    </div>
  )
}

function Metric({
  icon,
  label,
  value,
  detail
}: {
  icon: React.ReactNode
  label: string
  value: string
  detail: string
}): React.JSX.Element {
  return (
    <div className="report-metric">
      <span className="report-metric-icon">{icon}</span>
      <span className="report-metric-label">{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  )
}

function SummaryLine({
  label,
  value,
  strong = false
}: {
  label: string
  value: string
  strong?: boolean
}): React.JSX.Element {
  return (
    <div className={strong ? 'print-summary-line strong' : 'print-summary-line'}>
      <span>{label}</span>
      <b>{value}</b>
    </div>
  )
}

function ReportPanel({
  title,
  caption,
  children
}: {
  title: string
  caption: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section className="phase-panel report-panel">
      <div className="phase-panel-head">
        <div>
          <h2>{title}</h2>
          <p>{caption}</p>
        </div>
      </div>
      {children}
    </section>
  )
}
function BanknoteIcon(): React.JSX.Element {
  return <span className="report-currency-icon">DZD</span>
}
