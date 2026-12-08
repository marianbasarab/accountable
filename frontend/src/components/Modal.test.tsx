import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expect, test, vi } from 'vitest'
import { Modal } from './Modal'

function ModalWithTrigger({ description }: { description?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Add contact
      </button>
      <Modal open={open} onOpenChange={setOpen} title="Add contact" description={description}>
        <label>
          Name
          <input />
        </label>
      </Modal>
    </>
  )
}

test('nothing shows while closed', () => {
  render(
    <Modal open={false} onOpenChange={vi.fn()} title="Add contact">
      <p>Form</p>
    </Modal>,
  )
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('T3: the form opens in a dialog with its title, and Close shuts it', async () => {
  const user = userEvent.setup()
  render(<ModalWithTrigger />)
  await user.click(screen.getByRole('button', { name: 'Add contact' }))
  const dialog = screen.getByRole('dialog', { name: 'Add contact' })
  expect(dialog).toContainElement(screen.getByLabelText('Name'))
  await user.click(screen.getByRole('button', { name: 'Close' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('Escape closes the dialog', async () => {
  const user = userEvent.setup()
  render(<ModalWithTrigger />)
  await user.click(screen.getByRole('button', { name: 'Add contact' }))
  expect(screen.getByRole('dialog')).toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('a description is read out with the title', async () => {
  const user = userEvent.setup()
  render(<ModalWithTrigger description="They can be linked to an organization later." />)
  await user.click(screen.getByRole('button', { name: 'Add contact' }))
  expect(screen.getByRole('dialog')).toHaveAccessibleDescription(
    'They can be linked to an organization later.',
  )
})
