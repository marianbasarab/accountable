import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core'
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { useMemo, useState } from 'react'
import type { Deal, Stage } from '../../api/client'
import { PageHeader } from '../../components/PageHeader'
import { ErrorPanel, Skeleton } from '../../components/States'
import { formatMoney, plural } from '../../lib/format'
import { STAGES } from '../../lib/stages'
import { useDeals } from '../deals/api'
import { useDealDialog } from '../deals/DealDialog'
import { useMoveDeal } from './api'
import { boardTotals, groupByStage } from './board'
import { Column } from './Column'
import { DealCardOverlay } from './DealCard'

type Ids = Record<Stage, number[]>

const STAGE_IDS = new Set<UniqueIdentifier>(STAGES.map((s) => s.id))

function Figure({
  label,
  value,
  alert = false,
  testId,
}: {
  label: string
  value: string
  alert?: boolean
  testId: string
}) {
  return (
    <div
      className={`rounded-card px-4 py-2.5 shadow-[0_1px_2px_rgba(7,59,76,0.06)] ${alert ? 'bg-raspberry-tint' : 'bg-white'}`}
    >
      <p className={`text-[12px] font-medium ${alert ? 'text-raspberry-ink' : 'text-slate'}`}>
        {label}
      </p>
      <p
        className={`num text-[18px] font-semibold ${alert ? 'text-raspberry-ink' : ''}`}
        data-testid={testId}
      >
        {value}
      </p>
    </div>
  )
}

export function PipelinePage() {
  const deals = useDeals()
  const move = useMoveDeal()
  const { openDealForm } = useDealDialog()
  const [dragIds, setDragIds] = useState<Ids | null>(null)
  const [activeId, setActiveId] = useState<number | null>(null)

  const sensors = useSensors(
    // A short distance before a drag starts, so a click opens the deal (P8).
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const all = useMemo(() => deals.data ?? [], [deals.data])
  const byId = useMemo(() => new Map(all.map((d) => [d.id, d])), [all])
  const savedIds = useMemo(() => {
    const columns = groupByStage(all)
    return Object.fromEntries(STAGES.map((s) => [s.id, columns[s.id].map((d) => d.id)])) as Ids
  }, [all])
  const ids = dragIds ?? savedIds

  // While a card is carried, the board shows it in the column it's over, and every total follows (P5).
  const shown = useMemo(() => {
    const columns = {} as Record<Stage, Deal[]>
    for (const stage of STAGES) {
      columns[stage.id] = ids[stage.id].flatMap((id) => {
        const deal = byId.get(id)
        return deal
          ? [
              deal.stage === stage.id
                ? deal
                : { ...deal, stage: stage.id, probability: stage.probability },
            ]
          : []
      })
    }
    return columns
  }, [ids, byId])
  const totals = boardTotals(Object.values(shown).flat())

  const containerOf = (id: UniqueIdentifier, columns: Ids): Stage | undefined => {
    if (STAGE_IDS.has(id)) return id as Stage
    return STAGES.find((s) => columns[s.id].includes(id as number))?.id
  }

  const onDragStart = ({ active }: DragStartEvent) => {
    setActiveId(active.id as number)
    setDragIds(savedIds)
  }

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return
    setDragIds((current) => {
      const columns = current ?? savedIds
      const from = containerOf(active.id, columns)
      const to = containerOf(over.id, columns)
      if (!from || !to || from === to) return current
      const overIndex = columns[to].indexOf(over.id as number)
      const activeTop = active.rect.current.translated?.top ?? 0
      const below = overIndex >= 0 && activeTop > over.rect.top + over.rect.height / 2
      const index = overIndex >= 0 ? overIndex + (below ? 1 : 0) : columns[to].length
      const target = [...columns[to]]
      target.splice(index, 0, active.id as number)
      return { ...columns, [from]: columns[from].filter((id) => id !== active.id), [to]: target }
    })
  }

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const columns = dragIds ?? savedIds
    setActiveId(null)
    const id = active.id as number
    const deal = byId.get(id)
    const stage = containerOf(id, columns)
    if (!over || !deal || !stage) {
      setDragIds(null)
      return
    }
    let column = columns[stage]
    const overIndex = column.indexOf(over.id as number)
    if (overIndex >= 0) column = arrayMove(column, column.indexOf(id), overIndex)
    const index = column.indexOf(id)
    const unchanged = stage === deal.stage && savedIds[stage].indexOf(id) === index
    if (!unchanged) move({ id, stage, index, fromStage: deal.stage })
    setDragIds(null)
  }

  if (deals.isError) return <ErrorPanel what="the pipeline" onRetry={() => deals.refetch()} />

  const active = activeId !== null ? byId.get(activeId) : undefined

  return (
    <>
      <PageHeader
        title="Pipeline"
        accent={deals.data ? `${plural(totals.count, 'open deal')}` : undefined}
        actions={
          deals.data && (
            <div className="flex gap-3" aria-label="Board totals">
              <Figure label="Open value" value={formatMoney(totals.value)} testId="board-value" />
              <Figure
                label="Expected revenue"
                value={formatMoney(totals.expected)}
                testId="board-expected"
              />
              <Figure label="Open deals" value={String(totals.count)} testId="board-count" />
              {totals.late > 0 && (
                <Figure label="Late" value={String(totals.late)} alert testId="board-late" />
              )}
            </div>
          )
        }
      />
      {deals.isPending ? (
        <div className="flex gap-3" aria-busy="true" aria-label="Loading">
          {STAGES.map((s) => (
            <div
              key={s.id}
              className="flex-1 space-y-2 rounded-panel p-3"
              style={{ backgroundColor: s.tint }}
            >
              <Skeleton className="h-10 bg-white/60" />
              <Skeleton className="h-28 bg-white/70" />
              <Skeleton className="h-28 bg-white/70" />
            </div>
          ))}
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={onDragStart}
          onDragOver={onDragOver}
          onDragEnd={onDragEnd}
          onDragCancel={() => {
            setActiveId(null)
            setDragIds(null)
          }}
        >
          <div className="-mx-1 overflow-x-auto px-1 pb-2">
            <div className="flex items-start gap-3" data-testid="board">
              {STAGES.map((s) => (
                <Column
                  key={s.id}
                  stage={s.id}
                  deals={shown[s.id]}
                  onAdd={(stage) => openDealForm({ stage })}
                />
              ))}
            </div>
          </div>
          <DragOverlay>{active ? <DealCardOverlay deal={active} /> : null}</DragOverlay>
        </DndContext>
      )}
    </>
  )
}
