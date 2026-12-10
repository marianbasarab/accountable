import { screen, waitFor, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { Activity } from '../../api/client'
import { sampleActivity } from '../../test/records-deals'
import { renderWithApp } from '../../test/render'
import { FollowUps } from './FollowUps'

const today = '2026-03-10' // a Tuesday

const followUp = (id: number, date: string, overrides: Partial<Activity> = {}): Activity =>
  sampleActivity({
    id,
    type: 'call',
    description: `Follow-up ${id}`,
    occurred_at: '2026-03-01T10:00:00',
    contact_id: 7,
    contact_name: 'Grace Okafor',
    deal_id: null,
    deal_name: null,
    follow_up_date: date,
    follow_up_done: false,
    is_overdue: date < today,
    ...overrides,
  })

const rows = () => screen.getAllByRole('listitem')

test('DB6: overdue first, oldest first, then by date, with their labels', () => {
  renderWithApp(
    <FollowUps
      today={today}
      onDone={vi.fn()}
      followUps={[
        followUp(1, '2026-03-12', {
          deal_id: 3,
          deal_name: 'Acme renewal',
          contact_id: null,
          contact_name: null,
        }),
        followUp(2, '2026-03-03'),
        followUp(3, '2026-03-10'),
        followUp(4, '2026-03-09'),
        followUp(5, '2026-03-11'),
      ]}
    />,
  )
  expect(rows().map((row) => within(row).getByText(/Follow-up \d/).textContent)).toEqual([
    'Follow-up 2',
    'Follow-up 4',
    'Follow-up 3',
    'Follow-up 5',
    'Follow-up 1',
  ])
  expect(rows().map((row) => within(row).getByTestId('due').textContent)).toEqual([
    '7 days overdue',
    '1 day overdue',
    'Due today',
    'Due tomorrow',
    'Due Thu, Mar 12',
  ])
  expect(within(rows()[0]).getByTestId('due')).toHaveClass('text-raspberry-ink')
  expect(within(rows()[2]).getByTestId('due')).not.toHaveClass('text-raspberry-ink')
  expect(within(rows()[4]).getByRole('link', { name: 'Acme renewal' })).toHaveAttribute(
    'href',
    '/deals/3',
  )
  expect(within(rows()[0]).getByRole('link', { name: 'Grace Okafor' })).toHaveAttribute(
    'href',
    '/contacts/7',
  )
  expect(screen.getByText('2 overdue, 3 due in the next 7 days')).toBeInTheDocument()
})

test('DB6: ticking calls the change and removes the row', async () => {
  const onDone = vi.fn(async () => {})
  const { user } = renderWithApp(
    <FollowUps
      today={today}
      onDone={onDone}
      followUps={[followUp(1, '2026-03-09'), followUp(2, '2026-03-11')]}
    />,
  )
  await user.click(within(rows()[0]).getByRole('checkbox'))
  expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }))
  await waitFor(() => expect(rows()).toHaveLength(1))
  expect(screen.queryByText('Follow-up 1')).not.toBeInTheDocument()
})

test('DB6: the empty panel', () => {
  renderWithApp(<FollowUps today={today} onDone={vi.fn()} followUps={[]} />)
  expect(screen.getByText('No follow-ups due in the next 7 days')).toBeInTheDocument()
})

test('DB6: a follow-up that fails to save comes back', async () => {
  let fail: (error: Error) => void = () => {}
  const onDone = vi.fn(
    () =>
      new Promise<void>((_resolve, reject) => {
        fail = reject
      }),
  )
  const { user } = renderWithApp(
    <FollowUps today={today} onDone={onDone} followUps={[followUp(1, '2026-03-09')]} />,
  )
  await user.click(within(rows()[0]).getByRole('checkbox'))
  expect(screen.queryByText('Follow-up 1')).not.toBeInTheDocument()
  fail(new Error('Database is locked'))
  expect(await screen.findByText('Follow-up 1')).toBeInTheDocument()
})
