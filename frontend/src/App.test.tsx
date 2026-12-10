import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test } from 'vitest'
import App from './App'
import { signOut } from './lib/auth'
import { ME, mockApi } from './test/api'
import { storeSession } from './test/render'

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

beforeEach(() => storeSession())

afterEach(() => {
  window.history.pushState({}, '', '/')
})

test('G1: the app opens on the Dashboard', async () => {
  // The dashboard's figures are tested with its page; here it fails at once so no charts draw.
  mockApi({ 'GET /dashboard': { status: 404, body: { detail: 'Not found' } } })
  openApp('/')
  expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
  expect(openSection()).toBe('Dashboard')
  expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load the dashboard.")
})

test('an unknown route shows "Page not found" under the top bar', async () => {
  mockApi({})
  openApp('/nowhere')
  expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Go to the dashboard' })).toHaveAttribute('href', '/')
  expect(openSection()).toBeUndefined()
})

test('G1: the top bar opens a section and shows it is open', async () => {
  mockApi({ 'GET /organizations': { body: [] } })
  const user = openApp('/nowhere')
  await screen.findByRole('navigation', { name: 'Sections' })
  await user.click(sections().getByRole('link', { name: 'Organizations' }))
  expect(await screen.findByText('No organizations yet.')).toBeInTheDocument()
  expect(window.location.pathname).toBe('/organizations')
  expect(openSection()).toBe('Organizations')
})

test('G8: "Add deal" in the top bar opens the deal form, and Cancel closes it', async () => {
  mockApi({ 'GET /organizations': { body: [] }, 'GET /contacts': { body: [] } })
  const user = openApp('/nowhere')
  await user.click(await screen.findByRole('button', { name: 'Add deal' }))
  const dialog = screen.getByRole('dialog', { name: 'Add deal' })
  expect(await within(dialog).findByLabelText('Name')).toBeInTheDocument()
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('AU1: signed out, a route shows the sign-in screen and no top bar', async () => {
  localStorage.clear()
  mockApi({})
  openApp('/pipeline')
  expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument()
  expect(screen.queryByRole('navigation', { name: 'Sections' })).not.toBeInTheDocument()
  expect(window.location.pathname).toBe('/pipeline')
})

test('AU5: signing out shows the sign-in screen and forgets what was loaded', async () => {
  const calls = mockApi({
    'GET /organizations': { body: [] },
    'POST /local/sign-in': {
      body: { access_token: 'next', expires_at: Date.now() / 1000 + 3600, user: ME },
    },
  })
  const user = openApp('/organizations')
  expect(await screen.findByText('No organizations yet.')).toBeInTheDocument()
  await act(() => signOut())
  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  await user.type(screen.getByLabelText('Email'), 'jo@accountable.test')
  await user.type(screen.getByLabelText('Password'), 'local-only')
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByText('No organizations yet.')).toBeInTheDocument()
  // Loaded twice: nothing from before was kept for the next person.
  expect(calls.filter(({ path }) => path === '/organizations')).toHaveLength(2)
})
