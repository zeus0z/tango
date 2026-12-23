import type { Locator, Page } from '@playwright/test'
import { test, expect } from './fixtures/auth'

/**
 * Hard mode, the default for both review modes: flip cards without options,
 * rated Errei / Acertei. Also the "Modo fácil" switch that brings options back.
 */

const PHONES = [
  { width: 390, height: 844 },
  { width: 375, height: 667 },
  { width: 360, height: 640 },
]

const card = (id: string, character: string, romaji: string, genki_order: number) => ({
  id, character, romaji, type: 'hiragana', group_name: 'vowel', genki_order, derives_from: null,
})
const CARDS = [card('c1', 'あ', 'a', 1), card('c2', 'い', 'i', 2), card('c3', 'う', 'u', 3)]
const PROGRESS = CARDS.map((c) => ({
  id: `p-${c.id}`, card_id: c.id, state: 'Review', stability: 10, difficulty: 5, elapsed_days: 0,
  scheduled_days: 6, due: '2026-06-10T00:00:00Z', reps: 5, lapses: 0,
  last_review: '2026-06-04T00:00:00Z', cards: c,
}))

test.use({ mockTables: { cards: CARDS, user_card_progress: PROGRESS, review_logs: [] } })

interface Write {
  table: string
  body: { card_id?: string; rating?: string }
}

/**
 * Record every write (answered only once `held` resolves), and answer the per-card progress read with that card's row
 * only (the generic fixture returns all rows, which `maybeSingle` rejects).
 */
async function trackWrites(page: Page, held?: Promise<void>): Promise<Write[]> {
  const writes: Write[] = []
  await page.route('**/rest/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const table = url.pathname.split('/rest/v1/')[1]
    if (request.method() !== 'GET') {
      writes.push({ table, body: request.postDataJSON() ?? {} })
      await held
      await route.fulfill({ status: 201, contentType: 'application/json', body: '[]' })
      return
    }
    const cardId = url.searchParams.get('card_id')?.replace('eq.', '')
    if (table === 'user_card_progress' && url.searchParams.get('card_id')?.startsWith('eq.')) {
      const rows = PROGRESS.filter((p) => p.card_id === cardId)
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows) })
      return
    }
    await route.fallback()
  })
  return writes
}
const count = (writes: Write[], table: string) => writes.filter((w) => w.table === table).length

/** Log the path of every clip that is started. */
async function recordAudio(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const log: string[] = []
    ;(window as unknown as { __audio: string[] }).__audio = log
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      log.push(new URL(this.src).pathname)
      return play.call(this)
    }
  })
}
const clips = (page: Page) => page.evaluate(() => (window as unknown as { __audio: string[] }).__audio)
const clip = (romaji: string) => `/audio/kana/male/${romaji}.mp3`

/** A real click where the button is, without Playwright waiting for it to become clickable. */
async function clickNow(page: Page, target: Locator): Promise<void> {
  await expect(target).toBeEnabled()
  const box = (await target.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
}

const flipCard = (page: Page) => page.getByTestId('flip-card')
const front = (page: Page) => page.getByTestId('flip-front')
const back = (page: Page) => page.getByTestId('flip-back')
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const revealButton = (page: Page) => button(page, 'Mostrar resposta')

async function startReview(page: Page): Promise<void> {
  await page.goto('/home')
  await page.getByRole('button', { name: /Revisar tudo/ }).click()
  await expect(flipCard(page)).toBeVisible()
}

async function startInfinite(page: Page): Promise<void> {
  await page.goto('/infinite-review')
  await page.getByRole('button', { name: /Hiragana/ }).click()
  await page.getByRole('button', { name: /Começar a praticar/ }).click()
  await expect(flipCard(page)).toBeVisible()
}

/** Wait until the card stops moving (slide and flip), for stable screenshots. */
async function settle(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))),
  )
  let previous = ''
  await expect
    .poll(async () => {
      const box = JSON.stringify(await flipCard(page).boundingBox())
      const stable = box === previous
      previous = box
      return stable
    })
    .toBe(true)
  await page.waitForTimeout(500)
}

const shot = async (page: Page, name: string) => {
  if (test.info().project.name !== 'mobile-chromium') return
  await page.screenshot({ path: `screenshots/hard-${name}.png` })
}

/** The page does not scroll, and everything on the card face stays inside it. */
async function expectFits(page: Page, controls: Locator[], face?: Locator): Promise<void> {
  const overflow = await page.evaluate(() =>
    [document.documentElement, ...document.querySelectorAll('[data-testid="content"]')].map(
      (el) => el.scrollHeight - el.clientHeight,
    ),
  )
  expect(Math.max(...overflow)).toBeLessThanOrEqual(0)
  for (const control of controls) await expect(control).toBeInViewport({ ratio: 1 })
  if (!face) return
  const spill = await face.evaluate((el) => {
    const box = el.getBoundingClientRect()
    return Math.max(
      0,
      ...[...el.children].map((child) => {
        const c = child.getBoundingClientRect()
        return Math.max(box.top - c.top, c.bottom - box.bottom, box.left - c.left, c.right - box.right)
      }),
    )
  })
  expect(spill).toBeLessThanOrEqual(0)
}

