import * as AlertDialog from '@radix-ui/react-alert-dialog'
import { useEffect, useState } from 'react'
import type { DeletePreview } from '../api/client'
import { plural } from '../lib/format'
import { Button, buttonClass } from './Button'

export type DeleteKind = 'organization' | 'contact' | 'deal'

/** The confirmation's sentence from the preview's counts, zero counts left out (D1 to D4). */
export function deleteMessage(kind: DeleteKind, preview: DeletePreview): string {
  const parts = [`Delete ${preview.name}?`]
  if (kind === 'organization') {
    if (preview.deals > 0) {
      const activities =
        preview.activities > 0
          ? ` and their ${plural(preview.activities, 'activity', 'activities')}`
          : ''
      parts.push(`This also deletes its ${plural(preview.deals, 'deal')}${activities}.`)
    }
    if (preview.contacts > 0) {
      parts.push(
        `Its ${plural(preview.contacts, 'contact')} ${preview.contacts === 1 ? 'stays' : 'stay'}, with no organization.`,
      )
    }
  } else if (kind === 'contact') {
    if (preview.activities > 0) {
      parts.push(`This also deletes their ${plural(preview.activities, 'activity', 'activities')}.`)
    }
    if (preview.deals > 0) {
      parts.push(
        `Their ${plural(preview.deals, 'deal')} ${preview.deals === 1 ? 'stays' : 'stay'}, with no main contact.`,
      )
    }
  } else if (preview.activities > 0) {
    parts.push(`This also deletes its ${plural(preview.activities, 'activity', 'activities')}.`)
  }
  return parts.join(' ')
}

type DeleteTarget = { id: number; name: string }

type ConfirmDeleteProps = {
  kind: DeleteKind
  /** The record to delete, or null when closed. */
  target: DeleteTarget | null
  onClose: () => void
  loadPreview: (id: number) => Promise<DeletePreview>
  onConfirm: (id: number) => Promise<void>
}

/** What the dialog learned about one target: its preview, or why loading or deleting failed. */
type Outcome = { target: DeleteTarget; preview?: DeletePreview; error?: string }

/** Loads the preview, says what will happen, and deletes only on confirm (T5). */
export function ConfirmDelete({
  kind,
  target,
  onClose,
  loadPreview,
  onConfirm,
}: ConfirmDeleteProps) {
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [busy, setBusy] = useState(false)
  // Closing forgets the outcome, so reopening loads a fresh preview.
  if (target === null && outcome !== null) setOutcome(null)
  // An outcome for another target is stale: a new target starts with nothing loaded.
  const current = outcome?.target === target ? outcome : null
  const preview = current?.preview ?? null
  const error = current?.error ?? null

  useEffect(() => {
    if (!target) return
    let live = true
    loadPreview(target.id)
      .then((result) => live && setOutcome({ target, preview: result }))
      .catch((reason: Error) => live && setOutcome({ target, error: reason.message }))
    return () => {
      live = false
    }
  }, [target, loadPreview])

  const confirm = async () => {
    if (!target) return
    setBusy(true)
    try {
      await onConfirm(target.id)
      onClose()
    } catch (reason) {
      setOutcome({ ...current, target, error: (reason as Error).message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <AlertDialog.Root open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-40 bg-overlay" />
        <AlertDialog.Content className="panel-raised fixed top-[20vh] left-1/2 z-50 w-[calc(100vw-32px)] max-w-md -translate-x-1/2 px-6 py-5 focus:outline-none">
          <AlertDialog.Title className="text-panel-title font-semibold">
            Delete {kind}
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-2 min-h-12">
            {preview ? deleteMessage(kind, preview) : error ? '' : `Delete ${target?.name ?? ''}?`}
          </AlertDialog.Description>
          {error && (
            <p role="alert" className="mt-2 text-[13px] font-medium text-raspberry-ink">
              {error}
            </p>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <Button>Cancel</Button>
            </AlertDialog.Cancel>
            <button
              type="button"
              className={buttonClass('danger')}
              onClick={confirm}
              disabled={busy || preview === null}
            >
              Delete {kind}
            </button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
