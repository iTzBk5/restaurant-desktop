import { contextBridge, ipcRenderer } from 'electron'
import type { RestaurantApi } from '../shared/api'

const restaurantApi: RestaurantApi = {
  auth: {
    getState: () => ipcRenderer.invoke('auth:get-state'),
    setupAdmin: (input) => ipcRenderer.invoke('auth:setup-admin', input),
    login: (input) => ipcRenderer.invoke('auth:login', input),
    logout: () => ipcRenderer.invoke('auth:logout')
  },
  employees: {
    list: () => ipcRenderer.invoke('employees:list'),
    create: (input) => ipcRenderer.invoke('employees:create', input),
    update: (input) => ipcRenderer.invoke('employees:update', input),
    setActive: (input) => ipcRenderer.invoke('employees:set-active', input),
    resetPassword: (input) => ipcRenderer.invoke('employees:reset-password', input)
  },
  menu: {
    getCatalog: () => ipcRenderer.invoke('menu:get-catalog'),
    saveCategory: (input) => ipcRenderer.invoke('menu:save-category', input),
    setCategoryActive: (input) => ipcRenderer.invoke('menu:set-category-active', input),
    saveModifierGroup: (input) => ipcRenderer.invoke('menu:save-modifier-group', input),
    setModifierGroupActive: (input) => ipcRenderer.invoke('menu:set-modifier-group-active', input),
    saveItem: (input) => ipcRenderer.invoke('menu:save-item', input),
    setItemActive: (input) => ipcRenderer.invoke('menu:set-item-active', input)
  },
  tables: {
    list: () => ipcRenderer.invoke('tables:list'),
    save: (input) => ipcRenderer.invoke('tables:save', input),
    setActive: (input) => ipcRenderer.invoke('tables:set-active', input)
  },
  orders: {
    list: (input) => ipcRenderer.invoke('orders:list', input),
    get: (input) => ipcRenderer.invoke('orders:get', input),
    save: (input) => ipcRenderer.invoke('orders:save', input),
    recordPayment: (input) => ipcRenderer.invoke('orders:payment', input),
    refund: (input) => ipcRenderer.invoke('orders:refund', input),
    complete: (input) => ipcRenderer.invoke('orders:complete', input),
    cancel: (input) => ipcRenderer.invoke('orders:cancel', input),
    printReceipt: (input) => ipcRenderer.invoke('orders:print-receipt', input)
  },
  cash: {
    current: () => ipcRenderer.invoke('cash:current'),
    open: (input) => ipcRenderer.invoke('cash:open', input),
    close: (input) => ipcRenderer.invoke('cash:close', input),
    movement: (input) => ipcRenderer.invoke('cash:movement', input)
  },
  inventory: {
    getCatalog: (input) => ipcRenderer.invoke('inventory:catalog', input),
    saveIngredient: (input) => ipcRenderer.invoke('inventory:save-ingredient', input),
    setIngredientActive: (input) => ipcRenderer.invoke('inventory:set-active', input),
    adjustStock: (input) => ipcRenderer.invoke('inventory:adjust', input)
  },
  purchasing: {
    listSuppliers: (input) => ipcRenderer.invoke('purchasing:list-suppliers', input),
    saveSupplier: (input) => ipcRenderer.invoke('purchasing:save-supplier', input),
    setSupplierActive: (input) => ipcRenderer.invoke('purchasing:set-supplier-active', input),
    listPurchases: (input) => ipcRenderer.invoke('purchasing:list', input),
    saveDraft: (input) => ipcRenderer.invoke('purchasing:save-draft', input),
    receive: (input) => ipcRenderer.invoke('purchasing:receive', input),
    cancel: (input) => ipcRenderer.invoke('purchasing:cancel', input)
  },
  expenses: {
    list: (input) => ipcRenderer.invoke('expenses:list', input),
    save: (input) => ipcRenderer.invoke('expenses:save', input)
  },
  reports: {
    dashboard: () => ipcRenderer.invoke('reports:dashboard'),
    sales: (input) => ipcRenderer.invoke('reports:sales', input)
  },
  backup: {
    status: () => ipcRenderer.invoke('backup:status'),
    create: () => ipcRenderer.invoke('backup:create'),
    restore: () => ipcRenderer.invoke('backup:restore')
  }
}

contextBridge.exposeInMainWorld('restaurant', restaurantApi)
