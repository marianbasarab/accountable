import { screen, waitFor, within } from '@testing-library/react'
import { Toaster } from 'sonner'
import { expect, test } from 'vitest'
import type { Contact } from '../../api/client'
import { mockApi } from '../../test/api'
import { renderWithApp } from '../../test/render'
import { sampleContact, sampleOrganization, samplePreview } from '../../test/records-people'
import { ContactsPage } from './ContactsPage'

const jane = sampleContact({ id: 1, name: 'Jane Doe', status: 'lead' })
const omar = sampleContact({
  id: 2,
  name: 'Omar Smith',
  status: 'customer',
  organization_id: 2,
  organization_name: 'Beta Ltd',
  job_title: 'CTO',
  email: 'omar@beta.example',
})
const solo = sampleContact({
  id: 3,
  name: 'Sam Solo',
  status: 'qualified',
  organization_id: null,
  organization_name: null,
  job_title: null,
  email: null,
  phone: null,
})

function setup(contacts: Contact[] = [jane, omar, solo], handlers = {}) {
  let rows = contacts
  const calls = mockApi({
    'GET /contacts': () => ({ body: rows }),
    'GET /organizations': {
      body: [sampleOrganization(), sampleOrganization({ id: 2, name: 'Beta Ltd' })],
    },
    ...handlers,
  })
  const utils = renderWithApp(
    <>
      <ContactsPage />
      <Toaster />
    </>,
    { path: '/contacts' },
  )
  const setRows = (next: Contact[]) => {
    rows = next
  }
  return { ...utils, calls, setRows }
}

const table = () => screen.getByRole('table')
const bodyRows = () => within(table()).getAllByRole('row').slice(1)
const names = () => bodyRows().map((row) => within(row).getAllByRole('cell')[0].textContent)
const filterButton = (name: RegExp) =>
  within(screen.getByRole('group', { name: 'Filter by status' })).getByRole('button', { name })

test('C1: the columns, with links to the contact and the organization', async () => {
  setup()
  expect(await screen.findByRole('heading', { name: /Contacts/ })).toBeInTheDocument()
  expect(screen.getByText('3 contacts')).toBeInTheDocument()
  const headings = within(table())
    .getAllByRole('columnheader')
    .map((cell) => cell.textContent)
  expect(headings.slice(0, 6)).toEqual([
    'Name',
    'Organization',
    'Job title',
    'Email',
    'Phone',
    'Status',
  ])
  const [first, second, third] = bodyRows()
  expect(within(first).getByRole('link', { name: 'Jane Doe' })).toHaveAttribute(
    'href',
    '/contacts/1',
  )
  expect(within(second).getByRole('link', { name: 'Beta Ltd' })).toHaveAttribute(
    'href',
    '/organizations/2',
  )
  expect(within(second).getByText('CTO')).toBeInTheDocument()
  expect(within(second).getByText('omar@beta.example')).toBeInTheDocument()
  expect(within(second).getByText('Customer')).toBeInTheDocument()
  expect(within(third).getByText('No organization')).toBeInTheDocument()
})

test('C2: the status filter has counts and works together with the search', async () => {
  const { user } = setup()
  await screen.findByRole('table')
  expect(filterButton(/^All/)).toHaveTextContent('3')
  expect(filterButton(/^Leads/)).toHaveTextContent('1')
  expect(filterButton(/^Qualified/)).toHaveTextContent('1')
  expect(filterButton(/^Customers/)).toHaveTextContent('1')
  expect(filterButton(/^All/)).toHaveAttribute('aria-pressed', 'true')

  await user.click(filterButton(/^Customers/))
  expect(filterButton(/^Customers/)).toHaveAttribute('aria-pressed', 'true')
  expect(names()).toEqual(['Omar Smith'])

  await user.type(screen.getByRole('searchbox', { name: 'Search contacts' }), 'jane')
  expect(screen.getByText('No contacts match "jane" in Customers.')).toBeInTheDocument()

  await user.click(filterButton(/^Leads/))
  expect(names()).toEqual(['Jane Doe'])
})

test('T7: a filter that leaves nothing says so, and an empty table says there are none yet', async () => {
  const { user } = setup([jane])
  await screen.findByRole('table')
  await user.click(filterButton(/^Customers/))
  expect(screen.getByText('No contacts match the Customers filter.')).toBeInTheDocument()
})

test('T7: no contacts yet', async () => {
  setup([])
  expect(await screen.findByText('No contacts yet.')).toBeInTheDocument()
  expect(screen.getByText('0 contacts', { selector: 'p' })).toBeInTheDocument()
})

