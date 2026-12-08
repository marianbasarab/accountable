import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  api,
  type Activity,
  type Contact,
  type ContactCreate,
  type ContactDetail,
  type ContactUpdate,
  type DeletePreview,
} from '../../api/client'
import { refresh } from '../../lib/queries'

export function useContacts(enabled = true) {
  return useQuery({
    queryKey: ['contacts'],
    queryFn: () => api.get<Contact[]>('/contacts'),
    enabled,
  })
}

export function useContact(id: number) {
  return useQuery({
    queryKey: ['contacts', id],
    queryFn: () => api.get<ContactDetail>(`/contacts/${id}`),
  })
}

export function useContactTimeline(id: number) {
  return useQuery({
    queryKey: ['activities', 'contacts', id],
    queryFn: () => api.get<Activity[]>(`/contacts/${id}/timeline`),
  })
}

export function useSaveContact() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, values }: { id?: number; values: ContactCreate | ContactUpdate }) =>
      id ? api.patch<Contact>(`/contacts/${id}`, values) : api.post<Contact>('/contacts', values),
    onSuccess: () => refresh(client),
  })
}

export function useDeleteContact() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api.delete(`/contacts/${id}`),
    onSuccess: (_result, id) => refresh(client, undefined, { kind: 'contacts', id }),
  })
}

export const contactDeletePreview = (id: number) =>
  api.get<DeletePreview>(`/contacts/${id}/delete-preview`)
