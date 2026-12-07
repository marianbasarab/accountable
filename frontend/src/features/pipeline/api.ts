import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, type Deal, type Stage } from '../../api/client'
import { dateInput } from '../../lib/format'
import { refresh } from '../../lib/queries'
import { stageInfo } from '../../lib/stages'
import { moveDeal } from './board'

type Move = { id: number; stage: Stage; index: number; fromStage: Stage }

/** Moves a card at once in the cached deals (P4), sends the move, and puts the cache back if it fails. */
export function useMoveDeal() {
  const client = useQueryClient()
  const mutation = useMutation({
    mutationFn: ({ id, stage, index }: Move & { snapshot: Deal[] | undefined }) =>
      api.post<Deal>(`/deals/${id}/move`, { stage, index }),
    onError: (_error, { snapshot }) => {
      client.setQueryData(['deals'], snapshot)
      toast.error("The move wasn't saved. The card is back where it was.")
    },
    onSuccess: (deal, { fromStage }) => {
      if (deal.stage !== fromStage) toast.success(`Deal moved to ${stageInfo(deal.stage).label}`)
    },
    // The server's order replaces the cached one, and every screen refreshes (DB8).
    onSettled: () => refresh(client),
  })

  return (move: Move) => {
    const snapshot = client.getQueryData<Deal[]>(['deals'])
    if (snapshot) {
      void client.cancelQueries({ queryKey: ['deals'] })
      client.setQueryData(['deals'], moveDeal(snapshot, move.id, move.stage, move.index, dateInput(new Date())))
    }
    mutation.mutate({ ...move, snapshot })
  }
}
