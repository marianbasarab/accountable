import { afterEach, vi } from 'vitest'
import type { Me } from '../api/client'
import { resetAuth } from '../lib/auth'

type Reply = { status?: number; body?: unknown }
const unanswered: string[] = []

type Handler = Reply | ((request: { body: unknown; url: URL }) => Reply)

/** The person signed in for the tests, unless a test answers `GET /me` itself. */
export const ME: Me = { id: 'local-sam', name: 'Sam Rivera', email: 'sam@accountable.test' }

/** What every test gets without asking: who's signed in, and local mode. */
const DEFAULTS: Record<string, Handler> = {
  'GET /me': { body: ME },
  'GET /config': { body: { mode: 'local' } },
}

/**
 * Answers the app's API calls in a test, keyed by method and path,
 * such as `'GET /contacts'` or `'PATCH /deals/3'`. A call with no answer fails the test.
 * `GET /me` and `GET /config` are answered unless the test answers them itself.
 * Returns the calls made, so a test can check what was sent, leaving out those two defaults.
 */
export function mockApi(handlers: Record<string, Handler>) {
  const calls: { method: string; path: string; body: unknown }[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, init: RequestInit = {}) => {
      const url = new URL(input, 'http://localhost')
      const method = init.method ?? 'GET'
      const path = url.pathname.replace(/^\/api/, '')
      const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined
      const key = `${method} ${path}`
      if (key in handlers || !(key in DEFAULTS)) calls.push({ method, path, body })
      const handler = handlers[key] ?? DEFAULTS[key]
      if (!handler) {
        unanswered.push(`${method} ${path}`)
        return new Response(null, { status: 501 })
      }
      const { status = 200, body: replyBody } =
        typeof handler === 'function' ? handler({ body, url }) : handler
      return new Response(status === 204 ? null : JSON.stringify(replyBody ?? null), {
        status,
        headers: { 'Content-Type': 'application/json' },
      })
    }),
  )
  return calls
}

afterEach(() => {
  vi.unstubAllGlobals()
  resetAuth()
  const missed = unanswered.splice(0)
  if (missed.length) throw new Error(`No mock answer for ${missed.join(', ')}`)
})
