import { screen, waitFor, within } from '@testing-library/react'
import { Route, Routes } from 'react-router'
import { Toaster } from 'sonner'
import { describe, expect, test } from 'vitest'
import type { Deal } from '../../api/client'
import { mockApi } from '../../test/api'
import { sampleActivity, sampleDeal } from '../../test/records-deals'
import { renderWithApp } from '../../test/render'
import { DealDialogProvider } from './DealDialog'
import { DealPage } from './DealPage'

const deal = sampleDeal({
  id: 3,
  name: 'Acme renewal',
  stage: 'negotiation',
  value: 48_500,
  probability: 60,
  expected_revenue: 29_100,
  close_date: '2026-06-10',
  is_late: true,
  days_late: 5,
})

const moved = sampleActivity({
  id: 20,
  type: 'system',
  description: 'Moved from Proposal to Negotiation',
  contact_id: null,
  contact_name: null,
  deal_id: 3,
  deal_name: 'Acme renewal',
})

function renderPage(path = '/deals/3') {
  return renderWithApp(
    <DealDialogProvider>
      <Routes>
        <Route path="/deals/:id" element={<DealPage />} />
        <Route path="/deals" element={<p>The deals table</p>} />
      </Routes>
      <Toaster />
    </DealDialogProvider>,
    { path },
  )
}

/** The value beside a label in the deal's details. */
const detail = (label: string) =>
  screen.getByText(label, { selector: 'dt' }).nextElementSibling as HTMLElement

function answer(record: Deal = deal, timeline = [moved]) {
  return {
    'GET /deals/3': { body: record },
    'GET /deals/3/timeline': { body: timeline },
  }
}

