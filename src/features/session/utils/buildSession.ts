/**
 * buildSession.ts — Session queue building logic.
 *
 * Implements Learn / Review All modes exactly per
 * docs/DATABASE.md "Session Building Logic". Queries Supabase directly.
 */

import { supabase } from '@/lib/supabase'
import type { Card, ScriptType } from '@/types'

// ---------------------------------------------------------------------------
// Teaching loop types
// ---------------------------------------------------------------------------

/**
 * A single item in the structured teaching plan for Learn mode.
 *
 * - introduce: Full-screen intro for a single base character.
 * - introduce-pair: Compound-lesson screen for a base + its dakuten/handakuten variant.
 * - drill: A card drill (TypeA = symbol→sound, TypeB = sound→symbol).
 */
export type TeachingItem =
  | { kind: 'introduce'; card: Card }
  /** `baseKnown`: the base is already known/seen and only serves as the reference — only `derivedCard` is new. */
  | { kind: 'introduce-pair'; card: Card; derivedCard: Card; baseKnown?: boolean }
  | { kind: 'drill'; card: Card; cardType: 'A' | 'B' }

// ---------------------------------------------------------------------------
// Group analysis (curriculum groups, per docs/DATABASE.md "Session Building Logic")
//
// The atomic "learn together / reset together" unit is `cards.group_name`,
// not a fixed count — group sizes vary (vowel/k/s/t/n/h/m-groups = 5,
// y-group = 3, w-group = 2, standalone ん = 1, dakuten/handakuten groups = 5).
// A group is:
//   - 'complete'  — every base card in it has a user_card_progress row
//   - 'partial'   — some but not all of its base cards have a row (abandoned
//                   mid-way through a previous Learn session)
//   - 'untouched' — none of its base cards have a row yet
// ---------------------------------------------------------------------------

// 'derived-missing': every base is seen/known but some of their dakuten/handakuten cards
// have no progress row yet (e.g. は learned before ぱ was taught, or a known base). The
// group is not wiped — only the missing derived kana are taught.
type GroupStatus = 'untouched' | 'partial' | 'derived-missing' | 'complete'

interface GroupCheck {
  /** group_name of the first non-complete group by genki_order, or null if every group is done. */
  targetGroup: string | null
  status: GroupStatus
  /**
   * Only populated when status === 'partial': card_ids to wipe — the group's
   * already-seen base cards, plus any already-seen derived/dakuten cards that
   * were introduced alongside them (a derived card's own group_name never
   * becomes a "target group" on its own, since derived cards are excluded
   * from the base-character query and only ever get taught via the
   * introduce-pair step attached to their base).
   */
  affectedCardIds: string[]
  /**
   * Only meaningful when status === 'partial'. True when the partial state
   * looks like a lesson abandoned by the OLD per-answer-saving flow (see
   * isLegacyAbandonedPartial) and is therefore safe to wipe.
   */
  legacyAbandoned: boolean
  /** card_ids the user marked as already known (source = 'known'). Never wiped, never taught. */
  knownIds: Set<string>
  /** cardId → reps, reused by buildLearnTeachingQueue to avoid re-querying. */
  progressMap: Map<string, number>
  /** Full card list, reused by buildLearnTeachingQueue to avoid a second `cards` round-trip. */
  allCards: Card[]
}

/**
 * Rule for wiping a partially-seen group (legacy data only — lessons now save
 * atomically, so new partial groups cannot appear):
 *   wipe only if FEWER THAN HALF of the group's base cards have a progress row
 *   AND none of those rows has more than 2 reps.
 * Why: the dangerous false positive is a group the user COMPLETED that later
 * gained a base card via a seed (e.g. 5/6 seen). That is always >= half seen
 * for a one-card addition, and its cards carry many reps from the lesson's
 * cumulative drills (first base: >= 10). An abandoned old-flow lesson has just
 * the first bases introduced: a minority of the group with 1-2 reps each (one
 * Type A + one Type B drill). Anything outside that shape is left alone — the
 * lesson then simply re-teaches the group and merges into the existing state.
 */
export function isLegacyAbandonedPartial(totalBases: number, seenBaseReps: number[]): boolean {
  if (seenBaseReps.length === 0) return false
  return seenBaseReps.length * 2 < totalBases && seenBaseReps.every((reps) => reps <= 2)
}

/**
 * Fetches all cards + this user's progress once, then walks curriculum
 * groups in genki_order order to find the first one that isn't complete.
 */
