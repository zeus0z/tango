/**
 * Shared helpers for the local test gate (scripts/local/*.mjs, tests/local/*).
 *
 * SAFETY: everything here talks ONLY to the local Supabase stack
 * (127.0.0.1 / localhost). `assertLocal` refuses any other host so a stray env
 * var can never point these scripts at the hosted (staging + prod) project.
 * Never log keys: status values are returned to callers but never printed here.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
export const APP_PORT = Number(process.env.APP_PORT ?? 5173)
export const APP_URL = `http://localhost:${APP_PORT}`
export const TEST_EMAIL = 'tango-local@tango.test'
export const DB_CONTAINER = 'supabase_db_tango'

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]'])

export function assertLocal(url) {
  const host = new URL(url).hostname
  if (!LOCAL_HOSTS.has(host)) {
    throw new Error(`Refusing to use non-local Supabase URL host "${host}". Local gate only talks to the local stack.`)
  }
}

const pnpmBin = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'

/** Run `supabase <args>` through the repo's pinned CLI. Returns stdout. */
export function supabaseCli(args, opts = {}) {
  return execFileSync(pnpmBin, ['exec', 'supabase', ...args], {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', opts.inheritStderr ? 'inherit' : 'pipe'],
  })
}

/** Parse `supabase status -o env`. Throws if the stack is not running. */
export function getStatusEnv() {
  const out = supabaseCli(['status', '-o', 'env'])
  const env = {}
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)="?(.*?)"?$/)
    if (m) env[m[1]] = m[2]
  }
  if (!env.API_URL || !env.ANON_KEY || !env.SERVICE_ROLE_KEY) {
    throw new Error('`supabase status` did not return API_URL/ANON_KEY/SERVICE_ROLE_KEY. Is the stack running? Try `pnpm local`.')
  }
  assertLocal(env.API_URL)
  return env
}

export function dockerIsUp() {
  return spawnSync('docker', ['info'], { stdio: 'ignore' }).status === 0
}

export function adminClient(env = getStatusEnv()) {
  assertLocal(env.API_URL)
  return createClient(env.API_URL, env.SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

/** Create the local test user if missing (idempotent). Returns the user id. */
export async function ensureTestUser(admin = adminClient()) {
  const { data, error } = await admin.auth.admin.createUser({
    email: TEST_EMAIL,
    email_confirm: true,
    user_metadata: { full_name: 'Tango Local Tester' },
  })
  if (!error) return data.user.id
  if (!/already|exists|registered/i.test(error.message) && error.code !== 'email_exists') throw error
  for (let page = 1; page < 50; page++) {
    const { data: list, error: e2 } = await admin.auth.admin.listUsers({ page, perPage: 200 })
    if (e2) throw e2
    const u = list.users.find((x) => x.email === TEST_EMAIL)
    if (u) return u.id
    if (list.users.length < 200) break
  }
  throw new Error(`Test user ${TEST_EMAIL} exists but could not be listed`)
}

async function generateLink(redirectTo, admin) {
  await ensureTestUser(admin)
  const { data, error } = await admin.auth.admin.generateLink({
    type: 'magiclink',
    email: TEST_EMAIL,
    options: { redirectTo },
  })
  if (error) throw error
  return data.properties
}

/** One-time magic-link URL; opening it signs the test user in and lands on `redirectTo`. */
export async function generateLoginLink({ redirectTo = `${APP_URL}/home`, admin = adminClient() } = {}) {
  return (await generateLink(redirectTo, admin)).action_link
}

/**
 * supabase-js client signed in AS the test user (via the same magic-link
 * mechanism). The service_role key has no table grants in this schema
 * (see migrations/..._grants.sql), so data setup goes through the user's own
 * RLS-scoped access, which also guarantees only that user's rows are touched.
 */
export async function testUserClient(env = getStatusEnv()) {
  const props = await generateLink(APP_URL, adminClient(env))
  const client = createClient(env.API_URL, env.ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data, error } = await client.auth.verifyOtp({ token_hash: props.hashed_token, type: 'magiclink' })
  if (error) throw error
  return { client, userId: data.user.id }
}

/** Count all cards (cards are readable by anon). */
export async function countCards(env = getStatusEnv()) {
  assertLocal(env.API_URL)
  const anon = createClient(env.API_URL, env.ANON_KEY)
  const { count, error } = await anon.from('cards').select('id', { count: 'exact', head: true })
  if (error) throw error
  return count ?? 0
}

/**
 * Compare migration files on disk with what the local DB has applied.
 * Returns { missing: versions on disk but NOT applied, extra: applied but not on disk }.
 */
export function migrationStatus() {
  const disk = readdirSync(resolve(ROOT, 'supabase/migrations'))
    .map((f) => f.match(/^(\d+)_.*\.sql$/)?.[1])
    .filter(Boolean)
  const applied = []
  for (const line of supabaseCli(['migration', 'list', '--local']).split(/\r?\n/)) {
    const m = line.match(/^\s*(\d+)?\s*\|\s*(\d+)?\s*\|/)
    if (m?.[2]) applied.push(m[2])
  }
  return {
    missing: disk.filter((v) => !applied.includes(v)),
    extra: applied.filter((v) => !disk.includes(v)),
  }
}
