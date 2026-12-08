import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  BrowserRouter,
  Navigate,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate
} from 'react-router-dom'
import {
  Activity,
  ArrowRight,
  BadgeCheck,
  Banknote,
  BarChart3,
  Boxes,
  ChevronDown,
  Clock3,
  CookingPot,
  Ellipsis,
  FileText,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  PackageCheck,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Store,
  Table2,
  Users,
  Utensils,
  UserRound,
  X,
  type LucideIcon
} from 'lucide-react'
import type {
  AccessSummary,
  ApiResult,
  AuthState,
  EmployeeRecord,
  DashboardOverview,
  UserRole
} from '../../shared/api'
import { formatMoney } from './utils/money'
import { MenuPage } from './pages/MenuPage'
import { OrdersPage } from './pages/OrdersPage'
import { PosPage } from './pages/PosPage'
import { TablesPage } from './pages/TablesPage'
import { InventoryPage } from './pages/InventoryPage'
import { PurchasesPage } from './pages/PurchasesPage'
import { ExpensesPage } from './pages/ExpensesPage'
import { ReportsPage } from './pages/ReportsPage'
import { SettingsPage } from './pages/SettingsPage'

type AuthCall = (state: AuthState) => void

function readResult<T>(result: ApiResult<T>): T {
  if (!result.success) throw new Error(result.error.message)
  return result.data
}

function App(): React.JSX.Element {
  const [auth, setAuth] = useState<AuthState | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    void window.restaurant.auth
      .getState()
      .then(readResult)
      .then(setAuth)
      .catch(() => setAuth({ isInitialized: false, user: null, access: null }))
      .finally(() => setLoading(false))
  }, [])

  if (loading)
    return (
      <div className="grid h-screen place-items-center bg-[#f6f7f9]">
        <div className="flex items-center gap-3 text-sm text-slate-500">
          <span className="spinner" /> Opening your restaurant workspace
        </div>
      </div>
    )
  if (!auth)
    return (
      <div className="grid h-screen place-items-center text-sm text-slate-500">
        Could not load the application. Restart and try again.
      </div>
    )

  const authenticated: AuthCall = (state) => setAuth(state)
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/setup"
          element={
            auth.isInitialized ? (
              <Navigate to={auth.user ? '/app' : '/login'} replace />
            ) : (
              <SetupPage onAuthenticated={authenticated} />
            )
          }
        />
        <Route
          path="/login"
          element={
            !auth.isInitialized ? (
              <Navigate to="/setup" replace />
            ) : auth.user ? (
              <Navigate to="/app" replace />
            ) : (
              <LoginPage onAuthenticated={authenticated} />
            )
          }
        />
        <Route
          path="/app/*"
          element={
            !auth.user ? (
              <Navigate to={auth.isInitialized ? '/login' : '/setup'} replace />
            ) : (
              <AppShell auth={auth} onAuthenticated={authenticated} />
            )
          }
        />
        <Route
          path="*"
          element={
            <Navigate to={!auth.isInitialized ? '/setup' : auth.user ? '/app' : '/login'} replace />
          }
        />
      </Routes>
    </BrowserRouter>
  )
}

function AuthFrame({
  children,
  eyebrow,
  title,
  subtitle
}: {
  children: React.ReactNode
  eyebrow: string
  title: string
  subtitle: string
}): React.JSX.Element {
  return (
    <main className="auth-page">
      <div className="auth-decoration auth-decoration-one" />
      <div className="auth-decoration auth-decoration-two" />
      <div className="auth-wrap">
        <div className="auth-brand">
          <BrandMark />
          <div>
            <span className="brand-name">mise.</span>
            <span className="brand-caption">RESTAURANT DESK</span>
          </div>
          <span className="local-pill">
            <span /> Local workspace
          </span>
        </div>
        <div className="auth-card">
          <div className="eyebrow">{eyebrow}</div>
          <h1>{title}</h1>
          <p className="auth-subtitle">{subtitle}</p>
          {children}
          <div className="auth-footnote">
            <LockKeyhole size={14} /> Your restaurant data stays on this computer
          </div>
        </div>
        <div className="auth-bottom">
          <span>Made for the rhythm of service.</span>
          <span>
            Offline by design <span className="dot-sep">·</span> DZD ready
          </span>
        </div>
      </div>
    </main>
  )
}

