import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, type Activity, type ActivityCreate, type ActivityUpdate } from '../../api/client'
import { refresh } from '../../lib/queries'

export type ActivityTarget = { kind: 'contacts' | 'deals'; id: number }

/** Log, edit, delete and mark done; each refreshes the timelines and the dashboard. */
export function useActivityMutations() {
  const client = useQueryClient()
  const done = () => refresh(client, ['activities', 'dashboard'])

  const log = useMutation({
    mutationFn: ({ target, values }: { target: ActivityTarget; values: ActivityCreate }) =>
      api.post<Activity>(`/${target.kind}/${target.id}/activities`, values),
    onSuccess: done,
  })
  const edit = useMutation({
    mutationFn: ({ id, values }: { id: number; values: ActivityUpdate }) =>
      api.patch<Activity>(`/activities/${id}`, values),
    onSuccess: done,
  })
  const remove = useMutation({
    mutationFn: (id: number) => api.delete(`/activities/${id}`),
    onSuccess: done,
  })
  return { log, edit, remove }
}
