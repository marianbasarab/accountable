import * as Tooltip from '@radix-ui/react-tooltip'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import type { Dashboard } from '../../api/client'
import { sampleDashboard } from '../../test/records-deals'
import { PipelineBar } from './PipelineBar'

function renderBar(data: Dashboard = sampleDashboard()) {
  const user = userEvent.setup()
  render(
    <Tooltip.Provider delayDuration={0}>
      <PipelineBar data={data} />
    </Tooltip.Provider>,
  )
  return { user }
}

test('DB4: the subtitle gives the total and the number of deals', () => {
  renderBar()
  expect(screen.getByText('$746,800 across 25 deals')).toBeInTheDocument()
})

test('DB4: a part of the bar for each open stage with value, named with its figure', () => {
  renderBar()
  const bar = screen.getByTestId('pipeline-bar')
  expect(within(bar).getByLabelText('New: $200,000')).toBeInTheDocument()
  expect(within(bar).getByLabelText('Qualified: $246,800')).toBeInTheDocument()
  expect(within(bar).getByLabelText('Proposal: $180,000')).toBeInTheDocument()
  expect(within(bar).getByLabelText('Negotiation: $120,000')).toBeInTheDocument()
})

test('DB4: a stage with nothing in it has no part of the bar but keeps its box', () => {
  const data = sampleDashboard()
  data.stages = data.stages.map((s) => (s.stage === 'proposal' ? { ...s, value: 0, count: 0 } : s))
  renderBar(data)
  expect(screen.queryByLabelText(/^Proposal:/)).not.toBeInTheDocument()
  const box = screen.getByTestId('stage-proposal')
  expect(box).toHaveTextContent('Proposal')
  expect(box).toHaveTextContent('$0')
  expect(box).toHaveTextContent('0 deals')
})

test('DB4: a box for each open stage with its name, value and number of deals', () => {
  renderBar()
  const box = screen.getByTestId('stage-negotiation')
  expect(box).toHaveTextContent('Negotiation')
  expect(within(box).getByLabelText('$120,000')).toHaveTextContent('$120K')
  expect(box).toHaveTextContent('4 deals')
})

test("DB4: hovering a part shows the stage's value and share", async () => {
  const { user } = renderBar()
  await user.hover(screen.getByLabelText('New: $200,000'))
  const tooltip = await screen.findByRole('tooltip')
  expect(tooltip).toHaveTextContent('New')
  expect(tooltip).toHaveTextContent('$200,000, 27%')
})
