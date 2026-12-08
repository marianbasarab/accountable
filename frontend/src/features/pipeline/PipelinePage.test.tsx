import { screen, waitFor, within } from '@testing-library/react'
import { Toaster } from 'sonner'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { Deal, Stage } from '../../api/client'
import { mockApi } from '../../test/api'
import { sampleDeal } from '../../test/records-deals'
import { renderWithApp } from '../../test/render'
import { DealDialogProvider } from '../deals/DealDialog'
import { PipelinePage } from './PipelinePage'

const STAGE_ORDER: Stage[] = ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost']

const deals: Deal[] = [
  sampleDeal({
    id: 1,
    name: 'Acme renewal',
    stage: 'new',
    position: 1,
    value: 10_000,
    probability: 10,
  }),
  sampleDeal({
    id: 2,
    name: 'Beta kiosks',
    organization_name: 'Beta Ltd',
    stage: 'new',
    position: 0,
    value: 20_000,
    probability: 10,
    contact_id: null,
    contact_name: null,
  }),
  sampleDeal({
    id: 3,
    name: 'Gamma rollout',
    stage: 'proposal',
    position: 0,
    value: 30_000,
    probability: 50,
    close_date: '2026-06-10',
    is_late: true,
    days_late: 5,
  }),
  sampleDeal({
    id: 4,
    name: 'Delta signed',
    stage: 'won',
    position: 0,
    value: 40_000,
    probability: 100,
    close_date: '2026-06-01',
  }),
  sampleDeal({ id: 5, name: 'Echo dropped', stage: 'lost', value: 5_000, probability: 0 }),
]

function renderBoard() {
  return renderWithApp(
    <DealDialogProvider>
      <PipelinePage />
      <Toaster />
    </DealDialogProvider>,
    { path: '/pipeline' },
  )
}

const column = (label: string) => screen.getByRole('region', { name: `${label} column` })
const cardNames = (label: string) =>
  within(column(label))
    .queryAllByTestId('deal-card')
    .map((card) => within(card).getAllByRole('link')[0].textContent)
const card = (name: string) =>
  screen.getByRole('link', { name }).closest<HTMLElement>('[data-deal-id]')!

