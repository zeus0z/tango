/** Pure queue rules of the hard-mode (flip card) reviews. */

import type { ReviewDirection } from '@/features/cards'
import { HIRAGANA } from '@/lib/constants/hiragana'
import type { Card } from '@/types'
import { shuffle } from './shuffle'

export interface HardEntry {
  card: Card
  direction: ReviewDirection
}

/** How many other cards come before a missed card returns (Infinite Review). */
const RETURN_AFTER = 2

/** Two kana sound the same (じ/ぢ, ず/づ), so the romaji alone cannot ask for one of them. */
function isAmbiguous(card: Card): boolean {
  // Counted on hiragana only, so it also holds for katakana (ジ/ヂ) without matching ア with あ.
  return HIRAGANA.filter((h) => h.romaji === card.romaji).length > 1
}

/** Directions alternate by position; the first is always kana → sound (no autoplay needed). */
export function buildEntries(cards: Card[]): HardEntry[] {
  return cards.map((card, i) => ({
    card,
    direction: i % 2 === 0 || isAmbiguous(card) ? 'kana-to-sound' : 'sound-to-kana',
  }))
}

/** Move the item at `index` to the end (Review All, missed card). */
export function requeueToEnd<T>(queue: T[], index: number): T[] {
  const next = [...queue]
  next.push(...next.splice(index, 1))
  return next
}

/** Infinite Review: `upcoming[0]` is on screen; `passed` waits for the next pass. */
export interface Practice {
  upcoming: HardEntry[]
  passed: HardEntry[]
}

type Mix = <T>(items: T[]) => T[]

export function startPractice(cards: Card[], mix: Mix = shuffle): Practice {
  // Shuffle first, then assign directions, so the first card is kana → sound.
  return { upcoming: buildEntries(mix(cards)), passed: [] }
}

function flipped({ card, direction }: HardEntry): HardEntry {
  const next = direction === 'kana-to-sound' && !isAmbiguous(card) ? 'sound-to-kana' : 'kana-to-sound'
  return { card, direction: next }
}

export function ratePractice(practice: Practice, correct: boolean, mix: Mix = shuffle): Practice {
  const [current, ...rest] = practice.upcoming
  if (!current) return practice

  if (correct) {
    const passed = [...practice.passed, flipped(current)]
    if (rest.length > 0) return { upcoming: rest, passed }
    const pile = mix(passed)
    // Never the same card twice in a row (unless it is the only one).
    if (pile.length > 1 && pile[0].card.id === current.card.id) pile.push(...pile.splice(0, 1))
    return { upcoming: pile, passed: [] }
  }

  const short = rest.length < RETURN_AFTER
  const pool = short ? [...rest, ...mix(practice.passed)] : rest
  return {
    upcoming: [...pool.slice(0, RETURN_AFTER), current, ...pool.slice(RETURN_AFTER)],
    passed: short ? [] : practice.passed,
  }
}
