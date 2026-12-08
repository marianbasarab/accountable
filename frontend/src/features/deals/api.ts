import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  api,
  type Activity,
  type Deal,
  type DealCreate,
  type DealUpdate,
  type DeletePreview,
} from '../../api/client'
import { refresh } from '../../lib/queries'

export function useDeals() {
  return useQuery({ queryKey: ['deals'], queryFn: () => api.get<Deal[]>('/deals') })
}

export function useDeal(id: number) {
  return useQuery({ queryKey: ['deals', id], queryFn: () => api.get<Deal>(`/deals/${id}`) })
}

export function useDealTimeline(id: number) {
  return useQuery({
    queryKey: ['activities', 'deals', id],
    queryFn: () => api.get<Activity[]>(`/deals/${id}/timeline`),
  })
}

export function useSaveDeal() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, values }: { id?: number; values: DealCreate | DealUpdate }) =>
      id ? api.patch<Deal>(`/deals/${id}`, values) : api.post<Deal>('/deals', values),
    // A stage change can make a contact a customer and adds timeline entries.
    onSuccess: () => refresh(client),
  })
}

export function useDeleteDeal() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api.delete(`/deals/${id}`),
    onSuccess: (_result, id) => refresh(client, undefined, { kind: 'deals', id }),
  })
}

export const dealDeletePreview = (id: number) =>
  api.get<DeletePreview>(`/deals/${id}/delete-preview`)
