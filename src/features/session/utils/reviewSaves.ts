/**
 * Background saving of review ratings.
 *
 * Saves of the same card run one after another: a requeued card's second rating
 * must read the progress written by its first.
 */

import type { UIRating } from '@/lib/fsrs'
import { trackPending } from '@/lib/pwa/lessonState'
import { fetchCardProgress, persistReview } from './persistReview'

export const WAIT_TIMEOUT_MS = 5_000

interface Queued {
  /** Resolves when the save stops waiting and starts. */
  turn: Promise<void>
  save: Promise<void>
}

const lastByCard = new Map<string, Queued>()
const pending = new Set<Promise<void>>()

/** Resolves once all have settled (failed ones included), or after WAIT_TIMEOUT_MS. */
async function settledWithinTimeout(saves: Promise<void>[]): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([
    Promise.allSettled(saves),
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, WAIT_TIMEOUT_MS)
    }),
  ])
  clearTimeout(timer)
}

/** Rejects if this save fails; a failed or hung earlier save of the card does not block it. */
export function saveReview(userId: string, cardId: string, rating: UIRating): Promise<void> {
  const previous = lastByCard.get(cardId)
  // The timeout counts from the previous save's start, not from the time it queued.
  const turn = previous
    ? previous.turn.then(() => settledWithinTimeout([previous.save]))
    : Promise.resolve()
  const save = turn.then(async () => {
    const progress = await fetchCardProgress(userId, cardId)
    await persistReview(userId, cardId, rating, progress)
  })

  lastByCard.set(cardId, { turn, save })
  pending.add(save)
  const settle = () => {
    pending.delete(save)
    if (lastByCard.get(cardId)?.save === save) lastByCard.delete(cardId)
  }
  save.then(settle, settle)
  return trackPending(save)
}

/** Resolves once every pending save has settled, or after WAIT_TIMEOUT_MS. */
export async function waitForReviewSaves(): Promise<void> {
  if (pending.size > 0) await settledWithinTimeout([...pending])
}
