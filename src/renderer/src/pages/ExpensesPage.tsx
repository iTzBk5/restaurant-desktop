import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Banknote, Plus, X } from 'lucide-react'
import type {
  ApiResult,
  ExpenseInput,
  ExpenseRecord,
  PaymentMethod,
  ReportDateRange
} from '../../../shared/api'
import { formatMoney, moneyInput, parseMoneyInput } from '../utils/money'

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

export function ExpensesPage(): React.JSX.Element {
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState<ExpenseRecord | null | false>(false)
  const range = useMemo<ReportDateRange>(() => ({ from, to }), [from, to])
  const load = useCallback(async () => {
    try {
      setExpenses(value(await window.restaurant.expenses.list(range)))
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load expenses.')
    } finally {
      setLoading(false)
    }
  }, [range])
  useEffect(() => {
    const handle = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(handle)
  }, [load])
  async function save(input: ExpenseInput): Promise<void> {
    try {
      value(await window.restaurant.expenses.save(input))
      setDraft(false)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save expense.')
    }
  }
  const total = expenses.reduce((sum, item) => sum + item.amountMinor, 0)
  return (
    <div className="phase-page">
      <div className="phase-heading">
        <div>
          <div className="eyebrow dashboard-eyebrow">
            OPERATIONS <span className="eyebrow-dot" /> PHASE 05
          </div>
          <h1>Expenses</h1>
          <p>Record operating costs separately from sales revenue and purchase costs.</p>
        </div>
        <button className="primary-button" onClick={() => setDraft(null)}>
          <Plus size={15} />
          Record expense
        </button>
      </div>
      <div className="report-range-toolbar">
        <label className="phase-field">
          From
          <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="phase-field">
          To
          <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </label>
        <div className="report-total-chip">
          <span>
            EXPENSE TOTAL · {from} to {to}
          </span>
          <strong>{formatMoney(total)}</strong>
        </div>
      </div>
      {error && (
        <div className="phase-error" role="alert">
          {error}
          <button onClick={() => void load()}>Retry</button>
        </div>
      )}
      <section className="phase-panel">
        <div className="phase-panel-head">
          <div>
            <h2>Expense records</h2>
            <p>Recorded by date · edited records are retained in the audit log</p>
          </div>
        </div>
        {loading ? (
          <div className="phase-empty-row">Loading expenses…</div>
        ) : expenses.length === 0 ? (
          <div className="phase-empty">
            <span className="empty-icon">
              <Banknote size={22} />
            </span>
            <h3>No expenses in this date range</h3>
            <p>Record rent, utilities, cleaning, maintenance, and other operating costs.</p>
          </div>
        ) : (
          <div className="phase-table-wrap">
            <table className="phase-table">
              <thead>
                <tr>
                  <th>DATE</th>
                  <th>DESCRIPTION</th>
                  <th>CATEGORY</th>
                  <th>METHOD</th>
                  <th>RECORDED BY</th>
                  <th>AMOUNT</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {expenses.map((item) => (
                  <tr key={item.id}>
                    <td>{item.date}</td>
                    <td>
                      <strong>{item.description}</strong>
                      {item.notes && <small className="table-name-sub">{item.notes}</small>}
                    </td>
                    <td>{item.category}</td>
                    <td>{item.paymentMethod ?? '—'}</td>
                    <td>{item.createdByName}</td>
                    <td className="money-cell">{formatMoney(item.amountMinor)}</td>
                    <td>
                      <button className="quiet-button" onClick={() => setDraft(item)}>
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {draft !== false && (
        <ExpenseModal expense={draft} onClose={() => setDraft(false)} onSave={save} />
      )}
    </div>
  )
}

function ExpenseModal({
  expense,
  onClose,
  onSave
}: {
  expense: ExpenseRecord | null
  onClose: () => void
  onSave: (input: ExpenseInput) => Promise<void>
}): React.JSX.Element {
  const [description, setDescription] = useState(expense?.description ?? '')
  const [category, setCategory] = useState(expense?.category ?? '')
  const [amount, setAmount] = useState(expense ? moneyInput(expense.amountMinor) : '')
  const [date, setDate] = useState(expense?.date ?? today())
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | ''>(
    expense?.paymentMethod ?? ''
  )
  const [notes, setNotes] = useState(expense?.notes ?? '')
  function submit(event: FormEvent): void {
    event.preventDefault()
    const amountMinor = parseMoneyInput(amount)
    if (!amountMinor) return
    void onSave({
      ...(expense ? { id: expense.id } : {}),
      description,
      category,
      amountMinor,
      date,
      ...(paymentMethod ? { paymentMethod } : {}),
      notes
    })
  }
  return (
    <div
      className="phase-modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <section className="phase-modal narrow" role="dialog" aria-modal="true">
        <header>
          <div>
            <span className="panel-overline">OPERATING COST</span>
            <h2>{expense ? 'Edit expense' : 'Record expense'}</h2>
            <p>Expenses do not change sales revenue or inventory.</p>
          </div>
          <button className="icon-button" onClick={onClose}>
            <X size={17} />
          </button>
        </header>
        <form onSubmit={submit}>
          <label className="phase-field">
            Description
            <input
              autoFocus
              required
              minLength={2}
              maxLength={160}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Electricity bill"
            />
          </label>
          <div className="phase-form-grid">
            <label className="phase-field">
              Category
              <input
                required
                minLength={2}
                maxLength={80}
                list="expense-categories"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Utilities"
              />
              <datalist id="expense-categories">
                <option value="Rent" />
                <option value="Utilities" />
                <option value="Cleaning" />
                <option value="Maintenance" />
                <option value="Supplies" />
                <option value="Other" />
              </datalist>
            </label>
            <label className="phase-field">
              Amount (DZD)
              <input
                required
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
              />
            </label>
            <label className="phase-field">
              Expense date
              <input required type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label className="phase-field">
              Payment method
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod | '')}
              >
                <option value="">Not specified</option>
                <option value="CASH">Cash</option>
                <option value="CARD">Card</option>
                <option value="OTHER">Other</option>
              </select>
            </label>
          </div>
          <label className="phase-field">
            Notes
            <textarea
              rows={3}
              maxLength={1000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
          <footer>
            <button type="button" className="quiet-button" onClick={onClose}>
              Cancel
            </button>
            <button className="primary-button">Save expense</button>
          </footer>
        </form>
      </section>
    </div>
  )
}
