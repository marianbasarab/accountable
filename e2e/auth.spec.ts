import { readFileSync } from 'node:fs'
import { API_URL, LOCAL_PASSWORD } from '../playwright.config'
import {
  expect,
  JO,
  SAM,
  SESSION_KEY,
  signIn,
  storedSession,
  test,
  watch,
  type Session,
} from './fixtures'
import { api, expectSignInScreen, signInWith, type Deal } from './helpers'

const ROUTES = [
  '/',
  '/organizations',
  '/organizations/1',
  '/contacts',
  '/contacts/1',
  '/deals',
  '/deals/1',
  '/pipeline',
  '/no-such-page',
]

const SIGN_IN = 'Sign in to continue.'
const NO_MATCH = "That email and password don't match an account."
const ENDED = 'Your session has ended. Sign in again.'

// Routes that need no token: health and config (AU6), and signing in itself (decision 15).
const PUBLIC = ['/api/health', '/api/config', '/api/local/sign-in']

/** Every route and method in the API's OpenAPI document, with 1 for each id. */
function apiRoutes(): { method: string; path: string }[] {
  const document = JSON.parse(readFileSync('frontend/src/api/openapi.json', 'utf8')) as {
    paths: Record<string, Record<string, unknown>>
  }
  return Object.entries(document.paths)
    .filter(([path]) => !PUBLIC.includes(path))
    .flatMap(([path, methods]) =>
      Object.keys(methods).map((method) => ({ method, path: path.replace(/\{\w+\}/g, '1') })),
    )
}

test.describe('signed out', () => {
  test.use({ signedOut: true })

  test('every route shows the sign-in screen and keeps its address (AU1)', async ({ page }) => {
    for (const route of ROUTES) {
      await page.goto(route)
      await expectSignInScreen(page)
      await expect(page).toHaveURL(route)
    }
  })

  test('the screen names the stand-in people and their password in local mode (AU2)', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(page.getByText(/sam@accountable\.test/)).toBeVisible()
    await expect(page.getByText(/jo@accountable\.test/)).toBeVisible()
    await expect(page.getByText(new RegExp(LOCAL_PASSWORD)).first()).toBeVisible()
    await expect(
      page.getByText('No account yet? Ask whoever runs Accountable for your team to add you.'),
    ).toBeVisible()
  })

  test('signing in from a deep link opens that page (AU1)', async ({ page, request }) => {
    const deal = (await (
      await request.get(`${API_URL}/api/deals/3`, {
        headers: { Authorization: `Bearer ${(await signIn(request, SAM.email)).access_token}` },
      })
    ).json()) as Deal

    await page.goto('/deals/3')
    await expectSignInScreen(page)
    await signInWith(page, SAM.email, LOCAL_PASSWORD)
    await expect(page.getByRole('heading', { level: 1, name: deal.name })).toBeVisible()
    await expect(page).toHaveURL('/deals/3')
    await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible()
  })

  test.describe('a wrong password', () => {
    // The browser logs the API's 400 answer itself.
    test.use({
      allowedConsole: [/Failed to load resource: the server responded with a status of 400/],
    })

    test('shows its message, and empty fields say what they need (AU2)', async ({ page }) => {
      await page.goto('/contacts')
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await expect(page.getByText('Email is required')).toBeVisible()
      await expect(page.getByText('Password is required')).toBeVisible()

      await signInWith(page, SAM.email, 'not-the-password')
      await expect(page.getByText(NO_MATCH)).toBeVisible()
      await expectSignInScreen(page)

      await signInWith(page, 'nobody@accountable.test', LOCAL_PASSWORD)
      await expect(page.getByText(NO_MATCH)).toBeVisible()

      await signInWith(page, JO.email, LOCAL_PASSWORD)
      await expect(page.getByRole('heading', { level: 1, name: 'Contacts' })).toBeVisible()
      await expect(page).toHaveURL('/contacts')
    })
  })
})

