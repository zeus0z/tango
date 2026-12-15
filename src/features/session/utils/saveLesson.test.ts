import { describe, it, expect, beforeEach, vi } from 'vitest'

const hoisted = vi.hoisted(() => ({
  calls: [] as Array<{ table: string; op: string; payload?: unknown; opts?: unknown }>,
  errors: {} as Record<string, { message: string } | null>,
  existing: [] as unknown[],
}))

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: (table: string) => {
      const b: Record<string, unknown> = {}
      let selecting = false
      b.select = () => {
        selecting = true
        hoisted.calls.push({ table, op: 'select' })
        return b
      }
      b.delete = () => {
        hoisted.calls.push({ table, op: 'delete' })
        return b
      }
      b.eq = () => b
      b.in = () => b
      b.upsert = (payload: unknown, opts: unknown) => {
        hoisted.calls.push({ table, op: 'upsert', payload, opts })
        return b
      }
      b.then = (resolve: (v: unknown) => unknown) =>
        resolve({
          data: selecting && table === 'user_card_progress' ? hoisted.existing : [],
          error: hoisted.errors[table] ?? null,
        })
      return b
    },
  },
}))

import {
  buildLessonWrites,
  saveLesson,
  prepareLessonWrites,
  writeLesson,
  discardLessonLogs,
  type LessonAnswer,
} from './saveLesson'

beforeEach(() => {
  hoisted.calls = []
  hoisted.errors = {}
  hoisted.existing = []
})

const at = (s: number) => new Date(Date.UTC(2026, 0, 1, 10, 0, s))
const ans = (id: string, cardId: string, rating: 'Good' | 'Again', s: number): LessonAnswer => ({
  id,
  cardId,
  rating,
  at: at(s),
})

describe('buildLessonWrites', () => {
  it('writes one progress row per card and one log per answer', () => {
    const { progressRows, logRows } = buildLessonWrites('u', [
      ans('l1', 'a', 'Good', 0),
      ans('l2', 'b', 'Again', 5),
      ans('l3', 'a', 'Good', 10),
    ])
    expect(progressRows.map((r) => r.card_id).sort()).toEqual(['a', 'b'])
    expect(logRows).toHaveLength(3)
    expect(logRows.map((r) => r.was_correct)).toEqual([true, false, true])
  })

  it('chains FSRS state across repeated answers for the same card', () => {
    const { progressRows } = buildLessonWrites('u', [
      ans('l1', 'a', 'Again', 0),
      ans('l2', 'a', 'Good', 10),
      ans('l3', 'a', 'Good', 20),
    ])
    expect(progressRows).toHaveLength(1)
    const row = progressRows[0]
    expect(row.reps).toBe(3)
    expect(row.lapses).toBe(0) // first answer was on a New card, not a lapse
    expect(row.last_review).toBe(at(20).toISOString())
    expect(row.state).not.toBe('New')

    // A single Good would give reps === 1: proves the chain was applied.
    const single = buildLessonWrites('u', [ans('x', 'a', 'Good', 20)]).progressRows[0]
    expect(single.reps).toBe(1)
  })
})

describe('saveLesson', () => {
  it('does nothing for an empty lesson', async () => {
    await saveLesson('u', [])
    expect(hoisted.calls).toHaveLength(0)
  })

  it('batch-writes logs first, then progress (one request each)', async () => {
    await saveLesson('u', [ans('l1', 'a', 'Good', 0), ans('l2', 'b', 'Good', 5), ans('l3', 'a', 'Good', 9)])
    const upserts = hoisted.calls.filter((c) => c.op === 'upsert')
    expect(upserts.map((c) => c.table)).toEqual(['review_logs', 'user_card_progress'])
    expect(upserts[0].payload).toHaveLength(3)
    expect(upserts[1].payload).toHaveLength(2)
    expect(upserts[0].opts).toMatchObject({ onConflict: 'id', ignoreDuplicates: true })
  })

  it('throws on a log failure and never writes progress', async () => {
    hoisted.errors.review_logs = { message: 'logs down' }
    await expect(saveLesson('u', [ans('l1', 'a', 'Good', 0)])).rejects.toMatchObject({
      message: 'logs down',
    })
    expect(hoisted.calls.some((c) => c.table === 'user_card_progress' && c.op === 'upsert')).toBe(false)
  })

  it('throws on a progress failure', async () => {
    hoisted.errors.user_card_progress = { message: 'progress down' }
    await expect(saveLesson('u', [ans('l1', 'a', 'Good', 0)])).rejects.toMatchObject({
      message: 'progress down',
    })
  })
})

