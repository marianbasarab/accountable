import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { giveChartsASize } from '../../test/chart-size'
import { sampleDashboard } from '../../test/records-deals'
import { RevenuePanel } from './RevenuePanel'

giveChartsASize()

const months = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']

test('DB1: revenue won, open pipeline, expected revenue and win rate', () => {
  render(<RevenuePanel data={sampleDashboard()} />)
  expect(screen.getByTestId('won-value')).toHaveTextContent('$1,234,500')
  expect(screen.getByTestId('won-count')).toHaveTextContent('18 deals won in the last 12 months')
  expect(screen.getByTestId('open-pipeline')).toHaveTextContent('$746,80025 deals')
  expect(screen.getByTestId('expected-revenue')).toHaveTextContent('$251,340')
  expect(screen.getByTestId('win-rate')).toHaveTextContent('75%18 won, 6 lost')
})

test('DB1: the win rate says so when no deal was won or lost', () => {
  const data = sampleDashboard()
  data.figures = { ...data.figures, win_rate: null, won_count: 0, lost_count: 0, won_value: 0 }
  render(<RevenuePanel data={data} />)
  expect(screen.getByTestId('win-rate')).toHaveTextContent('No closed deals0 won, 0 lost')
  expect(screen.getByTestId('won-count')).toHaveTextContent('0 deals won in the last 12 months')
})

test('DB2: one point a month, the current month last, the best month labelled', () => {
  render(<RevenuePanel data={sampleDashboard()} />)
  const chart = screen.getByTestId('revenue-chart')
  const labels = within(chart)
    .getAllByText(/^[A-Z][a-z]{2}$/)
    .map((label) => label.textContent)
  expect(labels).toEqual(months)
  expect(within(chart).getByText('$120,000')).toBeInTheDocument()
})

test('DB2: a year with nothing won still draws its months', () => {
  const data = sampleDashboard()
  data.months = data.months.map((m) => ({ ...m, won_value: 0, won_count: 0 }))
  render(<RevenuePanel data={data} />)
  const chart = screen.getByTestId('revenue-chart')
  expect(within(chart).getByText('Jun')).toBeInTheDocument()
  expect(within(chart).queryByText('$120,000')).not.toBeInTheDocument()
})

test('DB9: the tooltip shows the month and the exact figure, the month in progress too', async () => {
  const user = userEvent.setup()
  render(<RevenuePanel data={sampleDashboard()} />)
  screen.getByRole('application').focus()
  await user.keyboard('{ArrowRight}')
  expect(screen.getByText('August 2025')).toBeInTheDocument()
  expect(screen.getByText('$20,000 from 1 deal')).toBeInTheDocument()
  for (let i = 0; i < 10; i++) await user.keyboard('{ArrowRight}')
  expect(screen.getByText('June 2026')).toBeInTheDocument()
  expect(screen.getByText('$120,000 from 2 deals')).toBeInTheDocument()
})
