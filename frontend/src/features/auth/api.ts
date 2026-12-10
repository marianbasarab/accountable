import { useQuery } from '@tanstack/react-query'
import { api, type Me } from '../../api/client'

/** The person signed in. Their name and email only change in Supabase, so it's loaded once a
 * session; signing out clears it with every other query. */
export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: () => api.get<Me>('/me'),
    staleTime: Infinity,
  })
}
