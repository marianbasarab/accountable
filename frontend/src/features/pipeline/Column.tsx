import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { Plus } from 'lucide-react'
import type { Deal, Stage } from '../../api/client'
import { StageDot } from '../../components/Chip'
import { formatMoney } from '../../lib/format'
import { stageInfo } from '../../lib/stages'
import { columnTotals } from './board'
import { DealCard } from './DealCard'

type ColumnProps = {
  stage: Stage
  deals: Deal[]
  onAdd: (stage: Stage) => void
}

/** One stage: its header with count, total and expected revenue (P5, P6), "Add deal" (P7) and its cards. */
export function Column({ stage, deals, onAdd }: ColumnProps) {
  const info = stageInfo(stage)
  const totals = columnTotals(deals)
  const { setNodeRef, isOver } = useDroppable({ id: stage })

  return (
    <section
      aria-label={`${info.label} column`}
      data-testid={`column-${stage}`}
      className="flex max-h-[calc(100vh-232px)] min-h-[320px] min-w-[196px] flex-1 flex-col gap-2.5 rounded-panel p-3"
      style={{ backgroundColor: info.tint }}
    >
      <header className="flex flex-col gap-1 px-1 pt-0.5">
        <div className="flex items-center gap-2 text-[14px] font-semibold">
          <StageDot stage={stage} />
          <h2>{info.label}</h2>
          <span
            className="num ml-auto text-[12px] font-medium text-ink-muted"
            data-testid="column-count"
          >
            {totals.count}
          </span>
        </div>
        <div className="flex flex-col text-[12px]">
          <span className="num font-medium" data-testid="column-value">
            {formatMoney(totals.value)}
          </span>
          {info.open ? (
            <span className="num text-ink-muted" data-testid="column-expected">
              {formatMoney(totals.expected)} exp.
            </span>
          ) : (
            <span className="text-ink-muted">Not in totals</span>
          )}
        </div>
      </header>
      <button
        type="button"
        onClick={() => onAdd(stage)}
        className="flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-control bg-panel/60 text-[13px] font-semibold text-ink-muted hover:bg-panel hover:text-ink"
        aria-label={`Add deal to ${info.label}`}
      >
        <Plus size={14} aria-hidden="true" />
        Add deal
      </button>
      <SortableContext
        id={stage}
        items={deals.map((d) => d.id)}
        strategy={verticalListSortingStrategy}
      >
        <div
          ref={setNodeRef}
          data-testid={`cards-${stage}`}
          className={`-mx-1 flex min-h-[80px] flex-1 flex-col gap-2 overflow-y-auto rounded-card px-1 pt-0.5 pb-2 transition-colors ${
            isOver ? 'bg-panel/30' : ''
          }`}
        >
          {deals.map((deal) => (
            <DealCard key={deal.id} deal={deal} />
          ))}
          {deals.length === 0 && (
            <p className="px-2 py-4 text-center text-[12px] text-ink-muted">
              No deals at {info.label}
            </p>
          )}
        </div>
      </SortableContext>
    </section>
  )
}
