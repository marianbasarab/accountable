import { format, parse } from 'date-fns'

export const AXIS_TICK = { fontFamily: 'JetBrains Mono, monospace', fontSize: 11, fontWeight: 500, fill: '#5A7680' }
export const GRID_STROKE = '#E3EAEC'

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
    <div className="panel px-3 py-2">
      <p className="text-[12px] font-medium text-slate">{monthLong(String(row.month))}</p>
      <p className="num text-[14px] font-semibold">{render(row)}</p>
    </div>
  )
}
