#!/usr/bin/env node
/**
 * Admin tool — marks every hiragana card (all rows of `cards` with
 * type = 'hiragana') as learned for the given accounts, using the same row shape
 * as the app's "I already know this kana" feature
 * (src/features/progress/services/knownKana.service.ts).
 *
 *  - No progress row: inserted as known (state 'Review', source 'known').
 *  - New / Learning / Relearning: promoted to 'Review' in place.
 *  - Review: never touched.
 * Nothing is deleted; katakana, kanji and review_logs are never touched.
 *
 * Prerequisites:
 *   - SUPABASE_URL or VITE_SUPABASE_URL
 *   - SUPABASE_SERVICE_ROLE_KEY (bypasses RLS and lists auth users; never commit it)
 *
 * Usage:
 *   SUPABASE_SERVICE_ROLE_KEY=... node --env-file=.env scripts/mark-hiragana-learned.mjs \
 *     --user <email|uuid> [--user <email|uuid> ...] [--dry-run]
 *
 * Idempotent — a second run inserts 0 and promotes 0.
 * Without a service role key, use scripts/mark-hiragana-learned.sql instead.
 */

import { pathToFileURL } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const STABILITY_DAYS = 14
const DIFFICULTY = 5
const MIN_DUE_DAYS = 3
const MAX_DUE_DAYS = 14
const DAY_MS = 24 * 60 * 60 * 1000
const PROMOTABLE = ['New', 'Learning', 'Relearning']
const PER_PAGE = 1000
const USAGE = 'Usage: node --env-file=.env scripts/mark-hiragana-learned.mjs --user <email|uuid> [--user ...] [--dry-run]'

/** Whole number of days in [3, 14]. */
function dueDays(random) {
  const span = MAX_DUE_DAYS - MIN_DUE_DAYS + 1
  return MIN_DUE_DAYS + Math.min(span - 1, Math.floor(random() * span))
}

/** Mirrors buildKnownRow in knownKana.service.ts. */
export function buildKnownRow(userId, cardId, now, random = Math.random) {
  const days = dueDays(random)
  return {
    user_id: userId,
    card_id: cardId,
    due: new Date(now.getTime() + days * DAY_MS).toISOString(),
    stability: STABILITY_DAYS,
    difficulty: DIFFICULTY,
    elapsed_days: 0,
    scheduled_days: days,
    reps: 1,
    lapses: 0,
    state: 'Review',
    last_review: now.toISOString(),
    source: 'known',
  }
}

/** Pure: what has to be written so that every card in `cards` is learned. */
export function planUser(userId, cards, progressRows, now, random = Math.random) {
  const existing = new Map(progressRows.map((r) => [r.card_id, r]))
  const plan = { insert: [], promote: [], untouched: 0 }
  for (const { id } of cards) {
    const row = existing.get(id)
    if (!row) {
      plan.insert.push(buildKnownRow(userId, id, now, random))
    } else if (PROMOTABLE.includes(row.state)) {
      const days = dueDays(random)
      plan.promote.push({
        card_id: id,
        patch: {
          state: 'Review',
          stability: Math.max(row.stability ?? 0, STABILITY_DAYS),
          reps: Math.max(row.reps ?? 0, 1),
          scheduled_days: days,
          due: new Date(now.getTime() + days * DAY_MS).toISOString(),
          last_review: now.toISOString(),
        },
      })
    } else {
      plan.untouched++
    }
  }
  return plan
}

function fail(message) {
  console.error(message)
  process.exit(1)
}

/** Unwraps a supabase-js result, exiting on error. */
function check(result, what) {
  if (result.error) fail(`${what} failed: ${result.error.message}`)
  return result
}

function parseArgs(argv) {
  const users = []
  let dryRun = false
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--dry-run') {
      dryRun = true
    } else if (argv[i] === '--user' && argv[i + 1] && !argv[i + 1].startsWith('--')) {
      users.push(argv[++i])
    } else {
      // The argument itself is not echoed: it may be an email.
      fail(`Invalid argument at position ${i + 1}.\n${USAGE}`)
    }
  }
  if (users.length === 0) fail(`No users given.\n${USAGE}`)
  return { users, dryRun }
}

