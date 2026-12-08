export function formatMoney(minor: number): string {
  return new Intl.NumberFormat('fr-DZ', {
    style: 'currency',
    currency: 'DZD',
    maximumFractionDigits: 2
  }).format(minor / 100)
}

export function parseMoneyInput(value: string): number | null {
  const match = value.trim().match(/^(\d{1,8})(?:\.(\d{1,2}))?$/)
  if (!match) return null
  const whole = Number(match[1])
  const cents = Number((match[2] ?? '').padEnd(2, '0'))
  const result = whole * 100 + cents
  return Number.isSafeInteger(result) && result <= 2_000_000_000 ? result : null
}

export function moneyInput(minor: number): string {
  return `${Math.floor(minor / 100)}.${String(minor % 100).padStart(2, '0')}`
}
