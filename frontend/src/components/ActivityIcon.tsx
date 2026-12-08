import { ArrowRightLeft, Mail, Phone, Plus, StickyNote, UserCheck } from 'lucide-react'
import type { Activity } from '../api/client'

/** The icon for an entry's type; system entries get one for what they record. */
export function ActivityIcon({
  entry,
  size = 14,
}: {
  entry: Pick<Activity, 'type' | 'description'>
  size?: number
}) {
  const props = { size, 'aria-hidden': true as const }
  if (entry.type === 'call') return <Phone {...props} />
  if (entry.type === 'email') return <Mail {...props} />
  if (entry.type === 'note') return <StickyNote {...props} />
  if (entry.description === 'Became a customer') return <UserCheck {...props} />
  if (entry.description.startsWith('Deal created')) return <Plus {...props} />
  return <ArrowRightLeft {...props} />
}

export const TYPE_LABELS: Record<Activity['type'], string> = {
  note: 'Note',
  call: 'Call',
  email: 'Email',
  system: 'Update',
}
