import { screen, waitFor, within } from '@testing-library/react'
import { Route, Routes } from 'react-router'
import { Toaster } from 'sonner'
import { expect, test } from 'vitest'
import type { Activity, OrganizationDetail } from '../../api/client'
import { mockApi } from '../../test/api'
import { renderWithApp } from '../../test/render'
import {
  sampleActivity,
  sampleContact,
  sampleDeal,
  sampleOrganization,
  sampleOrganizationDetail,
  samplePreview,
} from '../../test/records-people'
import { DealDialogProvider } from '../deals/DealDialog'
import { OrganizationPage } from './OrganizationPage'

const acme = sampleOrganizationDetail({
  id: 1,
  name: 'Acme Corp',
  website: 'https://acme.example',
  industry: 'Manufacturing',
  notes: 'Key account.\nRenews in spring.',
  open_pipeline: 48500,
  contacts: [
    sampleContact({ id: 5, name: 'Jane Doe', job_title: 'Buyer', status: 'customer' }),
    sampleContact({ id: 6, name: 'Raj Patel', job_title: null, status: 'lead' }),
  ],
  deals: [sampleDeal({ id: 9, name: 'Acme renewal', is_late: true, days_late: 3 })],
})

const timeline: Activity[] = [
  sampleActivity({
    id: 2,
    description: 'Sent the proposal',
    occurred_at: '2026-03-12T09:00:00',
    contact_id: null,
    contact_name: null,
    deal_id: 9,
    deal_name: 'Acme renewal',
  }),
  sampleActivity({ id: 1, description: 'Called about the quote', contact_name: 'Jane Doe' }),
]

function setup({
  organization = acme,
  handlers = {},
}: { organization?: OrganizationDetail; handlers?: object } = {}) {
  const calls = mockApi({
    [`GET /organizations/${organization.id}`]: { body: organization },
    [`GET /organizations/${organization.id}/timeline`]: { body: timeline },
    'GET /organizations': { body: [sampleOrganization()] },
    'GET /contacts': { body: [sampleContact()] },
    ...handlers,
  })
  const utils = renderWithApp(
    <DealDialogProvider>
      <Routes>
        <Route path="organizations/:id" element={<OrganizationPage />} />
        <Route path="organizations" element={<p>Organizations table</p>} />
      </Routes>
      <Toaster />
    </DealDialogProvider>,
    { path: `/organizations/${organization.id}` },
  )
  return { ...utils, calls }
}

const panel = (title: string) =>
  screen.getByRole('heading', { name: title }).closest('section') as HTMLElement

test('O3: its details and notes, its contacts and its deals', async () => {
  setup()
  expect(await screen.findByRole('heading', { name: 'Acme Corp' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'acme.example' })).toHaveAttribute(
    'href',
    'https://acme.example',
  )
  const details = panel('Details')
  expect(within(details).getByText('https://acme.example')).toBeInTheDocument()
  expect(within(details).getByText('$48,500')).toBeInTheDocument()
  expect(within(details).getByText(/Key account\./)).toBeInTheDocument()

  const contacts = panel('Contacts')
  expect(within(contacts).getByText('2 contacts')).toBeInTheDocument()
  expect(within(contacts).getByRole('link', { name: 'Jane Doe' })).toHaveAttribute(
    'href',
    '/contacts/5',
  )
  expect(within(contacts).getByText('Buyer')).toBeInTheDocument()
  expect(within(contacts).getByText('Customer')).toBeInTheDocument()
  expect(within(contacts).getByRole('link', { name: 'Raj Patel' })).toBeInTheDocument()

  const deals = panel('Deals')
  expect(within(deals).getByText('1 deal')).toBeInTheDocument()
  expect(within(deals).getByRole('link', { name: 'Acme renewal' })).toHaveAttribute(
    'href',
    '/deals/9',
  )
})