async function findTargetGroup(userId: string): Promise<GroupCheck> {
  const { data: allCardsData, error: cardsError } = await supabase
    .from('cards')
    .select('*')
    .order('genki_order', { ascending: true })
  if (cardsError) throw cardsError

  const allCards = (allCardsData ?? []) as Card[]

  const { data: allProgress, error: progressError } = await supabase
    .from('user_card_progress')
    .select('card_id, reps, source')
    .eq('user_id', userId)
  if (progressError) throw progressError

  const progressMap = new Map<string, number>(
    (allProgress ?? []).map((r) => [r.card_id as string, r.reps as number]),
  )
  const seenIds = new Set(progressMap.keys())
  const knownIds = new Set(
    (allProgress ?? []).filter((r) => r.source === 'known').map((r) => r.card_id as string),
  )

  // Group base cards (derives_from IS NULL) by group_name, preserving the
  // order in which each group_name first appears by genki_order.
  const orderedGroupNames: string[] = []
  const basesByGroup = new Map<string, typeof allCards>()
  for (const c of allCards) {
    if (c.derives_from) continue
    if (!basesByGroup.has(c.group_name)) {
      basesByGroup.set(c.group_name, [])
      orderedGroupNames.push(c.group_name)
    }
    basesByGroup.get(c.group_name)!.push(c)
  }

  for (const groupName of orderedGroupNames) {
    const bases = basesByGroup.get(groupName)!
    const seenCount = bases.filter((b) => seenIds.has(b.id)).length
    if (seenCount === bases.length) {
      // Bases all present. The group is only complete once its derived kana are too.
      const baseChars = new Set(bases.map((b) => b.character))
      const derivedMissing = allCards.some(
        (c) => c.derives_from && baseChars.has(c.derives_from) && !seenIds.has(c.id),
      )
      if (!derivedMissing) continue // fully learned — check the next group
      return { targetGroup: groupName, status: 'derived-missing', affectedCardIds: [], legacyAbandoned: false, progressMap, knownIds, allCards }
    }

    if (seenCount === 0) {
      return { targetGroup: groupName, status: 'untouched', affectedCardIds: [], legacyAbandoned: false, progressMap, knownIds, allCards }
    }

    // Partial: sweep the group's seen bases + any seen derived cards taught alongside them.
    // source = 'known' rows are the user's own "já sei" marks — they are NEVER swept, and a
    // group that contains any known base is never treated as an abandoned legacy lesson
    // (the "minority of seen bases" heuristic would misread the user's marks).
    const baseCharSet = new Set(bases.map((b) => b.character))
    const seenBases = bases.filter((b) => seenIds.has(b.id))
    const affectedCardIds = [
      ...seenBases.filter((b) => !knownIds.has(b.id)).map((b) => b.id),
      ...allCards
        .filter(
          (c) =>
            c.derives_from && baseCharSet.has(c.derives_from) && seenIds.has(c.id) && !knownIds.has(c.id),
        )
        .map((c) => c.id),
    ]
    const legacyAbandoned =
      !seenBases.some((b) => knownIds.has(b.id)) &&
      isLegacyAbandonedPartial(
        bases.length,
        seenBases.map((b) => progressMap.get(b.id) ?? 0),
      )
    return { targetGroup: groupName, status: 'partial', affectedCardIds, legacyAbandoned, progressMap, knownIds, allCards }
  }

  return { targetGroup: null, status: 'complete', affectedCardIds: [], legacyAbandoned: false, progressMap, knownIds, allCards }
}

/**
 * If the next group to teach was left partially learned by a previous
 * session, wipe its progress (+ review history) so it's taught from scratch
 * as a whole. No-op if the group is untouched or already complete.
 *
 * Must be run as a one-shot step *before* buildLearnTeachingQueue, gated to
 * component mount rather than embedded in a TanStack Query queryFn — see
 * docs/DATABASE.md "Session Building Logic" for why (a window-focus refetch
 * mid-session would otherwise misread "in progress" as "abandoned").
 */
export async function resetAbandonedGroupIfAny(userId: string): Promise<void> {
  const check = await findTargetGroup(userId)
  if (check.status !== 'partial' || !check.legacyAbandoned || check.affectedCardIds.length === 0) {
    return
  }

  // Sequential: logs first, then progress. Progress rows are what make a group
  // count as seen, so if the second step fails the group is still detected and
  // the wipe is retried on the next Learn visit.
  const { error: logsError } = await supabase
    .from('review_logs')
    .delete()
    .eq('user_id', userId)
    .in('card_id', check.affectedCardIds)
    .select('id')
  if (logsError) throw logsError

  const { error: progressError } = await supabase
    .from('user_card_progress')
    .delete()
    .eq('user_id', userId)
    .in('card_id', check.affectedCardIds)
    .neq('source', 'known') // defence in depth: a user's "já sei" marks are never wiped
    .select('id')
  if (progressError) throw progressError
}

