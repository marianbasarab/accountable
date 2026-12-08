import { expect, test } from 'vitest'
import { monthLabel, monthLong, niceTicks } from './chartParts'

test('niceTicks rounds the axis to steps of 1, 2, 2.5 or 5 times a power of ten', () => {
  expect(niceTicks(176_700)).toEqual([0, 50_000, 100_000, 150_000, 200_000])
  expect(niceTicks(124_300)).toEqual([0, 50_000, 100_000, 150_000])
  expect(niceTicks(9_000)).toEqual([0, 2_500, 5_000, 7_500, 10_000])
  expect(niceTicks(100_000)).toEqual([0, 25_000, 50_000, 75_000, 100_000])
})

test('niceTicks leaves an empty chart to its default axis', () => {
  expect(niceTicks(0)).toBeUndefined()
})

test('DB9: months are labelled short on the axis and in full in the tooltip', () => {
  expect(monthLabel('2026-03')).toBe('Mar')
  expect(monthLong('2026-03')).toBe('March 2026')
})
