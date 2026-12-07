import { QueryClient } from '@tanstack/react-query'
import { isNotFound } from '../api/client'

/** Every query key starts with its feature's name; timelines live under "activities". */
export const PREFIXES = ['organizations', 'contacts', 'deals', 'activities', 'dashboard'] as const
export type Prefix = (typeof PREFIXES)[number]

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failureCount, error) => !isNotFound(error) && failureCount < 1,
        refetchOnWindowFocus: false,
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
