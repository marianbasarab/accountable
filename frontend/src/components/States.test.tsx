import { screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { renderWithApp } from '../test/render'
import { Button } from './Button'
import { EmptyState, ErrorPanel, NotFound, PanelSkeleton, TableSkeleton } from './States'

test('loading shows placeholder shapes, not a spinner', () => {
  renderWithApp(
    <>
      <TableSkeleton rows={3} />
      <PanelSkeleton />
    </>,
  )
  const loading = screen.getAllByLabelText('Loading')
  expect(loading).toHaveLength(2)
  loading.forEach((region) => expect(region).toHaveAttribute('aria-busy', 'true'))
})

test('empty: a short sentence and the button to add the first record', () => {
  renderWithApp(<EmptyState action={<Button>Add contact</Button>}>No contacts yet.</EmptyState>)
  expect(screen.getByText('No contacts yet.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Add contact' })).toBeInTheDocument()
})

test('errors: a message in the panel that failed, with a retry button', async () => {
  const onRetry = vi.fn()
  const { user } = renderWithApp(<ErrorPanel what="deals" onRetry={onRetry} />)
  expect(screen.getByRole('alert')).toHaveTextContent("Couldn't load deals.")
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(onRetry).toHaveBeenCalledTimes(1)
})

test('not found: a short "Page not found" with a link to the dashboard', async () => {
  const { user } = renderWithApp(<NotFound />, { path: '/contacts/999' })
  expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  await user.click(screen.getByRole('link', { name: 'Go to the dashboard' }))
  expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/)
})
