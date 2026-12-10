import { AuthApiError, AuthRetryableFetchError, GoTrueClient } from '@supabase/auth-js'
import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { mockApi } from '../test/api'
import { storeSession } from '../test/render'
import {
  accessToken,
  endSession,
  NO_MATCH,
  onSessionEnd,
  signIn,
  signOut,
  startSession,
  STORAGE_KEY,
  UNREACHABLE,
  useSession,
} from './auth'

const supabase = vi.hoisted(() => ({
  onAuthStateChange: vi.fn(),
  getSession: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  stopAutoRefresh: vi.fn(),
}))

vi.mock(import('@supabase/auth-js'), async (importOriginal) => ({
  ...(await importOriginal()),
  GoTrueClient: vi.fn(function GoTrueClient() {
    return supabase
  }) as unknown as typeof GoTrueClient,
}))

const SAM = { id: 'local-sam', name: 'Sam Rivera', email: 'sam@accountable.test' }
const inAnHour = () => Math.floor(Date.now() / 1000) + 3600
const stored = () => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as unknown

/** The session state as the app sees it, starting the session as the app does. */
function watchSession() {
  return renderHook(() => useSession()).result
}

describe('local mode', () => {
  test('AU3: signs in, keeps the session under accountable-session and gives its token', async () => {
    const expiresAt = inAnHour()
    const calls = mockApi({
      'POST /local/sign-in': { body: { access_token: 'abc', expires_at: expiresAt, user: SAM } },
    })
    const session = watchSession()
    await waitFor(() => expect(session.current).toMatchObject({ status: 'signed-out' }))
    await act(() => signIn('sam@accountable.test', 'local-only'))
    expect(calls).toEqual([
      {
        method: 'POST',
        path: '/local/sign-in',
        body: { email: 'sam@accountable.test', password: 'local-only' },
      },
    ])
    expect(stored()).toEqual({ mode: 'local', access_token: 'abc', expires_at: expiresAt })
    expect(session.current).toEqual({ status: 'signed-in', mode: 'local' })
    await expect(accessToken()).resolves.toBe('abc')
  })

  test('AU5: signing out forgets the session', async () => {
    storeSession()
    mockApi({})
    const session = watchSession()
    await waitFor(() => expect(session.current).toEqual({ status: 'signed-in', mode: 'local' }))
    await act(() => signOut())
    expect(session.current).toEqual({ status: 'signed-out', mode: 'local', reason: null })
    expect(stored()).toBeNull()
    await expect(accessToken()).resolves.toBeNull()
  })

  test.each([
    ['unreadable', 'not json'],
    ['for another mode', JSON.stringify({ access_token: 'abc', expires_at: 4102444800 })],
    ['run out', JSON.stringify({ mode: 'local', access_token: 'abc', expires_at: 1 })],
  ])('a kept session that is %s counts as signed out', async (_case, value) => {
    localStorage.setItem(STORAGE_KEY, value)
    mockApi({})
    const session = watchSession()
    await waitFor(() =>
      expect(session.current).toEqual({ status: 'signed-out', mode: 'local', reason: null }),
    )
    await expect(accessToken()).resolves.toBeNull()
  })

  test('another tab signing in or out does the same here', async () => {
    mockApi({})
    const session = watchSession()
    await waitFor(() => expect(session.current).toMatchObject({ status: 'signed-out' }))
    act(() => {
      storeSession()
      window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY }))
    })
    expect(session.current).toEqual({ status: 'signed-in', mode: 'local' })
    act(() => {
      localStorage.clear()
      window.dispatchEvent(new StorageEvent('storage', { key: null }))
    })
    expect(session.current).toEqual({ status: 'signed-out', mode: 'local', reason: null })
  })
})

describe('AU2: sign-in errors', () => {
  test('a wrong email or password', async () => {
    mockApi({ 'POST /local/sign-in': { status: 400, body: { detail: NO_MATCH } } })
    await expect(signIn('sam@accountable.test', 'wrong')).rejects.toThrow(NO_MATCH)
    expect(stored()).toBeNull()
  })

  test('the backend failing', async () => {
    mockApi({ 'POST /local/sign-in': { status: 502 } })
    await expect(signIn('sam@accountable.test', 'local-only')).rejects.toThrow(UNREACHABLE)
  })

  test('the network failing', async () => {
    mockApi({})
    await startSession()
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await expect(signIn('sam@accountable.test', 'local-only')).rejects.toThrow(UNREACHABLE)
  })

  test("the sign-in settings can't be read, and are asked for again on the next try", async () => {
    mockApi({ 'GET /config': { status: 500 } })
    const session = watchSession()
    await waitFor(() =>
      expect(session.current).toEqual({ status: 'signed-out', mode: null, reason: null }),
    )
    await expect(signIn('sam@accountable.test', 'local-only')).rejects.toThrow(UNREACHABLE)
    const configCalls = vi.mocked(fetch).mock.calls.filter(([url]) => url === '/api/config')
    expect(configCalls).toHaveLength(2)
  })
})