describe('PipelinePage', () => {
  test('P1: six columns in order, each with its cards in their saved order', async () => {
    mockApi({ 'GET /deals': { body: deals } })
    renderBoard()
    expect(screen.getAllByLabelText('Loading').length).toBeGreaterThan(0)
    await screen.findByRole('link', { name: 'Acme renewal' })
    const headings = within(screen.getByTestId('board'))
      .getAllByRole('heading')
      .map((h) => h.textContent)
    expect(headings).toEqual(['New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'])
    expect(cardNames('New')).toEqual(['Beta kiosks', 'Acme renewal'])
    expect(cardNames('Qualified')).toEqual([])
    expect(within(column('Qualified')).getByText('No deals at Qualified')).toBeInTheDocument()
  })

  test('P2: a card shows name, organization, value, probability, close date and contact', async () => {
    mockApi({ 'GET /deals': { body: deals } })
    renderBoard()
    await screen.findByRole('link', { name: 'Acme renewal' })
    const renewal = card('Acme renewal')
    expect(within(renewal).getByRole('link', { name: 'Acme renewal' })).toHaveAttribute(
      'href',
      '/deals/1',
    )
    for (const text of ['Acme Corp', '$10,000', '10%', 'Jul 1, 2026', 'Grace Okafor']) {
      expect(renewal).toHaveTextContent(text)
    }
    expect(card('Beta kiosks')).toHaveTextContent('No main contact')
    expect(within(card('Gamma rollout')).getByText('Late 5d')).toBeInTheDocument()
    expect(within(renewal).queryByText(/^Late/)).not.toBeInTheDocument()
    expect(card('Delta signed')).toHaveTextContent('Closed Jun 1, 2026')
  })

  test('P5, P6: board totals count open deals only; every column has its own figures', async () => {
    mockApi({ 'GET /deals': { body: deals } })
    renderBoard()
    await screen.findByRole('link', { name: 'Acme renewal' })
    expect(screen.getByText('3 open deals')).toBeInTheDocument()
    expect(screen.getByTestId('board-value')).toHaveTextContent('$60,000')
    expect(screen.getByTestId('board-expected')).toHaveTextContent('$18,000')
    expect(screen.getByTestId('board-count')).toHaveTextContent('3')
    expect(screen.getByTestId('board-late')).toHaveTextContent('1')

    const fresh = column('New')
    expect(within(fresh).getByTestId('column-count')).toHaveTextContent('2')
    expect(within(fresh).getByTestId('column-value')).toHaveTextContent('$30,000')
    expect(within(fresh).getByTestId('column-expected')).toHaveTextContent('$3,000 exp.')

    const won = column('Won')
    expect(within(won).getByTestId('column-count')).toHaveTextContent('1')
    expect(within(won).getByTestId('column-value')).toHaveTextContent('$40,000')
    expect(within(won).getByText('Not in totals')).toBeInTheDocument()
    expect(within(column('Lost')).getByText('Not in totals')).toBeInTheDocument()
  })

  test('P5: no Late figure when nothing is late', async () => {
    mockApi({ 'GET /deals': { body: deals.filter((d) => !d.is_late) } })
    renderBoard()
    await screen.findByRole('link', { name: 'Acme renewal' })
    expect(screen.getByTestId('board-count')).toHaveTextContent('2')
    expect(screen.queryByTestId('board-late')).not.toBeInTheDocument()
  })

  test("P7: a column's Add deal opens the form at that stage", async () => {
    mockApi({
      'GET /deals': { body: deals },
      'GET /organizations': { body: [{ id: 5, name: 'Acme Corp' }] },
      'GET /contacts': { body: [] },
    })
    const { user } = renderBoard()
    await user.click(await screen.findByRole('button', { name: 'Add deal to Proposal' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add deal' })
    expect(await within(dialog).findByLabelText('Stage')).toHaveValue('proposal')
    expect(within(dialog).getByLabelText('Probability (%)')).toHaveValue('50')
  })

  test('P8: the name on a card is a link to the deal', async () => {
    mockApi({ 'GET /deals': { body: deals } })
    const { user } = renderBoard()
    await user.click(await screen.findByRole('link', { name: 'Beta kiosks' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/deals/2')
  })

  test('a board that fails to load says so and can be tried again', async () => {
    let loads = 0
    mockApi({
      'GET /deals': () => {
        loads += 1
        return loads === 1 ? { status: 500 } : { body: deals }
      },
    })
    const { user } = renderBoard()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("Couldn't load the pipeline.")
    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('link', { name: 'Acme renewal' })).toBeInTheDocument()
  })
})

// jsdom does no layout. For the keyboard moves, lay the board out as it first loads: columns side
// by side, 220px apart, each as tall as its cards, and each card where it started. The card being
// carried (the drag overlay) starts where its card is.
function dealIn(element: Element): Deal | undefined {
  const cardElement = element.closest('[data-deal-id]')
  if (cardElement)
    return deals.find((d) => d.id === Number(cardElement.getAttribute('data-deal-id')))
  if (element.closest('[data-testid="board"]')) return undefined
  const links = element.querySelectorAll('a[href^="/deals/"]')
  if (links.length !== 1) return undefined
  return deals.find((d) => `/deals/${d.id}` === links[0].getAttribute('href'))
}

function boardRect(element: Element): DOMRect {
  const deal = dealIn(element)
  if (deal) {
    const above = deals.filter((d) => d.stage === deal.stage && d.position < deal.position).length
    return new DOMRect(STAGE_ORDER.indexOf(deal.stage) * 220, 100 + above * 120, 200, 110)
  }
  const stage = element.closest('[data-testid^="column-"]')?.getAttribute('data-testid')?.slice(7)
  const index = STAGE_ORDER.indexOf(stage as Stage)
  if (index < 0) return new DOMRect(0, 0, 0, 0)
  const count = deals.filter((d) => d.stage === stage).length
  return new DOMRect(index * 220, 80, 200, 140 + count * 120)
}

describe('PipelinePage, moving a card with the keyboard', () => {
  beforeEach(() => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      return boardRect(this)
    })
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  async function pickUp(name: string) {
    const { user } = renderBoard()
    await screen.findByRole('link', { name })
    card(name).focus()
    await user.keyboard(' ')
    return user
  }

  test('P3, P5: a carried card shows in the column it is over, and every total follows', async () => {
    mockApi({ 'GET /deals': { body: deals } })
    const user = await pickUp('Acme renewal')
    await user.keyboard('{ArrowRight}')
    expect(cardNames('New')).toEqual(['Beta kiosks'])
    expect(cardNames('Qualified')).toEqual(['Acme renewal'])
    expect(within(column('Qualified')).getByTestId('column-count')).toHaveTextContent('1')
    expect(within(column('Qualified')).getByTestId('column-expected')).toHaveTextContent(
      '$2,500 exp.',
    )
    expect(within(column('New')).getByTestId('column-value')).toHaveTextContent('$20,000')
    expect(screen.getByTestId('board-expected')).toHaveTextContent('$19,500')
    await user.keyboard('{Escape}')
    expect(cardNames('New')).toEqual(['Beta kiosks', 'Acme renewal'])
    expect(screen.getByTestId('board-expected')).toHaveTextContent('$18,000')
  })

  test('P3, P4: dropping a card in another column moves the deal there and says so', async () => {
    let saved = deals
    const calls = mockApi({
      'GET /deals': () => ({ body: saved }),
      'POST /deals/1/move': ({ body }) => {
        const moved = { ...deals[0], stage: 'qualified' as const, probability: 25, position: 0 }
        saved = saved.map((d) => (d.id === 1 ? moved : d))
        expect(body).toEqual({ stage: 'qualified', index: 0 })
        return { body: moved }
      },
    })
    const user = await pickUp('Acme renewal')
    await user.keyboard('{ArrowRight}')
    await user.keyboard(' ')
    expect(cardNames('Qualified')).toEqual(['Acme renewal'])
    expect(await screen.findByText('Deal moved to Qualified')).toBeInTheDocument()
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1)
    await waitFor(() => expect(calls.filter((c) => c.path === '/deals')).toHaveLength(2))
    expect(cardNames('Qualified')).toEqual(['Acme renewal'])
    expect(cardNames('New')).toEqual(['Beta kiosks'])
  })

  test('P4: a move the server refuses puts the card back and says the move was not saved', async () => {
    const calls = mockApi({
      'GET /deals': { body: deals },
      'POST /deals/1/move': { status: 500, body: { detail: 'Database is locked' } },
    })
    const user = await pickUp('Acme renewal')
    await user.keyboard('{ArrowRight}')
    await user.keyboard(' ')
    expect(
      await screen.findByText("The move wasn't saved. The card is back where it was."),
    ).toBeInTheDocument()
    expect(cardNames('New')).toEqual(['Beta kiosks', 'Acme renewal'])
    expect(cardNames('Qualified')).toEqual([])
    expect(screen.getByTestId('board-expected')).toHaveTextContent('$18,000')
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1)
  })

  test('P3: moving a card up its column changes its place, with no stage message', async () => {
    let saved = deals
    const calls = mockApi({
      'GET /deals': () => ({ body: saved }),
      'POST /deals/1/move': () => {
        saved = saved.map((d) =>
          d.id === 1 ? { ...d, position: 0 } : d.id === 2 ? { ...d, position: 1 } : d,
        )
        return { body: saved[0] }
      },
    })
    const user = await pickUp('Acme renewal')
    await user.keyboard('{ArrowUp}')
    await user.keyboard(' ')
    expect(cardNames('New')).toEqual(['Acme renewal', 'Beta kiosks'])
    await waitFor(() => expect(calls.filter((c) => c.path === '/deals')).toHaveLength(2))
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ stage: 'new', index: 0 })
    expect(screen.queryByText(/Deal moved to/)).not.toBeInTheDocument()
  })

  test('P3: putting a card down where it was sends nothing', async () => {
    const calls = mockApi({ 'GET /deals': { body: deals } })
    const user = await pickUp('Acme renewal')
    await user.keyboard(' ')
    expect(cardNames('New')).toEqual(['Beta kiosks', 'Acme renewal'])
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0)
  })
})
