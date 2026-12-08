import * as Tooltip from '@radix-ui/react-tooltip'
import { screen, waitFor, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import { mockApi } from '../../test/api'
import { sampleActivity, sampleDashboard } from '../../test/records-deals'
import { renderWithApp } from '../../test/render'
import { DashboardPage } from './DashboardPage'

function renderDashboard() {
  return renderWithApp(
    <Tooltip.Provider>
      <DashboardPage />
    </Tooltip.Provider>,
  )
}

const followUp = sampleActivity({
  id: 9,
  description: 'Send the contract',
  follow_up_date: '2026-06-16',
})

test('DB1 to DB7: every panel, with the date from the backend', async () => {
  mockApi({
    'GET /dashboard': {
      body: sampleDashboard({ follow_ups: [followUp], recent: [sampleActivity()] }),
    },
  })
  renderDashboard()
  expect(screen.getAllByLabelText('Loading')[0]).toHaveAttribute('aria-busy', 'true')
  expect(await screen.findByTestId('won-value')).toHaveTextContent('$1,234,500')
  expect(screen.getByText('Monday, June 15, 2026')).toBeInTheDocument()
  for (const panel of [
    'Revenue won',
    'Follow-ups',
    'Deals won',
    'Open pipeline',
    'Sales funnel',
    'Recent activity',
  ]) {
    expect(screen.getByRole('region', { name: panel })).toBeInTheDocument()
  }
  const followUps = screen.getByRole('region', { name: 'Follow-ups' })
  expect(within(followUps).getByText('Send the contract')).toBeInTheDocument()
  expect(within(followUps).getByText('Due tomorrow')).toBeInTheDocument()
  expect(screen.queryByLabelText('Loading')).not.toBeInTheDocument()
})

test('DB6, DB8: ticking a follow-up marks it done and the dashboard loads again', async () => {
  let loads = 0
  const calls = mockApi({
    'GET /dashboard': () => {
      loads += 1
      return { body: sampleDashboard({ follow_ups: loads === 1 ? [followUp] : [] }) }
    },
    'PATCH /activities/9': { body: { ...followUp, follow_up_done: true } },
  })
  const { user } = renderDashboard()
  await user.click(await screen.findByRole('checkbox', { name: 'Mark "Send the contract" done' }))
  await waitFor(() => expect(loads).toBe(2))
  expect(calls).toContainEqual({
    method: 'PATCH',
    path: '/activities/9',
    body: { follow_up_done: true },
  })
  expect(screen.getByText('No follow-ups due in the next 7 days')).toBeInTheDocument()
})

test('a dashboard that fails to load says so and can be tried again', async () => {
  let loads = 0
  mockApi({
    'GET /dashboard': () => {
      loads += 1
      return loads === 1
        ? { status: 500, body: { detail: 'Database is locked' } }
        : { body: sampleDashboard() }
    },
  })
  const { user } = renderDashboard()
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent("Couldn't load the dashboard.")
  await user.click(within(alert).getByRole('button', { name: 'Try again' }))
  expect(await screen.findByTestId('won-value')).toHaveTextContent('$1,234,500')
})
