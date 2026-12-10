import { screen, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { Activity } from '../api/client'
import { sampleActivity } from '../test/records-people'
import { renderWithApp } from '../test/render'
import { Timeline } from './Timeline'

const entry = (overrides: Partial<Activity>): Activity =>
  sampleActivity({ description: 'Called', ...overrides })

const entries: Activity[] = [
  entry({
    id: 3,
    description: 'Newest, on a deal',
    occurred_at: '2026-03-12T09:00:00',
    contact_id: null,
    contact_name: null,
    deal_id: 9,
    deal_name: 'Acme renewal',
    follow_up_date: '2026-03-01',
    is_overdue: true,
  }),
  entry({
    id: 2,
    type: 'system',
    description: 'Became a customer',
    occurred_at: '2026-03-11T09:00:00',
    created_by: 'Jo Park',
    updated_by: 'Jo Park',
  }),
  entry({
    id: 1,
    description: 'Oldest',
    created_by: null,
    updated_by: null,
    type: 'note',
    follow_up_date: '2026-03-05',
    follow_up_done: true,
  }),
]

function setup() {
  const handlers = { onToggleDone: vi.fn(), onEdit: vi.fn(), onDelete: vi.fn() }
  const utils = renderWithApp(
    <Timeline entries={entries} context={{ kind: 'contact', id: 5 }} {...handlers} />,
  )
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
  expect(within(items[0]).getByRole('link', { name: 'Acme renewal' })).toHaveAttribute(
    'href',
    '/deals/9',
  )
  expect(within(items[0]).getByText(/^on/)).toBeInTheDocument()
  expect(within(items[2]).queryByRole('link')).not.toBeInTheDocument()
  expect(within(items[0]).getByText('Mar 12, 2026, 9:00 AM')).toBeInTheDocument()
})

test('A3, AU8: each entry shows who added it after its time, or "Sample data"', () => {
  setup()
  const [byPerson, system, sample] = screen.getAllByTestId('timeline-entry')
  expect(byPerson).toHaveTextContent('Mar 12, 2026, 9:00 AM·Sam Rivera')
  expect(system).toHaveTextContent('Mar 11, 2026, 9:00 AM·Jo Park')
  expect(sample).toHaveTextContent('Mar 10, 2026, 2:30 PM·Sample data')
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

test('an empty timeline says how to start it', () => {
  renderWithApp(
    <Timeline
      entries={[]}
      context={{ kind: 'deal', id: 9 }}
      onToggleDone={vi.fn()}
      onEdit={vi.fn()}
      onDelete={vi.fn()}
    />,
  )
  expect(screen.getByText(/Nothing has happened here yet/)).toBeInTheDocument()
})

test('A3: on a deal page, entries from its contact say "on" the contact', () => {
  renderWithApp(
    <Timeline
      entries={[
        entry({ id: 3, description: 'On this deal', deal_id: 9, deal_name: 'Acme renewal' }),
        entry({ id: 2, description: 'On the contact' }),
        entry({ id: 1, description: 'Unnamed contact', contact_id: 6, contact_name: null }),
      ]}
      context={{ kind: 'deal', id: 9 }}
      onToggleDone={vi.fn()}
      onEdit={vi.fn()}
      onDelete={vi.fn()}
    />,
  )
  const [own, contact, unnamed] = screen.getAllByTestId('timeline-entry')
  expect(within(own).queryByRole('link')).not.toBeInTheDocument()
  expect(within(contact).getByRole('link', { name: 'Jane Doe' })).toHaveAttribute(
    'href',
    '/contacts/5',
  )
  expect(within(unnamed).getByRole('link', { name: 'a contact' })).toHaveAttribute(
    'href',
    '/contacts/6',
  )
})

test('A3: on an organization page, every entry says where it was logged', () => {
  renderWithApp(
    <Timeline
      entries={[
        entry({ id: 2, description: 'Unnamed deal', deal_id: 4, deal_name: null }),
        entry({ id: 1, description: 'Nowhere', contact_id: null, contact_name: null }),
      ]}
      context={{ kind: 'organization', id: 1 }}
      onToggleDone={vi.fn()}
      onEdit={vi.fn()}
      onDelete={vi.fn()}
    />,
  )
  const [deal, nowhere] = screen.getAllByTestId('timeline-entry')
  expect(within(deal).getByRole('link', { name: 'a deal' })).toHaveAttribute('href', '/deals/4')
  expect(within(nowhere).queryByRole('link')).not.toBeInTheDocument()
})

test('A4: a follow-up not yet due is plain, and unticking marks it not done', async () => {
  const pending = entry({ id: 1, follow_up_date: '2026-04-01' })
  const done = entry({
    id: 2,
    follow_up_date: '2026-03-01',
    follow_up_done: true,
    is_overdue: true,
  })
  const onToggleDone = vi.fn()
  const { user } = renderWithApp(
    <Timeline
      entries={[pending, done]}
      context={{ kind: 'contact', id: 5 }}
      onToggleDone={onToggleDone}
      onEdit={vi.fn()}
      onDelete={vi.fn()}
    />,
  )
  const [first, second] = screen.getAllByTestId('follow-up')
  expect(first).toHaveTextContent('Follow up Apr 1, 2026')
  expect(within(first).getByText(/Follow up/)).not.toHaveClass('text-raspberry-ink')
  expect(second).not.toHaveTextContent('overdue')
  await user.click(within(second).getByRole('checkbox', { name: 'Follow-up on Mar 1, 2026 done' }))
  expect(onToggleDone).toHaveBeenCalledWith(done, false)
})

test('A2: cancelling the delete keeps the entry', async () => {
  const { user, onDelete } = setup()
  const items = screen.getAllByTestId('timeline-entry')
  await user.click(within(items[0]).getByRole('button', { name: /Delete/ }))
  expect(screen.getByRole('alertdialog')).toHaveTextContent('Delete "Newest, on a deal"?')
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  expect(onDelete).not.toHaveBeenCalled()
})
