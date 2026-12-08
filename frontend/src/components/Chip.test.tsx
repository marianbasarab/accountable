import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { STAGES, STATUSES } from '../lib/stages'
import { Chip, StageDot } from './Chip'

test.each(STAGES.map((stage) => [stage.id, stage.label]))(
  'a %s stage chip says "%s"',
  (stage, label) => {
    render(<Chip stage={stage} />)
    expect(screen.getByText(label)).toBeInTheDocument()
  },
)

test.each(STATUSES.map((status) => [status.id, status.label]))(
  'a %s status chip says "%s"',
  (status, label) => {
    render(<Chip status={status} />)
    expect(screen.getByText(label)).toBeInTheDocument()
  },
)

test('a late chip says "Late" unless told otherwise', () => {
  render(
    <>
      <Chip late />
      <Chip late>3 days late</Chip>
    </>,
  )
  expect(screen.getByText('Late')).toBeInTheDocument()
  expect(screen.getByText('3 days late')).toBeInTheDocument()
})

test('a stage marker is hidden from screen readers', () => {
  const { container } = render(<StageDot stage="won" />)
  expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true')
})
