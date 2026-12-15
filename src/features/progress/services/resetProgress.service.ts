/**
 * Delete every row this user owns in `user_card_progress` and `review_logs`,
 * leaving the account as if it were brand new (no FSRS state, no review history).
 *
 * Safety: RLS policies on both tables restrict writes to `user_id = auth.uid()`,
 * so this can only delete the caller's own rows.
 *
 * Silent no-op guard: with RLS, a DELETE that no policy allows does NOT error —
 * it just matches 0 rows. So we delete with `.select('id')` (returns the rows
 * actually removed). If nothing came back we count what is still there and
 * throw only when rows remain — an already-empty account (e.g. a second tab
 * reset it first) is a legitimate success, not a failure.
 */

import { supabase } from '@/lib/supabase'
import { t } from '@/lib/constants/strings'

type ResetTable = 'user_card_progress' | 'review_logs'

async function deleteAllRows(table: ResetTable, userId: string): Promise<void> {
  const { data, error } = await supabase.from(table).delete().eq('user_id', userId).select('id')
  if (error) throw error
  if ((data?.length ?? 0) > 0) return

  const { count, error: countError } = await supabase
    .from(table)
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
  if (countError) throw countError
  if ((count ?? 0) > 0) throw new Error(t.resetProgress.errorToast)
}

export async function resetAllProgressForUser(userId: string): Promise<void> {
  // review_logs first: if the second delete is the one that fails, the
  // learnt state (user_card_progress) is still intact and the user can retry.
  await deleteAllRows('review_logs', userId)
  await deleteAllRows('user_card_progress', userId)
}
