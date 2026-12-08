import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test } from 'vitest'
import App from './App'
import { mockApi } from './test/api'

function openApp(path: string) {
  window.history.pushState({}, '', path)
  const user = userEvent.setup()
  render(<App />)
  return user
}

const sections = () => within(screen.getByRole('navigation', { name: 'Sections' }))
const openSection = () =>
  sections()
    .getAllByRole('link')
    .find((link) => link.getAttribute('aria-current') === 'page')?.textContent

afterEach(() => {
  window.history.pushState({}, '', '/')
})

test('G1: the app opens on the Dashboard', async () => {
  // The dashboard's figures are tested with its page; here it fails at once so no charts draw.
  mockApi({ 'GET /dashboard': { status: 404, body: { detail: 'Not found' } } })
  openApp('/')
  expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
  expect(openSection()).toBe('Dashboard')
  expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load the dashboard.")
})

test('an unknown route shows "Page not found" under the top bar', () => {
  openApp('/nowhere')
  expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Go to the dashboard' })).toHaveAttribute('href', '/')
  expect(openSection()).toBeUndefined()
})

test('G1: the top bar opens a section and shows it is open', async () => {
  mockApi({ 'GET /organizations': { body: [] } })
  const user = openApp('/nowhere')
  await user.click(sections().getByRole('link', { name: 'Organizations' }))
  expect(await screen.findByText('No organizations yet.')).toBeInTheDocument()
  expect(window.location.pathname).toBe('/organizations')
  expect(openSection()).toBe('Organizations')
})

test('G8: "Add deal" in the top bar opens the deal form, and Cancel closes it', async () => {
  mockApi({ 'GET /organizations': { body: [] }, 'GET /contacts': { body: [] } })
  const user = openApp('/nowhere')
  await user.click(screen.getByRole('button', { name: 'Add deal' }))
  const dialog = screen.getByRole('dialog', { name: 'Add deal' })
  expect(await within(dialog).findByLabelText('Name')).toBeInTheDocument()
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})
