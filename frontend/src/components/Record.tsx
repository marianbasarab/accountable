import { Pencil, Trash } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Button } from './Button'
import { PanelSkeleton, Skeleton } from './States'

type RecordHeaderProps = {
  /** "Organization", "Contact" or "Deal", shown small above the name. */
  kind: string
  name: string
  chips?: ReactNode
  subtitle?: ReactNode
  onEdit: () => void
  onDelete: () => void
}

/** The record page's header panel: name, chips, Edit and Delete. */
export function RecordHeader({ kind, name, chips, subtitle, onEdit, onDelete }: RecordHeaderProps) {
  return (
    <section className="panel mb-6 flex flex-wrap items-center justify-between gap-4 px-7 py-6">
      <div className="min-w-0">
        <p className="text-[12px] font-medium text-ink-muted">{kind}</p>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-page-title font-semibold tracking-[-0.015em]">{name}</h1>
          {chips}
        </div>
        {subtitle && <div className="mt-1.5 text-ink-muted">{subtitle}</div>}
      </div>
      <div className="flex gap-2">
        <Button onClick={onEdit}>
          <Pencil size={14} aria-hidden="true" />
          Edit {kind.toLowerCase()}
        </Button>
        <Button
          onClick={onDelete}
          className="bg-raspberry-tint text-raspberry-ink hover:bg-raspberry-tint-hover"
        >
          <Trash size={14} aria-hidden="true" />
          Delete {kind.toLowerCase()}
        </Button>
      </div>
    </section>
  )
}

/** Label and value rows for a record's details. */
export function DetailList({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-[minmax(120px,auto)_1fr] gap-x-6 gap-y-3">
      {items.map((item) => (
        <div key={item.label} className="contents">
          <dt className="text-[12px] font-medium text-ink-muted">{item.label}</dt>
          <dd className="min-w-0 break-words">{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Muted({ children }: { children: ReactNode }) {
  return <span className="text-ink-muted">{children}</span>
}

/** A link to a record, in Cerulean (G7). */
export function RecordLink({
  to,
  children,
  className = '',
}: {
  to: string
  children: ReactNode
  className?: string
}) {
  return (
    <Link to={to} className={`font-medium text-cerulean-ink hover:underline ${className}`}>
      {children}
    </Link>
  )
}

/** Placeholder shapes in the layout of a record page. */
export function RecordSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="panel mb-6 space-y-3 px-7 py-6">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-8 w-72" />
      </div>
      <div className="grid grid-cols-12 gap-6">
        <PanelSkeleton className="col-span-5" lines={6} />
        <PanelSkeleton className="col-span-7" lines={8} />
      </div>
    </div>
  )
}

/** Two columns under the header: details and linked records on the left, the timeline on the right. */
export function RecordColumns({ left, right }: { left: ReactNode; right: ReactNode }) {
  return (
    <div className="grid grid-cols-12 items-start gap-6">
      <div className="col-span-12 flex flex-col gap-6 lg:col-span-5">{left}</div>
      <div className="col-span-12 flex flex-col gap-6 lg:col-span-7">{right}</div>
    </div>
  )
}
