import { useMutation, useQueryClient } from '@tanstack/react-query'

import { resetAllProgressForUser } from '../services/resetProgress.service'
import { useAppStore } from '@/lib/store'

/**
 * Mutation hook to wipe all FSRS progress + review history for the current user.
 * On success, invalidates every cached query so home / progress / session screens
 * refetch their now-empty data, and clears the in-memory session/daily-progress
 * Zustand state so a mid-session reset doesn't leave stale counters until reload.
 */
export function useResetProgress(userId: string | undefined) {
  const queryClient = useQueryClient()
  const clearStudySession = useAppStore((s) => s.clearStudySession)
  const resetDailyProgress = useAppStore((s) => s.resetDailyProgress)

  return useMutation({
    mutationFn: async () => {
      if (!userId) throw new Error('Not signed in')
      await resetAllProgressForUser(userId)
    },
    onSuccess: async () => {
      // Drop cached session plans outright (they are never refetched on their own).
      queryClient.removeQueries({ queryKey: ['session'] })
      await queryClient.invalidateQueries()
      clearStudySession()
      resetDailyProgress()
    },
  })
}
