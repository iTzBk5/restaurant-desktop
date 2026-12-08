import { app, ipcMain, type BrowserWindow, type IpcMainInvokeEvent } from 'electron'
import { z } from 'zod'
import type { ApiResult } from '../../shared/api'
import { AuthService } from '../auth/auth.service'
import { AppError } from '../errors/app-error'
import { MenuService } from '../services/menu.service'
import { OrderService } from '../services/order.service'
import { TablesService } from '../services/tables.service'
import { PaymentsService } from '../services/payments.service'
import { ReceiptPrinterService } from '../services/receipt-printer.service'
import { InventoryService } from '../services/inventory.service'
import { PurchasingService } from '../services/purchasing.service'
import { ExpensesService } from '../services/expenses.service'
import { ReportsService } from '../services/reports.service'
import { BackupService } from '../services/backup.service'
import type { PrismaClient } from '../generated/prisma/client'

const nameSchema = z.string().trim().min(2).max(80)
const usernameSchema = z
  .string()
  .trim()
  .min(3)
  .max(32)
  .regex(/^[a-zA-Z0-9._-]+$/)
const passwordSchema = z.string().min(12).max(128)
const setupSchema = z.object({
  name: nameSchema,
  username: usernameSchema,
  password: passwordSchema
})
const loginSchema = z.object({
  username: z.string().min(1).max(32),
  password: z.string().min(1).max(128)
})
const createEmployeeSchema = z.object({
  name: nameSchema,
  username: usernameSchema,
  password: passwordSchema,
  role: z.enum(['MANAGER', 'CASHIER'])
})
const updateEmployeeSchema = z.object({
  id: z.string().cuid(),
  name: nameSchema,
  role: z.enum(['MANAGER', 'CASHIER'])
})
const setEmployeeActiveSchema = z.object({ id: z.string().cuid(), isActive: z.boolean() })
const resetPasswordSchema = z.object({ id: z.string().cuid(), password: passwordSchema })
const positiveMoney = z.number().int().min(0).max(2_000_000_000)
const categorySchema = z.object({
  id: z.string().cuid().optional(),
  name: z.string().trim().min(1).max(80),
  description: z.string().max(500).optional(),
  sortOrder: z.number().int().min(0).max(10000)
})
const modifierGroupSchema = z.object({
  id: z.string().cuid().optional(),
  name: z.string().trim().min(1).max(80),
  isRequired: z.boolean(),
  minSelections: z.number().int().min(0).max(20),
  maxSelections: z.number().int().min(1).max(20),
  options: z
    .array(
      z.object({
        id: z.string().cuid().optional(),
        name: z.string().trim().min(1).max(80),
        extraPriceMinor: positiveMoney,
        isActive: z.boolean()
      })
    )
    .min(1)
    .max(50)
})
const menuItemSchema = z.object({
  id: z.string().cuid().optional(),
  categoryId: z.string().cuid(),
  name: z.string().trim().min(1).max(100),
  description: z.string().max(1000).optional(),
  priceMinor: positiveMoney,
  imagePath: z
    .string()
    .max(400_000)
    .regex(/^data:image\/(jpeg|png|webp);base64,/)
    .nullable()
    .optional(),
  modifierGroupIds: z.array(z.string().cuid()).max(50),
  isAvailable: z.boolean()
})
const setEntityActiveSchema = z.object({ id: z.string().cuid(), isActive: z.boolean() })
const tableSchema = z.object({
  id: z.string().cuid().optional(),
  name: z.string().trim().min(1).max(24),
  capacity: z.number().int().min(1).max(50),
  sectionName: z.string().max(80).optional(),
  sortOrder: z.number().int().min(0).max(10000),
  isActive: z.boolean()
})
const orderInputSchema = z.object({
  id: z.string().cuid().optional(),
  type: z.enum(['DINE_IN', 'TAKEAWAY', 'DELIVERY']),
  tableId: z.string().cuid().optional(),
  customerName: z.string().max(120).optional(),
  customerPhone: z.string().max(40).optional(),
  deliveryAddress: z.string().max(500).optional(),
  notes: z.string().max(1000).optional(),
  discountMinor: positiveMoney,
  items: z
    .array(
      z.object({
        orderItemId: z.string().cuid().optional(),
        menuItemId: z.string().cuid(),
        quantity: z.number().int().min(1).max(99),
        modifierOptionIds: z
          .array(z.string().cuid())
          .max(20)
          .refine((ids) => new Set(ids).size === ids.length),
        notes: z.string().max(500).optional()
      })
    )
    .min(1)
    .max(100)
})
const searchOrdersSchema = z.object({ search: z.string().max(100).optional() })
const paymentSchema = z.object({
  orderId: z.string().cuid(),
  method: z.enum(['CASH', 'CARD', 'OTHER']),
  amountMinor: z.number().int().min(1).max(2_000_000_000),
  tenderedMinor: z.number().int().min(1).max(2_000_000_000).optional(),
  reference: z.string().max(120).optional()
})
const refundSchema = z.object({
  paymentId: z.string().cuid(),
  amountMinor: z.number().int().min(1).max(2_000_000_000),
  reason: z.string().trim().min(3).max(500)
})
const orderActionSchema = z.object({ orderId: z.string().cuid() })
const cancelSchema = z.object({
  orderId: z.string().cuid(),
  reason: z.string().trim().min(3).max(500)
})
const amountSchema = z.object({ openingCashMinor: z.number().int().min(0).max(2_000_000_000) })
const closingCashSchema = z.object({ closingCashMinor: z.number().int().min(0).max(2_000_000_000) })
const movementSchema = z.object({
  type: z.enum(['ADDITION', 'WITHDRAWAL']),
  amountMinor: z.number().int().min(1).max(2_000_000_000),
  reason: z.string().trim().min(3).max(500)
})
const searchSchema = z.object({ search: z.string().max(100).optional() })
const ingredientSchema = z.object({
  id: z.string().cuid().optional(),
  name: z.string().trim().min(1).max(100),
  baseUnit: z.string().trim().min(1).max(24),
  minimumStockBase: z.number().int().min(0).max(2_000_000_000)
})
const adjustStockSchema = z.object({
  ingredientId: z.string().cuid(),
  quantityDeltaBase: z
    .number()
    .int()
    .min(-2_000_000_000)
    .max(2_000_000_000)
    .refine((quantity) => quantity !== 0),
  reason: z.enum(['MANUAL_INCREASE', 'MANUAL_DECREASE', 'WASTE', 'CORRECTION']),
  note: z.string().trim().min(3).max(500)
})
const supplierSchema = z.object({
  id: z.string().cuid().optional(),
  name: z.string().trim().min(1).max(100),
  phone: z.string().max(40).optional(),
  email: z.string().email().max(120).optional().or(z.literal('')),
  address: z.string().max(300).optional(),
  notes: z.string().max(1000).optional()
})
const purchaseSchema = z.object({
  id: z.string().cuid().optional(),
  supplierId: z.string().cuid().optional(),
  notes: z.string().max(1000).optional(),
  items: z
    .array(
      z.object({
        ingredientId: z.string().cuid(),
        quantityBase: z.number().int().min(1).max(2_000_000_000),
        unitCostMinor: z.number().int().min(0).max(2_000_000_000)
      })
    )
    .min(1)
    .max(100)
})
const dateRangeSchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
})
const expenseSchema = z.object({
  id: z.string().cuid().optional(),
  description: z.string().trim().min(2).max(160),
  category: z.string().trim().min(2).max(80),
  amountMinor: z.number().int().min(1).max(2_000_000_000),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  paymentMethod: z.enum(['CASH', 'CARD', 'OTHER']).optional(),
  notes: z.string().max(1000).optional()
})

