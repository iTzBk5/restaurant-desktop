import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Archive,
  Check,
  CirclePlus,
  Edit3,
  ImagePlus,
  Layers3,
  PackagePlus,
  Plus,
  Search,
  Tag,
  X
} from 'lucide-react'
import type {
  ApiResult,
  MenuCatalog,
  MenuCategory,
  MenuCategoryInput,
  MenuItemInput,
  MenuItemRecord,
  MenuModifierGroup,
  MenuModifierGroupInput
} from '../../../shared/api'
import { formatMoney, moneyInput, parseMoneyInput } from '../utils/money'

type MenuTab = 'items' | 'categories' | 'modifiers'
type OptionDraft = { id?: string; name: string; price: string; isActive: boolean }

function value<T>(result: ApiResult<T>): T {
  if (!result.success) throw new Error(result.error.message)
  return result.data
}

export function MenuPage(): React.JSX.Element {
  const [catalog, setCatalog] = useState<MenuCatalog | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<MenuTab>('items')
  const [search, setSearch] = useState('')
  const [categoryDraft, setCategoryDraft] = useState<MenuCategoryInput | null>(null)
  const [itemDraft, setItemDraft] = useState<MenuItemRecord | 'new' | null>(null)
  const [groupDraft, setGroupDraft] = useState<MenuModifierGroup | 'new' | null>(null)

  const load = useCallback(async () => {
    try {
      setCatalog(value(await window.restaurant.menu.getCatalog()))
      setError('')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not load the menu.')
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    let cancelled = false
    void window.restaurant.menu
      .getCatalog()
      .then(value)
      .then((next) => {
        if (!cancelled) setCatalog(next)
      })
      .catch((reason: unknown) => {
        if (!cancelled)
          setError(reason instanceof Error ? reason.message : 'Could not load the menu.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase()
    return (catalog?.items ?? []).filter((item) =>
      `${item.name} ${item.categoryName}`.toLowerCase().includes(query)
    )
  }, [catalog?.items, search])

  async function saveCategory(input: MenuCategoryInput): Promise<void> {
    value(await window.restaurant.menu.saveCategory(input))
    setCategoryDraft(null)
    await load()
  }
  async function saveItem(input: MenuItemInput): Promise<void> {
    value(await window.restaurant.menu.saveItem(input))
    setItemDraft(null)
    await load()
  }
  async function saveGroup(input: MenuModifierGroupInput): Promise<void> {
    value(await window.restaurant.menu.saveModifierGroup(input))
    setGroupDraft(null)
    await load()
  }
  async function setActive(
    kind: 'category' | 'item' | 'group',
    id: string,
    isActive: boolean
  ): Promise<void> {
    if (
      !isActive &&
      !window.confirm('Archive this menu record? Existing orders keep their saved item details.')
    )
      return
    setError('')
    try {
      if (kind === 'category')
        value(await window.restaurant.menu.setCategoryActive({ id, isActive }))
      if (kind === 'item') value(await window.restaurant.menu.setItemActive({ id, isActive }))
      if (kind === 'group')
        value(await window.restaurant.menu.setModifierGroupActive({ id, isActive }))
      await load()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not update the menu record.')
    }
  }

  return (
    <div className="phase-page menu-page">
      <div className="phase-heading">
        <div>
          <div className="eyebrow dashboard-eyebrow">
            SERVICE SETUP <span className="eyebrow-dot" /> PHASE 02
          </div>
          <h1>Menu</h1>
          <p>Build the categories and items your team can add to an order.</p>
        </div>
        <div className="heading-actions">
          {tab === 'items' && (
            <button className="primary-button" onClick={() => setItemDraft('new')}>
              <Plus size={16} />
              New menu item
            </button>
          )}
          {tab === 'categories' && (
            <button
              className="primary-button"
              onClick={() =>
                setCategoryDraft({
                  name: '',
                  description: '',
                  sortOrder: catalog?.categories.length ?? 0
                })
              }
            >
              <Plus size={16} />
              New category
            </button>
          )}
          {tab === 'modifiers' && (
            <button className="primary-button" onClick={() => setGroupDraft('new')}>
              <Plus size={16} />
              New modifier group
            </button>
          )}
        </div>
      </div>

      <div className="phase-tabs" role="tablist" aria-label="Menu management">
        <button className={tab === 'items' ? 'current' : ''} onClick={() => setTab('items')}>
          <UtensilsIcon />
          Menu items<span>{catalog?.items.length ?? 0}</span>
        </button>
        <button
          className={tab === 'categories' ? 'current' : ''}
          onClick={() => setTab('categories')}
        >
          <Tag size={15} />
          Categories<span>{catalog?.categories.length ?? 0}</span>
        </button>
        <button
          className={tab === 'modifiers' ? 'current' : ''}
          onClick={() => setTab('modifiers')}
        >
          <Layers3 size={15} />
          Modifiers<span>{catalog?.modifierGroups.length ?? 0}</span>
        </button>
      </div>

      {error && (
        <div className="phase-error" role="alert">
          {error}
          <button onClick={() => void load()}>Retry</button>
        </div>
      )}
      {tab === 'items' && (
        <section className="phase-panel">
          <div className="phase-panel-head">
            <div>
              <h2>Menu items</h2>
              <p>Prices are stored as integer centimes.</p>
            </div>
            <label className="search-box">
              <Search size={15} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search menu items"
              />
            </label>
          </div>
          {loading ? (
            <PanelLoading />
          ) : !catalog?.items.length ? (
            <EmptyPanel
              icon={<PackagePlus size={23} />}
              title={
                catalog?.categories.some((category) => category.isActive)
                  ? 'Add your first menu item'
                  : 'Start with a menu category'
              }
              text={
                catalog?.categories.some((category) => category.isActive)
                  ? 'Add an item and set its price to make it available in the POS.'
                  : 'Add categories first, then create your menu items.'
              }
              action={() => {
                if (catalog?.categories.some((category) => category.isActive)) {
                  setItemDraft('new')
                } else {
                  setTab('categories')
                  setCategoryDraft({ name: '', description: '', sortOrder: 0 })
                }
              }}
            />
          ) : filteredItems.length === 0 ? (
            <div className="phase-empty-row">No items match this search.</div>
          ) : (
            <div className="phase-table-wrap">
              <table className="phase-table">
                <thead>
                  <tr>
                    <th>ITEM</th>
                    <th>CATEGORY</th>
                    <th>PRICE</th>
                    <th>AVAILABILITY</th>
                    <th>STATUS</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.map((item) => (
                    <tr key={item.id} className={!item.isActive ? 'muted-row' : ''}>
                      <td>
                        <div className="phase-primary-cell">
                          <span className="menu-item-glyph">
                            {item.imagePath ? (
                              <img src={item.imagePath} alt="" />
                            ) : (
                              <UtensilsIcon />
                            )}
                          </span>
                          <span>
                            <strong>{item.name}</strong>
                            <small>
                              {item.modifierGroups.length
                                ? `${item.modifierGroups.length} modifier group${item.modifierGroups.length === 1 ? '' : 's'}`
                                : item.description || 'No description'}
                            </small>
                          </span>
                        </div>
                      </td>
                      <td>{item.categoryName}</td>
                      <td className="money-cell">{formatMoney(item.priceMinor)}</td>
                      <td>
                        <span
                          className={`phase-status ${item.isAvailable ? 'success' : 'warning'}`}
                        >
                          <i />
                          {item.isAvailable ? 'Available' : 'Unavailable'}
                        </span>
                      </td>
                      <td>
                        <span className={`phase-status ${item.isActive ? 'success' : 'neutral'}`}>
                          <i />
                          {item.isActive ? 'Active' : 'Archived'}
                        </span>
                      </td>
                      <td>
                        <div className="phase-row-actions">
                          <button title="Edit item" onClick={() => setItemDraft(item)}>
                            <Edit3 size={15} />
                          </button>
                          <button
                            title={item.isActive ? 'Archive item' : 'Restore item'}
                            onClick={() => void setActive('item', item.id, !item.isActive)}
                          >
                            {item.isActive ? <Archive size={15} /> : <Check size={15} />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'categories' && (
        <section className="phase-panel">
          <div className="phase-panel-head">
            <div>
              <h2>Categories</h2>
              <p>Arrange the menu into groups for faster POS browsing.</p>
            </div>
          </div>
          {loading ? (
            <PanelLoading />
          ) : !catalog?.categories.length ? (
            <EmptyPanel
              icon={<Tag size={23} />}
              title="Create your first category"
              text="Categories keep the POS menu easy to scan."
              action={() => setCategoryDraft({ name: '', description: '', sortOrder: 0 })}
            />
          ) : (
            <div className="category-grid">
              {catalog.categories.map((category) => (
                <CategoryCard
                  key={category.id}
                  category={category}
                  onEdit={() =>
                    setCategoryDraft({
                      id: category.id,
                      name: category.name,
                      description: category.description ?? '',
                      sortOrder: category.sortOrder
                    })
                  }
                  onToggle={() => void setActive('category', category.id, !category.isActive)}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'modifiers' && (
        <section className="phase-panel">
          <div className="phase-panel-head">
            <div>
              <h2>Modifier groups</h2>
              <p>Sizes, toppings, extras and required choices for menu items.</p>
            </div>
          </div>
          {loading ? (
            <PanelLoading />
          ) : !catalog?.modifierGroups.length ? (
            <EmptyPanel
              icon={<Layers3 size={23} />}
              title="Add modifiers when you need them"
              text="Create options such as size, extra cheese or side choices."
              action={() => setGroupDraft('new')}
            />
          ) : (
            <div className="modifier-grid">
              {catalog.modifierGroups.map((group) => (
                <ModifierCard
                  key={group.id}
                  group={group}
                  onEdit={() => setGroupDraft(group)}
                  onToggle={() => void setActive('group', group.id, !group.isActive)}
                />
              ))}
            </div>
          )}
        </section>
      )}

      <div className="phase-footnote">
        <Archive size={14} />
        Archived menu records stay available in history; they are omitted from new orders.
      </div>
      {categoryDraft && (
        <CategoryDialog
          initial={categoryDraft}
          onClose={() => setCategoryDraft(null)}
          onSave={saveCategory}
        />
      )}
      {itemDraft && (
        <ItemDialog
          item={itemDraft === 'new' ? null : itemDraft}
          catalog={catalog ?? { categories: [], items: [], modifierGroups: [] }}
          onClose={() => setItemDraft(null)}
          onSave={saveItem}
        />
      )}
      {groupDraft && (
        <ModifierDialog
          group={groupDraft === 'new' ? null : groupDraft}
          onClose={() => setGroupDraft(null)}
          onSave={saveGroup}
        />
      )}
    </div>
  )
}

function UtensilsIcon(): React.JSX.Element {
  return <span className="small-restaurant-icon">✳</span>
}
function PanelLoading(): React.JSX.Element {
  return (
    <div className="phase-empty-row">
      <span className="spinner" />
      Loading menu…
    </div>
  )
}
function EmptyPanel({
  icon,
  title,
  text,
  action
}: {
  icon: React.ReactNode
  title: string
  text: string
  action: () => void
}): React.JSX.Element {
  return (
    <div className="phase-empty">
      <span className="empty-icon">{icon}</span>
      <h3>{title}</h3>
      <p>{text}</p>
      <button className="quiet-button" onClick={action}>
        <Plus size={14} />
        Get started
      </button>
    </div>
  )
}

function CategoryCard({
  category,
  onEdit,
  onToggle
}: {
  category: MenuCategory
  onEdit: () => void
  onToggle: () => void
}): React.JSX.Element {
  return (
    <article className={`category-card ${category.isActive ? '' : 'archived-card'}`}>
      <div className="category-card-top">
        <span className="category-symbol">
          <Tag size={16} />
        </span>
        <span className={`phase-status ${category.isActive ? 'success' : 'neutral'}`}>
          <i />
          {category.isActive ? 'Active' : 'Archived'}
        </span>
      </div>
      <h3>{category.name}</h3>
      <p>{category.description || 'No description added.'}</p>
      <div className="category-card-foot">
        <span>Sort position {category.sortOrder + 1}</span>
        <div className="phase-row-actions">
          <button title="Edit category" onClick={onEdit}>
            <Edit3 size={15} />
          </button>
          <button
            title={category.isActive ? 'Archive category' : 'Restore category'}
            onClick={onToggle}
          >
            {category.isActive ? <Archive size={15} /> : <Check size={15} />}
          </button>
        </div>
      </div>
    </article>
  )
}

function ModifierCard({
  group,
  onEdit,
  onToggle
}: {
  group: MenuModifierGroup
  onEdit: () => void
  onToggle: () => void
}): React.JSX.Element {
  return (
    <article className={`modifier-card ${group.isActive ? '' : 'archived-card'}`}>
      <div className="modifier-card-head">
        <div>
          <span className="modifier-card-mark">
            <Layers3 size={16} />
          </span>
          <h3>{group.name}</h3>
        </div>
        <div className="phase-row-actions">
          <button title="Edit modifier group" onClick={onEdit}>
            <Edit3 size={15} />
          </button>
          <button title={group.isActive ? 'Archive group' : 'Restore group'} onClick={onToggle}>
            {group.isActive ? <Archive size={15} /> : <Check size={15} />}
          </button>
        </div>
      </div>
      <div className="modifier-rule">
        {group.isRequired
          ? `Required · choose ${group.minSelections}${group.maxSelections !== group.minSelections ? `–${group.maxSelections}` : ''}`
          : `Optional · choose up to ${group.maxSelections}`}
      </div>
      <div className="modifier-options">
        {group.options
          .filter((option) => option.isActive)
          .map((option) => (
            <div key={option.id}>
              <span>{option.name}</span>
              <span>
                {option.extraPriceMinor ? `+ ${formatMoney(option.extraPriceMinor)}` : 'Included'}
              </span>
            </div>
          ))}
      </div>
      {!group.isActive && <span className="archived-label">Archived</span>}
    </article>
  )
}

function DialogFrame({
  title,
  eyebrow,
  children,
  onClose,
  onSubmit,
  busy,
  submitLabel
}: {
  title: string
  eyebrow: string
  children: React.ReactNode
  onClose: () => void
  onSubmit: (event: FormEvent) => void
  busy: boolean
  submitLabel: string
}): React.JSX.Element {
  return (
    <div
      className="phase-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section className="phase-modal" role="dialog" aria-modal="true">
        <header>
          <div>
            <span className="panel-overline">{eyebrow}</span>
            <h2>{title}</h2>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>
        <form onSubmit={onSubmit}>
          {children}
          <footer>
            <button type="button" className="quiet-button" onClick={onClose}>
              Cancel
            </button>
            <button className="primary-button" disabled={busy}>
              {busy ? 'Saving…' : submitLabel}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}

function CategoryDialog({
  initial,
  onClose,
  onSave
}: {
  initial: MenuCategoryInput
  onClose: () => void
  onSave: (input: MenuCategoryInput) => Promise<void>
}): React.JSX.Element {
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onSave(draft)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save category.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <DialogFrame
      title={initial.id ? 'Edit category' : 'New category'}
      eyebrow="MENU CATEGORY"
      onClose={onClose}
      onSubmit={(event) => void submit(event)}
      busy={busy}
      submitLabel="Save category"
    >
      <div className="phase-form-grid">
        <label className="phase-field">
          Category name
          <input
            required
            maxLength={80}
            autoFocus
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            placeholder="e.g. Pizza"
          />
        </label>
        <label className="phase-field">
          Sort position
          <input
            type="number"
            min="0"
            max="10000"
            value={draft.sortOrder}
            onChange={(event) => setDraft({ ...draft, sortOrder: Number(event.target.value) || 0 })}
          />
        </label>
        <label className="phase-field phase-field-wide">
          Description <span>Optional</span>
          <textarea
            maxLength={500}
            rows={3}
            value={draft.description ?? ''}
            onChange={(event) => setDraft({ ...draft, description: event.target.value })}
            placeholder="A short description"
          />
        </label>
      </div>
      {error && <p className="phase-form-error">{error}</p>}
    </DialogFrame>
  )
}

function ItemDialog({
  item,
  catalog,
  onClose,
  onSave
}: {
  item: MenuItemRecord | null
  catalog: MenuCatalog
  onClose: () => void
  onSave: (input: MenuItemInput) => Promise<void>
}): React.JSX.Element {
  const [name, setName] = useState(item?.name ?? '')
  const [categoryId, setCategoryId] = useState(
    item?.categoryId ?? catalog.categories.find((category) => category.isActive)?.id ?? ''
  )
  const [description, setDescription] = useState(item?.description ?? '')
  const [price, setPrice] = useState(item ? moneyInput(item.priceMinor) : '')
  const [imagePath, setImagePath] = useState(item?.imagePath ?? null)
  const [modifierGroupIds, setModifierGroupIds] = useState<string[]>(
    item?.modifierGroups.map((group) => group.id) ?? []
  )
  const [isAvailable, setIsAvailable] = useState(item?.isAvailable ?? true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault()
    setError('')
    const priceMinor = parseMoneyInput(price)
    if (priceMinor === null) {
      setError('Enter a price with up to two decimal places.')
      return
    }
    if (!categoryId) {
      setError('Create or choose a category first.')
      return
    }
    setBusy(true)
    try {
      await onSave({
        id: item?.id,
        categoryId,
        name,
        description,
        priceMinor,
        imagePath,
        modifierGroupIds,
        isAvailable
      })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save menu item.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <DialogFrame
      title={item ? 'Edit menu item' : 'New menu item'}
      eyebrow="MENU ITEM"
      onClose={onClose}
      onSubmit={(event) => void submit(event)}
      busy={busy}
      submitLabel="Save item"
    >
      <div className="phase-form-grid">
        <label className="phase-field">
          Item name
          <input
            required
            autoFocus
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Margherita"
          />
        </label>
        <label className="phase-field">
          Category
          <select
            required
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
          >
            <option value="">Choose a category</option>
            {catalog.categories
              .filter((category) => category.isActive)
              .map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
          </select>
        </label>
        <label className="phase-field">
          Price <span>DZD</span>
          <input
            required
            inputMode="decimal"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            placeholder="0.00"
          />
        </label>
        <label className="phase-check">
          <input
            type="checkbox"
            checked={isAvailable}
            onChange={(event) => setIsAvailable(event.target.checked)}
          />
          <span>
            <strong>Available for new orders</strong>
            <small>Turn off temporarily without archiving this item.</small>
          </span>
        </label>
        <label className="phase-field phase-field-wide">
          Description <span>Optional</span>
          <textarea
            maxLength={1000}
            rows={2}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Describe the menu item"
          />
        </label>
        <div className="menu-photo-field phase-field-wide">
          <span>
            Food photo <small>Optional · cropped to a small local image</small>
          </span>
          <div className="menu-photo-picker">
            {imagePath ? <img src={imagePath} alt="Menu item preview" /> : <ImagePlus size={22} />}
            <label className="quiet-button">
              Choose photo
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={async (event) => {
                  const file = event.target.files?.[0]
                  if (!file) return
                  try {
                    setImagePath(await compressMenuPhoto(file))
                  } catch {
                    setError('Choose a valid JPG, PNG, or WebP photo.')
                  }
                }}
              />
            </label>
            {imagePath && (
              <button type="button" className="quiet-button" onClick={() => setImagePath(null)}>
                Remove photo
              </button>
            )}
          </div>
        </div>
        <fieldset className="phase-field phase-field-wide modifier-attach">
          <legend>
            Modifier groups <span>Optional</span>
          </legend>
          {catalog.modifierGroups.filter((group) => group.isActive).length ? (
            catalog.modifierGroups
              .filter((group) => group.isActive)
              .map((group) => (
                <label key={group.id} className="phase-check compact">
                  <input
                    type="checkbox"
                    checked={modifierGroupIds.includes(group.id)}
                    onChange={(event) =>
                      setModifierGroupIds(
                        event.target.checked
                          ? [...modifierGroupIds, group.id]
                          : modifierGroupIds.filter((id) => id !== group.id)
                      )
                    }
                  />
                  <span>
                    <strong>{group.name}</strong>
                    <small>{group.isRequired ? 'Required choice' : 'Optional choice'}</small>
                  </span>
                </label>
              ))
          ) : (
            <p className="subtle-text">
              No active modifier groups yet. Create them from the Modifiers tab.
            </p>
          )}
        </fieldset>
      </div>
      {error && <p className="phase-form-error">{error}</p>}
    </DialogFrame>
  )
}

async function compressMenuPhoto(file: File): Promise<string> {
  if (file.size > 12_000_000) throw new Error('Image is too large')
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 520 / bitmap.width, 390 / bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Image cannot be processed')
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const dataUrl = canvas.toDataURL('image/webp', 0.78)
  if (dataUrl.length > 390_000) throw new Error('Compressed image is too large')
  return dataUrl
}

function ModifierDialog({
  group,
  onClose,
  onSave
}: {
  group: MenuModifierGroup | null
  onClose: () => void
  onSave: (input: MenuModifierGroupInput) => Promise<void>
}): React.JSX.Element {
  const [name, setName] = useState(group?.name ?? '')
  const [required, setRequired] = useState(group?.isRequired ?? false)
  const [min, setMin] = useState(group?.minSelections ?? 0)
  const [max, setMax] = useState(group?.maxSelections ?? 1)
  const [options, setOptions] = useState<OptionDraft[]>(
    group?.options.map((option) => ({
      id: option.id,
      name: option.name,
      price: moneyInput(option.extraPriceMinor),
      isActive: option.isActive
    })) ?? [{ name: '', price: '0.00', isActive: true }]
  )
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault()
    setError('')
    const converted = options.map((option) => ({
      ...option,
      extraPriceMinor: parseMoneyInput(option.price)
    }))
    if (converted.some((option) => option.extraPriceMinor === null)) {
      setError('Enter valid option prices with up to two decimal places.')
      return
    }
    if (required && min < 1) {
      setError('A required group must require at least one choice.')
      return
    }
    setBusy(true)
    try {
      await onSave({
        id: group?.id,
        name,
        isRequired: required,
        minSelections: required ? Math.max(1, min) : min,
        maxSelections: max,
        options: converted.map(({ id, name: optionName, extraPriceMinor, isActive }) => ({
          id,
          name: optionName,
          extraPriceMinor: extraPriceMinor!,
          isActive
        }))
      })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save modifier group.')
    } finally {
      setBusy(false)
    }
  }
  function updateOption(index: number, patch: Partial<OptionDraft>): void {
    setOptions((current) =>
      current.map((option, i) => (i === index ? { ...option, ...patch } : option))
    )
  }
  return (
    <DialogFrame
      title={group ? 'Edit modifier group' : 'New modifier group'}
      eyebrow="MODIFIER SETUP"
      onClose={onClose}
      onSubmit={(event) => void submit(event)}
      busy={busy}
      submitLabel="Save group"
    >
      <div className="phase-form-grid">
        <label className="phase-field phase-field-wide">
          Group name
          <input
            required
            autoFocus
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Choose a size"
          />
        </label>
        <label className="phase-check">
          <input
            type="checkbox"
            checked={required}
            onChange={(event) => {
              setRequired(event.target.checked)
              if (event.target.checked && min === 0) setMin(1)
            }}
          />
          <span>
            <strong>Selection required</strong>
            <small>Guests must choose from this group.</small>
          </span>
        </label>
        <div className="modifier-rule-inputs">
          <label className="phase-field">
            Minimum
            <input
              type="number"
              min={required ? 1 : 0}
              max={20}
              value={min}
              onChange={(event) => setMin(Number(event.target.value))}
            />
          </label>
          <label className="phase-field">
            Maximum
            <input
              type="number"
              min="1"
              max="20"
              value={max}
              onChange={(event) => setMax(Number(event.target.value))}
            />
          </label>
        </div>
        <fieldset className="phase-field phase-field-wide option-editor">
          <legend>
            Options <span>Price is additional to the menu item</span>
          </legend>
          {options.map((option, index) => (
            <div className="option-editor-row" key={option.id ?? `new-${index}`}>
              <input
                aria-label="Option name"
                required
                maxLength={80}
                value={option.name}
                onChange={(event) => updateOption(index, { name: event.target.value })}
                placeholder="Option name"
              />
              <input
                aria-label="Additional price in DZD"
                inputMode="decimal"
                required
                value={option.price}
                onChange={(event) => updateOption(index, { price: event.target.value })}
                placeholder="0.00"
              />
              <label
                className="option-active-toggle"
                title={option.isActive ? 'Active option' : 'Archived option'}
              >
                <input
                  type="checkbox"
                  checked={option.isActive}
                  onChange={(event) => updateOption(index, { isActive: event.target.checked })}
                />
                <span>{option.isActive ? 'On' : 'Off'}</span>
              </label>
              <button
                type="button"
                title="Remove option"
                onClick={() => setOptions((current) => current.filter((_, i) => i !== index))}
              >
                <X size={14} />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="add-option-button"
            onClick={() =>
              setOptions((current) => [...current, { name: '', price: '0.00', isActive: true }])
            }
          >
            <CirclePlus size={14} />
            Add option
          </button>
        </fieldset>
      </div>
      {error && <p className="phase-form-error">{error}</p>}
    </DialogFrame>
  )
}
