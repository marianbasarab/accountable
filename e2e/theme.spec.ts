import type { Locator, Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { api, drag, search, useDarkMode, type Contact, type Deal, type Org } from './helpers'

// Dark mode (G9 to G11): the toggle, remembering the choice, the first frame, and every screen.

const LIGHT_PAGE = 'rgb(240, 244, 245)'
const DARK_PAGE = 'rgb(4, 35, 46)'
const BLACK = 'rgb(0, 0, 0)'
const RAISED = 'rgb(11, 46, 58)'
const PICKER = 'rgb(18, 49, 59)'
const DARK_INK = 'rgb(205, 216, 219)'
const SEA_GREEN = 'rgb(6, 214, 160)'
const MIDNIGHT = 'rgb(7, 59, 76)'
const WHITE = 'rgb(255, 255, 255)'

const toggle = (page: Page) => page.getByRole('banner').getByRole('button', { name: /^Switch to/ })
const html = (page: Page) => page.locator('html')

function background(page: Page, selector = 'html') {
  return page
    .locator(selector)
    .first()
    .evaluate((el) => getComputedStyle(el).backgroundColor)
}

function colors(locator: Locator) {
  return locator.evaluate((el) => {
    const style = getComputedStyle(el)
    return { background: style.backgroundColor, color: style.color }
  })
}

/** The page, a panel in the main area and the body ink are dark. */
async function expectDarkScreen(page: Page, path: string) {
  await page.goto(path)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  expect(await background(page), path).toBe(DARK_PAGE)
  expect(await background(page, 'main .panel'), path).toBe(BLACK)
  expect(await page.evaluate(() => getComputedStyle(document.body).color), path).toBe(DARK_INK)
}

test('a fresh browser opens in light mode (G10)', async ({ page }) => {
  await page.goto('/')
  await expect(html(page)).toHaveAttribute('data-theme', 'light')
  expect(await background(page)).toBe(LIGHT_PAGE)
  await expect(toggle(page)).toHaveAccessibleName('Switch to dark mode')
})

test('the toggle switches the whole app and is remembered after a reload (G9, G10)', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByTestId('revenue-chart')).toBeVisible()
  await toggle(page).click()
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')
  expect(await background(page)).toBe(DARK_PAGE)
  expect(await background(page, 'header.panel')).toBe(BLACK)
  await expect(toggle(page)).toHaveAccessibleName('Switch to light mode')

  await page.reload()
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')
  expect(await background(page)).toBe(DARK_PAGE)

  const nav = page.getByRole('navigation', { name: 'Sections' })
  for (const section of ['Organizations', 'Contacts', 'Deals', 'Pipeline', 'Dashboard']) {
    await nav.getByRole('link', { name: section }).click()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(html(page)).toHaveAttribute('data-theme', 'dark')
  }

  await toggle(page).click()
  await page.reload()
  await expect(html(page)).toHaveAttribute('data-theme', 'light')
  expect(await background(page)).toBe(LIGHT_PAGE)
})

test('the keyboard switches the mode with Enter and Space (G9)', async ({ page }) => {
  await page.goto('/')
  await toggle(page).focus()
  await page.keyboard.press('Enter')
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')
  await expect(toggle(page)).toBeFocused()
  await page.keyboard.press('Space')
  await expect(html(page)).toHaveAttribute('data-theme', 'light')
})

test('switching keeps the search, the rows and the scroll position (G9)', async ({ page }) => {
  await page.goto('/contacts')
  await search(page, 'a')
  const rows = page.locator('tbody tr')
  await expect(rows.first()).toBeVisible()
  const before = await rows.allInnerTexts()
  await page.mouse.wheel(0, 600)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  const scrolled = await page.evaluate(() => window.scrollY)

  // A plain click would scroll the top bar into view first; dispatching it measures the switch alone.
  await toggle(page).dispatchEvent('click')
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByRole('searchbox')).toHaveValue('a')
  expect(await rows.allInnerTexts()).toEqual(before)
  expect(await page.evaluate(() => window.scrollY)).toBe(scrolled)
})

test('the page draws dark from the first frame, before the app runs (G10)', async ({ page }) => {
  await useDarkMode(page)
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/src/main.tsx', async (route) => {
    await held
    await route.continue()
  })

  await page.goto('/', { waitUntil: 'commit' })
  await expect.poll(() => page.evaluate(() => document.styleSheets.length)).toBeGreaterThan(0)
  const firstFrame = await page.evaluate(() => ({
    theme: document.documentElement.dataset.theme,
    background: getComputedStyle(document.documentElement).backgroundColor,
    appRan: document.getElementById('root')!.childElementCount > 0,
  }))
  expect(firstFrame).toEqual({ theme: 'dark', background: DARK_PAGE, appRan: false })

  release()
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
})