test('T3: adding a contact saves it, closes the dialog and shows the filter it lands in', async () => {
  const added = sampleContact({ id: 4, name: 'Nia Lead', status: 'lead', organization_id: null })
  const { user, calls, setRows } = setup(undefined, {
    'POST /contacts': () => {
      setRows([jane, omar, solo, added])
      return { status: 201, body: added }
    },
  })
  await screen.findByRole('table')
  await user.click(filterButton(/^Customers/))
  await user.click(screen.getByRole('button', { name: 'Add contact' }))
  const dialog = await screen.findByRole('dialog', { name: 'Add contact' })
  await user.type(within(dialog).getByLabelText('Name'), 'Nia Lead')
  await user.click(within(dialog).getByRole('button', { name: 'Save contact' }))

  expect(await screen.findByText('Contact added')).toBeInTheDocument()
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(calls.find((call) => call.method === 'POST')?.body).toMatchObject({
    name: 'Nia Lead',
    status: 'lead',
  })
  // The new lead isn't a customer, so the table goes back to All to show it.
  expect(filterButton(/^All/)).toHaveAttribute('aria-pressed', 'true')
  expect(await screen.findByRole('link', { name: 'Nia Lead' })).toBeInTheDocument()
})

test('T4: Edit opens the same form filled in, and saving changes the row', async () => {
  const { user, calls, setRows } = setup(undefined, {
    'PATCH /contacts/1': ({ body }: { body: unknown }) => {
      const saved = { ...jane, ...(body as Partial<Contact>) }
      setRows([saved, omar, solo])
      return { body: saved }
    },
  })
  await screen.findByRole('table')
  await user.click(screen.getByRole('button', { name: 'Edit Jane Doe' }))
  const dialog = await screen.findByRole('dialog', { name: 'Edit contact' })
  const name = within(dialog).getByLabelText('Name')
  expect(name).toHaveValue('Jane Doe')
  await user.clear(name)
  await user.type(name, 'Jane Roe')
  await user.click(within(dialog).getByRole('button', { name: 'Save contact' }))

  expect(await screen.findByText('Contact saved')).toBeInTheDocument()
  expect(calls.find((call) => call.method === 'PATCH')?.body).toMatchObject({ name: 'Jane Roe' })
  expect(await screen.findByRole('link', { name: 'Jane Roe' })).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('T4: Cancel closes the form without saving', async () => {
  const { user, calls } = setup()
  await screen.findByRole('table')
  await user.click(screen.getByRole('button', { name: 'Edit Jane Doe' }))
  const dialog = await screen.findByRole('dialog', { name: 'Edit contact' })
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(calls.some((call) => call.method === 'PATCH')).toBe(false)
})

test('T5, D2: Delete names the contact and what happens, and deletes only on confirm', async () => {
  const { user, calls, setRows } = setup(undefined, {
    'GET /contacts/1/delete-preview': {
      body: samplePreview({ name: 'Jane Doe', activities: 4, deals: 1 }),
    },
    'DELETE /contacts/1': () => {
      setRows([omar, solo])
      return { status: 204 }
    },
  })
  await screen.findByRole('table')
  await user.click(screen.getByRole('button', { name: 'Delete Jane Doe' }))
  const dialog = await screen.findByRole('alertdialog', { name: 'Delete contact' })
  expect(
    await within(dialog).findByText(
      'Delete Jane Doe? This also deletes their 4 activities. Their 1 deal stays, with no main contact.',
    ),
  ).toBeInTheDocument()
  expect(calls.some((call) => call.method === 'DELETE')).toBe(false)

  await user.click(within(dialog).getByRole('button', { name: 'Delete contact' }))
  expect(await screen.findByText('Contact deleted')).toBeInTheDocument()
  await waitFor(() => expect(names()).toEqual(['Omar Smith', 'Sam Solo']))
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
})

test("a table that can't load says so, and Try again loads it", async () => {
  let fail = true
  const { user } = setup(undefined, {
    'GET /contacts': () =>
      fail ? { status: 500, body: { detail: 'Boom' } } : { body: [jane, omar, solo] },
  })
  expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load contacts.")
  fail = false
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('table')).toBeInTheDocument()
  expect(names()).toEqual(['Jane Doe', 'Omar Smith', 'Sam Solo'])
})

test('T6: clicking a row, outside its links and buttons, opens the contact', async () => {
  const { user } = setup()
  await screen.findByRole('table')
  await user.click(within(bodyRows()[1]).getByText('CTO'))
  expect(screen.getByTestId('location')).toHaveTextContent('/contacts/2')
})

test('T3: Escape closes the Add contact dialog without saving', async () => {
  const { user, calls } = setup()
  await screen.findByRole('table')
  await user.click(screen.getByRole('button', { name: 'Add contact' }))
  await screen.findByRole('dialog', { name: 'Add contact' })
  await user.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(calls.some((call) => call.method === 'POST')).toBe(false)
})
