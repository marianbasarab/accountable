import type { Page } from '@playwright/test'
import { expect, JO, SAM, test } from './fixtures'
import { api, drag, pick, type Contact, type Deal, type Org } from './helpers'

const TODAY = 'Jun 15, 2026'

/** A record page's details end with who added it and, once changed, who last changed it (AU8). */
async function expectAuthors(page: Page, addedBy: string, changedBy: string | null) {
  await expect(author(page, 'Added by')).toContainText(addedBy)
  if (changedBy === null)
    await expect(page.locator('dt', { hasText: 'Last changed by' })).toHaveCount(0)
  else await expect(author(page, 'Last changed by')).toContainText(changedBy)
}

/** The name and date after "Added by" or "Last changed by" in a record's details. */
const author = (page: Page, label: string) =>
  page.locator('dt', { hasText: label }).locator('xpath=following-sibling::dd[1]')

const card = (page: Page, id: number) =>
  page.locator(`[data-testid="deal-card"][data-deal-id="${id}"]`)

test('records show who added them and who last changed them, with both people (AU8, AU9)', async ({
  page,
  jo,
}) => {
  // Sam adds an organization, a contact and a deal.
  await page.goto('/organizations')
  await page.getByRole('button', { name: 'Add organization' }).click()
  const addOrg = page.getByRole('dialog', { name: 'Add organization' })
  await addOrg.getByLabel('Name').fill('Zephyr Robotics')
  await addOrg.getByRole('button', { name: 'Save organization' }).click()
  await expect(addOrg).toBeHidden()
  const org = (await api<Org[]>(page, '/organizations')).find((o) => o.name === 'Zephyr Robotics')!
  await page.goto(`/organizations/${org.id}`)
  await expectAuthors(page, SAM.name, null)
  await expect(author(page, 'Added by')).toContainText(TODAY)

  await page.goto('/contacts')
  await page.getByRole('button', { name: 'Add contact' }).click()
  const addContact = page.getByRole('dialog', { name: 'Add contact' })
  await addContact.getByLabel('Name').fill('Quinn Harper')
  await addContact.getByLabel(/Email/).fill('quinn@harper.example')
  await pick(addContact, page, /Organization/, 'Zephyr Robotics')
  await addContact.getByRole('button', { name: 'Save contact' }).click()
  await expect(addContact).toBeHidden()
  const contact = (await api<Contact[]>(page, '/contacts')).find((c) => c.name === 'Quinn Harper')!
  await page.goto(`/contacts/${contact.id}`)
  await expectAuthors(page, SAM.name, null)

  await page.getByRole('banner').getByRole('button', { name: 'Add deal' }).click()
  const addDeal = page.getByRole('dialog', { name: 'Add deal' })
  await addDeal.getByLabel('Name').fill('Warehouse robots')
  await addDeal.getByLabel('Value in dollars').fill('64000')
  await pick(addDeal, page, 'Organization', 'Zephyr Robotics')
  await addDeal.getByLabel('Stage').selectOption('new')
  await addDeal.getByRole('button', { name: 'Save deal' }).click()
  await expect(addDeal).toBeHidden()
  const deal = (await api<Deal[]>(page, '/deals')).find((d) => d.name === 'Warehouse robots')!

  // Sam logs an activity on it, and its timeline entry names Sam.
  await page.goto(`/deals/${deal.id}`)
  await expectAuthors(page, SAM.name, null)
  await page.getByRole('button', { name: 'Log activity' }).click()
  const log = page.getByRole('dialog', { name: 'Log activity' })
  await log.getByLabel('Description').fill('Walked the warehouse floor')
  await log.getByRole('button', { name: 'Save activity' }).click()
  await expect(log).toBeHidden()
  const entry = page.getByTestId('timeline-entry').filter({ hasText: 'Walked the warehouse floor' })
  await expect(entry).toContainText(new RegExp(`${TODAY}, 12:00 PM\\s*·\\s*${SAM.name}`))

  // Jo edits the deal and moves it on the board, past a sample deal in the new column.
  const qualified = (await api<Deal[]>(jo, '/deals'))
    .filter((d) => d.stage === 'qualified')
    .sort((a, b) => a.position - b.position)
  await jo.goto(`/deals/${deal.id}`)
  await jo.getByRole('button', { name: 'Edit deal' }).click()
  const edit = jo.getByRole('dialog', { name: 'Edit deal' })
  await edit.getByLabel('Value in dollars').fill('72000')
  await edit.getByRole('button', { name: 'Save deal' }).click()
  await expect(edit).toBeHidden()
  await expectAuthors(jo, SAM.name, JO.name)

  await jo.goto('/pipeline')
  await drag(jo, card(jo, deal.id), jo.getByTestId('cards-qualified'), 'top')
  await expect(jo.getByTestId('column-qualified').getByTestId('deal-card').first()).toHaveAttribute(
    'data-deal-id',
    String(deal.id),
  )
  await expect.poll(async () => (await api<Deal>(jo, `/deals/${deal.id}`)).stage).toBe('qualified')

  // Sam sees both names on a reload; the move's timeline entry names Jo.
  await page.reload()
  await expectAuthors(page, SAM.name, JO.name)
  await expect(
    page.getByTestId('timeline-entry').filter({ hasText: 'Moved from New to Qualified' }),
  ).toContainText(JO.name)
  await expect(entry).toContainText(SAM.name)

  // The sample deal renumbered in that column isn't changed by the move (decision 17).
  await page.goto(`/deals/${qualified[0].id}`)
  await expect(page.getByRole('heading', { level: 1, name: qualified[0].name })).toBeVisible()
  await expectAuthors(page, 'Sample data', null)

  // The dashboard's recent activity names who added each entry.
  await page.goto('/')
  const recent = page.getByTestId('recent')
  await expect(
    recent.getByRole('listitem').filter({ hasText: 'Walked the warehouse floor' }),
  ).toContainText(SAM.name)
  await expect(
    recent.getByRole('listitem').filter({ hasText: 'Sample data' }).first(),
  ).toBeVisible()
})

test('sample records and their timelines show "Sample data" (AU8)', async ({ page }) => {
  const org = (await api<Org[]>(page, '/organizations'))[0]
  await page.goto(`/organizations/${org.id}`)
  await expect(page.getByRole('heading', { level: 1, name: org.name })).toBeVisible()
  await expectAuthors(page, 'Sample data', null)

  const contact = (await api<Contact[]>(page, '/contacts'))[0]
  await page.goto(`/contacts/${contact.id}`)
  await expectAuthors(page, 'Sample data', null)

  const deal = (await api<Deal[]>(page, '/deals')).find((d) => d.stage === 'negotiation')!
  await page.goto(`/deals/${deal.id}`)
  await expectAuthors(page, 'Sample data', null)
  const entries = page.getByTestId('timeline-entry')
  await expect(entries.first()).toBeVisible()
  for (const each of await entries.all()) await expect(each).toContainText(/·\s*Sample data/)
})
