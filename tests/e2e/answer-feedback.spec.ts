import type { Page } from '@playwright/test'
import { test, expect } from './fixtures/auth'

/**
 * Answer feedback in every mode that shows options (Learn, Review All, Infinite
 * Review): the correct kana's clip plays once per answer and is not cut off, a
 * wrong answer also marks the correct option, and the question still fits a
 * small phone without scrolling.
 */

const SMALL_PHONE = { width: 375, height: 667 }
const CORRECT_MARK = 'Opção correta'

const card = (id: string, character: string, romaji: string, genki_order: number, extra = {}) => ({
  id, character, romaji, type: 'hiragana', group_name: 'vowel', genki_order, derives_from: null, ...extra,
})
const A = card('c1', 'あ', 'a', 1)
const progress = (c: ReturnType<typeof card>) => ({
  id: `p-${c.id}`, card_id: c.id, state: 'Review', stability: 10, due: '2026-06-10T00:00:00Z',
  reps: 5, lapses: 0, last_review: '2026-06-04T00:00:00Z', cards: c,
})

type AudioEvent = { type: 'play' | 'ended' | 'pause'; src: string }

/** Log every clip start / natural end / interruption. */
async function recordAudio(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const log: { type: string; src: string }[] = []
    ;(window as unknown as { __audio: typeof log }).__audio = log
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      const src = new URL(this.src).pathname
      log.push({ type: 'play', src })
      this.addEventListener('ended', () => log.push({ type: 'ended', src }))
      this.addEventListener('pause', () => {
        if (!this.ended) log.push({ type: 'pause', src })
      })
      return play.call(this)
    }
  })
}
const audioLog = (page: Page) =>
  page.evaluate(() => (window as unknown as { __audio: AudioEvent[] }).__audio)
const clearAudio = (page: Page) =>
  page.evaluate(() => { (window as unknown as { __audio: AudioEvent[] }).__audio.length = 0 })

/** No scrollable overflow, and the Next button is fully on screen. */
async function expectFits(page: Page): Promise<void> {
  const overflow = await page.evaluate(() =>
    [document.documentElement, ...document.querySelectorAll('.overflow-y-auto')].map(
      (el) => el.scrollHeight - el.clientHeight,
    ),
  )
  expect(Math.max(...overflow)).toBeLessThanOrEqual(0)
  await expect(page.getByRole('button', { name: /Próximo/ })).toBeInViewport({ ratio: 1 })
}

const CLIP_A = '/audio/kana/male/a.mp3'
const tiles = (page: Page) => page.locator('button:has(span[lang="ja"])')

test.describe('@screenshot answer feedback: Learn', () => {
  test.use({
    viewport: SMALL_PHONE,
    mockTables: { cards: [A, card('c2', 'い', 'i', 2)], user_card_progress: [], review_logs: [] },
  })

  test('right answer: clip plays to the end before the next card', async ({ authedPage: page }) => {
    await recordAudio(page)
    await page.goto('/home')
    await page.getByRole('button', { name: /^Aprender/ }).click()
    await page.getByRole('button', { name: /Entendido/ }).click()
    await expect(page.getByRole('button', { name: 'ka', exact: true })).toBeVisible()
    // Let the introduction screen's own clip finish, so the log holds only the answer's.
    await expect.poll(async () => (await audioLog(page)).at(-1)?.type).toBe('ended')
    await clearAudio(page)
    await page.getByRole('button', { name: 'a', exact: true }).click()
    // The Type B drill (6 tiles) replaces the grid by itself.
    await expect(tiles(page)).toHaveCount(6)
    expect(await audioLog(page)).toEqual([
      { type: 'play', src: CLIP_A },
      { type: 'ended', src: CLIP_A },
    ])
  })

  test('wrong answer: correct cell is marked and its clip plays', async ({ authedPage: page }, testInfo) => {
    await recordAudio(page)
    await page.goto('/home')
    await page.getByRole('button', { name: /^Aprender/ }).click()
    await page.getByRole('button', { name: /Entendido/ }).click()
    await expect(page.getByRole('button', { name: 'ka', exact: true })).toBeVisible()
    await expect(page.getByText(CORRECT_MARK)).toHaveCount(0)
    await clearAudio(page)
    await page.getByRole('button', { name: 'ka', exact: true }).click()
    await expect(page.getByText(CORRECT_MARK)).toHaveCount(1)
    await page.getByRole('button', { name: /Próximo/ }).waitFor()
    await expectFits(page)
    expect((await audioLog(page)).filter((e) => e.type === 'play')).toEqual([{ type: 'play', src: CLIP_A }])
    await page.screenshot({ path: `screenshots/answer-learn-wrong-${testInfo.project.name}.png` })
  })
})

