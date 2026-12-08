import { screen, within } from '@testing-library/react'
import { Link } from 'react-router'
import { describe, expect, test, vi } from 'vitest'
import { renderWithApp } from '../test/render'
import { columnHelper, DataTable, noMatchLine } from './DataTable'

type Row = { id: number; name: string; city: string; value: number }

const helper = columnHelper<Row>()
const columns = [
  helper.accessor('name', {
    header: 'Name',
    sortFn: 'text',
    cell: (info) => <Link to={`/people/${info.row.original.id}`}>{info.getValue()}</Link>,
  }),
  helper.accessor('city', { header: 'City', sortFn: 'text' }),
  helper.accessor('value', { header: 'Value', sortFn: 'basic', enableGlobalFilter: false }),
]

const sixty: Row[] = Array.from({ length: 60 }, (_, i) => ({
  id: i + 1,
  name: `Person ${String(i + 1).padStart(2, '0')}`,
  city: i % 2 === 0 ? 'Boston' : 'Denver',
  value: (i * 37) % 100,
}))

function setup(rows: Row[] = sixty, onAdd = vi.fn()) {
  const utils = renderWithApp(
    <DataTable
      title="People"
      noun={{ singular: 'person', plural: 'people' }}
      rows={rows}
      columns={columns}
      hrefFor={(row) => `/people/${row.id}`}
      onAdd={onAdd}
      onEdit={() => {}}
      onDelete={() => {}}
    />,
  )
  return { ...utils, onAdd }
}

const names = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0].textContent)

describe('DataTable', () => {
  test('T8: 25 rows a page with Previous and Next', async () => {
    const { user } = setup()
    expect(names()).toHaveLength(25)
    expect(screen.getByText('1 to 25 of 60')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByText('26 to 50 of 60')).toBeInTheDocument()
    expect(names()[0]).toBe('Person 26')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByText('51 to 60 of 60')).toBeInTheDocument()
    expect(names()).toHaveLength(10)
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
  })

  test('T1: search across text columns, case ignored, and back to page 1', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search people' }), 'DENVER')
    expect(screen.getByText('1 to 25 of 30')).toBeInTheDocument()
    expect(names()[0]).toBe('Person 02')
    await user.clear(screen.getByRole('searchbox'))
    await user.type(screen.getByRole('searchbox'), 'person 4')
    expect(names()).toEqual(Array.from({ length: 10 }, (_, i) => `Person 4${i}`))
  })

  test('T7: the no-match line', async () => {
    const { user } = setup()
    await user.type(screen.getByRole('searchbox'), 'smith')
    expect(screen.getByText('No people match "smith".')).toBeInTheDocument()
  })

  test('T2: sort ascending, descending and cleared, with an arrow', async () => {
    const rows = [
      { id: 1, name: 'Bea', city: 'X', value: 2 },
      { id: 2, name: 'adam', city: 'Y', value: 3 },
      { id: 3, name: 'Cy', city: 'Z', value: 1 },
    ]
    const { user } = setup(rows)
    const heading = screen.getByRole('button', { name: 'Name' })
    await user.click(heading)
    expect(names()).toEqual(['adam', 'Bea', 'Cy'])
    expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute('aria-sort', 'ascending')
    expect(screen.getByTestId('sort-asc')).toBeInTheDocument()
    await user.click(heading)
    expect(names()).toEqual(['Cy', 'Bea', 'adam'])
    expect(screen.getByTestId('sort-desc')).toBeInTheDocument()
    await user.click(heading)
    expect(names()).toEqual(['Bea', 'adam', 'Cy'])
    expect(screen.queryByTestId(/sort-/)).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Value' }))
    expect(names()).toEqual(['Cy', 'Bea', 'adam']) // numbers start ascending too
  })

  test('T8: a sort change goes back to page 1', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Name' }))
    expect(screen.getByText('1 to 25 of 60')).toBeInTheDocument()
  })

  test('T3: "Add" opens the form', async () => {
    const { user, onAdd } = setup()
    await user.click(screen.getByRole('button', { name: 'Add person' }))
    expect(onAdd).toHaveBeenCalled()
  })

  test('T4: Edit and Delete on each row', () => {
    setup(sixty.slice(0, 3))
    expect(screen.getAllByRole('button', { name: /^Edit / })).toHaveLength(3)
    expect(screen.getAllByRole('button', { name: /^Delete / })).toHaveLength(3)
  })

  test('G7 and T6: names are links, and a row click opens the record', async () => {
    const { user } = setup(sixty.slice(0, 3))
    expect(screen.getByRole('link', { name: 'Person 02' })).toHaveAttribute('href', '/people/2')
    await user.click(screen.getAllByText('Denver')[0])
    expect(screen.getByTestId('location')).toHaveTextContent('/people/2')
  })
})

test('T7: the no-match line names the search and the filter', () => {
  expect(noMatchLine('contacts', 'smith')).toBe('No contacts match "smith".')
  expect(noMatchLine('contacts', '', 'Customers')).toBe('No contacts match the Customers filter.')
  expect(noMatchLine('contacts', 'smith', 'Customers')).toBe('No contacts match "smith" in Customers.')
  expect(noMatchLine('contacts', '')).toBe('No contacts yet.')
})
