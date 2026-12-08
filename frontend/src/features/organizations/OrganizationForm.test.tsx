import { screen, waitFor } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { renderWithApp } from '../../test/render'
import { sampleOrganization } from '../../test/records-people'
import { OrganizationForm } from './OrganizationForm'

function setup(props: Partial<Parameters<typeof OrganizationForm>[0]> = {}) {
  const onSubmit = vi.fn(async () => {})
  const onCancel = vi.fn()
  const utils = renderWithApp(
    <OrganizationForm onSubmit={onSubmit} onCancel={onCancel} {...props} />,
  )
  return { ...utils, onSubmit, onCancel }
}

const save = () => screen.getByRole('button', { name: 'Save organization' })

test('O2: name required', async () => {
  const { user, onSubmit } = setup()
  await user.type(screen.getByLabelText('Name'), '   ')
  await user.click(save())
  expect(await screen.findByText('Name is required')).toBeInTheDocument()
  expect(onSubmit).not.toHaveBeenCalled()
})

test('O2: website, industry and notes are optional, left empty as null', async () => {
  const { user, onSubmit } = setup()
  await user.type(screen.getByLabelText('Name'), '  Beta Ltd  ')
  await user.click(save())
  await waitFor(() =>
    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Beta Ltd',
      website: null,
      industry: null,
      notes: null,
    }),
  )
})

test('O2: every field filled in', async () => {
  const { user, onSubmit } = setup()
  await user.type(screen.getByLabelText('Name'), 'Beta Ltd')
  await user.type(screen.getByLabelText(/Website/), 'https://beta.example')
  await user.type(screen.getByLabelText(/Industry/), 'Retail')
  await user.type(screen.getByLabelText(/Notes/), 'Met at the fair')
  await user.click(save())
  await waitFor(() =>
    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Beta Ltd',
      website: 'https://beta.example',
      industry: 'Retail',
      notes: 'Met at the fair',
    }),
  )
})

test('T4: editing opens the form filled in', async () => {
  const { user, onSubmit } = setup({
    organization: sampleOrganization({ notes: 'Key account' }),
  })
  expect(screen.getByLabelText('Name')).toHaveValue('Acme Corp')
  expect(screen.getByLabelText(/Website/)).toHaveValue('https://acme.example')
  expect(screen.getByLabelText(/Industry/)).toHaveValue('Manufacturing')
  expect(screen.getByLabelText(/Notes/)).toHaveValue('Key account')
  await user.clear(screen.getByLabelText(/Industry/))
  await user.click(save())
  await waitFor(() =>
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ industry: null })),
  )
})

test("the server's error shows on the form", async () => {
  const onSubmit = vi.fn(async () => {
    throw new ApiError(409, 'An organization with that name exists')
  })
  const { user } = setup({ onSubmit })
  await user.type(screen.getByLabelText('Name'), 'Acme Corp')
  await user.click(save())
  expect(await screen.findByText('An organization with that name exists')).toBeInTheDocument()
})

test('Cancel closes without saving', async () => {
  const { user, onSubmit, onCancel } = setup()
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(onCancel).toHaveBeenCalled()
  expect(onSubmit).not.toHaveBeenCalled()
})
