import { screen, waitFor, within } from '@testing-library/react'
import { Toaster } from 'sonner'
import { expect, test } from 'vitest'
import type { Organization } from '../../api/client'
import { mockApi } from '../../test/api'
import { renderWithApp } from '../../test/render'
import { sampleOrganization, samplePreview } from '../../test/records-people'
import { OrganizationsPage } from './OrganizationsPage'

const acme = sampleOrganization({
  id: 1,
  name: 'Acme Corp',
  website: 'https://acme.example',
  industry: 'Manufacturing',
  contact_count: 5,
  open_deal_count: 3,
  open_pipeline: 48500,
})
const beta = sampleOrganization({
  id: 2,
  name: 'Beta Ltd',
  website: null,
  industry: null,
})

function setup(handlers = {}) {
  let rows: Organization[] = [acme, beta]
  const calls = mockApi({ 'GET /organizations': () => ({ body: rows }), ...handlers })
  const setRows = (next: Organization[]) => {
    rows = next
  }
  const utils = renderWithApp(
    <>
      <OrganizationsPage />
      <Toaster />
    </>,
    { path: '/organizations' },
  )
  return { ...utils, calls, setRows }
}

const bodyRows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1)
const names = () => bodyRows().map((row) => within(row).getAllByRole('cell')[0].textContent)

test('O1: Name, Industry, Website, Contacts, Open deals and Open pipeline', async () => {
  setup()
  await screen.findByRole('table')
  expect(screen.getByText('2 organizations')).toBeInTheDocument()
  const headings = within(screen.getByRole('table'))
    .getAllByRole('columnheader')
    .map((cell) => cell.textContent)
  expect(headings.slice(0, 6)).toEqual([
    'Name',
    'Industry',
    'Website',
    'Contacts',
    'Open deals',
    'Open pipeline',
  ])
  const cells = within(bodyRows()[0])
    .getAllByRole('cell')
    .map((cell) => cell.textContent)
  expect(cells.slice(0, 6)).toEqual([
    'Acme Corp',
    'Manufacturing',
    'acme.example',
    '5',
    '3',
    '$48,500',
  ])
  expect(within(bodyRows()[0]).getByRole('link', { name: 'Acme Corp' })).toHaveAttribute(
    'href',
    '/organizations/1',
  )
})

test('T6: clicking a row opens the organization', async () => {
  const { user } = setup()
  await screen.findByRole('table')
  await user.click(within(bodyRows()[1]).getAllByRole('cell')[1])
  expect(screen.getByTestId('location')).toHaveTextContent('/organizations/2')
})

test('T3: adding an organization saves it and closes the dialog', async () => {
  const added = sampleOrganization({ id: 3, name: 'Cobalt Inc', website: null, industry: null })
  const { user, calls, setRows } = setup({
    'POST /organizations': () => {
      setRows([acme, beta, added])
      return { status: 201, body: added }
    },
  })
  await screen.findByRole('table')
  await user.click(screen.getByRole('button', { name: 'Add organization' }))
  const dialog = await screen.findByRole('dialog', { name: 'Add organization' })
  await user.type(within(dialog).getByLabelText('Name'), 'Cobalt Inc')
  await user.click(within(dialog).getByRole('button', { name: 'Save organization' }))

  expect(await screen.findByText('Organization added')).toBeInTheDocument()
  expect(calls.find((call) => call.method === 'POST')?.body).toEqual({
    name: 'Cobalt Inc',
    website: null,
    industry: null,
    notes: null,
  })
  await waitFor(() => expect(names()).toEqual(['Acme Corp', 'Beta Ltd', 'Cobalt Inc']))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('T4: Edit opens the form filled in, and saving changes the row', async () => {
  const { user, calls, setRows } = setup({
    'PATCH /organizations/2': ({ body }: { body: unknown }) => {
      const saved = { ...beta, ...(body as Partial<Organization>) }
      setRows([acme, saved])
      return { body: saved }
    },
  })
  await screen.findByRole('table')
  await user.click(screen.getByRole('button', { name: 'Edit Beta Ltd' }))
  const dialog = await screen.findByRole('dialog', { name: 'Edit organization' })
  expect(within(dialog).getByLabelText('Name')).toHaveValue('Beta Ltd')
  await user.type(within(dialog).getByLabelText(/Industry/), 'Retail')
  await user.click(within(dialog).getByRole('button', { name: 'Save organization' }))

  expect(await screen.findByText('Organization saved')).toBeInTheDocument()
  expect(calls.find((call) => call.method === 'PATCH')?.body).toMatchObject({
    name: 'Beta Ltd',
    industry: 'Retail',
  })
  expect(await within(bodyRows()[1]).findByText('Retail')).toBeInTheDocument()
})

test('T4: closing the form saves nothing', async () => {
  const { user, calls } = setup()
  await screen.findByRole('table')
  await user.click(screen.getByRole('button', { name: 'Edit Acme Corp' }))
  const dialog = await screen.findByRole('dialog', { name: 'Edit organization' })
  await user.click(within(dialog).getByRole('button', { name: 'Close' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(calls.some((call) => call.method === 'PATCH')).toBe(false)
})

test('T5, D1: Delete names the organization and counts what goes and what stays', async () => {
  const { user, setRows } = setup({
    'GET /organizations/1/delete-preview': {
      body: samplePreview({ name: 'Acme Corp', deals: 3, activities: 14, contacts: 5 }),
    },
    'DELETE /organizations/1': () => {
      setRows([beta])
      return { status: 204 }
    },
  })
  await screen.findByRole('table')
  await user.click(screen.getByRole('button', { name: 'Delete Acme Corp' }))
  const dialog = await screen.findByRole('alertdialog', { name: 'Delete organization' })
  expect(
    await within(dialog).findByText(
      'Delete Acme Corp? This also deletes its 3 deals and their 14 activities. Its 5 contacts stay, with no organization.',
    ),
  ).toBeInTheDocument()
  await user.click(within(dialog).getByRole('button', { name: 'Delete organization' }))
  expect(await screen.findByText('Organization deleted')).toBeInTheDocument()
  await waitFor(() => expect(names()).toEqual(['Beta Ltd']))
})

test('T5: cancelling a delete keeps the organization', async () => {
  const { user, calls } = setup({
    'GET /organizations/2/delete-preview': { body: samplePreview({ name: 'Beta Ltd' }) },
  })
  await screen.findByRole('table')
  await user.click(screen.getByRole('button', { name: 'Delete Beta Ltd' }))
  const dialog = await screen.findByRole('alertdialog')
  expect(await within(dialog).findByText('Delete Beta Ltd?')).toBeInTheDocument()
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
  expect(calls.some((call) => call.method === 'DELETE')).toBe(false)
  expect(names()).toEqual(['Acme Corp', 'Beta Ltd'])
})

test("a table that can't load says so, and Try again loads it", async () => {
  let fail = true
  const { user } = setup({
    'GET /organizations': () => (fail ? { status: 500 } : { body: [acme] }),
  })
  expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load organizations.")
  fail = false
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  await screen.findByRole('table')
  expect(names()).toEqual(['Acme Corp'])
})