// ---------------------------------------------------------------------------
// Learn Teaching Mode (PER-23)
// Builds a structured teaching plan for exactly one curriculum group_name:
//     1. introduce (or introduce-pair if derived exists and not yet seen)
//     2. drill new chars as TypeA
//     3. drill new chars as TypeB
//     4. drill ALL previously taught chars (TypeA + TypeB) cumulatively
// New-character teaching only — FSRS-due reviews surface via Review All instead.
// Callers should run resetAbandonedGroupIfAny(userId) first (see above).
// Kana marked "já sei" (source = 'known') count as seen for group completion, are never
// wiped, and are not taught: a partly-known group teaches only its missing kana.
// A base with several derived cards (は → ば, ぱ) teaches every one of them.
// ---------------------------------------------------------------------------

export async function buildLearnTeachingQueue(userId: string): Promise<TeachingItem[]> {
  // ------------------------------------------------------------------
  // 1. Find which curriculum group to teach this session. Reuses the same
  //    cards + progress fetch for steps 2-3 below (see findTargetGroup) —
  //    the mock/live query already returned every card, so there's no need
  //    to re-query 'cards' with a different filter.
  // ------------------------------------------------------------------
  const { targetGroup, status, progressMap, knownIds, allCards } = await findTargetGroup(userId)
  if (!targetGroup) return [] // every group already fully learned

  // ------------------------------------------------------------------
  // 2. This group's BASE characters (derives_from IS NULL), by genki_order
  // ------------------------------------------------------------------
  const groupBases = allCards
    .filter((c) => c.group_name === targetGroup && !c.derives_from)
    .sort((a, b) => a.genki_order - b.genki_order)

  // ------------------------------------------------------------------
  // 3. Derived variants for these base chars (cards where derives_from = base.character)
  // ------------------------------------------------------------------
  // Built from ALL the group's bases (known ones included) so the derived kana of a known
  // base are still taught.
  const baseCharSet = new Set(groupBases.map((c) => c.character))
  const derivedCards = allCards.filter(
    (c) => c.derives_from && baseCharSet.has(c.derives_from) && !knownIds.has(c.id),
  )

  // Map: base character → ALL its derived cards, by genki_order. は has two (ば dakuten, then
  // ぱ handakuten); each one must be taught or it never reaches the review modes.
  const derivedByBase = new Map<string, Card[]>()
  for (const d of derivedCards.sort((a, b) => a.genki_order - b.genki_order)) {
    if (!d.derives_from) continue
    const list = derivedByBase.get(d.derives_from) ?? []
    list.push(d)
    derivedByBase.set(d.derives_from, list)
  }

  // ------------------------------------------------------------------
  // 4. Build the structured teaching plan
  // ------------------------------------------------------------------
  const plan: TeachingItem[] = []

  // Track which cards have been introduced so far this session
  // (for the cumulative drill pass)
  const taughtThisSession: Card[] = []

  for (const base of groupBases) {
    const derivedList = derivedByBase.get(base.character) ?? []

    // Known base (or a group whose bases are all present): the base itself is NOT re-taught —
    // only its derived kana that have no progress yet, with the base as the reference.
    if (knownIds.has(base.id) || status === 'derived-missing') {
      const missing = derivedList.filter((d) => (progressMap.get(d.id) ?? 0) === 0)
      if (missing.length === 0) continue
      for (const derived of missing) {
        plan.push({ kind: 'introduce-pair', card: base, derivedCard: derived, baseKnown: true })
      }
      for (const type of ['A', 'B'] as const) {
        for (const derived of missing) plan.push({ kind: 'drill', card: derived, cardType: type })
      }
      const previous = taughtThisSession.slice()
      taughtThisSession.push(...missing)
      for (const prev of previous) {
        plan.push({ kind: 'drill', card: prev, cardType: 'A' })
        plan.push({ kind: 'drill', card: prev, cardType: 'B' })
      }
      continue
    }

    // -- Which derived cards still need a compound intro? A first-time base pairs with every
    //    derived card; a re-visited base only pairs with derived cards not introduced before.
    const baseIntroduced = (progressMap.get(base.id) ?? 0) > 0
    const derivedToPair = baseIntroduced
      ? derivedList.filter((d) => (progressMap.get(d.id) ?? 0) === 0)
      : derivedList

    // Step 1 + 2: Introduce (one pair screen per derived card: は+ば, then は+ぱ)
    if (derivedToPair.length > 0) {
      for (const derived of derivedToPair) {
        plan.push({
          kind: 'introduce-pair',
          card: base,
          derivedCard: derived,
          ...(baseIntroduced ? { baseKnown: true } : {}),
        })
      }
    } else {
      plan.push({ kind: 'introduce', card: base })
    }

    // Step 3: Drill new chars as TypeA
    plan.push({ kind: 'drill', card: base, cardType: 'A' })
    for (const derived of derivedList) {
      plan.push({ kind: 'drill', card: derived, cardType: 'A' })
    }

    // Step 4: Drill new chars as TypeB
    plan.push({ kind: 'drill', card: base, cardType: 'B' })
    for (const derived of derivedList) {
      plan.push({ kind: 'drill', card: derived, cardType: 'B' })
    }

    // Add this base (and its derived cards) to taught-this-session list
    taughtThisSession.push(base, ...derivedList)

    // Step 5: Cumulative drill of ALL previously taught chars
    // Only run if there are previous chars (i.e. not the very first base)
    const previouslyTaught = taughtThisSession.slice(
      0,
      taughtThisSession.length - (1 + derivedList.length),
    )
    for (const prev of previouslyTaught) {
      plan.push({ kind: 'drill', card: prev, cardType: 'A' })
      plan.push({ kind: 'drill', card: prev, cardType: 'B' })
    }
  }

  return plan
}

