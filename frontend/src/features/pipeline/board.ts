import type { Deal, Stage } from '../../api/client'
import { isOpen, STAGES, stageInfo } from '../../lib/stages'

export type Columns = Record<Stage, Deal[]>

/** R7: the column's ids with `id` taken out and put back at `index`. The backend's rules.reorder does the same. */
export function reorder(column: number[], id: number, index: number): number[] {
  const rest = column.filter((other) => other !== id)
  const at = Math.max(0, Math.min(index, rest.length))
  return [...rest.slice(0, at), id, ...rest.slice(at)]
}

/** The six columns, each in its saved order (P1). */
export function groupByStage(deals: Deal[]): Columns {
  const columns = Object.fromEntries(STAGES.map((s) => [s.id, [] as Deal[]])) as Columns
  for (const deal of deals) columns[deal.stage].push(deal)
  for (const stage of STAGES)
    columns[stage.id].sort((a, b) => a.position - b.position || a.id - b.id)
  return columns
}

function expectedRevenue(value: number, probability: number): number {
  return Math.floor((value * probability + 50) / 100)
}

/** The deals after a move on the board, as the backend will have them (R1, R7). Used to move the
 * card at once (P4), before the server answers. A close date set by R2 comes with the server's answer,
 * since only the backend knows what today is. */
export function moveDeal(deals: Deal[], id: number, stage: Stage, index: number): Deal[] {
  const moving = deals.find((d) => d.id === id)
  if (!moving) return deals
  const changed = moving.stage !== stage
  const closing = changed && !isOpen(stage)
  const probability = changed ? stageInfo(stage).probability : moving.probability
  const updated: Deal = {
    ...moving,
    stage,
    probability,
    expected_revenue: expectedRevenue(moving.value, probability),
    is_late: closing ? false : moving.is_late,
    days_late: closing ? 0 : moving.days_late,
  }

  const columns = groupByStage(deals.filter((d) => d.id !== id))
  const target = reorder(
    columns[stage].map((d) => d.id),
    id,
    index,
  )
  const positions = new Map<number, number>()
  target.forEach((dealId, position) => positions.set(dealId, position))
  if (changed) columns[moving.stage].forEach((d, position) => positions.set(d.id, position))

  return deals.map((d) => {
    const base = d.id === id ? updated : d
    const position = positions.get(d.id)
    return position === undefined || position === base.position ? base : { ...base, position }
  })
}

export type ColumnTotals = { count: number; value: number; expected: number }

/** A column's count, total value and expected revenue (P5, P6). */
export function columnTotals(deals: Deal[]): ColumnTotals {
  const value = deals.reduce((sum, d) => sum + d.value, 0)
  const weighted = deals.reduce((sum, d) => sum + d.value * d.probability, 0)
  return {
    count: deals.length,
    value,
    expected: deals.length ? Math.floor((weighted + 50) / 100) : 0,
  }
}

/** The board's figures: open deals only, Won and Lost left out (P5, P6). */
export function boardTotals(deals: Deal[]) {
  const open = deals.filter((d) => isOpen(d.stage))
  const { count, value, expected } = columnTotals(open)
  return { value, expected, count, late: open.filter((d) => d.is_late).length }
}
