import { useState } from 'react'
import { toast } from 'sonner'
import type { Activity } from '../../api/client'
import { Modal } from '../../components/Modal'
import { ActivityForm } from './ActivityForm'
import { useActivityMutations, type ActivityTarget } from './api'

/** Log, edit, delete and complete activities for one record's page (A2, A4). */
export function useActivityActions(target: ActivityTarget | null) {
  const [editing, setEditing] = useState<Activity | 'new' | null>(null)
  const { log, edit, remove } = useActivityMutations()

  const dialog = (
    <Modal
      open={editing !== null}
      onOpenChange={(open) => !open && setEditing(null)}
      title={editing === 'new' ? 'Log activity' : 'Edit activity'}
    >
      {editing !== null && (
        <ActivityForm
          activity={editing === 'new' ? null : editing}
          onCancel={() => setEditing(null)}
          onSubmit={async (values) => {
            if (editing === 'new') {
              if (!target) return
              await log.mutateAsync({ target, values })
              toast.success('Activity logged')
            } else {
              await edit.mutateAsync({ id: editing.id, values })
              toast.success('Activity saved')
            }
            setEditing(null)
          }}
        />
      )}
    </Modal>
  )

  return {
    dialog,
    logActivity: () => setEditing('new'),
    editActivity: (activity: Activity) => setEditing(activity),
    deleteActivity: async (activity: Activity) => {
      try {
        await remove.mutateAsync(activity.id)
        toast.success('Activity deleted')
      } catch (error) {
        toast.error((error as Error).message)
      }
    },
    toggleDone: async (activity: Activity, done: boolean) => {
      try {
        await edit.mutateAsync({ id: activity.id, values: { follow_up_done: done } })
      } catch (error) {
        toast.error((error as Error).message)
      }
    },
  }
}
