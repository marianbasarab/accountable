import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { isNotFound, type Stage } from '../../api/client'
import { Button } from '../../components/Button'
import { Chip } from '../../components/Chip'
import { ConfirmDelete } from '../../components/ConfirmDelete'
import { Panel } from '../../components/Panel'
import {
  DetailList,
  Muted,
  RecordColumns,
  RecordHeader,
  RecordLink,
  RecordSkeleton,
} from '../../components/Record'
import { addedByItems } from '../../components/AddedBy'
import { ErrorPanel, NotFound, PanelSkeleton } from '../../components/States'
import { Timeline } from '../../components/Timeline'
import { formatDate, formatMoney, formatPercent, plural } from '../../lib/format'
import { isOpen, stageInfo } from '../../lib/stages'
import { useActivityActions } from '../activities/ActivityDialog'
import { dealDeletePreview, useDeal, useDealTimeline, useDeleteDeal } from './api'
import { useDealDialog } from './DealDialog'

export function DealPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const deal = useDeal(id)
  const timeline = useDealTimeline(id)
  const remove = useDeleteDeal()
  const { openDealForm } = useDealDialog()
  const activities = useActivityActions({ kind: 'deals', id })
  const [deleting, setDeleting] = useState(false)

  if (Number.isNaN(id) || isNotFound(deal.error)) return <NotFound />
  if (deal.isPending) return <RecordSkeleton />
  if (deal.isError) return <ErrorPanel what="this deal" onRetry={() => deal.refetch()} />
  const d = deal.data
  const closeLabel = isOpen(d.stage) ? 'Expected close' : 'Closed'

  return (
    <>
      <RecordHeader
        kind="Deal"
        name={d.name}
        chips={
          <>
            <Chip stage={d.stage} />
            {d.is_late && <Chip late>{`Late by ${plural(d.days_late, 'day')}`}</Chip>}
          </>
        }
        subtitle={
          <>
            <RecordLink to={`/organizations/${d.organization_id}`}>
              {d.organization_name}
            </RecordLink>
            <span aria-hidden="true" className="mx-1.5">
              ·
            </span>
            <span className="num">{formatMoney(d.value)}</span>
          </>
        }
        onEdit={() => openDealForm({ deal: d })}
        onDelete={() => setDeleting(true)}
      />
      <RecordColumns
        left={
          <>
            <Panel title="Details">
              <DetailList
                items={[
                  {
                    label: 'Organization',
                    value: (
                      <RecordLink to={`/organizations/${d.organization_id}`}>
                        {d.organization_name}
                      </RecordLink>
                    ),
                  },
                  {
                    label: 'Main contact',
                    value: d.contact_id ? (
                      <RecordLink to={`/contacts/${d.contact_id}`}>{d.contact_name}</RecordLink>
                    ) : (
                      <Muted>No main contact</Muted>
                    ),
                  },
                  { label: 'Stage', value: <Chip stage={d.stage} /> },
                  { label: 'Value', value: <span className="num">{formatMoney(d.value)}</span> },
                  {
                    label: 'Probability',
                    value: <span className="num">{formatPercent(d.probability)}</span>,
                  },
                  {
                    label: 'Expected revenue',
                    value: <span className="num">{formatMoney(d.expected_revenue)}</span>,
                  },
                  {
                    label: closeLabel,
                    value: (
                      <span className="flex items-center gap-2">
                        <span
                          className={`num ${d.is_late ? 'font-semibold text-raspberry-ink' : ''}`}
                        >
                          {formatDate(d.close_date)}
                        </span>
                        {d.is_late && (
                          <span className="text-[12px] font-semibold text-raspberry-ink">
                            {plural(d.days_late, 'day')} late
                          </span>
                        )}
                      </span>
                    ),
                  },
                  ...addedByItems(d),
                ]}
              />
            </Panel>
            <ProbabilityPanel stage={d.stage} probability={d.probability} />
          </>
        }
        right={
          <Panel
            title="Timeline"
            subtitle="Logged on this deal, newest first"
            actions={
              <Button variant="primary" size="sm" onClick={activities.logActivity}>
                <Plus size={14} aria-hidden="true" />
                Log activity
              </Button>
            }
          >
            {timeline.isPending ? (
              <PanelSkeleton className="shadow-none" />
            ) : timeline.isError ? (
              <ErrorPanel what="the timeline" onRetry={() => timeline.refetch()} />
            ) : (
              <Timeline
                entries={timeline.data}
                context={{ kind: 'deal', id }}
                onToggleDone={activities.toggleDone}
                onEdit={activities.editActivity}
                onDelete={activities.deleteActivity}
              />
            )}
          </Panel>
        }
      />
      {activities.dialog}
      <ConfirmDelete
        kind="deal"
        target={deleting ? d : null}
        onClose={() => setDeleting(false)}
        loadPreview={dealDeletePreview}
        onConfirm={async () => {
          await remove.mutateAsync(id)
          toast.success('Deal deleted')
          navigate('/deals')
        }}
      />
    </>
  )
}

function ProbabilityPanel({ stage, probability }: { stage: Stage; probability: number }) {
  const info = stageInfo(stage)
  return (
    <Panel title="Probability of close">
      <div className="flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-faint" aria-hidden="true">
          <div
            className="h-full rounded-full"
            style={{ width: `${probability}%`, backgroundColor: info.color }}
          />
        </div>
        <span className="num font-semibold">{formatPercent(probability)}</span>
      </div>
      <p className="mt-2 text-[12px] text-ink-muted">
        The usual probability at {info.label} is {formatPercent(info.probability)}.
      </p>
    </Panel>
  )
}
