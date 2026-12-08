import * as Tooltip from '@radix-ui/react-tooltip'
import { render, screen, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import { sampleDashboard } from '../../test/records-deals'
import { Funnel } from './Funnel'

test('DB5: each step from New to Won with its value and its share of New', () => {
  render(
    <Tooltip.Provider>
      <Funnel data={sampleDashboard()} />
    </Tooltip.Provider>,
  )
  const funnel = screen.getByTestId('funnel')
  const steps = within(funnel)
    .getAllByText(/^(New|Qualified|Proposal|Negotiation|Won|Lost)$/)
    .map((label) => label.textContent)
  expect(steps).toEqual(['New', 'Qualified', 'Proposal', 'Negotiation', 'Won'])
  const won = screen.getByTestId('funnel-won')
  expect(within(won).getByLabelText('$1,234,500')).toHaveTextContent('$1.2M')
  expect(won).toHaveTextContent('62%')
  expect(screen.getByTestId('funnel-new')).toHaveTextContent('100%')
})