describe('existing progress as the starting state', () => {
  it('chains on top of an already stored card instead of starting from New', async () => {
    const stored = buildLessonWrites('u', [ans('s1', 'a', 'Good', -3600), ans('s2', 'a', 'Good', -1800)])
      .progressRows[0]
    hoisted.existing = [{ id: 'row', ...stored }]

    const withExisting = await prepareLessonWrites('u', [ans('l1', 'a', 'Good', 0)])
    expect(withExisting.progressRows[0].reps).toBe(3)

    hoisted.existing = []
    const fresh = await prepareLessonWrites('u', [ans('l1', 'a', 'Good', 0)])
    expect(fresh.progressRows[0].reps).toBe(1)
  })
})

describe('retry idempotency', () => {
  it('re-sends the identical payload on retry, even if the first progress write landed server-side', async () => {
    const answers = [ans('l1', 'a', 'Again', 0), ans('l2', 'a', 'Good', 10), ans('l3', 'b', 'Good', 20)]
    const writes = await prepareLessonWrites('u', answers)

    hoisted.errors.user_card_progress = { message: 'network lost after commit' }
    await expect(writeLesson(writes)).rejects.toBeDefined()
    hoisted.errors.user_card_progress = null
    await writeLesson(writes)

    const progressUpserts = hoisted.calls.filter((c) => c.table === 'user_card_progress' && c.op === 'upsert')
    expect(progressUpserts).toHaveLength(2)
    expect(progressUpserts[1].payload).toEqual(progressUpserts[0].payload)
    const logUpserts = hoisted.calls.filter((c) => c.table === 'review_logs' && c.op === 'upsert')
    expect(logUpserts[1].payload).toEqual(logUpserts[0].payload) // same ids → no duplicate logs

    // Final rows equal a single, clean computation (reps are not doubled).
    expect(progressUpserts[1].payload).toEqual(buildLessonWrites('u', answers).progressRows)
  })
})

describe('discardLessonLogs', () => {
  it('deletes the lesson log ids and never throws', async () => {
    const writes = buildLessonWrites('u', [ans('l1', 'a', 'Good', 0)])
    await discardLessonLogs(writes)
    expect(hoisted.calls.some((c) => c.table === 'review_logs' && c.op === 'delete')).toBe(true)
    hoisted.errors.review_logs = { message: 'x' }
    await expect(discardLessonLogs(writes)).resolves.toBe('discarded')
  })

  it('keeps the logs when the stored progress shows the save actually landed', async () => {
    const writes = buildLessonWrites('u', [ans('l1', 'a', 'Good', 0)])
    hoisted.existing = writes.progressRows.map((r) => ({
      card_id: r.card_id,
      reps: r.reps,
      last_review: r.last_review,
    }))
    hoisted.calls = []
    await expect(discardLessonLogs(writes)).resolves.toBe('landed')
    expect(hoisted.calls.some((c) => c.op === 'delete')).toBe(false)
  })

  it('discards when stored progress does not match the payload', async () => {
    const writes = buildLessonWrites('u', [ans('l1', 'a', 'Good', 0)])
    hoisted.existing = [{ card_id: 'a', reps: 0, last_review: null }]
    hoisted.calls = []
    await expect(discardLessonLogs(writes)).resolves.toBe('discarded')
    expect(hoisted.calls.some((c) => c.table === 'review_logs' && c.op === 'delete')).toBe(true)
  })
})
