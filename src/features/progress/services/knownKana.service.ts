/**
 * "Hiragana que já sei" — mark / un-mark kana the user already knows.
 *
 * A known kana is stored as a normal FSRS row in `user_card_progress`
 * (state 'Review', stability ~14d, reps 1, due in 3-14 days, jittered) with
 * `source = 'known'`. No `review_logs` rows are written, so the heatmap and
 * the daily goal stay honest. Learn skips known kana; Review All / Infinite
 * Review pick them up like any other row (due <= now / reps > 0).
 *
 * Source after a real review: the column is left at 'known' (the review
 * upserts in persistReview/saveLesson never write `source`). It is provenance,
 * not a state flag: "undoable" is decided by `isUndoableKnown` (reps <= 1) plus
 * the atomic unmark_known_card function, and Learn's legacy wipe never touches
 * source = 'known' rows.
 */

import { supabase } from '@/lib/supabase'
import type { CardProgress } from '@/types'

export const KNOWN_STABILITY_DAYS = 14
export const KNOWN_DIFFICULTY = 5
export const KNOWN_MIN_DUE_DAYS = 3
export const KNOWN_MAX_DUE_DAYS = 14

const DAY_MS = 24 * 60 * 60 * 1000

/** Row shape written to user_card_progress for a known kana. */
export type KnownProgressRow = Omit<CardProgress, 'id'> & { source: 'known' }

/**
 * Pure: the FSRS row for a card marked as known. `random` is injectable for tests.
 * due = now + a whole number of days in [3, 14], so a batch is spread out
 * instead of all 40 kana falling due on the same day.
 */
export function buildKnownRow(
  userId: string,
  cardId: string,
  now: Date = new Date(),
  random: () => number = Math.random,
): KnownProgressRow {
  const span = KNOWN_MAX_DUE_DAYS - KNOWN_MIN_DUE_DAYS + 1
  const days = KNOWN_MIN_DUE_DAYS + Math.min(span - 1, Math.floor(random() * span))
  return {
    user_id: userId,
    card_id: cardId,
    due: new Date(now.getTime() + days * DAY_MS).toISOString(),
    stability: KNOWN_STABILITY_DAYS,
    difficulty: KNOWN_DIFFICULTY,
    elapsed_days: 0,
    scheduled_days: days,
    reps: 1,
    lapses: 0,
    state: 'Review',
    last_review: now.toISOString(),
    source: 'known',
  }
}

/**
 * True while a known row can still be un-marked: it was never really reviewed since.
 * `reps` is bumped by every real review (and a failed one also adds a lapse / leaves
 * 'Review'), so a row at reps <= 1 with no lapses is still exactly what markKana wrote.
 * The authoritative check is server-side (unmark_known_card also looks at review_logs);
 * this only decides whether to offer the button.
 */
export function isUndoableKnown(
  row: { source?: string; reps: number; lapses?: number; state?: string } | undefined,
): boolean {
  return (
    !!row &&
    row.source === 'known' &&
    row.reps <= 1 &&
    (row.lapses ?? 0) === 0 &&
    (row.state === undefined || row.state === 'Review')
  )
}

async function resolveCardIds(characters: string[]): Promise<Map<string, string>> {
  const { data, error } = await supabase
    .from('cards')
    .select('id, character')
    .eq('type', 'hiragana')
    .in('character', characters)
  if (error) throw error
  return new Map(
    ((data ?? []) as Array<{ id: string; character: string }>).map((c) => [c.character, c.id]),
  )
}

/**
 * Marks kana as known WITHOUT overwriting real progress. Returns how many were marked.
 *
 *  - No progress row yet: inserted as a known row (INSERT ... ON CONFLICT DO NOTHING, so a
 *    row created meanwhile — e.g. by a lesson in another tab — is never overwritten).
 *  - Row is New / Learning / Relearning: promoted in place by an UPDATE that itself filters on
 *    those states (race-safe): state -> Review, stability -> max(current, 14), due
 *    re-jittered, last_review -> now. reps / lapses / difficulty are kept and `source`
 *    is NOT set to 'known', because those cards have real review history.
 *  - Row is Review (or anything else): never touched, even if the client asks.
 */
export async function markKana(userId: string, characters: string[]): Promise<number> {
  if (characters.length === 0) return 0
  const ids = await resolveCardIds(characters)
  const now = new Date()
  const rows = characters
    .map((ch) => ids.get(ch))
    .filter((id): id is string => !!id)
    .map((cardId) => buildKnownRow(userId, cardId, now))
  if (rows.length === 0) return 0

  const { data: inserted, error: insertError } = await supabase
    .from('user_card_progress')
    .upsert(rows, { onConflict: 'user_id,card_id', ignoreDuplicates: true })
    .select('card_id')
  if (insertError) throw insertError
  const insertedIds = new Set(((inserted ?? []) as Array<{ card_id: string }>).map((r) => r.card_id))

  // Rows that already existed: promote the Learning/Relearning ones, group by jittered due
  // so a whole batch costs at most a handful of requests.
  const existing = rows.filter((r) => !insertedIds.has(r.card_id))
  const byDays = new Map<number, string[]>()
  for (const r of existing) {
    const list = byDays.get(r.scheduled_days) ?? []
    list.push(r.card_id)
    byDays.set(r.scheduled_days, list)
  }

  let promoted = 0
  for (const [days, cardIds] of byDays) {
    const common = {
      state: 'Review' as const,
      scheduled_days: days,
      due: new Date(now.getTime() + days * DAY_MS).toISOString(),
      last_review: now.toISOString(),
    }
    // Two guarded UPDATEs so stability = max(current, 14) without reading first.
    const variants: Array<{ patch: Record<string, unknown>; filter: 'lt' | 'gte' }> = [
      { patch: { ...common, stability: KNOWN_STABILITY_DAYS }, filter: 'lt' },
      { patch: common, filter: 'gte' },
    ]
    for (const { patch, filter } of variants) {
      const query = supabase
        .from('user_card_progress')
        .update(patch)
        .eq('user_id', userId)
        .in('card_id', cardIds)
        .in('state', ['New', 'Learning', 'Relearning'])
      const { data, error } = await query[filter]('stability', KNOWN_STABILITY_DAYS).select('card_id')
      if (error) throw error
      promoted += data?.length ?? 0
    }
  }
  return insertedIds.size + promoted
}

/**
 * Un-marks a known kana. One server-side statement (`unmark_known_card`, security
 * invoker so RLS applies) deletes the row only while source = 'known', reps <= 1 and
 * there is no review_logs row for the card — atomically, so a review landing between a
 * check and the delete can't be lost. Returns true when a row was removed.
 */
export async function unmarkKana(_userId: string, character: string): Promise<boolean> {
  const ids = await resolveCardIds([character])
  const cardId = ids.get(character)
  if (!cardId) return false

  const { data, error } = await supabase.rpc('unmark_known_card', { p_card_id: cardId })
  if (error) throw error
  return data === true
}
