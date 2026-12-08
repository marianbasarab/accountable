import { screen, waitFor } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { renderWithApp } from '../../test/render'
import { ContactForm } from './ContactForm'

function setup() {
  const onSubmit = vi.fn(async () => {})
  const utils = renderWithApp(
    <ContactForm
      organizations={[{ id: 1, name: 'Acme Corp' }]}
      onSubmit={onSubmit}
      onCancel={() => {}}
    />,
  )
  return { ...utils, onSubmit }
}

test('C3: name required', async () => {
  const { user, onSubmit } = setup()
  await user.click(screen.getByRole('button', { name: 'Save contact' }))
  expect(await screen.findByText('Name is required')).toBeInTheDocument()
  expect(onSubmit).not.toHaveBeenCalled()
})

test('C3: email checked only if given', async () => {
  const { user, onSubmit } = setup()
  await user.type(screen.getByLabelText('Name'), 'Jane Doe')
  await user.type(screen.getByLabelText(/Email/), 'not-an-email')
  await user.click(screen.getByRole('button', { name: 'Save contact' }))
  expect(await screen.findByText(/Enter a valid email address/)).toBeInTheDocument()
  expect(onSubmit).not.toHaveBeenCalled()

  await user.clear(screen.getByLabelText(/Email/))
  await user.click(screen.getByRole('button', { name: 'Save contact' }))
  await waitFor(() => expect(onSubmit).toHaveBeenCalled())
})

test('C3: organization optional, status defaults to Lead', async () => {
  const { user, onSubmit } = setup()
  expect(screen.getByRole('radio', { name: 'Lead' })).toBeChecked()
  expect(screen.getByRole('combobox', { name: /Organization/ })).toHaveTextContent(
    'No organization',
  )
  await user.type(screen.getByLabelText('Name'), 'Solo Lead')
  await user.click(screen.getByRole('button', { name: 'Save contact' }))
  await waitFor(() =>
    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Solo Lead',
      email: null,
      phone: null,
      job_title: null,
      organization_id: null,
      status: 'lead',
    }),
  )
})

test('C3: choosing an organization and a status', async () => {
  const { user, onSubmit } = setup()
  await user.type(screen.getByLabelText('Name'), 'Jane Doe')
  await user.click(screen.getByRole('combobox', { name: /Organization/ }))
  await user.click(await screen.findByRole('option', { name: /Acme Corp/ }))
  await user.click(screen.getByRole('radio', { name: 'Customer' }))
  await user.click(screen.getByRole('button', { name: 'Save contact' }))
  await waitFor(() =>
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ organization_id: 1, status: 'customer' }),
    ),
  )
})