function SetupPage({ onAuthenticated }: { onAuthenticated: AuthCall }): React.JSX.Element {
  const [form, setForm] = useState({ name: '', username: '', password: '', confirmation: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault()
    setError('')
    if (form.password !== form.confirmation) {
      setError('The passwords do not match.')
      return
    }
    setBusy(true)
    try {
      const state = readResult(
        await window.restaurant.auth.setupAdmin({
          name: form.name,
          username: form.username,
          password: form.password
        })
      )
      onAuthenticated(state)
      navigate('/app')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not create the administrator.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <AuthFrame
      eyebrow="FIRST RUN · ABOUT 1 MINUTE"
      title="Set up your workspace"
      subtitle="Create the administrator account for this restaurant computer. There is no default password."
    >
      <form className="auth-form" onSubmit={submit}>
        <Field label="Your name">
          <input
            autoFocus
            autoComplete="name"
            required
            minLength={2}
            maxLength={80}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="e.g. Samira Benali"
          />
        </Field>
        <Field label="Username">
          <input
            autoComplete="username"
            required
            minLength={3}
            maxLength={32}
            pattern="[A-Za-z0-9._-]+"
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
            placeholder="Choose a login name"
          />
        </Field>
        <div className="field-grid">
          <Field label="Password">
            <input
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={128}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="At least 12 characters"
            />
          </Field>
          <Field label="Confirm password">
            <input
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={128}
              value={form.confirmation}
              onChange={(e) => setForm({ ...form, confirmation: e.target.value })}
              placeholder="Enter it again"
            />
          </Field>
        </div>
        <p className="field-hint">
          Use 12 or more characters. Your password is stored as a salted hash.
        </p>
        {error && <InlineError>{error}</InlineError>}
        <button className="primary-button full-button" disabled={busy}>
          {busy ? 'Creating workspace…' : 'Create administrator'}
          <ArrowRight size={16} />
        </button>
      </form>
    </AuthFrame>
  )
}

function LoginPage({ onAuthenticated }: { onAuthenticated: AuthCall }): React.JSX.Element {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const state = readResult(await window.restaurant.auth.login({ username, password }))
      onAuthenticated(state)
      navigate('/app')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not sign in.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <AuthFrame
      eyebrow="WELCOME BACK"
      title="Sign in to your desk"
      subtitle="Use your restaurant account to continue."
    >
      <form className="auth-form" onSubmit={submit}>
        <Field label="Username">
          <input
            autoFocus
            autoComplete="username"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Your username"
          />
        </Field>
        <Field label="Password">
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Your password"
          />
        </Field>
        {error && <InlineError>{error}</InlineError>}
        <button className="primary-button full-button" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
          <ArrowRight size={16} />
        </button>
      </form>
    </AuthFrame>
  )
}

function Field({
  label,
  children
}: {
  label: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  )
}
function InlineError({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="inline-error" role="alert">
      {children}
    </div>
  )
}

const navGroups: Array<{
  heading: string
  items: Array<{
    label: string
    path: string
    icon: LucideIcon
    permission: keyof AccessSummary
    active?: boolean
    enabled?: boolean
    phase?: number
  }>
}> = [
  {
    heading: 'SERVICE',
    items: [
      {
        label: 'Dashboard',
        path: '/app',
        icon: LayoutDashboard,
        permission: 'dashboard',
        active: true
      },
      {
        label: 'Point of sale',
        path: '/app/pos',
        icon: ShoppingBag,
        permission: 'pos',
        enabled: true
      },
      { label: 'Tables', path: '/app/tables', icon: Table2, permission: 'tables', enabled: true },
      { label: 'Orders', path: '/app/orders', icon: FileText, permission: 'orders', enabled: true }
    ]
  },
  {
    heading: 'MANAGEMENT',
    items: [
      { label: 'Menu', path: '/app/menu', icon: Utensils, permission: 'menu', enabled: true },
      {
        label: 'Inventory',
        path: '/app/inventory',
        icon: Boxes,
        permission: 'inventory',
        enabled: true
      },
      {
        label: 'Purchases',
        path: '/app/purchases',
        icon: PackageCheck,
        permission: 'purchases',
        enabled: true
      },
      {
        label: 'Expenses',
        path: '/app/expenses',
        icon: Banknote,
        permission: 'expenses',
        enabled: true
      },
      {
        label: 'Reports',
        path: '/app/reports',
        icon: BarChart3,
        permission: 'reports',
        enabled: true
      }
    ]
  }
]

function AppShell({
  auth,
  onAuthenticated
}: {
  auth: AuthState
  onAuthenticated: AuthCall
}): React.JSX.Element {
  const user = auth.user!
  const access = auth.access!
  const location = useLocation()
  const navigate = useNavigate()
  const [profileOpen, setProfileOpen] = useState(false)
  const [logoutBusy, setLogoutBusy] = useState(false)
  const activeTitle = useMemo(() => {
    if (location.pathname === '/app') return 'Dashboard'
    if (location.pathname.includes('/employees')) return 'Employees'
    if (location.pathname.includes('/pos')) return 'Point of sale'
    if (location.pathname.includes('/tables')) return 'Tables'
    if (location.pathname.includes('/orders')) return 'Orders'
    if (location.pathname.includes('/menu')) return 'Menu'
    if (location.pathname.includes('/settings')) return 'Settings'
    return 'Workspace'
  }, [location.pathname])

  async function logout(): Promise<void> {
    setLogoutBusy(true)
    try {
      onAuthenticated(readResult(await window.restaurant.auth.logout()))
      navigate('/login')
    } finally {
      setLogoutBusy(false)
    }
  }

  return (
    <div className="app-frame">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <BrandMark />
          <div>
            <span className="brand-name">mise.</span>
            <span className="brand-caption">RESTAURANT DESK</span>
          </div>
        </div>
        <button className="venue-switch">
          <span className="venue-icon">
            <Store size={17} />
          </span>
          <span className="venue-text">
            <strong>My restaurant</strong>
            <small>Local workspace</small>
          </span>
          <ChevronDown size={15} />
        </button>
        <div className="side-scroll">
          {navGroups.map((group) => (
            <div className="nav-group" key={group.heading}>
              <div className="nav-heading">{group.heading}</div>
              {group.items
                .filter((item) => access[item.permission as keyof typeof access])
                .map((item) => {
                  const Icon = item.icon
                  const enabled = item.active || item.enabled
                  return enabled ? (
                    <NavLink
                      key={item.label}
                      to={item.path}
                      end={item.path === '/app'}
                      className={({ isActive }) => `nav-item${isActive ? ' selected' : ''}`}
                    >
                      <Icon size={17} strokeWidth={1.8} />
                      <span>{item.label}</span>
                    </NavLink>
                  ) : (
                    <button
                      key={item.label}
                      className="nav-item nav-disabled"
                      title={`Planned for Phase ${item.phase}`}
                      disabled
                    >
                      <Icon size={17} strokeWidth={1.8} />
                      <span>{item.label}</span>
                      <span className="nav-phase">P{item.phase}</span>
                    </button>
                  )
                })}
            </div>
          ))}
          <div className="nav-group">
            <div className="nav-heading">PEOPLE & SETUP</div>
            {access.employees && (
              <NavLink
                to="/app/employees"
                className={({ isActive }) => `nav-item${isActive ? ' selected' : ''}`}
              >
                <Users size={17} strokeWidth={1.8} />
                <span>Employees</span>
              </NavLink>
            )}
            {access.settings && (
              <NavLink
                to="/app/settings"
                className={({ isActive }) => `nav-item${isActive ? ' selected' : ''}`}
              >
                <Settings2 size={17} strokeWidth={1.8} />
                <span>Settings</span>
              </NavLink>
            )}
          </div>
        </div>
        <div className="sidebar-bottom">
          <button className="profile-card" onClick={() => setProfileOpen((open) => !open)}>
            <span className="avatar">{initials(user.name)}</span>
            <span className="profile-copy">
              <strong>{user.name}</strong>
              <small>{user.role[0] + user.role.slice(1).toLowerCase()}</small>
            </span>
            <Ellipsis size={18} />
          </button>
          {profileOpen && (
            <div className="profile-menu">
              <div className="profile-menu-meta">
                <strong>{user.name}</strong>
                <span>@{user.username}</span>
              </div>
              <button onClick={() => void logout()} disabled={logoutBusy}>
                <LogOut size={15} />
                {logoutBusy ? 'Signing out…' : 'Sign out'}
              </button>
            </div>
          )}
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <span className="crumb-slash">/</span>
            <strong>{activeTitle}</strong>
          </div>
          <div className="topbar-right">
            <span className="date-label">
              <Clock3 size={15} />
              {new Intl.DateTimeFormat('en-GB', {
                weekday: 'short',
                day: 'numeric',
                month: 'short'
              }).format(new Date())}
            </span>
            <span className="top-divider" />
            <span className="online-state">
              <span /> All data stored locally
            </span>
            <span className="top-avatar">{initials(user.name)}</span>
          </div>
        </header>
        <div className="page-scroll">
          <Routes>
            <Route index element={<Dashboard userName={user.name} role={user.role} />} />
            <Route
              path="employees"
              element={access.employees ? <EmployeesPage /> : <Navigate to="/app" replace />}
            />
            <Route
              path="pos"
              element={<PosPage key={location.search} canDiscount={user.role !== 'CASHIER'} />}
            />
            <Route path="tables" element={<TablesPage canManage={user.role !== 'CASHIER'} />} />
            <Route
              path="orders"
              element={<OrdersPage userId={user.id} canEditAny={user.role !== 'CASHIER'} />}
            />
            <Route
              path="menu"
              element={access.menu ? <MenuPage /> : <Navigate to="/app" replace />}
            />
            <Route
              path="inventory"
              element={access.inventory ? <InventoryPage /> : <Navigate to="/app" replace />}
            />
            <Route
              path="purchases"
              element={access.purchases ? <PurchasesPage /> : <Navigate to="/app" replace />}
            />
            <Route
              path="expenses"
              element={access.expenses ? <ExpensesPage /> : <Navigate to="/app" replace />}
            />
            <Route
              path="reports"
              element={access.reports ? <ReportsPage /> : <Navigate to="/app" replace />}
            />
            <Route
              path="settings"
              element={access.settings ? <SettingsPage /> : <Navigate to="/app" replace />}
            />
            <Route path="*" element={<Navigate to="/app" replace />} />
          </Routes>
        </div>
      </main>
    </div>
  )
}

function Dashboard({ userName, role }: { userName: string; role: UserRole }): React.JSX.Element {
  const navigate = useNavigate()
  const first = userName.trim().split(/\s+/)[0]
  const [overview, setOverview] = useState<DashboardOverview | null>(null)
  const [dashboardError, setDashboardError] = useState('')
  useEffect(() => {
    const handle = window.setTimeout(() => {
      void window.restaurant.reports
        .dashboard()
        .then(readResult)
        .then(setOverview)
        .catch((error: unknown) => {
          setDashboardError(
            error instanceof Error ? error.message : 'Dashboard data could not be loaded.'
          )
        })
    }, 0)
    return () => window.clearTimeout(handle)
  }, [])
  return (
    <div className="dashboard-page">
      <div className="welcome-row">
        <div>
          <div className="eyebrow dashboard-eyebrow">
            {new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'Africa/Algiers' })
              .format(new Date())
              .toUpperCase()}{' '}
            SERVICE <span className="eyebrow-dot" /> PHASE 05
          </div>
          <h1>
            Good day, {first}
            <span className="wave">✳</span>
          </h1>
          <p>Today’s restaurant activity, based on recorded orders and stock.</p>
        </div>
        <div className="welcome-actions">
          <span className="local-chip">
            <ShieldCheck size={15} />
            Private & local
          </span>
          <button className="quiet-button" title="Your restaurant workspace is ready for setup">
            <Activity size={16} />
            Workspace ready
          </button>
        </div>
      </div>
      <div className="foundation-banner">
        <div className="banner-symbol">
          <Sparkles size={21} />
        </div>
        <div className="banner-copy">
          <span className="banner-kicker">LIVE BUSINESS OVERVIEW</span>
          <h2>Today at your restaurant.</h2>
          <p>
            Revenue reflects completed orders. Collected payments and drawer totals are tracked
            separately.
          </p>
        </div>
        <div className="banner-status">
          <BadgeCheck size={15} /> Operations <span>05 / 06</span>
        </div>
        <div className="banner-orbit orbit-one" />
        <div className="banner-orbit orbit-two" />
      </div>
      <div className="section-title-row">
        <div>
          <h2>Workspace overview</h2>
          <p>{overview?.businessDate ?? 'Loading current business day…'} · Africa/Algiers</p>
        </div>
        <span className="section-caption">
          <LockKeyhole size={13} />
          Database values only
        </span>
      </div>
      {dashboardError && (
        <div className="phase-error" role="alert">
          {dashboardError}
          <button onClick={() => window.location.reload()}>Retry</button>
        </div>
      )}
      <div className="overview-grid">
        <OverviewCard
          icon={<Banknote size={17} />}
          color="green"
          label="Today’s revenue"
          value={overview ? formatMoney(overview.revenueMinor) : '—'}
          detail="Completed orders"
        />
        <OverviewCard
          icon={<ShoppingBag size={17} />}
          color="blue"
          label="Completed orders"
          value={overview ? String(overview.completedOrderCount) : '—'}
          detail="Today"
        />
        <OverviewCard
          icon={<Activity size={17} />}
          color="plum"
          label="Average order"
          value={overview ? formatMoney(overview.averageOrderMinor) : '—'}
          detail="Completed orders today"
        />
        <OverviewCard
          icon={<Clock3 size={17} />}
          color="amber"
          label="Unpaid orders"
          value={overview ? String(overview.unpaidOrderCount) : '—'}
          detail="Open with no payment"
        />
        <OverviewCard
          icon={<Clock3 size={17} />}
          color="plum"
          label="Partially paid"
          value={overview ? String(overview.partiallyPaidOrderCount) : '—'}
          detail="Open with a balance due"
        />
        <OverviewCard
          icon={<Boxes size={17} />}
          color="amber"
          label="Low-stock items"
          value={overview ? String(overview.lowStockCount) : '—'}
          detail="At or below threshold"
        />
      </div>
      <div className="lower-grid">
        <section className="panel next-panel">
          <div className="panel-header">
            <div>
              <span className="panel-overline">BEST SELLERS TODAY</span>
              <h3>Most ordered items</h3>
            </div>
            <span className="phase-tag">COMPLETED ORDERS</span>
          </div>
          <p className="panel-intro">
            Item quantities and line totals from completed orders today.
          </p>
          <div className="next-list">
            {!overview?.bestSellingItems.length ? (
              <p className="panel-intro">No completed item sales recorded yet today.</p>
            ) : (
              overview.bestSellingItems.map((item) => (
                <NextStep
                  key={item.name}
                  icon={<Utensils size={16} />}
                  title={item.name}
                  detail={`${item.quantity} sold · ${formatMoney(item.revenueMinor)} before order discounts`}
                />
              ))
            )}
          </div>
          <button className="text-button" onClick={() => navigate('/app/orders')}>
            Open the orders list <ArrowRight size={15} />
          </button>
        </section>
        <section className="panel status-panel">
          <div className="panel-header">
            <div>
              <span className="panel-overline">RECENT ACTIVITY</span>
              <h3>Recorded actions</h3>
            </div>
            <span className="status-live">
              <span /> LOCAL
            </span>
          </div>
          <div className="status-graphic">
            <div className="status-ring">
              <div className="status-ring-inner">
                <Store size={27} />
                <span>LOCAL</span>
              </div>
            </div>
            <div className="status-caption">
              <strong>Restaurant activity</strong>
              <span>Recent audited actions, newest first.</span>
            </div>
          </div>
          <div className="status-rows">
            {!overview?.recentActivity.length ? (
              <div>
                <span>No recent actions recorded.</span>
                <b>—</b>
              </div>
            ) : (
              overview.recentActivity.map((activity, index) => (
                <div key={`${activity.createdAt}-${index}`}>
                  <span>
                    {activity.action.replaceAll('_', ' ').toLowerCase()}
                    {activity.userName ? ` · ${activity.userName}` : ''}
                  </span>
                  <b>
                    {new Date(activity.createdAt).toLocaleTimeString('en-GB', {
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </b>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
      <div className="dashboard-footer">
        <span>
          mise. <i>·</i> Restaurant Desktop
        </span>
        <span>
          {role[0] + role.slice(1).toLowerCase()} view <i>·</i> {new Date().getFullYear()}
        </span>
      </div>
    </div>
  )
}

function OverviewCard({
  icon,
  color,
  label,
  value,
  detail
}: {
  icon: React.ReactNode
  color: string
  label: string
  value: string
  detail: string
}): React.JSX.Element {
  return (
    <div className="overview-card">
      <div className={`overview-icon ${color}`}>{icon}</div>
      <span className="overview-label">{label}</span>
      <strong className="overview-value">{value}</strong>
      <span className="overview-detail">{detail}</span>
    </div>
  )
}
function NextStep({
  icon,
  title,
  detail
}: {
  icon: React.ReactNode
  title: string
  detail: string
}): React.JSX.Element {
  return (
    <div className="next-step">
      <span className="next-icon">{icon}</span>
      <span>
        <strong>{title}</strong>
        <small>{detail}</small>
      </span>
      <ArrowRight size={15} />
    </div>
  )
}

function EmployeesPage(): React.JSX.Element {
  const [employees, setEmployees] = useState<EmployeeRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [modal, setModal] = useState<'create' | 'edit' | 'reset' | null>(null)
  const [selected, setSelected] = useState<EmployeeRecord | null>(null)
  const [busyId, setBusyId] = useState('')

  const load = useCallback(async () => {
    try {
      setEmployees(readResult(await window.restaurant.employees.list()))
      setError('')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not load employees.')
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    let cancelled = false
    void window.restaurant.employees
      .list()
      .then(readResult)
      .then((rows) => {
        if (!cancelled) {
          setEmployees(rows)
          setError('')
        }
      })
      .catch((reason: unknown) => {
        if (!cancelled)
          setError(reason instanceof Error ? reason.message : 'Could not load employees.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])
  const filtered = employees.filter((employee) =>
    `${employee.name} ${employee.username} ${employee.role}`
      .toLowerCase()
      .includes(search.toLowerCase())
  )
  function openModal(kind: 'create' | 'edit' | 'reset', employee?: EmployeeRecord): void {
    setSelected(employee ?? null)
    setModal(kind)
  }
  async function setActive(employee: EmployeeRecord): Promise<void> {
    if (
      employee.isActive &&
      !window.confirm(`Deactivate ${employee.name}? They will no longer be able to sign in.`)
    )
      return
    setBusyId(employee.id)
    setError('')
    try {
      readResult(
        await window.restaurant.employees.setActive({
          id: employee.id,
          isActive: !employee.isActive
        })
      )
      await load()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not update employee.')
    } finally {
      setBusyId('')
    }
  }

  return (
    <div className="employees-page">
      <div className="employees-heading">
        <div>
          <div className="eyebrow dashboard-eyebrow">PEOPLE & ACCESS</div>
          <h1>Employees</h1>
          <p>Manage the accounts that can access this restaurant computer.</p>
        </div>
        <button className="primary-button" onClick={() => openModal('create')}>
          <Plus size={16} />
          Add employee
        </button>
      </div>
      <div className="employee-summary">
        <div>
          <span className="summary-icon">
            <Users size={17} />
          </span>
          <span>
            <strong>{employees.length} accounts</strong>
            <small>Administrator and staff access</small>
          </span>
        </div>
        <div className="summary-divider" />
        <div>
          <span className="summary-icon active">
            <UserRound size={17} />
          </span>
          <span>
            <strong>{employees.filter((e) => e.isActive).length} active</strong>
            <small>Can sign in now</small>
          </span>
        </div>
        <div className="summary-note">
          <ShieldCheck size={15} />
          Changes are recorded in the audit log
        </div>
      </div>
      <section className="panel employee-panel">
        <div className="employee-toolbar">
          <div>
            <span className="panel-overline">TEAM DIRECTORY</span>
            <h3>Team members</h3>
          </div>
          <label className="search-box">
            <Search size={15} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search team"
            />
          </label>
        </div>
        {error && (
          <div className="table-error">
            <span>{error}</span>
            <button onClick={() => void load()}>Try again</button>
          </div>
        )}
        <div className="employee-table-wrap">
          <table className="employee-table">
            <thead>
              <tr>
                <th>EMPLOYEE</th>
                <th>ROLE</th>
                <th>STATUS</th>
                <th>ADDED</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="table-empty">
                    <span className="spinner" /> Loading team…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="table-empty">
                    {search
                      ? 'No team members match this search.'
                      : 'No employees yet. Add your first staff account.'}
                  </td>
                </tr>
              ) : (
                filtered.map((employee) => (
                  <tr key={employee.id} className={!employee.isActive ? 'inactive-row' : ''}>
                    <td>
                      <div className="employee-cell">
                        <span className={`avatar employee-avatar ${employee.role.toLowerCase()}`}>
                          {initials(employee.name)}
                        </span>
                        <span>
                          <strong>{employee.name}</strong>
                          <small>@{employee.username}</small>
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className={`role-pill ${employee.role.toLowerCase()}`}>
                        {roleLabel(employee.role)}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`account-state ${employee.isActive ? 'enabled' : 'disabled'}`}
                      >
                        <i />
                        {employee.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="date-cell">
                      {new Intl.DateTimeFormat('en-GB', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric'
                      }).format(new Date(employee.createdAt))}
                    </td>
                    <td>
                      <div className="row-actions">
                        {employee.role !== 'ADMIN' && (
                          <>
                            <button
                              title="Edit employee"
                              onClick={() => openModal('edit', employee)}
                            >
                              <SlidersHorizontal size={15} />
                            </button>
                            <button
                              title="Reset password"
                              onClick={() => openModal('reset', employee)}
                            >
                              <LockKeyhole size={15} />
                            </button>
                            <button
                              title={
                                employee.isActive ? 'Deactivate employee' : 'Activate employee'
                              }
                              disabled={busyId === employee.id}
                              onClick={() => void setActive(employee)}
                            >
                              {employee.isActive ? (
                                <UserRound size={15} />
                              ) : (
                                <BadgeCheck size={15} />
                              )}
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="table-foot">
          <span>Accounts are stored locally on this computer.</span>
          <span>{filtered.length} shown</span>
        </div>
      </section>
      <div className="employee-note">
        <ShieldCheck size={16} />
        <span>
          <strong>Admin managed</strong> Only an administrator can add staff or change access.
          Passwords are hashed before storage.
        </span>
      </div>
      {modal && (
        <EmployeeModal
          kind={modal}
          employee={selected}
          onClose={() => setModal(null)}
          onSaved={() => {
            setModal(null)
            void load()
          }}
        />
      )}
    </div>
  )
}

function EmployeeModal({
  kind,
  employee,
  onClose,
  onSaved
}: {
  kind: 'create' | 'edit' | 'reset'
  employee: EmployeeRecord | null
  onClose: () => void
  onSaved: () => void
}): React.JSX.Element {
  const [form, setForm] = useState({
    name: employee?.name ?? '',
    username: employee?.username ?? '',
    password: '',
    role: (employee?.role === 'MANAGER' ? 'MANAGER' : 'CASHIER') as 'MANAGER' | 'CASHIER'
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const title =
    kind === 'create' ? 'Add employee' : kind === 'edit' ? 'Edit employee' : 'Reset password'
  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      if (kind === 'create') readResult(await window.restaurant.employees.create(form))
      else if (kind === 'edit' && employee)
        readResult(
          await window.restaurant.employees.update({
            id: employee.id,
            name: form.name,
            role: form.role
          })
        )
      else if (kind === 'reset' && employee)
        readResult(
          await window.restaurant.employees.resetPassword({
            id: employee.id,
            password: form.password
          })
        )
      onSaved()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save changes.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <section
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="employee-modal-title"
      >
        <div className="modal-header">
          <div>
            <span className="panel-overline">TEAM ACCESS</span>
            <h2 id="employee-modal-title">{title}</h2>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <form className="modal-form" onSubmit={submit}>
          {kind !== 'reset' ? (
            <>
              <Field label="Full name">
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  autoFocus
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Employee name"
                />
              </Field>
              <Field label="Username">
                <input
                  required
                  minLength={3}
                  maxLength={32}
                  pattern="[A-Za-z0-9._-]+"
                  disabled={kind === 'edit'}
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  placeholder="Choose a login name"
                />
              </Field>
              <Field label="Access role">
                <select
                  value={form.role}
                  onChange={(e) =>
                    setForm({ ...form, role: e.target.value as 'MANAGER' | 'CASHIER' })
                  }
                >
                  <option value="CASHIER">Cashier · POS, tables and orders</option>
                  <option value="MANAGER">Manager · operations and reports</option>
                </select>
              </Field>
            </>
          ) : (
            <>
              <p className="modal-description">
                Set a temporary password for <strong>{employee?.name}</strong>. Ask them to keep it
                private.
              </p>
              <Field label="New password">
                <input
                  type="password"
                  autoFocus
                  required
                  minLength={12}
                  maxLength={128}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="At least 12 characters"
                />
              </Field>
            </>
          )}
          {kind === 'create' && (
            <Field label="Temporary password">
              <input
                type="password"
                required
                minLength={12}
                maxLength={128}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="At least 12 characters"
              />
            </Field>
          )}
          {error && <InlineError>{error}</InlineError>}
          <div className="modal-actions">
            <button className="quiet-button" type="button" onClick={onClose}>
              Cancel
            </button>
            <button className="primary-button" disabled={busy}>
              {busy
                ? 'Saving…'
                : kind === 'reset'
                  ? 'Reset password'
                  : kind === 'edit'
                    ? 'Save changes'
                    : 'Add employee'}
              <ArrowRight size={15} />
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}

function BrandMark(): React.JSX.Element {
  return (
    <span className="brand-mark">
      <CookingPot size={19} strokeWidth={2} />
      <i />
    </span>
  )
}
function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}
function roleLabel(role: UserRole): string {
  return role[0] + role.slice(1).toLowerCase()
}

export default App
