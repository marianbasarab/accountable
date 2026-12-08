import { expect, test } from 'vitest'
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

test('stage colors match the brand', () => {
  expect(stageInfo('new').color).toBe('#A9BCC2')
  expect(stageInfo('qualified').color).toBe('#118AB2')
  expect(stageInfo('proposal').color).toBe('#FFC145')
  expect(stageInfo('negotiation').color).toBe('#F78C6B')
  expect(stageInfo('won').color).toBe('#06D6A0')
  expect(stageInfo('lost').color).toBe('#5A7680')
})

test('status colors and labels', () => {
  expect(STATUSES.map((s) => s.id)).toEqual(['lead', 'qualified', 'customer'])
  expect(statusInfo('lead').plural).toBe('Leads')
  expect(statusInfo('customer').color).toBe('#06D6A0')
})
