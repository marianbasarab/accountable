import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { useDarkMode } from './helpers'

// Screenshots at 1440px of the dashboard and pipeline in both modes, for comparing with
// docs/mockups/mockup-b.png and reviewing dark mode by eye. They never fail on differences;
// they land in test-results/mockup/.

test.use({ viewport: { width: 1440, height: 900 } })

async function dashboard(page: Page, file: string) {
  await page.goto('/')
  await expect(page.getByTestId('revenue-chart').locator('.recharts-area-curve')).toBeVisible()
  await page.screenshot({ path: `test-results/mockup/${file}`, fullPage: true })
}

async function pipeline(page: Page, file: string) {
  await page.goto('/pipeline')
  await expect(page.getByTestId('deal-card').first()).toBeVisible()
  await page.screenshot({ path: `test-results/mockup/${file}` })
}

test('dashboard screenshot', async ({ page }) => {
  await dashboard(page, 'dashboard.png')
})

test('pipeline screenshot', async ({ page }) => {
  await pipeline(page, 'pipeline.png')
})

test.describe('dark mode', () => {
  test.beforeEach(async ({ page }) => {
    await useDarkMode(page)
  })

  test('dashboard screenshot', async ({ page }) => {
    await dashboard(page, 'dashboard-dark.png')
  })

  test('pipeline screenshot', async ({ page }) => {
    await pipeline(page, 'pipeline-dark.png')
  })
})
