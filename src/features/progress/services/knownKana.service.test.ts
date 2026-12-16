import { describe, it, expect, beforeEach, vi } from 'vitest'
import type { ResultsByTable } from '@/test/supabase-mock'

const hoisted = vi.hoisted(() => ({ results: {} as ResultsByTable }))

vi.mock('@/lib/supabase', async () => {
  const { createSupabaseMock } = await import('@/test/supabase-mock')
  return { supabase: createSupabaseMock(hoisted.results) }
})

import { supabase } from '@/lib/supabase'
import {
  buildKnownRow,
  isUndoableKnown,
  markKana,
  unmarkKana,
  KNOWN_MIN_DUE_DAYS,
  KNOWN_MAX_DUE_DAYS,
} from './knownKana.service'

const DAY = 24 * 60 * 60 * 1000

beforeEach(() => {
  for (const key of Object.keys(hoisted.results)) delete hoisted.results[key]
  vi.mocked(supabase.from).mockClear()
})

type Builder = Record<string, ReturnType<typeof vi.fn>>
const builderFor = (table: string, nth = 0): Builder => {
  const m = vi.mocked(supabase.from).mock
  const idx = m.calls.map((c, i) => (c[0] === table ? i : -1)).filter((i) => i >= 0)[nth]
  return m.results[idx].value as Builder
}

describe('buildKnownRow', () => {
  const now = new Date('2026-07-01T12:00:00Z')

  it('builds a normal FSRS Review row tagged source=known', () => {
    const row = buildKnownRow('u1', 'c1', now, () => 0)
    expect(row).toMatchObject({
      user_id: 'u1',
      card_id: 'c1',
      state: 'Review',
      stability: 14,
      difficulty: 5,
      reps: 1,
      lapses: 0,
      source: 'known',
      last_review: now.toISOString(),
    })
  })

  it('jitters due between 3 and 14 whole days from now', () => {
    const lo = buildKnownRow('u', 'c', now, () => 0)
    const hi = buildKnownRow('u', 'c', now, () => 0.999999)
    expect(new Date(lo.due).getTime() - now.getTime()).toBe(KNOWN_MIN_DUE_DAYS * DAY)
    expect(new Date(hi.due).getTime() - now.getTime()).toBe(KNOWN_MAX_DUE_DAYS * DAY)
    expect(lo.scheduled_days).toBe(3)
    expect(hi.scheduled_days).toBe(14)
  })
})

describe('isUndoableKnown', () => {
  it('is true only for source=known rows that were never really reviewed', () => {
    expect(isUndoableKnown({ source: 'known', reps: 1 })).toBe(true)
    expect(isUndoableKnown({ source: 'known', reps: 2 })).toBe(false)
    expect(isUndoableKnown({ source: 'learned', reps: 1 })).toBe(false)
    expect(isUndoableKnown({ source: 'known', reps: 1, lapses: 1 })).toBe(false)
    expect(isUndoableKnown({ source: 'known', reps: 1, state: 'Relearning' })).toBe(false)
    expect(isUndoableKnown(undefined)).toBe(false)
  })
})

const ok = (data: unknown) => ({ data, error: null })

