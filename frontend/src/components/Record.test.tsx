import { screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { renderWithApp } from '../test/render'
import { Chip } from './Chip'
import {
  DetailList,
  Muted,
  RecordColumns,
  RecordHeader,
  RecordLink,
  RecordSkeleton,
} from './Record'

test('the header shows the name, its chips, and Edit and Delete', async () => {
  const onEdit = vi.fn()
  const onDelete = vi.fn()
  const { user } = renderWithApp(
    <RecordHeader
      kind="Contact"
      name="Jane Doe"
      chips={<Chip status="customer" />}
      subtitle="Head of Sales"
      onEdit={onEdit}
      onDelete={onDelete}
    />,
  )
  expect(screen.getByText('Contact')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Jane Doe' })).toBeInTheDocument()
  expect(screen.getByText('Customer')).toBeInTheDocument()
  expect(screen.getByText('Head of Sales')).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Edit contact' }))
  expect(onEdit).toHaveBeenCalledTimes(1)
  expect(onDelete).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Delete contact' }))
  expect(onDelete).toHaveBeenCalledTimes(1)
})

test('the header without a subtitle', () => {
  renderWithApp(
    <RecordHeader kind="Deal" name="Acme renewal" onEdit={vi.fn()} onDelete={vi.fn()} />,
  )
  expect(screen.getByRole('heading', { name: 'Acme renewal' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Delete deal' })).toBeInTheDocument()
})

test('details as label and value pairs', () => {
  renderWithApp(
    <DetailList
      items={[
        { label: 'Email', value: 'jane@acme.com' },
        { label: 'Phone', value: <Muted>Not set</Muted> },
      ]}
    />,
  )
  const terms = screen.getAllByRole('term').map((term) => term.textContent)
  const values = screen.getAllByRole('definition').map((value) => value.textContent)
  expect(terms).toEqual(['Email', 'Phone'])
  expect(values).toEqual(['jane@acme.com', 'Not set'])
})

test('G7: a record name links to its page', async () => {
  const { user } = renderWithApp(<RecordLink to="/organizations/2">Acme Corp</RecordLink>)
  await user.click(screen.getByRole('link', { name: 'Acme Corp' }))
  expect(screen.getByTestId('location')).toHaveTextContent('/organizations/2')
})

test('a record page loads with placeholder shapes', () => {
  renderWithApp(<RecordSkeleton />)
  expect(screen.getAllByLabelText('Loading')[0]).toHaveAttribute('aria-busy', 'true')
})

test('a record page has details on the left and the timeline on the right', () => {
  renderWithApp(<RecordColumns left={<p>Details</p>} right={<p>Timeline</p>} />)
  expect(screen.getByText('Details')).toBeInTheDocument()
  expect(screen.getByText('Timeline')).toBeInTheDocument()
})
