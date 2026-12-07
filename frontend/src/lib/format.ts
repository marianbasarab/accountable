import { differenceInCalendarDays, format, parseISO } from 'date-fns'

const money = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
})

/** G4: `$48,500`. */
export function formatMoney(value: number): string {
  return money.format(Math.round(value))
}

/** G4: large totals shortened, such as `$1.2M` or `$348K`. */
export function formatMoneyShort(value: number): string {
  const abs = Math.abs(value)
  const trim = (n: number) => String(Number(n.toFixed(1)))
  if (abs >= 1_000_000) return `$${trim(value / 1_000_000)}M`
  if (abs >= 100_000) return `$${Math.round(value / 1_000)}K`
  if (abs >= 1_000) return `$${trim(value / 1_000)}K`
  return formatMoney(value)
}

export function formatPercent(value: number): string {
  return `${Math.round(value)}%`
}

/** Dates from the API are `YYYY-MM-DD`, read as local dates. */
export function toDate(value: string): Date {
  return parseISO(value)
}

/** G5: `Mar 4, 2026`. */
export function formatDate(value: string): string {
  return format(toDate(value), 'MMM d, yyyy')
}

/** G5: `Mar 4, 2026, 2:30 PM`. */
export function formatDateTime(value: string): string {
  return format(parseISO(value), 'MMM d, yyyy, h:mm a')
}

/** The value of a date input for `date`: `2026-03-04`. */
export function dateInput(date: Date): string {
  return format(date, 'yyyy-MM-dd')
}

/** The value of a datetime-local input for `date`: `2026-03-04T14:30`. */
export function dateTimeInput(date: Date): string {
  return format(date, "yyyy-MM-dd'T'HH:mm")
}

export function daysBetween(from: string, to: string): number {
  return differenceInCalendarDays(toDate(to), toDate(from))
}

/** A follow-up's due state, from the backend's today: "3 days overdue", "Due today", "Due Thu, Mar 12". */
export function dueLabel(followUpDate: string, today: string): string {
  const days = daysBetween(today, followUpDate)
  if (days < 0) return `${plural(-days, 'day')} overdue`
  if (days === 0) return 'Due today'
  if (days === 1) return 'Due tomorrow'
  return `Due ${format(toDate(followUpDate), 'EEE, MMM d')}`
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`
}
