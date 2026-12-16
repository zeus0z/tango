import { describe, it, expect, beforeEach, vi } from 'vitest'
import type { ResultsByTable } from '@/test/supabase-mock'

const hoisted = vi.hoisted(() => ({ results: {} as ResultsByTable }))

vi.mock('@/lib/supabase', async () => {
  const { createSupabaseMock } = await import('@/test/supabase-mock')
  return { supabase: createSupabaseMock(hoisted.results) }
})

import { supabase } from '@/lib/supabase'
import { buildKnownRow } from '@/features/progress/services/knownKana.service'
import {
  buildInfiniteReviewQueue,
  buildReviewAllQueue,
  buildLearnTeachingQueue,
  fetchLearntScriptCounts,
  isLegacyAbandonedPartial,
  resetAbandonedGroupIfAny,
} from './buildSession'

beforeEach(() => {
  for (const key of Object.keys(hoisted.results)) delete hoisted.results[key]
  vi.mocked(supabase.from).mockClear()
})

// ---------------------------------------------------------------------------
// Shared curriculum fixture: vowel-group (complete), k-group (target),
// g-group (dakuten of k-group, coupled via derives_from), s-group (next
// group — must never bleed into a k-group session).
// ---------------------------------------------------------------------------
const cardFixture = (
  id: string,
  character: string,
  group_name: string,
  genki_order: number,
  derives_from: string | null = null,
) => ({ id, character, romaji: character, type: 'hiragana', group_name, genki_order, derives_from })

const allCards = [
  cardFixture('v-a', 'あ', 'vowel', 1),
  cardFixture('v-i', 'い', 'vowel', 2),
  cardFixture('v-u', 'う', 'vowel', 3),
  cardFixture('v-e', 'え', 'vowel', 4),
  cardFixture('v-o', 'お', 'vowel', 5),
  cardFixture('k-ka', 'か', 'k-group', 6),
  cardFixture('k-ki', 'き', 'k-group', 7),
  cardFixture('k-ku', 'く', 'k-group', 8),
  cardFixture('k-ke', 'け', 'k-group', 9),
  cardFixture('k-ko', 'こ', 'k-group', 10),
  cardFixture('s-sa', 'さ', 's-group', 11),
  cardFixture('s-shi', 'し', 's-group', 12),
  cardFixture('g-ga', 'が', 'g-group', 47, 'か'),
  cardFixture('g-gi', 'ぎ', 'g-group', 48, 'き'),
]

const vowelSeen = allCards.filter((c) => c.group_name === 'vowel').map((c) => ({ card_id: c.id, reps: 3 }))

