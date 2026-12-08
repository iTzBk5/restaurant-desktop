import type { UserRole } from '../../shared/api'
import { AppError } from '../errors/app-error'
export { permissionsByRole, roleHasPermission } from './role-permissions'
export type { Permission } from './role-permissions'

export function requireRole(actualRole: UserRole | null, allowed: UserRole[]): UserRole {
  if (!actualRole || !allowed.includes(actualRole)) {
    throw new AppError('FORBIDDEN', 'You do not have permission to do that.')
  }
  return actualRole
}
