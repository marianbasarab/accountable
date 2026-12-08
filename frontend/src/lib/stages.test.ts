import { expect, test } from 'vitest'
import { isDefinedColor } from '../test/tokens'
import { OPEN_STAGES, STAGES, STATUSES, isOpen, stageInfo, statusInfo } from './stages'

test('stage order and labels', () => {
  expect(STAGES.map((s) => s.id)).toEqual([
    'new',
    'qualified',
    'proposal',
    'negotiation',
    'won',
    'lost',
  ])
  expect(STAGES.map((s) => s.label)).toEqual([
    'New',
    'Qualified',
    'Proposal',
    'Negotiation',
    'Won',
    'Lost',
  ])
})

test('open stages', () => {
  expect(OPEN_STAGES).toEqual(['new', 'qualified', 'proposal', 'negotiation'])
  expect(isOpen('negotiation')).toBe(true)
  expect(isOpen('won')).toBe(false)
  expect(isOpen('lost')).toBe(false)
})

test('usual probabilities', () => {
  expect(Object.fromEntries(STAGES.map((s) => [s.id, s.probability]))).toEqual({
    new: 10,
    qualified: 25,
    proposal: 50,
    negotiation: 75,
    won: 100,
    lost: 0,
  })
})

test('every stage and status color is a token from styles.css, so it follows the mode', () => {
  const colors = [...STAGES, ...STATUSES].flatMap((s) => [s.color, s.tint, s.ink])
  expect(colors).toHaveLength(27)
  for (const color of colors) {
    const name = color.match(/^var\(--color-([a-z-]+)\)$/)?.[1]
    expect(name, color).toBeDefined()
    expect(isDefinedColor(name!), color).toBe(true)
  }
  expect(stageInfo('won').color).toBe('var(--color-stage-won)')
  expect(statusInfo('customer').tint).toBe('var(--color-sea-green-tint)')
})

test('status labels', () => {
  expect(STATUSES.map((s) => s.id)).toEqual(['lead', 'qualified', 'customer'])
  expect(statusInfo('lead').plural).toBe('Leads')
})