/** Not in the DOM and not in the accessibility tree. */
async function expectAnswerHidden(page: Page, answer: string): Promise<void> {
  await expect(back(page)).toBeEmpty()
  await expect(back(page)).not.toHaveAttribute('aria-label')
  await expect(page.getByTestId('content').getByText(answer, { exact: true })).toHaveCount(0)
  const tree = await page.locator('body').ariaSnapshot()
  expect(tree).not.toContain('Resposta')
  expect(tree).not.toMatch(new RegExp(`(^|[\\s":])${answer}($|[\\s",])`, 'm'))
}

test.describe('@screenshot hard mode: Review All', () => {
  test.use({ viewport: PHONES[0] })

  test('reveal, rate, missed card returns, one save per rating, summary', async ({ authedPage: page }) => {
    let releaseSave = () => {}
    const writes = await trackWrites(page, new Promise<void>((resolve) => (releaseSave = resolve)))
    await startReview(page)

    // あ: kana → sound, revealed by tapping the card.
    await expect(front(page)).toContainText('あ')
    await expectAnswerHidden(page, 'a')
    await expect(front(page).getByRole('button')).toHaveCount(0)
    await settle(page)
    await shot(page, 'kana-front')
    await flipCard(page).click()
    await expect(page.getByRole('group', { name: 'Resposta: あ, a' })).toBeVisible()
    await settle(page)
    await shot(page, 'kana-back')

    // The next card does not wait for the save: its first write is still unanswered.
    await button(page, 'Errei').click()
    await expect(front(page)).toContainText('i')
    await expect(revealButton(page)).toBeFocused()
    await expect.poll(() => count(writes, 'user_card_progress')).toBe(1)
    expect(count(writes, 'review_logs')).toBe(0)
    releaseSave()
    await expect.poll(() => count(writes, 'review_logs')).toBe(1)

    // い: sound → kana, revealed with the button.
    await expectAnswerHidden(page, 'い')
    await expect(front(page).getByRole('button', { name: 'Reproduzir pronúncia' })).toBeVisible()
    await settle(page)
    await shot(page, 'sound-front')
    await revealButton(page).click()
    await expect(page.getByRole('group', { name: 'Resposta: い, i' })).toBeVisible()
    await settle(page)
    await shot(page, 'sound-back')
    await button(page, 'Acertei').click()
    await expect.poll(() => count(writes, 'review_logs')).toBe(2)

    await expect(front(page)).toContainText('う')
    await revealButton(page).click()
    await button(page, 'Acertei').click()

    // The missed card is back at the end, asked the same way.
    await expect(front(page)).toContainText('あ')
    await expect(flipCard(page)).toHaveAttribute('data-direction', 'kana-to-sound')
    await revealButton(page).click()
    await button(page, 'Acertei').click()

    await expect(page.getByTestId('review-celebration')).toBeVisible()
    await expect.poll(() => count(writes, 'review_logs')).toBe(4)
    expect(count(writes, 'user_card_progress')).toBe(4)
    expect(writes.filter((w) => w.table === 'review_logs' && w.body.card_id === 'c1').map((w) => w.body.rating))
      .toEqual(['Again', 'Good'])
  })

  test('ratings take a real click as soon as they are enabled', async ({ authedPage: page }) => {
    await trackWrites(page)
    await startReview(page)
    for (const [rating, next] of [['Errei', 'i'], ['Acertei', 'う']]) {
      await revealButton(page).click()
      await clickNow(page, button(page, rating))
      await expect(front(page)).toContainText(next)
    }
  })

  test('keyboard only', async ({ authedPage: page }) => {
    await trackWrites(page)
    await startReview(page)
    await expect(revealButton(page)).toBeFocused()
    await expect(revealButton(page)).toHaveAccessibleDescription(/あ.*Qual é o som\?/)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('group', { name: 'Resposta: あ, a' })).toBeFocused()
    // Enter on the answer must not rate.
    await page.keyboard.press('Enter')
    await expect(button(page, 'Acertei')).toBeEnabled()
    await page.keyboard.press('Tab')
    await expect(back(page).getByRole('button', { name: 'Reproduzir pronúncia' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(button(page, 'Errei')).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(button(page, 'Acertei')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(front(page)).toContainText('i')
    await expect(revealButton(page)).toBeFocused()
    await expect(back(page)).toBeEmpty()
  })

  test('reduced motion swaps the faces without a transition', async ({ authedPage: page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await trackWrites(page)
    await startReview(page)
    for (const face of [front(page), back(page)]) {
      await expect(face).toHaveCSS('transition-property', 'none')
    }
    await revealButton(page).click()
    await expect(page.getByRole('group', { name: 'Resposta: あ, a' })).toBeVisible()
  })

  test('clips play for each direction', async ({ authedPage: page }) => {
    await recordAudio(page)
    await trackWrites(page)
    await startReview(page)
    expect(await clips(page)).toEqual([])
    await revealButton(page).click()
    expect(await clips(page)).toEqual([clip('a')])
    await button(page, 'Acertei').click()
    await expect(front(page)).toContainText('i')
    expect(await clips(page)).toEqual([clip('a'), clip('i')])
    await revealButton(page).click()
    expect(await clips(page)).toEqual([clip('a'), clip('i'), clip('i')])
    await button(page, 'Acertei').click()
    await expect(front(page)).toContainText('う')
    expect(await clips(page)).toHaveLength(3)
  })

  test('no clip plays with Sons off', async ({ authedPage: page }) => {
    await page.addInitScript(() => localStorage.setItem('tango-sfx', 'off'))
    await recordAudio(page)
    await trackWrites(page)
    await startReview(page)
    for (const next of ['i', 'う']) {
      await revealButton(page).click()
      await button(page, 'Acertei').click()
      await expect(front(page)).toContainText(next)
    }
    expect(await clips(page)).toEqual([])
  })
})

test.describe('@screenshot hard mode: Infinite Review', () => {
  test.use({ viewport: PHONES[0] })

  test('no writes, score, end screen, practise again', async ({ authedPage: page }) => {
    const writes = await trackWrites(page)
    await startInfinite(page)
    const score = page.getByTestId('score')
    await expect(score).toHaveAccessibleName('0 acertos, 0 erros')

    for (const rating of ['Acertei', 'Errei', 'Acertei', 'Acertei', 'Acertei']) {
      await revealButton(page).click()
      await button(page, rating).click()
    }
    await expect(score).toHaveAccessibleName('4 acertos, 1 erro')
    await settle(page)
    await shot(page, 'infinite')

    await button(page, '✕ Sair').click()
    await expect(page.getByRole('heading', { name: 'Prática encerrada' })).toBeVisible()
    await expect(page.getByTestId('final-score')).toContainText('✓ 4')
    await expect(page.getByTestId('final-score')).toContainText('✗ 1')
    await expect(page.getByText('80%')).toBeVisible()
    await expect(button(page, 'Voltar ao início')).toBeFocused()
    await shot(page, 'infinite-end')

    await button(page, 'Praticar de novo').click()
    await expect(score).toHaveAccessibleName('0 acertos, 0 erros')
    await button(page, '✕ Sair').click()
    await expect(page).toHaveURL(/\/home$/)
    expect(writes).toEqual([])
  })
})

for (const viewport of PHONES) {
  test.describe(`hard mode fits ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport })

    for (const mode of ['review', 'infinite'] as const) {
      test(mode, async ({ authedPage: page }) => {
        await trackWrites(page)
        await (mode === 'review' ? startReview(page) : startInfinite(page))
        // The first card asks from the kana, the second from the sound.
        for (const direction of ['kana-to-sound', 'sound-to-kana']) {
          await expect(flipCard(page)).toHaveAttribute('data-direction', direction)
          await expect(revealButton(page)).toBeEnabled()
          await settle(page)
          await expectFits(page, [revealButton(page), flipCard(page)], front(page))
          await revealButton(page).click()
          await expect(button(page, 'Acertei')).toBeEnabled()
          await settle(page)
          await expectFits(page, [button(page, 'Errei'), button(page, 'Acertei'), flipCard(page)], back(page))
          await button(page, 'Acertei').click()
        }
        if (mode === 'review') return
        await button(page, '✕ Sair').click()
        await expect(page.getByRole('heading', { name: 'Prática encerrada' })).toBeVisible()
        await expectFits(page, [button(page, 'Voltar ao início'), button(page, 'Praticar de novo')])
      })
    }
  })
}

test.describe('@screenshot Modo fácil', () => {
  test.use({ viewport: PHONES[0] })

  test('persists over a reload and brings the options back', async ({ authedPage: page }) => {
    await trackWrites(page)
    await page.goto('/account')
    const toggle = page.getByRole('switch', { name: /Modo fácil/ })
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    await toggle.click()
    await page.reload()
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    await shot(page, 'account')

    await page.goto('/home')
    await page.getByRole('button', { name: /Revisar tudo/ }).click()
    const tiles = page.locator('button:has(span[lang="ja"])')
    await expect(tiles).toHaveCount(6)
    await expect(flipCard(page)).toHaveCount(0)
    await tiles.filter({ hasText: 'あ' }).click()
    for (const name of ['Difícil', 'Bom', 'Fácil']) await expect(button(page, name)).toBeVisible()
  })
})
