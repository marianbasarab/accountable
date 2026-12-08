import type { ReactNode } from 'react'

type PanelProps = {
  title?: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  children?: ReactNode
  className?: string
  /** Set to false to manage the inner padding yourself. */
  padded?: boolean
  'aria-label'?: string
}

/** A white rounded panel, with an optional title row (18px semibold). */
export function Panel({
  title,
  subtitle,
  actions,
  children,
  className = '',
  padded = true,
  ...rest
}: PanelProps) {
  return (
    <section
      className={`panel ${padded ? 'px-[22px] py-5' : ''} ${className}`}
      aria-label={rest['aria-label']}
    >
      {(title || actions) && (
        <div className="mb-3.5 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {title && <h2 className="text-[16px] font-semibold tracking-[-0.005em]">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-[12px] text-slate">{subtitle}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  )
}
