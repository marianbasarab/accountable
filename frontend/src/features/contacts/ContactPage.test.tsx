import { screen, waitFor, within } from '@testing-library/react'
import { Route, Routes } from 'react-router'
import { Toaster } from 'sonner'
import { expect, test } from 'vitest'
import type { Activity, ContactDetail } from '../../api/client'
import { mockApi } from '../../test/api'
import { renderWithApp } from '../../test/render'
import {
  sampleActivity,
  sampleContact,
  sampleContactDetail,
  sampleDeal,
  sampleOrganization,
  samplePreview,
} from '../../test/records-people'
import { DealDialogProvider } from '../deals/DealDialog'
import { ContactPage } from './ContactPage'

const jane = sampleContactDetail({
  id: 5,
  name: 'Jane Doe',
  status: 'qualified',
  job_title: 'Buyer',
  email: 'jane@acme.example',
  phone: '555-0100',
  organization_id: 1,
  organization_name: 'Acme Corp',
  deals: [sampleDeal({ id: 9, name: 'Acme renewal', value: 48500 })],
})

const timeline: Activity[] = [
  sampleActivity({
    id: 2,
    description: 'Sent the proposal',
    type: 'email',
    occurred_at: '2026-03-12T09:00:00',
    contact_id: null,
    contact_name: null,
    deal_id: 9,
    deal_name: 'Acme renewal',
    follow_up_date: '2026-03-20',
  }),
  sampleActivity({ id: 1, description: 'Called about the quote' }),
]

function setup({
  contact = jane,
  entries = timeline,
  handlers = {},
}: { contact?: ContactDetail; entries?: Activity[]; handlers?: object } = {}) {
  const calls = mockApi({
    [`GET /contacts/${contact.id}`]: { body: contact },
    [`GET /contacts/${contact.id}/timeline`]: { body: entries },
    'GET /organizations': { body: [sampleOrganization()] },
    'GET /contacts': { body: [sampleContact()] },
    ...handlers,
  })
  const utils = renderWithApp(
    <DealDialogProvider>
      <Routes>
        <Route path="contacts/:id" element={<ContactPage />} />
        <Route path="contacts" element={<p>Contacts table</p>} />
      </Routes>
      <Toaster />
    </DealDialogProvider>,
    { path: `/contacts/${contact.id}` },
  )
  return { ...utils, calls }
}

const panel = (title: string) =>
  screen.getByRole('heading', { name: title }).closest('section') as HTMLElement
const entry = (description: string) => screen.getByText(description).closest('li') as HTMLElement

test('C4: their details, status, organization and the deals where they are the main contact', async () => {
  setup()
  expect(await screen.findByRole('heading', { name: 'Jane Doe' })).toBeInTheDocument()
  const details = panel('Details')
  expect(within(details).getByRole('link', { name: 'jane@acme.example' })).toHaveAttribute(
    'href',
    'mailto:jane@acme.example',
  )
  expect(within(details).getByText('555-0100')).toBeInTheDocument()
  expect(within(details).getByText('Buyer')).toBeInTheDocument()
  expect(within(details).getByText('Qualified')).toBeInTheDocument()
  expect(within(details).getByRole('link', { name: 'Acme Corp' })).toHaveAttribute(
    'href',
    '/organizations/1',
  )
  const deals = panel('Deals')
  expect(within(deals).getByText('Main contact on 1 deal')).toBeInTheDocument()
  expect(within(deals).getByRole('link', { name: 'Acme renewal' })).toHaveAttribute(
    'href',
    '/deals/9',
  )
  expect(within(deals).getByText('$48,500')).toBeInTheDocument()
})

test('C4: a contact with no organization, no deals and details not set', async () => {
  setup({
    contact: sampleContactDetail({
      organization_id: null,
      organization_name: null,
      email: null,
      phone: null,
      job_title: null,
      deals: [],
    }),
  })
  await screen.findByRole('heading', { name: 'Jane Doe' })
  expect(screen.getAllByText('No organization')).toHaveLength(2)
  expect(within(panel('Details')).getAllByText('Not set')).toHaveLength(3)
  expect(within(panel('Deals')).getByText('Not the main contact on any deal.')).toBeInTheDocument()
  // A deal needs an organization, so there's nothing to add one to.
  expect(within(panel('Deals')).queryByRole('button', { name: 'Add deal' })).toBeNull()
})

