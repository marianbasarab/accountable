import type { Dashboard } from '../../api/client'
import { ShortMoney } from '../../components/Money'
import { Panel } from '../../components/Panel'
import { stageInfo } from '../../lib/stages'

/** DB5: the value that reached each stage, open and won deals, lost ones left out. */
export function Funnel({ data }: { data: Dashboard }) {
  return (
    <Panel
      title="Sales funnel"
      subtitle="Value that reached each stage, open deals and deals won in the last 12 months"
      className="col-span-12 flex flex-col lg:col-span-6"
      aria-label="Sales funnel"
    >
      <div
        className="flex max-h-[300px] flex-1 flex-col justify-evenly gap-1.5"
        data-testid="funnel"
      >
        {data.funnel.map((step) => (
          <div
            key={step.stage}
            className="grid grid-cols-[96px_1fr_112px] items-center gap-3"
            data-testid={`funnel-${step.stage}`}
          >
            <span className="font-medium">{stageInfo(step.stage).label}</span>
            <div className="flex h-[26px] justify-center">
              <div
                className="h-full rounded-[6px]"
                style={{ width: `${step.share}%`, backgroundColor: stageInfo(step.stage).color }}
                aria-hidden="true"
              />
            </div>
            <span className="num text-right text-[12.5px]">
              <ShortMoney value={step.value} />{' '}
              <span className="text-ink-muted">{step.share}%</span>
            </span>
          </div>
        ))}
      </div>
    </Panel>
  )
}
