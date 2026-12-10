import { Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { isNotFound, type ContactDetail } from '../../api/client'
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
import { plural } from '../../lib/format'
import { useActivityActions } from '../activities/ActivityDialog'
import { useDealDialog } from '../deals/DealDialog'
import { DealList } from '../deals/DealList'
import { useOrganizations } from '../organizations/api'
import {
  contactDeletePreview,
  useContact,
  useContactTimeline,
  useDeleteContact,
  useSaveContact,
} from './api'
import { ContactForm } from './ContactForm'

export function ContactPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const contact = useContact(id)
  const timeline = useContactTimeline(id)
  const save = useSaveContact()
  const remove = useDeleteContact()
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const organizations = useOrganizations(editing)
  const { openDealForm } = useDealDialog()
  const activities = useActivityActions({ kind: 'contacts', id })

  if (Number.isNaN(id) || isNotFound(contact.error)) return <NotFound />
  if (contact.isPending) return <RecordSkeleton />
  if (contact.isError) return <ErrorPanel what="this contact" onRetry={() => contact.refetch()} />
  const person = contact.data

  return (
    <>
      <RecordHeader
        kind="Contact"
        name={person.name}
        chips={<Chip status={person.status} />}
        subtitle={<ContactSubtitle person={person} />}
        onEdit={() => setEditing(true)}
        onDelete={() => setDeleting(true)}
      />
      <RecordColumns
        left={
          <>
            <ContactDetails person={person} />
            <Panel
              title="Deals"
              subtitle={`Main contact on ${plural(person.deals.length, 'deal')}`}
              actions={
                person.organization_id ? (
                  <Button
                    size="sm"
                    onClick={() =>
                      openDealForm({ organizationId: person.organization_id!, contactId: id })
                    }
                  >
                    <Plus size={14} aria-hidden="true" />
                    Add deal
                  </Button>
                ) : null
              }
            >
              <DealList deals={person.deals} empty="Not the main contact on any deal." />
            </Panel>
          </>
        }
        right={
          <Panel
            title="Timeline"
            subtitle="Logged on them and on their deals, newest first"
            actions={
              <Button variant="primary" size="sm" onClick={activities.logActivity}>
                <Plus size={14} aria-hidden="true" />
                Log activity
              </Button>
            }
          >
            {timeline.isPending ? (
              <PanelSkeleton className="shadow-none" />
            ) : timeline.isError ? (
              <ErrorPanel what="the timeline" onRetry={() => timeline.refetch()} />
            ) : (
              <Timeline
                entries={timeline.data}
                context={{ kind: 'contact', id }}
                onToggleDone={activities.toggleDone}
                onEdit={activities.editActivity}
                onDelete={activities.deleteActivity}
              />
            )}
          </Panel>
        }
      />
      {activities.dialog}
      <Modal open={editing} onOpenChange={setEditing} title="Edit contact">
        {organizations.data ? (
          <ContactForm
            contact={person}
            organizations={organizations.data}
            onCancel={() => setEditing(false)}
            onSubmit={async (values) => {
              await save.mutateAsync({ id, values })
              toast.success('Contact saved')
              setEditing(false)
            }}
          />
        ) : (
          <p className="py-6 text-ink-muted">Loading</p>
        )}
      </Modal>
      <ConfirmDelete
        kind="contact"
        target={deleting ? person : null}
        onClose={() => setDeleting(false)}
        loadPreview={contactDeletePreview}
        onConfirm={async () => {
          await remove.mutateAsync(id)
          toast.success('Contact deleted')
          navigate('/contacts')
        }}
      />
    </>
  )
}

function ContactSubtitle({ person }: { person: ContactDetail }) {
  return (
    <>
      {person.job_title && (
        <>
          <span>{person.job_title}</span>
          <span aria-hidden="true" className="mx-1.5">
            ·
          </span>
        </>
      )}
      <OrganizationLink person={person} empty={<span>No organization</span>} />
    </>
  )
}

function ContactDetails({ person }: { person: ContactDetail }) {
  const notSet = <Muted>Not set</Muted>
  return (
    <Panel title="Details">
      <DetailList
        items={[
          {
            label: 'Email',
            value: person.email ? (
              <a href={`mailto:${person.email}`} className="text-cerulean-ink hover:underline">
                {person.email}
              </a>
            ) : (
              notSet
            ),
          },
          {
            label: 'Phone',
            value: person.phone ? <span className="num">{person.phone}</span> : notSet,
          },
          { label: 'Job title', value: person.job_title ?? notSet },
          {
            label: 'Organization',
            value: <OrganizationLink person={person} empty={<Muted>No organization</Muted>} />,
          },
          { label: 'Status', value: <Chip status={person.status} /> },
          ...addedByItems(person),
        ]}
      />
    </Panel>
  )
}

function OrganizationLink({ person, empty }: { person: ContactDetail; empty: ReactNode }) {
  if (!person.organization_id) return empty
  return (
    <RecordLink to={`/organizations/${person.organization_id}`}>
      {person.organization_name}
    </RecordLink>
  )
}
