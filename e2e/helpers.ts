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
