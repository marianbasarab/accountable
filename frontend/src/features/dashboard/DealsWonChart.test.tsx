import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { giveChartsASize } from '../../test/chart-size'
import { sampleDashboard } from '../../test/records-deals'
import { DealsWonChart } from './DealsWonChart'

giveChartsASize()

test('DB3: a chart of its own, a bar for each of the 12 months', () => {
  render(<DealsWonChart data={sampleDashboard()} />)
  const panel = screen.getByRole('region', { name: 'Deals won' })
  expect(within(panel).getByText('Number of deals won by month')).toBeInTheDocument()
  const chart = within(panel).getByTestId('deals-won-chart')
  expect(within(chart).getByText('Jul')).toBeInTheDocument()
  expect(within(chart).getByText('Jun')).toBeInTheDocument()
})

test('DB9: the tooltip shows the month and the number of deals won', async () => {
  const user = userEvent.setup()
  render(<DealsWonChart data={sampleDashboard()} />)
  screen.getByRole('application').focus()
  await user.keyboard('{ArrowRight}')
  expect(screen.getByText('August 2025')).toBeInTheDocument()
  expect(screen.getByText('1 deal won')).toBeInTheDocument()
  await user.keyboard('{ArrowRight}')
  expect(screen.getByText('September 2025')).toBeInTheDocument()
  expect(screen.getByText('2 deals won')).toBeInTheDocument()
})
