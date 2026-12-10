import { QueryClient } from '@tanstack/react-query'
import { ApiError, isNotFound } from '../api/client'
import { onSessionEnd } from './auth'

/** Every query key starts with its feature's name; timelines live under "activities". */
export const PREFIXES = ['organizations', 'contacts', 'deals', 'activities', 'dashboard'] as const
export type Prefix = (typeof PREFIXES)[number]

/** A record that no longer exists, or a session that has ended, won't change on a second try. */
function isWorthRetrying(error: unknown) {
  return !isNotFound(error) && !(error instanceof ApiError && error.status === 401)
}

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failureCount, error) => isWorthRetrying(error) && failureCount < 1,
        // A teammate's changes show when the window comes back into focus (decision 16).
        refetchOnWindowFocus: true,
        staleTime: 10_000,
      },
    },
  })
}

/** Refresh the queries under `prefixes` after a change, so every screen stays current (DB8).
 * `except` leaves out a record that was just deleted, whose page is about to close. */
export function refresh(
  client: QueryClient,
  prefixes: readonly Prefix[] = PREFIXES,
  except?: { kind: 'organizations' | 'contacts' | 'deals'; id: number },
) {
  return client.invalidateQueries({
    predicate: (query) => {
      const [prefix, second, third] = query.queryKey as [string, unknown, unknown]
      if (!prefixes.includes(prefix as Prefix)) return false
      if (!except) return true
      if (prefix === except.kind && second === except.id) return false
      if (prefix === 'activities' && second === except.kind && third === except.id) return false
      return true
    },
  })
}

/** Forget every record loaded when the session ends, so the next person to sign in on this
 * browser sees nothing from before (AU5). Returns a function that stops it. */
export function clearOnSessionEnd(client: QueryClient): () => void {
  return onSessionEnd(() => client.clear())
}
