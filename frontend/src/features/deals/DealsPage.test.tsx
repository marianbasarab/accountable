import { screen, waitFor, within } from '@testing-library/react'
import { Toaster } from 'sonner'
import { describe, expect, test } from 'vitest'
import type { Deal } from '../../api/client'
import { mockApi } from '../../test/api'
import { sampleDeal } from '../../test/records-deals'
import { renderWithApp } from '../../test/render'
import { DealDialogProvider } from './DealDialog'
import { DealsPage } from './DealsPage'

const renewal = sampleDeal({
  id: 1,
  name: 'Acme renewal',
  stage: 'proposal',
  value: 48_500,
  probability: 50,
  expected_revenue: 24_250,
  close_date: '2026-07-01',
})
const kiosks = sampleDeal({
  id: 2,
  name: 'Beta kiosks',
  organization_id: 6,
  organization_name: 'Beta Ltd',
  contact_id: null,
  contact_name: null,
  stage: 'qualified',
  value: 9_000,
  probability: 30,
  expected_revenue: 2_700,
  close_date: '2026-06-01',
  is_late: true,
  days_late: 14,
})

const lists = {
  'GET /organizations': {
    body: [
      { id: 5, name: 'Acme Corp' },
      { id: 6, name: 'Beta Ltd' },
    ],
  },
  'GET /contacts': {
    body: [{ id: 7, name: 'Grace Okafor', organization_id: 5, organization_name: 'Acme Corp' }],
  },
}

function renderPage() {
  return renderWithApp(
    <DealDialogProvider>
      <DealsPage />
      <Toaster />
    </DealDialogProvider>,
  )
}

const row = (name: string) => screen.getByRole('link', { name }).closest('tr')!

