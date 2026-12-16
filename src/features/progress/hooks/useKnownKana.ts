import { useMutation, useQueryClient } from '@tanstack/react-query'

import { markKana, unmarkKana } from '../services/knownKana.service'

/**
 * Refresh only what derives from user_card_progress: home + progress data, the
 * learnt-counts that enable Infinite Review, and the infinite pools. A cached Learn plan was
 * built from the old progress, so that one key is dropped (it is a one-lesson snapshot with
 * staleTime Infinity). Review All queues only hold due cards, which a mark never changes.
 */
function useRefreshAfterChange() {
  const queryClient = useQueryClient()
  return async () => {
    queryClient.removeQueries({ queryKey: ['session', 'teaching-plan'] })
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['progress'] }),
      queryClient.invalidateQueries({ queryKey: ['home'] }),
      queryClient.invalidateQueries({ queryKey: ['session', 'learnt-counts'] }),
      queryClient.invalidateQueries({ queryKey: ['session', 'infinite'] }),
    ])
  }
}

/** Marks the given characters as "já sei" (one batched upsert). */
export function useMarkKnown(userId: string | undefined) {
  const refresh = useRefreshAfterChange()
  return useMutation({
    mutationFn: async (characters: string[]) => {
      if (!userId) throw new Error('Not signed in')
      return markKana(userId, characters)
    },
    onSuccess: refresh,
  })
}

/** Undoes a "já sei" mark (only works while the row is still an unreviewed known row). */
export function useUnmarkKnown(userId: string | undefined) {
  const refresh = useRefreshAfterChange()
  return useMutation({
    mutationFn: async (character: string) => {
      if (!userId) throw new Error('Not signed in')
      return unmarkKana(userId, character)
    },
    onSuccess: refresh,
  })
}
