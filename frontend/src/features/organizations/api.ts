import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  api,
  type Activity,
  type DeletePreview,
  type Organization,
  type OrganizationCreate,
  type OrganizationDetail,
  type OrganizationUpdate,
} from '../../api/client'
import { refresh } from '../../lib/queries'

export function useOrganizations(enabled = true) {
  return useQuery({
    queryKey: ['organizations'],
    queryFn: () => api.get<Organization[]>('/organizations'),
    enabled,
  })
}

export function useOrganization(id: number) {
  return useQuery({
    queryKey: ['organizations', id],
    queryFn: () => api.get<OrganizationDetail>(`/organizations/${id}`),
  })
}

export function useOrganizationTimeline(id: number) {
  return useQuery({
    queryKey: ['activities', 'organizations', id],
    queryFn: () => api.get<Activity[]>(`/organizations/${id}/timeline`),
  })
}

export function useSaveOrganization() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({
      id,
      values,
    }: {
      id?: number
      values: OrganizationCreate | OrganizationUpdate
    }) =>
      id
        ? api.patch<Organization>(`/organizations/${id}`, values)
        : api.post<Organization>('/organizations', values),
    // A name change shows on contacts and deals too.
    onSuccess: () => refresh(client),
  })
}

export function useDeleteOrganization() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api.delete(`/organizations/${id}`),
    onSuccess: (_result, id) => refresh(client, undefined, { kind: 'organizations', id }),
  })
}

export const organizationDeletePreview = (id: number) =>
  api.get<DeletePreview>(`/organizations/${id}/delete-preview`)