describe('markKana', () => {
  it('inserts new kana as known rows with ON CONFLICT DO NOTHING (never overwrites)', async () => {
    hoisted.results.cards = ok([{ id: 'c-nu', character: 'ぬ' }, { id: 'c-pa', character: 'ぱ' }])
    // insert returns both rows: nothing pre-existed
    hoisted.results.user_card_progress = [ok([{ card_id: 'c-nu' }, { card_id: 'c-pa' }])]

    const n = await markKana('u1', ['ぬ', 'ぱ'])

    expect(n).toBe(2)
    const table = vi.mocked(supabase.from).mock.calls.map((c) => c[0])
    expect(table).toEqual(['cards', 'user_card_progress']) // no update round-trips
    const upsert = builderFor('user_card_progress').upsert
    const [rows, opts] = upsert.mock.calls[0]
    expect(opts).toEqual({ onConflict: 'user_id,card_id', ignoreDuplicates: true })
    expect(rows.map((r: { card_id: string }) => r.card_id)).toEqual(['c-nu', 'c-pa'])
    expect(rows.every((r: { source: string; reps: number }) => r.source === 'known' && r.reps === 1)).toBe(true)
    expect(table).not.toContain('review_logs')
  })

  it('leaves an existing Review/Mastered row untouched: nothing is promoted', async () => {
    hoisted.results.cards = ok([{ id: 'c-a', character: 'あ' }])
    // insert ignored the duplicate (no rows back); both guarded updates match nothing
    hoisted.results.user_card_progress = [ok([]), ok([]), ok([])]

    expect(await markKana('u1', ['あ'])).toBe(0)

    for (const nth of [1, 2]) {
      const update = builderFor('user_card_progress', nth)
      // The state filter lives in the UPDATE itself, so Review rows can never match.
      expect(update.in).toHaveBeenCalledWith('state', ['New', 'Learning', 'Relearning'])
    }
  })

  it('promotes an existing Learning row in place, keeping reps, lapses, difficulty and source', async () => {
    hoisted.results.cards = ok([{ id: 'c-a', character: 'あ' }])
    hoisted.results.user_card_progress = [
      ok([]), // insert: row already exists
      ok([{ card_id: 'c-a' }]), // update stability < 14: matched the Learning row
      ok([]), // update stability >= 14: nothing
    ]

    expect(await markKana('u1', ['あ'])).toBe(1)

    const low = builderFor('user_card_progress', 1)
    const [patch] = low.update.mock.calls[0]
    expect(patch).toMatchObject({ state: 'Review', stability: 14 })
    for (const forbidden of ['reps', 'lapses', 'difficulty', 'source', 'user_id', 'card_id']) {
      expect(patch).not.toHaveProperty(forbidden)
    }
    expect(new Date(patch.due).getTime()).toBeGreaterThan(Date.now() + 2 * DAY)
    expect(low.in).toHaveBeenCalledWith('card_id', ['c-a'])
    expect(low.in).toHaveBeenCalledWith('state', ['New', 'Learning', 'Relearning'])
    expect(low.lt).toHaveBeenCalledWith('stability', 14)

    // The second update (stability already >= 14) must not lower stability.
    const high = builderFor('user_card_progress', 2)
    expect(high.update.mock.calls[0][0]).not.toHaveProperty('stability')
    expect(high.gte).toHaveBeenCalledWith('stability', 14)
  })

  it('writes nothing for an empty selection or unknown characters', async () => {
    expect(await markKana('u1', [])).toBe(0)
    hoisted.results.cards = ok([])
    expect(await markKana('u1', ['ぬ'])).toBe(0)
    expect(vi.mocked(supabase.from).mock.calls.map((c) => c[0])).toEqual(['cards'])
  })

  it('propagates an insert error', async () => {
    hoisted.results.cards = ok([{ id: 'c1', character: 'ぬ' }])
    hoisted.results.user_card_progress = { data: null, error: { message: 'rls' } }
    await expect(markKana('u1', ['ぬ'])).rejects.toMatchObject({ message: 'rls' })
  })
})

describe('unmarkKana', () => {
  it('calls the atomic unmark_known_card function and reports the result', async () => {
    hoisted.results.cards = ok([{ id: 'c1', character: 'ぬ' }])
    hoisted.results['rpc:unmark_known_card'] = ok(true)
    expect(await unmarkKana('u1', 'ぬ')).toBe(true)
    expect(supabase.rpc).toHaveBeenCalledWith('unmark_known_card', { p_card_id: 'c1' })
    // No separate read-then-delete: the guards live in the SQL function.
    expect(vi.mocked(supabase.from).mock.calls.map((c) => c[0])).toEqual(['cards'])
  })

  it('returns false when the guards matched no row (reviewed / not known)', async () => {
    hoisted.results.cards = ok([{ id: 'c1', character: 'ぬ' }])
    hoisted.results['rpc:unmark_known_card'] = ok(false)
    expect(await unmarkKana('u1', 'ぬ')).toBe(false)
  })

  it('propagates an rpc error', async () => {
    hoisted.results.cards = ok([{ id: 'c1', character: 'ぬ' }])
    hoisted.results['rpc:unmark_known_card'] = { data: null, error: { message: 'boom' } }
    await expect(unmarkKana('u1', 'ぬ')).rejects.toMatchObject({ message: 'boom' })
  })
})
