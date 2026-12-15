import { test, expect } from '@playwright/test'
import { t } from '../../src/lib/constants/strings'
import {
  TEST_EMAIL,
  generateLoginLink,
  testUserClient,
} from '../../scripts/local/lib.mjs'

/**
 * Smoke test against the REAL local Supabase stack (no mocks).
 * Only the dedicated test user's own progress/logs are reset and seeded;
 * nothing else in the shared database is touched.
 */

let userId = ''

test.beforeAll(async () => {
  const { client: db, userId: id } = await testUserClient()
  userId = id

  // Reset ONLY this user's progress (scoped by user_id).
  for (const table of ['review_logs', 'user_card_progress']) {
    const { error } = await db.from(table).delete().eq('user_id', userId)
    if (error) throw error
  }

  // Seed one COMPLETE group (the 5 vowels, all Mastered) so the DB holds a fully
  // learned group, not a half-learned one. Learn then moves on to the next group.
  const { data: cards, error: cardErr } = await db
    .from('cards')
    .select('id')
    .eq('type', 'hiragana')
    .eq('group_name', 'vowel')
  if (cardErr) throw cardErr
  expect(cards).toHaveLength(5)
  const { error } = await db.from('user_card_progress').insert(
    cards!.map((c) => ({
      user_id: userId,
      card_id: c.id,
      state: 'Review',
      stability: 30,
      difficulty: 5,
      reps: 5,
      due: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      last_review: new Date().toISOString(),
    })),
  )
  if (error) throw error
})

test('magic-link login, Home shows DB data, Learn session renders', async ({ page }) => {
  // Warm the Vite dev server first: on a cold start its dep optimizer can reload
  // the page mid-test and drop router state.
  await page.goto('/')
  await expect(page.getByRole('heading', { name: t.landing.headline })).toBeVisible()

  // Log in (one-time link -> redirects to /home with the session in the hash).
  await page.goto(await generateLoginLink({ redirectTo: 'http://localhost:5180/home' }))
  await expect(page).toHaveURL(/\/home/)
  await expect(page.getByText(t.home.signedInAs(TEST_EMAIL))).toBeVisible()

  // Home renders data that only exists in the DB: the seeded mastered vowels...
  await expect(page.getByRole('heading', { name: t.home.hiraganaProgress })).toBeVisible()
  await expect(page.getByLabel(t.alphabet.cellAriaLabel('あ', 'a', t.mastery.Mastered))).toBeVisible()
  await expect(page.getByLabel(t.alphabet.cellAriaLabel('お', 'o', t.mastery.Mastered))).toBeVisible()
  // ...and nothing beyond them.
  await expect(page.getByLabel(t.alphabet.cellAriaLabel('か', 'ka', t.mastery.Unseen))).toBeVisible()

  // Start a Learn session (the next group is introduced from DB cards). Retry the
  // whole click -> intro step: a late dev-server reload can bounce back to Home.
  await expect(async () => {
    await page.goto('/home')
    await page.getByRole('button', { name: new RegExp(`^${t.sessionMode.learnLabel}`) }).click({ timeout: 5000 })
    await expect(page).toHaveURL(/\/session/, { timeout: 5000 })
    await expect(page.getByRole('button', { name: t.introduce.gotIt })).toBeVisible({ timeout: 5000 })
  }).toPass({ timeout: 45_000 })
})
