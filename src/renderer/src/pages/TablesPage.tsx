import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Armchair, Archive, ArrowRight, Edit3, Plus, Table2, Users, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { ApiResult, RestaurantTableInput, RestaurantTableRecord } from '../../../shared/api'
import { formatMoney } from '../utils/money'

function value<T>(result: ApiResult<T>): T {
  if (!result.success) throw new Error(result.error.message)
  return result.data
}

export function TablesPage({ canManage }: { canManage: boolean }): React.JSX.Element {
  const [tables, setTables] = useState<RestaurantTableRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState<RestaurantTableRecord | 'new' | null>(null)
  const navigate = useNavigate()
  const load = useCallback(async () => {
    try {
      setTables(value(await window.restaurant.tables.list()))
      setError('')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not load tables.')
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    let cancelled = false
    void window.restaurant.tables
      .list()
      .then(value)
      .then((rows) => {
        if (!cancelled) setTables(rows)
      })
      .catch((reason: unknown) => {
        if (!cancelled)
          setError(reason instanceof Error ? reason.message : 'Could not load tables.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])
  const activeTables = tables.filter((table) => table.isActive)
  const sections = useMemo(() => {
    const groups = new Map<string, RestaurantTableRecord[]>()
    for (const table of activeTables) {
      const section = table.sectionName?.trim() || 'Main dining room'
      groups.set(section, [...(groups.get(section) ?? []), table])
    }
    return [...groups.entries()]
  }, [activeTables])

  async function save(input: RestaurantTableInput): Promise<void> {
    value(await window.restaurant.tables.save(input))
    setDraft(null)
    await load()
  }
  async function toggle(table: RestaurantTableRecord): Promise<void> {
    if (table.isActive && !window.confirm(`Archive ${table.name}?`)) return
    setError('')
    try {
      value(await window.restaurant.tables.setActive({ id: table.id, isActive: !table.isActive }))
      await load()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not update table.')
    }
  }

  return (
    <div className="phase-page tables-page">
      <div className="phase-heading">
        <div>
          <div className="eyebrow dashboard-eyebrow">
            SERVICE SETUP <span className="eyebrow-dot" /> PHASE 02
          </div>
          <h1>Tables</h1>
          <p>Arrange the seating areas your team uses during service.</p>
        </div>
        {canManage && (
          <button className="primary-button" onClick={() => setDraft('new')}>
            <Plus size={16} />
            Add table
          </button>
        )}
      </div>
      <div className="table-summary-strip">
        <div>
          <span className="table-summary-icon">
            <Table2 size={17} />
          </span>
          <strong>{activeTables.length} active tables</strong>
        </div>
        <div className="table-summary-separator" />
        <div>
          <span className="table-state-dot free" />
          {activeTables.filter((table) => !table.activeOrder).length} available
        </div>
        <div>
          <span className="table-state-dot busy" />
          {activeTables.filter((table) => Boolean(table.activeOrder)).length} occupied
        </div>
        <div className="table-summary-note">Occupancy comes from open dine-in orders</div>
      </div>
      {error && (
        <div className="phase-error" role="alert">
          {error}
          <button onClick={() => void load()}>Retry</button>
        </div>
      )}
      {loading ? (
        <section className="phase-panel">
          <div className="phase-empty-row">
            <span className="spinner" />
            Loading tables…
          </div>
        </section>
      ) : activeTables.length === 0 ? (
        <section className="phase-panel">
          <div className="phase-empty">
            <span className="empty-icon">
              <Table2 size={23} />
            </span>
            <h3>No active tables yet</h3>
            <p>Add your first table to start a dine-in order.</p>
            {canManage && (
              <button className="quiet-button" onClick={() => setDraft('new')}>
                <Plus size={14} />
                Add table
              </button>
            )}
          </div>
        </section>
      ) : (
        sections.map(([section, sectionTables]) => (
          <section className="table-section" key={section}>
            <div className="table-section-heading">
              <div>
                <span className="panel-overline">SEATING AREA</span>
                <h2>{section}</h2>
              </div>
              <span>
                {sectionTables.length} {sectionTables.length === 1 ? 'table' : 'tables'}
              </span>
            </div>
            <div className="table-card-grid">
              {sectionTables.map((table) => (
                <article
                  key={table.id}
                  className={`restaurant-table-card ${table.activeOrder ? 'is-occupied' : 'is-free'}`}
                >
                  <div className="restaurant-table-card-head">
                    <span
                      className={`table-state-pill ${table.activeOrder ? 'occupied' : 'available'}`}
                    >
                      <i />
                      {table.activeOrder ? 'Occupied' : 'Available'}
                    </span>
                    {canManage && (
                      <div className="phase-row-actions">
                        <button title="Edit table" onClick={() => setDraft(table)}>
                          <Edit3 size={15} />
                        </button>
                        <button title="Archive table" onClick={() => void toggle(table)}>
                          <Archive size={15} />
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="table-card-illustration">
                    <span className="chair chair-a" />
                    <span className="chair chair-b" />
                    <span className="chair chair-c" />
                    <span className="chair chair-d" />
                    <span className="table-top">
                      <Table2 size={23} />
                    </span>
                  </div>
                  <div className="table-card-name">
                    <h3>{table.name}</h3>
                    <span>
                      <Users size={13} />
                      Seats {table.capacity}
                    </span>
                  </div>
                  {table.activeOrder ? (
                    <button
                      className="table-order-link"
                      onClick={() => navigate(`/app/pos?orderId=${table.activeOrder!.id}`)}
                    >
                      <span>
                        <small>OPEN ORDER</small>
                        <strong>
                          {table.activeOrder.orderNumber} <i>·</i>{' '}
                          {formatMoney(table.activeOrder.totalMinor)}
                        </strong>
                      </span>
                      <ArrowRight size={15} />
                    </button>
                  ) : (
                    <button
                      className="start-table-order"
                      onClick={() => navigate(`/app/pos?type=DINE_IN&tableId=${table.id}`)}
                    >
                      Start dine-in order <ArrowRight size={14} />
                    </button>
                  )}
                </article>
              ))}
            </div>
          </section>
        ))
      )}
      {canManage && tables.some((table) => !table.isActive) && (
        <section className="phase-panel archived-tables">
          <div className="phase-panel-head">
            <div>
              <h2>Archived tables</h2>
              <p>Inactive tables are hidden from the POS.</p>
            </div>
          </div>
          <div className="archived-table-list">
            {tables
              .filter((table) => !table.isActive)
              .map((table) => (
                <div key={table.id}>
                  <span>
                    <strong>{table.name}</strong>
                    <small>
                      {table.sectionName || 'Main dining room'} · {table.capacity} seats
                    </small>
                  </span>
                  <button className="quiet-button" onClick={() => void toggle(table)}>
                    Restore
                  </button>
                </div>
              ))}
          </div>
        </section>
      )}
      {draft && (
        <TableDialog
          table={draft === 'new' ? null : draft}
          onClose={() => setDraft(null)}
          onSave={save}
        />
      )}
    </div>
  )
}

function TableDialog({
  table,
  onClose,
  onSave
}: {
  table: RestaurantTableRecord | null
  onClose: () => void
  onSave: (input: RestaurantTableInput) => Promise<void>
}): React.JSX.Element {
  const [name, setName] = useState(table?.name ?? '')
  const [capacity, setCapacity] = useState(table?.capacity ?? 2)
  const [sectionName, setSectionName] = useState(table?.sectionName ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onSave({
        id: table?.id,
        name,
        capacity,
        sectionName,
        sortOrder: 0,
        isActive: table?.isActive ?? true
      })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save table.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div
      className="phase-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section className="phase-modal narrow" role="dialog" aria-modal="true">
        <header>
          <div>
            <span className="panel-overline">SEATING PLAN</span>
            <h2>{table ? 'Edit table' : 'Add table'}</h2>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>
        <form onSubmit={(event) => void submit(event)}>
          <div className="phase-form-grid">
            <label className="phase-field">
              Table name
              <input
                autoFocus
                required
                maxLength={24}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. T1 or Window 4"
              />
            </label>
            <label className="phase-field">
              Seats
              <input
                type="number"
                required
                min="1"
                max="50"
                value={capacity}
                onChange={(event) => setCapacity(Number(event.target.value))}
              />
            </label>
            <label className="phase-field phase-field-wide">
              Seating area <span>Optional</span>
              <input
                maxLength={80}
                value={sectionName}
                onChange={(event) => setSectionName(event.target.value)}
                placeholder="Main dining room"
              />
            </label>
            <div className="table-capacity-note">
              <Armchair size={16} /> Choose a clear name that staff can recognize during service.
            </div>
          </div>
          {error && <p className="phase-form-error">{error}</p>}
          <footer>
            <button type="button" className="quiet-button" onClick={onClose}>
              Cancel
            </button>
            <button className="primary-button" disabled={busy}>
              {busy ? 'Saving…' : 'Save table'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}
