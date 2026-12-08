import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Button } from './Button'

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`animate-pulse rounded-control bg-ghost ${className}`} />
  )
}

/** Grey placeholder rows in the shape of a table. */
export function TableSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="panel space-y-3 px-[22px] py-5" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-4 w-1/3" />
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-7 w-full" />
      ))}
    </div>
  )
}

export function PanelSkeleton({
  className = '',
  lines = 4,
}: {
  className?: string
  lines?: number
}) {
  return (
    <div
      className={`panel space-y-3 px-[22px] py-5 ${className}`}
      aria-busy="true"
      aria-label="Loading"
    >
      <Skeleton className="h-4 w-1/3" />
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className="h-5" />
      ))}
    </div>
  )
}

export function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 py-2 text-ink-muted">
      <p>{children}</p>
      {action}
    </div>
  )
}

/** "Couldn't load deals. Try again." with a retry button, inside the panel that failed. */
export function ErrorPanel({
  what,
  onRetry,
  className = '',
}: {
  what: string
  onRetry: () => void
  className?: string
}) {
  return (
    <div
      role="alert"
      className={`panel flex items-center justify-between gap-4 px-[22px] py-5 ${className}`}
    >
      <p>
        Couldn't load {what}.{' '}
        <span className="text-ink-muted">Check that the app is running, then try again.</span>
      </p>
      <Button onClick={onRetry}>Try again</Button>
    </div>
  )
}

export function NotFound() {
  return (
    <div className="panel mx-auto mt-10 max-w-lg px-8 py-10 text-center">
      <h1 className="text-page-title font-semibold">Page not found</h1>
      <p className="mt-2 text-ink-muted">This page doesn't exist, or the record was deleted.</p>
      <Link
        to="/"
        className="mt-5 inline-block font-semibold text-cerulean-ink underline-offset-2 hover:underline"
      >
        Go to the dashboard
      </Link>
    </div>
  )
}