describe('AU4: endSession', () => {
  test('signs out and says why', async () => {
    storeSession()
    mockApi({})
    const ended = vi.fn()
    const stop = onSessionEnd(ended)
    const session = watchSession()
    await waitFor(() => expect(session.current).toMatchObject({ status: 'signed-in' }))
    await act(() => endSession('ended'))
    expect(session.current).toEqual({ status: 'signed-out', mode: 'local', reason: 'ended' })
    expect(stored()).toBeNull()
    expect(ended).toHaveBeenCalledTimes(1)
    stop()
  })

  test('signing in again clears the reason', async () => {
    storeSession()
    mockApi({
      'POST /local/sign-in': { body: { access_token: 'new', expires_at: inAnHour(), user: SAM } },
    })
    const session = watchSession()
    await waitFor(() => expect(session.current).toMatchObject({ status: 'signed-in' }))
    await act(() => endSession('ended'))
    await act(() => signIn('sam@accountable.test', 'local-only'))
    expect(session.current).toEqual({ status: 'signed-in', mode: 'local' })
  })
})

describe('Supabase mode', () => {
  const config = {
    mode: 'supabase',
    supabase_url: 'https://project.supabase.co/',
    supabase_publishable_key: 'the-publishable-key',
  }
  const supabaseSession = { access_token: 'supabase-token' }
  let onChange: (event: string, session: unknown) => void

  beforeEach(() => {
    vi.mocked(GoTrueClient).mockClear()
    supabase.onAuthStateChange.mockImplementation((callback: typeof onChange) => {
      onChange = callback
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    })
    supabase.getSession.mockResolvedValue({ data: { session: null } })
    supabase.signOut.mockResolvedValue({ error: null })
    mockApi({ 'GET /config': { body: config } })
  })

  test('builds auth-js with the publishable key and the shared storage key', async () => {
    const session = watchSession()
    await waitFor(() =>
      expect(session.current).toEqual({ status: 'signed-out', mode: 'supabase', reason: null }),
    )
    expect(GoTrueClient).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'https://project.supabase.co/auth/v1',
        headers: { apikey: 'the-publishable-key' },
        storageKey: STORAGE_KEY,
        persistSession: true,
        autoRefreshToken: true,
      }),
    )
  })

  test('signs in with auth-js and gives its token', async () => {
    supabase.signInWithPassword.mockResolvedValue({ error: null })
    const session = watchSession()
    await act(() => signIn('pat@example.com', 'secret'))
    expect(supabase.signInWithPassword).toHaveBeenCalledWith({
      email: 'pat@example.com',
      password: 'secret',
    })
    expect(session.current).toEqual({ status: 'signed-in', mode: 'supabase' })
    supabase.getSession.mockResolvedValue({ data: { session: supabaseSession } })
    await expect(accessToken()).resolves.toBe('supabase-token')
  })

  test.each([
    [new AuthApiError('Invalid login credentials', 400, 'invalid_credentials'), NO_MATCH],
    [new AuthRetryableFetchError('Failed to fetch', 0), UNREACHABLE],
  ])('turns %s into its sentence', async (error, sentence) => {
    supabase.signInWithPassword.mockResolvedValue({ error })
    await expect(signIn('pat@example.com', 'secret')).rejects.toThrow(sentence)
  })

  test('a kept session signs in at once, and signing out tells Supabase', async () => {
    supabase.getSession.mockResolvedValue({ data: { session: supabaseSession } })
    const session = watchSession()
    await waitFor(() => expect(session.current).toEqual({ status: 'signed-in', mode: 'supabase' }))
    await act(() => signOut())
    expect(supabase.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(session.current).toEqual({ status: 'signed-out', mode: 'supabase', reason: null })
  })

  test('Supabase ending the session shows why', async () => {
    supabase.getSession.mockResolvedValue({ data: { session: supabaseSession } })
    const session = watchSession()
    await waitFor(() => expect(session.current).toMatchObject({ status: 'signed-in' }))
    act(() => onChange('SIGNED_OUT', null))
    expect(session.current).toEqual({ status: 'signed-out', mode: 'supabase', reason: 'ended' })
    act(() => onChange('SIGNED_IN', supabaseSession))
    expect(session.current).toEqual({ status: 'signed-in', mode: 'supabase' })
  })
})