test('every API route but health and config refuses a request without a valid token (AU6)', async ({
  request,
}) => {
  const expired = (await (
    await request.post(`${API_URL}/api/test/expired-token`)
  ).json()) as Session
  const routes = apiRoutes()
  expect(routes.length).toBeGreaterThan(20)
  const tokens: [string, Record<string, string>][] = [
    ['no token', {}],
    ['a malformed token', { Authorization: 'Bearer not-a-token' }],
    ['an expired token', { Authorization: `Bearer ${expired.access_token}` }],
  ]
  for (const { method, path } of routes) {
    for (const [what, headers] of tokens) {
      const response = await request.fetch(`${API_URL}${path}`, {
        method,
        headers,
        data: ['post', 'patch'].includes(method) ? {} : undefined,
      })
      expect(response.status(), `${method.toUpperCase()} ${path} with ${what}`).toBe(401)
      expect(((await response.json()) as { detail: string }).detail).toBe(SIGN_IN)
    }
  }
  for (const path of ['/api/health', '/api/config']) {
    expect((await request.get(`${API_URL}${path}`)).ok(), path).toBeTruthy()
  }
})

test('the session survives a reload and a new tab (AU3)', async ({
  page,
  context,
  allowedConsole,
  consoleProblems,
}) => {
  await page.goto('/deals')
  await expect(page.getByRole('heading', { level: 1, name: 'Deals' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Deals' })).toBeVisible()

  const tab = await context.newPage()
  await watch(tab, allowedConsole, consoleProblems, 'second tab: ')
  await tab.goto('/organizations')
  await expect(tab.getByRole('heading', { level: 1, name: 'Organizations' })).toBeVisible()
  await expect(tab.getByRole('button', { name: 'Sign in', exact: true })).toHaveCount(0)
})

test('two tabs share the session after it is renewed (Risk 9)', async ({
  page,
  context,
  request,
  allowedConsole,
  consoleProblems,
}) => {
  const tab = await context.newPage()
  await watch(tab, allowedConsole, consoleProblems, 'second tab: ')
  await page.goto('/')
  await tab.goto('/pipeline')
  await expect(tab.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeVisible()
  const before = await page.evaluate((key) => localStorage.getItem(key), SESSION_KEY)

  // One tab renews the session: the stored token changes under both.
  let renewed = await signIn(request, SAM.email)
  while (storedSession(renewed) === before) {
    await new Promise((resolve) => setTimeout(resolve, 250))
    renewed = await signIn(request, SAM.email)
  }
  await page.evaluate(
    ([key, value]) => localStorage.setItem(key, value),
    [SESSION_KEY, storedSession(renewed)],
  )

  // Both tabs carry on signed in, and the other tab now sends the renewed token.
  const sent: string[] = []
  tab.on('request', (sentRequest) => {
    const header = sentRequest.headers()['authorization']
    if (header) sent.push(header)
  })
  await tab.reload()
  await expect(tab.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeVisible()
  await expect.poll(() => sent.length).toBeGreaterThan(0)
  expect(new Set(sent)).toEqual(new Set([`Bearer ${renewed.access_token}`]))
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
})

test.describe('a session that ends', () => {
  // The browser logs the API's 401 answer itself.
  test.use({
    allowedConsole: [/Failed to load resource: the server responded with a status of 401/],
  })

  test('brings back the sign-in screen with its message, and signing in returns to the page (AU4)', async ({
    page,
    request,
  }) => {
    const deals = await api<Deal[]>(page, '/deals')
    const deal = deals[4]
    await page.goto(`/deals/${deal.id}`)
    await expect(page.getByRole('heading', { level: 1, name: deal.name })).toBeVisible()

    // The token runs out: the next request is refused.
    const expired = (await (
      await request.post(`${API_URL}/api/test/expired-token`)
    ).json()) as Session
    await page.evaluate(
      ([key, value]) => localStorage.setItem(key, value),
      [SESSION_KEY, storedSession(expired)],
    )
    await page.reload()
    await expect(page.getByText(ENDED)).toBeVisible()
    await expectSignInScreen(page)
    await expect(page).toHaveURL(`/deals/${deal.id}`)

    await signInWith(page, SAM.email, LOCAL_PASSWORD)
    await expect(page.getByRole('heading', { level: 1, name: deal.name })).toBeVisible()
    await expect(page).toHaveURL(`/deals/${deal.id}`)
    await expect(page.getByText(ENDED)).toHaveCount(0)
  })
})
