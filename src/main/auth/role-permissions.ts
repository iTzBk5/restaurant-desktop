import type { AccessSummary, UserRole } from '../../shared/api'

export type Permission = keyof AccessSummary

export const permissionsByRole: Record<UserRole, AccessSummary> = {
  ADMIN: {
    dashboard: true,
    pos: true,
    tables: true,
    orders: true,
    menu: true,
    inventory: true,
    purchases: true,
    expenses: true,
    reports: true,
    employees: true,
    settings: true
  },
  MANAGER: {
    dashboard: true,
    pos: true,
    tables: true,
    orders: true,
    menu: true,
    inventory: true,
    purchases: true,
    expenses: true,
    reports: true,
    employees: false,
    settings: false
  },
  CASHIER: {
    dashboard: true,
    pos: true,
    tables: true,
    orders: true,
    menu: false,
    inventory: false,
    purchases: false,
    expenses: false,
    reports: false,
    employees: false,
    settings: false
  }
}

export function roleHasPermission(role: UserRole, permission: Permission): boolean {
  return permissionsByRole[role][permission]
}
