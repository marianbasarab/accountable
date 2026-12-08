import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts'
import type { Dashboard } from '../../api/client'
import { Panel } from '../../components/Panel'
import { plural } from '../../lib/format'
import { AXIS_TICK, ChartTooltip, GRID_STROKE, monthLabel } from './chartParts'

/** DB3: the number of deals won each month, a chart of its own. */
export function DealsWonChart({ data }: { data: Dashboard }) {
  const points = data.months.map((m) => ({
    month: m.month,
    label: monthLabel(m.month),
    won_count: m.won_count,
  }))
  return (
    <Panel
      title="Deals won"
      subtitle="Number of deals won by month"
      className="col-span-12 flex flex-col lg:col-span-7"
      aria-label="Deals won"
    >
      <div data-testid="deals-won-chart" className="min-h-[220px] flex-1">
        <BarChart
          responsive
          style={{ width: '100%', height: '100%' }}
          data={points}
          margin={{ top: 8, right: 8, bottom: 0, left: -16 }}
        >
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
            allowDecimals={false}
            width={40}
          />
          <Tooltip
            cursor={{ fill: 'var(--color-well)' }}
            content={(props) => (
              <ChartTooltip
                {...props}
                render={(row) => `${plural(Number(row.won_count), 'deal')} won`}
              />
            )}
          />
          <Bar
            dataKey="won_count"
            name="Deals won"
            fill="var(--color-cerulean)"
            radius={[4, 4, 0, 0]}
            maxBarSize={28}
            isAnimationActive={false}
          />
        </BarChart>
      </div>
    </Panel>
  )
}
