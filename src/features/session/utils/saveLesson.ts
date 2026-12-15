/**
 * saveLesson.ts — one-shot, batched persistence of a finished Learn lesson.
 *
 * During a lesson nothing is written. Every answer is kept in memory as a
 * LessonAnswer; when the lesson is finished `saveLesson` computes the final
 * FSRS state per card (chaining the answers in order) and writes:
 *   1. review_logs  — one row per answer, client-generated ids so a retry
 *                     (after a partial failure) cannot create duplicates;
 *   2. user_card_progress — one row per card with the final chained state.
 * Progress goes LAST: a group counts as learnt once its cards have progress
 * rows, so a failure mid-save can never mark the lesson as completed.
 */

import { createEmptyCard, State } from 'ts-fsrs'
import { supabase } from '@/lib/supabase'
import { scheduleNext } from '@/lib/fsrs'
import type { Card as FsrsCard } from '@/lib/fsrs'
import type { CardProgress, FsrsState } from '@/types'
import { dbProgressToFsrsCard } from './persistReview'

export interface LessonAnswer {
  /** Client-generated id (idempotency key for the review_logs row). */
  id: string
  cardId: string
  rating: 'Good' | 'Again'
  at: Date
}

export interface LessonWrites {
  progressRows: Array<Record<string, unknown>>
  logRows: Array<Record<string, unknown>>
}

const STATE_NAMES: Record<number, FsrsState> = {
  [State.New]: 'New',
  [State.Learning]: 'Learning',
  [State.Review]: 'Review',
  [State.Relearning]: 'Relearning',
}

/**
 * Pure: chains the FSRS state of each card through its answers, in the order
 * they were given, and returns the rows to write. `existing` holds any
 * progress already stored for the cards (normally empty for a fresh lesson).
 */
export function buildLessonWrites(
  userId: string,
  answers: LessonAnswer[],
  existing: Map<string, CardProgress> = new Map(),
): LessonWrites {
  const chained = new Map<string, { card: FsrsCard; last: Date }>()

  for (const answer of answers) {
    const prev = chained.get(answer.cardId)?.card
    const base: FsrsCard =
      prev ??
      (existing.has(answer.cardId)
        ? dbProgressToFsrsCard(existing.get(answer.cardId)!)
        : createEmptyCard())
    chained.set(answer.cardId, {
      card: scheduleNext(base, answer.rating, answer.at),
      last: answer.at,
    })
  }

  const progressRows = [...chained.entries()].map(([cardId, { card, last }]) => ({
    user_id: userId,
    card_id: cardId,
    due: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    reps: card.reps,
    lapses: card.lapses,
    state: STATE_NAMES[card.state] ?? 'New',
    last_review: last.toISOString(),
  }))

  const logRows = answers.map((a) => ({
    id: a.id,
    user_id: userId,
    card_id: a.cardId,
    rating: a.rating,
    reviewed_at: a.at.toISOString(),
    was_correct: a.rating !== 'Again',
  }))

  return { progressRows, logRows }
}

/**
 * Step 1 — snapshot + compute. Reads any existing progress for the lesson's
 * cards and chains the answers ONCE. The returned payload must be reused
 * verbatim for every retry: recomputing from a fresh read after a write that
 * "failed" on the client but landed on the server would chain the answers
 * on top of themselves (double reps/stability/due).
 */
export async function prepareLessonWrites(
  userId: string,
  answers: LessonAnswer[],
): Promise<LessonWrites> {
  const cardIds = [...new Set(answers.map((a) => a.cardId))]
  if (cardIds.length === 0) return { progressRows: [], logRows: [] }

  const { data: existingRows, error: fetchError } = await supabase
    .from('user_card_progress')
    .select('*')
    .eq('user_id', userId)
    .in('card_id', cardIds)
  if (fetchError) throw fetchError

  const existing = new Map<string, CardProgress>(
    ((existingRows ?? []) as CardProgress[]).map((r) => [r.card_id, r]),
  )
  return buildLessonWrites(userId, answers, existing)
}

/**
 * Step 2 — write a precomputed payload. Idempotent: logs are upserted by
 * their client-generated id (ignoreDuplicates) and progress by (user_id, card_id)
 * with absolute values, so re-sending the same payload is always safe.
 * Throws on any failure (caller shows retry).
 */
export async function writeLesson(writes: LessonWrites): Promise<void> {
  if (writes.logRows.length === 0) return

  const { error: logError } = await supabase
    .from('review_logs')
    .upsert(writes.logRows, { onConflict: 'id', ignoreDuplicates: true })
  if (logError) throw logError

  const { error: progressError } = await supabase
    .from('user_card_progress')
    .upsert(writes.progressRows, { onConflict: 'user_id,card_id' })
  if (progressError) throw progressError
}

/** Convenience: prepare + write in one call (single attempt). */
export async function saveLesson(userId: string, answers: LessonAnswer[]): Promise<void> {
  if (answers.length === 0) return
  await writeLesson(await prepareLessonWrites(userId, answers))
}

/**
 * Best-effort cleanup for the "logs landed, progress failed, user left" case:
 * removes the lesson's log rows so no history exists for a lesson that was
 * never completed. Errors are ignored.
 *
 * Safety check first: a write whose response was lost may actually have landed
 * completely. If the stored progress for the payload's cards matches the rows
 * we wrote (same reps and last_review), the lesson IS saved: keep everything
 * and return 'landed' so the caller can refresh its caches.
 */
export async function discardLessonLogs(writes: LessonWrites): Promise<'landed' | 'discarded'> {
  const ids = writes.logRows.map((r) => r.id as string)
  if (ids.length === 0) return 'discarded'
  try {
    if (writes.progressRows.length > 0) {
      const { data, error } = await supabase
        .from('user_card_progress')
        .select('card_id, reps, last_review')
        .eq('user_id', writes.progressRows[0].user_id as string)
        .in('card_id', writes.progressRows.map((r) => r.card_id as string))
      if (!error && data) {
        const stored = new Map(
          (data as Array<{ card_id: string; reps: number; last_review: string | null }>).map(
            (r) => [r.card_id, r],
          ),
        )
        const landed = writes.progressRows.every((w) => {
          const s = stored.get(w.card_id as string)
          return (
            !!s &&
            s.reps === w.reps &&
            !!s.last_review &&
            new Date(s.last_review).getTime() === new Date(w.last_review as string).getTime()
          )
        })
        if (landed) return 'landed'
      }
    }
    await supabase.from('review_logs').delete().in('id', ids)
  } catch {
    /* best effort */
  }
  return 'discarded'
}
