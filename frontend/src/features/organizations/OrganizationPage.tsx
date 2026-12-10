import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { isNotFound } from '../../api/client'
import { Button } from '../../components/Button'
import { Chip } from '../../components/Chip'
import { ConfirmDelete } from '../../components/ConfirmDelete'
import { Modal } from '../../components/Modal'
import { Panel } from '../../components/Panel'
import {
  DetailList,
  Muted,
  RecordColumns,
  RecordHeader,
  RecordLink,
  RecordSkeleton,
} from '../../components/Record'
import { addedByItems } from '../../components/AddedBy'
import { ErrorPanel, NotFound, PanelSkeleton } from '../../components/States'
import { Timeline } from '../../components/Timeline'
import { formatMoney, plural } from '../../lib/format'
import { useActivityActions } from '../activities/ActivityDialog'
import { useDealDialog } from '../deals/DealDialog'
import { DealList } from '../deals/DealList'
import {
  organizationDeletePreview,
  useDeleteOrganization,
  useOrganization,
  useOrganizationTimeline,
  useSaveOrganization,
} from './api'
import { OrganizationForm } from './OrganizationForm'

export function OrganizationPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const organization = useOrganization(id)
  const timeline = useOrganizationTimeline(id)
  const save = useSaveOrganization()
  const remove = useDeleteOrganization()
  const { openDealForm } = useDealDialog()
  const activities = useActivityActions(null)
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)

  if (Number.isNaN(id) || isNotFound(organization.error)) return <NotFound />
  if (organization.isPending) return <RecordSkeleton />
  if (organization.isError)
    return <ErrorPanel what="this organization" onRetry={() => organization.refetch()} />
  const org = organization.data

  return (
    <>
      <RecordHeader
        kind="Organization"
        name={org.name}
        chips={
          org.industry && (
            <span className="rounded-[6px] bg-page px-2 py-0.5 text-[12px] font-medium text-ink-muted">
              {org.industry}
            </span>
          )
        }
        subtitle={
          org.website ? (
            <a
              href={org.website}
              target="_blank"
              rel="noreferrer"
              className="text-cerulean-ink hover:underline"
            >
              {org.website.replace(/^https?:\/\//, '')}
            </a>
          ) : null
        }
        onEdit={() => setEditing(true)}
        onDelete={() => setDeleting(true)}
      />
      <RecordColumns
        left={
          <>
            <Panel title="Details">
              <DetailList
                items={[
                  { label: 'Industry', value: org.industry ?? <Muted>Not set</Muted> },
                  { label: 'Website', value: org.website ?? <Muted>Not set</Muted> },
                  {
                    label: 'Open pipeline',
                    value: <span className="num">{formatMoney(org.open_pipeline)}</span>,
                  },
                  {
                    label: 'Notes',
                    value: org.notes ? (
                      <span className="whitespace-pre-line">{org.notes}</span>
                    ) : (
                      <Muted>No notes</Muted>
                    ),
                  },
                  ...addedByItems(org),
                ]}
              />
            </Panel>
            <Panel title="Contacts" subtitle={plural(org.contacts.length, 'contact')}>
              {org.contacts.length === 0 ? (
                <Muted>No contacts at this organization yet.</Muted>
              ) : (
                <ul className="flex flex-col">
                  {org.contacts.map((contact) => (
                    <li
                      key={contact.id}
                      className="flex items-center justify-between gap-3 border-b border-faint py-2.5 last:border-b-0"
                    >
                      <div className="min-w-0">
                        <RecordLink to={`/contacts/${contact.id}`}>{contact.name}</RecordLink>
                        {contact.job_title && (
                          <p className="text-[12px] text-ink-muted">{contact.job_title}</p>
                        )}
                      </div>
                      <Chip status={contact.status} />
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel
              title="Deals"
              subtitle={plural(org.deals.length, 'deal')}
              actions={
                <Button size="sm" onClick={() => openDealForm({ organizationId: org.id })}>
                  <Plus size={14} aria-hidden="true" />
                  Add deal
                </Button>
              }
            >
              <DealList deals={org.deals} />
            </Panel>
          </>
        }
        right={
          <Panel
            title="Timeline"
            subtitle="Everything logged on its contacts and deals, newest first"
          >
            {timeline.isPending ? (
              <PanelSkeleton className="shadow-none" />
            ) : timeline.isError ? (
              <ErrorPanel what="the timeline" onRetry={() => timeline.refetch()} />
            ) : (
              <Timeline
                entries={timeline.data}
                context={{ kind: 'organization', id }}
                onToggleDone={activities.toggleDone}
                onEdit={activities.editActivity}
                onDelete={activities.deleteActivity}
              />
            )}
          </Panel>
        }
      />
      {activities.dialog}
      <Modal open={editing} onOpenChange={setEditing} title="Edit organization">
        <OrganizationForm
          organization={org}
          onCancel={() => setEditing(false)}
          onSubmit={async (values) => {
            await save.mutateAsync({ id, values })
            toast.success('Organization saved')
            setEditing(false)
          }}
        />
      </Modal>
      <ConfirmDelete
        kind="organization"
        target={deleting ? org : null}
        onClose={() => setDeleting(false)}
        loadPreview={organizationDeletePreview}
        onConfirm={async () => {
          await remove.mutateAsync(id)
          toast.success('Organization deleted')
          navigate('/organizations')
        }}
      />
    </>
  )
}
