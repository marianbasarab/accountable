import { expect, test } from './fixtures'
import { api, row, search, type Contact, type Deal, type Org, type Preview } from './helpers'

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`
}

test('deleting an organization shows the counts, deletes its deals and keeps its contacts (T5, D1)', async ({
  page,
}) => {
  const orgs = await api<Org[]>(page, '/organizations')
  const org = orgs.find((o) => o.contact_count >= 2 && o.open_deal_count >= 1)!
  const detail = await api<{ contacts: Contact[]; deals: Deal[] }>(page, `/organizations/${org.id}`)
  const preview = await api<Preview>(page, `/organizations/${org.id}/delete-preview`)

  await page.goto('/organizations')
  await search(page, org.name)
  await page.getByRole('button', { name: `Delete ${org.name}` }).click()
  const confirm = page.getByRole('alertdialog')
  await expect(confirm).toContainText(
    `Delete ${org.name}? This also deletes its ${plural(preview.deals, 'deal')} and their ${plural(preview.activities, 'activity', 'activities')}. ` +
      `Its ${plural(preview.contacts, 'contact')} stay, with no organization.`,
  )
  await confirm.getByRole('button', { name: 'Delete organization' }).click()
  await expect(page.getByText(`No organizations match "${org.name}".`)).toBeVisible()

  await page.goto('/deals')
  for (const deal of detail.deals) {
    await search(page, deal.name)
    await expect(row(page, deal.organization_name)).toHaveCount(0)
  }
  await page.goto('/contacts')
  for (const contact of detail.contacts) {
    await search(page, contact.name)
    await expect(row(page, contact.name)).toContainText('No organization')
  }
})

test('deleting a contact leaves their deals with no main contact (D2)', async ({ page }) => {
  const deals = await api<Deal[]>(page, '/deals')
  const deal = deals.find((d) => d.contact_id !== null)!
  const preview = await api<Preview>(page, `/contacts/${deal.contact_id}/delete-preview`)

  await page.goto(`/contacts/${deal.contact_id}`)
  await page.getByRole('button', { name: 'Delete contact' }).click()
  const confirm = page.getByRole('alertdialog')
  await expect(confirm).toContainText(`Delete ${deal.contact_name}?`)
  await expect(confirm).toContainText(`Their ${plural(preview.deals, 'deal')}`)
  await confirm.getByRole('button', { name: 'Delete contact' }).click()
  // D5: back to the table.
  await expect(page).toHaveURL('/contacts')

  await page.goto(`/deals/${deal.id}`)
  await expect(page.getByRole('heading', { level: 1, name: deal.name })).toBeVisible()
  await expect(page.getByText('No main contact')).toBeVisible()
})

test.describe('a deleted deal', () => {
  // Opening the old address asks the API for the deal, and Chrome logs the 404 answer itself.
  test.use({
    allowedConsole: [/Failed to load resource: the server responded with a status of 404/],
  })

  test('deleting a deal from its page goes back to the table, and its address shows "Page not found" (D3, D5)', async ({
    page,
  }) => {
    const deals = await api<Deal[]>(page, '/deals')
    const deal = deals[0]
    const preview = await api<Preview>(page, `/deals/${deal.id}/delete-preview`)

    await page.goto(`/deals/${deal.id}`)
    await page.getByRole('button', { name: 'Delete deal' }).click()
    await expect(page.getByRole('alertdialog')).toContainText(
      `Delete ${deal.name}? This also deletes its ${plural(preview.activities, 'activity', 'activities')}.`,
    )
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete deal' }).click()
    await expect(page).toHaveURL('/deals')
    await expect(page.getByText('1 to 25 of 49')).toBeVisible()

    await page.goto(`/deals/${deal.id}`)
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  })
})
