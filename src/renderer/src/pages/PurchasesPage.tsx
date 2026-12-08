import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Archive, Edit3, PackageCheck, Plus, Search, Truck, X } from 'lucide-react'
import type {
  ApiResult,
  IngredientRecord,
  InventoryCatalog,
  PurchaseInput,
  PurchaseRecord,
  SupplierInput,
  SupplierRecord
} from '../../../shared/api'
import { formatMoney, moneyInput, parseMoneyInput } from '../utils/money'

function value<T>(result: ApiResult<T>): T {
  if (!result.success) throw new Error(result.error.message)
  return result.data
}
type DraftLine = { ingredientId: string; quantity: string; unitCost: string }

export function PurchasesPage(): React.JSX.Element {
  const [tab, setTab] = useState<'purchases' | 'suppliers'>('purchases')
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([])
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([])
  const [inventory, setInventory] = useState<InventoryCatalog | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<PurchaseRecord | null | false>(false)
  const [supplierDraft, setSupplierDraft] = useState<SupplierInput | null>(null)
  const load = useCallback(
    async (query = search) => {
      try {
        const [nextPurchases, nextSuppliers, nextInventory] = await Promise.all([
          window.restaurant.purchasing.listPurchases({ search: query }),
          window.restaurant.purchasing.listSuppliers({ search: query }),
          window.restaurant.inventory.getCatalog()
        ])
        setPurchases(value(nextPurchases))
        setSuppliers(value(nextSuppliers))
        setInventory(value(nextInventory))
        setError('')
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not load purchasing data.')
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
  async function savePurchase(input: PurchaseInput): Promise<void> {
    try {
      value(await window.restaurant.purchasing.saveDraft(input))
      setEditing(false)
      await load(search)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save purchase draft.')
    }
  }
  async function saveSupplier(input: SupplierInput): Promise<void> {
    try {
      value(await window.restaurant.purchasing.saveSupplier(input))
      setSupplierDraft(null)
      await load(search)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save supplier.')
    }
  }
  async function action(
    run: () => Promise<ApiResult<PurchaseRecord>>,
    confirmText: string
  ): Promise<void> {
    if (!window.confirm(confirmText)) return
    try {
      value(await run())
      await load(search)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Purchase action failed.')
    }
  }
  async function archiveSupplier(supplier: SupplierRecord): Promise<void> {
    if (!window.confirm(`Archive ${supplier.name}? Existing purchase history will remain.`)) return
    try {
      value(
        await window.restaurant.purchasing.setSupplierActive({ id: supplier.id, isActive: false })
      )
      await load(search)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not archive supplier.')
    }
  }
  async function restoreSupplier(supplier: SupplierRecord): Promise<void> {
    try {
      value(
        await window.restaurant.purchasing.setSupplierActive({ id: supplier.id, isActive: true })
      )
      await load(search)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not restore supplier.')
    }
  }
  const ingredients = useMemo(
    () => inventory?.items.filter((item) => item.isActive) ?? [],
    [inventory]
  )
  const activeSuppliers = suppliers.filter((s) => s.isActive)
  return (
    <div className="phase-page">
      <div className="phase-heading">
        <div>
          <div className="eyebrow dashboard-eyebrow">
            SUPPLY <span className="eyebrow-dot" /> PHASE 04
          </div>
          <h1>Purchases</h1>
          <p>Save supplier purchases as drafts, then receive them to update stock once.</p>
        </div>
        <div className="heading-actions">
          {tab === 'purchases' ? (
            <button className="primary-button" onClick={() => setEditing(null)}>
              <Plus size={15} />
              New purchase draft
            </button>
          ) : (
            <button className="primary-button" onClick={() => setSupplierDraft({ name: '' })}>
              <Plus size={15} />
              New supplier
            </button>
          )}
        </div>
      </div>
      <div className="phase-tabs">
        <button
          className={tab === 'purchases' ? 'current' : ''}
          onClick={() => setTab('purchases')}
        >
          <PackageCheck size={14} />
          Purchases<span>{purchases.length}</span>
        </button>
        <button
          className={tab === 'suppliers' ? 'current' : ''}
          onClick={() => setTab('suppliers')}
        >
          <Truck size={14} />
          Suppliers<span>{suppliers.length}</span>
        </button>
      </div>
      {error && (
        <div className="phase-error" role="alert">
          {error}
          <button onClick={() => void load(search)}>Retry</button>
        </div>
      )}
      <section className="phase-panel">
        <div className="phase-panel-head inventory-toolbar">
          <div>
            <h2>{tab === 'purchases' ? 'Purchase history' : 'Supplier directory'}</h2>
            <p>
              {tab === 'purchases'
                ? 'Received purchases change stock; drafts and history are preserved.'
                : 'Archived suppliers remain attached to purchase history.'}
            </p>
          </div>
          <label className="search-box">
            <Search size={15} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tab === 'purchases' ? 'Search supplier or notes' : 'Search suppliers'}
            />
          </label>
        </div>
        {loading ? (
          <div className="phase-empty-row">Loading…</div>
        ) : tab === 'suppliers' ? (
          <SupplierList
            suppliers={suppliers}
            onEdit={setSupplierDraft}
            onArchive={(supplier) => void archiveSupplier(supplier)}
            onRestore={(supplier) => void restoreSupplier(supplier)}
          />
        ) : purchases.length === 0 ? (
          <div className="phase-empty">
            <h3>No purchases yet</h3>
            <p>Create a draft with inventory items and unit costs.</p>
          </div>
        ) : (
          <div className="phase-table-wrap">
            <table className="phase-table purchase-table">
              <thead>
                <tr>
                  <th>PURCHASE</th>
                  <th>SUPPLIER</th>
                  <th>LINES</th>
                  <th>CREATED</th>
                  <th>STATUS</th>
                  <th>TOTAL</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {purchases.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong className="order-number">{p.id.slice(-8).toUpperCase()}</strong>
                      {p.notes && <small className="table-name-sub">{p.notes}</small>}
                    </td>
                    <td>{p.supplierName ?? 'No supplier selected'}</td>
                    <td>
                      {p.items.length} items
                      <small className="table-name-sub">
                        {p.items.map((i) => i.ingredientName).join(', ')}
                      </small>
                    </td>
                    <td>{new Date(p.createdAt).toLocaleDateString()}</td>
                    <td>
                      <span
                        className={`phase-status ${p.status === 'DRAFT' ? 'warning' : p.status === 'RECEIVED' ? 'success' : 'neutral'}`}
                      >
                        <i />
                        {p.status.toLowerCase()}
                      </span>
                      {p.receivedAt && (
                        <small className="table-name-sub">
                          {new Date(p.receivedAt).toLocaleString()}
                        </small>
                      )}
                    </td>
                    <td className="money-cell">{formatMoney(p.totalMinor)}</td>
                    <td>
                      <div className="inventory-row-actions">
                        {p.status === 'DRAFT' && (
                          <>
                            <button className="quiet-button" onClick={() => setEditing(p)}>
                              Edit
                            </button>
                            <button
                              className="primary-button compact-button"
                              onClick={() =>
                                void action(
                                  () => window.restaurant.purchasing.receive({ id: p.id }),
                                  'Receive this purchase and add every line to stock? Receiving it again will not increase stock again.'
                                )
                              }
                            >
                              Receive
                            </button>
                            <button
                              className="icon-button archive-icon"
                              title="Cancel draft"
                              onClick={() =>
                                void action(
                                  () => window.restaurant.purchasing.cancel({ id: p.id }),
                                  'Cancel this draft purchase?'
                                )
                              }
                            >
                              <Archive size={14} />
                            </button>
                          </>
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
      {editing !== false && (
        <PurchaseModal
          purchase={editing || null}
          ingredients={ingredients}
          suppliers={activeSuppliers}
          onClose={() => setEditing(false)}
          onSave={savePurchase}
        />
      )}
      {supplierDraft && (
        <SupplierModal
          supplier={supplierDraft}
          onClose={() => setSupplierDraft(null)}
          onSave={saveSupplier}
        />
      )}
    </div>
  )
}

function SupplierList({
  suppliers,
  onEdit,
  onArchive,
  onRestore
}: {
  suppliers: SupplierRecord[]
  onEdit: (supplier: SupplierInput) => void
  onArchive: (supplier: SupplierRecord) => void
  onRestore: (supplier: SupplierRecord) => void
}): React.JSX.Element {
  return suppliers.length === 0 ? (
    <div className="phase-empty">
      <h3>No suppliers found</h3>
      <p>Add suppliers to connect them to purchase records.</p>
    </div>
  ) : (
    <div className="phase-table-wrap">
      <table className="phase-table">
        <thead>
          <tr>
            <th>SUPPLIER</th>
            <th>CONTACT</th>
            <th>ADDRESS</th>
            <th>STATUS</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {suppliers.map((s) => (
            <tr key={s.id} className={!s.isActive ? 'muted-row' : ''}>
              <td>
                <strong>{s.name}</strong>
                {s.notes && <small className="table-name-sub">{s.notes}</small>}
              </td>
              <td>
                {s.phone || '—'}
                {s.email && <small className="table-name-sub">{s.email}</small>}
              </td>
              <td>{s.address || '—'}</td>
              <td>
                <span className="phase-status neutral">
                  <i />
                  {s.isActive ? 'Active' : 'Archived'}
                </span>
              </td>
              <td>
                <div className="inventory-row-actions">
                  <button
                    className="icon-button"
                    title="Edit supplier"
                    onClick={() =>
                      onEdit({
                        id: s.id,
                        name: s.name,
                        phone: s.phone ?? '',
                        email: s.email ?? '',
                        address: s.address ?? '',
                        notes: s.notes ?? ''
                      })
                    }
                  >
                    <Edit3 size={14} />
                  </button>
                  {s.isActive && (
                    <button
                      className="icon-button archive-icon"
                      title="Archive supplier"
                      onClick={() => onArchive(s)}
                    >
                      <Archive size={14} />
                    </button>
                  )}
                  {!s.isActive && (
                    <button className="quiet-button" onClick={() => onRestore(s)}>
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
  )
}

function SupplierModal({
  supplier,
  onClose,
  onSave
}: {
  supplier: SupplierInput
  onClose: () => void
  onSave: (input: SupplierInput) => Promise<void>
}): React.JSX.Element {
  const [form, setForm] = useState(supplier)
  const field = (key: keyof SupplierInput, label: string): React.JSX.Element => (
    <label className="phase-field">
      {label}
      <input
        type={key === 'email' ? 'email' : 'text'}
        required={key === 'name'}
        maxLength={key === 'address' ? 300 : key === 'notes' ? 1000 : 120}
        value={String(form[key] ?? '')}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
      />
    </label>
  )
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
            <span className="panel-overline">SUPPLIER DIRECTORY</span>
            <h2>{supplier.id ? 'Edit supplier' : 'New supplier'}</h2>
          </div>
          <button className="icon-button" onClick={onClose}>
            <X size={17} />
          </button>
        </header>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void onSave(form)
          }}
        >
          {field('name', 'Supplier name')}
          {field('phone', 'Phone')}
          {field('email', 'Email')}
          {field('address', 'Address')}
          {field('notes', 'Notes')}
          <footer>
            <button type="button" className="quiet-button" onClick={onClose}>
              Cancel
            </button>
            <button className="primary-button">Save supplier</button>
          </footer>
        </form>
      </section>
    </div>
  )
}

function PurchaseModal({
  purchase,
  ingredients,
  suppliers,
  onClose,
  onSave
}: {
  purchase: PurchaseRecord | null
  ingredients: IngredientRecord[]
  suppliers: SupplierRecord[]
  onClose: () => void
  onSave: (input: PurchaseInput) => Promise<void>
}): React.JSX.Element {
  const [supplierId, setSupplierId] = useState(purchase?.supplierId ?? '')
  const [notes, setNotes] = useState(purchase?.notes ?? '')
  const [formError, setFormError] = useState('')
  const [lines, setLines] = useState<DraftLine[]>(
    purchase?.items.map((i) => ({
      ingredientId: i.ingredientId,
      quantity: String(i.quantityBase),
      unitCost: moneyInput(i.unitCostMinor)
    })) ?? [{ ingredientId: ingredients[0]?.id ?? '', quantity: '1', unitCost: '0.00' }]
  )
  function update(index: number, key: keyof DraftLine, value: string): void {
    setLines((current) =>
      current.map((line, i) => (i === index ? { ...line, [key]: value } : line))
    )
  }
  const total = lines.reduce((sum, line) => {
    const quantity = Number(line.quantity)
    const unit = parseMoneyInput(line.unitCost)
    return sum + (Number.isSafeInteger(quantity) && unit !== null ? quantity * unit : 0)
  }, 0)
  function submit(event: FormEvent): void {
    event.preventDefault()
    const items = lines.map((line) => ({
      ingredientId: line.ingredientId,
      quantityBase: Number(line.quantity),
      unitCostMinor: parseMoneyInput(line.unitCost)
    }))
    if (
      items.some(
        (i) =>
          !i.ingredientId ||
          !Number.isSafeInteger(i.quantityBase) ||
          i.quantityBase < 1 ||
          i.unitCostMinor === null
      )
    ) {
      setFormError(
        'Choose an inventory item, a whole-unit quantity, and a valid unit cost for each line.'
      )
      return
    }
    if (new Set(items.map((item) => item.ingredientId)).size !== items.length) {
      setFormError('Each inventory item can appear only once in a purchase.')
      return
    }
    setFormError('')
    void onSave({
      ...(purchase ? { id: purchase.id } : {}),
      ...(supplierId ? { supplierId } : {}),
      notes,
      items: items as Array<{ ingredientId: string; quantityBase: number; unitCostMinor: number }>
    })
  }
  return (
    <div
      className="phase-modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <section className="phase-modal purchase-modal" role="dialog" aria-modal="true">
        <header>
          <div>
            <span className="panel-overline">PURCHASE DRAFT</span>
            <h2>{purchase ? 'Edit draft' : 'New purchase draft'}</h2>
            <p>Receiving is the only purchase action that increases stock.</p>
          </div>
          <button className="icon-button" onClick={onClose}>
            <X size={17} />
          </button>
        </header>
        <form onSubmit={submit}>
          <label className="phase-field">
            Supplier
            <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              <option value="">No supplier</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <div className="purchase-lines-editor">
            <div className="purchase-lines-heading">
              <strong>Inventory lines</strong>
              <button
                type="button"
                className="quiet-button"
                disabled={lines.length >= 100 || ingredients.length === 0}
                onClick={() =>
                  setLines([
                    ...lines,
                    {
                      ingredientId:
                        ingredients.find((i) => !lines.some((l) => l.ingredientId === i.id))?.id ??
                        ingredients[0].id,
                      quantity: '1',
                      unitCost: '0.00'
                    }
                  ])
                }
              >
                <Plus size={13} />
                Add line
              </button>
            </div>
            {ingredients.length === 0 && (
              <p className="phase-form-error">
                Add an active inventory item before creating a purchase.
              </p>
            )}
            {lines.map((line, index) => (
              <div className="purchase-line-editor" key={index}>
                <select
                  aria-label="Inventory item"
                  required
                  value={line.ingredientId}
                  onChange={(e) => update(index, 'ingredientId', e.target.value)}
                >
                  <option value="">Choose item</option>
                  {ingredients.map((i) => (
                    <option
                      key={i.id}
                      value={i.id}
                      disabled={lines.some((l, n) => n !== index && l.ingredientId === i.id)}
                    >
                      {i.name} ({i.baseUnit})
                    </option>
                  ))}
                </select>
                <input
                  aria-label="Quantity in base units"
                  type="number"
                  required
                  min="1"
                  step="1"
                  value={line.quantity}
                  onChange={(e) => update(index, 'quantity', e.target.value)}
                  placeholder="Qty"
                />
                <input
                  aria-label="Unit cost in DZD"
                  required
                  inputMode="decimal"
                  value={line.unitCost}
                  onChange={(e) => update(index, 'unitCost', e.target.value)}
                  placeholder="DZD / unit"
                />
                <button
                  type="button"
                  className="icon-button archive-icon"
                  aria-label="Remove line"
                  disabled={lines.length <= 1}
                  onClick={() => setLines(lines.filter((_, n) => n !== index))}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
          <label className="phase-field">
            Purchase notes
            <textarea
              rows={2}
              maxLength={1000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
          <div className="purchase-modal-total">
            <span>Draft total</span>
            <strong>{formatMoney(total)}</strong>
          </div>
          {formError && (
            <p className="phase-form-error" role="alert">
              {formError}
            </p>
          )}
          <footer>
            <button type="button" className="quiet-button" onClick={onClose}>
              Cancel
            </button>
            <button className="primary-button" disabled={ingredients.length === 0}>
              Save draft
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}
