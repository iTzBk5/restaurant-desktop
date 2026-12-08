export type UserRole = 'ADMIN' | 'MANAGER' | 'CASHIER'

export interface PublicUser {
  id: string
  name: string
  username: string
  role: UserRole
}

export interface AccessSummary {
  dashboard: boolean
  pos: boolean
  tables: boolean
  orders: boolean
  menu: boolean
  inventory: boolean
  purchases: boolean
  expenses: boolean
  reports: boolean
  employees: boolean
  settings: boolean
}

export interface AuthState {
  isInitialized: boolean
  user: PublicUser | null
  access: AccessSummary | null
}

export interface EmployeeRecord extends PublicUser {
  isActive: boolean
  createdAt: string
}

export type ApiResult<T> =
  { success: true; data: T } | { success: false; error: { code: string; message: string } }

export interface CreateEmployeeInput {
  name: string
  username: string
  password: string
  role: Exclude<UserRole, 'ADMIN'>
}

export interface UpdateEmployeeInput {
  id: string
  name: string
  role: Exclude<UserRole, 'ADMIN'>
}

export interface MenuCategory {
  id: string
  name: string
  description: string | null
  sortOrder: number
  isActive: boolean
}

export interface MenuModifierOption {
  id: string
  name: string
  extraPriceMinor: number
  isActive: boolean
}

export interface MenuModifierGroup {
  id: string
  name: string
  isRequired: boolean
  minSelections: number
  maxSelections: number
  isActive: boolean
  options: MenuModifierOption[]
}

export interface MenuItemRecord {
  id: string
  categoryId: string
  categoryName: string
  name: string
  description: string | null
  priceMinor: number
  imagePath: string | null
  isAvailable: boolean
  isActive: boolean
  modifierGroups: MenuModifierGroup[]
}

export interface MenuCatalog {
  categories: MenuCategory[]
  items: MenuItemRecord[]
  modifierGroups: MenuModifierGroup[]
}

export interface MenuCategoryInput {
  id?: string
  name: string
  description?: string
  sortOrder: number
}

export interface MenuModifierGroupInput {
  id?: string
  name: string
  isRequired: boolean
  minSelections: number
  maxSelections: number
  options: Array<{ id?: string; name: string; extraPriceMinor: number; isActive: boolean }>
}

export interface MenuItemInput {
  id?: string
  categoryId: string
  name: string
  description?: string
  priceMinor: number
  imagePath?: string | null
  modifierGroupIds: string[]
  isAvailable: boolean
}

export interface RestaurantTableRecord {
  id: string
  name: string
  capacity: number
  sectionName: string | null
  sortOrder: number
  isActive: boolean
  activeOrder: { id: string; orderNumber: string; totalMinor: number } | null
}

export interface RestaurantTableInput {
  id?: string
  name: string
  capacity: number
  sectionName?: string
  sortOrder: number
  isActive: boolean
}

export type OrderType = 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY'
export type OrderStatus = 'OPEN' | 'COMPLETED' | 'CANCELLED'
export type PaymentMethod = 'CASH' | 'CARD' | 'OTHER'
export type PaymentStatus = 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'REFUNDED' | 'PARTIALLY_REFUNDED'

export interface PaymentRecord {
  id: string
  method: PaymentMethod
  amountMinor: number
  tenderedMinor: number | null
  changeMinor: number
  refundedMinor: number
  reference: string | null
  createdAt: string
  userName: string
}

export interface PaymentSummary {
  status: PaymentStatus
  paidMinor: number
  refundedMinor: number
  dueMinor: number
  payments: PaymentRecord[]
}

export interface CashSessionRecord {
  id: string
  status: 'OPEN' | 'CLOSED'
  openingCashMinor: number
  expectedCashMinor: number
  closingCashMinor: number | null
  differenceMinor: number | null
  openedAt: string
  openedByName: string
}

export type StockMovementReason =
  'PURCHASE' | 'MANUAL_INCREASE' | 'MANUAL_DECREASE' | 'WASTE' | 'CORRECTION'
export type PurchaseStatus = 'DRAFT' | 'RECEIVED' | 'CANCELLED'

export interface IngredientRecord {
  id: string
  name: string
  baseUnit: string
  stockQuantityBase: number
  minimumStockBase: number
  isActive: boolean
  lowStock: boolean
  updatedAt: string
}

export interface StockMovementRecord {
  id: string
  ingredientId: string
  ingredientName: string
  baseUnit: string
  quantityDeltaBase: number
  reason: StockMovementReason
  referenceType: string | null
  referenceId: string | null
  note: string | null
  createdAt: string
  createdByName: string
}

export interface InventoryCatalog {
  items: IngredientRecord[]
  recentMovements: StockMovementRecord[]
  lowStockCount: number
}

export interface IngredientInput {
  id?: string
  name: string
  baseUnit: string
  minimumStockBase: number
}