export function registerHandlers(
  window: BrowserWindow,
  auth: AuthService,
  prisma: PrismaClient,
  databasePath: string
): void {
  for (const channel of [
    'auth:get-state',
    'auth:setup-admin',
    'auth:login',
    'auth:logout',
    'employees:list',
    'employees:create',
    'employees:update',
    'employees:set-active',
    'employees:reset-password',
    'menu:get-catalog',
    'menu:save-category',
    'menu:set-category-active',
    'menu:save-modifier-group',
    'menu:set-modifier-group-active',
    'menu:save-item',
    'menu:set-item-active',
    'tables:list',
    'tables:save',
    'tables:set-active',
    'orders:list',
    'orders:get',
    'orders:save',
    'orders:payment',
    'orders:refund',
    'orders:complete',
    'orders:cancel',
    'orders:print-receipt',
    'cash:current',
    'cash:open',
    'cash:close',
    'cash:movement',
    'inventory:catalog',
    'inventory:save-ingredient',
    'inventory:set-active',
    'inventory:adjust',
    'purchasing:list-suppliers',
    'purchasing:save-supplier',
    'purchasing:set-supplier-active',
    'purchasing:list',
    'purchasing:save-draft',
    'purchasing:receive',
    'purchasing:cancel',
    'expenses:list',
    'expenses:save',
    'reports:dashboard',
    'reports:sales',
    'backup:status',
    'backup:create',
    'backup:restore'
  ]) {
    ipcMain.removeHandler(channel)
  }

  const guard = (event: IpcMainInvokeEvent): void => {
    if (
      event.sender.id !== window.webContents.id ||
      event.senderFrame !== window.webContents.mainFrame
    ) {
      throw new AppError('FORBIDDEN', 'This request is not allowed.')
    }
  }

  const handle = <T>(
    channel: string,
    action: (event: IpcMainInvokeEvent, input?: unknown) => Promise<T> | T
  ): void => {
    ipcMain.handle(channel, async (event, input): Promise<ApiResult<T>> => {
      try {
        guard(event)
        return { success: true, data: await action(event, input) }
      } catch (error) {
        if (error instanceof AppError)
          return { success: false, error: { code: error.code, message: error.message } }
        if (error instanceof z.ZodError)
          return {
            success: false,
            error: { code: 'INVALID_INPUT', message: 'Please check the information and try again.' }
          }
        console.error(`IPC handler failed: ${channel}`, error)
        return {
          success: false,
          error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' }
        }
      }
    })
  }

  handle('auth:get-state', () => auth.getState())
  handle('auth:setup-admin', (_event, input) => auth.setupAdmin(setupSchema.parse(input)))
  handle('auth:login', (_event, input) => auth.login(loginSchema.parse(input)))
  handle('auth:logout', () => auth.logout())
  handle('employees:list', () => auth.listEmployees())
  handle('employees:create', (_event, input) =>
    auth.createEmployee(createEmployeeSchema.parse(input))
  )
  handle('employees:update', (_event, input) =>
    auth.updateEmployee(updateEmployeeSchema.parse(input))
  )
  handle('employees:set-active', (_event, input) =>
    auth.setEmployeeActive(setEmployeeActiveSchema.parse(input))
  )
  handle('employees:reset-password', (_event, input) =>
    auth.resetEmployeePassword(resetPasswordSchema.parse(input))
  )

  const menu = new MenuService(prisma, auth)
  const tables = new TablesService(prisma, auth)
  const orders = new OrderService(prisma, auth)
  const payments = new PaymentsService(prisma, auth)
  const printer = new ReceiptPrinterService()
  const inventory = new InventoryService(prisma, auth)
  const purchasing = new PurchasingService(prisma, auth)
  const expenses = new ExpensesService(prisma, auth)
  const reports = new ReportsService(prisma, auth)
  const backups = new BackupService(prisma, auth, databasePath)

  handle('menu:get-catalog', () => menu.getCatalog())
  handle('menu:save-category', (_event, input) => menu.saveCategory(categorySchema.parse(input)))
  handle('menu:set-category-active', (_event, input) =>
    menu.setCategoryActive(setEntityActiveSchema.parse(input))
  )
  handle('menu:save-modifier-group', (_event, input) =>
    menu.saveModifierGroup(modifierGroupSchema.parse(input))
  )
  handle('menu:set-modifier-group-active', (_event, input) =>
    menu.setModifierGroupActive(setEntityActiveSchema.parse(input))
  )
  handle('menu:save-item', (_event, input) => menu.saveItem(menuItemSchema.parse(input)))
  handle('menu:set-item-active', (_event, input) =>
    menu.setItemActive(setEntityActiveSchema.parse(input))
  )
  handle('tables:list', () => tables.list())
  handle('tables:save', (_event, input) => tables.save(tableSchema.parse(input)))
  handle('tables:set-active', (_event, input) =>
    tables.setActive(setEntityActiveSchema.parse(input))
  )
  handle('orders:list', (_event, input) => orders.list(searchOrdersSchema.parse(input ?? {})))
  handle('orders:get', (_event, input) =>
    orders.get(z.object({ id: z.string().cuid() }).parse(input))
  )
  handle('orders:save', (_event, input) => orders.save(orderInputSchema.parse(input)))
  handle('orders:payment', (_event, input) => payments.record(paymentSchema.parse(input)))
  handle('orders:refund', (_event, input) => payments.refund(refundSchema.parse(input)))
  handle('orders:complete', (_event, input) => payments.complete(orderActionSchema.parse(input)))
  handle('orders:cancel', (_event, input) => payments.cancel(cancelSchema.parse(input)))
  handle('orders:print-receipt', async (_event, input) => {
    const { orderId } = z.object({ orderId: z.string().cuid() }).parse(input)
    await printer.print(window, await orders.get({ id: orderId }))
    return { printed: true }
  })
  handle('cash:current', () => payments.current())
  handle('cash:open', (_event, input) => payments.open(amountSchema.parse(input)))
  handle('cash:close', (_event, input) => payments.close(closingCashSchema.parse(input)))
  handle('cash:movement', (_event, input) => payments.movement(movementSchema.parse(input)))
  handle('inventory:catalog', (_event, input) =>
    inventory.getCatalog(searchSchema.parse(input ?? {}))
  )
  handle('inventory:save-ingredient', (_event, input) =>
    inventory.saveIngredient(ingredientSchema.parse(input))
  )
  handle('inventory:set-active', (_event, input) =>
    inventory.setActive(setEntityActiveSchema.parse(input))
  )
  handle('inventory:adjust', (_event, input) => inventory.adjust(adjustStockSchema.parse(input)))
  handle('purchasing:list-suppliers', (_event, input) =>
    purchasing.listSuppliers(searchSchema.parse(input ?? {}))
  )
  handle('purchasing:save-supplier', (_event, input) =>
    purchasing.saveSupplier(supplierSchema.parse(input))
  )
  handle('purchasing:set-supplier-active', (_event, input) =>
    purchasing.setSupplierActive(setEntityActiveSchema.parse(input))
  )
  handle('purchasing:list', (_event, input) =>
    purchasing.listPurchases(searchSchema.parse(input ?? {}))
  )
  handle('purchasing:save-draft', (_event, input) =>
    purchasing.saveDraft(purchaseSchema.parse(input))
  )
  handle('purchasing:receive', (_event, input) =>
    purchasing.receive(z.object({ id: z.string().cuid() }).parse(input))
  )
  handle('purchasing:cancel', (_event, input) =>
    purchasing.cancel(z.object({ id: z.string().cuid() }).parse(input))
  )
  handle('expenses:list', (_event, input) => expenses.list(dateRangeSchema.parse(input)))
  handle('expenses:save', (_event, input) => expenses.save(expenseSchema.parse(input)))
  handle('reports:dashboard', () => reports.dashboard())
  handle('reports:sales', (_event, input) => reports.sales(dateRangeSchema.parse(input)))
  handle('backup:status', () => backups.status())
  handle('backup:create', () => backups.createManual(window))
  handle('backup:restore', async () => {
    const result = await backups.restore(window)
    if (!result.cancelled) {
      setTimeout(() => {
        app.relaunch()
        app.exit(0)
      }, 900)
    }
    return result
  })
}
