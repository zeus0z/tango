/**
 * Test util: a minimal mock of the Supabase JS client for service-layer tests.
 *
 * The real services chain PostgREST builder methods and `await` the result:
 *   await supabase.from('review_logs').select('card_id').eq(...).gte(...)
 *
 * This mock makes `from(table)` return a builder where every chain method
 * returns `this`, and the builder is *thenable* — awaiting it resolves the
 * `{ data, error }` configured for that table. Select/filter arguments are
 * ignored; fixtures just need to match the row shape the code reads.
 *
 * Usage:
 *   vi.mock('@/lib/supabase', () => ({
 *     supabase: createSupabaseMock({
 *       review_logs: { data: [...], error: null },
 *       user_card_progress: { data: [...], error: null },
 *     }),
 *   }))
 */
import { vi } from 'vitest'

export interface QueryResult {
  data: unknown
  error: { message: string } | null
}

/**
 * A table maps to one result (returned for every call) or to a list: the Nth `from(table)` call
 * gets the Nth result and the last one repeats. Use `rpc:<fn>` keys for `supabase.rpc(fn)`.
 */
export type ResultsByTable = Record<string, QueryResult | QueryResult[]>

/** Chain methods used across the services — all return the builder itself. */
const CHAIN_METHODS = [
  'select', 'eq', 'neq', 'gt', 'gte', 'lt', 'lte',
  'in', 'is', 'not', 'match', 'order', 'limit', 'delete', 'upsert', 'update', 'insert', 'maybeSingle',
] as const

function createBuilder(result: QueryResult): Record<string, unknown> {
  const builder: Record<string, unknown> = {}
  for (const method of CHAIN_METHODS) {
    builder[method] = vi.fn(() => builder)
  }
  // Thenable: `await builder` resolves the configured { data, error }.
  builder.then = (resolve: (value: QueryResult) => unknown) => resolve(result)
  return builder
}

export function createSupabaseMock(resultsByTable: ResultsByTable) {
  // Keyed by the list itself, so a test that assigns a fresh list starts counting from 0.
  const calls = new WeakMap<QueryResult[], number>()
  const resultFor = (key: string): QueryResult => {
    const entry = resultsByTable[key]
    if (Array.isArray(entry)) {
      const n = calls.get(entry) ?? 0
      calls.set(entry, n + 1)
      return entry[Math.min(n, entry.length - 1)] ?? { data: [], error: null }
    }
    return entry ?? { data: [], error: null }
  }
  return {
    from: vi.fn((table: string) => createBuilder(resultFor(table))),
    rpc: vi.fn((fn: string) => createBuilder(resultFor('rpc:' + fn))),
  }
}
