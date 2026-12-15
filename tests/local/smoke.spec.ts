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

  // Seed one known DB row: あ mastered (Review + stability >= 21 days).
  const { data: card, error: cardErr } = await db
    .from('cards')
    .select('id')
    .eq('character', 'あ')
    .eq('type', 'hiragana')
    .single()
  if (cardErr) throw cardErr
  const { error } = await db.from('user_card_progress').insert({
    user_id: userId,
    card_id: card.id,
    state: 'Review',
    stability: 30,
    difficulty: 5,
    reps: 5,
    due: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    last_review: new Date().toISOString(),
  })
  if (error) throw error
})

test('magic-link login, Home shows DB data, Learn session renders', async ({ page }) => {
  // Log in (one-time link -> redirects to /home with the session in the hash).
  await page.goto(await generateLoginLink({ redirectTo: 'http://localhost:5180/home' }))
  await expect(page).toHaveURL(/\/home/)
  await expect(page.getByText(t.home.signedInAs(TEST_EMAIL))).toBeVisible()

  // Home renders data that only exists in the DB: the seeded mastered card.
  await expect(page.getByRole('heading', { name: t.home.hiraganaProgress })).toBeVisible()
  await expect(
    page.getByLabel(t.alphabet.cellAriaLabel('あ', 'a', t.mastery.Mastered)),
  ).toBeVisible()
  await expect(
    page.getByLabel(t.alphabet.cellAriaLabel('い', 'i', t.mastery.Unseen)),
  ).toBeVisible()

  // Start a Learn session: next unseen kana is introduced from DB cards.
  await page.getByRole('button', { name: new RegExp(`^${t.sessionMode.learnLabel}`) }).click()
  await expect(page).toHaveURL(/\/session/)
  await expect(page.getByRole('button', { name: t.introduce.gotIt })).toBeVisible()
})