test('C4, AU8: who added them and who last changed them, and who added each timeline entry', async () => {
  setup({
    contact: sampleContactDetail({
      updated_by: 'pat@accountable.test',
      updated_at: '2026-03-02T08:15:00',
    }),
  })
  await screen.findByRole('heading', { name: 'Jane Doe' })
  const value = (label: string) =>
    within(panel('Details')).getByText(label, { selector: 'dt' }).nextElementSibling
  expect(value('Added by')).toHaveTextContent('Sam Rivera·Mar 1, 2026')
  expect(value('Last changed by')).toHaveTextContent('pat@accountable.test·Mar 2, 2026')
  const items = await screen.findAllByTestId('timeline-entry')
  for (const item of items) expect(item).toHaveTextContent('Sam Rivera')
})

test('C4, AU8: a contact not changed since it was added shows only who added them', async () => {
  setup()
  await screen.findByRole('heading', { name: 'Jane Doe' })
  expect(within(panel('Details')).getByText('Added by')).toBeInTheDocument()
  expect(within(panel('Details')).queryByText('Last changed by')).not.toBeInTheDocument()
})

test('C5, A3: the timeline, newest first, naming the deal an entry was logged on', async () => {
  setup()
  const items = await screen.findAllByTestId('timeline-entry')
  expect(items.map((item) => within(item).getByText(/Sent|Called/).textContent)).toEqual([
    'Sent the proposal',
    'Called about the quote',
  ])
  expect(within(items[0]).getByRole('link', { name: 'Acme renewal' })).toBeInTheDocument()
})

test('C6: Log activity logs an activity on that contact', async () => {
  const { user, calls } = setup({
    handlers: { 'POST /contacts/5/activities': { status: 201, body: sampleActivity() } },
  })
  await screen.findByRole('heading', { name: 'Jane Doe' })
  await user.click(screen.getByRole('button', { name: 'Log activity' }))
  const dialog = await screen.findByRole('dialog', { name: 'Log activity' })
  await user.click(within(dialog).getByRole('radio', { name: 'Note' }))
  await user.type(within(dialog).getByLabelText('Description'), 'Met for coffee')
  await user.click(within(dialog).getByRole('button', { name: 'Save activity' }))

  expect(await screen.findByText('Activity logged')).toBeInTheDocument()
  expect(calls.find((call) => call.method === 'POST')).toMatchObject({
    path: '/contacts/5/activities',
    body: { type: 'note', description: 'Met for coffee', follow_up_date: null },
  })
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
})

test('A2: an activity is edited from the timeline', async () => {
  const { user, calls } = setup({
    handlers: { 'PATCH /activities/1': { body: sampleActivity() } },
  })
  await screen.findAllByTestId('timeline-entry')
  await user.click(screen.getByRole('button', { name: 'Edit "Called about the quote"' }))
  const dialog = await screen.findByRole('dialog', { name: 'Edit activity' })
  const description = within(dialog).getByLabelText('Description')
  expect(description).toHaveValue('Called about the quote')
  await user.type(description, ' again')
  await user.click(within(dialog).getByRole('button', { name: 'Save activity' }))

  expect(await screen.findByText('Activity saved')).toBeInTheDocument()
  expect(calls.find((call) => call.method === 'PATCH')?.body).toMatchObject({
    description: 'Called about the quote again',
    occurred_at: '2026-03-10T14:30:00',
  })
})

test('A2: deleting an activity asks first', async () => {
  const { user, calls } = setup({ handlers: { 'DELETE /activities/1': { status: 204 } } })
  await screen.findAllByTestId('timeline-entry')
  await user.click(within(entry('Called about the quote')).getByRole('button', { name: /Delete/ }))
  const dialog = await screen.findByRole('alertdialog', { name: 'Delete activity' })
  expect(calls.some((call) => call.method === 'DELETE')).toBe(false)
  await user.click(within(dialog).getByRole('button', { name: 'Delete activity' }))
  expect(await screen.findByText('Activity deleted')).toBeInTheDocument()
  expect(calls.find((call) => call.method === 'DELETE')?.path).toBe('/activities/1')
})

test("A2: an activity that can't be deleted says why", async () => {
  const { user } = setup({
    handlers: { 'DELETE /activities/1': { status: 500, body: { detail: 'Database is locked' } } },
  })
  await screen.findAllByTestId('timeline-entry')
  await user.click(within(entry('Called about the quote')).getByRole('button', { name: /Delete/ }))
  const dialog = await screen.findByRole('alertdialog')
  await user.click(within(dialog).getByRole('button', { name: 'Delete activity' }))
  expect(await screen.findByText('Database is locked')).toBeInTheDocument()
})

test('A4: ticking a follow-up marks it done', async () => {
  const { user, calls } = setup({
    handlers: { 'PATCH /activities/2': { body: sampleActivity({ id: 2 }) } },
  })
  await screen.findAllByTestId('timeline-entry')
  await user.click(within(entry('Sent the proposal')).getByRole('checkbox'))
  await waitFor(() =>
    expect(calls.find((call) => call.method === 'PATCH')).toMatchObject({
      path: '/activities/2',
      body: { follow_up_done: true },
    }),
  )
})

