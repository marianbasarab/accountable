import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, type Activity, type Dashboard } from '../../api/client'
import { refresh } from '../../lib/queries'

/** Every figure is worked out by the backend each time the dashboard loads (DB8). */
export function useDashboard() {
  return useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.get<Dashboard>('/dashboard'),
    staleTime: 0,
  })
}

export function useMarkDone() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api.patch<Activity>(`/activities/${id}`, { follow_up_done: true }),
    onSettled: () => refresh(client, ['activities', 'dashboard']),
  })
}
