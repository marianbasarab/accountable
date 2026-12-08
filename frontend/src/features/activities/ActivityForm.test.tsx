import { screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { renderWithApp } from '../../test/render'
import { sampleActivity } from '../../test/records-people'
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
  await waitFor(() =>
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ follow_up_date: '2026-03-20' }),
    ),
  )
})

test('A2: editing opens the form filled in with the activity', async () => {
  const onSubmit = vi.fn(async () => {})
  const { user } = renderWithApp(
    <ActivityForm
      activity={sampleActivity({
        type: 'note',
        description: 'Met for coffee',
        occurred_at: '2026-03-02T08:15:00',
        follow_up_date: '2026-03-09',
      })}
      onSubmit={onSubmit}
      onCancel={() => {}}
    />,
  )
  expect(screen.getByRole('radio', { name: 'Note' })).toBeChecked()
  expect(screen.getByLabelText('Description')).toHaveValue('Met for coffee')
  expect(screen.getByLabelText('When')).toHaveValue('2026-03-02T08:15')
  expect(screen.getByLabelText(/Follow-up date/)).toHaveValue('2026-03-09')
  await user.clear(screen.getByLabelText(/Follow-up date/))
  await user.click(screen.getByRole('button', { name: 'Save activity' }))
  await waitFor(() =>
    expect(onSubmit).toHaveBeenCalledWith({
      type: 'note',
      description: 'Met for coffee',
      occurred_at: '2026-03-02T08:15:00',
      follow_up_date: null,
    }),
  )
})

test('A1: when it happened is required', async () => {
  const { user, onSubmit } = setup()
  await user.type(screen.getByLabelText('Description'), 'Call back')
  await user.clear(screen.getByLabelText('When'))
  await user.click(screen.getByRole('button', { name: 'Save activity' }))
  expect(await screen.findByText('Choose when it happened')).toBeInTheDocument()
  expect(onSubmit).not.toHaveBeenCalled()
})

test("the server's error shows on the form", async () => {
  const onSubmit = vi.fn(async () => {
    throw new ApiError(422, 'Follow-up date must be a real date')
  })
  const { user } = renderWithApp(<ActivityForm onSubmit={onSubmit} onCancel={() => {}} />)
  await user.type(screen.getByLabelText('Description'), 'Call back')
  await user.click(screen.getByRole('button', { name: 'Save activity' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Follow-up date must be a real date')
})