test.describe('@screenshot answer feedback: Learn dakuten', () => {
  const KA = card('k1', 'か', 'ka', 6, { group_name: 'k-group' })
  const GA = card('k2', 'が', 'ga', 47, { group_name: 'g-group', derives_from: 'か', diacritic: 'dakuten' })
  test.use({
    viewport: SMALL_PHONE,
    // か already known: the lesson goes straight to が.
    mockTables: {
      cards: [KA, GA],
      user_card_progress: [{ ...progress(KA), source: 'known' }],
      review_logs: [],
    },
  })

  test('the answer is shown even though the grid has no "ga" cell', async ({ authedPage: page }, testInfo) => {
    await page.goto('/home')
    await page.getByRole('button', { name: /^Aprender/ }).click()
    await page.getByRole('button', { name: /Entendido/ }).click()
    await expect(page.getByRole('button', { name: 'ka', exact: true })).toBeVisible()
    await expect(page.getByText('ga', { exact: true })).toHaveCount(0)
    await page.getByRole('button', { name: 'ka', exact: true }).click()
    await expect(page.getByText(CORRECT_MARK)).toHaveCount(1)
    await page.getByRole('button', { name: /Próximo/ }).waitFor()
    await expectFits(page)
    await page.screenshot({ path: `screenshots/answer-learn-dakuten-${testInfo.project.name}.png` })
  })
})

for (const mode of ['review', 'infinite'] as const) {
  test.describe(`@screenshot answer feedback: ${mode}`, () => {
    test.use({
      viewport: SMALL_PHONE,
      mockTables: { cards: [A], user_card_progress: [progress(A)], review_logs: [] },
    })

  // These options exist only in "Modo fácil" (hard mode, the default, has none).
  test.beforeEach(async ({ authedPage }) => {
    await authedPage.addInitScript(() => localStorage.setItem('tango-easy-review', 'on'))
  })

    test('wrong answer: correct tile is marked and its clip plays', async ({ authedPage: page }, testInfo) => {
      await recordAudio(page)
      if (mode === 'review') {
        await page.goto('/home')
        await page.getByRole('button', { name: /Revisar tudo/ }).click()
      } else {
        await page.goto('/infinite-review')
        await page.getByRole('button', { name: /Hiragana/ }).click()
        await page.getByRole('button', { name: /Começar a praticar/ }).click()
      }
      await expect(tiles(page)).toHaveCount(6)
      await expect(page.getByText(CORRECT_MARK)).toHaveCount(0)
      await tiles(page).filter({ hasNotText: 'あ' }).first().click()
      await expect(tiles(page).filter({ hasText: CORRECT_MARK })).toHaveCount(1)
      await expect(tiles(page).filter({ hasText: 'あ' })).toContainText(CORRECT_MARK)
      await page.getByRole('button', { name: /Próximo/ }).waitFor()
      // The green tile must not report a second, "correct" answer.
      await expect(page.getByRole('status').filter({ hasText: 'Resposta incorreta' })).toHaveCount(1)
      await expect(page.getByText('Correto!')).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Bom', exact: true })).toHaveCount(0)
      await expectFits(page)
      expect((await audioLog(page)).filter((e) => e.type === 'play')).toEqual([{ type: 'play', src: CLIP_A }])
      await page.screenshot({ path: `screenshots/answer-${mode}-wrong-${testInfo.project.name}.png` })

      // The missed card comes back fresh, even when it is the only one.
      await page.getByRole('button', { name: /Próximo/ }).click()
      await expect(page.getByText(CORRECT_MARK)).toHaveCount(0)
      await expect(tiles(page).first()).toBeEnabled()
    })
  })
}