test("A4: a follow-up that can't be marked done says why", async () => {
  const { user } = setup({
    handlers: { 'PATCH /activities/2': { status: 404, body: { detail: 'Activity not found' } } },
  })
  await screen.findAllByTestId('timeline-entry')
  await user.click(within(entry('Sent the proposal')).getByRole('checkbox'))
  expect(await screen.findByText('Activity not found')).toBeInTheDocument()
})

test('Edit contact opens the form filled in, and saving shows the change', async () => {
  let current = jane
  const { user, calls } = setup({
    handlers: {
      'GET /contacts/5': () => ({ body: current }),
      'PATCH /contacts/5': ({ body }: { body: unknown }) => {
        current = { ...jane, ...(body as Partial<ContactDetail>) }
        return { body: current }
      },
    },
  })
  await screen.findByRole('heading', { name: 'Jane Doe' })
  await user.click(screen.getByRole('button', { name: 'Edit contact' }))
  const dialog = await screen.findByRole('dialog', { name: 'Edit contact' })
  const name = await within(dialog).findByLabelText('Name')
  expect(name).toHaveValue('Jane Doe')
  await user.clear(name)
  await user.type(name, 'Jane Roe')
  await user.click(within(dialog).getByRole('button', { name: 'Save contact' }))

  expect(await screen.findByText('Contact saved')).toBeInTheDocument()
  expect(calls.find((call) => call.method === 'PATCH')?.body).toMatchObject({ name: 'Jane Roe' })
  expect(await screen.findByRole('heading', { name: 'Jane Roe' })).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('Edit contact: Cancel closes the form', async () => {
  const { user } = setup()
  await screen.findByRole('heading', { name: 'Jane Doe' })
  await user.click(screen.getByRole('button', { name: 'Edit contact' }))
  const dialog = await screen.findByRole('dialog', { name: 'Edit contact' })
  await user.click(await within(dialog).findByRole('button', { name: 'Cancel' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
})

test('D2, D5: deleting the contact from their page says what happens, then goes to Contacts', async () => {
  const { user, calls } = setup({
    handlers: {
      'GET /contacts/5/delete-preview': { body: samplePreview({ name: 'Jane Doe' }) },
      'DELETE /contacts/5': { status: 204 },
    },
  })
  await screen.findByRole('heading', { name: 'Jane Doe' })
  await user.click(screen.getByRole('button', { name: 'Delete contact' }))
  const dialog = await screen.findByRole('alertdialog', { name: 'Delete contact' })
  expect(await within(dialog).findByText('Delete Jane Doe?')).toBeInTheDocument()
  await user.click(within(dialog).getByRole('button', { name: 'Delete contact' }))

  expect(await screen.findByText('Contacts table')).toBeInTheDocument()
  expect(screen.getByTestId('location')).toHaveTextContent(/^\/contacts$/)
  expect(screen.getByText('Contact deleted')).toBeInTheDocument()
  expect(calls.find((call) => call.method === 'DELETE')?.path).toBe('/contacts/5')
})

test('Add deal opens the deal form with their organization and them as main contact', async () => {
  const { user } = setup()
  await screen.findByRole('heading', { name: 'Jane Doe' })
  await user.click(within(panel('Deals')).getByRole('button', { name: 'Add deal' }))
  const dialog = await screen.findByRole('dialog', { name: 'Add deal' })
  expect(await within(dialog).findByRole('combobox', { name: /Organization/ })).toHaveTextContent(
    'Acme Corp',
  )
  expect(within(dialog).getByRole('combobox', { name: /Main contact/ })).toHaveTextContent(
    'Jane Doe',
  )
})

test('a contact that does not exist shows Page not found', async () => {
  setup({ handlers: { 'GET /contacts/5': { status: 404, body: { detail: 'Not found' } } } })
  expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
})

test("a contact that can't load says so, and Try again loads it", async () => {
  let fail = true
  const { user } = setup({
    handlers: { 'GET /contacts/5': () => (fail ? { status: 500 } : { body: jane }) },
  })
  expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load this contact.")
  fail = false
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('heading', { name: 'Jane Doe' })).toBeInTheDocument()
})

test("a timeline that can't load says so, and Try again loads it", async () => {
  let fail = true
  const { user } = setup({
    handlers: { 'GET /contacts/5/timeline': () => (fail ? { status: 500 } : { body: timeline }) },
  })
  expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load the timeline.")
  expect(screen.getByRole('heading', { name: 'Jane Doe' })).toBeInTheDocument()
  fail = false
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findAllByTestId('timeline-entry')).toHaveLength(2)
})