function maskEmail(email) {
  if (!email) return '(no email)'
  const [local, domain] = email.split('@')
  return `${local.length > 2 ? local.slice(0, 2) : ''}***@${domain}`
}

/** Every requested value must match exactly one auth user. */
async function resolveUsers(supabase, requested) {
  const all = []
  for (let page = 1; ; page++) {
    const { data } = check(await supabase.auth.admin.listUsers({ page, perPage: PER_PAGE }), 'Listing users')
    all.push(...data.users)
    if (data.users.length < PER_PAGE) break
  }

  const resolved = new Map()
  requested.forEach((value, i) => {
    const wanted = value.toLowerCase()
    const matches = all.filter((u) => u.id.toLowerCase() === wanted || u.email?.toLowerCase() === wanted)
    if (matches.length !== 1) {
      fail(`--user #${i + 1} matched ${matches.length} users (expected exactly 1). Nothing was written.`)
    }
    resolved.set(matches[0].id, matches[0])
  })
  return [...resolved.values()]
}

async function printLearned(supabase, userId, cardIds, label) {
  const { count } = check(
    await supabase
      .from('user_card_progress')
      .select('card_id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .in('card_id', cardIds)
      .eq('state', 'Review')
      .gt('reps', 0),
    'Verification',
  )
  console.log(`  ${label}: learned ${count} / total ${cardIds.length}`)
}

async function applyPlan(supabase, userId, plan) {
  let inserted = 0
  if (plan.insert.length > 0) {
    const { data } = check(
      await supabase
        .from('user_card_progress')
        .upsert(plan.insert, { onConflict: 'user_id,card_id', ignoreDuplicates: true })
        .select('card_id'),
      'Insert',
    )
    inserted = data.length
  }

  let promoted = 0
  for (const { card_id, patch } of plan.promote) {
    const { data } = check(
      await supabase
        .from('user_card_progress')
        .update(patch)
        .eq('user_id', userId)
        .eq('card_id', card_id)
        .in('state', PROMOTABLE)
        .select('card_id'),
      'Promotion',
    )
    promoted += data.length
  }
  console.log(`  written: inserted ${inserted}, promoted ${promoted}`)
}

async function main() {
  const { users, dryRun } = parseArgs(process.argv.slice(2))
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url) fail('Missing SUPABASE_URL (or VITE_SUPABASE_URL).')
  if (!key) fail('Missing SUPABASE_SERVICE_ROLE_KEY.')
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

  const targets = await resolveUsers(supabase, users)

  const { data: cards } = check(
    await supabase.from('cards').select('id, character').eq('type', 'hiragana').order('genki_order'),
    'Fetching hiragana cards',
  )
  if (cards.length === 0) fail('No hiragana cards found.')
  const cardIds = cards.map((c) => c.id)
  const characters = new Map(cards.map((c) => [c.id, c.character]))
  const list = (rows) => rows.map((r) => characters.get(r.card_id)).join(' ') || '-'

  for (const user of targets) {
    const { data: progress } = check(
      await supabase
        .from('user_card_progress')
        .select('card_id, state, stability, reps')
        .eq('user_id', user.id)
        .in('card_id', cardIds),
      'Reading progress',
    )
    const plan = planUser(user.id, cards, progress, new Date())

    console.log(`\nUser ${user.id} (${maskEmail(user.email)})`)
    console.log(`  total hiragana: ${cards.length}, already learned (untouched): ${plan.untouched}`)
    console.log(`  to insert: ${plan.insert.length} — ${list(plan.insert)}`)
    console.log(`  to promote: ${plan.promote.length} — ${list(plan.promote)}`)
    await printLearned(supabase, user.id, cardIds, 'before')

    if (!dryRun) {
      await applyPlan(supabase, user.id, plan)
      await printLearned(supabase, user.id, cardIds, 'after')
    }
  }

  if (dryRun) console.log('\nDRY RUN — no changes written')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => fail(err.message))
}
