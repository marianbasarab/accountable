import {
  test as base,
  expect,
  type APIRequestContext,
  type BrowserContext,
  type Page,
} from '@playwright/test'
import { API_URL, E2E_TODAY, LOCAL_PASSWORD } from '../playwright.config'
import { rememberToken } from './helpers'

export { expect }

export const SAM = { name: 'Sam Rivera', email: 'sam@accountable.test' }
export const JO = { name: 'Jo Chen', email: 'jo@accountable.test' }

/** Where the app keeps the session in local mode, and its shape (the plan's session contract). */
export const SESSION_KEY = 'accountable-session'
export type Session = {
  access_token: string
  expires_at: number
  user: { id: string; name: string | null; email: string }
}

/** Signs a stand-in person in through the API, as the sign-in screen does in local mode. */
export async function signIn(request: APIRequestContext, email: string): Promise<Session> {
  const response = await request.post(`${API_URL}/api/local/sign-in`, {
    data: { email, password: LOCAL_PASSWORD },
  })
  expect(response.ok(), `sign in as ${email}`).toBeTruthy()
  return (await response.json()) as Session
}

/** The value the app keeps under `accountable-session` for this session. */
export function storedSession(session: Pick<Session, 'access_token' | 'expires_at'>) {
  return JSON.stringify({
    mode: 'local',
    access_token: session.access_token,
    expires_at: session.expires_at,
  })
}

/** Pages in this browser open signed in. The script writes the session only on the browser's
 * first page load, so signing out, or a session a test puts in storage, isn't undone by a reload. */
async function startSignedIn(context: BrowserContext, session: Session) {
  rememberToken(context, session.access_token)
  await context.addInitScript(
    ({ key, value }) => {
      if (localStorage.getItem('accountable-e2e-started') !== null) return
      localStorage.setItem('accountable-e2e-started', '1')
      localStorage.setItem(key, value)
    },
    { key: SESSION_KEY, value: storedSession(session) },
  )
}

/** Fixes the browser's clock to the backend's today, and collects console errors and warnings. */
export async function watch(page: Page, allowedConsole: RegExp[], problems: string[], who = '') {
  await page.clock.setFixedTime(new Date(`${E2E_TODAY}T12:00:00`))
  page.on('console', (message) => {
    if (message.type() !== 'error' && message.type() !== 'warning') return
    const text = `${who}${message.type()}: ${message.text()}`
    if (!allowedConsole.some((pattern) => pattern.test(text))) problems.push(text)
  })
  page.on('pageerror', (error) => problems.push(`${who}page error: ${error.message}`))
}

type Options = {
  /** Console messages a test expects, such as the browser's own 404 line for a deleted record. */
  allowedConsole: RegExp[]
  /** Leaves the browser signed out, for the sign-in screen. */
  signedOut: boolean
}

type Fixtures = {
  consoleProblems: string[]
  /** A second page, in a browser of its own, signed in as Jo Chen. */
  jo: Page
}

/** Resets the sample data before each test, signs in as Sam Rivera unless `signedOut`, fixes the
 * browser's clock to the backend's today, and fails the test on any console error or warning (G6). */
export const test = base.extend<Options & Fixtures>({
  allowedConsole: [[], { option: true }],
  signedOut: [false, { option: true }],
  consoleProblems: [
    async ({ page, context, request, allowedConsole, signedOut }, use) => {
      const reset = await request.post(`${API_URL}/api/test/reset`)
      expect(reset.ok(), 'reset the test data').toBeTruthy()
      if (!signedOut) await startSignedIn(context, await signIn(request, SAM.email))

      const problems: string[] = []
      await watch(page, allowedConsole, problems)

      await use(problems)

      expect(problems, 'console errors or warnings').toEqual([])
    },
    { auto: true },
  ],
  jo: async ({ browser, baseURL, viewport, request, allowedConsole, consoleProblems }, use) => {
    const context = await browser.newContext({ baseURL, viewport })
    await startSignedIn(context, await signIn(request, JO.email))
    const page = await context.newPage()
    await watch(page, allowedConsole, consoleProblems, 'Jo: ')
    await use(page)
    await context.close()
  },
})