export interface SupplierRecord {
  id: string
  name: string
  phone: string | null
  email: string | null
  address: string | null
  notes: string | null
  isActive: boolean
}

export interface SupplierInput {
  id?: string
  name: string
  phone?: string
  email?: string
  address?: string
  notes?: string
}

export interface PurchaseItemRecord {
  id: string
  ingredientId: string
  ingredientName: string
  baseUnit: string
  quantityBase: number
  unitCostMinor: number
  lineTotalMinor: number
}

export interface PurchaseRecord {
  id: string
  supplierId: string | null
  supplierName: string | null
  createdByName: string
  status: PurchaseStatus
  totalMinor: number
  notes: string | null
  createdAt: string
  receivedAt: string | null
  items: PurchaseItemRecord[]
}

export interface ExpenseRecord {
  id: string
  description: string
  category: string
  amountMinor: number
  date: string
  paymentMethod: PaymentMethod | null
  notes: string | null
  createdByName: string
  createdAt: string
  updatedAt: string
}

export interface ExpenseInput {
  id?: string
  description: string
  category: string
  amountMinor: number
  date: string
  paymentMethod?: PaymentMethod
  notes?: string
}

export interface DashboardOverview {
  businessDate: string
  revenueMinor: number
  completedOrderCount: number
  averageOrderMinor: number
  unpaidOrderCount: number
  partiallyPaidOrderCount: number
  lowStockCount: number
  bestSellingItems: Array<{ name: string; quantity: number; revenueMinor: number }>
  recentActivity: Array<{
    action: string
    entityType: string
    userName: string | null
    createdAt: string
  }>
}

export interface ReportDateRange {
  from: string
  to: string
}

export interface SalesReport {
  from: string
  to: string
  timeZone: string
  revenueMinor: number
  completedOrderCount: number
  averageOrderMinor: number
  discountMinor: number
  taxMinor: number
  cancelledOrderCount: number
  collectedMinor: number
  refundedMinor: number
  cashCollectedMinor: number
  paymentsByMethod: Array<{
    method: PaymentMethod
    grossMinor: number
    refundedMinor: number
    netMinor: number
  }>
  expensesMinor: number
  expensesByCategory: Array<{ category: string; amountMinor: number }>
  receivedPurchaseCostMinor: number
  salesByItem: Array<{
    name: string
    categoryName: string | null
    quantity: number
    revenueMinor: number
  }>
  stockMovements: Array<{
    reason: StockMovementReason
    ingredientName: string
    baseUnit: string
    quantityDeltaBase: number
    movementCount: number
  }>
  currentStock: Array<{
    name: string
    baseUnit: string
    stockQuantityBase: number
    minimumStockBase: number
    lowStock: boolean
  }>
  closedCashSessions: Array<{
    openedAt: string
    closedAt: string | null
    expectedCashMinor: number | null
    countedCashMinor: number | null
    differenceMinor: number | null
  }>
}

export interface BackupStatus {
  latestPath: string | null
  latestCreatedAt: string | null
  latestSizeBytes: number | null
  automaticBackupDate: string | null
}

export interface BackupResult {
  cancelled: boolean
  path?: string
  sizeBytes?: number
}

export interface PurchaseInput {
  id?: string
  supplierId?: string
  notes?: string
  items: Array<{ ingredientId: string; quantityBase: number; unitCostMinor: number }>
}

export interface OrderItemModifierRecord {
  id: string
  modifierOptionId: string | null
  nameSnapshot: string
  extraPriceMinor: number
  quantity: number
}

export interface OrderItemRecord {
  id: string
  menuItemId: string | null
  nameSnapshot: string
  unitPriceMinor: number
  quantity: number
  lineTotalMinor: number
  notes: string | null
  modifiers: OrderItemModifierRecord[]
}

export interface OrderRecord {
  id: string
  orderNumber: string
  type: OrderType
  tableId: string | null
  tableName: string | null
  createdById: string
  createdByName: string
  status: OrderStatus
  subtotalMinor: number
  discountMinor: number
  taxMinor: number
  totalMinor: number
  customerName: string | null
  customerPhone: string | null
  deliveryAddress: string | null
  notes: string | null
  createdAt: string
  updatedAt: string
  items: OrderItemRecord[]
  payment: PaymentSummary
}

export interface OrderWriteInput {
  id?: string
  type: OrderType
  tableId?: string
  customerName?: string
  customerPhone?: string
  deliveryAddress?: string
  notes?: string
  discountMinor: number
  items: Array<{
    orderItemId?: string
    menuItemId: string
    quantity: number
    modifierOptionIds: string[]
    notes?: string
  }>
}

