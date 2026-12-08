import test from 'node:test'
import assert from 'node:assert/strict'
import { roleHasPermission } from '../../src/main/auth/role-permissions.ts'

test('cashier can serve customers but cannot access management or reports', () => {
  for (const permission of ['pos', 'tables', 'orders', 'dashboard'])
    assert.equal(roleHasPermission('CASHIER', permission), true)
  for (const permission of [
    'menu',
    'inventory',
    'purchases',
    'expenses',
    'reports',
    'employees',
    'settings'
  ])
    assert.equal(roleHasPermission('CASHIER', permission), false)
})

test('manager can operate and report but cannot administer employees or settings', () => {
  for (const permission of ['inventory', 'purchases', 'expenses', 'reports'])
    assert.equal(roleHasPermission('MANAGER', permission), true)
  assert.equal(roleHasPermission('MANAGER', 'employees'), false)
  assert.equal(roleHasPermission('MANAGER', 'settings'), false)
})

test('admin has full permission access', () => {
  for (const permission of [
    'inventory',
    'purchases',
    'expenses',
    'reports',
    'employees',
    'settings'
  ])
    assert.equal(roleHasPermission('ADMIN', permission), true)
})
