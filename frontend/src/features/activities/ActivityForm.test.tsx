import { screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { renderWithApp } from '../../test/render'
import { ActivityForm } from './ActivityForm'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 2, 18, 14, 30))
})

afterEach(() => {
  vi.useRealTimers()
})

function setup() {
  const onSubmit = vi.fn(async () => {})
  const utils = renderWithApp(<ActivityForm onSubmit={onSubmit} onCancel={() => {}} />)
  return { ...utils, onSubmit }
}

test('A1: description required', async () => {
  const { user, onSubmit } = setup()
  await user.click(screen.getByRole('button', { name: 'Save activity' }))
  expect(await screen.findByText('Description is required')).toBeInTheDocument()
  expect(onSubmit).not.toHaveBeenCalled()
})

test('A1: type chosen, time defaults to now, follow-up optional', async () => {
  const { user, onSubmit } = setup()
  expect(screen.getByLabelText('When')).toHaveValue('2026-03-18T14:30')
  expect(screen.getByRole('radio', { name: 'Call' })).toBeChecked()
  await user.click(screen.getByRole('radio', { name: 'Email' }))
  await user.type(screen.getByLabelText('Description'), 'Sent the quote')
  await user.click(screen.getByRole('button', { name: 'Save activity' }))
  await waitFor(() =>
    expect(onSubmit).toHaveBeenCalledWith({
      type: 'email',
      description: 'Sent the quote',
      occurred_at: '2026-03-18T14:30:00',
      follow_up_date: null,
    }),
  )
})

test('A1: with a follow-up date', async () => {
  const { user, onSubmit } = setup()
  await user.type(screen.getByLabelText('Description'), 'Call back')
  await user.type(screen.getByLabelText(/Follow-up date/), '2026-03-20')
  await user.click(screen.getByRole('button', { name: 'Save activity' }))
  await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ follow_up_date: '2026-03-20' })))
})