// ---------------------------------------------------------------------------
// Review All Mode
// All due <= now
// ---------------------------------------------------------------------------
export async function buildReviewAllQueue(userId: string): Promise<Card[]> {
  const now = new Date().toISOString()

  const { data: progressRows, error } = await supabase
    .from('user_card_progress')
    .select('card_id')
    .eq('user_id', userId)
    .lte('due', now)

  if (error) throw error

  const cardIds = (progressRows ?? []).map((r) => r.card_id as string)
  if (cardIds.length === 0) return []

  const { data: cards, error: cardsError } = await supabase
    .from('cards')
    .select('*')
    .in('id', cardIds)

  if (cardsError) throw cardsError
  return (cards ?? []) as Card[]
}

// ---------------------------------------------------------------------------
// Infinite Review Mode (PER-26)
// All LEARNT cards (reps > 0) of one script, regardless of due date.
// Pure practice — callers must NOT persist FSRS state for these cards.
// ---------------------------------------------------------------------------
export async function buildInfiniteReviewQueue(
  userId: string,
  script: ScriptType,
): Promise<Card[]> {
  // Learnt = has a progress row with at least one repetition.
  const { data: progressRows, error } = await supabase
    .from('user_card_progress')
    .select('card_id')
    .eq('user_id', userId)
    .gt('reps', 0)

  if (error) throw error

  const cardIds = (progressRows ?? []).map((r) => r.card_id as string)
  if (cardIds.length === 0) return []

  const { data: cards, error: cardsError } = await supabase
    .from('cards')
    .select('*')
    .in('id', cardIds)
    .eq('type', script)
    .order('genki_order', { ascending: true })

  if (cardsError) throw cardsError
  return (cards ?? []) as Card[]
}

/**
 * Count learnt cards (reps > 0) per script for the Infinite Review setup screen.
 * Drives which script options are enabled.
 */
export async function fetchLearntScriptCounts(
  userId: string,
): Promise<Record<ScriptType, number>> {
  const counts: Record<ScriptType, number> = {
    hiragana: 0,
    katakana: 0,
    kanji: 0,
  }

  const { data: progressRows, error } = await supabase
    .from('user_card_progress')
    .select('card_id')
    .eq('user_id', userId)
    .gt('reps', 0)

  if (error) throw error

  const cardIds = (progressRows ?? []).map((r) => r.card_id as string)
  if (cardIds.length === 0) return counts

  const { data: cards, error: cardsError } = await supabase
    .from('cards')
    .select('type')
    .in('id', cardIds)

  if (cardsError) throw cardsError

  for (const card of cards ?? []) {
    const type = (card as { type: ScriptType }).type
    if (type in counts) counts[type] += 1
  }

  return counts
}
