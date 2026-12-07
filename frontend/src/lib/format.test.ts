import { describe, expect, test } from 'vitest'
import {
  dateInput,
  dueLabel,
  formatDate,
  formatDateTime,
  formatMoney,
  formatMoneyShort,
  formatPercent,
  plural,
} from './format'

describe('money (G4)', () => {
  test('dollars with the currency and thousands separators', () => {
    expect(formatMoney(48500)).toBe('$48,500')
    expect(formatMoney(0)).toBe('$0')
    expect(formatMoney(1234567)).toBe('$1,234,567')
    expect(formatMoney(999.6)).toBe('$1,000')
  })

  test('short money for large totals', () => {
    expect(formatMoneyShort(1_200_000)).toBe('$1.2M')
    expect(formatMoneyShort(1_000_000)).toBe('$1M')
    expect(formatMoneyShort(348_000)).toBe('$348K')
    expect(formatMoneyShort(110_800)).toBe('$111K')
    expect(formatMoneyShort(12_500)).toBe('$12.5K')
    expect(formatMoneyShort(950)).toBe('$950')
    expect(formatMoneyShort(0)).toBe('$0')
  })

  test('percent', () => {
    expect(formatPercent(68)).toBe('68%')
  })
})

describe('dates (G5)', () => {
  test('a date', () => {
    expect(formatDate('2026-03-04')).toBe('Mar 4, 2026')
    expect(formatDate('2026-12-31')).toBe('Dec 31, 2026')
  })

  test('a date and time', () => {
    expect(formatDateTime('2026-03-04T14:30:00')).toBe('Mar 4, 2026, 2:30 PM')
    expect(formatDateTime('2026-03-04T09:05:00')).toBe('Mar 4, 2026, 9:05 AM')
  })

  test('date input value from a date', () => {
    expect(dateInput(new Date(2026, 2, 4))).toBe('2026-03-04')
  })
})

describe('due labels', () => {
  const today = '2026-03-10' // a Tuesday

  test('overdue', () => {
    expect(dueLabel('2026-03-09', today)).toBe('1 day overdue')
    expect(dueLabel('2026-03-07', today)).toBe('3 days overdue')
  })

  test('today and tomorrow', () => {
    expect(dueLabel('2026-03-10', today)).toBe('Due today')
    expect(dueLabel('2026-03-11', today)).toBe('Due tomorrow')
  })

  test('later dates with the weekday', () => {
    expect(dueLabel('2026-03-12', today)).toBe('Due Thu, Mar 12')
    expect(dueLabel('2026-03-17', today)).toBe('Due Tue, Mar 17')
  })

  test('across a month end', () => {
    expect(dueLabel('2026-04-01', '2026-03-31')).toBe('Due tomorrow')
    expect(dueLabel('2026-03-31', '2026-04-02')).toBe('2 days overdue')
  })
})

test('plural', () => {
  expect(plural(1, 'deal')).toBe('1 deal')
  expect(plural(3, 'deal')).toBe('3 deals')
  expect(plural(0, 'activity', 'activities')).toBe('0 activities')
  expect(plural(1, 'activity', 'activities')).toBe('1 activity')
})
