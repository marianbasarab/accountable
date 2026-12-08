import type { ContactStatus, Stage } from '../api/client'
import { stageInfo, statusInfo } from '../lib/stages'

type ChipProps =
  | { stage: Stage; status?: never; late?: never; children?: never }
  | { status: ContactStatus; stage?: never; late?: never; children?: never }
  | { late: true; stage?: never; status?: never; children?: string }

const base =
  'inline-flex h-5 shrink-0 items-center rounded-[6px] px-[7px] text-[11px] font-semibold whitespace-nowrap'

/** A tinted chip with dark text, for a stage, a status or "Late". */
export function Chip(props: ChipProps) {
  if ('late' in props && props.late) {
    return (
      <span className={`${base} bg-raspberry-tint text-raspberry-ink`}>
        {props.children ?? 'Late'}
      </span>
    )
  }
  const info = props.stage ? stageInfo(props.stage) : statusInfo(props.status!)
  return (
    <span className={base} style={{ backgroundColor: info.tint, color: info.ink }}>
      {info.label}
    </span>
  )
}

export function StageDot({ stage, className = '' }: { stage: Stage; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block size-2.5 shrink-0 rounded-[3px] ${className}`}
      style={{ backgroundColor: stageInfo(stage).color }}
    />
  )
}
