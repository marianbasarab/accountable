import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import type { Activity } from '../../api/client'
import { ActivityIcon } from '../../components/ActivityIcon'
import { Panel } from '../../components/Panel'
import { FollowUpCheckbox } from '../../components/Timeline'
import { dueLabel } from '../../lib/format'

type FollowUpsProps = {
  followUps: Activity[]
  today: string
  onDone: (activity: Activity) => Promise<unknown> | void
}

/** DB6: follow-ups not done that are overdue or due in the next 7 days, overdue first. */
export function FollowUps({ followUps, today, onDone }: FollowUpsProps) {
  const [ticked, setTicked] = useState<Set<number>>(new Set())

  const rows = useMemo(
    () =>
      followUps
        .filter((f) => !ticked.has(f.id))
        .sort(
          (a, b) =>
            a.follow_up_date!.localeCompare(b.follow_up_date!) ||
            a.occurred_at.localeCompare(b.occurred_at) ||
            a.id - b.id,
        ),
    [followUps, ticked],
  )
  const overdue = rows.filter((f) => f.follow_up_date! < today).length

  const tick = async (activity: Activity) => {
    setTicked((current) => new Set(current).add(activity.id))
    try {
      await onDone(activity)
    } catch {
      setTicked((current) => {
        const next = new Set(current)
        next.delete(activity.id)
        return next
      })
    }
  }

  return (
    <Panel
      title="Follow-ups"
      subtitle={
        rows.length
          ? `${overdue} overdue, ${rows.length - overdue} due in the next 7 days`
          : 'Overdue and due in the next 7 days'
      }
      className="h-full"
      aria-label="Follow-ups"
    >
      {rows.length === 0 ? (
        <p className="py-3 text-ink-muted">No follow-ups due in the next 7 days</p>
      ) : (
        <ul className="flex flex-col">
          {rows.map((activity) => {
            const late = activity.follow_up_date! < today
            const record = activity.deal_id
              ? { to: `/deals/${activity.deal_id}`, name: activity.deal_name }
              : { to: `/contacts/${activity.contact_id}`, name: activity.contact_name }
            return (
              <li
                key={activity.id}
                className="flex items-center gap-2.5 border-b border-faint py-[9px] last:border-b-0"
              >
                <FollowUpCheckbox
                  checked={false}
                  onToggle={() => void tick(activity)}
                  label={`Mark "${activity.description}" done`}
                />
                <span className="grid size-[26px] shrink-0 place-items-center rounded-control bg-icon-bg">
                  <ActivityIcon entry={activity} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{activity.description}</p>
                  <Link to={record.to} className="text-[12px] text-cerulean-ink hover:underline">
                    {record.name}
                  </Link>
                </div>
                <span
                  data-testid="due"
                  className={`text-[12px] font-semibold whitespace-nowrap ${late ? 'text-raspberry-ink' : 'text-ink-muted'}`}
                >
                  {dueLabel(activity.follow_up_date!, today)}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}
