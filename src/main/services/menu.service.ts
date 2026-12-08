import type {
  MenuCatalog,
  MenuCategory,
  MenuCategoryInput,
  MenuItemInput,
  MenuItemRecord,
  MenuModifierGroup,
  MenuModifierGroupInput
} from '../../shared/api'
import { AuthService } from '../auth/auth.service'
import { AppError } from '../errors/app-error'
import type { PrismaClient, Prisma } from '../generated/prisma/client'

const itemInclude = {
  category: { select: { name: true } },
  modifierGroups: {
    where: { modifierGroup: { isActive: true } },
    include: {
      modifierGroup: {
        include: { options: { where: { isActive: true }, orderBy: { name: 'asc' } } }
      }
    },
    orderBy: { modifierGroup: { name: 'asc' } }
  }
} satisfies Prisma.MenuItemInclude
const groupInclude = {
  options: { orderBy: { name: 'asc' } }
} satisfies Prisma.ModifierGroupInclude

export class MenuService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly auth: AuthService
  ) {}

  async getCatalog(): Promise<MenuCatalog> {
    const user = this.auth.requireUser()
    const isCashier = user.role === 'CASHIER'
    const [categories, items, modifierGroups] = await Promise.all([
      this.prisma.category.findMany({
        where: isCashier ? { isActive: true } : undefined,
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }]
      }),
      this.prisma.menuItem.findMany({
        where: isCashier
          ? { isActive: true, isAvailable: true, category: { isActive: true } }
          : undefined,
        include: itemInclude,
        orderBy: [{ category: { sortOrder: 'asc' } }, { name: 'asc' }]
      }),
      this.prisma.modifierGroup.findMany({
        where: isCashier ? { isActive: true } : undefined,
        include: groupInclude,
        orderBy: { name: 'asc' }
      })
    ])

    return {
      categories,
      items: items.map((item) => ({
        id: item.id,
        categoryId: item.categoryId,
        categoryName: item.category.name,
        name: item.name,
        description: item.description,
        priceMinor: item.priceMinor,
        imagePath: item.imagePath,
        isAvailable: item.isAvailable,
        isActive: item.isActive,
        modifierGroups: item.modifierGroups.map((link) => link.modifierGroup)
      })),
      modifierGroups
    }
  }

  async saveCategory(input: MenuCategoryInput): Promise<MenuCategory> {
    const actor = this.auth.requirePermission('menu')
    const name = input.name.trim()
    try {
      return await this.prisma.$transaction(async (tx) => {
        const category = input.id
          ? await tx.category.update({
              where: { id: input.id },
              data: {
                name,
                description: cleanOptional(input.description),
                sortOrder: input.sortOrder
              }
            })
          : await tx.category.create({
              data: {
                name,
                description: cleanOptional(input.description),
                sortOrder: input.sortOrder
              }
            })
        await tx.auditLog.create({
          data: {
            userId: actor.id,
            action: input.id ? 'CATEGORY_UPDATED' : 'CATEGORY_CREATED',
            entityType: 'CATEGORY',
            entityId: category.id
          }
        })
        return category
      })
    } catch (error) {
      if (isUniqueConstraint(error))
        throw new AppError('DUPLICATE_CATEGORY', 'That category name is already in use.')
      if (isMissingRecord(error)) throw new AppError('NOT_FOUND', 'Category was not found.')
      throw error
    }
  }

  async setCategoryActive(input: { id: string; isActive: boolean }): Promise<MenuCategory> {
    const actor = this.auth.requirePermission('menu')
    try {
      return await this.prisma.$transaction(async (tx) => {
        const category = await tx.category.update({
          where: { id: input.id },
          data: { isActive: input.isActive }
        })
        await tx.auditLog.create({
          data: {
            userId: actor.id,
            action: input.isActive ? 'CATEGORY_ACTIVATED' : 'CATEGORY_ARCHIVED',
            entityType: 'CATEGORY',
            entityId: category.id
          }
        })
        return category
      })
    } catch (error) {
      if (isMissingRecord(error)) throw new AppError('NOT_FOUND', 'Category was not found.')
      throw error
    }
  }

  async saveModifierGroup(input: MenuModifierGroupInput): Promise<MenuModifierGroup> {
    const actor = this.auth.requirePermission('menu')
    if (input.minSelections > input.maxSelections)
      throw new AppError('INVALID_SELECTION_RULE', 'Minimum selections cannot exceed the maximum.')
    if (input.isRequired && input.minSelections < 1)
      throw new AppError('INVALID_SELECTION_RULE', 'A required group needs at least one selection.')
    if (input.options.filter((option) => option.isActive).length < input.minSelections)
      throw new AppError(
        'INVALID_SELECTION_RULE',
        'Add enough options to meet the minimum selections.'
      )
    if (input.isRequired && !input.options.some((option) => option.isActive))
      throw new AppError('INVALID_SELECTION_RULE', 'A required group needs an active option.')

    try {
      return await this.prisma.$transaction(async (tx) => {
        const group = input.id
          ? await tx.modifierGroup.update({
              where: { id: input.id },
              data: {
                name: input.name.trim(),
                isRequired: input.isRequired,
                minSelections: input.minSelections,
                maxSelections: input.maxSelections
              }
            })
          : await tx.modifierGroup.create({
              data: {
                name: input.name.trim(),
                isRequired: input.isRequired,
                minSelections: input.minSelections,
                maxSelections: input.maxSelections
              }
            })

        const keptIds: string[] = []
        for (const option of input.options) {
          if (option.id) {
            const existing = await tx.modifierOption.findUnique({ where: { id: option.id } })
            if (!existing || existing.modifierGroupId !== group.id)
              throw new AppError(
                'INVALID_OPTION',
                'A modifier option does not belong to this group.'
              )
            const updated = await tx.modifierOption.update({
              where: { id: option.id },
              data: {
                name: option.name.trim(),
                extraPriceMinor: option.extraPriceMinor,
                isActive: option.isActive
              }
            })
            keptIds.push(updated.id)
          } else {
            const created = await tx.modifierOption.create({
              data: {
                modifierGroupId: group.id,
                name: option.name.trim(),
                extraPriceMinor: option.extraPriceMinor,
                isActive: option.isActive
              }
            })
            keptIds.push(created.id)
          }
        }
        await tx.modifierOption.updateMany({
          where: {
            modifierGroupId: group.id,
            ...(keptIds.length ? { id: { notIn: keptIds } } : {})
          },
          data: { isActive: false }
        })
        await tx.auditLog.create({
          data: {
            userId: actor.id,
            action: input.id ? 'MODIFIER_GROUP_UPDATED' : 'MODIFIER_GROUP_CREATED',
            entityType: 'MODIFIER_GROUP',
            entityId: group.id
          }
        })
        return tx.modifierGroup.findUniqueOrThrow({
          where: { id: group.id },
          include: groupInclude
        })
      })
    } catch (error) {
      if (isMissingRecord(error)) throw new AppError('NOT_FOUND', 'Modifier group was not found.')
      throw error
    }
  }

  async setModifierGroupActive(input: {
    id: string
    isActive: boolean
  }): Promise<MenuModifierGroup> {
    const actor = this.auth.requirePermission('menu')
    try {
      return await this.prisma.$transaction(async (tx) => {
        const group = await tx.modifierGroup.update({
          where: { id: input.id },
          data: { isActive: input.isActive },
          include: groupInclude
        })
        await tx.auditLog.create({
          data: {
            userId: actor.id,
            action: input.isActive ? 'MODIFIER_GROUP_ACTIVATED' : 'MODIFIER_GROUP_ARCHIVED',
            entityType: 'MODIFIER_GROUP',
            entityId: group.id
          }
        })
        return group
      })
    } catch (error) {
      if (isMissingRecord(error)) throw new AppError('NOT_FOUND', 'Modifier group was not found.')
      throw error
    }
  }

  async saveItem(input: MenuItemInput): Promise<MenuItemRecord> {
    const actor = this.auth.requirePermission('menu')
    const category = await this.prisma.category.findUnique({ where: { id: input.categoryId } })
    if (!category?.isActive)
      throw new AppError('INVALID_CATEGORY', 'Choose an active menu category.')
    if (new Set(input.modifierGroupIds).size !== input.modifierGroupIds.length)
      throw new AppError('INVALID_MODIFIERS', 'A modifier group can only be selected once.')
    const groups = await this.prisma.modifierGroup.findMany({
      where: { id: { in: input.modifierGroupIds }, isActive: true },
      select: { id: true }
    })
    if (groups.length !== input.modifierGroupIds.length)
      throw new AppError('INVALID_MODIFIERS', 'Choose active modifier groups.')

    try {
      return await this.prisma.$transaction(async (tx) => {
        const data = {
          categoryId: input.categoryId,
          name: input.name.trim(),
          description: cleanOptional(input.description),
          priceMinor: input.priceMinor,
          imagePath: input.imagePath ?? null,
          isAvailable: input.isAvailable
        }
        const item = input.id
          ? await tx.menuItem.update({ where: { id: input.id }, data, include: itemInclude })
          : await tx.menuItem.create({ data, include: itemInclude })
        await tx.menuItemModifierGroup.deleteMany({ where: { menuItemId: item.id } })
        if (input.modifierGroupIds.length) {
          await tx.menuItemModifierGroup.createMany({
            data: input.modifierGroupIds.map((modifierGroupId) => ({
              menuItemId: item.id,
              modifierGroupId
            }))
          })
        }
        await tx.auditLog.create({
          data: {
            userId: actor.id,
            action: input.id ? 'MENU_ITEM_UPDATED' : 'MENU_ITEM_CREATED',
            entityType: 'MENU_ITEM',
            entityId: item.id
          }
        })
        return toMenuItem(
          await tx.menuItem.findUniqueOrThrow({ where: { id: item.id }, include: itemInclude })
        )
      })
    } catch (error) {
      if (isMissingRecord(error)) throw new AppError('NOT_FOUND', 'Menu item was not found.')
      throw error
    }
  }

  async setItemActive(input: { id: string; isActive: boolean }): Promise<MenuItemRecord> {
    const actor = this.auth.requirePermission('menu')
    try {
      return await this.prisma.$transaction(async (tx) => {
        const item = await tx.menuItem.update({
          where: { id: input.id },
          data: { isActive: input.isActive },
          include: itemInclude
        })
        await tx.auditLog.create({
          data: {
            userId: actor.id,
            action: input.isActive ? 'MENU_ITEM_ACTIVATED' : 'MENU_ITEM_ARCHIVED',
            entityType: 'MENU_ITEM',
            entityId: item.id
          }
        })
        return toMenuItem(item)
      })
    } catch (error) {
      if (isMissingRecord(error)) throw new AppError('NOT_FOUND', 'Menu item was not found.')
      throw error
    }
  }
}

function toMenuItem(
  item: Prisma.MenuItemGetPayload<{ include: typeof itemInclude }>
): MenuItemRecord {
  return {
    id: item.id,
    categoryId: item.categoryId,
    categoryName: item.category.name,
    name: item.name,
    description: item.description,
    priceMinor: item.priceMinor,
    imagePath: item.imagePath,
    isAvailable: item.isAvailable,
    isActive: item.isActive,
    modifierGroups: item.modifierGroups.map((link) => link.modifierGroup)
  }
}

function cleanOptional(value: string | undefined): string | null {
  const clean = value?.trim()
  return clean ? clean : null
}

function isUniqueConstraint(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'
}

function isMissingRecord(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025'
}
