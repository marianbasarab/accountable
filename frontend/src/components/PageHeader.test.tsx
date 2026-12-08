import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { Button } from './Button'
import { PageHeader } from './PageHeader'

test('a page header with only its title', () => {
  render(<PageHeader title="Pipeline" />)
  expect(screen.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeInTheDocument()
})

test('a page header with an accent, its main action, and the search row beneath', () => {
  render(
    <PageHeader title="Pipeline" accent="25 open deals" actions={<Button>Add deal</Button>}>
      <input aria-label="Search deals" />
    </PageHeader>,
  )
  expect(screen.getByText('25 open deals')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Add deal' })).toBeInTheDocument()
  expect(screen.getByRole('textbox', { name: 'Search deals' })).toBeInTheDocument()
})
