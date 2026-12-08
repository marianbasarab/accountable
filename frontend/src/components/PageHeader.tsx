import type { ReactNode } from 'react'

type PageHeaderProps = {
  title: string
  /** A short accent beside the title, in Instrument Serif italic. */
  accent?: ReactNode
  actions?: ReactNode
  children?: ReactNode
}

export function PageHeader({ title, accent, actions, children }: PageHeaderProps) {
  return (
    <header className="mb-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-baseline gap-4">
          <h1 className="text-page-title font-semibold tracking-[-0.015em]">{title}</h1>
          {accent && (
            <span className="truncate font-serif text-[24px] italic text-ink-muted">{accent}</span>
          )}
        </div>
        {actions && <div className="flex items-center gap-3">{actions}</div>}
      </div>
      {children && <div className="mt-4 flex flex-wrap items-center gap-3">{children}</div>}
    </header>
  )
}
