import {
  GoTrueClient,
  isAuthApiError,
  type AuthChangeEvent,
  type Session as SupabaseSession,
} from '@supabase/auth-js'
import { useEffect, useSyncExternalStore } from 'react'
import type { components } from '../api/schema'

type SupabaseConfig = components['schemas']['SupabaseConfig']
type Config = components['schemas']['LocalConfig'] | SupabaseConfig
type LocalSession = components['schemas']['LocalSession']

/** Supabase in production; local mode for development and the tests (decision 15). */
export type Mode = Config['mode']
/** Why the session ended, when it wasn't by signing out: the API said it was over (AU4). */
export type EndReason = 'ended'

export type SessionState =
  | { status: 'loading' }
  | { status: 'signed-in'; mode: Mode }
  | { status: 'signed-out'; mode: Mode | null; reason: EndReason | null }

/** Where the session is kept, in both modes. The end-to-end tests write a local one here. */
export const STORAGE_KEY = 'accountable-session'
export const NO_MATCH = "That email and password don't match an account."
export const UNREACHABLE =
  "Couldn't reach the sign-in service. Check your connection and try again."

type StoredLocalSession = { mode: 'local'; access_token: string; expires_at: number }

let config: Config | null = null
let supabase: GoTrueClient | null = null
let loading: Promise<void> | null = null
let stopWatching: (() => void) | null = null
let state: SessionState = { status: 'loading' }
const listeners = new Set<() => void>()
const endListeners = new Set<() => void>()

function setState(next: SessionState) {
  const ended = state.status === 'signed-in' && next.status !== 'signed-in'
  state = next
  listeners.forEach((listener) => listener())
  if (ended) endListeners.forEach((listener) => listener())
}

const signedIn = (mode: Mode): SessionState => ({ status: 'signed-in', mode })
const signedOut = (reason: EndReason | null = null): SessionState => ({
  status: 'signed-out',
  mode: config?.mode ?? null,
  reason,
})

/** The local session in storage, or null when there's none, it's unreadable or it has run out. */
function readLocalSession(): StoredLocalSession | null {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Record<
      string,
      unknown
    > | null
    if (stored?.mode !== 'local' || typeof stored.access_token !== 'string') return null
    if (typeof stored.expires_at !== 'number' || stored.expires_at <= Date.now() / 1000) return null
    return stored as StoredLocalSession
  } catch {
    return null
  }
}

function removeLocalSession() {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Storage is blocked, so there's nothing kept to remove.
  }
}

async function fetchConfig(): Promise<Config> {
  const response = await fetch('/api/config')
  if (!response.ok) throw new Error(`The server answered ${response.status}`)
  return (await response.json()) as Config
}

function makeSupabaseClient({ supabase_url, supabase_publishable_key }: SupabaseConfig) {
  return new GoTrueClient({
    url: `${supabase_url.replace(/\/+$/, '')}/auth/v1`,
    headers: { apikey: supabase_publishable_key },
    storageKey: STORAGE_KEY,
    persistSession: true,
    // auth-js renews the session before it runs out, in one tab at a time (AU3).
    autoRefreshToken: true,
    detectSessionInUrl: false,
  })
}

function onSupabaseChange(_event: AuthChangeEvent, session: SupabaseSession | null) {
  if (session && state.status !== 'signed-in') setState(signedIn('supabase'))
  // Supabase ended the session, or another tab signed out.
  if (!session && state.status === 'signed-in') setState(signedOut('ended'))
}

/** Another tab signing in or out in local mode does the same here. */
function watchLocalStorage() {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== STORAGE_KEY) return
    const kept = readLocalSession() !== null
    if (kept && state.status !== 'signed-in') setState(signedIn('local'))
    if (!kept && state.status === 'signed-in') setState(signedOut())
  }
  window.addEventListener('storage', onStorage)
  return () => window.removeEventListener('storage', onStorage)
}

async function load() {
  config = await fetchConfig()
  if (config.mode === 'local') {
    stopWatching = watchLocalStorage()
    setState(readLocalSession() ? signedIn('local') : signedOut())
    return
  }
  const client = makeSupabaseClient(config)
  supabase = client
  const { data } = client.onAuthStateChange(onSupabaseChange)
  stopWatching = () => data.subscription.unsubscribe()
  const { data: stored } = await client.getSession()
  setState(stored.session ? signedIn('supabase') : signedOut())
}

/** Read the sign-in settings and any kept session, once. If the backend can't be reached, the
 * sign-in screen shows, and signing in tries again. */
export function startSession(): Promise<void> {
  loading ??= load().catch(() => {
    loading = null
    setState(signedOut())
  })
  return loading
}

async function signInLocally(email: string, password: string) {
  let response: Response
  try {
    response = await fetch('/api/local/sign-in', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
  } catch {
    throw new Error(UNREACHABLE)
  }
  if (response.status === 400) throw new Error(NO_MATCH)
  if (!response.ok) throw new Error(UNREACHABLE)
  const session = (await response.json()) as LocalSession
  const stored: StoredLocalSession = {
    mode: 'local',
    access_token: session.access_token,
    expires_at: session.expires_at,
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(stored))
}

async function signInWithSupabase(client: GoTrueClient, email: string, password: string) {
  const { error } = await client.signInWithPassword({ email, password })
  if (!error) return
  throw new Error(isAuthApiError(error) && error.status === 400 ? NO_MATCH : UNREACHABLE)
}

/** Sign in, or throw an Error carrying AU2's sentence for what went wrong. */
export async function signIn(email: string, password: string): Promise<void> {
  await startSession()
  if (!config) throw new Error(UNREACHABLE)
  if (supabase) await signInWithSupabase(supabase, email, password)
  else await signInLocally(email, password)
  setState(signedIn(config.mode))
}

/** The token to send with a request, or null when signed out. auth-js renews it if it's due. */
export async function accessToken(): Promise<string | null> {
  if (supabase) {
    const { data } = await supabase.getSession()
    return data.session?.access_token ?? null
  }
  return readLocalSession()?.access_token ?? null
}

/** End the session on this browser and show the sign-in screen, saying why when there's a
 * reason. With Supabase, it's told too. */
export async function endSession(reason: EndReason | null = null): Promise<void> {
  if (!supabase) removeLocalSession()
  setState(signedOut(reason))
  if (supabase) await supabase.signOut({ scope: 'local' }).catch(() => undefined)
}

/** "Sign out" in the menu (AU5). */
export function signOut(): Promise<void> {
  return endSession(null)
}

/** Call `listener` whenever a signed-in session ends, however it ends. */
export function onSessionEnd(listener: () => void): () => void {
  endListeners.add(listener)
  return () => endListeners.delete(listener)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Whether someone is signed in, and in which mode. Starts reading the session on first use. */
export function useSession(): SessionState {
  useEffect(() => {
    void startSession()
  }, [])
  return useSyncExternalStore(subscribe, () => state)
}

/** Forget the settings and the session state, as a fresh page load does. For the tests. */
export function resetAuth() {
  stopWatching?.()
  void supabase?.stopAutoRefresh()
  stopWatching = null
  supabase = null
  config = null
  loading = null
  state = { status: 'loading' }
}
