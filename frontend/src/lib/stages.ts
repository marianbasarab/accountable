import type { ContactStatus, Stage } from '../api/client'

export type StageInfo = {
  id: Stage
  label: string
  probability: number
  open: boolean
  /** The stage color, for markers, bars and charts. */
  color: string
  /** A tint, for chips and board columns. */
  tint: string
  /** Text on the tint. */
  ink: string
}

// The colors are tokens from styles.css, so each one follows the light or dark mode.
export const STAGES: StageInfo[] = [
  {
    id: 'new',
    label: 'New',
    probability: 10,
    open: true,
    color: 'var(--color-stage-new)',
    tint: 'var(--color-stage-new-tint)',
    ink: 'var(--color-stage-new-ink)',
  },
  {
    id: 'qualified',
    label: 'Qualified',
    probability: 25,
    open: true,
    color: 'var(--color-stage-qualified)',
    tint: 'var(--color-stage-qualified-tint)',
    ink: 'var(--color-stage-qualified-ink)',
  },
  {
    id: 'proposal',
    label: 'Proposal',
    probability: 50,
    open: true,
    color: 'var(--color-stage-proposal)',
    tint: 'var(--color-stage-proposal-tint)',
    ink: 'var(--color-stage-proposal-ink)',
  },
  {
    id: 'negotiation',
    label: 'Negotiation',
    probability: 75,
    open: true,
    color: 'var(--color-stage-negotiation)',
    tint: 'var(--color-stage-negotiation-tint)',
    ink: 'var(--color-stage-negotiation-ink)',
  },
  {
    id: 'won',
    label: 'Won',
    probability: 100,
    open: false,
    color: 'var(--color-stage-won)',
    tint: 'var(--color-stage-won-tint)',
    ink: 'var(--color-stage-won-ink)',
  },
  {
    id: 'lost',
    label: 'Lost',
    probability: 0,
    open: false,
    color: 'var(--color-stage-lost)',
    tint: 'var(--color-stage-lost-tint)',
    ink: 'var(--color-stage-lost-ink)',
  },
]

export const OPEN_STAGES: Stage[] = STAGES.filter((s) => s.open).map((s) => s.id)

const stagesById = Object.fromEntries(STAGES.map((s) => [s.id, s])) as Record<Stage, StageInfo>

export function stageInfo(stage: Stage): StageInfo {
  return stagesById[stage]
}

export function isOpen(stage: Stage): boolean {
  return stagesById[stage].open
}

export type StatusInfo = {
  id: ContactStatus
  label: string
  plural: string
  color: string
  tint: string
  ink: string
}

export const STATUSES: StatusInfo[] = [
  {
    id: 'lead',
    label: 'Lead',
    plural: 'Leads',
    color: 'var(--color-marigold)',
    tint: 'var(--color-marigold-tint)',
    ink: 'var(--color-marigold-ink)',
  },
  {
    id: 'qualified',
    label: 'Qualified',
    plural: 'Qualified',
    color: 'var(--color-cerulean)',
    tint: 'var(--color-cerulean-tint)',
    ink: 'var(--color-cerulean-ink)',
  },
  {
    id: 'customer',
    label: 'Customer',
    plural: 'Customers',
    color: 'var(--color-sea-green)',
    tint: 'var(--color-sea-green-tint)',
    ink: 'var(--color-sea-green-ink)',
  },
]

const statusesById = Object.fromEntries(STATUSES.map((s) => [s.id, s])) as Record<
  ContactStatus,
  StatusInfo
>

export function statusInfo(status: ContactStatus): StatusInfo {
  return statusesById[status]
}

export const ACTIVITY_TYPES = [
  { id: 'note', label: 'Note' },
  { id: 'call', label: 'Call' },
  { id: 'email', label: 'Email' },
] as const
