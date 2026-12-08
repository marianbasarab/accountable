import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'

type ModalProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children: ReactNode
  width?: string
}

/** A dialog with a title, for the forms. Focus and the keyboard are handled by Radix. */
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  width = 'max-w-lg',
}: ModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-overlay" />
        <Dialog.Content
          className={`panel-raised fixed top-[8vh] left-1/2 z-50 max-h-[84vh] w-[calc(100vw-32px)] ${width} -translate-x-1/2 overflow-y-auto px-6 py-5 focus:outline-none`}
          {...(description ? {} : { 'aria-describedby': undefined })}
        >
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="text-panel-title font-semibold">{title}</Dialog.Title>
              {description && (
                <Dialog.Description className="mt-1 text-ink-muted">
                  {description}
                </Dialog.Description>
              )}
            </div>
            <Dialog.Close
              className="rounded-control p-1 text-ink-muted hover:bg-ghost"
              aria-label="Close"
            >
              <X size={18} />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
