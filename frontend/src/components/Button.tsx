import type { ButtonHTMLAttributes } from 'react'

type Variant = 'primary' | 'ghost' | 'danger' | 'quiet'
type Size = 'md' | 'sm'

const variants: Record<Variant, string> = {
  primary: 'bg-sea-green text-midnight hover:brightness-95',
  ghost: 'bg-ghost text-midnight hover:bg-[#DCE5E8]',
  // White on Raspberry only at 14px semibold or larger (decision 9).
  danger: 'bg-raspberry text-white hover:brightness-95',
  quiet: 'bg-transparent text-midnight hover:bg-ghost',
}

const sizes: Record<Size, string> = {
  md: 'h-9 px-3.5 text-[14px] gap-1.5',
  sm: 'h-8 px-2.5 text-[13px] gap-1',
}

export function buttonClass(variant: Variant = 'ghost', size: Size = 'md', extra = ''): string {
  return [
    'inline-flex items-center justify-center rounded-control font-semibold whitespace-nowrap transition',
    'disabled:opacity-50 disabled:pointer-events-none',
    variants[variant],
    sizes[size],
    extra,
  ].join(' ')
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }

export function Button({
  variant = 'ghost',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  return <button type={type} className={buttonClass(variant, size, className)} {...props} />
}
