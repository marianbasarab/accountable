import { useCallback, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import type { Contact, ContactStatus } from '../../api/client'
import { Chip } from '../../components/Chip'
import { ConfirmDelete } from '../../components/ConfirmDelete'
import { columnHelper, DataTable } from '../../components/DataTable'
import { Modal } from '../../components/Modal'
import { ErrorPanel, TableSkeleton } from '../../components/States'
import { plural } from '../../lib/format'
import { STATUSES, statusInfo } from '../../lib/stages'
import { useOrganizations } from '../organizations/api'
import { contactDeletePreview, useContacts, useDeleteContact, useSaveContact } from './api'
import { ContactForm } from './ContactForm'

const helper = columnHelper<Contact>()

const columns = [
  helper.accessor('name', {
    header: 'Name',
    sortFn: 'text',
    cell: (info) => (
      <Link to={`/contacts/${info.row.original.id}`} className="font-semibold hover:underline">
        {info.getValue()}
      </Link>
    ),
  }),
  helper.accessor((row) => row.organization_name ?? '', {
    id: 'organization',
    header: 'Organization',
    sortFn: 'text',
    cell: (info) => {
      const row = info.row.original
      return row.organization_id ? (
        <Link
          to={`/organizations/${row.organization_id}`}
          className="text-cerulean-ink hover:underline"
        >
          {row.organization_name}
        </Link>
      ) : (
        <span className="text-ink-muted">No organization</span>
      )
    },
  }),
  helper.accessor((row) => row.job_title ?? '', {
    id: 'job_title',
    header: 'Job title',
    sortFn: 'text',
  }),
  helper.accessor((row) => row.email ?? '', {
    id: 'email',
    header: 'Email',
    sortFn: 'text',
    cell: (info) => <span className="text-ink-muted">{info.getValue()}</span>,
  }),
  helper.accessor((row) => row.phone ?? '', {
    id: 'phone',
    header: 'Phone',
    sortFn: 'text',
    cell: (info) => (
      <span className="num text-[13px] whitespace-nowrap text-ink-muted">{info.getValue()}</span>
    ),
  }),
  helper.accessor((row) => statusInfo(row.status).label, {
    id: 'status',
    header: 'Status',
    sortFn: 'text',
    cell: (info) => <Chip status={info.row.original.status} />,
  }),
]

type Filter = ContactStatus | 'all'

/** C2: All, Leads, Qualified or Customers, with a count on each. */
function StatusFilter({
  value,
  onChange,
  contacts,
}: {
  value: Filter
  onChange: (f: Filter) => void
  contacts: Contact[]
}) {
  const options: { id: Filter; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: contacts.length },
    ...STATUSES.map((s) => ({
      id: s.id as Filter,
      label: s.plural,
      count: contacts.filter((c) => c.status === s.id).length,
    })),
  ]
  return (
    <div
      role="group"
      aria-label="Filter by status"
      className="flex gap-1 rounded-control bg-field p-1 shadow-[inset_0_0_0_1px_var(--color-input-line)]"
    >
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
          className={`flex h-7 items-center gap-1.5 rounded-[6px] px-3 text-[13px] font-semibold ${
            value === option.id ? 'bg-midnight text-white' : 'text-ink-muted hover:text-ink'
          }`}
        >
          {option.label}
          <span
            className={`num text-[12px] font-medium ${value === option.id ? 'text-sea-green' : ''}`}
          >
            {option.count}
          </span>
        </button>
      ))}
    </div>
  )
}

export function ContactsPage() {
  const contacts = useContacts()
  const organizations = useOrganizations()
  const save = useSaveContact()
  const remove = useDeleteContact()
  const [filter, setFilter] = useState<Filter>('all')
  const [editing, setEditing] = useState<Contact | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Contact | null>(null)
  const [focusId, setFocusId] = useState<number | null>(null)

  const onEdit = useCallback((row: Contact) => setEditing(row), [])
  const onDelete = useCallback((row: Contact) => setDeleting(row), [])
  const all = useMemo(() => contacts.data ?? [], [contacts.data])
  const rows = useMemo(
    () => (filter === 'all' ? all : all.filter((c) => c.status === filter)),
    [all, filter],
  )

  if (contacts.isPending) return <TableSkeleton />
  if (contacts.isError) return <ErrorPanel what="contacts" onRetry={() => contacts.refetch()} />

  return (
    <>
      <DataTable
        title="Contacts"
        accent={plural(all.length, 'contact')}
        noun={{ singular: 'contact', plural: 'contacts' }}
        rows={rows}
        columns={columns}
        hrefFor={(row) => `/contacts/${row.id}`}
        onAdd={() => setEditing('new')}
        onEdit={onEdit}
        onDelete={onDelete}
        filters={<StatusFilter value={filter} onChange={setFilter} contacts={all} />}
        filterKey={filter}
        filterName={filter === 'all' ? undefined : statusInfo(filter).plural}
        focusId={focusId}
      />
      <Modal
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        title={editing === 'new' ? 'Add contact' : 'Edit contact'}
      >
        {editing !== null && (
          <ContactForm
            contact={editing === 'new' ? null : editing}
            organizations={organizations.data ?? []}
            onCancel={() => setEditing(null)}
            onSubmit={async (values) => {
              const saved = await save.mutateAsync({
                id: editing === 'new' ? undefined : editing.id,
                values,
              })
              toast.success(editing === 'new' ? 'Contact added' : 'Contact saved')
              if (editing === 'new') {
                if (filter !== 'all' && filter !== saved.status) setFilter('all')
                setFocusId(saved.id)
              }
              setEditing(null)
            }}
          />
        )}
      </Modal>
      <ConfirmDelete
        kind="contact"
        target={deleting}
        onClose={() => setDeleting(null)}
        loadPreview={contactDeletePreview}
        onConfirm={async (id) => {
          await remove.mutateAsync(id)
          toast.success('Contact deleted')
        }}
      />
    </>
  )
}
