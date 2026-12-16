/**
 * Pure helpers shared by the session-end celebration screens.
 */

import { HIRAGANA } from '@/lib/constants/hiragana'

const MAP_CHARACTERS: ReadonlySet<string> = new Set(HIRAGANA.map((h) => h.character))

/** Lesson characters that exist on the hiragana map, in lesson order, no duplicates. */
export function animatableCharacters(learned: readonly string[]): string[] {
  return [...new Set(learned)].filter((c) => MAP_CHARACTERS.has(c))
}

export interface SummaryStats {
  totalReviewed: number
  totalCorrect: number
  newLearned: number
}

export function accuracyOf({ totalReviewed, totalCorrect }: SummaryStats): number {
  return totalReviewed > 0 ? Math.round((totalCorrect / totalReviewed) * 100) : 0
}

/**
 * Timing (ms) of the learn "pop" sequence for `count` tiles. Exactly the approved
 * mock's for 5 tiles (pops at 350 + i*270, chord/reveal at 1750); longer lessons
 * tighten the step so the whole thing stays around 2.5 s.
 */
export function popSchedule(count: number) {
  const step = count <= 5 ? 270 : Math.max(110, Math.floor(1350 / count))
  return {
    step,
    popAt: (i: number) => 350 + i * step,
    endAt: 350 + count * step + 50,
  }
}
