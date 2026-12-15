import { describe, it, expect, beforeEach, vi } from 'vitest'

type Step = { count?: number | null; data?: unknown[] | null; error?: { message: string } | null }
const hoisted = vi.hoisted(() => ({
  /** per table: counts returned by head-select, rows returned by delete().select() */
  tables: {} as Record<string, { count: Step; del: Step }>,
  deleted: [] as string[],
}))

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: (table: string) => {
      const cfg = hoisted.tables[table]
      let isDelete = false
      const builder: Record<string, unknown> = {}
      builder.select = () => builder
      builder.delete = () => {
        isDelete = true
        hoisted.deleted.push(table)
        return builder
      }
      builder.eq = () => builder
      builder.then = (resolve: (v: unknown) => unknown) => {
        const s = isDelete ? cfg.del : cfg.count
        return resolve({ count: s.count ?? null, data: s.data ?? null, error: s.error ?? null })
      }
      return builder
    },
  },
}))

import { resetAllProgressForUser } from './resetProgress.service'

beforeEach(() => {
  hoisted.tables = {}
  hoisted.deleted = []
})

describe('resetAllProgressForUser', () => {
  it('resolves when rows existed and were deleted', async () => {
    hoisted.tables.review_logs = { count: { count: 2 }, del: { data: [{ id: 'a' }, { id: 'b' }] } }
    hoisted.tables.user_card_progress = { count: { count: 1 }, del: { data: [{ id: 'p' }] } }
    await expect(resetAllProgressForUser('u1')).resolves.toBeUndefined()
    expect(hoisted.deleted).toEqual(['review_logs', 'user_card_progress'])
  })

  it('resolves for an account with nothing to delete', async () => {
    hoisted.tables.review_logs = { count: { count: 0 }, del: { data: [] } }
    hoisted.tables.user_card_progress = { count: { count: 0 }, del: { data: [] } }
    await expect(resetAllProgressForUser('u1')).resolves.toBeUndefined()
  })

  it('throws when rows exist but RLS silently deleted none (no-op)', async () => {
    hoisted.tables.review_logs = { count: { count: 3 }, del: { data: [] } }
    hoisted.tables.user_card_progress = { count: { count: 3 }, del: { data: [] } }
    await expect(resetAllProgressForUser('u1')).rejects.toThrow()
  })

  it('throws on a no-op in user_card_progress even if logs deleted fine', async () => {
    hoisted.tables.review_logs = { count: { count: 1 }, del: { data: [{ id: 'a' }] } }
    hoisted.tables.user_card_progress = { count: { count: 4 }, del: { data: [] } }
    await expect(resetAllProgressForUser('u1')).rejects.toThrow()
  })

  it('propagates a delete error', async () => {
    hoisted.tables.review_logs = { count: { count: 1 }, del: { error: { message: 'boom' } } }
    await expect(resetAllProgressForUser('u1')).rejects.toMatchObject({ message: 'boom' })
  })
})
