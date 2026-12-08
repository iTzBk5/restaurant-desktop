import bcrypt from 'bcryptjs'
import { randomUUID } from 'node:crypto'
import type { PrismaClient, User } from '../generated/prisma/client'
import type { AuthState, EmployeeRecord, PublicUser, UserRole } from '../../shared/api'
import { AppError } from '../errors/app-error'
import { permissionsByRole, roleHasPermission, type Permission } from './role-permissions'

const passwordRounds = 12

function toPublicUser(user: Pick<User, 'id' | 'name' | 'username' | 'role'>): PublicUser {
  return { id: user.id, name: user.name, username: user.username, role: user.role as UserRole }
}

function toEmployee(user: User): EmployeeRecord {
  return {
    ...toPublicUser(user),
    isActive: user.isActive,
    createdAt: user.createdAt.toISOString()
  }
}

export class AuthService {
  private activeUser: PublicUser | null = null

  constructor(private readonly prisma: PrismaClient) {}

  async getState(): Promise<AuthState> {
    const isInitialized = (await this.prisma.user.count({ where: { role: 'ADMIN' } })) > 0
    return this.state(isInitialized)
  }

  async setupAdmin(input: {
    name: string
    username: string
    password: string
  }): Promise<AuthState> {
    const name = input.name.trim()
    const username = input.username.trim().toLowerCase()
    const passwordHash = await bcrypt.hash(input.password, passwordRounds)
    const created = await this.prisma.$transaction(async (tx) => {
      const existingAdmin = await tx.user.findFirst({ where: { role: 'ADMIN' } })
      if (existingAdmin)
        throw new AppError('ALREADY_INITIALIZED', 'Administrator setup has already been completed.')
      const user = await tx.user.create({
        data: { name, username, passwordHash, role: 'ADMIN', isActive: true }
      })
      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: 'INITIAL_ADMIN_CREATED',
          entityType: 'USER',
          entityId: user.id
        }
      })
      return user
    })
    this.activeUser = toPublicUser(created)
    return this.state(true)
  }

  async login(input: { username: string; password: string }): Promise<AuthState> {
    const username = input.username.trim().toLowerCase()
    const user = await this.prisma.user.findUnique({ where: { username } })
    const passwordMatches = user ? await bcrypt.compare(input.password, user.passwordHash) : false
    if (!user || !user.isActive || !passwordMatches) {
      throw new AppError('INVALID_CREDENTIALS', 'Username or password is incorrect.')
    }
    this.activeUser = toPublicUser(user)
    await this.prisma.auditLog.create({
      data: { userId: user.id, action: 'LOGIN', entityType: 'SESSION', entityId: randomUUID() }
    })
    return this.state(true)
  }

  async logout(): Promise<AuthState> {
    if (this.activeUser) {
      await this.prisma.auditLog.create({
        data: { userId: this.activeUser.id, action: 'LOGOUT', entityType: 'SESSION' }
      })
    }
    this.activeUser = null
    return this.state(true)
  }

  requireAdmin(): PublicUser {
    const user = this.requireUser()
    if (user.role !== 'ADMIN') {
      throw new AppError('FORBIDDEN', 'Administrator access is required for employee management.')
    }
    return user
  }

  requireUser(): PublicUser {
    if (!this.activeUser) throw new AppError('UNAUTHENTICATED', 'Sign in to continue.')
    return this.activeUser
  }

  requirePermission(permission: Permission): PublicUser {
    const user = this.requireUser()
    if (!roleHasPermission(user.role, permission)) {
      throw new AppError('FORBIDDEN', 'You do not have permission to do that.')
    }
    return user
  }

  requireRole(roles: UserRole[]): PublicUser {
    const user = this.requireUser()
    if (!roles.includes(user.role))
      throw new AppError('FORBIDDEN', 'You do not have permission to do that.')
    return user
  }

  async listEmployees(): Promise<EmployeeRecord[]> {
    this.requireAdmin()
    const employees = await this.prisma.user.findMany({
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }]
    })
    return employees.map(toEmployee)
  }

  async createEmployee(input: {
    name: string
    username: string
    password: string
    role: 'MANAGER' | 'CASHIER'
  }): Promise<EmployeeRecord> {
    const actor = this.requireAdmin()
    const name = input.name.trim()
    const username = input.username.trim().toLowerCase()
    try {
      const employee = await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            name,
            username,
            passwordHash: await bcrypt.hash(input.password, passwordRounds),
            role: input.role,
            isActive: true
          }
        })
        await tx.auditLog.create({
          data: {
            userId: actor.id,
            action: 'EMPLOYEE_CREATED',
            entityType: 'USER',
            entityId: user.id
          }
        })
        return user
      })
      return toEmployee(employee)
    } catch (error) {
      if (isUniqueConstraint(error))
        throw new AppError('USERNAME_TAKEN', 'That username is already in use.')
      throw error
    }
  }

  async updateEmployee(input: {
    id: string
    name: string
    role: 'MANAGER' | 'CASHIER'
  }): Promise<EmployeeRecord> {
    const actor = this.requireAdmin()
    const employee = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: input.id },
        data: { name: input.name.trim(), role: input.role }
      })
      if (updated.role === 'ADMIN')
        throw new AppError('INVALID_ROLE', 'The initial administrator role cannot be changed here.')
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: 'EMPLOYEE_UPDATED',
          entityType: 'USER',
          entityId: updated.id
        }
      })
      return updated
    })
    return toEmployee(employee)
  }

  async setEmployeeActive(input: { id: string; isActive: boolean }): Promise<EmployeeRecord> {
    const actor = this.requireAdmin()
    if (input.id === actor.id)
      throw new AppError('INVALID_ACTION', 'You cannot deactivate your own account.')
    const employee = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: input.id },
        data: { isActive: input.isActive }
      })
      if (updated.role === 'ADMIN')
        throw new AppError('INVALID_ACTION', 'Administrator accounts cannot be deactivated here.')
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: input.isActive ? 'EMPLOYEE_ACTIVATED' : 'EMPLOYEE_DEACTIVATED',
          entityType: 'USER',
          entityId: updated.id
        }
      })
      return updated
    })
    return toEmployee(employee)
  }

  async resetEmployeePassword(input: { id: string; password: string }): Promise<{ id: string }> {
    const actor = this.requireAdmin()
    const passwordHash = await bcrypt.hash(input.password, passwordRounds)
    await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { id: input.id } })
      if (!user || user.role === 'ADMIN')
        throw new AppError('INVALID_ACTION', 'This account cannot be reset here.')
      await tx.user.update({ where: { id: input.id }, data: { passwordHash } })
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: 'EMPLOYEE_PASSWORD_RESET',
          entityType: 'USER',
          entityId: input.id
        }
      })
    })
    return { id: input.id }
  }

  private state(isInitialized: boolean): AuthState {
    return {
      isInitialized,
      user: this.activeUser,
      access: this.activeUser ? permissionsByRole[this.activeUser.role] : null
    }
  }
}

function isUniqueConstraint(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'
}
