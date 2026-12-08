import { screen, waitFor, within } from '@testing-library/react'
import { Toaster } from 'sonner'
import { expect, test } from 'vitest'
import { mockApi } from '../../test/api'
import { renderWithApp } from '../../test/render'
import { sampleActivity } from '../../test/records-people'
import { useActivityActions } from './ActivityDialog'
import type { ActivityTarget } from './api'

/** A record page's Log activity button and dialog, as a deal's or contact's page has them. */
function LogActivity({ target }: { target: ActivityTarget | null }) {
  const activities = useActivityActions(target)
  return (
    <>
      <button type="button" onClick={activities.logActivity}>
        Log activity
      </button>
      {activities.dialog}
      <Toaster />
    </>
  )
}

async function logCall(user: ReturnType<typeof renderWithApp>['user']) {
  await user.click(screen.getByRole('button', { name: 'Log activity' }))
  const dialog = await screen.findByRole('dialog', { name: 'Log activity' })
  await user.type(within(dialog).getByLabelText('Description'), 'Discussed terms')
  await user.click(within(dialog).getByRole('button', { name: 'Save activity' }))
  return dialog
}

test("A2: an activity logged from a deal's page is logged on that deal", async () => {
  const calls = mockApi({
    'POST /deals/9/activities': { status: 201, body: sampleActivity({ deal_id: 9 }) },
  })
  const { user } = renderWithApp(<LogActivity target={{ kind: 'deals', id: 9 }} />)
  await logCall(user)
  expect(await screen.findByText('Activity logged')).toBeInTheDocument()
  expect(calls).toEqual([
    expect.objectContaining({
      method: 'POST',
      path: '/deals/9/activities',
      body: expect.objectContaining({ type: 'call', description: 'Discussed terms' }),
    }),
  ])
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
})

test("A2: an activity that can't be logged keeps the dialog open with the reason", async () => {
  mockApi({
    'POST /contacts/5/activities': { status: 404, body: { detail: 'Contact not found' } },
  })
  const { user } = renderWithApp(<LogActivity target={{ kind: 'contacts', id: 5 }} />)
  const dialog = await logCall(user)
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Contact not found')
  expect(screen.getByRole('dialog', { name: 'Log activity' })).toBeInTheDocument()
})

test('a page with no record to log on sends nothing', async () => {
  const calls = mockApi({})
  const { user } = renderWithApp(<LogActivity target={null} />)
  await logCall(user)
  expect(calls).toEqual([])
})

test('A2: closing the dialog logs nothing', async () => {
  const calls = mockApi({})
  const { user } = renderWithApp(<LogActivity target={{ kind: 'contacts', id: 5 }} />)
  await user.click(screen.getByRole('button', { name: 'Log activity' }))
  const dialog = await screen.findByRole('dialog', { name: 'Log activity' })
  await user.click(within(dialog).getByRole('button', { name: 'Close' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(calls).toEqual([])
})
