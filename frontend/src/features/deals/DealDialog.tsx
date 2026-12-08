import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { toast } from 'sonner'
import type { Deal, DealCreate, DealUpdate, Stage } from '../../api/client'
import { Modal } from '../../components/Modal'
import { useContacts } from '../contacts/api'
import { useOrganizations } from '../organizations/api'
import { useSaveDeal } from './api'
import { DealForm } from './DealForm'

export type DealFormOptions = {
  deal?: Deal
  stage?: Stage
  organizationId?: number
  contactId?: number
}

type DealListener = (deal: Deal) => void

type DealDialogValue = {
  openDealForm: (options?: DealFormOptions) => void
  /** Calls `listener` with every deal added through the form, wherever it was opened. Returns the unsubscribe. */
  onDealAdded: (listener: DealListener) => () => void
}

const DealDialogContext = createContext<DealDialogValue>({
  openDealForm: () => {},
  onDealAdded: () => () => {},
})

export function useDealDialog() {
  return useContext(DealDialogContext)
}

/** Only the fields that changed, so the backend's rules see what the person changed (R1, R2). */
export function changedFields(deal: Deal, values: DealCreate): DealUpdate {
  const changes: DealUpdate = {}
  const keys = [
    'name',
    'organization_id',
    'contact_id',
    'stage',
    'value',
    'probability',
    'close_date',
  ] as const
  for (const key of keys) {
    if (values[key] !== deal[key]) (changes as Record<string, unknown>)[key] = values[key]
  }
  if (changes.stage !== undefined) changes.probability = values.probability
  return changes
}

/** The deal form in a dialog, opened from the top bar (G8), a pipeline column (P7) or a page. */
export function DealDialogProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<DealFormOptions | null>(null)
  const open = options !== null
  const organizations = useOrganizations(open)
  const contacts = useContacts(open)
  const save = useSaveDeal()

  const listeners = useRef(new Set<DealListener>())

  const openDealForm = useCallback((next: DealFormOptions = {}) => setOptions(next), [])
  const onDealAdded = useCallback((listener: DealListener) => {
    listeners.current.add(listener)
    return () => {
      listeners.current.delete(listener)
    }
  }, [])
  const value = useMemo(() => ({ openDealForm, onDealAdded }), [openDealForm, onDealAdded])
  const deal = options?.deal

  const submit = async (values: DealCreate) => {
    const saved = await save.mutateAsync(
      deal ? { id: deal.id, values: changedFields(deal, values) } : { values },
    )
    toast.success(deal ? 'Deal saved' : 'Deal added')
    if (!deal) listeners.current.forEach((listener) => listener(saved))
    setOptions(null)
  }

  return (
    <DealDialogContext.Provider value={value}>
      {children}
      <Modal
        open={open}
        onOpenChange={(next) => !next && setOptions(null)}
        title={deal ? 'Edit deal' : 'Add deal'}
      >
        {open &&
          (organizations.data && contacts.data ? (
            <DealForm
              deal={deal}
              stage={options.stage}
              organizationId={options.organizationId}
              contactId={options.contactId}
              organizations={organizations.data}
              contacts={contacts.data}
              onSubmit={submit}
              onCancel={() => setOptions(null)}
            />
          ) : (
            <p className="py-6 text-ink-muted">
              {organizations.isError || contacts.isError
                ? "Couldn't load the lists. Close and try again."
                : 'Loading'}
            </p>
          ))}
      </Modal>
    </DealDialogContext.Provider>
  )
}
