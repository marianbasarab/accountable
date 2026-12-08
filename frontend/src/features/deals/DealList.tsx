import type { Deal } from '../../api/client'
import { Chip } from '../../components/Chip'
import { Muted, RecordLink } from '../../components/Record'
import { formatMoney } from '../../lib/format'

/** A short list of deals with their value and stage, for record pages. */
export function DealList({ deals, empty = 'No deals yet.' }: { deals: Deal[]; empty?: string }) {
  if (deals.length === 0) return <Muted>{empty}</Muted>
  return (
    <ul className="flex flex-col">
      {deals.map((deal) => (
        <li
          key={deal.id}
          className="flex items-center justify-between gap-3 border-b border-faint py-2.5 last:border-b-0"
        >
          <div className="min-w-0">
            <RecordLink to={`/deals/${deal.id}`}>{deal.name}</RecordLink>
            <p className="num text-[12px] text-ink-muted">{formatMoney(deal.value)}</p>
          </div>
          <div className="flex items-center gap-1.5">
            {deal.is_late && <Chip late />}
            <Chip stage={deal.stage} />
          </div>
        </li>
      ))}
    </ul>
  )
}
