import { screen } from '@testing-library/react'
import { useState } from 'react'
import { expect, test, vi } from 'vitest'
import { renderWithApp } from '../test/render'
import { RecordPicker, type PickerOption } from './RecordPicker'

const organizations: PickerOption[] = [
  { id: 1, label: 'Acme Corp', hint: 'Manufacturing' },
  { id: 2, label: 'Beta Ltd', hint: null },
  { id: 3, label: 'Cobalt Health', hint: 'Healthcare' },
]

function Picker({ start = null, onChange }: { start?: number | null; onChange: () => void }) {
  const [value, setValue] = useState<number | null>(start)
  return (
    <>
      <label htmlFor="organization">Organization</label>
      <RecordPicker
        id="organization"
        options={organizations}
        value={value}
        onChange={(next) => {
          setValue(next)
          onChange()
        }}
        placeholder="Choose an organization"
        emptyLabel="No organization"
        searchLabel="Search organizations"
      />
    </>
  )
}

const picker = () => screen.getByRole('combobox', { name: 'Organization' })

test('choosing a record from the list', async () => {
  const onChange = vi.fn()
  const { user } = renderWithApp(<Picker onChange={onChange} />)
  expect(picker()).toHaveTextContent('Choose an organization')
  await user.click(picker())
  await user.click(await screen.findByRole('option', { name: /Beta Ltd/ }))
  expect(picker()).toHaveTextContent('Beta Ltd')
  expect(screen.queryByRole('option')).not.toBeInTheDocument()
  expect(onChange).toHaveBeenCalledTimes(1)
})

test('searching by name or by hint, with "No matches" when nothing fits', async () => {
  const { user } = renderWithApp(<Picker onChange={vi.fn()} />)
  await user.click(picker())
  const search = await screen.findByRole('combobox', { name: 'Search organizations' })
  await user.type(search, 'health')
  expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
    'Cobalt HealthHealthcare',
  ])
  await user.clear(search)
  await user.type(search, 'manufact')
  expect(screen.getByRole('option', { name: /Acme Corp/ })).toBeInTheDocument()
  await user.clear(search)
  await user.type(search, 'zzz')
  expect(screen.getByText('No matches')).toBeInTheDocument()
})

test('an optional field can be cleared with the empty choice', async () => {
  const { user } = renderWithApp(<Picker start={1} onChange={vi.fn()} />)
  expect(picker()).toHaveTextContent('Acme Corp')
  await user.click(picker())
  await user.click(await screen.findByRole('option', { name: 'No organization' }))
  expect(picker()).toHaveTextContent('Choose an organization')
})