describe('DealPage', () => {
  test('DL5: details, with the organization and main contact as links, and the timeline', async () => {
    mockApi(answer())
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Acme renewal' })).toBeInTheDocument()
    expect(within(detail('Organization')).getByRole('link')).toHaveAttribute(
      'href',
      '/organizations/5',
    )
    expect(
      within(detail('Main contact')).getByRole('link', { name: 'Grace Okafor' }),
    ).toHaveAttribute('href', '/contacts/7')
    expect(detail('Stage')).toHaveTextContent('Negotiation')
    expect(detail('Value')).toHaveTextContent('$48,500')
    expect(detail('Probability')).toHaveTextContent('60%')
    expect(detail('Expected revenue')).toHaveTextContent('$29,100')
    expect(screen.getByText('Probability of close')).toBeInTheDocument()
    expect(screen.getByText('The usual probability at Negotiation is 75%.')).toBeInTheDocument()
    const timeline = await screen.findByRole('list', { name: 'Timeline' })
    expect(within(timeline).getByText('Moved from Proposal to Negotiation')).toBeInTheDocument()
  })

  test('DL5, AU8: who added it and who last changed it, and who added each timeline entry', async () => {
    mockApi(answer())
    renderPage()
    await screen.findByRole('heading', { name: 'Acme renewal' })
    expect(detail('Added by')).toHaveTextContent('Sam Rivera·Jan 1, 2026')
    expect(screen.queryByText('Last changed by')).not.toBeInTheDocument()
    const timeline = await screen.findByRole('list', { name: 'Timeline' })
    expect(within(timeline).getByTestId('timeline-entry')).toHaveTextContent('Sample data')
  })

  test('DL5, AU8: a deal moved by someone else shows both names', async () => {
    mockApi(
      answer(sampleDeal({ ...deal, updated_by: 'Jo Park', updated_at: '2026-06-12T16:45:00' })),
    )
    renderPage()
    await screen.findByRole('heading', { name: 'Acme renewal' })
    expect(detail('Added by')).toHaveTextContent('Sam Rivera·Jan 1, 2026')
    expect(detail('Last changed by')).toHaveTextContent('Jo Park·Jun 12, 2026')
  })

  test('DL5, DL7: a late open deal shows how late, under "Expected close"', async () => {
    mockApi(answer())
    renderPage()
    expect(await screen.findByText('Late by 5 days')).toBeInTheDocument()
    expect(detail('Expected close')).toHaveTextContent('Jun 10, 2026')
    expect(detail('Expected close')).toHaveTextContent('5 days late')
  })

  test('DL7: a won deal reads "Closed", with no main contact', async () => {
    mockApi(
      answer(
        sampleDeal({
          ...deal,
          stage: 'won',
          probability: 100,
          is_late: false,
          days_late: 0,
          contact_id: null,
          contact_name: null,
        }),
      ),
    )
    renderPage()
    expect(await screen.findByText('Closed')).toBeInTheDocument()
    expect(screen.queryByText('Expected close')).not.toBeInTheDocument()
    expect(screen.queryByText(/late/i)).not.toBeInTheDocument()
    expect(detail('Main contact')).toHaveTextContent('No main contact')
  })

  test('DL6: "Log activity" logs an activity on this deal', async () => {
    let timeline = [moved]
    const calls = mockApi({
      'GET /deals/3': { body: deal },
      'GET /deals/3/timeline': () => ({ body: timeline }),
      'POST /deals/3/activities': ({ body }) => {
        const logged = sampleActivity({
          id: 21,
          description: (body as { description: string }).description,
          contact_id: null,
          contact_name: null,
          deal_id: 3,
          deal_name: 'Acme renewal',
        })
        timeline = [logged, ...timeline]
        return { status: 201, body: logged }
      },
    })
    const { user } = renderPage()
    await user.click(await screen.findByRole('button', { name: 'Log activity' }))
    const dialog = await screen.findByRole('dialog', { name: 'Log activity' })
    await user.type(within(dialog).getByLabelText('Description'), 'Sent the contract')
    await user.click(within(dialog).getByRole('button', { name: 'Save activity' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({
      description: 'Sent the contract',
    })
    expect(await screen.findByText('Sent the contract')).toBeInTheDocument()
  })

  test('T4: Edit opens the deal form filled in with the deal', async () => {
    mockApi({
      ...answer(),
      'GET /organizations': { body: [{ id: 5, name: 'Acme Corp' }] },
      'GET /contacts': {
        body: [{ id: 7, name: 'Grace Okafor', organization_id: 5, organization_name: 'Acme Corp' }],
      },
    })
    const { user } = renderPage()
    await user.click(await screen.findByRole('button', { name: 'Edit deal' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit deal' })
    expect(await within(dialog).findByLabelText('Name')).toHaveValue('Acme renewal')
    expect(within(dialog).getByLabelText('Stage')).toHaveValue('negotiation')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  test('D3, D5: deleting the deal from its page goes to the deals table', async () => {
    const calls = mockApi({
      ...answer(),
      'GET /deals/3/delete-preview': {
        body: { name: 'Acme renewal', activities: 1, contacts: 0, deals: 0 },
      },
      'DELETE /deals/3': { status: 204 },
    })
    const { user } = renderPage()
    await user.click(await screen.findByRole('button', { name: 'Delete deal' }))
    const confirm = await screen.findByRole('alertdialog')
    expect(
      await within(confirm).findByText('Delete Acme renewal? This also deletes its 1 activity.'),
    ).toBeInTheDocument()
    await user.click(within(confirm).getByRole('button', { name: 'Delete deal' }))
    expect(await screen.findByText('The deals table')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/deals')
    expect(calls.some((c) => c.method === 'DELETE' && c.path === '/deals/3')).toBe(true)
    expect(await screen.findByText('Deal deleted')).toBeInTheDocument()
  })

  test('a deal that no longer exists shows the not-found page', async () => {
    mockApi({
      'GET /deals/3': { status: 404, body: { detail: 'Deal not found' } },
      'GET /deals/3/timeline': { status: 404, body: { detail: 'Deal not found' } },
    })
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })

  test('an address that is not a deal number shows the not-found page', async () => {
    mockApi({
      'GET /deals/NaN': { status: 404 },
      'GET /deals/NaN/timeline': { status: 404 },
    })
    renderPage('/deals/abc')
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })

  test('a deal or timeline that fails to load says so and can be tried again', async () => {
    let loads = 0
    mockApi({
      'GET /deals/3': () => {
        loads += 1
        return loads === 1 ? { status: 500 } : { body: deal }
      },
      'GET /deals/3/timeline': () => (loads <= 1 ? { status: 500 } : { body: [moved] }),
    })
    const { user } = renderPage()
    expect(screen.getAllByLabelText('Loading').length).toBeGreaterThan(0)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("Couldn't load this deal.")
    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Acme renewal' })).toBeInTheDocument()
    const timelineError = await screen.findByRole('alert')
    expect(timelineError).toHaveTextContent("Couldn't load the timeline.")
    await user.click(within(timelineError).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Moved from Proposal to Negotiation')).toBeInTheDocument()
  })
})