describe('resetAbandonedGroupIfAny', () => {
  it('does nothing when the target group is untouched (no delete attempted)', async () => {
    hoisted.results.cards = { data: allCards, error: null }
    hoisted.results.user_card_progress = { data: vowelSeen, error: null } // k-group: 0 seen

    await resetAbandonedGroupIfAny('user-1')

    const tables = vi.mocked(supabase.from).mock.calls.map((c) => c[0])
    expect(tables).toEqual(['cards', 'user_card_progress'])
  })

  it('does nothing when every group is already complete', async () => {
    hoisted.results.cards = { data: allCards, error: null }
    hoisted.results.user_card_progress = {
      data: allCards.map((c) => ({ card_id: c.id, reps: 3 })),
      error: null,
    }

    await resetAbandonedGroupIfAny('user-1')

    const tables = vi.mocked(supabase.from).mock.calls.map((c) => c[0])
    expect(tables).toEqual(['cards', 'user_card_progress'])
  })

  it('wipes a partially-learned group, including its coupled dakuten pair', async () => {
    hoisted.results.cards = { data: allCards, error: null }
    // k-group: か/き seen (く/け/こ not) — abandoned partway.
    // が (dakuten of か) was introduced-paired alongside it and is also seen.
    hoisted.results.user_card_progress = {
      data: [...vowelSeen, { card_id: 'k-ka', reps: 1 }, { card_id: 'k-ki', reps: 1 }, { card_id: 'g-ga', reps: 1 }],
      error: null,
    }

    await resetAbandonedGroupIfAny('user-1')

    const fromMock = vi.mocked(supabase.from).mock
    const tables = fromMock.calls.map((c) => c[0])
    // Sequential: logs first, then progress.
    expect(tables).toEqual(['cards', 'user_card_progress', 'review_logs', 'user_card_progress'])

    const logsDeleteBuilder = fromMock.results[2].value as { in: ReturnType<typeof vi.fn> }
    const progressDeleteBuilder = fromMock.results[3].value as { in: ReturnType<typeof vi.fn> }
    expect(progressDeleteBuilder.in.mock.calls[0][1]).toEqual(
      expect.arrayContaining(['k-ka', 'k-ki', 'g-ga']),
    )
    expect(logsDeleteBuilder.in.mock.calls[0][1]).toEqual(
      expect.arrayContaining(['k-ka', 'k-ki', 'g-ga']),
    )
  })

  it('does NOT wipe a previously completed group that gained a base card via a seed', async () => {
    // k-group now has 5 bases + a newly seeded 6th; 5 are seen with many reps.
    const seeded = [...allCards, cardFixture('k-xx', 'ゐ', 'k-group', 11)]
    hoisted.results.cards = { data: seeded, error: null }
    hoisted.results.user_card_progress = {
      data: [
        ...vowelSeen,
        ...['k-ka', 'k-ki', 'k-ku', 'k-ke', 'k-ko'].map((card_id) => ({ card_id, reps: 10 })),
      ],
      error: null,
    }
    await resetAbandonedGroupIfAny('user-1')
    const tables = vi.mocked(supabase.from).mock.calls.map((c) => c[0])
    expect(tables).toEqual(['cards', 'user_card_progress']) // no delete attempted
  })

  it('does not wipe a partial group once half or more of it is seen', async () => {
    hoisted.results.cards = { data: allCards, error: null }
    hoisted.results.user_card_progress = {
      data: [...vowelSeen, ...['k-ka', 'k-ki', 'k-ku'].map((card_id) => ({ card_id, reps: 1 }))],
      error: null,
    }
    await resetAbandonedGroupIfAny('user-1')
    expect(vi.mocked(supabase.from).mock.calls.map((c) => c[0])).toEqual(['cards', 'user_card_progress'])
  })

  it('propagates a delete error', async () => {
    hoisted.results.cards = { data: allCards, error: null }
    hoisted.results.user_card_progress = {
      data: [...vowelSeen, { card_id: 'k-ka', reps: 1 }],
      error: null,
    }
    hoisted.results.review_logs = { data: null, error: { message: 'delete-failed' } }

    await expect(resetAbandonedGroupIfAny('user-1')).rejects.toThrow('delete-failed')
  })
})

describe('buildLearnTeachingQueue', () => {
  it('teaches the first incomplete group and never spills into the next group', async () => {
    hoisted.results.cards = { data: allCards, error: null }
    hoisted.results.user_card_progress = { data: vowelSeen, error: null } // k-group untouched

    const plan = await buildLearnTeachingQueue('user-1')

    const charactersTaught = new Set(
      plan.flatMap((item) =>
        item.kind === 'introduce-pair'
          ? [item.card.character, item.derivedCard.character]
          : [item.card.character],
      ),
    )
    expect(charactersTaught).toEqual(new Set(['か', 'き', 'く', 'け', 'こ', 'が', 'ぎ']))
    expect(charactersTaught.has('さ')).toBe(false)
  })

  it('returns an empty plan once every group is complete', async () => {
    hoisted.results.cards = { data: allCards, error: null }
    hoisted.results.user_card_progress = {
      data: allCards.map((c) => ({ card_id: c.id, reps: 3 })),
      error: null,
    }

    const plan = await buildLearnTeachingQueue('user-1')

    expect(plan).toEqual([])
  })
})

describe('buildInfiniteReviewQueue', () => {
  it('returns the learnt cards for the chosen script', async () => {
    hoisted.results.user_card_progress = {
      data: [{ card_id: 'c1' }, { card_id: 'c2' }],
      error: null,
    }
    hoisted.results.cards = {
      data: [
        { id: 'c1', character: 'あ', romaji: 'a', type: 'hiragana' },
        { id: 'c2', character: 'い', romaji: 'i', type: 'hiragana' },
      ],
      error: null,
    }

    const queue = await buildInfiniteReviewQueue('user-1', 'hiragana')

    expect(queue.map((c) => c.id)).toEqual(['c1', 'c2'])
  })

  it('returns [] when the user has no learnt cards (no progress rows)', async () => {
    hoisted.results.user_card_progress = { data: [], error: null }
    // cards intentionally left undefined — must short-circuit before querying it.

    const queue = await buildInfiniteReviewQueue('user-1', 'hiragana')

    expect(queue).toEqual([])
  })

  it('throws when the progress query errors', async () => {
    hoisted.results.user_card_progress = { data: null, error: { message: 'boom' } }
    await expect(buildInfiniteReviewQueue('user-1', 'hiragana')).rejects.toThrow('boom')
  })

  it('throws when the cards query errors', async () => {
    hoisted.results.user_card_progress = { data: [{ card_id: 'c1' }], error: null }
    hoisted.results.cards = { data: null, error: { message: 'cards-fail' } }
    await expect(buildInfiniteReviewQueue('user-1', 'hiragana')).rejects.toThrow(
      'cards-fail',
    )
  })
})

