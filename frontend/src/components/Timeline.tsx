import * as AlertDialog from '@radix-ui/react-alert-dialog'
import * as Checkbox from '@radix-ui/react-checkbox'
import { Check, Pencil, Trash } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import type { Activity } from '../api/client'
import { formatDate, formatDateTime } from '../lib/format'
import { authorName } from './AddedBy'
import { ActivityIcon, TYPE_LABELS } from './ActivityIcon'
import { Button, buttonClass } from './Button'

export type TimelineContext = { kind: 'organization' | 'contact' | 'deal'; id: number }

type TimelineProps = {
  entries: Activity[]
  context: TimelineContext
  onToggleDone: (entry: Activity, done: boolean) => void
  onEdit: (entry: Activity) => void
  onDelete: (entry: Activity) => Promise<void> | void
}

/** The record an entry was logged on, when that isn't the page you're on (A3). */
function loggedElsewhere(entry: Activity, context: TimelineContext) {
  if (context.kind === 'deal' && entry.deal_id === context.id) return null
  if (context.kind === 'contact' && entry.contact_id === context.id) return null
  if (entry.deal_id != null)
    return { to: `/deals/${entry.deal_id}`, name: entry.deal_name ?? 'a deal' }
  if (entry.contact_id != null)
    return { to: `/contacts/${entry.contact_id}`, name: entry.contact_name ?? 'a contact' }
  return null
}

/** Timeline entries, newest first as the API sends them (A3 to A5). */
export function Timeline({ entries, context, onToggleDone, onEdit, onDelete }: TimelineProps) {
  const [deleting, setDeleting] = useState<Activity | null>(null)

  if (entries.length === 0) {
    return (
      <p className="py-2 text-ink-muted">
        Nothing has happened here yet. Log a call, email or note to start the timeline.
      </p>
    )
  }

  return (
    <>
      <ol className="flex flex-col" aria-label="Timeline">
        {entries.map((entry) => {
          const system = entry.type === 'system'
          const elsewhere = loggedElsewhere(entry, context)
          return (
            <li
              key={entry.id}
              data-testid="timeline-entry"
              data-system={system || undefined}
              className="group flex gap-3 border-b border-faint py-3 last:border-b-0"
            >
              <span
                className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-full ${
                  system ? 'bg-midnight text-sea-mist' : 'bg-icon-bg text-ink'
                }`}
                title={TYPE_LABELS[entry.type]}
              >
                <ActivityIcon entry={entry} />
                <span className="sr-only">{TYPE_LABELS[entry.type]}</span>
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium break-words">{entry.description}</p>
                <p className="mt-0.5 text-[12px] text-ink-muted">
                  {elsewhere && (
                    <>
                      on{' '}
                      <Link to={elsewhere.to} className="text-cerulean-ink hover:underline">
                        {elsewhere.name}
                      </Link>
                      <span aria-hidden="true" className="mx-1.5">
                        ·
                      </span>
                    </>
                  )}
                  <time className="num" dateTime={entry.occurred_at}>
                    {formatDateTime(entry.occurred_at)}
                  </time>
                  <span aria-hidden="true" className="mx-1.5">
                    ·
                  </span>
                  {authorName(entry.created_by)}
                </p>
                {entry.follow_up_date && (
                  <FollowUp entry={entry} onToggle={(done) => onToggleDone(entry, done)} />
                )}
              </div>
              {!system && (
                <div className="flex shrink-0 items-start gap-1 opacity-70 group-hover:opacity-100 focus-within:opacity-100">
                  <Button
                    size="sm"
                    variant="quiet"
                    onClick={() => onEdit(entry)}
                    aria-label={`Edit "${entry.description}"`}
                  >
                    <Pencil size={13} aria-hidden="true" />
                  </Button>
                  <Button
                    size="sm"
                    variant="quiet"
                    className="text-raspberry-ink hover:bg-raspberry-tint"
                    onClick={() => setDeleting(entry)}
                    aria-label={`Delete "${entry.description}"`}
                  >
                    <Trash size={13} aria-hidden="true" />
                  </Button>
                </div>
              )}
            </li>
          )
        })}
      </ol>

      <AlertDialog.Root
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
      >
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-40 bg-overlay" />
          <AlertDialog.Content className="panel-raised fixed top-[20vh] left-1/2 z-50 w-[calc(100vw-32px)] max-w-md -translate-x-1/2 px-6 py-5">
            <AlertDialog.Title className="text-panel-title font-semibold">
              Delete activity
            </AlertDialog.Title>
            <AlertDialog.Description className="mt-2">
              Delete "{deleting?.description}"?
            </AlertDialog.Description>
            <div className="mt-5 flex justify-end gap-2">
              <AlertDialog.Cancel asChild>
                <Button>Cancel</Button>
              </AlertDialog.Cancel>
              <AlertDialog.Action asChild>
                <button
                  type="button"
                  className={buttonClass('danger')}
                  onClick={() => {
                    if (deleting) void onDelete(deleting)
                  }}
                >
                  Delete activity
                </button>
              </AlertDialog.Action>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </>
  )
}

/** A follow-up's date and done checkbox: overdue in Raspberry, done struck through (A4). */
export function FollowUpCheckbox({
  checked,
  onToggle,
  label,
}: {
  checked: boolean
  onToggle: (done: boolean) => void
  label: string
}) {
  return (
    <Checkbox.Root
      checked={checked}
      onCheckedChange={(value) => onToggle(value === true)}
      aria-label={label}
      className="grid size-[18px] shrink-0 place-items-center rounded-[5px] bg-field shadow-[inset_0_0_0_1.5px_var(--color-checkbox-line)] data-[state=checked]:bg-sea-green data-[state=checked]:shadow-none"
    >
      <Checkbox.Indicator>
        <Check size={13} strokeWidth={3} className="text-midnight" aria-hidden="true" />
      </Checkbox.Indicator>
    </Checkbox.Root>
  )
}

function FollowUp({ entry, onToggle }: { entry: Activity; onToggle: (done: boolean) => void }) {
  const date = formatDate(entry.follow_up_date!)
  const tone = entry.follow_up_done
    ? 'text-ink-muted line-through'
    : entry.is_overdue
      ? 'font-semibold text-raspberry-ink'
      : 'text-ink'
  return (
    <div className="mt-2 flex items-center gap-2 text-[12px]" data-testid="follow-up">
      <FollowUpCheckbox
        checked={entry.follow_up_done}
        onToggle={onToggle}
        label={`Follow-up on ${date} done`}
      />
      <span className={tone} data-overdue={entry.is_overdue || undefined}>
        Follow up <span className="num">{date}</span>
        {entry.is_overdue && !entry.follow_up_done && ', overdue'}
      </span>
    </div>
  )
}
