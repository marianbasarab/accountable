import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { api, type Deal } from './helpers'

type Dashboard = {
  today: string
  figures: {
    won_value: number
    won_count: number
    lost_count: number
    win_rate: number | null
    open_pipeline: number
    open_deal_count: number
    expected_revenue: number
  }
  months: { month: string; won_value: number; won_count: number }[]
  stages: { stage: string; value: number; count: number }[]
  funnel: { stage: string; value: number; share: number }[]
  follow_ups: { id: number; description: string }[]
  recent: { id: number; description: string; deal_id: number | null; contact_id: number | null }[]
}

const money = (n: number) => `$${n.toLocaleString('en-US')}`
const monthShort = (month: string) =>
  new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1).toLocaleString('en-US', {
    month: 'short',
  })

const followUps = (page: Page) => page.getByRole('region', { name: 'Follow-ups' })

test('the four figures match the sample data (DB1)', async ({ page }) => {
  const data = await api<Dashboard>(page, '/dashboard')
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
  await expect(page.getByText('Monday, June 15, 2026')).toBeVisible()
  await expect(page.getByTestId('won-value')).toHaveText(money(data.figures.won_value))
  await expect(page.getByTestId('won-count')).toHaveText(
    `${data.figures.won_count} deals won in the last 12 months`,
  )
  await expect(page.getByTestId('open-pipeline')).toContainText(money(data.figures.open_pipeline))
  await expect(page.getByTestId('open-pipeline')).toContainText(
    `${data.figures.open_deal_count} deals`,
  )
  await expect(page.getByTestId('expected-revenue')).toHaveText(
    money(data.figures.expected_revenue),
  )
  await expect(page.getByTestId('win-rate')).toContainText(`${data.figures.win_rate}%`)
  await expect(page.getByTestId('win-rate')).toContainText(
    `${data.figures.won_count} won, ${data.figures.lost_count} lost`,
  )
})

test('the charts, the pipeline bar and the funnel are drawn (DB2 to DB5)', async ({ page }) => {
  const data = await api<Dashboard>(page, '/dashboard')
  expect(data.months).toHaveLength(12)
  await page.goto('/')

  const labels = data.months.map((m) => monthShort(m.month))
  const revenue = page.getByTestId('revenue-chart')
  await expect(revenue.locator('.recharts-xAxis .recharts-cartesian-axis-tick')).toHaveCount(12)
  await expect(
    revenue.locator('.recharts-xAxis-tick-labels .recharts-cartesian-axis-tick-value'),
  ).toHaveText(labels)
  // The finished months are a solid line, the month in progress dashed.
  await expect(revenue.locator('.recharts-area-curve')).toHaveCount(1)
  await expect(revenue.locator('.recharts-line-curve[stroke-dasharray="5 5"]')).toHaveCount(1)

  const won = page.getByTestId('deals-won-chart')
  await expect(won.locator('.recharts-xAxis .recharts-cartesian-axis-tick')).toHaveCount(12)
  await expect(won.locator('.recharts-bar-rectangle path')).toHaveCount(
    data.months.filter((m) => m.won_count > 0).length,
  )

  const pipeline = page.getByRole('region', { name: 'Open pipeline' })
  await expect(pipeline).toContainText(
    `${money(data.figures.open_pipeline)} across ${data.figures.open_deal_count} deals`,
  )
  for (const stage of data.stages) {
    await expect(page.getByTestId(`segment-${stage.stage}`)).toHaveAttribute(
      'aria-label',
      new RegExp(`\\${money(stage.value)}$`),
    )
    await expect(page.getByTestId(`stage-${stage.stage}`)).toContainText(`${stage.count} deal`)
  }

  expect(data.funnel.map((f) => f.stage)).toEqual([
    'new',
    'qualified',
    'proposal',
    'negotiation',
    'won',
  ])
  for (const step of data.funnel)
    await expect(page.getByTestId(`funnel-${step.stage}`)).toContainText(`${step.share}%`)
  await expect(page.getByTestId('funnel-new')).toContainText('100%')
})

test('recent activity shows the 10 newest entries, linked to their records (DB7, G7)', async ({
  page,
}) => {
  const data = await api<Dashboard>(page, '/dashboard')
  await page.goto('/')
  const items = page.getByTestId('recent').getByRole('listitem')
  await expect(items).toHaveCount(10)
  for (const [i, entry] of data.recent.entries()) {
    await expect(items.nth(i)).toContainText(entry.description)
    const href = entry.deal_id ? `/deals/${entry.deal_id}` : `/contacts/${entry.contact_id}`
    await expect(items.nth(i).getByRole('link')).toHaveAttribute('href', href)
  }
  await items.first().getByRole('link').click()
  const first = data.recent[0]
  await expect(page).toHaveURL(
    first.deal_id ? `/deals/${first.deal_id}` : `/contacts/${first.contact_id}`,
  )
})

test('winning a deal and logging a follow-up change the dashboard; marking it done there removes it (DB8, DB6)', async ({
  page,
}) => {
  const before = await api<Dashboard>(page, '/dashboard')
  const deals = await api<Deal[]>(page, '/deals')
  const deal = deals.find((d) => d.stage === 'negotiation')!

  await page.goto(`/deals/${deal.id}`)
  await page.getByRole('button', { name: 'Edit deal' }).click()
  const edit = page.getByRole('dialog', { name: 'Edit deal' })
  await edit.getByLabel('Stage').selectOption('won')
  await edit.getByRole('button', { name: 'Save deal' }).click()
  await expect(edit).toBeHidden()

  await page.getByRole('button', { name: 'Log activity' }).click()
  const log = page.getByRole('dialog', { name: 'Log activity' })
  await log.getByLabel('Description').fill('Book the kickoff meeting')
  await log.getByLabel(/Follow-up date/).fill('2026-06-16')
  await log.getByRole('button', { name: 'Save activity' }).click()
  await expect(log).toBeHidden()

  await page
    .getByRole('navigation', { name: 'Sections' })
    .getByRole('link', { name: 'Dashboard' })
    .click()
  await expect(page.getByTestId('won-value')).toHaveText(
    money(before.figures.won_value + deal.value),
  )
  await expect(page.getByTestId('won-count')).toHaveText(
    `${before.figures.won_count + 1} deals won in the last 12 months`,
  )
  await expect(page.getByTestId('open-pipeline')).toContainText(
    money(before.figures.open_pipeline - deal.value),
  )
  await expect(page.getByTestId('recent')).toContainText('Book the kickoff meeting')
  await expect(page.getByTestId('recent')).toContainText('Moved from Negotiation to Won')

  const row = followUps(page).getByRole('listitem').filter({ hasText: 'Book the kickoff meeting' })
  await expect(row).toContainText('Due tomorrow')
  await expect(row.getByRole('link', { name: deal.name })).toHaveAttribute(
    'href',
    `/deals/${deal.id}`,
  )
  await expect(followUps(page).getByRole('listitem')).toHaveCount(before.follow_ups.length + 1)

  await row.getByRole('checkbox').click()
  await expect(row).toBeHidden()
  await expect(followUps(page).getByRole('listitem')).toHaveCount(before.follow_ups.length)
  await page.reload()
  await expect(followUps(page).getByRole('listitem')).toHaveCount(before.follow_ups.length)
  await expect(followUps(page)).not.toContainText('Book the kickoff meeting')
})