describe('fetchLearntScriptCounts', () => {
  it('tallies learnt cards per script', async () => {
    hoisted.results.user_card_progress = {
      data: [{ card_id: 'c1' }, { card_id: 'c2' }, { card_id: 'c3' }],
      error: null,
    }
    hoisted.results.cards = {
      data: [
        { type: 'hiragana' },
        { type: 'hiragana' },
        { type: 'katakana' },
      ],
      error: null,
    }

    const counts = await fetchLearntScriptCounts('user-1')

    expect(counts).toEqual({ hiragana: 2, katakana: 1, kanji: 0 })
  })

  it('returns all-zero counts when nothing is learnt', async () => {
    hoisted.results.user_card_progress = { data: [], error: null }

    const counts = await fetchLearntScriptCounts('user-1')

    expect(counts).toEqual({ hiragana: 0, katakana: 0, kanji: 0 })
  })

  it('throws when the progress query errors', async () => {
    hoisted.results.user_card_progress = { data: null, error: { message: 'nope' } }
    await expect(fetchLearntScriptCounts('user-1')).rejects.toThrow('nope')
  })
})

describe('isLegacyAbandonedPartial', () => {
  it('matches a small minority of low-rep bases', () => {
    expect(isLegacyAbandonedPartial(5, [1, 2])).toBe(true)
    expect(isLegacyAbandonedPartial(5, [2])).toBe(true)
  })
  it('rejects half or more seen', () => {
    expect(isLegacyAbandonedPartial(5, [1, 1, 1])).toBe(false)
    expect(isLegacyAbandonedPartial(2, [1])).toBe(false)
    expect(isLegacyAbandonedPartial(1, [1])).toBe(false)
  })
  it('rejects groups with any well-practised card, or nothing seen', () => {
    expect(isLegacyAbandonedPartial(6, [1, 3])).toBe(false)
    expect(isLegacyAbandonedPartial(5, [])).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// Every derived card of a base is taught (は → ば AND ぱ)
// ---------------------------------------------------------------------------
describe('buildLearnTeachingQueue — multiple derived cards per base', () => {
  const hCards = [
    cardFixture('h-ha', 'は', 'h-group', 1),
    cardFixture('h-hi', 'ひ', 'h-group', 2),
    cardFixture('b-ba', 'ば', 'b-group', 3, 'は'),
    cardFixture('b-bi', 'び', 'b-group', 4, 'ひ'),
    cardFixture('p-pa', 'ぱ', 'p-group', 5, 'は'),
    cardFixture('p-pi', 'ぴ', 'p-group', 6, 'ひ'),
  ]

  it('teaches ば then ぱ for は, so the p-group reaches review', async () => {
    hoisted.results.cards = { data: hCards, error: null }
    hoisted.results.user_card_progress = { data: [], error: null }

    const plan = await buildLearnTeachingQueue('user-1')

    const pairs = plan.flatMap((i) =>
      i.kind === 'introduce-pair' ? [`${i.card.character}+${i.derivedCard.character}`] : [],
    )
    expect(pairs).toEqual(['は+ば', 'は+ぱ', 'ひ+び', 'ひ+ぴ'])

    const drilled = (type: 'A' | 'B') =>
      new Set(plan.flatMap((i) => (i.kind === 'drill' && i.cardType === type ? [i.card.character] : [])))
    for (const type of ['A', 'B'] as const) {
      expect(drilled(type)).toEqual(new Set(['は', 'ひ', 'ば', 'び', 'ぱ', 'ぴ']))
    }
  })

  it('keeps ば before ぱ in the drill order', async () => {
    hoisted.results.cards = { data: hCards, error: null }
    hoisted.results.user_card_progress = { data: [], error: null }

    const plan = await buildLearnTeachingQueue('user-1')
    const firstA = plan
      .filter((i) => i.kind === 'drill' && i.cardType === 'A')
      .slice(0, 3)
      .map((i) => i.card.character)
    expect(firstA).toEqual(['は', 'ば', 'ぱ'])
  })

  it('only pairs the derived cards not introduced before when the base was already seen', async () => {
    hoisted.results.cards = { data: hCards, error: null }
    // は and ば learned earlier (the old bug never taught ぱ); ひ untouched keeps the group target.
    hoisted.results.user_card_progress = {
      data: [{ card_id: 'h-ha', reps: 5 }, { card_id: 'b-ba', reps: 5 }],
      error: null,
    }

    const plan = await buildLearnTeachingQueue('user-1')
    const haIntro = plan.filter(
      (i) => (i.kind === 'introduce' || i.kind === 'introduce-pair') && i.card.character === 'は',
    )
    expect(haIntro.map((i) => (i.kind === 'introduce-pair' ? i.derivedCard.character : '-'))).toEqual(['ぱ'])
  })
})

// ---------------------------------------------------------------------------
// "Hiragana que já sei" (source = 'known')
// ---------------------------------------------------------------------------
describe('known kana in Learn', () => {
  const known = (card_id: string, reps = 1) => ({ card_id, reps, source: 'known' })

  it('teaches only the missing kana of a partly-known group', async () => {
    hoisted.results.cards = { data: allCards, error: null }
    hoisted.results.user_card_progress = {
      data: [...vowelSeen, known('k-ka'), known('k-ki')],
      error: null,
    }

    const plan = await buildLearnTeachingQueue('user-1')
    // く/け/こ are taught in full; known か/き are never re-taught themselves...
    for (const ch of ['く', 'け', 'こ']) {
      expect(plan).toContainEqual({ kind: 'introduce', card: expect.objectContaining({ character: ch }) })
    }
    expect(plan.some((i) => i.kind === 'introduce' && ['か', 'き'].includes(i.card.character))).toBe(false)
    expect(plan.some((i) => i.kind === 'drill' && ['か', 'き'].includes(i.card.character))).toBe(false)
  })

  it('base known, derived unknown: teaches the derived kana with the known base as reference', async () => {
    hoisted.results.cards = { data: allCards, error: null }
    hoisted.results.user_card_progress = {
      data: [...vowelSeen, known('k-ka'), known('k-ki')],
      error: null,
    }

    const plan = await buildLearnTeachingQueue('user-1')
    const pairs = plan.filter((i) => i.kind === 'introduce-pair').map((i) =>
      i.kind === 'introduce-pair' ? [i.card.character, i.derivedCard.character] : [],
    )
    expect(pairs).toEqual([['か', 'が'], ['き', 'ぎ']])
    const drilled = new Set(plan.filter((i) => i.kind === 'drill').map((i) => i.card.character))
    expect(drilled.has('が')).toBe(true)
    expect(drilled.has('ぎ')).toBe(true)
  })

  it('all bases known, derived unknown: the group is not complete, only the derived kana are taught', async () => {
    hoisted.results.cards = { data: allCards, error: null }
    hoisted.results.user_card_progress = {
      data: [...vowelSeen, ...['k-ka', 'k-ki', 'k-ku', 'k-ke', 'k-ko'].map((id) => known(id))],
      error: null,
    }

    const plan = await buildLearnTeachingQueue('user-1')
    const taught = new Set(plan.flatMap((i) => (i.kind === 'introduce-pair' ? [i.card.character, i.derivedCard.character] : [i.card.character])))
    expect(taught).toEqual(new Set(['か', 'が', 'き', 'ぎ']))
    expect(plan.some((i) => i.kind === 'introduce')).toBe(false)
  })

  it('learned bases missing a derived kana (e.g. は done before ぱ): teaches only the missing derived kana', async () => {
    hoisted.results.cards = { data: allCards, error: null }
    hoisted.results.user_card_progress = {
      data: [
        ...vowelSeen,
        ...['k-ka', 'k-ki', 'k-ku', 'k-ke', 'k-ko'].map((id) => ({ card_id: id, reps: 6, source: 'learned' })),
        { card_id: 'g-ga', reps: 3, source: 'learned' },
      ],
      error: null,
    }

    const plan = await buildLearnTeachingQueue('user-1')
    expect(plan.filter((i) => i.kind === 'introduce-pair')).toEqual([
      { kind: 'introduce-pair', card: expect.objectContaining({ character: 'き' }), derivedCard: expect.objectContaining({ character: 'ぎ' }), baseKnown: true },
    ])
    expect(plan.some((i) => i.kind === 'introduce')).toBe(false)
    expect(plan.some((i) => i.kind === 'drill' && i.card.character === 'か')).toBe(false)
  })

  it('skips a known derived card but still teaches its base', async () => {
    hoisted.results.cards = { data: allCards, error: null }
    hoisted.results.user_card_progress = { data: [...vowelSeen, known('g-ga')], error: null }

    const plan = await buildLearnTeachingQueue('user-1')
    const chars = plan.flatMap((i) =>
      i.kind === 'introduce-pair' ? [i.card.character, i.derivedCard.character] : [i.card.character],
    )
    expect(chars).toContain('か')
    expect(chars).not.toContain('が')
    expect(chars).toContain('ぎ')
  })

  it('treats a group whose bases AND derived kana are all known as complete and moves on', async () => {
    hoisted.results.cards = { data: allCards, error: null }
    hoisted.results.user_card_progress = {
      data: [
        ...vowelSeen,
        ...['k-ka', 'k-ki', 'k-ku', 'k-ke', 'k-ko', 'g-ga', 'g-gi'].map((id) => known(id)),
      ],
      error: null,
    }

    const plan = await buildLearnTeachingQueue('user-1')
    const taught = new Set(plan.flatMap((i) => [i.card.character]))
    expect(taught).toEqual(new Set(['さ', 'し']))
  })

  it('never wipes known rows: a minority-known group looks like a legacy partial but is left alone', async () => {
    hoisted.results.cards = { data: allCards, error: null }
    hoisted.results.user_card_progress = {
      data: [...vowelSeen, known('k-ka'), known('g-ga')],
      error: null,
    }

    await resetAbandonedGroupIfAny('user-1')

    expect(vi.mocked(supabase.from).mock.calls.map((c) => c[0])).toEqual(['cards', 'user_card_progress'])
  })

  it('wipes only the learned rows of a legacy partial, never the known ones', async () => {
    // k-group is fully learned; the abandoned legacy partial is the s-group (1 of 3 bases seen).
    const cards = [...allCards, cardFixture('s-su', 'す', 's-group', 13), cardFixture('s-se', 'せ', 's-group', 14)]
    hoisted.results.cards = { data: cards, error: null }
    hoisted.results.user_card_progress = {
      data: [
        ...vowelSeen,
        ...['k-ka', 'k-ki', 'k-ku', 'k-ke', 'k-ko'].map((id) => ({ card_id: id, reps: 4, source: 'learned' })),
        { card_id: 's-sa', reps: 1, source: 'learned' },
        known('g-ga'),
        { card_id: 'g-gi', reps: 3, source: 'learned' },
      ],
      error: null,
    }

    await resetAbandonedGroupIfAny('user-1')

    const fromMock = vi.mocked(supabase.from).mock
    expect(fromMock.calls.map((c) => c[0])).toEqual([
      'cards', 'user_card_progress', 'review_logs', 'user_card_progress',
    ])
    const del = fromMock.results[3].value as {
      in: ReturnType<typeof vi.fn>
      neq: ReturnType<typeof vi.fn>
    }
    expect(del.in.mock.calls[0][1]).toEqual(['s-sa'])
    expect(del.in.mock.calls[0][1]).not.toContain('g-ga')
    // DB-level guard too.
    expect(del.neq).toHaveBeenCalledWith('source', 'known')
  })
})

describe('known kana in Review All / Infinite Review', () => {
  it('Review All queries due <= now, which a known row reaches once its jittered due date passes', async () => {
    hoisted.results.user_card_progress = { data: [{ card_id: 'c1' }], error: null }
    hoisted.results.cards = { data: [{ id: 'c1', character: 'ぬ', type: 'hiragana' }], error: null }

    const queue = await buildReviewAllQueue('user-1')

    expect(queue.map((c) => c.id)).toEqual(['c1'])
    const progressBuilder = vi.mocked(supabase.from).mock.results[0].value as {
      lte: ReturnType<typeof vi.fn>
    }
    expect(progressBuilder.lte).toHaveBeenCalledWith('due', expect.any(String))
    // Nothing in the query filters on `source`: known rows are ordinary rows.
  })

  it('Infinite Review queries reps > 0, which a known row (reps = 1) satisfies', async () => {
    hoisted.results.user_card_progress = { data: [{ card_id: 'c1' }], error: null }
    hoisted.results.cards = { data: [{ id: 'c1', character: 'ぬ', type: 'hiragana' }], error: null }

    const queue = await buildInfiniteReviewQueue('user-1', 'hiragana')

    expect(queue.map((c) => c.id)).toEqual(['c1'])
    const progressBuilder = vi.mocked(supabase.from).mock.results[0].value as {
      gt: ReturnType<typeof vi.fn>
    }
    expect(progressBuilder.gt).toHaveBeenCalledWith('reps', 0)
    expect(buildKnownRow('u', 'c1').reps).toBeGreaterThan(0)
  })
})
