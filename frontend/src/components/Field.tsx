import { useId, type ComponentProps, type ReactNode } from 'react'

export const inputClass =
  'h-9 w-full rounded-control bg-field px-3 text-[14px] text-ink shadow-[inset_0_0_0_1px_var(--color-input-line)] ' +
  'placeholder:text-ink-muted/70 focus:outline-none focus:shadow-[inset_0_0_0_2px_var(--color-focus)] ' +
  'aria-[invalid=true]:shadow-[inset_0_0_0_1.5px_var(--color-raspberry)]'

type FieldProps = {
  label: string
  error?: string
  hint?: string
  optional?: boolean
  children: (props: {
    id: string
    'aria-invalid': boolean
    'aria-describedby'?: string
  }) => ReactNode
  className?: string
}

/** A label, its control and the error under it. */
export function Field({ label, error, hint, optional, children, className = '' }: FieldProps) {
  const id = useId()
  const messageId = `${id}-message`
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-[12px] font-medium text-ink-muted">
        {label}
        {optional && <span className="font-normal"> (optional)</span>}
      </label>
      {children({
        id,
        'aria-invalid': !!error,
        'aria-describedby': error || hint ? messageId : undefined,
      })}
      {error ? (
        <p id={messageId} className="text-[12px] font-medium text-raspberry-ink">
          {error}
        </p>
      ) : hint ? (
        <p id={messageId} className="text-[12px] text-ink-muted">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

export function TextInput({ className = '', ...props }: ComponentProps<'input'>) {
  return <input className={`${inputClass} ${className}`} {...props} />
}

export function TextArea({ className = '', ...props }: ComponentProps<'textarea'>) {
  return <textarea className={`${inputClass} h-auto min-h-20 py-2 ${className}`} {...props} />
}

export function Select({ className = '', ...props }: ComponentProps<'select'>) {
  return <select className={`${inputClass} pr-8 ${className}`} {...props} />
}

type Option<T extends string> = { value: T; label: string }

/** A row of radio buttons that looks like a segmented control. */
export function Segmented<T extends string>({
  name,
  value,
  onChange,
  options,
  label,
}: {
  name: string
  value: T
  onChange: (value: T) => void
  options: readonly Option<T>[]
  label: string
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex gap-1 rounded-control bg-page p-1"
    >
      {options.map((option) => (
        <label
          key={option.value}
          className={`flex h-7 cursor-pointer items-center rounded-[6px] px-3 text-[13px] font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus ${
            value === option.value
              ? 'bg-raised text-ink shadow-(--shadow-card)'
              : 'text-ink-muted hover:text-ink'
          }`}
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            className="sr-only"
          />
          {option.label}
        </label>
      ))}
    </div>
  )
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null
  return (
    <p
      role="alert"
      className="rounded-control bg-raspberry-tint px-3 py-2 text-[13px] font-medium text-raspberry-ink"
    >
      {message}
    </p>
  )
}
