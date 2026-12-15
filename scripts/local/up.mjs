#!/usr/bin/env node
/**
 * `pnpm local` — bring the whole local environment up with one command.
 *
 *   1. Docker is up            2. `supabase start` (if not running)
 *   3. migrations applied      4. seed cards exist (idempotent)
 *   5. .env.local written      6. test user exists
 *   7. Vite dev server on 5173 against the LOCAL stack
 *
 * Local only. Never links to / pushes to the hosted project. Does NOT reset or
 * wipe the database (the stack may be shared with other agents).
 */
import { spawn, execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  ROOT, APP_PORT, APP_URL, TEST_EMAIL, DB_CONTAINER, migrationStatus,
  dockerIsUp, supabaseCli, getStatusEnv, adminClient, ensureTestUser, countCards,
} from './lib.mjs'

const step = (m) => console.log(`\n> ${m}`)
const pnpmBin = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'

async function main() {
  step('Checking Docker')
  if (!dockerIsUp()) throw new Error('Docker is not running. Start Docker Desktop and retry.')

  step('Checking local Supabase stack')
  let env
  try {
    env = getStatusEnv()
    console.log('already running')
  } catch (e) {
    // Only start the stack when the CLI says it is not running; a missing CLI etc. is a real error.
    const msg = String(e.stderr ?? '') + String(e.message)
    if (e.code === 'ENOENT' || !/not running|no such container|failed to inspect/i.test(msg)) throw e
    console.log('starting (first run pulls images; this can take a few minutes)')
    supabaseCli(['start'], { inheritStderr: true })
    env = getStatusEnv()
  }

  step('Applying pending migrations (migration up --local)')
  try {
    console.log(supabaseCli(['migration', 'up', '--local']).trim() || 'ok')
  } catch (e) {
    const msg = String(e.stderr ?? e.message)
    // Known case on a shared stack: another branch applied migrations this branch lacks.
    // Tolerated ONLY if every migration file on disk is applied.
    if (!/Remote migration versions not found/.test(msg)) throw new Error(msg.trim())
  }
  const { missing, extra } = migrationStatus()
  if (missing.length) {
    throw new Error(`These migration files on disk are NOT applied to the local DB:\n  ${missing.join('\n  ')}\nFix before continuing (e.g. \`pnpm exec supabase migration up --local --include-all\`).`)
  }
  if (extra.length) {
    console.log(`WARNING: local DB has applied migrations not in this branch (other branch on the shared stack): ${extra.join(', ')}. Ignoring.`)
  }

  step('Seeding cards (idempotent: on conflict do nothing)')
  const admin = adminClient(env)
  execFileSync('docker', ['exec', '-i', DB_CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q'], {
    input: readFileSync(resolve(ROOT, 'supabase/seed.sql')),
    stdio: ['pipe', 'ignore', 'inherit'],
  })
  console.log(`${await countCards(env)} cards in DB`)

  step('Writing .env.local')
  const envFile = resolve(ROOT, '.env.local')
  try {
    writeFileSync(envFile, `VITE_SUPABASE_URL=${env.API_URL}\nVITE_SUPABASE_ANON_KEY=${env.ANON_KEY}\n`, { flag: 'wx', mode: 0o600 })
    console.log('written (gitignored)')
  } catch (e) {
    if (e.code !== 'EEXIST') throw e
    console.log('.env.local exists, left untouched (the dev server below overrides it with local values anyway)')
  }

  step('Ensuring test user')
  await ensureTestUser(admin)
  console.log(TEST_EMAIL)

  const urls = [
    '',
    '============================================================',
    ` App:     ${APP_URL}`,
    ` Studio:  ${env.STUDIO_URL ?? 'http://127.0.0.1:54323'}`,
    ` Mailpit: ${env.MAILPIT_URL ?? env.INBUCKET_URL ?? 'http://127.0.0.1:54324'}`,
    ` Login:   no Google needed. Run  pnpm local:login  and open the printed`,
    `          one-time URL (user ${TEST_EMAIL}).`,
    '============================================================',
    '',
  ]

  if (await fetch(APP_URL).then(() => true, () => false)) {
    throw new Error(`Something is already listening on ${APP_URL}. It may be a dev server pointing at a different (even hosted) database. Stop it, or use another port: APP_PORT=5175 pnpm local (then APP_PORT=5175 pnpm local:login).`)
  }
  console.log(urls.join('\n'))
  step(`Starting Vite on ${APP_PORT} (Ctrl+C to stop)`)
  // Explicit env wins over any .env/.env.local, so this can never hit the hosted project.
  const child = spawn(pnpmBin, ['exec', 'vite', '--port', String(APP_PORT), '--strictPort'], {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, VITE_SUPABASE_URL: env.API_URL, VITE_SUPABASE_ANON_KEY: env.ANON_KEY },
  })
  child.on('exit', (code) => process.exit(code ?? 0))
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig))
}

main().catch((e) => {
  console.error(`\nlocal: ${e.message}`)
  process.exit(1)
})
