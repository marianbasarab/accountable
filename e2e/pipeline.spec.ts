import type { Locator, Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { api, pick, type Contact, type Deal } from './helpers'

const STAGES = ['New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost']
const money = (n: number) => `$${n.toLocaleString('en-US')}`

const column = (page: Page, stage: string) => page.getByTestId(`column-${stage}`)
const cards = (page: Page, stage: string) => column(page, stage).getByTestId('deal-card')
const card = (page: Page, deal: Deal) =>
  page.locator(`[data-testid="deal-card"][data-deal-id="${deal.id}"]`)

/** Drag with real mouse steps: dnd-kit starts a drag only after the pointer moves. */
async function drag(
  page: Page,
  source: Locator,
  target: Locator,
  where: 'top' | 'middle' | 'bottom' = 'middle',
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
  await page.mouse.up()
}

async function cardIds(page: Page, stage: string) {
  return cards(page, stage).evaluateAll((nodes) =>
    nodes.map((n) => Number(n.getAttribute('data-deal-id'))),
  )
}

function byPosition(deals: Deal[], stage: string) {
  return deals.filter((d) => d.stage === stage).sort((a, b) => a.position - b.position)
}

function openTotals(deals: Deal[]) {
  const open = deals.filter((d) =>
    ['new', 'qualified', 'proposal', 'negotiation'].includes(d.stage),
  )
  return {
    value: open.reduce((s, d) => s + d.value, 0),
    expected: Math.floor((open.reduce((s, d) => s + d.value * d.probability, 0) + 50) / 100),
  }
}

test('six columns in order with their cards, late chips and totals (P1, P2, P5, P6)', async ({
  page,
}) => {
  const deals = await api<Deal[]>(page, '/deals')
  await page.goto('/pipeline')
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(STAGES)
  for (const stage of ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost']) {
    expect(await cardIds(page, stage)).toEqual(byPosition(deals, stage).map((d) => d.id))
  }
  const totals = openTotals(deals)
  await expect(page.getByTestId('board-value')).toHaveText(money(totals.value))
  await expect(page.getByTestId('board-expected')).toHaveText(money(totals.expected))
  await expect(page.getByTestId('board-count')).toHaveText('25')
  await expect(column(page, 'won')).toContainText('Not in totals')

  const late = deals.filter((d) => d.is_late)
  await expect(page.getByTestId('board-late')).toHaveText(String(late.length))
  for (const deal of late) await expect(card(page, deal).getByText(/^Late/)).toBeVisible()

  const withContact = deals.find((d) => d.contact_name && d.stage === 'proposal')!
  await expect(card(page, withContact)).toContainText(withContact.organization_name)
  await expect(card(page, withContact)).toContainText(withContact.contact_name!)
  await expect(card(page, withContact)).toContainText(money(withContact.value))
  await expect(card(page, withContact)).toContainText(`${withContact.probability}%`)
})

test('drag a card to another column: stage, probability, totals and a timeline entry (P3, P4, P5)', async ({
  page,
}) => {
  const deals = await api<Deal[]>(page, '/deals')
  const deal = byPosition(deals, 'new')[0]
  const qualifiedCount = byPosition(deals, 'qualified').length
  const before = openTotals(deals)

  await page.goto('/pipeline')
  // Hold the server's answer, to see the board change before it arrives (P4).
  let release: () => void = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/api/deals/*/move', async (route) => {
    await held
    await route.continue()
  })

  await drag(
    page,
    card(page, deal),
    column(page, 'qualified').getByTestId('cards-qualified'),
    'top',
  )
  await expect(cards(page, 'qualified')).toHaveCount(qualifiedCount + 1)
  await expect(card(page, deal)).toContainText('25%')
  const expected =
    before.expected -
    Math.floor((deal.value * 10 + 50) / 100) +
    Math.floor((deal.value * 25 + 50) / 100)
  // Within a cent of rounding: the board works out the sum, not each card.
  await expect(page.getByTestId('board-value')).toHaveText(money(before.value))
  const shown = Number(
    (await page.getByTestId('board-expected').textContent())!.replace(/[$,]/g, ''),
  )
  expect(Math.abs(shown - expected)).toBeLessThanOrEqual(1)
  await expect(column(page, 'new').getByTestId('column-count')).toHaveText(
    String(byPosition(deals, 'new').length - 1),
  )
  release()
  await expect(page.getByText('Deal moved to Qualified')).toBeVisible()

  // The deals table and the timeline show it.
  await page.goto('/deals')
  await page.getByRole('searchbox').fill(deal.name)
  await expect(page.getByRole('row').filter({ hasText: deal.name })).toContainText('Qualified')
  await expect(page.getByRole('row').filter({ hasText: deal.name })).toContainText('25%')
  await page.goto(`/deals/${deal.id}`)
  await expect(page.getByTestId('timeline-entry').first()).toContainText(
    'Moved from New to Qualified',
  )
})

test('drag within a column and across, and the order holds after a refresh (P3)', async ({
  page,
}) => {
  const deals = await api<Deal[]>(page, '/deals')
  const proposal = byPosition(deals, 'proposal')
  await page.goto('/pipeline')

  // Within the column: the first card down onto the third. It stays where it was dropped.
  await drag(page, card(page, proposal[0]), card(page, proposal[2]), 'bottom')
  await expect
    .poll(async () => (await cardIds(page, 'proposal')).indexOf(proposal[0].id))
    .toBeGreaterThanOrEqual(2)
  const within = await cardIds(page, 'proposal')
  expect([...within].sort()).toEqual(proposal.map((d) => d.id).sort())
  await expect
    .poll(async () => byPosition(await api<Deal[]>(page, '/deals'), 'proposal').map((d) => d.id))
    .toEqual(within)

  // Across: the last Negotiation card into the middle of Proposal.
  const negotiation = byPosition(deals, 'negotiation')
  const moving = negotiation[negotiation.length - 1]
  await drag(page, card(page, moving), card(page, proposal[3]), 'top')
  await expect.poll(async () => (await cardIds(page, 'proposal')).includes(moving.id)).toBe(true)
  const shown = await cardIds(page, 'proposal')
  await expect
    .poll(async () => byPosition(await api<Deal[]>(page, '/deals'), 'proposal').map((d) => d.id))
    .toEqual(shown)

  await page.reload()
  await expect.poll(() => cardIds(page, 'proposal')).toEqual(shown)
  expect(await cardIds(page, 'negotiation')).toEqual(negotiation.slice(0, -1).map((d) => d.id))
})

test('drag to Won: closed today, out of the totals, and the main contact becomes a customer (R2, R3, P6)', async ({
  page,
}) => {
  const deals = await api<Deal[]>(page, '/deals')
  const contacts = await api<Contact[]>(page, '/contacts')
  const status = new Map(contacts.map((c) => [c.id, c.status]))
  const deal =
    deals.find(
      (d) => d.stage === 'negotiation' && d.contact_id && status.get(d.contact_id) !== 'customer',
    ) ??
    deals.find(
      (d) =>
        ['proposal', 'qualified', 'new'].includes(d.stage) &&
        d.contact_id &&
        status.get(d.contact_id) !== 'customer',
    )!
  const before = openTotals(deals)
  const wonCount = byPosition(deals, 'won').length

  await page.goto('/pipeline')
  await drag(page, card(page, deal), column(page, 'won').getByTestId('cards-won'), 'top')
  await expect(cards(page, 'won')).toHaveCount(wonCount + 1)
  await expect(page.getByTestId('board-value')).toHaveText(money(before.value - deal.value))
  await expect(card(page, deal)).toContainText('Closed Jun 15, 2026')
  await expect(card(page, deal)).toContainText('100%')
  await expect(page.getByText('Deal moved to Won')).toBeVisible()

  await page.goto(`/deals/${deal.id}`)
  await expect(page.getByText('Closed', { exact: true })).toBeVisible()
  await expect(page.getByRole('main').getByText('Jun 15, 2026', { exact: true })).toBeVisible()
  await page.goto(`/contacts/${deal.contact_id}`)
  await expect(page.getByRole('main').getByText('Customer').first()).toBeVisible()
  await expect(
    page.getByTestId('timeline-entry').filter({ hasText: 'Became a customer' }),
  ).toBeVisible()
})

test('add a deal in a column: it starts at that stage, at the top (P7, R8)', async ({ page }) => {
  await page.goto('/pipeline')
  await page.getByRole('button', { name: 'Add deal to Proposal' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add deal' })
  await expect(dialog.getByLabel('Stage')).toHaveValue('proposal')
  await expect(dialog.getByLabel('Probability (%)')).toHaveValue('50')
  await dialog.getByLabel('Name').fill('Conveyor retrofit')
  await pick(dialog, page, 'Organization', 'Redwood Precision')
  await dialog.getByLabel('Value in dollars').fill('25000')
  await dialog.getByRole('button', { name: 'Save deal' }).click()
  await expect(dialog).toBeHidden()
  await expect(cards(page, 'proposal').first()).toContainText('Conveyor retrofit')
  await page.reload()
  await expect(cards(page, 'proposal').first()).toContainText('Conveyor retrofit')
})

test('clicking a card opens the deal (P8)', async ({ page }) => {
  const deals = await api<Deal[]>(page, '/deals')
  const deal = byPosition(deals, 'qualified')[1]
  await page.goto('/pipeline')
  await card(page, deal).getByText(deal.organization_name).click()
  await expect(page).toHaveURL(`/deals/${deal.id}`)
})

test('at 1440px the board shows all six columns without scrolling sideways (P9)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/pipeline')
  const board = page.getByTestId('board')
  await expect(board).toBeVisible()
  const sideways = await board.evaluate(
    (node) => node.parentElement!.scrollWidth > node.parentElement!.clientWidth,
  )
  expect(sideways).toBe(false)
  for (const stage of ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost']) {
    await expect(column(page, stage)).toBeInViewport()
  }
  // The Won column holds more cards than fit, and scrolls on its own.
  const scrolls = await page
    .getByTestId('cards-won')
    .evaluate((node) => node.scrollHeight > node.clientHeight)
  expect(scrolls).toBe(true)
})

test.describe('a refused move', () => {
  test.use({
    allowedConsole: [/Failed to load resource: the server responded with a status of 500/],
  })

  test('puts the card back and says the move was not saved (P4)', async ({ page }) => {
    const deals = await api<Deal[]>(page, '/deals')
    const deal = byPosition(deals, 'new')[0]
    await page.route('**/api/deals/*/move', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: '{"detail":"Server error"}',
      }),
    )
    await page.goto('/pipeline')
    await drag(
      page,
      card(page, deal),
      column(page, 'negotiation').getByTestId('cards-negotiation'),
      'top',
    )
    await expect(
      page.getByText("The move wasn't saved. The card is back where it was."),
    ).toBeVisible()
    await expect.poll(() => cardIds(page, 'new')).toEqual(byPosition(deals, 'new').map((d) => d.id))
    await expect(card(page, deal)).toContainText('10%')
  })
})
