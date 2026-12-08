import { useCallback, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import type { Organization } from '../../api/client'
import { ConfirmDelete } from '../../components/ConfirmDelete'
import { columnHelper, DataTable } from '../../components/DataTable'
import { Modal } from '../../components/Modal'
import { ErrorPanel, TableSkeleton } from '../../components/States'
import { formatMoney, plural } from '../../lib/format'
import {
  organizationDeletePreview,
  useDeleteOrganization,
  useOrganizations,
  useSaveOrganization,
} from './api'
import { OrganizationForm } from './OrganizationForm'

const helper = columnHelper<Organization>()

const columns = [
  helper.accessor('name', {
    header: 'Name',
    sortFn: 'text',
    cell: (info) => (
      <Link to={`/organizations/${info.row.original.id}`} className="font-semibold hover:underline">
        {info.getValue()}
      </Link>
    ),
  }),
  helper.accessor((row) => row.industry ?? '', {
    id: 'industry',
    header: 'Industry',
    sortFn: 'text',
  }),
  helper.accessor((row) => (row.website ?? '').replace(/^https?:\/\//, ''), {
    id: 'website',
    header: 'Website',
    sortFn: 'text',
    cell: (info) => <span className="text-ink-muted">{info.getValue()}</span>,
  }),
  helper.accessor('contact_count', {
    header: 'Contacts',
    sortFn: 'basic',
    enableGlobalFilter: false,
    meta: { align: 'right' },
    cell: (info) => <span className="num">{info.getValue()}</span>,
  }),
  helper.accessor('open_deal_count', {
    header: 'Open deals',
    sortFn: 'basic',
    enableGlobalFilter: false,
    meta: { align: 'right' },
    cell: (info) => <span className="num">{info.getValue()}</span>,
  }),
  helper.accessor('open_pipeline', {
    header: 'Open pipeline',
    sortFn: 'basic',
    enableGlobalFilter: false,
    meta: { align: 'right' },
    cell: (info) => <span className="num">{formatMoney(info.getValue())}</span>,
  }),
]

export function OrganizationsPage() {
  const organizations = useOrganizations()
  const save = useSaveOrganization()
  const remove = useDeleteOrganization()
  const [editing, setEditing] = useState<Organization | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Organization | null>(null)
  const [focusId, setFocusId] = useState<number | null>(null)

  const onEdit = useCallback((row: Organization) => setEditing(row), [])
  const onDelete = useCallback((row: Organization) => setDeleting(row), [])
  const rows = useMemo(() => organizations.data ?? [], [organizations.data])

  if (organizations.isPending) return <TableSkeleton />
  if (organizations.isError)
    return <ErrorPanel what="organizations" onRetry={() => organizations.refetch()} />

  return (
    <>
      <DataTable
        title="Organizations"
        accent={plural(rows.length, 'organization')}
        noun={{ singular: 'organization', plural: 'organizations' }}
        rows={rows}
        columns={columns}
        hrefFor={(row) => `/organizations/${row.id}`}
        onAdd={() => setEditing('new')}
        onEdit={onEdit}
        onDelete={onDelete}
        focusId={focusId}
      />
      <Modal
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        title={editing === 'new' ? 'Add organization' : 'Edit organization'}
      >
        {editing !== null && (
          <OrganizationForm
            organization={editing === 'new' ? null : editing}
            onCancel={() => setEditing(null)}
            onSubmit={async (values) => {
              const saved = await save.mutateAsync({
                id: editing === 'new' ? undefined : editing.id,
                values,
              })
              toast.success(editing === 'new' ? 'Organization added' : 'Organization saved')
              if (editing === 'new') setFocusId(saved.id)
              setEditing(null)
            }}
          />
        )}
      </Modal>
      <ConfirmDelete
        kind="organization"
        target={deleting}
        onClose={() => setDeleting(null)}
        loadPreview={organizationDeletePreview}
        onConfirm={async (id) => {
          await remove.mutateAsync(id)
          toast.success('Organization deleted')
        }}
      />
    </>
  )
}