test('unexpected storage opens in light mode with no error (G10)', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('accountable-theme', 'purple'))
  await page.goto('/')
  await expect(html(page)).toHaveAttribute('data-theme', 'light')
  expect(await background(page)).toBe(LIGHT_PAGE)
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
})

test.describe('dark mode on every screen (G11)', () => {
  test.beforeEach(async ({ page }) => {
    await useDarkMode(page)
  })

  test('the dashboard, each table, each record page, the pipeline and "Page not found"', async ({
    page,
  }) => {
    const org = (await api<Org[]>(page, '/organizations'))[0]
    const contact = (await api<Contact[]>(page, '/contacts'))[0]
    const deal = (await api<Deal[]>(page, '/deals'))[0]
    for (const path of [
      '/',
      '/organizations',
      '/contacts',
      '/deals',
      `/organizations/${org.id}`,
      `/contacts/${contact.id}`,
      `/deals/${deal.id}`,
      '/nowhere',
    ]) {
      await expectDarkScreen(page, path)
    }
    await page.goto('/pipeline')
    await expect(page.getByTestId('deal-card').first()).toBeVisible()
    expect(await background(page)).toBe(DARK_PAGE)
    expect(await background(page, '[data-testid="deal-card"]')).toBe(BLACK)
  })

  test('dialogs, tooltips and messages sit on the raised surface, and a picker above it', async ({
    page,
  }) => {
    const deal = (await api<Deal[]>(page, '/deals'))[0]
    await page.goto(`/deals/${deal.id}`)

    await page.getByRole('button', { name: 'Edit deal' }).click()
    const form = page.getByRole('dialog', { name: 'Edit deal' })
    expect((await colors(form)).background).toBe(RAISED)
    await form.getByRole('combobox', { name: 'Main contact' }).click()
    const picker = page.locator('[cmdk-root]').locator('..')
    await expect(picker).toBeVisible()
    // The picker opens over the dialog, so it sits a step above it.
    expect((await colors(picker)).background).toBe(PICKER)
    await page.keyboard.press('Escape')
    await expect(picker).toBeHidden()
    await form.getByRole('button', { name: 'Save deal' }).click()
    const message = page.locator('[data-sonner-toast]').filter({ hasText: 'Deal saved' })
    await expect(message).toBeVisible()
    expect(await colors(message)).toEqual({ background: RAISED, color: DARK_INK })

    await page.getByRole('button', { name: 'Delete deal' }).click()
    const confirm = page.getByRole('alertdialog')
    await expect(confirm).toBeVisible()
    expect((await colors(confirm)).background).toBe(RAISED)
    await confirm.getByRole('button', { name: 'Cancel' }).click()

    await page.goto('/')
    await page.getByTestId('stage-proposal').getByRole('button').hover()
    const tooltip = page.getByRole('tooltip')
    await expect(tooltip).toBeVisible()
    expect((await colors(tooltip)).background).toBe(RAISED)
  })

  test('the brand fills and the chart line stay the same', async ({ page }) => {
    await page.goto('/')
    const addDeal = page.getByRole('banner').getByRole('button', { name: 'Add deal' })
    expect(await colors(addDeal)).toEqual({ background: SEA_GREEN, color: MIDNIGHT })
    const open = page.getByRole('navigation', { name: 'Sections' }).getByRole('link', {
      name: 'Dashboard',
    })
    expect(await colors(open)).toEqual({ background: MIDNIGHT, color: WHITE })
    const line = page.getByTestId('revenue-chart').locator('.recharts-area-curve')
    await expect(line).toBeVisible()
    expect(await line.evaluate((el) => getComputedStyle(el).stroke)).toBe(SEA_GREEN)
  })

  test('a card dragged on the board moves and saves, carried on the raised surface (P3)', async ({
    page,
  }) => {
    await page.goto('/pipeline')
    const proposal = page.getByTestId('column-proposal')
    const moving = proposal.getByTestId('deal-card').first()
    const id = await moving.getAttribute('data-deal-id')
    await drag(page, moving, page.getByTestId('column-negotiation'), 'middle', async () => {
      const carried = page.getByTestId('deal-card-overlay')
      await expect(carried).toBeVisible()
      expect((await colors(carried)).background).toBe(RAISED)
    })
    const moved = page.locator(`[data-testid="column-negotiation"] [data-deal-id="${id}"]`)
    await expect(moved).toBeVisible()
    await page.reload()
    await expect(moved).toBeVisible()
  })
})
