import type { ExpenseInput, ExpenseRecord, ReportDateRange } from '../../shared/api'
import { AuthService } from '../auth/auth.service'
import { AppError } from '../errors/app-error'
import type { Prisma, PrismaClient } from '../generated/prisma/client'
import { businessDateBounds, businessDateString, parseBusinessDate } from '../utils/business-date'

const expenseInclude = { createdBy: { select: { name: true } } } satisfies Prisma.ExpenseInclude

export class ExpensesService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly auth: AuthService
  ) {}

  async list(range: ReportDateRange): Promise<ExpenseRecord[]> {
    this.auth.requirePermission('expenses')
    const bounds = businessDateBounds(range.from, range.to)
    const records = await this.prisma.expense.findMany({
      where: { date: { gte: bounds.from, lt: bounds.toExclusive } },
      include: expenseInclude,
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }]
    })
    return records.map(toExpense)
  }

  async save(input: ExpenseInput): Promise<ExpenseRecord> {
    const actor = this.auth.requireRole(['ADMIN', 'MANAGER'])
    if (
      !Number.isSafeInteger(input.amountMinor) ||
      input.amountMinor < 1 ||
      input.amountMinor > 2_000_000_000
    ) {
      throw new AppError('INVALID_AMOUNT', 'Enter a valid expense amount.')
    }
    const date = parseBusinessDate(input.date)
    const data = {
      description: input.description.trim(),
      category: input.category.trim(),
      amountMinor: input.amountMinor,
      date,
      paymentMethod: input.paymentMethod ?? null,
      notes: clean(input.notes)
    }
    const expense = await this.prisma.$transaction(async (tx) => {
      let record
      if (input.id) {
        const previous = await tx.expense.findUnique({ where: { id: input.id } })
        if (!previous) throw new AppError('NOT_FOUND', 'Expense was not found.')
        record = await tx.expense.update({ where: { id: input.id }, data, include: expenseInclude })
        await tx.auditLog.create({
          data: {
            userId: actor.id,
            action: 'EXPENSE_UPDATED',
            entityType: 'EXPENSE',
            entityId: record.id,
            details: JSON.stringify({
              previousAmountMinor: previous.amountMinor,
              amountMinor: record.amountMinor,
              previousDate: businessDateString(previous.date),
              date: input.date
            })
          }
        })
      } else {
        record = await tx.expense.create({
          data: { ...data, createdById: actor.id },
          include: expenseInclude
        })
        await tx.auditLog.create({
          data: {
            userId: actor.id,
            action: 'EXPENSE_RECORDED',
            entityType: 'EXPENSE',
            entityId: record.id,
            details: JSON.stringify({ amountMinor: record.amountMinor, category: record.category })
          }
        })
      }
      return record
    })
    return toExpense(expense)
  }
}

function toExpense(
  item: Prisma.ExpenseGetPayload<{ include: typeof expenseInclude }>
): ExpenseRecord {
  return {
    id: item.id,
    description: item.description,
    category: item.category,
    amountMinor: item.amountMinor,
    date: businessDateString(item.date),
    paymentMethod: item.paymentMethod,
    notes: item.notes,
    createdByName: item.createdBy.name,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString()
  }
}

function clean(value?: string): string | null {
  return value?.trim() || null
}
