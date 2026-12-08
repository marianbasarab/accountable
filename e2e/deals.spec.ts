import { expect, test } from './fixtures'
import { api, firstCells, pick, row, search, type Deal } from './helpers'

test('add a deal; an organization is required; the stage fills the probability', async ({
  page,
}) => {
  await page.goto('/deals')
  await expect(page.getByText('1 to 25 of 50')).toBeVisible()
  await page.getByRole('main').getByRole('button', { name: 'Add deal' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add deal' })
  await dialog.getByLabel('Name').fill('Warehouse robots')
  await dialog.getByLabel('Value in dollars').fill('64000')

  // DL2: refused without an organization, with a message.
  await dialog.getByRole('button', { name: 'Save deal' }).click()
  await expect(dialog.getByText('Organization is required')).toBeVisible()
  await expect(dialog).toBeVisible()

  await pick(dialog, page, 'Organization', 'Tidewater Supply')
  // DL3: the stage fills its usual probability, which can then be changed.
  await dialog.getByLabel('Stage').selectOption('proposal')
  await expect(dialog.getByLabel('Probability (%)')).toHaveValue('50')
  await dialog.getByLabel('Stage').selectOption('negotiation')
  await expect(dialog.getByLabel('Probability (%)')).toHaveValue('75')
  await dialog.getByLabel('Probability (%)').fill('70')
  await dialog.getByRole('button', { name: 'Save deal' }).click()
  await expect(dialog).toBeHidden()

  const added = row(page, 'Warehouse robots')
  await expect(added).toContainText('Tidewater Supply')
  await expect(added).toContainText('Negotiation')
  await expect(added).toContainText('$64,000')
  await expect(added).toContainText('70%')
  await expect(added).toContainText('$44,800')
  await page.reload()
  await search(page, 'warehouse robots')
  await expect(row(page, 'Warehouse robots')).toContainText('70%')
})

test('late deals show the chip, and the deal page shows days late (DL4, DL5, DL7)', async ({
  page,
}) => {
  const deals = await api<Deal[]>(page, '/deals')
  const late = deals.find((d) => d.is_late)!
  const open = deals.find(
    (d) => !d.is_late && ['new', 'qualified', 'proposal', 'negotiation'].includes(d.stage),
  )!
  const won = deals.find((d) => d.stage === 'won')!

  await page.goto('/deals')
  await search(page, late.name)
  await expect(row(page, late.name).getByText('Late', { exact: true })).toBeVisible()
  await search(page, open.name)
  await expect(row(page, open.name).getByText('Late', { exact: true })).toHaveCount(0)

  await page.goto(`/deals/${late.id}`)
  await expect(
    page.getByText(`Late by ${late.days_late} day${late.days_late === 1 ? '' : 's'}`),
  ).toBeVisible()
  await expect(page.getByText('Expected close')).toBeVisible()

  await page.goto(`/deals/${won.id}`)
  await expect(page.getByRole('heading', { level: 1, name: won.name })).toBeVisible()
  await expect(page.getByText('Closed', { exact: true })).toBeVisible()
  await expect(page.getByText('Expected close')).toHaveCount(0)
})

test('search, sort, page, edit and delete deals', async ({ page }) => {
  const deals = await api<Deal[]>(page, '/deals')
  const target = deals.find((d) => d.stage === 'qualified')!
  const biggest = [...deals].sort((a, b) => b.value - a.value)[0]

  await page.goto('/deals')
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.getByText('26 to 50 of 50')).toBeVisible()

  // Sort by value: ascending first, then descending.
  await page.getByRole('button', { name: 'Value', exact: true }).click()
  await expect(page.getByText('1 to 25 of 50')).toBeVisible()
  await page.getByRole('button', { name: 'Value', exact: true }).click()
  await expect(firstCells(page).first()).toHaveText(biggest.name)

  // Search matches the organization column too.
  await search(page, target.organization_name.toUpperCase())
  await expect(row(page, target.name)).toBeVisible()

  await search(page, target.name)
  await page.getByRole('button', { name: `Edit ${target.name}` }).click()
  const edit = page.getByRole('dialog', { name: 'Edit deal' })
  await edit.getByLabel('Value in dollars').fill('12345')
  await edit.getByRole('button', { name: 'Save deal' }).click()
  await expect(edit).toBeHidden()
  await expect(row(page, target.name)).toContainText('$12,345')
  await expect(row(page, target.name)).toContainText('Qualified')

  await page.getByRole('button', { name: `Delete ${target.name}` }).click()
  await expect(page.getByRole('alertdialog')).toContainText(
    `Delete ${target.name}? This also deletes its`,
  )
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete deal' }).click()
  await expect(page.getByText(`No deals match "${target.name}".`)).toBeVisible()
  await page.reload()
  await expect(page.getByText('1 to 25 of 49')).toBeVisible()
})

test('a deal added from the top bar on the Deals table shows on the page it lands on (T8)', async ({
  page,
}) => {
  await page.goto('/deals')
  await page.getByRole('columnheader', { name: 'Name' }).getByRole('button').click()
  await expect(page.getByText('1 to 25 of 50')).toBeVisible()
  await page.getByRole('banner').getByRole('button', { name: 'Add deal' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add deal' })
  await dialog.getByLabel('Name').fill('Zzz last by name')
  await dialog.getByLabel('Value in dollars').fill('5000')
  await pick(dialog, page, 'Organization', 'Tidewater Supply')
  await dialog.getByRole('button', { name: 'Save deal' }).click()
  await expect(dialog).toBeHidden()
  // Sorted by name, it lands last, alone on the third page, and the table goes there.
  await expect(page.getByText('51 to 51 of 51')).toBeVisible()
  await expect(row(page, 'Zzz last by name')).toBeVisible()
})
