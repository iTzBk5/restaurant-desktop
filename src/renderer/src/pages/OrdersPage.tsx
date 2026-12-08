import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowRight, Clock3, FileText, Search, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type {
  ApiResult,
  OrderRecord,
  OrderStatus,
  OrderType,
  PaymentMethod
} from '../../../shared/api'
import { formatMoney, moneyInput, parseMoneyInput } from '../utils/money'

function value<T>(result: ApiResult<T>): T {
  if (!result.success) throw new Error(result.error.message)
  return result.data
}

function typeLabel(type: OrderType): string {
  return type === 'DINE_IN' ? 'Dine-in' : type === 'TAKEAWAY' ? 'Takeaway' : 'Delivery'
}

export function OrdersPage({
  userId,
  canEditAny
}: {
  userId: string
  canEditAny: boolean
}): React.JSX.Element {
  const [orders, setOrders] = useState<OrderRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<OrderType | ''>('')
  const [statusFilter, setStatusFilter] = useState<OrderStatus | ''>('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [selected, setSelected] = useState<OrderRecord | null>(null)
  const navigate = useNavigate()

  const load = useCallback(
    async (query = search) => {
      try {
        setOrders(value(await window.restaurant.orders.list({ search: query })))
        setError('')
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Could not load orders.')
      } finally {
        setLoading(false)
      }
    },
    [search]
  )
  useEffect(() => {
    const handle = window.setTimeout(() => {
      void load(search)
    }, 220)
    return () => window.clearTimeout(handle)
  }, [load, search])

  const filteredOrders = useMemo(
    () =>
      orders.filter((order) => {
        if (typeFilter && order.type !== typeFilter) return false
        if (statusFilter && order.status !== statusFilter) return false
        const created = new Date(order.createdAt)
        const localDate = `${created.getFullYear()}-${String(created.getMonth() + 1).padStart(2, '0')}-${String(created.getDate()).padStart(2, '0')}`
        if (dateFrom && localDate < dateFrom) return false
        if (dateTo && localDate > dateTo) return false
        return true
      }),
    [orders, typeFilter, statusFilter, dateFrom, dateTo]
  )

  return (
    <div className="phase-page orders-page">
      <div className="phase-heading">
        <div>
          <div className="eyebrow dashboard-eyebrow">
            SERVICE HISTORY <span className="eyebrow-dot" /> PHASE 02
          </div>
          <h1>Orders</h1>
          <p>Review orders, collect payments, print receipts, and finalize service.</p>
        </div>
        <button className="primary-button" onClick={() => navigate('/app/pos')}>
          <FileText size={15} />
          Start an order
          <ArrowRight size={15} />
        </button>
      </div>
      <section className="phase-panel order-history-panel">
        <div className="phase-panel-head orders-toolbar">
          <div className="orders-toolbar-title">
            <h2>Order history</h2>
            <p>Showing the 100 most recent orders, including payment status.</p>
          </div>
          <div className="orders-filter-controls">
            <label className="search-box">
              <Search size={15} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Order number, customer or table"
              />
            </label>
            <select
              aria-label="Filter by order type"
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value as OrderType | '')}
            >
              <option value="">All types</option>
              <option value="DINE_IN">Dine-in</option>
              <option value="TAKEAWAY">Takeaway</option>
              <option value="DELIVERY">Delivery</option>
            </select>
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as OrderStatus | '')}
            >
              <option value="">All statuses</option>
              <option value="OPEN">Open</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
            <input
              type="date"
              aria-label="Orders from date"
              value={dateFrom}
              onChange={(event) => setDateFrom(event.target.value)}
            />
            <input
              type="date"
              aria-label="Orders through date"
              value={dateTo}
              onChange={(event) => setDateTo(event.target.value)}
            />
          </div>
        </div>
        {error && (
          <div className="phase-error" role="alert">
            {error}
            <button onClick={() => void load(search)}>Retry</button>
          </div>
        )}
        {loading ? (
          <div className="phase-empty-row">
            <span className="spinner" />
            Loading order history…
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="phase-empty">
            <span className="empty-icon">
              <FileText size={23} />
            </span>
            <h3>
              {search || typeFilter || statusFilter || dateFrom || dateTo
                ? 'No matching orders'
                : 'No orders saved yet'}
            </h3>
            <p>
              {search || typeFilter || statusFilter || dateFrom || dateTo
                ? 'Try another order number, customer name or table.'
                : 'Saved orders will appear here.'}
            </p>
            {!search && !typeFilter && !statusFilter && !dateFrom && !dateTo && (
              <button className="quiet-button" onClick={() => navigate('/app/pos')}>
                <ArrowRight size={14} />
                Open POS
              </button>
            )}
          </div>
        ) : (
          <div className="phase-table-wrap">
            <table className="phase-table order-history-table">
              <thead>
                <tr>
                  <th>ORDER</th>
                  <th>TYPE / TABLE</th>
                  <th>ITEMS</th>
                  <th>CREATED</th>
                  <th>STATUS</th>
                  <th>TOTAL</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map((order) => (
                  <tr key={order.id} onClick={() => setSelected(order)} className="clickable-row">
                    <td>
                      <strong className="order-number">{order.orderNumber}</strong>
                      <small className="order-by">by {order.createdByName}</small>
                    </td>
                    <td>
                      {typeLabel(order.type)}
                      {order.tableName && (
                        <small className="table-name-sub">{order.tableName}</small>
                      )}
                    </td>
                    <td>{order.items.reduce((sum, item) => sum + item.quantity, 0)} items</td>
                    <td className="order-date">
                      <Clock3 size={13} />
                      {new Intl.DateTimeFormat('en-GB', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit'
                      }).format(new Date(order.createdAt))}
                    </td>
                    <td>
                      <span
                        className={`phase-status ${order.status === 'OPEN' ? 'warning' : 'neutral'}`}
                      >
                        <i />
                        {order.status[0] + order.status.slice(1).toLowerCase()}
                      </span>
                    </td>
                    <td className="money-cell">{formatMoney(order.totalMinor)}</td>
                    <td>
                      <button
                        className="order-open-button"
                        title="View order"
                        onClick={(event) => {
                          event.stopPropagation()
                          setSelected(order)
                        }}
                      >
                        <ArrowRight size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="table-foot">
          <span>Order items keep their saved names and prices.</span>
          <span>
            {filteredOrders.length} order{filteredOrders.length === 1 ? '' : 's'} shown
          </span>
        </div>
      </section>
      {selected && (
        <OrderDetail
          order={selected}
          onClose={() => setSelected(null)}
          canEdit={canEditAny || selected.createdById === userId}
          onEdit={() => navigate(`/app/pos?orderId=${selected.id}`)}
          canManage={canEditAny}
          onChanged={(next) => {
            setSelected(next)
            void load(search)
          }}
        />
      )}
    </div>
  )
}

function OrderDetail({
  order,
  onClose,
  canEdit,
  onEdit,
  canManage,
  onChanged
}: {
  order: OrderRecord
  onClose: () => void
  canEdit: boolean
  onEdit: () => void
  canManage: boolean
  onChanged: (order: OrderRecord) => void
}): React.JSX.Element {
  const [amount, setAmount] = useState(moneyInput(order.payment.dueMinor))
  const [method, setMethod] = useState<PaymentMethod>('CASH')
  const tenderedMinor = parseMoneyInput(amount)
  const changeDueMinor =
    method === 'CASH' && tenderedMinor !== null
      ? Math.max(0, tenderedMinor - order.payment.dueMinor)
      : 0
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(action: () => Promise<ApiResult<OrderRecord>>): Promise<OrderRecord | null> {
    setBusy(true)
    setError('')
    try {
      const next = value(await action())
      onChanged(next)
      return next
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Action failed.')
      return null
    } finally {
      setBusy(false)
    }
  }
  const collect = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    const enteredMinor = parseMoneyInput(amount)
    if (!enteredMinor || (enteredMinor > order.payment.dueMinor && method !== 'CASH')) {
      setError(
        method === 'CASH'
          ? 'Enter the cash received as a positive amount.'
          : 'Enter a positive amount up to the remaining balance.'
      )
      return
    }
    const amountMinor = Math.min(enteredMinor, order.payment.dueMinor)
    const updated = await run(() =>
      window.restaurant.orders.recordPayment({
        orderId: order.id,
        method,
        amountMinor,
        ...(method === 'CASH' ? { tenderedMinor: enteredMinor } : {})
      })
    )
    if (updated) setAmount(moneyInput(updated.payment.dueMinor))
  }
  return (
    <div
      className="phase-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        className="order-detail-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-detail-title"
      >
        <header>
          <div>
            <span className="panel-overline">
              {typeLabel(order.type)}
              {order.tableName ? ` · ${order.tableName}` : ''}
            </span>
            <h2 id="order-detail-title">{order.orderNumber}</h2>
            <p>
              {new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(
                new Date(order.createdAt)
              )}{' '}
              <i>·</i> {order.createdByName}
            </p>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>
        <div className="order-detail-scroll">
          <div className="order-detail-status">
            <span className={`phase-status ${order.status === 'OPEN' ? 'warning' : 'neutral'}`}>
              <i />
              {order.status[0] + order.status.slice(1).toLowerCase()}
            </span>
            <span className="phase-status neutral">
              <i />
              {order.payment.status.replaceAll('_', ' ')}
            </span>
            <span>{order.items.reduce((sum, item) => sum + item.quantity, 0)} items</span>
          </div>
          <div className="detail-item-list">
            {order.items.map((item) => (
              <div className="detail-order-item" key={item.id}>
                <div>
                  <strong>
                    {item.quantity} × {item.nameSnapshot}
                  </strong>
                  <small>
                    {item.modifiers.map((modifier) => modifier.nameSnapshot).join(', ') || ' '}
                    {item.notes ? ` · ${item.notes}` : ''}
                  </small>
                </div>
                <span>{formatMoney(item.lineTotalMinor)}</span>
              </div>
            ))}
          </div>
          {(order.customerName || order.customerPhone || order.deliveryAddress) && (
            <div className="order-customer-detail">
              <span className="panel-overline">CUSTOMER</span>
              {order.customerName && <strong>{order.customerName}</strong>}
              {order.customerPhone && <span>{order.customerPhone}</span>}
              {order.deliveryAddress && <span>{order.deliveryAddress}</span>}
            </div>
          )}
          {order.notes && (
            <div className="order-customer-detail">
              <span className="panel-overline">ORDER NOTE</span>
              <span>{order.notes}</span>
            </div>
          )}
          <div className="detail-totals">
            <div>
              <span>Subtotal</span>
              <b>{formatMoney(order.subtotalMinor)}</b>
            </div>
            {order.discountMinor > 0 && (
              <div>
                <span>Discount</span>
                <b>− {formatMoney(order.discountMinor)}</b>
              </div>
            )}
            {order.taxMinor > 0 && (
              <div>
                <span>Tax</span>
                <b>{formatMoney(order.taxMinor)}</b>
              </div>
            )}
            <div className="detail-grand-total">
              <span>Total</span>
              <strong>{formatMoney(order.totalMinor)}</strong>
            </div>
          </div>
          <div className="detail-totals">
            <div>
              <span>Paid</span>
              <b>{formatMoney(order.payment.paidMinor)}</b>
            </div>
            {order.payment.refundedMinor > 0 && (
              <div>
                <span>Refunded</span>
                <b>− {formatMoney(order.payment.refundedMinor)}</b>
              </div>
            )}
            <div className="detail-grand-total">
              <span>Balance due</span>
              <strong>{formatMoney(order.payment.dueMinor)}</strong>
            </div>
          </div>
          {order.payment.payments.length > 0 && (
            <div className="detail-item-list">
              <span className="panel-overline">PAYMENTS</span>
              {order.payment.payments.map((payment) => (
                <div className="detail-order-item" key={payment.id}>
                  <div>
                    <strong>
                      {payment.method} · {formatMoney(payment.amountMinor)}
                    </strong>
                    <small>
                      {new Date(payment.createdAt).toLocaleString()} · {payment.userName}
                      {payment.reference ? ` · ${payment.reference}` : ''}
                      {payment.refundedMinor
                        ? ` · ${formatMoney(payment.refundedMinor)} refunded`
                        : ''}
                      {payment.method === 'CASH' && payment.tenderedMinor !== null
                        ? ` · Received ${formatMoney(payment.tenderedMinor)} · Change ${formatMoney(payment.changeMinor)}`
                        : ''}
                    </small>
                  </div>
                  {canManage && payment.amountMinor > payment.refundedMinor && (
                    <button
                      className="quiet-button"
                      disabled={busy}
                      onClick={() => {
                        const valueText = window.prompt(
                          `Refund amount (DZD), up to ${moneyInput(payment.amountMinor - payment.refundedMinor)}`
                        )
                        if (valueText === null) return
                        const amountMinor = parseMoneyInput(valueText)
                        const reason = window.prompt('Reason for refund')
                        if (!amountMinor || !reason) {
                          setError('Enter a valid amount and refund reason.')
                          return
                        }
                        void run(() =>
                          window.restaurant.orders.refund({
                            paymentId: payment.id,
                            amountMinor,
                            reason
                          })
                        )
                      }}
                    >
                      Refund
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
          {error && (
            <div className="phase-error" role="alert">
              {error}
            </div>
          )}
          {order.status === 'OPEN' && (
            <form className="phase-panel" onSubmit={(event) => void collect(event)}>
              <span className="panel-overline">RECORD PAYMENT</span>
              <p className="payment-balance-hint">
                Remaining balance: <strong>{formatMoney(order.payment.dueMinor)}</strong>
                {method === 'CASH' && ' · Enter the cash the customer hands you.'}
              </p>
              <div className="orders-filter-controls">
                <label className="phase-field">
                  {method === 'CASH' ? 'Cash received (DZD)' : 'Payment amount (DZD)'}
                  <input
                    inputMode="decimal"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                  />
                </label>
                <label className="phase-field">
                  Method
                  <select
                    value={method}
                    onChange={(event) => setMethod(event.target.value as PaymentMethod)}
                  >
                    <option value="CASH">Cash</option>
                    <option value="CARD">Card</option>
                    <option value="OTHER">Other</option>
                  </select>
                </label>
                <button className="primary-button" disabled={busy || order.payment.dueMinor === 0}>
                  Record payment
                </button>
              </div>
              {method === 'CASH' && changeDueMinor > 0 && (
                <div className="change-due-callout" role="status">
                  Return to customer <strong>{formatMoney(changeDueMinor)}</strong> in change.
                </div>
              )}
            </form>
          )}
        </div>
        <footer>
          <button className="quiet-button" onClick={onClose}>
            Close
          </button>
          {canEdit && (
            <button className="primary-button" onClick={onEdit}>
              Edit order
              <ArrowRight size={15} />
            </button>
          )}
          <button
            className="quiet-button"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              setError('')
              const result = await window.restaurant.orders.printReceipt({ orderId: order.id })
              if (!result.success) setError(result.error.message)
              setBusy(false)
            }}
          >
            Print receipt
          </button>
          {order.status === 'OPEN' && order.payment.dueMinor === 0 && (
            <button
              className="primary-button"
              disabled={busy}
              onClick={() =>
                void run(() => window.restaurant.orders.complete({ orderId: order.id }))
              }
            >
              Complete order
            </button>
          )}
          {order.status === 'OPEN' &&
            canEdit &&
            (canManage || order.payment.paidMinor === order.payment.refundedMinor) && (
              <button
                className="quiet-button"
                disabled={busy}
                onClick={() => {
                  const reason = window.prompt('Reason for cancelling this order')
                  if (reason === null) return
                  if (reason.trim().length < 3) {
                    setError('Enter a cancellation reason with at least 3 characters.')
                    return
                  }
                  void run(() => window.restaurant.orders.cancel({ orderId: order.id, reason }))
                }}
              >
                Cancel order
              </button>
            )}
        </footer>
      </section>
    </div>
  )
}
