import { expect, type Locator, type Page } from '@playwright/test'
import { API_URL } from '../playwright.config'

export type Org = { id: number; name: string; contact_count: number; open_deal_count: number }
export type Contact = {
  id: number
  name: string
  status: string
  organization_id: number | null
  organization_name: string | null
}
export type Deal = {
  id: number
  name: string
  stage: string
  probability: number
  value: number
  organization_id: number
  organization_name: string
  contact_id: number | null
  contact_name: string | null
  is_late: boolean
  days_late: number
  close_date: string
  position: number
}
export type Preview = { name: string; deals: number; activities: number; contacts: number }

export async function api<T>(page: Page, path: string): Promise<T> {
  const response = await page.request.get(`${API_URL}/api${path}`)
  expect(response.ok(), `GET ${path}`).toBeTruthy()
  return (await response.json()) as T
}

/** Choose a record in a searchable picker. */
export async function pick(
  scope: Page | Locator,
  page: Page,
  label: string | RegExp,
  name: string,
) {
  await scope.getByRole('combobox', { name: label }).click()
  const search = page.getByRole('combobox', { name: /^Search / })
  await search.fill(name)
  await page
    .getByRole('option', { name: new RegExp(`^${escape(name)}`) })
    .first()
    .click()
}

export function escape(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function row(page: Page, text: string) {
  return page.getByRole('row').filter({ hasText: text })
}

export function bodyRows(page: Page) {
  return page.locator('tbody tr')
}

export async function search(page: Page, text: string) {
  await page.getByRole('searchbox').fill(text)
}

export function firstCells(page: Page) {
  return page.locator('tbody tr td:first-child')
}

/** Starts the browser in dark mode, as if it had been chosen on an earlier visit. A choice made
 * during the test is kept, since the init script runs again on every page load. */
export async function useDarkMode(page: Page) {
  await page.addInitScript(() => {
    if (localStorage.getItem('accountable-theme') === null) {
      localStorage.setItem('accountable-theme', 'dark')
    }
  })
}

/** Drag with real mouse steps: dnd-kit starts a drag only after the pointer moves. */
export async function drag(
  page: Page,
  source: Locator,
  target: Locator,
  where: 'top' | 'middle' | 'bottom' = 'middle',
  beforeDrop: () => Promise<void> = async () => {},
) {
  await source.scrollIntoViewIfNeeded()
  const from = (await source.boundingBox())!
  const to = (await target.boundingBox())!
  const startX = from.x + from.width / 2
  const startY = from.y + 20
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(startX + 4, startY + 8, { steps: 4 })
  const y =
    where === 'top' ? to.y + 6 : where === 'bottom' ? to.y + to.height - 6 : to.y + to.height / 2
  await page.mouse.move(to.x + to.width / 2, y, { steps: 18 })
  await page.mouse.move(to.x + to.width / 2, y + 1, { steps: 2 })
  await beforeDrop()
  await page.mouse.up()
}
