import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { CalendarDays, User } from 'lucide-react'
import { Link } from 'react-router'
import type { Deal } from '../../api/client'
import { Chip } from '../../components/Chip'
import { formatDate, formatMoney, formatPercent } from '../../lib/format'
import { isOpen, stageInfo } from '../../lib/stages'

// Stretches the name link over its whole card, keeping the card's grab cursor.
const coverCard = 'after:absolute after:inset-0 after:cursor-grab active:after:cursor-grabbing'

/** A card's contents (P2): name, organization, value, probability, close date and main contact.
 * With `linkCoversCard`, a click anywhere on the card follows the name's link. */
export function DealCardBody({
  deal,
  linkCoversCard = false,
}: {
  deal: Deal
  linkCoversCard?: boolean
}) {
  const open = isOpen(deal.stage)
  return (
    <>
      <Link
        to={`/deals/${deal.id}`}
        className={`text-[13.5px] leading-[1.3] font-semibold hover:underline ${linkCoversCard ? coverCard : ''}`}
        draggable={false}
      >
        {deal.name}
      </Link>
      <p className="-mt-1 truncate text-[12px] text-ink-muted">{deal.organization_name}</p>
      <div className="flex items-center justify-between gap-1.5 text-[13px]">
        <span className="num font-semibold">{formatMoney(deal.value)}</span>
        <span className="num text-[12px] text-ink-muted">{formatPercent(deal.probability)}</span>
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
          className={`num inline-flex items-center gap-1 ${deal.is_late ? 'font-semibold text-raspberry-ink' : 'text-ink-muted'}`}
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
            <User size={12} aria-hidden="true" className="text-ink-muted" />
            <span className="truncate">{deal.contact_name}</span>
          </>
        ) : (
          <span className="text-ink-muted">No main contact</span>
        )}
      </div>
    </>
  )
}

const cardClass = 'flex flex-col gap-1.5 rounded-card p-3 text-left'

/** A sortable card. Its name's link covers the card, so clicking it without dragging opens the deal
 * (P8); with the keyboard, Tab reaches that link and Space or Enter on the card picks it up. */
export function DealCard({ deal }: { deal: Deal }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: deal.id })

  // The card is also the drag's activator, so Enter on the link inside opens the deal, not a drag.
  const setCardRef = (node: HTMLElement | null) => {
    setNodeRef(node)
    setActivatorNodeRef(node)
  }

  return (
    <div
      ref={setCardRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...attributes}
      {...listeners}
      aria-label={`${deal.name}, ${formatMoney(deal.value)}`}
      aria-roledescription="deal card"
      data-testid="deal-card"
      data-deal-id={deal.id}
      className={`${cardClass} relative shrink-0 bg-panel cursor-grab shadow-(--shadow-card) outline-none focus-visible:outline-2 focus-visible:outline-focus active:cursor-grabbing ${
        isDragging ? 'opacity-0' : ''
      }`}
    >
      <DealCardBody deal={deal} linkCoversCard />
    </div>
  )
}

/** The card as it's carried, lifted with a stronger shadow. */
export function DealCardOverlay({ deal }: { deal: Deal }) {
  return (
    <div
      data-testid="deal-card-overlay"
      className={`${cardClass} rotate-[1.5deg] bg-raised cursor-grabbing shadow-(--shadow-lifted)`}
    >
      <DealCardBody deal={deal} />
    </div>
  )
}
