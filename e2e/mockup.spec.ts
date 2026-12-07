import { expect, test } from './fixtures'

// Screenshots at 1440px for comparing with docs/mockups/mockup-b.png by eye (phase 7).
// They never fail on differences; they land in test-results/mockup/.

test.use({ viewport: { width: 1440, height: 900 } })

test('dashboard screenshot', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('revenue-chart').locator('.recharts-area-curve')).toBeVisible()
  await page.screenshot({ path: 'test-results/mockup/dashboard.png', fullPage: true })
})

test('pipeline screenshot', async ({ page }) => {
  await page.goto('/pipeline')
  await expect(page.getByTestId('deal-card').first()).toBeVisible()
  await page.screenshot({ path: 'test-results/mockup/pipeline.png' })
})
