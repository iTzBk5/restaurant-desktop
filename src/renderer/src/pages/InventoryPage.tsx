import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Archive, Edit3, Plus, Search, X } from 'lucide-react'
import type {
  ApiResult,
  IngredientInput,
  IngredientRecord,
  InventoryCatalog,
  StockMovementReason
} from '../../../shared/api'

function value<T>(result: ApiResult<T>): T {
  if (!result.success) throw new Error(result.error.message)
  return result.data
}
type Draft = IngredientInput | 'new'
type Adjustment = {
  item: IngredientRecord
  quantity: string
  reason: Exclude<StockMovementReason, 'PURCHASE'>
  note: string
}

export function InventoryPage(): React.JSX.Element {
  const [catalog, setCatalog] = useState<InventoryCatalog | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [adjustment, setAdjustment] = useState<Adjustment | null>(null)
  const load = useCallback(
    async (query = search) => {
      try {
        setCatalog(value(await window.restaurant.inventory.getCatalog({ search: query })))
        setError('')
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not load inventory.')
      } finally {
        setLoading(false)
      }
    },
    [search]
  )
  useEffect(() => {
    const handle = window.setTimeout(() => void load(search), 180)
    return () => window.clearTimeout(handle)
  }, [load, search])
  async function saveIngredient(input: IngredientInput): Promise<void> {
    try {
      value(await window.restaurant.inventory.saveIngredient(input))
      setDraft(null)
      await load(search)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save inventory item.')
    }
  }
  async function saveAdjustment(event: FormEvent): Promise<void> {
    event.preventDefault()
    if (!adjustment) return
    const quantity = Number(adjustment.quantity)
    if (!Number.isSafeInteger(quantity) || quantity === 0) {
      setError('Enter a non-zero whole number in the selected base unit.')
      return
    }
    const delta =
      adjustment.reason === 'MANUAL_INCREASE'
        ? Math.abs(quantity)
        : adjustment.reason === 'CORRECTION'
          ? quantity
          : -Math.abs(quantity)
    try {
      value(
        await window.restaurant.inventory.adjustStock({
          ingredientId: adjustment.item.id,
          quantityDeltaBase: delta,
          reason: adjustment.reason,
          note: adjustment.note
        })
      )
      setAdjustment(null)
      await load(search)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not adjust stock.')
    }
  }
  async function archive(item: IngredientRecord): Promise<void> {
    if (!window.confirm(`Archive ${item.name}? Its movement and purchase history will remain.`))
      return
    try {
      value(await window.restaurant.inventory.setIngredientActive({ id: item.id, isActive: false }))
      await load(search)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not archive item.')
    }
  }
  async function restore(item: IngredientRecord): Promise<void> {
    try {
      value(await window.restaurant.inventory.setIngredientActive({ id: item.id, isActive: true }))
      await load(search)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not restore item.')
    }
  }
  return (
    <div className="phase-page">
      <div className="phase-heading">
        <div>
          <div className="eyebrow dashboard-eyebrow">
            STORAGE <span className="eyebrow-dot" /> PHASE 04
          </div>
          <h1>Inventory</h1>
          <p>Stock on hand changes only through received purchases and recorded stock actions.</p>
        </div>
        <button className="primary-button" onClick={() => setDraft('new')}>
          <Plus size={15} />
          New inventory item
        </button>
      </div>
      <div className="inventory-summary">
        <div>
          <span>ACTIVE ITEMS</span>
          <strong>{catalog?.items.filter((i) => i.isActive).length ?? 0}</strong>
        </div>
        <div className={catalog?.lowStockCount ? 'inventory-alert' : ''}>
          <span>LOW STOCK</span>
          <strong>{catalog?.lowStockCount ?? 0}</strong>
        </div>
        <div>
          <span>RECENT MOVEMENTS</span>
          <strong>{catalog?.recentMovements.length ?? 0}</strong>
        </div>
      </div>
      <section className="phase-panel">
        <div className="phase-panel-head inventory-toolbar">
          <div>
            <h2>Stock register</h2>
            <p>All quantities are integer values in the item’s base unit.</p>
          </div>
          <label className="search-box">
            <Search size={15} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search inventory"
            />
          </label>
        </div>
        {error && (
          <div className="phase-error" role="alert">
            {error}
          </div>
        )}
        {loading ? (
          <div className="phase-empty-row">Loading inventory…</div>
        ) : !catalog?.items.length ? (
          <div className="phase-empty">
            <h3>No inventory items yet</h3>
            <p>Add flour, cheese, drinks, packaging, and other stored supplies.</p>
          </div>
        ) : (
          <div className="phase-table-wrap">
            <table className="phase-table">
              <thead>
                <tr>
                  <th>ITEM</th>
                  <th>ON HAND</th>
                  <th>MINIMUM</th>
                  <th>STATUS</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {catalog.items.map((item) => (
                  <tr key={item.id} className={!item.isActive ? 'muted-row' : ''}>
                    <td>
                      <strong>{item.name}</strong>
                      <small className="table-name-sub">Base unit: {item.baseUnit}</small>
                    </td>
                    <td className="money-cell">
                      {item.stockQuantityBase.toLocaleString()} {item.baseUnit}
                    </td>
                    <td>
                      {item.minimumStockBase.toLocaleString()} {item.baseUnit}
                    </td>
                    <td>
                      <span
                        className={`phase-status ${!item.isActive ? 'neutral' : item.lowStock ? 'warning' : 'success'}`}
                      >
                        <i />
                        {!item.isActive ? 'Archived' : item.lowStock ? 'Low stock' : 'In stock'}
                      </span>
                    </td>
                    <td>
                      <div className="inventory-row-actions">
                        <button
                          className="quiet-button"
                          disabled={!item.isActive}
                          onClick={() =>
                            setAdjustment({
                              item,
                              quantity: '',
                              reason: 'MANUAL_INCREASE',
                              note: ''
                            })
                          }
                        >
                          Adjust
                        </button>
                        <button
                          className="icon-button"
                          title="Edit inventory item"
                          onClick={() =>
                            setDraft({
                              id: item.id,
                              name: item.name,
                              baseUnit: item.baseUnit,
                              minimumStockBase: item.minimumStockBase
                            })
                          }
                        >
                          <Edit3 size={14} />
                        </button>
                        {item.isActive && (
                          <button
                            className="icon-button archive-icon"
                            title="Archive item"
                            onClick={() => void archive(item)}
                          >
                            <Archive size={14} />
                          </button>
                        )}
                        {!item.isActive && (
                          <button className="quiet-button" onClick={() => void restore(item)}>
                            Restore
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="phase-panel inventory-history">
        <div className="phase-panel-head">
          <div>
            <h2>Stock movement history</h2>
            <p>Purchases and manual changes remain auditable.</p>
          </div>
        </div>
        {!catalog?.recentMovements.length ? (
          <div className="phase-empty-row">No stock movements recorded.</div>
        ) : (
          <div className="phase-table-wrap">
            <table className="phase-table">
              <thead>
                <tr>
                  <th>DATE</th>
                  <th>ITEM</th>
                  <th>CHANGE</th>
                  <th>REASON</th>
                  <th>RECORDED BY</th>
                  <th>NOTE</th>
                </tr>
              </thead>
              <tbody>
                {catalog.recentMovements.map((m) => (
                  <tr key={m.id}>
                    <td>{new Date(m.createdAt).toLocaleString()}</td>
                    <td>{m.ingredientName}</td>
                    <td className={m.quantityDeltaBase < 0 ? 'stock-negative' : 'stock-positive'}>
                      {m.quantityDeltaBase > 0 ? '+' : ''}
                      {m.quantityDeltaBase.toLocaleString()} {m.baseUnit}
                    </td>
                    <td>{m.reason.replaceAll('_', ' ').toLowerCase()}</td>
                    <td>{m.createdByName}</td>
                    <td>{m.note ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {draft !== null && (
        <IngredientModal draft={draft} onClose={() => setDraft(null)} onSave={saveIngredient} />
      )}
      {adjustment && (
        <div
          className="phase-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setAdjustment(null)
          }}
        >
          <section className="phase-modal narrow" role="dialog" aria-modal="true">
            <header>
              <div>
                <span className="panel-overline">STOCK ACTION</span>
                <h2>Adjust {adjustment.item.name}</h2>
                <p>
                  Current: {adjustment.item.stockQuantityBase.toLocaleString()}{' '}
                  {adjustment.item.baseUnit}
                </p>
              </div>
              <button className="icon-button" onClick={() => setAdjustment(null)}>
                <X size={17} />
              </button>
            </header>
            <form onSubmit={(e) => void saveAdjustment(e)}>
              <label className="phase-field">
                Reason
                <select
                  value={adjustment.reason}
                  onChange={(e) =>
                    setAdjustment({ ...adjustment, reason: e.target.value as Adjustment['reason'] })
                  }
                >
                  <option value="MANUAL_INCREASE">Manual increase</option>
                  <option value="MANUAL_DECREASE">Manual decrease</option>
                  <option value="WASTE">Waste</option>
                  <option value="CORRECTION">Correction (signed quantity)</option>
                </select>
              </label>
              <label className="phase-field">
                Quantity ({adjustment.item.baseUnit})
                <input
                  autoFocus
                  type="number"
                  step="1"
                  min={adjustment.reason === 'CORRECTION' ? undefined : 1}
                  value={adjustment.quantity}
                  onChange={(e) => setAdjustment({ ...adjustment, quantity: e.target.value })}
                  placeholder={adjustment.reason === 'CORRECTION' ? '+/- quantity' : 'Whole units'}
                />
              </label>
              <label className="phase-field">
                Reason note
                <textarea
                  required
                  minLength={3}
                  maxLength={500}
                  rows={3}
                  value={adjustment.note}
                  onChange={(e) => setAdjustment({ ...adjustment, note: e.target.value })}
                  placeholder="Explain the stock change"
                />
              </label>
              <footer>
                <button type="button" className="quiet-button" onClick={() => setAdjustment(null)}>
                  Back
                </button>
                <button className="primary-button">Save stock movement</button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </div>
  )
}

function IngredientModal({
  draft,
  onClose,
  onSave
}: {
  draft: Draft
  onClose: () => void
  onSave: (input: IngredientInput) => Promise<void>
}): React.JSX.Element {
  const [name, setName] = useState(draft === 'new' ? '' : draft.name)
  const [baseUnit, setBaseUnit] = useState(draft === 'new' ? 'g' : draft.baseUnit)
  const [minimum, setMinimum] = useState(draft === 'new' ? '0' : String(draft.minimumStockBase))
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
            <span className="panel-overline">STOCK REGISTER</span>
            <h2>{draft === 'new' ? 'New inventory item' : 'Edit inventory item'}</h2>
            <p>Stock begins at zero. Record an increase to enter opening stock.</p>
          </div>
          <button className="icon-button" onClick={onClose}>
            <X size={17} />
          </button>
        </header>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const parsed = Number(minimum)
            if (Number.isSafeInteger(parsed) && parsed >= 0)
              void onSave({
                ...(draft === 'new' ? {} : { id: draft.id }),
                name,
                baseUnit,
                minimumStockBase: parsed
              })
          }}
        >
          <label className="phase-field">
            Item name
            <input
              autoFocus
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Flour"
            />
          </label>
          <label className="phase-field">
            Base unit
            <input
              required
              list="inventory-units"
              maxLength={24}
              value={baseUnit}
              onChange={(e) => setBaseUnit(e.target.value)}
              placeholder="g, kg, ml, l, pcs, pack"
            />
            <datalist id="inventory-units">
              <option value="g" />
              <option value="kg" />
              <option value="ml" />
              <option value="l" />
              <option value="pcs" />
              <option value="pack" />
              <option value="bottle" />
            </datalist>
          </label>
          <label className="phase-field">
            Low-stock threshold ({baseUnit})
            <input
              required
              type="number"
              min="0"
              step="1"
              value={minimum}
              onChange={(e) => setMinimum(e.target.value)}
            />
          </label>
          <footer>
            <button type="button" className="quiet-button" onClick={onClose}>
              Cancel
            </button>
            <button className="primary-button">Save item</button>
          </footer>
        </form>
      </section>
    </div>
  )
}
