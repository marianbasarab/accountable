import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { addedByItems, authorName, type Stamped, wasChanged } from './AddedBy'
import { DetailList } from './Record'

const added: Stamped = {
  created_at: '2026-03-04T14:30:00',
  updated_at: '2026-03-04T14:30:00',
  created_by: 'Sam Rivera',
  updated_by: 'Sam Rivera',
}

function renderStamps(record: Stamped) {
  render(<DetailList items={addedByItems(record)} />)
  return (label: string) => screen.queryByText(label)?.nextElementSibling
}

test('AU8: "Added by" with the name and date, and no "Last changed by" before a change', () => {
  const value = renderStamps(added)
  expect(value('Added by')).toHaveTextContent('Sam Rivera·Mar 4, 2026')
  expect(screen.getByText('Mar 4, 2026')).toHaveAttribute('dateTime', '2026-03-04T14:30:00')
  expect(screen.queryByText('Last changed by')).not.toBeInTheDocument()
})

test('AU8: "Last changed by" once the record has been changed, the creator kept', () => {
  const value = renderStamps({
    ...added,
    updated_at: '2026-05-20T08:00:00',
    updated_by: 'Jo Park',
  })
  expect(value('Added by')).toHaveTextContent('Sam Rivera·Mar 4, 2026')
  expect(value('Last changed by')).toHaveTextContent('Jo Park·May 20, 2026')
})

test('AU8: "Sample data" where a name would be for a record no one added', () => {
  const value = renderStamps({
    ...added,
    created_by: null,
    updated_by: null,
    updated_at: '2026-03-05T10:00:00',
  })
  expect(value('Added by')).toHaveTextContent('Sample data·Mar 4, 2026')
  expect(value('Last changed by')).toHaveTextContent('Sample data·Mar 5, 2026')
})

test('a change later the same second still counts, an earlier time does not', () => {
  expect(wasChanged({ ...added, updated_at: '2026-03-04T14:30:00.123456' })).toBe(true)
  expect(wasChanged({ ...added, updated_at: '2026-03-04T14:29:00' })).toBe(false)
  expect(authorName('pat@accountable.test')).toBe('pat@accountable.test')
  expect(authorName(null)).toBe('Sample data')
})
