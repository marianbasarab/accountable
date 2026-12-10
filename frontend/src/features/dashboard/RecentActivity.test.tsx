import { screen, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import { sampleActivity } from '../../test/records-deals'
import { renderWithApp } from '../../test/render'
import { RecentActivity } from './RecentActivity'

test('DB7, AU8: each entry, system entries included, linked to its record with its time and who added it', () => {
  renderWithApp(
    <RecentActivity
      entries={[
        sampleActivity({
          id: 2,
          type: 'system',
          description: 'Moved from Proposal to Negotiation',
          occurred_at: '2026-06-12T09:05:00',
          contact_id: null,
          contact_name: null,
          deal_id: 3,
          deal_name: 'Acme renewal',
          created_by: 'Sam Rivera',
          updated_by: 'Sam Rivera',
        }),
        sampleActivity({ id: 1, occurred_at: '2026-03-04T14:30:00' }),
      ]}
    />,
  )
  const [moved, call] = within(screen.getByTestId('recent')).getAllByRole('listitem')
  expect(moved).toHaveTextContent('Moved from Proposal to Negotiation')
  expect(within(moved).getByRole('link', { name: 'Acme renewal' })).toHaveAttribute(
    'href',
    '/deals/3',
  )
  expect(moved).toHaveTextContent('Jun 12, 2026, 9:05 AM·Sam Rivera')
  expect(call).toHaveTextContent('Discussed pricing')
  expect(within(call).getByRole('link', { name: 'Grace Okafor' })).toHaveAttribute(
    'href',
    '/contacts/7',
  )
  expect(call).toHaveTextContent('Mar 4, 2026, 2:30 PM·Sample data')
})

test('DB7: nothing yet', () => {
  renderWithApp(<RecentActivity entries={[]} />)
  expect(screen.getByText('Nothing has happened yet.')).toBeInTheDocument()
})
