import { expect, test } from './fixtures'
import { api, bodyRows, firstCells, pick, row, search, type Contact } from './helpers'

test('add a lead with no organization, filter, search, sort, page, edit and delete', async ({
  page,
}) => {
  await page.goto('/contacts')
  const filter = page.getByRole('group', { name: 'Filter by status' })
  await expect(filter.getByRole('button', { name: 'All 60' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(filter.getByRole('button', { name: 'Leads 25' })).toBeVisible()
  await expect(filter.getByRole('button', { name: 'Qualified 15' })).toBeVisible()
  await expect(filter.getByRole('button', { name: 'Customers 20' })).toBeVisible()

  // T8: 25 rows a page, Previous and Next.
  await expect(page.getByText('1 to 25 of 60')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Previous' })).toBeDisabled()
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.getByText('26 to 50 of 60')).toBeVisible()
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.getByText('51 to 60 of 60')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled()

  // C3: a lead with no organization.
  await page.getByRole('button', { name: 'Add contact' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add contact' })
  await dialog.getByLabel('Name').fill('Quinn Harper')
  await dialog.getByLabel(/Email/).fill('quinn')
  await dialog.getByRole('button', { name: 'Save contact' }).click()
  await expect(dialog.getByText(/Enter a valid email address/)).toBeVisible()
  await dialog.getByLabel(/Email/).fill('quinn@harper.example')
  await expect(dialog.getByRole('radio', { name: 'Lead' })).toBeChecked()
  await dialog.getByRole('button', { name: 'Save contact' }).click()
  await expect(dialog).toBeHidden()
  await expect(row(page, 'Quinn Harper')).toContainText('No organization')
  await expect(row(page, 'Quinn Harper')).toContainText('Lead')
  await expect(filter.getByRole('button', { name: 'Leads 26' })).toBeVisible()

  // C2: each status, with the search too.
  await filter.getByRole('button', { name: 'Customers 20' }).click()
  await expect(page.getByText('1 to 20 of 20')).toBeVisible()
  for (const status of await page.locator('tbody tr td:nth-child(6)').allTextContents()) {
    expect(status).toBe('Customer')
  }
  await filter.getByRole('button', { name: 'Qualified 15' }).click()
  await expect(bodyRows(page)).toHaveCount(15)
  await filter.getByRole('button', { name: 'Leads 26' }).click()
  await search(page, 'quinn')
  await expect(bodyRows(page)).toHaveCount(1)
  await filter.getByRole('button', { name: 'Customers 20' }).click()
  // T7: the search and the filter that left nothing.
  await expect(page.getByText('No contacts match "quinn" in Customers.')).toBeVisible()
  await filter.getByRole('button', { name: 'All 61' }).click()
  await search(page, '')

  // T2: sort by name descending.
  const contacts = await api<Contact[]>(page, '/contacts')
  const names = contacts.map((c) => c.name).sort((a, b) => a.localeCompare(b))
  await page.getByRole('button', { name: 'Name', exact: true }).click()
  await expect(firstCells(page).first()).toHaveText(names[0])
  await page.getByRole('button', { name: 'Name', exact: true }).click()
  await expect(firstCells(page).first()).toHaveText(names[names.length - 1])

  // T4: edit, with an organization from the picker.
  await search(page, 'Quinn')
  await page.getByRole('button', { name: 'Edit Quinn Harper' }).click()
  const edit = page.getByRole('dialog', { name: 'Edit contact' })
  await pick(edit, page, /Organization/, 'Halcyon Labs')
  await edit.getByRole('radiogroup', { name: 'Status' }).getByText('Qualified').click()
  await edit.getByRole('button', { name: 'Save contact' }).click()
  await expect(row(page, 'Quinn Harper')).toContainText('Halcyon Labs')
  await expect(row(page, 'Quinn Harper')).toContainText('Qualified')
  await page.reload()
  await search(page, 'Quinn')
  await expect(row(page, 'Quinn Harper')).toContainText('Halcyon Labs')

  // T5: delete.
  await page.getByRole('button', { name: 'Delete Quinn Harper' }).click()
  await expect(page.getByRole('alertdialog')).toContainText('Delete Quinn Harper?')
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete contact' }).click()
  await expect(page.getByText('No contacts match "Quinn".')).toBeVisible()
  await page.reload()
  await expect(page.getByText('1 to 25 of 60')).toBeVisible()
})

test('the contact page shows their organization, deals and timeline (C4, C5)', async ({ page }) => {
  const deals = await api<{ contact_id: number | null; name: string }[]>(page, '/deals')
  const contactId = deals.find((d) => d.contact_id !== null)!.contact_id!
  const contact = await api<Contact & { deals: { name: string }[] }>(page, `/contacts/${contactId}`)
  const timeline = await api<unknown[]>(page, `/contacts/${contactId}/timeline`)

  await page.goto('/contacts')
  await search(page, contact.name)
  await page.getByRole('link', { name: contact.name }).click()
  await expect(page).toHaveURL(`/contacts/${contactId}`)
  await expect(page.getByRole('heading', { level: 1, name: contact.name })).toBeVisible()
  await expect(
    page.getByRole('main').getByRole('link', { name: contact.organization_name! }).first(),
  ).toBeVisible()
  const dealsPanel = page.locator('section', { has: page.getByRole('heading', { name: 'Deals' }) })
  for (const deal of contact.deals) {
    await expect(dealsPanel.getByRole('link', { name: deal.name })).toBeVisible()
  }
  await expect(page.getByTestId('timeline-entry')).toHaveCount(timeline.length)
})

test('a contact with no organization says so', async ({ page }) => {
  const contacts = await api<Contact[]>(page, '/contacts')
  const solo = contacts.find((c) => c.organization_id === null)!
  await page.goto(`/contacts/${solo.id}`)
  await expect(page.getByRole('heading', { level: 1, name: solo.name })).toBeVisible()
  await expect(page.getByText('No organization').first()).toBeVisible()
})
