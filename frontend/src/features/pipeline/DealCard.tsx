import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { CalendarDays, User } from 'lucide-react'
import type { MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import type { Deal } from '../../api/client'
import { Chip } from '../../components/Chip'
import { formatDate, formatMoney, formatPercent } from '../../lib/format'
import { isOpen, stageInfo } from '../../lib/stages'

/** A card's contents (P2): name, organization, value, probability, close date and main contact. */
export function DealCardBody({ deal }: { deal: Deal }) {
  const open = isOpen(deal.stage)
  return (
    <>
      <Link
        to={`/deals/${deal.id}`}
        className="text-[13.5px] leading-[1.3] font-semibold hover:underline"
        draggable={false}
      >
        {deal.name}
      </Link>
      <p className="-mt-1 truncate text-[12px] text-slate">{deal.organization_name}</p>
      <div className="flex items-center justify-between gap-1.5 text-[13px]">
        <span className="num font-semibold">{formatMoney(deal.value)}</span>
        <span className="num text-[12px] text-slate">{formatPercent(deal.probability)}</span>
      </div>
      {open && (
        <div className="h-1 overflow-hidden rounded-sm bg-faint" aria-hidden="true">
          <span
            className="block h-full rounded-sm"
            style={{ width: `${deal.probability}%`, backgroundColor: stageInfo(deal.stage).color }}
          />
        </div>
      )}
      <div className="flex items-center justify-between gap-1.5 text-[11.5px]">
        <span
          className={`num inline-flex items-center gap-1 ${deal.is_late ? 'font-semibold text-raspberry-ink' : 'text-slate'}`}
        >
          <CalendarDays size={12} aria-hidden="true" />
          {open ? '' : 'Closed '}
          {formatDate(deal.close_date)}
        </span>
        {deal.is_late && <Chip late>{`Late ${deal.days_late}d`}</Chip>}
      </div>
      <div className="flex items-center gap-1.5 text-[12px]">
        {deal.contact_name ? (
          <>
            <User size={12} aria-hidden="true" className="text-slate" />
            <span className="truncate">{deal.contact_name}</span>
          </>
        ) : (
          <span className="text-slate">No main contact</span>
        )}
      </div>
    </>
  )
}

const cardClass = 'flex flex-col gap-1.5 rounded-card bg-white p-3 text-left'

/** A sortable card. Clicking it, without dragging, opens the deal (P8). */
export function DealCard({ deal }: { deal: Deal }) {
  const navigate = useNavigate()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: deal.id })

  const open = (event: MouseEvent) => {
    if ((event.target as HTMLElement).closest('a')) return
    navigate(`/deals/${deal.id}`)
  }

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...attributes}
      {...listeners}
      aria-label={`${deal.name}, ${formatMoney(deal.value)}`}
      aria-roledescription="deal card"
      data-testid="deal-card"
      data-deal-id={deal.id}
      onClick={open}
      className={`${cardClass} shrink-0 cursor-grab shadow-card outline-none focus-visible:outline-2 focus-visible:outline-cerulean active:cursor-grabbing ${
        isDragging ? 'opacity-0' : ''
      }`}
    >
      <DealCardBody deal={deal} />
    </div>
  )
}

/** The card as it's carried, lifted with a stronger shadow. */
export function DealCardOverlay({ deal }: { deal: Deal }) {
  return (
    <div className={`${cardClass} rotate-[1.5deg] cursor-grabbing shadow-lifted`}>
      <DealCardBody deal={deal} />
    </div>
  )
}
