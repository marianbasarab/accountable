import * as Tooltip from '@radix-ui/react-tooltip'
import type { Dashboard } from '../../api/client'
import { ShortMoney } from '../../components/Money'
import { Panel } from '../../components/Panel'
import { formatMoney, plural } from '../../lib/format'
import { stageInfo } from '../../lib/stages'

/** DB4: one bar split by open stage, with a box for each stage beneath it. */
export function PipelineBar({ data }: { data: Dashboard }) {
  const total = data.figures.open_pipeline
  return (
    <Panel
      title="Open pipeline"
      subtitle={`${formatMoney(total)} across ${plural(data.figures.open_deal_count, 'deal')}`}
      className="col-span-12 lg:col-span-7"
      aria-label="Open pipeline"
    >
      <div
        className="mt-1 mb-4 flex h-[18px] gap-[2px] overflow-hidden rounded-[7px]"
        data-testid="pipeline-bar"
      >
        {data.stages
          .filter((s) => s.value > 0)
          .map((s) => (
            <Tooltip.Root key={s.stage}>
              <Tooltip.Trigger asChild>
                <div
                  data-testid={`segment-${s.stage}`}
                  className="h-full"
                  style={{ flex: s.value, backgroundColor: stageInfo(s.stage).color }}
                  aria-label={`${stageInfo(s.stage).label}: ${formatMoney(s.value)}`}
                />
              </Tooltip.Trigger>
              <Tooltip.Portal>
                <Tooltip.Content sideOffset={6} className="panel-raised z-50 px-3 py-2">
                  <p className="text-[12px] font-medium text-ink-muted">
                    {stageInfo(s.stage).label}
                  </p>
                  <p className="num text-[14px] font-semibold">
                    {formatMoney(s.value)}, {total ? Math.round((s.value * 100) / total) : 0}%
                  </p>
                  <Tooltip.Arrow className="fill-raised" />
                </Tooltip.Content>
              </Tooltip.Portal>
            </Tooltip.Root>
          ))}
      </div>
      <div className="grid grid-cols-4 gap-3">
        {data.stages.map((s) => (
          <div
            key={s.stage}
            className="grid grid-cols-[auto_1fr] items-center gap-x-2 rounded-card bg-well px-3 py-2.5"
            data-testid={`stage-${s.stage}`}
          >
            <span
              className="size-[9px] rounded-full"
              style={{ backgroundColor: stageInfo(s.stage).color }}
              aria-hidden="true"
            />
            <span>{stageInfo(s.stage).label}</span>
            <ShortMoney value={s.value} className="col-start-2 text-[17px] font-semibold" />
            <span className="num col-start-2 text-[12px] text-ink-muted">
              {plural(s.count, 'deal')}
            </span>
          </div>
        ))}
      </div>
    </Panel>
  )
}