export interface RestaurantApi {
  auth: {
    getState(): Promise<ApiResult<AuthState>>
    setupAdmin(input: {
      name: string
      username: string
      password: string
    }): Promise<ApiResult<AuthState>>
    login(input: { username: string; password: string }): Promise<ApiResult<AuthState>>
    logout(): Promise<ApiResult<AuthState>>
  }
  employees: {
    list(): Promise<ApiResult<EmployeeRecord[]>>
    create(input: CreateEmployeeInput): Promise<ApiResult<EmployeeRecord>>
    update(input: UpdateEmployeeInput): Promise<ApiResult<EmployeeRecord>>
    setActive(input: { id: string; isActive: boolean }): Promise<ApiResult<EmployeeRecord>>
    resetPassword(input: { id: string; password: string }): Promise<ApiResult<{ id: string }>>
  }
  menu: {
    getCatalog(): Promise<ApiResult<MenuCatalog>>
    saveCategory(input: MenuCategoryInput): Promise<ApiResult<MenuCategory>>
    setCategoryActive(input: { id: string; isActive: boolean }): Promise<ApiResult<MenuCategory>>
    saveModifierGroup(input: MenuModifierGroupInput): Promise<ApiResult<MenuModifierGroup>>
    setModifierGroupActive(input: {
      id: string
      isActive: boolean
    }): Promise<ApiResult<MenuModifierGroup>>
    saveItem(input: MenuItemInput): Promise<ApiResult<MenuItemRecord>>
    setItemActive(input: { id: string; isActive: boolean }): Promise<ApiResult<MenuItemRecord>>
  }
  tables: {
    list(): Promise<ApiResult<RestaurantTableRecord[]>>
    save(input: RestaurantTableInput): Promise<ApiResult<RestaurantTableRecord>>
    setActive(input: { id: string; isActive: boolean }): Promise<ApiResult<RestaurantTableRecord>>
  }
  orders: {
    list(input?: { search?: string }): Promise<ApiResult<OrderRecord[]>>
    get(input: { id: string }): Promise<ApiResult<OrderRecord>>
    save(input: OrderWriteInput): Promise<ApiResult<OrderRecord>>
    recordPayment(input: {
      orderId: string
      method: PaymentMethod
      amountMinor: number
      tenderedMinor?: number
      reference?: string
    }): Promise<ApiResult<OrderRecord>>
    refund(input: {
      paymentId: string
      amountMinor: number
      reason: string
    }): Promise<ApiResult<OrderRecord>>
    complete(input: { orderId: string }): Promise<ApiResult<OrderRecord>>
    cancel(input: { orderId: string; reason: string }): Promise<ApiResult<OrderRecord>>
    printReceipt(input: { orderId: string }): Promise<ApiResult<{ printed: boolean }>>
  }
  cash: {
    current(): Promise<ApiResult<CashSessionRecord | null>>
    open(input: { openingCashMinor: number }): Promise<ApiResult<CashSessionRecord>>
    close(input: { closingCashMinor: number }): Promise<ApiResult<CashSessionRecord>>
    movement(input: {
      type: 'ADDITION' | 'WITHDRAWAL'
      amountMinor: number
      reason: string
    }): Promise<ApiResult<CashSessionRecord>>
  }
  inventory: {
    getCatalog(input?: { search?: string }): Promise<ApiResult<InventoryCatalog>>
    saveIngredient(input: IngredientInput): Promise<ApiResult<IngredientRecord>>
    setIngredientActive(input: {
      id: string
      isActive: boolean
    }): Promise<ApiResult<IngredientRecord>>
    adjustStock(input: {
      ingredientId: string
      quantityDeltaBase: number
      reason: Exclude<StockMovementReason, 'PURCHASE'>
      note: string
    }): Promise<ApiResult<StockMovementRecord>>
  }
  purchasing: {
    listSuppliers(input?: { search?: string }): Promise<ApiResult<SupplierRecord[]>>
    saveSupplier(input: SupplierInput): Promise<ApiResult<SupplierRecord>>
    setSupplierActive(input: { id: string; isActive: boolean }): Promise<ApiResult<SupplierRecord>>
    listPurchases(input?: { search?: string }): Promise<ApiResult<PurchaseRecord[]>>
    saveDraft(input: PurchaseInput): Promise<ApiResult<PurchaseRecord>>
    receive(input: { id: string }): Promise<ApiResult<PurchaseRecord>>
    cancel(input: { id: string }): Promise<ApiResult<PurchaseRecord>>
  }
  expenses: {
    list(input: ReportDateRange): Promise<ApiResult<ExpenseRecord[]>>
    save(input: ExpenseInput): Promise<ApiResult<ExpenseRecord>>
  }
  reports: {
    dashboard(): Promise<ApiResult<DashboardOverview>>
    sales(input: ReportDateRange): Promise<ApiResult<SalesReport>>
  }
  backup: {
    status(): Promise<ApiResult<BackupStatus>>
    create(): Promise<ApiResult<BackupResult>>
    restore(): Promise<ApiResult<BackupResult>>
  }
}
