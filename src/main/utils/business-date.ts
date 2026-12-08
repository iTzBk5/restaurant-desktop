import { AppError } from '../errors/app-error'

export const businessTimeZone = 'Africa/Algiers'

export function businessDateString(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: businessTimeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date)
  const get = (type: string): string => parts.find((part) => part.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

export function parseBusinessDate(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new AppError('INVALID_DATE', 'Choose a valid date range.')
  }
  const [year, month, day] = value.split('-').map(Number)
  const plainUtc = Date.UTC(year, month - 1, day)
  const check = new Date(plainUtc)
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new AppError('INVALID_DATE', 'Choose a valid date range.')
  }
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: businessTimeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(new Date(plainUtc))
  const get = (type: string): number => Number(parts.find((part) => part.type === type)?.value)
  const representedUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second')
  )
  const offset = representedUtc - plainUtc
  return new Date(plainUtc - offset)
}

export function businessDateBounds(from: string, to: string): { from: Date; toExclusive: Date } {
  const start = parseBusinessDate(from)
  parseBusinessDate(to)
  if (from > to)
    throw new AppError('INVALID_DATE_RANGE', 'The start date must be on or before the end date.')
  const [year, month, day] = to.split('-').map(Number)
  const nextDate = new Date(Date.UTC(year, month - 1, day + 1))
  const next = `${nextDate.getUTCFullYear()}-${String(nextDate.getUTCMonth() + 1).padStart(2, '0')}-${String(nextDate.getUTCDate()).padStart(2, '0')}`
  return { from: start, toExclusive: parseBusinessDate(next) }
}
