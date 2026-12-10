import { expect, test } from './fixtures'
import { expectSignInScreen } from './helpers'

const SECTIONS = [
  { name: 'Dashboard', path: '/' },
  { name: 'Organizations', path: '/organizations' },
  { name: 'Contacts', path: '/contacts' },
  { name: 'Deals', path: '/deals' },
  { name: 'Pipeline', path: '/pipeline' },
]

test('the app opens on the dashboard with sample data (G1)', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
  await expect(page.getByTestId('won-value')).toHaveText(/^\$\d{1,3}(,\d{3})+$/)
  await expect(
    page.getByRole('region', { name: 'Follow-ups' }).getByRole('listitem').first(),
  ).toBeVisible()
  await expect(page.getByTestId('recent').getByRole('listitem')).toHaveCount(10)
})

test('each section opens from the top bar with its link marked (G1)', async ({ page }) => {
  await page.goto('/')
  const nav = page.getByRole('navigation', { name: 'Sections' })
  await expect(nav.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')
  for (const section of SECTIONS) {
    await nav.getByRole('link', { name: section.name }).click()
    await expect(page).toHaveURL(section.path)
    await expect(page.getByRole('heading', { level: 1, name: section.name })).toBeVisible()
    await expect(nav.getByRole('link', { name: section.name })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1)
  }
})

test('"Add deal" in the top bar opens the deal form (G8)', async ({ page }) => {
  for (const section of SECTIONS) {
    await page.goto(section.path)
    await page.getByRole('banner').getByRole('button', { name: 'Add deal' }).click()
    const dialog = page.getByRole('dialog', { name: 'Add deal' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByLabel('Name')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
  }
})

test('an unknown address shows "Page not found"', async ({ page }) => {
  await page.goto('/no-such-page')
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  await page.getByRole('link', { name: 'Go to the dashboard', exact: true }).click()
  await expect(page).toHaveURL('/')
})

test.describe('signed out', () => {
  test.use({ signedOut: true })

  test('the sign-in screen loads with no console errors or warnings (G6, AU1)', async ({
    page,
  }) => {
    await page.goto('/')
    await expectSignInScreen(page)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })
})
