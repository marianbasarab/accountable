import { expect, test } from './fixtures'
import { api, bodyRows, firstCells, row, search, type Org } from './helpers'

test('add, find, sort, edit and delete an organization, surviving refreshes', async ({ page }) => {
  await page.goto('/organizations')
  await expect(page.getByText('1 to 20 of 20')).toBeVisible()

  // T3: Add opens the form in a dialog.
  await page.getByRole('button', { name: 'Add organization' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add organization' })
  await dialog.getByRole('button', { name: 'Save organization' }).click()
  await expect(dialog.getByText('Name is required')).toBeVisible()
  await dialog.getByLabel('Name').fill('Zephyr Robotics')
  await dialog.getByLabel(/Website/).fill('https://zephyr.example')
  await dialog.getByLabel(/Industry/).fill('Manufacturing')
  await dialog.getByLabel(/Notes/).fill('Met at the trade show.')
  await dialog.getByRole('button', { name: 'Save organization' }).click()
  await expect(dialog).toBeHidden()
  await expect(row(page, 'Zephyr Robotics')).toBeVisible()
  await expect(page.getByText('1 to 21 of 21')).toBeVisible()

  // T1: search as you type, case ignored, and the no-match line (T7).
  await search(page, 'zEpHyR')
  await expect(bodyRows(page)).toHaveCount(1)
  await search(page, 'logistics')
  await expect(bodyRows(page)).toHaveCount(3)
  await search(page, 'nothing like this')
  await expect(page.getByText('No organizations match "nothing like this".')).toBeVisible()
  await search(page, '')

  // T2: sort by name, then reverse it, then clear it.
  const nameHeading = page.getByRole('button', { name: 'Name', exact: true })
  await nameHeading.click()
  await expect(firstCells(page).first()).toHaveText('Bluefin Analytics')
  await nameHeading.click()
  await expect(firstCells(page).first()).toHaveText('Zephyr Robotics')
  await page.getByRole('button', { name: 'Open pipeline' }).click()
  await expect(firstCells(page).first()).not.toHaveText('Bluefin Analytics')

  // T4: edit it.
  await search(page, 'Zephyr')
  await page.getByRole('button', { name: 'Edit Zephyr Robotics' }).click()
  const edit = page.getByRole('dialog', { name: 'Edit organization' })
  await expect(edit.getByLabel('Name')).toHaveValue('Zephyr Robotics')
  await edit.getByLabel(/Industry/).fill('Robotics')
  await edit.getByRole('button', { name: 'Save organization' }).click()
  await expect(firstCells(page)).toHaveText(['Zephyr Robotics'])
  await expect(row(page, 'Zephyr Robotics').getByRole('cell').nth(1)).toHaveText('Robotics')

  // G2: still there after a refresh.
  await page.reload()
  await search(page, 'Zephyr')
  await expect(firstCells(page)).toHaveText(['Zephyr Robotics'])
  await expect(row(page, 'Zephyr Robotics').getByRole('cell').nth(1)).toHaveText('Robotics')

  // T5: delete after the confirmation.
  await page.getByRole('button', { name: 'Delete Zephyr Robotics' }).click()
  const confirm = page.getByRole('alertdialog')
  await expect(confirm).toContainText('Delete Zephyr Robotics?')
  await confirm.getByRole('button', { name: 'Cancel' }).click()
  await expect(row(page, 'Zephyr Robotics')).toBeVisible()
  await page.getByRole('button', { name: 'Delete Zephyr Robotics' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete organization' }).click()
  await expect(page.getByText('No organizations match "Zephyr".')).toBeVisible()
  await page.reload()
  await expect(page.getByText('1 to 20 of 20')).toBeVisible()
})

test('a row click opens the organization page with its contacts, deals and timeline (O3, O4, G7)', async ({
  page,
}) => {
  const orgs = await api<Org[]>(page, '/organizations')
  const org = orgs.find((o) => o.contact_count >= 2 && o.open_deal_count >= 1)!
  const detail = await api<{
    contacts: { name: string; id: number }[]
    deals: { name: string; id: number }[]
  }>(page, `/organizations/${org.id}`)
  const timeline = await api<{ id: number }[]>(page, `/organizations/${org.id}/timeline`)

  await page.goto('/organizations')
  await row(page, org.name).locator('td').nth(1).click()
  await expect(page).toHaveURL(`/organizations/${org.id}`)
  await expect(page.getByRole('heading', { level: 1, name: org.name })).toBeVisible()

  const contacts = page
    .getByRole('region', { name: 'Contacts' })
    .or(page.locator('section', { has: page.getByRole('heading', { name: 'Contacts' }) }))
  for (const contact of detail.contacts) {
    await expect(contacts.getByRole('link', { name: contact.name })).toBeVisible()
  }
  const deals = page.locator('section', { has: page.getByRole('heading', { name: 'Deals' }) })
  for (const deal of detail.deals) {
    await expect(deals.getByRole('link', { name: deal.name })).toBeVisible()
  }
  await expect(page.getByTestId('timeline-entry')).toHaveCount(timeline.length)

  // Names link to their records.
  await contacts.getByRole('link', { name: detail.contacts[0].name }).click()
  await expect(page).toHaveURL(`/contacts/${detail.contacts[0].id}`)
  await page.goBack()
  await deals.getByRole('link', { name: detail.deals[0].name }).click()
  await expect(page).toHaveURL(`/deals/${detail.deals[0].id}`)
})