test('O3: an organization with nothing filled in and nothing linked', async () => {
  setup({
    organization: sampleOrganizationDetail({
      website: null,
      industry: null,
      notes: null,
      contacts: [],
      deals: [],
    }),
  })
  await screen.findByRole('heading', { name: 'Acme Corp' })
  const details = panel('Details')
  expect(within(details).getAllByText('Not set')).toHaveLength(2)
  expect(within(details).getByText('No notes')).toBeInTheDocument()
  expect(within(details).getByText('$0')).toBeInTheDocument()
  expect(screen.getByText('No contacts at this organization yet.')).toBeInTheDocument()
  expect(within(panel('Deals')).getByText('No deals yet.')).toBeInTheDocument()
})

test('O3, AU8: who added it, ending the details, and who added each timeline entry', async () => {
  setup()
  await screen.findByRole('heading', { name: 'Acme Corp' })
  const value = (label: string) =>
    within(panel('Details')).getByText(label, { selector: 'dt' }).nextElementSibling
  expect(value('Added by')).toHaveTextContent('Sample data·Mar 1, 2026')
  expect(within(panel('Details')).queryByText('Last changed by')).not.toBeInTheDocument()
  const terms = within(panel('Details')).getAllByRole('term')
  expect(terms.at(-1)).toHaveTextContent('Added by')
  const items = await screen.findAllByTestId('timeline-entry')
  expect(items[0]).toHaveTextContent('Sam Rivera')
})

test('O3, AU8: an organization changed since it was added shows who last changed it', async () => {
  setup({
    organization: sampleOrganizationDetail({
      created_by: 'Sam Rivera',
      updated_by: 'Jo Park',
      updated_at: '2026-04-02T11:00:00',
    }),
  })
  await screen.findByRole('heading', { name: 'Acme Corp' })
  const value = (label: string) =>
    within(panel('Details')).getByText(label, { selector: 'dt' }).nextElementSibling
  expect(value('Added by')).toHaveTextContent('Sam Rivera·Mar 1, 2026')
  expect(value('Last changed by')).toHaveTextContent('Jo Park·Apr 2, 2026')
})

test('O4: the timeline holds what was logged on its contacts and deals, naming each', async () => {
  setup()
  const items = await screen.findAllByTestId('timeline-entry')
  expect(items).toHaveLength(2)
  expect(within(items[0]).getByRole('link', { name: 'Acme renewal' })).toHaveAttribute(
    'href',
    '/deals/9',
  )
  expect(within(items[1]).getByRole('link', { name: 'Jane Doe' })).toHaveAttribute(
    'href',
    '/contacts/5',
  )
})

test('A2: an activity is edited from the organization timeline', async () => {
  const { user, calls } = setup({
    handlers: { 'PATCH /activities/1': { body: sampleActivity() } },
  })
  await screen.findAllByTestId('timeline-entry')
  await user.click(screen.getByRole('button', { name: 'Edit "Called about the quote"' }))
  const dialog = await screen.findByRole('dialog', { name: 'Edit activity' })
  await user.click(within(dialog).getByRole('radio', { name: 'Email' }))
  await user.click(within(dialog).getByRole('button', { name: 'Save activity' }))
  expect(await screen.findByText('Activity saved')).toBeInTheDocument()
  expect(calls.find((call) => call.method === 'PATCH')).toMatchObject({
    path: '/activities/1',
    body: { type: 'email' },
  })
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
})

test('A2: closing the activity form saves nothing', async () => {
  const { user, calls } = setup()
  await screen.findAllByTestId('timeline-entry')
  await user.click(screen.getByRole('button', { name: 'Edit "Sent the proposal"' }))
  const dialog = await screen.findByRole('dialog', { name: 'Edit activity' })
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(calls.some((call) => call.method === 'PATCH')).toBe(false)
})

