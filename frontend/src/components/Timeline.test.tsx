import { screen, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { Activity } from '../api/client'
import { renderWithApp } from '../test/render'
import { Timeline } from './Timeline'

const entry = (overrides: Partial<Activity>): Activity => ({
  id: 1,
  type: 'call',
  description: 'Called',
  occurred_at: '2026-03-10T14:30:00',
  contact_id: 5,
  contact_name: 'Jane Doe',
  deal_id: null,
  deal_name: null,
  follow_up_date: null,
  follow_up_done: false,
  is_overdue: false,
  ...overrides,
})

const entries: Activity[] = [
  entry({ id: 3, description: 'Newest, on a deal', occurred_at: '2026-03-12T09:00:00', contact_id: null, contact_name: null, deal_id: 9, deal_name: 'Acme renewal', follow_up_date: '2026-03-01', is_overdue: true }),
  entry({ id: 2, type: 'system', description: 'Became a customer', occurred_at: '2026-03-11T09:00:00' }),
  entry({ id: 1, description: 'Oldest', type: 'note', follow_up_date: '2026-03-05', follow_up_done: true }),
]

function setup() {
  const handlers = { onToggleDone: vi.fn(), onEdit: vi.fn(), onDelete: vi.fn() }
  const utils = renderWithApp(<Timeline entries={entries} context={{ kind: 'contact', id: 5 }} {...handlers} />)
  return { ...utils, ...handlers }
}

test('A3: newest first, with "on ..." for entries from another record', () => {
  setup()
  const items = screen.getAllByTestId('timeline-entry')
  expect(items.map((item) => within(item).getByText(/Newest|Became|Oldest/).textContent)).toEqual([
    'Newest, on a deal',
    'Became a customer',
    'Oldest',
  ])
  expect(within(items[0]).getByRole('link', { name: 'Acme renewal' })).toHaveAttribute('href', '/deals/9')
  expect(within(items[0]).getByText(/^on/)).toBeInTheDocument()
  expect(within(items[2]).queryByRole('link')).not.toBeInTheDocument()
  expect(within(items[0]).getByText('Mar 12, 2026, 9:00 AM')).toBeInTheDocument()
})

test('A4: overdue in Raspberry, done struck through, ticking marks it done', async () => {
  const { user, onToggleDone } = setup()
  const [overdue, done] = screen.getAllByTestId('follow-up')
  expect(within(overdue).getByText(/Follow up/)).toHaveClass('text-raspberry-ink')
  expect(within(done).getByText(/Follow up/)).toHaveClass('line-through')
  await user.click(within(overdue).getByRole('checkbox'))
  expect(onToggleDone).toHaveBeenCalledWith(entries[0], true)
})

test('A5: no edit or delete on system entries', async () => {
  const { user, onEdit } = setup()
  const items = screen.getAllByTestId('timeline-entry')
  expect(within(items[1]).queryByRole('button')).not.toBeInTheDocument()
  expect(within(items[0]).getByRole('button', { name: /Edit/ })).toBeInTheDocument()
  await user.click(within(items[2]).getByRole('button', { name: /Edit/ }))
  expect(onEdit).toHaveBeenCalledWith(entries[2])
})

test('A2: deleting asks first', async () => {
  const { user, onDelete } = setup()
  const items = screen.getAllByTestId('timeline-entry')
  await user.click(within(items[2]).getByRole('button', { name: /Delete/ }))
  expect(onDelete).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Delete activity' }))
  expect(onDelete).toHaveBeenCalledWith(entries[2])
})