describe('DealsPage', () => {
  test('DL1, DL4: the columns, and a late deal shows the Late chip by its close date', async () => {
    mockApi({ 'GET /deals': { body: [renewal, kiosks] } })
    renderPage()
    expect(await screen.findByText('2 deals, 1 late')).toBeInTheDocument()
    const headers = screen.getAllByRole('columnheader').map((th) => th.textContent)
    expect(headers.slice(0, 8)).toEqual([
      'Name',
      'Organization',
      'Main contact',
      'Stage',
      'Value',
      'Probability',
      'Expected revenue',
      'Close date',
    ])
    const first = row('Acme renewal')
    expect(within(first).getByRole('link', { name: 'Acme Corp' })).toHaveAttribute(
      'href',
      '/organizations/5',
    )
    expect(within(first).getByRole('link', { name: 'Grace Okafor' })).toHaveAttribute(
      'href',
      '/contacts/7',
    )
    expect(first).toHaveTextContent('Proposal')
    expect(first).toHaveTextContent('$48,500')
    expect(first).toHaveTextContent('50%')
    expect(first).toHaveTextContent('$24,250')
    expect(first).toHaveTextContent('Jul 1, 2026')
    expect(within(first).queryByText('Late')).not.toBeInTheDocument()
    const late = row('Beta kiosks')
    expect(late).toHaveTextContent('No main contact')
    expect(late).toHaveTextContent('Jun 1, 2026')
    expect(within(late).getByText('Late')).toBeInTheDocument()
  })

  test('T2: the Stage column sorts by the stage order, not alphabetically', async () => {
    const won = sampleDeal({ id: 3, name: 'Won deal', stage: 'won' })
    const fresh = sampleDeal({ id: 4, name: 'New deal', stage: 'new' })
    mockApi({ 'GET /deals': { body: [won, renewal, fresh, kiosks] } })
    const { user } = renderPage()
    await user.click(await screen.findByRole('button', { name: /Stage/ }))
    const names = screen
      .getAllByRole('row')
      .slice(1)
      .map((tr) => within(tr).getAllByRole('cell')[0].textContent)
    expect(names).toEqual(['New deal', 'Beta kiosks', 'Acme renewal', 'Won deal'])
  })

  test('T1: the search matches the main contact too', async () => {
    mockApi({ 'GET /deals': { body: [renewal, kiosks] } })
    const { user } = renderPage()
    await user.type(await screen.findByRole('searchbox'), 'grace')
    expect(screen.getByRole('link', { name: 'Acme renewal' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Beta kiosks' })).not.toBeInTheDocument()
  })

  test('T6: clicking a row, outside its links, opens the deal page', async () => {
    mockApi({ 'GET /deals': { body: [renewal] } })
    const { user } = renderPage()
    expect(await screen.findByText('1 deal')).toBeInTheDocument()
    await user.click(within(row('Acme renewal')).getByText('$48,500'))
    expect(screen.getByTestId('location')).toHaveTextContent('/deals/1')
  })

  test('T3, A5: adding a deal sends the form and shows the new deal', async () => {
    const added = sampleDeal({ id: 9, name: 'New kiosks', organization_id: 6, value: 12_500 })
    let deals: Deal[] = [renewal]
    const calls = mockApi({
      ...lists,
      'GET /deals': () => ({ body: deals }),
      'POST /deals': () => {
        deals = [added, ...deals]
        return { status: 201, body: added }
      },
    })
    const { user } = renderPage()
    await user.click(await screen.findByRole('button', { name: 'Add deal' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add deal' })
    await user.type(within(dialog).getByLabelText('Name'), 'New kiosks')
    await user.click(within(dialog).getByRole('combobox', { name: 'Organization' }))
    await user.click(await screen.findByRole('option', { name: /Beta Ltd/ }))
    await user.type(within(dialog).getByLabelText('Value in dollars'), '12500')
    await user.click(within(dialog).getByRole('button', { name: 'Save deal' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({
      name: 'New kiosks',
      organization_id: 6,
      contact_id: null,
      stage: 'new',
      value: 12_500,
      probability: 10,
    })
    expect(await screen.findByText('Deal added')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'New kiosks' })).toBeInTheDocument()
  })

  test('T4, R2: editing sends only the fields that changed', async () => {
    const calls = mockApi({
      ...lists,
      'GET /deals': { body: [renewal] },
      'PATCH /deals/1': { body: { ...renewal, value: 50_000 } },
    })
    const { user } = renderPage()
    await user.click(await screen.findByRole('button', { name: 'Edit Acme renewal' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit deal' })
    const value = await within(dialog).findByLabelText('Value in dollars')
    expect(value).toHaveValue('48500')
    await user.clear(value)
    await user.type(value, '50000')
    await user.click(within(dialog).getByRole('button', { name: 'Save deal' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ value: 50_000 })
    expect(await screen.findByText('Deal saved')).toBeInTheDocument()
  })

  test("R1, R2: a stage changed from the form sends the stage's probability, not a close date", async () => {
    const calls = mockApi({
      ...lists,
      'GET /deals': { body: [renewal] },
      'PATCH /deals/1': { body: { ...renewal, stage: 'won', probability: 100 } },
    })
    const { user } = renderPage()
    await user.click(await screen.findByRole('button', { name: 'Edit Acme renewal' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit deal' })
    await user.selectOptions(await within(dialog).findByLabelText('Stage'), 'won')
    await user.click(within(dialog).getByRole('button', { name: 'Save deal' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({
      stage: 'won',
      probability: 100,
    })
  })

  test('a save the server refuses keeps the dialog open with its message', async () => {
    mockApi({
      ...lists,
      'GET /deals': { body: [renewal] },
      'PATCH /deals/1': { status: 422, body: { detail: 'That organization no longer exists' } },
    })
    const { user } = renderPage()
    await user.click(await screen.findByRole('button', { name: 'Edit Acme renewal' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit deal' })
    await user.type(await within(dialog).findByLabelText('Name'), ' 2026')
    await user.click(within(dialog).getByRole('button', { name: 'Save deal' }))
    expect(await within(dialog).findByText('That organization no longer exists')).toBeVisible()
  })

  test('the deal form says so when its lists fail to load', async () => {
    mockApi({
      'GET /deals': { body: [renewal] },
      'GET /organizations': { status: 500 },
      'GET /contacts': lists['GET /contacts'],
    })
    const { user } = renderPage()
    await user.click(await screen.findByRole('button', { name: 'Add deal' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add deal' })
    expect(
      await within(dialog).findByText("Couldn't load the lists. Close and try again."),
    ).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  test('T5, D3: delete names the deal and its activities, and deletes only on confirm', async () => {
    let deals = [renewal, kiosks]
    const calls = mockApi({
      'GET /deals': () => ({ body: deals }),
      'GET /deals/1/delete-preview': {
        body: { name: 'Acme renewal', activities: 3, contacts: 0, deals: 0 },
      },
      'DELETE /deals/1': () => {
        deals = [kiosks]
        return { status: 204 }
      },
    })
    const { user } = renderPage()
    await user.click(await screen.findByRole('button', { name: 'Delete Acme renewal' }))
    const confirm = await screen.findByRole('alertdialog')
    expect(
      await within(confirm).findByText('Delete Acme renewal? This also deletes its 3 activities.'),
    ).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
    await user.click(within(confirm).getByRole('button', { name: 'Delete deal' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(calls.some((c) => c.method === 'DELETE' && c.path === '/deals/1')).toBe(true)
    expect(await screen.findByText('Deal deleted')).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'Acme renewal' })).not.toBeInTheDocument(),
    )
  })

  test('deals that fail to load say so and can be tried again', async () => {
    let loads = 0
    mockApi({
      'GET /deals': () => {
        loads += 1
        return loads === 1 ? { status: 500 } : { body: [renewal] }
      },
    })
    const { user } = renderPage()
    expect(screen.getByLabelText('Loading')).toBeInTheDocument()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("Couldn't load deals.")
    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('link', { name: 'Acme renewal' })).toBeInTheDocument()
  })
})