test('Edit organization opens the form filled in, and saving shows the change', async () => {
  let current = acme
  const { user, calls } = setup({
    handlers: {
      'GET /organizations/1': () => ({ body: current }),
      'PATCH /organizations/1': ({ body }: { body: unknown }) => {
        current = { ...acme, ...(body as Partial<OrganizationDetail>) }
        return { body: current }
      },
    },
  })
  await screen.findByRole('heading', { name: 'Acme Corp' })
  await user.click(screen.getByRole('button', { name: 'Edit organization' }))
  const dialog = await screen.findByRole('dialog', { name: 'Edit organization' })
  const name = within(dialog).getByLabelText('Name')
  expect(name).toHaveValue('Acme Corp')
  await user.clear(name)
  await user.type(name, 'Acme Group')
  await user.click(within(dialog).getByRole('button', { name: 'Save organization' }))

  expect(await screen.findByText('Organization saved')).toBeInTheDocument()
  expect(calls.find((call) => call.method === 'PATCH')?.body).toMatchObject({
    name: 'Acme Group',
  })
  expect(await screen.findByRole('heading', { name: 'Acme Group' })).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('Edit organization: Cancel closes the form', async () => {
  const { user } = setup()
  await screen.findByRole('heading', { name: 'Acme Corp' })
  await user.click(screen.getByRole('button', { name: 'Edit organization' }))
  const dialog = await screen.findByRole('dialog', { name: 'Edit organization' })
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
})

test('D1, D5: deleting the organization from its page says what happens, then goes to Organizations', async () => {
  const { user, calls } = setup({
    handlers: {
      'GET /organizations/1/delete-preview': {
        body: samplePreview({ name: 'Acme Corp', deals: 1, contacts: 1 }),
      },
      'DELETE /organizations/1': { status: 204 },
    },
  })
  await screen.findByRole('heading', { name: 'Acme Corp' })
  await user.click(screen.getByRole('button', { name: 'Delete organization' }))
  const dialog = await screen.findByRole('alertdialog', { name: 'Delete organization' })
  expect(
    await within(dialog).findByText(
      'Delete Acme Corp? This also deletes its 1 deal. Its 1 contact stays, with no organization.',
    ),
  ).toBeInTheDocument()
  await user.click(within(dialog).getByRole('button', { name: 'Delete organization' }))

  expect(await screen.findByText('Organizations table')).toBeInTheDocument()
  expect(screen.getByTestId('location')).toHaveTextContent(/^\/organizations$/)
  expect(screen.getByText('Organization deleted')).toBeInTheDocument()
  expect(calls.find((call) => call.method === 'DELETE')?.path).toBe('/organizations/1')
})

test('Add deal opens the deal form with this organization chosen', async () => {
  const { user } = setup()
  await screen.findByRole('heading', { name: 'Acme Corp' })
  await user.click(within(panel('Deals')).getByRole('button', { name: 'Add deal' }))
  const dialog = await screen.findByRole('dialog', { name: 'Add deal' })
  expect(await within(dialog).findByRole('combobox', { name: /Organization/ })).toHaveTextContent(
    'Acme Corp',
  )
})

test('an organization that does not exist shows Page not found', async () => {
  setup({ handlers: { 'GET /organizations/1': { status: 404, body: { detail: 'Not found' } } } })
  expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
})

test("an organization that can't load says so, and Try again loads it", async () => {
  let fail = true
  const { user } = setup({
    handlers: { 'GET /organizations/1': () => (fail ? { status: 500 } : { body: acme }) },
  })
  expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load this organization.")
  fail = false
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('heading', { name: 'Acme Corp' })).toBeInTheDocument()
})

test("a timeline that can't load says so, and Try again loads it", async () => {
  let fail = true
  const { user } = setup({
    handlers: {
      'GET /organizations/1/timeline': () => (fail ? { status: 500 } : { body: timeline }),
    },
  })
  expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load the timeline.")
  fail = false
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findAllByTestId('timeline-entry')).toHaveLength(2)
})
