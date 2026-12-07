import { test as base, expect } from '@playwright/test'
import { API_URL, E2E_TODAY } from '../playwright.config'

export { expect }

type Options = {
  /** Console messages a test expects, such as the browser's own 404 line for a deleted record. */
  allowedConsole: RegExp[]
}

/** Resets the sample data before each test, fixes the browser's clock to the backend's today,
 * and fails the test on any console error or warning (G6). */
export const test = base.extend<Options & { consoleProblems: string[] }>({
  allowedConsole: [[], { option: true }],
  consoleProblems: [
    async ({ page, request, allowedConsole }, use) => {
      const reset = await request.post(`${API_URL}/api/test/reset`)
      expect(reset.ok(), 'reset the test data').toBeTruthy()

      await page.clock.setFixedTime(new Date(`${E2E_TODAY}T12:00:00`))

      const problems: string[] = []
      page.on('console', (message) => {
        if (message.type() !== 'error' && message.type() !== 'warning') return
        const text = `${message.type()}: ${message.text()}`
        if (!allowedConsole.some((pattern) => pattern.test(text))) problems.push(text)
      })
      page.on('pageerror', (error) => problems.push(`page error: ${error.message}`))

      await use(problems)

      expect(problems, 'console errors or warnings').toEqual([])
    },
    { auto: true },
  ],
})
