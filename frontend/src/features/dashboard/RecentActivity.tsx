import { Link } from 'react-router'
import type { Activity } from '../../api/client'
import { ActivityIcon } from '../../components/ActivityIcon'
import { authorName } from '../../components/AddedBy'
import { Panel } from '../../components/Panel'
import { formatDateTime } from '../../lib/format'

/** DB7: the 10 newest timeline entries across every record, each linked to its record. */
export function RecentActivity({ entries }: { entries: Activity[] }) {
  return (
    <Panel
      title="Recent activity"
      className="col-span-12 lg:col-span-6"
      aria-label="Recent activity"
    >
      {entries.length === 0 ? (
        <p className="text-ink-muted">Nothing has happened yet.</p>
      ) : (
        <ul className="flex flex-col gap-3" data-testid="recent">
          {entries.map((entry) => {
            const system = entry.type === 'system'
            const record = entry.deal_id
              ? { to: `/deals/${entry.deal_id}`, name: entry.deal_name }
              : { to: `/contacts/${entry.contact_id}`, name: entry.contact_name }
            return (
              <li key={entry.id} className="flex items-start gap-2.5">
                <span
                  className={`grid size-[26px] shrink-0 place-items-center rounded-full ${
                    system ? 'bg-midnight text-sea-mist' : 'bg-icon-bg'
                  }`}
                >
                  <ActivityIcon entry={entry} size={13} />
                </span>
                <div className="min-w-0">
                  <p className="font-medium">{entry.description}</p>
                  <p className="text-[12px] text-ink-muted">
                    <Link to={record.to} className="text-cerulean-ink hover:underline">
                      {record.name}
                    </Link>
                    <span aria-hidden="true" className="mx-1.5">
                      ·
                    </span>
                    <span className="num">{formatDateTime(entry.occurred_at)}</span>
                    <span aria-hidden="true" className="mx-1.5">
                      ·
                    </span>
                    {authorName(entry.created_by)}
                  </p>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}
