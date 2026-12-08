import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  ArrowDown,
  ArrowRight,
  Check,
  ChevronDown,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  Utensils,
  X
} from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import type {
  ApiResult,
  MenuCatalog,
  MenuItemRecord,
  OrderRecord,
  OrderType,
  RestaurantTableRecord
} from '../../../shared/api'
import { formatMoney, parseMoneyInput } from '../utils/money'

interface CartLine {
  key: string
  orderItemId?: string
  menuItemId: string
  name: string
  unitPriceMinor: number
  quantity: number
  modifierOptionIds: string[]
  modifiers: Array<{ id: string | null; name: string; extraPriceMinor: number }>
  notes: string
}

function value<T>(result: ApiResult<T>): T {
  if (!result.success) throw new Error(result.error.message)
  return result.data
}

function orderType(value: string | null): OrderType {
  return value === 'DINE_IN' || value === 'DELIVERY' ? value : 'TAKEAWAY'
}

export function PosPage({ canDiscount }: { canDiscount: boolean }): React.JSX.Element {
  const [searchParams, setSearchParams] = useSearchParams()
  const orderId = searchParams.get('orderId')
  const initialType = orderType(searchParams.get('type'))
  const initialTableId = searchParams.get('tableId') ?? ''
  const [catalog, setCatalog] = useState<MenuCatalog | null>(null)
  const [tables, setTables] = useState<RestaurantTableRecord[]>([])
  const [type, setType] = useState<OrderType>(initialType)
  const [tableId, setTableId] = useState(initialTableId)
  const [cart, setCart] = useState<CartLine[]>([])
  const [currentOrder, setCurrentOrder] = useState<OrderRecord | null>(null)
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [orderNotes, setOrderNotes] = useState('')
  const [discount, setDiscount] = useState('0.00')
  const [categoryId, setCategoryId] = useState('all')
  const [search, setSearch] = useState('')
  const [selectedItem, setSelectedItem] = useState<MenuItemRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadMenu = useCallback(async () => {
    const [nextCatalog, nextTables] = await Promise.all([
      window.restaurant.menu.getCatalog().then(value),
      window.restaurant.tables.list().then(value)
    ])
    setCatalog(nextCatalog)
    setTables(nextTables)
  }, [])

  useEffect(() => {
    let cancelled = false
    void Promise.all([
      window.restaurant.menu.getCatalog().then(value),
      window.restaurant.tables.list().then(value)
    ])
      .then(([nextCatalog, nextTables]) => {
        if (!cancelled) {
          setCatalog(nextCatalog)
          setTables(nextTables)
        }
      })
      .catch((reason: unknown) => {
        if (!cancelled)
          setError(reason instanceof Error ? reason.message : 'Could not load the POS.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    if (!orderId) {
      return () => {
        cancelled = true
      }
    }
    void window.restaurant.orders
      .get({ id: orderId })
      .then(value)
      .then((order) => {
        if (cancelled) return
        setCurrentOrder(order)
        setType(order.type)
        setTableId(order.tableId ?? '')
        setCustomerName(order.customerName ?? '')
        setCustomerPhone(order.customerPhone ?? '')
        setDeliveryAddress(order.deliveryAddress ?? '')
        setOrderNotes(order.notes ?? '')
        setDiscount((order.discountMinor / 100).toFixed(2))
        setCart(
          order.items.map((item) => ({
            key: item.id,
            orderItemId: item.id,
            menuItemId: item.menuItemId ?? '',
            name: item.nameSnapshot,
            unitPriceMinor: item.unitPriceMinor,
            quantity: item.quantity,
            modifierOptionIds: item.modifiers.flatMap((modifier) =>
              modifier.modifierOptionId ? [modifier.modifierOptionId] : []
            ),
            modifiers: item.modifiers.map((modifier) => ({
              id: modifier.modifierOptionId,
              name: modifier.nameSnapshot,
              extraPriceMinor: modifier.extraPriceMinor
            })),
            notes: item.notes ?? ''
          }))
        )
      })
      .catch((reason: unknown) => {
        if (!cancelled)
          setError(reason instanceof Error ? reason.message : 'Could not open this order.')
      })
    return () => {
      cancelled = true
    }
  }, [orderId, initialType, initialTableId])

  const categories = (catalog?.categories ?? []).filter((category) => category.isActive)
  const availableTables = tables.filter((table) => table.isActive)
  const products = useMemo(
    () =>
      (catalog?.items ?? []).filter((item) => {
        if (
          !item.isActive ||
          !item.isAvailable ||
          !categories.some((category) => category.id === item.categoryId)
        )
          return false
        if (categoryId !== 'all' && item.categoryId !== categoryId) return false
        return `${item.name} ${item.description ?? ''}`
          .toLowerCase()
          .includes(search.trim().toLowerCase())
      }),
    [catalog?.items, categoryId, search, categories]
  )
  const subtotalMinor = cart.reduce((sum, line) => {
    const modifiers = line.modifiers.reduce(
      (amount, modifier) => amount + modifier.extraPriceMinor,
      0
    )
    return sum + (line.unitPriceMinor + modifiers) * line.quantity
  }, 0)
  const discountMinor = canDiscount ? (parseMoneyInput(discount) ?? -1) : 0
  const totalMinor = Math.max(0, subtotalMinor - Math.max(0, discountMinor))

  function addProduct(item: MenuItemRecord): void {
    setNotice('')
    if (
      item.modifierGroups.some(
        (group) => group.isActive && group.options.some((option) => option.isActive)
      )
    ) {
      setSelectedItem(item)
      return
    }
    appendLine(item, [])
  }

  function appendLine(item: MenuItemRecord, optionIds: string[], note = ''): void {
    const selectedOptions = item.modifierGroups.flatMap((group) =>
      group.options.filter((option) => optionIds.includes(option.id))
    )
    setCart((current) => [
      ...current,
      {
        key: crypto.randomUUID(),
        menuItemId: item.id,
        name: item.name,
        unitPriceMinor: item.priceMinor,
        quantity: 1,
        modifierOptionIds: optionIds,
        modifiers: selectedOptions.map((option) => ({
          id: option.id,
          name: option.name,
          extraPriceMinor: option.extraPriceMinor
        })),
        notes: note
      }
    ])
  }

  function setQuantity(key: string, delta: number): void {
    setCart((current) =>
      current.flatMap((line) => {
        if (line.key !== key) return [line]
        const quantity = line.quantity + delta
        return quantity <= 0 ? [] : [{ ...line, quantity: Math.min(quantity, 99) }]
      })
    )
  }

  async function saveOrder(event: FormEvent): Promise<void> {
    event.preventDefault()
    setError('')
    setNotice('')
    if (!cart.length) {
      setError('Add at least one item before saving.')
      return
    }
    const parsedDiscount = canDiscount ? parseMoneyInput(discount) : 0
    if (parsedDiscount === null || parsedDiscount === undefined) {
      setError('Enter a valid discount amount.')
      return
    }
    if (parsedDiscount > subtotalMinor) {
      setError('The discount cannot exceed the order subtotal.')
      return
    }
    if (type === 'DINE_IN' && !tableId) {
      setError('Choose a table for a dine-in order.')
      return
    }
    if (type === 'DELIVERY' && !deliveryAddress.trim()) {
      setError('Enter a delivery address.')
      return
    }
    setSaving(true)
    try {
      const order = value(
        await window.restaurant.orders.save({
          id: currentOrder?.id,
          type,
          ...(type === 'DINE_IN' ? { tableId } : {}),
          customerName,
          customerPhone,
          deliveryAddress,
          notes: orderNotes,
          discountMinor: parsedDiscount,
          items: cart.map((line) => ({
            ...(line.orderItemId ? { orderItemId: line.orderItemId } : {}),
            menuItemId: line.menuItemId,
            quantity: line.quantity,
            modifierOptionIds: line.modifierOptionIds,
            notes: line.notes
          }))
        })
      )
      setCurrentOrder(order)
      setNotice(`${order.orderNumber} saved as open.`)
      setSearchParams({ orderId: order.id }, { replace: true })
      await loadMenu()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save order.')
    } finally {
      setSaving(false)
    }
  }

  function startFresh(): void {
    setSearchParams({}, { replace: true })
    setCurrentOrder(null)
    setCart([])
    setNotice('')
    setError('')
  }

  return (
    <div className="pos-page">
      <div className="pos-workspace">
        <section className="pos-menu-area">
          <div className="pos-heading">
            <div>
              <div className="eyebrow dashboard-eyebrow">
                SERVICE <span className="eyebrow-dot" /> PHASE 03
              </div>
              <h1>Point of sale</h1>
              <p>Search the menu and add items to the current order.</p>
            </div>
            {currentOrder && (
              <button className="quiet-button" onClick={startFresh}>
                <Plus size={14} />
                New order
              </button>
            )}
          </div>
          <label className="pos-search">
            <Search size={17} />
            <input
              autoFocus
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search menu items"
            />
            <kbd>Ctrl K</kbd>
          </label>
          <div className="pos-category-row">
            <button
              className={categoryId === 'all' ? 'chosen' : ''}
              onClick={() => setCategoryId('all')}
            >
              All items
            </button>
            {categories.map((category) => (
              <button
                key={category.id}
                className={categoryId === category.id ? 'chosen' : ''}
                onClick={() => setCategoryId(category.id)}
              >
                {category.name}
              </button>
            ))}
          </div>
          {error && (
            <div className="phase-error pos-error" role="alert">
              {error}
            </div>
          )}
          {loading ? (
            <div className="pos-product-empty">
              <span className="spinner" />
              Loading menu…
            </div>
          ) : products.length === 0 ? (
            <div className="pos-product-empty">
              <span className="empty-icon">
                <ShoppingBag size={22} />
              </span>
              <strong>
                {catalog?.items.length ? 'No available items match' : 'Your menu is empty'}
              </strong>
              <span>
                {catalog?.items.length
                  ? 'Try another category or search.'
                  : 'Create menu categories and items to begin taking orders.'}
              </span>
            </div>
          ) : (
            <div className="pos-product-grid">
              {products.map((item) => (
                <button key={item.id} className="pos-product-card" onClick={() => addProduct(item)}>
                  <span className="product-art">
                    {item.imagePath ? (
                      <img src={item.imagePath} alt="" />
                    ) : (
                      <>
                        <Utensils size={20} />
                        <i />
                      </>
                    )}
                  </span>
                  <span className="product-text">
                    <strong>{item.name}</strong>
                    <small>{item.description || item.categoryName}</small>
                  </span>
                  <span className="product-price">{formatMoney(item.priceMinor)}</span>
                  {item.modifierGroups.length > 0 && (
                    <span className="modifier-hint">Options available</span>
                  )}
                </button>
              ))}
            </div>
          )}
          <div className="pos-menu-foot">
            <span>
              {products.length} item{products.length === 1 ? '' : 's'} shown
            </span>
            <span>
              <span className="offline-indicator" /> Menu stored locally
            </span>
          </div>
        </section>
        <aside className="pos-cart-area">
          <form onSubmit={(event) => void saveOrder(event)}>
            <div className="cart-header">
              <div>
                <span className="cart-kicker">CURRENT ORDER</span>
                <h2>{currentOrder ? currentOrder.orderNumber : 'New order'}</h2>
              </div>
              {currentOrder && (
                <span className="open-order-label">
                  <i />
                  OPEN
                </span>
              )}
            </div>
            <div className="order-type-switch" role="group" aria-label="Order type">
              {(['DINE_IN', 'TAKEAWAY', 'DELIVERY'] as const).map((orderKind) => (
                <button
                  type="button"
                  key={orderKind}
                  className={type === orderKind ? 'selected' : ''}
                  onClick={() => {
                    setType(orderKind)
                    if (orderKind !== 'DINE_IN') setTableId('')
                  }}
                >
                  {orderKind === 'DINE_IN'
                    ? 'Dine-in'
                    : orderKind === 'TAKEAWAY'
                      ? 'Takeaway'
                      : 'Delivery'}
                </button>
              ))}
            </div>
            {type === 'DINE_IN' ? (
              <label className="cart-field">
                <span>Table</span>
                <select value={tableId} onChange={(event) => setTableId(event.target.value)}>
                  <option value="">Select a table</option>
                  {availableTables.map((table) => {
                    const occupiedByOther = Boolean(
                      table.activeOrder && table.activeOrder.id !== currentOrder?.id
                    )
                    return (
                      <option key={table.id} value={table.id} disabled={occupiedByOther}>
                        {table.name}
                        {occupiedByOther
                          ? ' · occupied'
                          : table.sectionName
                            ? ` · ${table.sectionName}`
                            : ''}
                      </option>
                    )
                  })}
                </select>
                <ChevronDown size={14} />
              </label>
            ) : (
              <div className="customer-fields">
                <label className="cart-field">
                  <span>
                    {type === 'DELIVERY' ? 'Recipient name' : 'Customer name'} <i>Optional</i>
                  </span>
                  <input
                    value={customerName}
                    onChange={(event) => setCustomerName(event.target.value)}
                    placeholder="Name"
                  />
                </label>
                <label className="cart-field">
                  <span>
                    Phone <i>Optional</i>
                  </span>
                  <input
                    value={customerPhone}
                    onChange={(event) => setCustomerPhone(event.target.value)}
                    placeholder="Phone number"
                  />
                </label>
                {type === 'DELIVERY' && (
                  <label className="cart-field">
                    <span>Delivery address</span>
                    <input
                      required
                      value={deliveryAddress}
                      onChange={(event) => setDeliveryAddress(event.target.value)}
                      placeholder="Street, building, area"
                    />
                  </label>
                )}
              </div>
            )}
            <div className="cart-divider">
              <span>ORDER ITEMS</span>
              <span>{cart.reduce((sum, line) => sum + line.quantity, 0)} items</span>
            </div>
            <div className="cart-lines">
              {cart.length === 0 ? (
                <div className="cart-empty">
                  <span className="cart-empty-icon">
                    <ShoppingBag size={21} />
                  </span>
                  <strong>No items added</strong>
                  <span>Choose something from the menu to get started.</span>
                  <ArrowDown size={14} />
                </div>
              ) : (
                cart.map((line) => {
                  const modifierTotal = line.modifiers.reduce(
                    (sum, modifier) => sum + modifier.extraPriceMinor,
                    0
                  )
                  return (
                    <div className="cart-line" key={line.key}>
                      <div className="cart-line-top">
                        <span className="cart-quantity">
                          <button
                            type="button"
                            onClick={() => setQuantity(line.key, -1)}
                            aria-label="Decrease quantity"
                          >
                            <Minus size={12} />
                          </button>
                          <b>{line.quantity}</b>
                          <button
                            type="button"
                            onClick={() => setQuantity(line.key, 1)}
                            aria-label="Increase quantity"
                          >
                            <Plus size={12} />
                          </button>
                        </span>
                        <span className="cart-line-name">
                          <strong>{line.name}</strong>
                          <small>
                            {line.modifiers.length
                              ? line.modifiers.map((modifier) => modifier.name).join(', ')
                              : formatMoney(line.unitPriceMinor)}
                          </small>
                        </span>
                        <strong className="cart-line-total">
                          {formatMoney((line.unitPriceMinor + modifierTotal) * line.quantity)}
                        </strong>
                        <button
                          type="button"
                          className="cart-remove"
                          aria-label="Remove item"
                          onClick={() =>
                            setCart((current) => current.filter((entry) => entry.key !== line.key))
                          }
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                      <input
                        className="item-note-input"
                        value={line.notes}
                        onChange={(event) =>
                          setCart((current) =>
                            current.map((entry) =>
                              entry.key === line.key
                                ? { ...entry, notes: event.target.value }
                                : entry
                            )
                          )
                        }
                        placeholder="Add a note for this item"
                        maxLength={500}
                      />
                    </div>
                  )
                })
              )}
            </div>
            <label className="order-note-field">
              <span>Order note</span>
              <input
                maxLength={1000}
                value={orderNotes}
                onChange={(event) => setOrderNotes(event.target.value)}
                placeholder="Add a note for the whole order"
              />
            </label>
            <div className="cart-totals">
              <div>
                <span>Subtotal</span>
                <strong>{formatMoney(subtotalMinor)}</strong>
              </div>
              {canDiscount && (
                <label className="discount-row">
                  <span>
                    Discount <i>Manager access</i>
                  </span>
                  <span className="discount-input">
                    <input
                      inputMode="decimal"
                      value={discount}
                      onChange={(event) => setDiscount(event.target.value)}
                      aria-label="Discount amount in DZD"
                    />
                    <b>DZD</b>
                  </span>
                </label>
              )}
              <div className="total-row">
                <span>Total</span>
                <strong>{formatMoney(totalMinor)}</strong>
              </div>
              <div className="tax-note">Tax settings will be available in a later phase.</div>
            </div>
            {notice && (
              <div className="pos-notice" role="status">
                <Check size={14} />
                {notice}
              </div>
            )}
            <button className="save-order-button" disabled={saving || cart.length === 0}>
              {saving ? 'Saving order…' : currentOrder ? 'Save order changes' : 'Save open order'}
              <ArrowRight size={16} />
            </button>
            <div className="save-footnote">
              <span className="offline-indicator" /> Saved locally · Take payment and return change
              in Orders
            </div>
          </form>
        </aside>
      </div>
      {selectedItem && (
        <ModifierPicker
          item={selectedItem}
          onClose={() => setSelectedItem(null)}
          onAdd={(ids, note) => {
            appendLine(selectedItem, ids, note)
            setSelectedItem(null)
          }}
        />
      )}
    </div>
  )
}

function ModifierPicker({
  item,
  onClose,
  onAdd
}: {
  item: MenuItemRecord
  onClose: () => void
  onAdd: (ids: string[], note: string) => void
}): React.JSX.Element {
  const [selected, setSelected] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const total =
    item.priceMinor +
    item.modifierGroups.reduce(
      (sum, group) =>
        sum +
        group.options
          .filter((option) => selected.includes(option.id))
          .reduce((groupSum, option) => groupSum + option.extraPriceMinor, 0),
      0
    )
  function choose(
    group: MenuItemRecord['modifierGroups'][number],
    optionId: string,
    checked: boolean
  ): void {
    setSelected((current) => {
      const inGroup = group.options
        .filter((option) => current.includes(option.id))
        .map((option) => option.id)
      if (group.maxSelections === 1)
        return [...current.filter((id) => !inGroup.includes(id)), ...(checked ? [optionId] : [])]
      if (!checked) return current.filter((id) => id !== optionId)
      if (inGroup.length >= group.maxSelections) return current
      return [...current, optionId]
    })
  }
  function submit(event: FormEvent): void {
    event.preventDefault()
    for (const group of item.modifierGroups.filter((group) => group.isActive)) {
      const count = group.options.filter(
        (option) => option.isActive && selected.includes(option.id)
      ).length
      const minimum = group.isRequired ? Math.max(1, group.minSelections) : group.minSelections
      if (count < minimum || count > group.maxSelections) {
        setError(
          `Choose ${minimum === group.maxSelections ? minimum : `between ${minimum} and ${group.maxSelections}`} option(s) for ${group.name}.`
        )
        return
      }
    }
    setError('')
    onAdd(selected, note)
  }
  return (
    <div
      className="phase-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        className="modifier-picker"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modifier-picker-title"
      >
        <header>
          <div>
            <span className="panel-overline">CUSTOMIZE ITEM</span>
            <h2 id="modifier-picker-title">{item.name}</h2>
            <p>{formatMoney(item.priceMinor)} base price</p>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>
        <form onSubmit={submit}>
          <div className="modifier-picker-scroll">
            {item.modifierGroups
              .filter((group) => group.isActive)
              .map((group) => (
                <fieldset key={group.id} className="picker-group">
                  <legend>
                    <span>{group.name}</span>
                    <small>
                      {group.isRequired ? 'Required' : 'Optional'} · choose up to{' '}
                      {group.maxSelections}
                    </small>
                  </legend>
                  {group.options
                    .filter((option) => option.isActive)
                    .map((option) => {
                      const checked = selected.includes(option.id)
                      return (
                        <label
                          className={`picker-option ${checked ? 'selected' : ''}`}
                          key={option.id}
                        >
                          <span>
                            <strong>{option.name}</strong>
                            <small>
                              {option.extraPriceMinor
                                ? `+ ${formatMoney(option.extraPriceMinor)}`
                                : 'Included'}
                            </small>
                          </span>
                          <input
                            type={group.maxSelections === 1 ? 'radio' : 'checkbox'}
                            checked={checked}
                            onChange={(event) => choose(group, option.id, event.target.checked)}
                          />
                        </label>
                      )
                    })}
                </fieldset>
              ))}
            <label className="phase-field picker-note">
              Item note <span>Optional</span>
              <textarea
                rows={2}
                maxLength={500}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="e.g. no onions"
              />
            </label>
          </div>
          {error && <p className="phase-form-error">{error}</p>}
          <footer>
            <button type="button" className="quiet-button" onClick={onClose}>
              Cancel
            </button>
            <button className="primary-button">Add item · {formatMoney(total)}</button>
          </footer>
        </form>
      </section>
    </div>
  )
}
