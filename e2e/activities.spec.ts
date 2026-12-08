import { expect, test } from './fixtures'
import { api, type Deal } from './helpers'

test('log a call with a follow-up on a deal; it shows on the deal, its main contact and the dashboard until done (DL6, A1, A3, A4, C5)', async ({
  page,
}) => {
  const deals = await api<Deal[]>(page, '/deals')
  const deal = deals.find(
    (d) => d.contact_id !== null && ['proposal', 'negotiation'].includes(d.stage),
  )!

  await page.goto(`/deals/${deal.id}`)
  await page.getByRole('button', { name: 'Log activity' }).click()
  const dialog = page.getByRole('dialog', { name: 'Log activity' })
  await expect(dialog.getByLabel('When')).toHaveValue('2026-06-15T12:00')
  await dialog.getByRole('button', { name: 'Save activity' }).click()
  await expect(dialog.getByText('Description is required')).toBeVisible()
  await dialog.getByRole('radiogroup', { name: 'Type' }).getByText('Call').click()
  await dialog.getByLabel('Description').fill('Agreed the rollout plan')
  await dialog.getByLabel(/Follow-up date/).fill('2026-06-16')
  await dialog.getByRole('button', { name: 'Save activity' }).click()
  await expect(dialog).toBeHidden()

  const first = page.getByTestId('timeline-entry').first()
  await expect(first).toContainText('Agreed the rollout plan')
  await expect(first).toContainText('Jun 15, 2026, 12:00 PM')
  await expect(first.getByTestId('follow-up')).toContainText('Jun 16, 2026')

  // The follow-up shows on the dashboard.
  await page.goto('/')
  const followUps = page.getByRole('region', { name: 'Follow-ups' })
  await expect(
    followUps.getByRole('listitem').filter({ hasText: 'Agreed the rollout plan' }),
  ).toContainText('Due tomorrow')
  await page.goto(`/deals/${deal.id}`)

  // On the main contact's timeline, newest first, with the deal it was logged on.
  await page.getByRole('main').getByRole('link', { name: deal.contact_name! }).first().click()
  await expect(page).toHaveURL(`/contacts/${deal.contact_id}`)
  const onContact = page.getByTestId('timeline-entry').first()
  await expect(onContact).toContainText('Agreed the rollout plan')
  await expect(onContact.getByRole('link', { name: deal.name })).toBeVisible()

  // A4: mark it done from the timeline; it shows struck through.
  await onContact.getByRole('checkbox').click()
  await expect(onContact.getByRole('checkbox')).toBeChecked()
  await expect(onContact.getByTestId('follow-up').locator('.line-through')).toBeVisible()
  await page.reload()
  await expect(page.getByTestId('timeline-entry').first().getByRole('checkbox')).toBeChecked()

  // Done, it leaves the dashboard.
  await page.goto('/')
  await expect(followUps.getByRole('listitem').first()).toBeVisible()
  await expect(followUps).not.toContainText('Agreed the rollout plan')
})

test('log a note on a contact, edit it and delete it (C6, A2)', async ({ page }) => {
  const contacts = await api<{ id: number; name: string }[]>(page, '/contacts')
  const contact = contacts[3]
  await page.goto(`/contacts/${contact.id}`)
  await page.getByRole('button', { name: 'Log activity' }).click()
  const dialog = page.getByRole('dialog', { name: 'Log activity' })
  await dialog.getByText('Note', { exact: true }).click()
  await dialog.getByLabel('Description').fill('Prefers calls in the morning')
  await dialog.getByRole('button', { name: 'Save activity' }).click()
  const first = page.getByTestId('timeline-entry').first()
  await expect(first).toContainText('Prefers calls in the morning')
  await expect(first.getByText('Note', { exact: true })).toBeAttached()

  await first.getByRole('button', { name: /Edit/ }).click()
  const edit = page.getByRole('dialog', { name: 'Edit activity' })
  await expect(edit.getByLabel('Description')).toHaveValue('Prefers calls in the morning')
  await edit.getByLabel('Description').fill('Prefers calls before 10 AM')
  await edit.getByRole('button', { name: 'Save activity' }).click()
  await expect(page.getByTestId('timeline-entry').first()).toContainText(
    'Prefers calls before 10 AM',
  )
  await page.reload()
  await expect(page.getByTestId('timeline-entry').first()).toContainText(
    'Prefers calls before 10 AM',
  )

  await page
    .getByTestId('timeline-entry')
    .first()
    .getByRole('button', { name: /Delete/ })
    .click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete activity' }).click()
  await expect(page.getByText('Prefers calls before 10 AM')).toHaveCount(0)
})

test('stage-change entries have no edit or delete (A5)', async ({ page }) => {
  const deals = await api<Deal[]>(page, '/deals')
  const deal = deals.find((d) => d.stage === 'negotiation')!
  await page.goto(`/deals/${deal.id}`)
  const system = page.locator('[data-testid="timeline-entry"][data-system]')
  await expect(system.filter({ hasText: 'Moved from Proposal to Negotiation' })).toBeVisible()
  for (const entry of await system.all()) {
    await expect(entry.getByRole('button')).toHaveCount(0)
  }
})
