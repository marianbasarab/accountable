import { screen, waitFor } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { renderWithApp } from '../test/render'
import { ConfirmDelete, deleteMessage } from './ConfirmDelete'

const preview = (deals: number, activities: number, contacts: number, name = 'Acme Corp') => ({
  name,
  deals,
  activities,
  contacts,
})

describe('deleteMessage', () => {
  test('D1: an organization with everything linked', () => {
    expect(deleteMessage('organization', preview(3, 14, 5))).toBe(
      'Delete Acme Corp? This also deletes its 3 deals and their 14 activities. Its 5 contacts stay, with no organization.',
    )
  })

  test('D1: zero counts left out, singular and plural right', () => {
    expect(deleteMessage('organization', preview(1, 0, 1))).toBe(
      'Delete Acme Corp? This also deletes its 1 deal. Its 1 contact stays, with no organization.',
    )
    expect(deleteMessage('organization', preview(1, 1, 0))).toBe(
      'Delete Acme Corp? This also deletes its 1 deal and their 1 activity.',
    )
    expect(deleteMessage('organization', preview(0, 0, 0))).toBe('Delete Acme Corp?')
  })

  test('D2 and D4: a contact, with "their"', () => {
    expect(deleteMessage('contact', preview(0, 4, 0, 'Jane Doe'))).toBe(
      'Delete Jane Doe? This also deletes their 4 activities.',
    )
    expect(deleteMessage('contact', preview(2, 1, 0, 'Jane Doe'))).toBe(
      'Delete Jane Doe? This also deletes their 1 activity. Their 2 deals stay, with no main contact.',
    )
    expect(deleteMessage('contact', preview(0, 0, 0, 'Jane Doe'))).toBe('Delete Jane Doe?')
  })

  test('D3: a deal', () => {
    expect(deleteMessage('deal', preview(0, 6, 0, 'Acme renewal'))).toBe(
      'Delete Acme renewal? This also deletes its 6 activities.',
    )
    expect(deleteMessage('deal', preview(0, 0, 0, 'Acme renewal'))).toBe('Delete Acme renewal?')
  })
})

test('T5: nothing is deleted until confirmed', async () => {
  const onConfirm = vi.fn(async () => {})
  const onClose = vi.fn()
  const loadPreview = vi.fn(async () => preview(3, 14, 5))
  const { user } = renderWithApp(
    <ConfirmDelete
      kind="organization"
      target={{ id: 7, name: 'Acme Corp' }}
      onClose={onClose}
      loadPreview={loadPreview}
      onConfirm={onConfirm}
    />,
  )
  expect(await screen.findByText(/This also deletes its 3 deals/)).toBeInTheDocument()
  expect(loadPreview).toHaveBeenCalledWith(7)

  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(onConfirm).not.toHaveBeenCalled()
  expect(onClose).toHaveBeenCalled()
})

test('T5: confirming deletes', async () => {
  const onConfirm = vi.fn(async () => {})
  const { user } = renderWithApp(
    <ConfirmDelete
      kind="deal"
      target={{ id: 3, name: 'Acme renewal' }}
      onClose={() => {}}
      loadPreview={async () => preview(0, 2, 0, 'Acme renewal')}
      onConfirm={onConfirm}
    />,
  )
  await screen.findByText('Delete Acme renewal? This also deletes its 2 activities.')
  await user.click(screen.getByRole('button', { name: 'Delete deal' }))
  await waitFor(() => expect(onConfirm).toHaveBeenCalledWith(3))
})
