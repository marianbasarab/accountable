import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceDot,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { Dashboard } from '../../api/client'
import { formatMoney, formatMoneyShort, formatPercent, plural } from '../../lib/format'
import { AXIS_TICK, ChartTooltip, GRID_STROKE, monthLabel, niceTicks } from './chartParts'

function Mini({
  label,
  value,
  note,
  testId,
}: {
  label: string
  value: string
  note?: string
  testId: string
}) {
  return (
    <div className="rounded-card bg-well px-3.5 py-3">
      <p className="text-[12px] font-medium text-ink-muted">{label}</p>
      <p className="num text-[20px] font-semibold tracking-[-0.02em]" data-testid={testId}>
        {value}
        {note && (
          <span className="ml-2 text-[12px] font-medium tracking-normal text-ink-muted">
            {note}
          </span>
        )}
      </p>
    </div>
  )
}

/** DB1 and DB2: revenue won as a large figure with the line chart beside it, and three small figures. */
export function RevenuePanel({ data }: { data: Dashboard }) {
  const { figures } = data
  const last = data.months.length - 1
  // The month in progress is the last stretch of the line, dashed.
  const points = data.months.map((m, i) => ({
    month: m.month,
    label: monthLabel(m.month),
    won_value: m.won_value,
    won_count: m.won_count,
    done: i < last ? m.won_value : null,
    progress: i >= last - 1 ? m.won_value : null,
  }))
  // The best month carries its exact figure above its point, as in the mockup.
  const peak = points.reduce<(typeof points)[number] | undefined>(
    (best, p) => (p.won_value > (best?.won_value ?? 0) ? p : best),
    undefined,
  )
  const ticks = niceTicks(peak?.won_value ?? 0)

  return (
    <section
      className="panel col-span-12 grid grid-cols-[300px_1fr] gap-7 px-7 py-[26px]"
      aria-label="Revenue won"
    >
      <div>
        <p className="text-[13px] font-semibold text-ink-muted">Revenue won, last 12 months</p>
        <p
          className="num mt-1.5 mb-1 text-[48px] leading-[1.1] font-semibold tracking-[-0.04em]"
          data-testid="won-value"
        >
          {formatMoney(figures.won_value)}
        </p>
        <p className="text-[13px] font-semibold text-sea-green-ink" data-testid="won-count">
          {plural(figures.won_count, 'deal')} won in the last 12 months
        </p>
        <div className="mt-[22px] flex flex-col gap-3.5">
          <Mini
            label="Open pipeline"
            value={formatMoney(figures.open_pipeline)}
            note={plural(figures.open_deal_count, 'deal')}
            testId="open-pipeline"
          />
          <Mini
            label="Expected revenue"
            value={formatMoney(figures.expected_revenue)}
            testId="expected-revenue"
          />
          <Mini
            label="Win rate"
            value={figures.win_rate == null ? 'No closed deals' : formatPercent(figures.win_rate)}
            note={`${figures.won_count} won, ${figures.lost_count} lost`}
            testId="win-rate"
          />
        </div>
      </div>
      <div className="min-w-0" data-testid="revenue-chart">
        <ComposedChart
          responsive
          style={{ width: '100%', height: 330 }}
          data={points}
          margin={{ top: 24, right: 12, bottom: 0, left: 0 }}
        >
          <defs>
            <linearGradient id="revenue-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-sea-green)" stopOpacity={0.22} />
              <stop offset="100%" stopColor="var(--color-sea-green)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={GRID_STROKE} />
          <XAxis
            dataKey="label"
            tick={AXIS_TICK}
            axisLine={false}
            tickLine={false}
            dy={8}
            interval={0}
          />
          <YAxis
            tick={AXIS_TICK}
            axisLine={false}
            tickLine={false}
            width={56}
            ticks={ticks}
            domain={ticks ? [0, ticks[ticks.length - 1]] : undefined}
            tickFormatter={(value: number) => formatMoneyShort(value)}
          />
          <Tooltip
            cursor={{ stroke: 'var(--color-chart-cursor)', strokeWidth: 1 }}
            content={(props) => (
              <ChartTooltip
                {...props}
                render={(row) =>
                  `${formatMoney(Number(row.won_value))} from ${plural(Number(row.won_count), 'deal')}`
                }
              />
            )}
          />
          <Area
            type="linear"
            dataKey="done"
            name="Revenue won"
            stroke="var(--color-sea-green)"
            strokeWidth={2.5}
            fill="url(#revenue-fill)"
            dot={{
              r: 3.5,
              fill: 'var(--color-panel)',
              stroke: 'var(--color-sea-green)',
              strokeWidth: 2,
            }}
            activeDot={{
              r: 5,
              fill: 'var(--color-sea-green)',
              stroke: 'var(--color-panel)',
              strokeWidth: 2,
            }}
            connectNulls={false}
            isAnimationActive={false}
          />
          <Line
            type="linear"
            dataKey="progress"
            name="Revenue won, month in progress"
            stroke="var(--color-sea-green)"
            strokeWidth={2.5}
            strokeDasharray="5 5"
            dot={(props: { cx?: number; cy?: number; index?: number }) =>
              props.index === last ? (
                <circle
                  key="current"
                  cx={props.cx}
                  cy={props.cy}
                  r={3.5}
                  fill="var(--color-sea-green)"
                />
              ) : (
                <g key={`skip-${props.index}`} />
              )
            }
            activeDot={{
              r: 5,
              fill: 'var(--color-sea-green)',
              stroke: 'var(--color-panel)',
              strokeWidth: 2,
            }}
            connectNulls={false}
            isAnimationActive={false}
            legendType="none"
          />
          {peak && (
            <ReferenceDot
              x={peak.label}
              y={peak.won_value}
              r={0}
              label={{
                value: formatMoney(peak.won_value),
                position: 'top',
                offset: 10,
                fill: 'var(--color-ink)',
                fontFamily: 'JetBrains Mono, monospace',
                fontSize: 12,
                fontWeight: 600,
              }}
            />
          )}
        </ComposedChart>
      </div>
    </section>
  )
}
