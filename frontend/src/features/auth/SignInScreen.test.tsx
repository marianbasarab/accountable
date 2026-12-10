import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, test, vi } from 'vitest'
import { NO_MATCH, STORAGE_KEY, UNREACHABLE } from '../../lib/auth'
import { ME, mockApi } from '../../test/api'
import { SignInScreen } from './SignInScreen'

function openScreen({ mode = 'local', ended = false } = {}) {
  const user = userEvent.setup()
  render(<SignInScreen mode={mode as 'local' | 'supabase'} ended={ended} />)
  return user
}

async function fillIn(user: ReturnType<typeof userEvent.setup>, password = 'local-only') {
  await user.type(screen.getByLabelText('Email'), 'sam@accountable.test')
  await user.type(screen.getByLabelText('Password'), password)
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
}

describe('AU2: the sign-in screen', () => {
  test('asks for an email and a password, and says how to get an account', () => {
    mockApi({})
    openScreen()
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password')
    expect(
      screen.getByText('No account yet? Ask whoever runs Accountable for your team to add you.'),
    ).toBeInTheDocument()
  })

  test('an empty field says so under it, and nothing is sent', async () => {
    const calls = mockApi({})
    const user = openScreen()
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('Email is required')).toBeInTheDocument()
    expect(screen.getByText('Password is required')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')
    expect(calls).toEqual([])
  })

  test('a wrong email or password says they do not match', async () => {
    mockApi({ 'POST /local/sign-in': { status: 400, body: { detail: NO_MATCH } } })
    const user = openScreen()
    await fillIn(user, 'wrong')
    expect(await screen.findByRole('alert')).toHaveTextContent(NO_MATCH)
  })

  test("says so when the sign-in service can't be reached", async () => {
    mockApi({ 'POST /local/sign-in': { status: 502 } })
    const user = openScreen()
    await fillIn(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(UNREACHABLE)
  })

  test('the button reads "Signing in" and can\'t be pressed again while it waits', async () => {
    let answer!: (response: Response) => void
    mockApi({})
    const answered = vi.mocked(fetch).getMockImplementation()!
    vi.mocked(fetch).mockImplementation((input, init) =>
      String(input).endsWith('/local/sign-in')
        ? new Promise((resolve) => (answer = resolve))
        : answered(input, init),
    )
    const user = openScreen()
    await fillIn(user, 'wrong')
    expect(await screen.findByRole('button', { name: 'Signing in' })).toBeDisabled()
    answer(new Response(JSON.stringify({ detail: NO_MATCH }), { status: 400 }))
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeEnabled()
  })

  test('signing in keeps the session', async () => {
    mockApi({
      'POST /local/sign-in': {
        body: { access_token: 'abc', expires_at: Date.now() / 1000 + 60, user: ME },
      },
    })
    const user = openScreen()
    await fillIn(user)
    await vi.waitFor(() => expect(localStorage.getItem(STORAGE_KEY)).toContain('abc'))
  })
})

describe('decision 15: the local-mode note', () => {
  test('names the stand-in people and their password in local mode', () => {
    openScreen({ mode: 'local' })
    const note = screen.getByText(/Local mode/)
    expect(note).toHaveTextContent('sam@accountable.test')
    expect(note).toHaveTextContent('jo@accountable.test')
    expect(note).toHaveTextContent('local-only')
  })

  test('is left out with Supabase', () => {
    openScreen({ mode: 'supabase' })
    expect(screen.queryByText(/Local mode/)).not.toBeInTheDocument()
    expect(screen.queryByText(/local-only/)).not.toBeInTheDocument()
  })
})

test('AU4: an ended session says so at the top', () => {
  openScreen({ ended: true })
  expect(screen.getByRole('status')).toHaveTextContent('Your session has ended. Sign in again.')
})

test('no ended message on a normal visit', () => {
  openScreen()
  expect(screen.queryByText(/Your session has ended/)).not.toBeInTheDocument()
})
