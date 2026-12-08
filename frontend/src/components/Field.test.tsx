import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expect, test } from 'vitest'
import { Field, FormError, Segmented, Select, TextArea, TextInput } from './Field'

test('a label tied to its control, marked optional', () => {
  render(
    <Field label="Phone" optional>
      {(props) => <TextInput {...props} />}
    </Field>,
  )
  const input = screen.getByRole('textbox', { name: /^Phone/ })
  expect(screen.getByText('(optional)')).toBeInTheDocument()
  expect(input).not.toBeInvalid()
  expect(input).not.toHaveAccessibleDescription()
})

test('a hint is read out with the control', () => {
  render(
    <Field label="Notes" hint="Only you can see these">
      {(props) => <TextArea {...props} />}
    </Field>,
  )
  expect(screen.getByRole('textbox', { name: 'Notes' })).toHaveAccessibleDescription(
    'Only you can see these',
  )
})

test('form errors show under their field, in place of the hint', () => {
  render(
    <Field label="Stage" hint="Where the deal is" error="Choose a stage">
      {(props) => (
        <Select {...props}>
          <option value="">Choose</option>
        </Select>
      )}
    </Field>,
  )
  const select = screen.getByRole('combobox', { name: 'Stage' })
  expect(select).toBeInvalid()
  expect(select).toHaveAccessibleDescription('Choose a stage')
  expect(screen.queryByText('Where the deal is')).not.toBeInTheDocument()
})

test('a form-wide error is announced, and nothing shows without one', () => {
  const { rerender } = render(<FormError message="Couldn't save the deal" />)
  expect(screen.getByRole('alert')).toHaveTextContent("Couldn't save the deal")
  rerender(<FormError message={null} />)
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

const TYPES = [
  { value: 'call', label: 'Call' },
  { value: 'email', label: 'Email' },
] as const

function TypePicker() {
  const [value, setValue] = useState<(typeof TYPES)[number]['value']>('call')
  return (
    <Segmented
      name="type"
      label="Type"
      value={value}
      onChange={(next) => setValue(next)}
      options={TYPES}
    />
  )
}

test('a segmented control is a group of radio buttons', async () => {
  const user = userEvent.setup()
  render(<TypePicker />)
  expect(screen.getByRole('radiogroup', { name: 'Type' })).toBeInTheDocument()
  expect(screen.getByRole('radio', { name: 'Call' })).toBeChecked()
  await user.click(screen.getByRole('radio', { name: 'Email' }))
  expect(screen.getByRole('radio', { name: 'Email' })).toBeChecked()
  expect(screen.getByRole('radio', { name: 'Call' })).not.toBeChecked()
})
