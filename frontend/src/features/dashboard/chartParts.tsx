import { format, parse } from 'date-fns'

export const AXIS_TICK = {
  fontFamily: 'JetBrains Mono, monospace',
  fontSize: 11,
  fontWeight: 500,
  fill: 'var(--color-ink-muted)',
}
export const GRID_STROKE = 'var(--color-divider)'

export function monthLabel(month: string): string {
  return format(parse(month, 'yyyy-MM', new Date()), 'MMM')
}

export function monthLong(month: string): string {
  return format(parse(month, 'yyyy-MM', new Date()), 'MMMM yyyy')
}

type TooltipProps = {
  active?: boolean
  label?: string | number
  payload?: readonly { value?: unknown; payload?: Record<string, unknown> }[]
  render: (row: Record<string, unknown>) => string
}

/** A styled chart tooltip: the month and the exact figure (DB9). */
export function ChartTooltip({ active, payload, render }: TooltipProps) {
  const row = payload?.find((item) => item.value != null)?.payload
  if (!active || !row) return null
  return (
    <div className="panel-raised px-3 py-2">
      <p className="text-[12px] font-medium text-ink-muted">{monthLong(String(row.month))}</p>
      <p className="num text-[14px] font-semibold">{render(row)}</p>
    </div>
  )
}

/**
 * Round axis ticks from 0 to just above `max`, about `count` steps of 1, 2, 2.5 or 5 times a power of ten,
 * such as $0, $50K, ..., $200K. Undefined when there is nothing to show, so the chart picks its own.
 */
export function niceTicks(max: number, count = 4): number[] | undefined {
  if (!(max > 0)) return undefined
  const raw = max / count
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= raw) ?? 10 * magnitude
  const steps = Math.ceil(max / step)
  return Array.from({ length: steps + 1 }, (_, i) => i * step)
}
