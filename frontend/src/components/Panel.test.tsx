import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { Button } from './Button'
import { Panel } from './Panel'

test('a panel with a title, a subtitle and actions', () => {
  render(
    <Panel title="Deals" subtitle="3 open" actions={<Button>Add deal</Button>} aria-label="Deals">
      <p>Rows</p>
    </Panel>,
  )
  const panel = screen.getByRole('region', { name: 'Deals' })
  expect(panel).toHaveTextContent('3 open')
  expect(screen.getByRole('heading', { name: 'Deals' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Add deal' })).toBeInTheDocument()
  expect(screen.getByText('Rows')).toBeInTheDocument()
})

test('a panel with actions and no title, or with neither', () => {
  render(
    <>
      <Panel actions={<Button>Log activity</Button>} padded={false}>
        <p>Timeline</p>
      </Panel>
      <Panel>
        <p>Plain</p>
      </Panel>
    </>,
  )
  expect(screen.queryByRole('heading')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Log activity' })).toBeInTheDocument()
  expect(screen.getByText('Plain')).toBeInTheDocument()
})
