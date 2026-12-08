import * as Tooltip from '@radix-ui/react-tooltip'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { ShortMoney } from './Money'

const renderMoney = (value: number) =>
  render(
    <Tooltip.Provider delayDuration={0}>
      <ShortMoney value={value} />
    </Tooltip.Provider>,
  )

test('G4: a small total is shown in full, with no tooltip', () => {
  renderMoney(850)
  expect(screen.getByText('$850')).toBeInTheDocument()
  expect(screen.queryByLabelText('$850')).not.toBeInTheDocument()
})

test('G4: a large total is shortened, with the full figure in a tooltip', async () => {
  const user = userEvent.setup()
  renderMoney(1_234_567)
  const short = screen.getByText('$1.2M')
  expect(short).toHaveAccessibleName('$1,234,567')
  await user.tab()
  expect(short).toHaveFocus()
  expect(await screen.findByRole('tooltip')).toHaveTextContent('$1,234,567')
})
