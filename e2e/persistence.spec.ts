import { spawn, type ChildProcess } from 'node:child_process'
import { E2E_DB, E2E_TODAY } from '../playwright.config'
import { expect, SAM, test } from './fixtures'
import { api, authorization, row, search, type Deal, type Org } from './helpers'

const RESTART_PORT = 8101
const RESTART_URL = `http://127.0.0.1:${RESTART_PORT}`

/** A fresh backend process on the same test database, as after stopping and starting the app. */
async function startBackend(): Promise<ChildProcess> {
  const server = spawn(
    'uv',
    ['run', 'uvicorn', 'backend.main:app', '--host', '127.0.0.1', '--port', String(RESTART_PORT)],
    {
      // Local mode, as for the backend Playwright starts, whatever settings the shell holds.
      env: {
        ...process.env,
        ACCOUNTABLE_DB: E2E_DB,
        ACCOUNTABLE_TEST: '1',
        ACCOUNTABLE_TODAY: E2E_TODAY,
      },
      stdio: 'ignore',
    },
  )
  for (let tries = 0; tries < 100; tries++) {
    try {
      if ((await fetch(`${RESTART_URL}/api/health`)).ok) return server
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
  server.kill()
  throw new Error(`The restarted backend didn't answer on port ${RESTART_PORT}`)
}

test('changes and the session survive a refresh and a backend restart, and the reset brings back the sample data (G2, AU3)', async ({
  page,
  request,
}) => {
  const deals = await api<Deal[]>(page, '/deals')
  const deal = deals.find((d) => d.stage === 'qualified')!

  // Add an organization and win a deal.
  await page.goto('/organizations')
  await page.getByRole('button', { name: 'Add organization' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add organization' })
  await dialog.getByLabel('Name').fill('Zephyr Robotics')
  await dialog.getByRole('button', { name: 'Save organization' }).click()
  await expect(dialog).toBeHidden()

  await page.goto(`/deals/${deal.id}`)
  await page.getByRole('button', { name: 'Edit deal' }).click()
  const edit = page.getByRole('dialog', { name: 'Edit deal' })
  await edit.getByLabel('Stage').selectOption('won')
  await edit.getByRole('button', { name: 'Save deal' }).click()
  await expect(edit).toBeHidden()

  // A refresh.
  await page.reload()
  await expect(page.getByRole('main').getByText('Won', { exact: true }).first()).toBeVisible()
  await page.goto('/organizations')
  await search(page, 'Zephyr')
  await expect(row(page, 'Zephyr Robotics')).toBeVisible()

  // A backend started afresh on the same database still has both, and takes the same session.
  const headers = authorization(page)
  const server = await startBackend()
  try {
    const me = await fetch(`${RESTART_URL}/api/me`, { headers })
    expect(me.ok, 'the session after a restart').toBeTruthy()
    expect(((await me.json()) as { name: string }).name).toBe(SAM.name)
    const orgs = (await (
      await fetch(`${RESTART_URL}/api/organizations`, { headers })
    ).json()) as Org[]
    expect(orgs.map((o) => o.name)).toContain('Zephyr Robotics')
    const restarted = (await (
      await fetch(`${RESTART_URL}/api/deals/${deal.id}`, { headers })
    ).json()) as Deal
    expect(restarted.stage).toBe('won')
    expect(restarted.close_date).toBe(E2E_TODAY)
  } finally {
    server.kill()
  }

  // Still signed in on a reload after the restart.
  await page.reload()
  await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible()

  // The reset brings back the sample data.
  expect((await request.post('http://127.0.0.1:8100/api/test/reset')).ok()).toBeTruthy()
  await page.reload()
  await expect(page.getByText('1 to 20 of 20')).toBeVisible()
  await search(page, 'Zephyr')
  await expect(page.getByText('No organizations match "Zephyr".')).toBeVisible()
  expect((await api<Deal>(page, `/deals/${deal.id}`)).stage).toBe('qualified')
})
