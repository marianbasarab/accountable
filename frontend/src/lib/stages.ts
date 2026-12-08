import type { ContactStatus, Stage } from '../api/client'

export type StageInfo = {
  id: Stage
  label: string
  probability: number
  open: boolean
  /** The stage color, for markers, bars and charts. */
  color: string
  /** A light tint, for chips and board columns. */
  tint: string
  /** Text on the tint. */
  ink: string
}

export const STAGES: StageInfo[] = [
  {
    id: 'new',
    label: 'New',
    probability: 10,
    open: true,
    color: '#A9BCC2',
    tint: '#E7EDEF',
    ink: '#3F5A63',
  },
  {
    id: 'qualified',
    label: 'Qualified',
    probability: 25,
    open: true,
    color: '#118AB2',
    tint: '#E0F0F6',
    ink: '#0E7699',
  },
  {
    id: 'proposal',
    label: 'Proposal',
    probability: 50,
    open: true,
    color: '#FFC145',
    tint: '#FFF4D9',
    ink: '#8F5F00',
  },
  {
    id: 'negotiation',
    label: 'Negotiation',
    probability: 75,
    open: true,
    color: '#F78C6B',
    tint: '#FDE9E2',
    ink: '#B5482A',
  },
  {
    id: 'won',
    label: 'Won',
    probability: 100,
    open: false,
    color: '#06D6A0',
    tint: '#DBF6EE',
    ink: '#047A5C',
  },
  {
    id: 'lost',
    label: 'Lost',
    probability: 0,
    open: false,
    color: '#5A7680',
    tint: '#EAEEEF',
    ink: '#5A7680',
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
  { id: 'lead', label: 'Lead', plural: 'Leads', color: '#FFC145', tint: '#FFF4D9', ink: '#8F5F00' },
  {
    id: 'qualified',
    label: 'Qualified',
    plural: 'Qualified',
    color: '#118AB2',
    tint: '#E0F0F6',
    ink: '#0E7699',
  },
  {
    id: 'customer',
    label: 'Customer',
    plural: 'Customers',
    color: '#06D6A0',
    tint: '#DBF6EE',
    ink: '#047A5C',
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
