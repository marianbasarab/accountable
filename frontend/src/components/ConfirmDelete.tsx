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
      const activities = preview.activities > 0 ? ` and their ${plural(preview.activities, 'activity', 'activities')}` : ''
      parts.push(`This also deletes its ${plural(preview.deals, 'deal')}${activities}.`)
    }
    if (preview.contacts > 0) {
      parts.push(`Its ${plural(preview.contacts, 'contact')} ${preview.contacts === 1 ? 'stays' : 'stay'}, with no organization.`)
    }
  } else if (kind === 'contact') {
    if (preview.activities > 0) {
      parts.push(`This also deletes their ${plural(preview.activities, 'activity', 'activities')}.`)
    }
    if (preview.deals > 0) {
      parts.push(`Their ${plural(preview.deals, 'deal')} ${preview.deals === 1 ? 'stays' : 'stay'}, with no main contact.`)
    }
  } else if (preview.activities > 0) {
    parts.push(`This also deletes its ${plural(preview.activities, 'activity', 'activities')}.`)
  }
  return parts.join(' ')
}

type ConfirmDeleteProps = {
  kind: DeleteKind
  /** The record to delete, or null when closed. */
  target: { id: number; name: string } | null
  onClose: () => void
  loadPreview: (id: number) => Promise<DeletePreview>
  onConfirm: (id: number) => Promise<void>
}

/** Loads the preview, says what will happen, and deletes only on confirm (T5). */
export function ConfirmDelete({ kind, target, onClose, loadPreview, onConfirm }: ConfirmDeleteProps) {
  const [preview, setPreview] = useState<DeletePreview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setPreview(null)
    setError(null)
    if (!target) return
    let current = true
    loadPreview(target.id)
      .then((result) => current && setPreview(result))
      .catch((reason: Error) => current && setError(reason.message))
    return () => {
      current = false
    }
  }, [target, loadPreview])

  const confirm = async () => {
    if (!target) return
    setBusy(true)
    try {
      await onConfirm(target.id)
      onClose()
    } catch (reason) {
      setError((reason as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AlertDialog.Root open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-40 bg-midnight/30" />
        <AlertDialog.Content className="panel fixed top-[20vh] left-1/2 z-50 w-[calc(100vw-32px)] max-w-md -translate-x-1/2 px-6 py-5 focus:outline-none">
          <AlertDialog.Title className="text-panel-title font-semibold">Delete {kind}</AlertDialog.Title>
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
