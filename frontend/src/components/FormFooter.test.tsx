import { render, screen } from '@testing-library/react'
import type { FormEvent } from 'react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { ApiError } from '../api/client'
import { errorMessage, FormFooter } from './FormFooter'

test('Cancel and a submit button that says what it does', async () => {
  const onCancel = vi.fn()
  const onSubmit = vi.fn((event: FormEvent) => event.preventDefault())
  const user = userEvent.setup()
  render(
    <form onSubmit={onSubmit}>
      <FormFooter submitLabel="Save contact" onCancel={onCancel} busy={false} />
    </form>,
  )
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(onCancel).toHaveBeenCalledTimes(1)
  expect(onSubmit).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Save contact' }))
  expect(onSubmit).toHaveBeenCalledTimes(1)
})

test('the submit button is disabled while saving', () => {
  render(<FormFooter submitLabel="Save contact" onCancel={vi.fn()} busy />)
  expect(screen.getByRole('button', { name: 'Save contact' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled()
})

test("errorMessage gives the error's message, or a plain fallback", () => {
  expect(errorMessage(new ApiError(422, 'That email is taken'))).toBe('That email is taken')
  expect(errorMessage('boom')).toBe('Something went wrong. Try again.')
})
