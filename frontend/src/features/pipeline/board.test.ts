import { describe, expect, test } from 'vitest'
import type { Deal, Stage } from '../../api/client'
import { boardTotals, columnTotals, groupByStage, moveDeal, reorder } from './board'

let nextId = 1
function deal(stage: Stage, position: number, value = 10_000, probability?: number): Deal {
  const id = nextId++
  const usual = { new: 10, qualified: 25, proposal: 50, negotiation: 75, won: 100, lost: 0 }[stage]
  return {
    id,
    name: `Deal ${id}`,
    organization_id: 1,
    organization_name: 'Acme Corp',
    contact_id: null,
    contact_name: null,
    stage,
    value,
    probability: probability ?? usual,
    expected_revenue: Math.floor((value * (probability ?? usual) + 50) / 100),
    close_date: '2026-04-30',
    position,
    is_late: false,
    days_late: 0,
    created_at: '2026-01-01T00:00:00',
    updated_at: '2026-01-01T00:00:00',
  }
}

// The same cases as the backend's test_rules.py REORDER_CASES, so both sides agree (R7).
const REORDER_CASES: [number[], number, number, number[]][] = [
  [[1, 2, 3, 4], 1, 2, [2, 3, 1, 4]],
  [[1, 2, 3, 4], 4, 1, [1, 4, 2, 3]],
  [[1, 2, 3, 4], 3, 0, [3, 1, 2, 4]],
  [[1, 2, 3, 4], 2, 3, [1, 3, 4, 2]],
  [[1, 2, 3], 9, 1, [1, 9, 2, 3]],
  [[], 9, 0, [9]],
  [[1, 2], 9, 10, [1, 2, 9]],
  [[1, 2], 9, -3, [9, 1, 2]],
]

describe('reorder (R7)', () => {
  test.each(REORDER_CASES)('%j, move %i to %i', (before, id, index, after) => {
    expect(reorder(before, id, index)).toEqual(after)
  })
})

test('grouping by stage, in position order', () => {
  const deals = [
    deal('new', 2),
    deal('qualified', 0),
    deal('new', 0),
    deal('new', 1),
    deal('won', 0),
  ]
  const columns = groupByStage(deals)
  expect(Object.keys(columns)).toEqual([
    'new',
    'qualified',
    'proposal',
    'negotiation',
    'won',
    'lost',
  ])
  expect(columns.new.map((d) => d.position)).toEqual([0, 1, 2])
  expect(columns.qualified).toHaveLength(1)
  expect(columns.proposal).toEqual([])
})

describe('moveDeal', () => {
  test('within a column renumbers from 0', () => {
    const a = deal('proposal', 0)
    const b = deal('proposal', 1)
    const c = deal('proposal', 2)
    const moved = groupByStage(moveDeal([a, b, c], a.id, 'proposal', 2))
    expect(moved.proposal.map((d) => d.id)).toEqual([b.id, c.id, a.id])
    expect(moved.proposal.map((d) => d.position)).toEqual([0, 1, 2])
    expect(moved.proposal[2].probability).toBe(50) // no stage change, probability kept
  })

  test('across columns takes the stage, its probability, and renumbers both', () => {
    const a = deal('new', 0)
    const b = deal('new', 1)
    const q = deal('qualified', 0)
    const moved = groupByStage(moveDeal([a, b, q], a.id, 'qualified', 1))
    expect(moved.new.map((d) => [d.id, d.position])).toEqual([[b.id, 0]])
    expect(moved.qualified.map((d) => [d.id, d.position])).toEqual([
      [q.id, 0],
      [a.id, 1],
    ])
    expect(moved.qualified[1].probability).toBe(25)
    expect(moved.qualified[1].expected_revenue).toBe(2_500)
  })

  test("to Won is no longer late, and keeps its close date until the server sends today's", () => {
    const late = {
      ...deal('negotiation', 0),
      is_late: true,
      days_late: 3,
      close_date: '2026-03-01',
    }
    const [won] = moveDeal([late], late.id, 'won', 0)
    expect(won.stage).toBe('won')
    expect(won.probability).toBe(100)
    expect(won.close_date).toBe('2026-03-01')
    expect(won.is_late).toBe(false)
    expect(won.days_late).toBe(0)
  })

  test('the input is not changed', () => {
    const a = deal('new', 0)
    const deals = [a]
    moveDeal(deals, a.id, 'won', 0)
    expect(deals[0].stage).toBe('new')
  })
})

describe('totals (P5, P6)', () => {
  test('the board counts open deals only', () => {
    const deals = [
      deal('new', 0, 10_000),
      deal('qualified', 0, 20_000),
      deal('proposal', 0, 30_000),
      deal('negotiation', 0, 40_000, 80),
      deal('won', 0, 99_000),
      deal('lost', 0, 55_000),
    ]
    expect(boardTotals(deals)).toEqual({ value: 100_000, expected: 53_000, count: 4, late: 0 })
  })

  test('late deals are counted', () => {
    const deals = [{ ...deal('new', 0), is_late: true }, deal('new', 1)]
    expect(boardTotals(deals).late).toBe(1)
  })

  test('column totals', () => {
    const deals = [deal('proposal', 0, 10_001), deal('proposal', 1, 20_000)]
    expect(columnTotals(deals)).toEqual({ count: 2, value: 30_001, expected: 15_001 })
    expect(columnTotals([])).toEqual({ count: 0, value: 0, expected: 0 })
  })

  test('moving a card changes the totals at once', () => {
    const a = deal('proposal', 0, 10_000)
    const b = deal('negotiation', 0, 20_000)
    const before = boardTotals([a, b])
    const after = boardTotals(moveDeal([a, b], a.id, 'won', 0))
    expect(before).toEqual({ value: 30_000, expected: 20_000, count: 2, late: 0 })
    expect(after).toEqual({ value: 20_000, expected: 15_000, count: 1, late: 0 })
  })
})
