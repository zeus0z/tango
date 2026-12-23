import type { Locator } from '@playwright/test'
import { test, expect } from './fixtures/auth'

/**
 * @screenshot — capture each screen across both viewports without running the
 * app by hand. Run with `pnpm screenshots`; PNGs land in `screenshots/` named
 * `<route>-<project>.png` (e.g. `home-mobile-chromium.png`).
 *
 * Every route uses the authed page (seeded session + Supabase mock). A seeded
 * session is harmless on the public landing/login pages, so one path covers all.
 */

const ROUTES: Array<{ name: string; path: string }> = [
  { name: 'landing', path: '/' },
  { name: 'login', path: '/login' },
  { name: 'home', path: '/home' },
  { name: 'progress', path: '/progress' },
  { name: 'session', path: '/session' },
  { name: 'account', path: '/account' },
]

/** Resolves once the element's bounding box is identical on two consecutive polls. */
async function expectStable(locator: Locator): Promise<void> {
  let prev = ''
  await expect
    .poll(async () => {
      const box = JSON.stringify(await locator.boundingBox())
      const stable = box === prev
      prev = box
      return stable
    })
    .toBe(true)
}

test.describe('@screenshot', () => {
  for (const { name, path } of ROUTES) {
    test(`capture ${name}`, async ({ authedPage }, testInfo) => {
      await authedPage.goto(path)
      // Let lazy chunks + entry animations settle.
      await authedPage.waitForLoadState('networkidle')
      await authedPage.screenshot({
        path: `screenshots/${name}-${testInfo.project.name}.png`,
        fullPage: true,
      })
    })
  }
})

/**
 * Infinite Review (PER-26). Needs learnt hiragana cards (with `type` + `id`) so
 * the setup screen enables hiragana and the looping session can render a card.
 * The /session screen reads location state, so we click through from setup
 * rather than navigating directly.
 */
const IR_CARDS = [
  { id: 'c1', character: 'あ', romaji: 'a', type: 'hiragana', group_name: 'vowel', genki_order: 1 },
  { id: 'c2', character: 'い', romaji: 'i', type: 'hiragana', group_name: 'vowel', genki_order: 2 },
  { id: 'c3', character: 'う', romaji: 'u', type: 'hiragana', group_name: 'vowel', genki_order: 3 },
]
const IR_PROGRESS = IR_CARDS.map((c, i) => ({
  id: `p${i}`,
  card_id: c.id,
  state: 'Review',
  stability: 10,
  due: '2026-06-10T00:00:00Z',
  reps: 5,
  lapses: 0,
  last_review: '2026-06-04T00:00:00Z',
  cards: { character: c.character, romaji: c.romaji, group_name: c.group_name, genki_order: c.genki_order },
}))

test.describe('@screenshot infinite-review', () => {
  test.use({ mockTables: { cards: IR_CARDS, user_card_progress: IR_PROGRESS } })

  // These options exist only in "Modo fácil" (hard mode, the default, has none).
  test.beforeEach(async ({ authedPage }) => {
    await authedPage.addInitScript(() => localStorage.setItem('tango-easy-review', 'on'))
  })

  test('capture infinite-review setup + session', async ({ authedPage }, testInfo) => {
    const project = testInfo.project.name

    // Setup / details screen
    await authedPage.goto('/infinite-review')
    await authedPage.waitForLoadState('networkidle')
    await authedPage.getByRole('button', { name: /Hiragana/ }).waitFor()
    await authedPage.screenshot({
      path: `screenshots/infinite-review-setup-${project}.png`,
      fullPage: true,
    })

    // Pick hiragana, start, capture the looping session
    await authedPage.getByRole('button', { name: /Hiragana/ }).click()
    await authedPage.getByRole('button', { name: /Começar a praticar/ }).click()
    await authedPage.waitForLoadState('networkidle')
    await authedPage.getByText(/Sair/).waitFor()
    await authedPage.screenshot({
      path: `screenshots/infinite-review-session-${project}.png`,
      fullPage: true,
    })
  })
})

/**
 * Learn intro (PER-30 mnemonics). The Learn queue introduces unseen base
 * characters on a full-screen IntroduceCharacter, which shows the "Memory hook"
 * with the MnemonicViewer (one hook + ‹ › arrows) by default. We click the Learn
 * mode from /home (it navigates to /session with location state) rather than
 * hitting /session directly. Empty progress => the first base char is "unseen".
 */
const LEARN_CARDS = [
  { id: 'c1', character: 'あ', romaji: 'a', type: 'hiragana', group_name: 'vowel', genki_order: 1, derives_from: null, mnemonics_pt: ['Tem um A maiúsculo escondido — uma abelha pousada nele', 'Um abacaxi, com a coroa espetada em cima'] },
  { id: 'c2', character: 'い', romaji: 'i', type: 'hiragana', group_name: 'vowel', genki_order: 2, derives_from: null, mnemonics_pt: ['Duas ilhas pequenas lado a lado', 'Dois dedinhos fazendo sinal de paz — "íi"'] },
  { id: 'c3', character: 'う', romaji: 'u', type: 'hiragana', group_name: 'vowel', genki_order: 3, derives_from: null, mnemonics_pt: ['Um urubu de perfil, com o bico curvado', 'Uma curva em U na estrada — faz o retorno, "uuu"'] },
]

test.describe('@screenshot learn-mnemonic', () => {
  test.use({ mockTables: { cards: LEARN_CARDS, user_card_progress: [], review_logs: [] } })

  test('capture learn intro with mnemonic viewer', async ({ authedPage }, testInfo) => {
    await authedPage.goto('/home')
    await authedPage.waitForLoadState('networkidle')

    // Start a Learn session (navigates to /session via location state).
    await authedPage.getByRole('button', { name: /^Aprender/ }).click()
    await authedPage.waitForLoadState('networkidle')

    // Mnemonics are temporarily hidden (SHOW_MNEMONICS=false in src/lib/constants/features.ts).
    await authedPage.getByRole('button', { name: /Entendido/ }).waitFor()
    await expect(authedPage.getByText(/Como lembrar/)).toHaveCount(0)
    await authedPage.screenshot({
      path: `screenshots/learn-mnemonic-${testInfo.project.name}.png`,
      fullPage: true,
    })
  })
})

/**
 * Drill answer feedback (PER-31 — Learn mode rating removal + persistent
 * feedback). Learn mode never shows Hard/Good/Easy; a wrong drill answer
 * holds its red/green marking and shows a "Next →" button instead of
 * auto-advancing. Captures the Type A (symbol → sound) wrong-answer state.
 */
test.describe('@screenshot learn-drill-feedback', () => {
  test.use({ mockTables: { cards: LEARN_CARDS, user_card_progress: [], review_logs: [] } })

  test('capture learn drill wrong-answer feedback + Next button', async ({ authedPage }, testInfo) => {
    await authedPage.goto('/home')
    await authedPage.waitForLoadState('networkidle')
    await authedPage.getByRole('button', { name: /^Aprender/ }).click()
    await authedPage.waitForLoadState('networkidle')

    // Intro screen for あ → drill (Type A: symbol → sound)
    await authedPage.getByRole('button', { name: /Entendido/ }).click()
    // The romaji grid is visible right after the card loads — no tap to reveal.
    await expect(authedPage.locator('p.font-ja[lang="ja"]')).toBeVisible()
    await expect(authedPage.getByRole('button', { name: 'ka', exact: true })).toBeVisible()
    await authedPage.getByRole('button', { name: 'ka', exact: true }).click() // wrong (correct is 'a')

    await authedPage.getByRole('button', { name: /Próximo/ }).waitFor()
    await authedPage.screenshot({
      path: `screenshots/learn-drill-feedback-${testInfo.project.name}.png`,
      fullPage: true,
    })
  })
})

/**
 * Lesson exit confirmation + correct-answer auto-advance. A correct drill
 * answer advances by itself (the Next button disappears without a tap), and
 * leaving mid-lesson asks for confirmation because nothing is saved.
 */
test.describe('@screenshot learn-exit-confirm', () => {
  test.use({ mockTables: { cards: LEARN_CARDS, user_card_progress: [], review_logs: [] } })

  test('capture lesson exit confirmation dialog', async ({ authedPage }, testInfo) => {
    await authedPage.goto('/home')
    await authedPage.waitForLoadState('networkidle')
    await authedPage.getByRole('button', { name: /^Aprender/ }).click()
    await authedPage.waitForLoadState('networkidle')

    await authedPage.getByRole('button', { name: /Entendido/ }).click()
    await expect(authedPage.getByRole('button', { name: 'a', exact: true })).toBeVisible()
    await authedPage.getByRole('button', { name: 'a', exact: true }).click() // correct

    // Auto-advance: the Next button must go away without being tapped.
    await expect(authedPage.getByRole('button', { name: /Próximo/ })).toBeHidden({ timeout: 5000 })

    await authedPage.getByRole('button', { name: /Início/ }).click()
    await authedPage.getByText('Sair da lição?').waitFor()
    await authedPage.screenshot({
      path: `screenshots/learn-exit-confirm-${testInfo.project.name}.png`,
      fullPage: true,
    })

    // "Continuar lição" keeps the lesson; "Sair mesmo assim" goes home.
    await authedPage.getByRole('button', { name: 'Continuar lição' }).click()
    await expect(authedPage.getByText('Sair da lição?')).toHaveCount(0)
    await authedPage.getByRole('button', { name: /Início/ }).click()
    await authedPage.getByRole('button', { name: 'Sair mesmo assim' }).click()
    await expect(authedPage).toHaveURL(/\/home/)
  })
})

/**
 * Review mode wrong-answer feedback (PER-31). Correct answers still show
 * Hard/Good/Easy (unchanged); wrong answers now hold their feedback and show
 * "Next →" instead of auto-advancing.
 */
const REVIEW_FEEDBACK_CARDS = [
  { id: 'c1', character: 'あ', romaji: 'a', type: 'hiragana', group_name: 'vowel', genki_order: 1 },
]
const REVIEW_FEEDBACK_PROGRESS = [
  {
    id: 'p1', card_id: 'c1', state: 'Review', stability: 10, due: '2026-06-10T00:00:00Z',
    reps: 5, lapses: 0, last_review: '2026-06-04T00:00:00Z',
    cards: { character: 'あ', romaji: 'a', group_name: 'vowel', genki_order: 1 },
  },
]

test.describe('@screenshot review-drill-feedback', () => {
  test.use({ mockTables: { cards: REVIEW_FEEDBACK_CARDS, user_card_progress: REVIEW_FEEDBACK_PROGRESS } })

  // These options exist only in "Modo fácil" (hard mode, the default, has none).
  test.beforeEach(async ({ authedPage }) => {
    await authedPage.addInitScript(() => localStorage.setItem('tango-easy-review', 'on'))
  })

  test('capture review wrong-answer feedback + Next button', async ({ authedPage }, testInfo) => {
    await authedPage.goto('/home')
    await authedPage.waitForLoadState('networkidle')
    await authedPage.getByRole('button', { name: /Revisar tudo/ }).click()
    await authedPage.waitForLoadState('networkidle')

    // The 6 options are visible right after the card loads — no tap to reveal.
    const tiles = authedPage.locator('button:has(span[lang="ja"])')
    await expect(tiles).toHaveCount(6)
    await expect(tiles.first()).toBeVisible()
    // Wait for the slide-in to settle (position stops changing), then tap a wrong tile.
    await expectStable(tiles.first())
    await tiles.filter({ hasNotText: 'あ' }).first().click() // wrong

    await authedPage.getByRole('button', { name: /Próximo/ }).waitFor()
    await authedPage.screenshot({
      path: `screenshots/review-drill-feedback-${testInfo.project.name}.png`,
      fullPage: true,
    })
  })
})

/**
 * Account page (PER-36) — replaces the old avatar dropdown. Tapping the
 * avatar on /home now navigates straight to /account, which holds the theme
 * picker, font picker (PER-40, moved here), and sign out. Captures the page
 * itself, then applied Klee One font and two applied themes (Meia-noite,
 * Sakura) per PER-36's acceptance criteria.
 */
test.describe('@screenshot account-page', () => {
  test('capture account page, applied font, and two applied themes', async ({ authedPage }, testInfo) => {
    const project = testInfo.project.name

    await authedPage.goto('/home')
    await authedPage.waitForLoadState('networkidle')

    // Avatar now navigates directly to /account (no dropdown)
    await authedPage.getByRole('button', { name: /Menu da conta/ }).click()
    await authedPage.waitForLoadState('networkidle')
    await authedPage.getByText('Aparência').waitFor()

    await authedPage.screenshot({
      path: `screenshots/account-page-${project}.png`,
      fullPage: true,
    })

    // Select "Livro didático" (Klee One) and capture the result
    await authedPage.getByRole('button', { name: 'Livro didático' }).click()
    await authedPage.waitForLoadState('networkidle')
    await authedPage.screenshot({
      path: `screenshots/font-klee-one-${project}.png`,
      fullPage: true,
    })

    // Select the Meia-noite theme and capture the applied result
    await authedPage.getByRole('button', { name: 'Meia-noite' }).click()
    await authedPage.waitForTimeout(150) // CSS var swap, no navigation/animation to wait on
    await authedPage.screenshot({
      path: `screenshots/theme-midnight-${project}.png`,
      fullPage: true,
    })

    // Select the Sakura theme and capture the applied result
    await authedPage.getByRole('button', { name: 'Sakura' }).click()
    await authedPage.waitForTimeout(150)
    await authedPage.screenshot({
      path: `screenshots/theme-sakura-${project}.png`,
      fullPage: true,
    })
  })
})

/**
 * "Hiragana que já sei" (Option B): edit mode on the Progress map + the
 * character dialog. Default fixtures give あ/い (Revisando, dimmed in edit
 * mode), う (Aprendendo, promotable) and everything else unseen. The
 * known-kana state is a `source: 'known'` row that was never reviewed.
 */
const KNOWN_ROW = {
  id: 'pk1',
  card_id: 'c9',
  state: 'Review',
  stability: 14,
  due: new Date(Date.now() + 9 * 86_400_000).toISOString(),
  reps: 1,
  lapses: 0,
  last_review: new Date().toISOString(),
  source: 'known',
  cards: { character: 'ぬ', romaji: 'nu', group_name: 'n-group', genki_order: 23 },
}

test.describe('@screenshot known-kana', () => {
  test('capture progress edit mode with a selection', async ({ authedPage }, testInfo) => {
    await authedPage.goto('/progress')
    await authedPage.getByRole('button', { name: 'Marcar os que já sei' }).click()
    await expect(authedPage.getByText('Modo de edição')).toBeVisible()
    // Focus moves into the edit UI (the toggle button is gone)...
    await expect(authedPage.locator('[tabindex="-1"]', { hasText: 'já sabe' })).toBeFocused()
    // Salvar is disabled until something is picked.
    await expect(authedPage.getByRole('button', { name: 'Salvar' })).toBeDisabled()

    // Row shortcut (か行) + a single tile (う is Aprendendo) + a handakuten tile.
    await authedPage.getByRole('button', { name: 'か行' }).click()
    await authedPage.getByRole('gridcell', { name: /^う \(u\)/ }).click()
    await authedPage.getByRole('gridcell', { name: /^ぱ \(pa\)/ }).click()
    // Revisando kana are dimmed and not selectable.
    await expect(authedPage.getByRole('gridcell', { name: /^あ \(a\)/ })).toBeDisabled()
    await expect(authedPage.getByRole('button', { name: 'Salvar (7)' })).toBeEnabled()

    await authedPage.waitForLoadState('networkidle')
    await authedPage.screenshot({
      path: `screenshots/progress-known-edit-${testInfo.project.name}.png`,
      fullPage: true,
    })

    // Cancelar leaves edit mode without saving.
    await authedPage.getByRole('button', { name: 'Cancelar' }).click()
    // ...and returns to the toggle button on exit.
    await expect(authedPage.getByRole('button', { name: 'Marcar os que já sei' })).toBeFocused()
    await expect(authedPage.getByRole('button', { name: 'Marcar os que já sei' })).toBeVisible()
  })

  test('capture dialog for an unseen kana ("Já sei este")', async ({ authedPage }, testInfo) => {
    await authedPage.goto('/progress')
    await authedPage.getByRole('gridcell', { name: /^ぬ \(nu\)/ }).click()
    await expect(authedPage.getByRole('button', { name: 'Já sei este' })).toBeVisible()
    await authedPage.screenshot({
      path: `screenshots/progress-known-dialog-unseen-${testInfo.project.name}.png`,
      fullPage: true,
    })
  })
})

test.describe('@screenshot known-kana-marked', () => {
  test.use({ mockTables: { user_card_progress: [KNOWN_ROW] } })

  test('capture dialog for a known, never-reviewed kana ("Desfazer")', async ({ authedPage }, testInfo) => {
    await authedPage.goto('/progress')
    await authedPage.getByRole('gridcell', { name: /^ぬ \(nu\)/ }).click()
    await expect(authedPage.getByRole('button', { name: 'Desfazer' })).toBeVisible()
    // Fake stats are hidden; next review + stability are shown instead.
    await expect(authedPage.getByRole('dialog').getByText('Precisão')).toHaveCount(0)
    await expect(authedPage.getByText('14.0d')).toBeVisible()
    await authedPage.screenshot({
      path: `screenshots/progress-known-dialog-known-${testInfo.project.name}.png`,
      fullPage: true,
    })
  })
})

/**
 * Session-end celebrations (1a learn map pops, 2b hanko stamp).
 *
 * Learn: ONE lesson run per project with a minimal one-kana mock lesson; it
 * checks tap-to-skip under normal motion (the skip lands on the static end
 * state, so the screenshot is deterministic), the CTA being reachable without
 * scrolling on small phones, and focus moving to the CTA.
 * Review: reduced motion gives the deterministic end state.
 * No sleeps: every step waits on the element it needs.
 */
const MINI_LEARN_CARDS = [LEARN_CARDS[0]]

/** Plays the one-kana lesson (all answers correct) until the celebration screen is mounted. */
async function finishMiniLesson(page: import('@playwright/test').Page) {
  const done = page.getByTestId('learn-celebration')
  const intro = page.getByRole('button', { name: /Entendido/ })
  const typeA = page.locator('button:enabled').filter({ hasText: /^a$/ }) // symbol -> sound
  const typeB = page
    .locator('button:enabled:not([role=gridcell])')
    .filter({ has: page.locator('span[lang="ja"]') })
    .filter({ hasText: 'あ' }) // sound -> symbol
  for (let step = 0; step < 12; step++) {
    await expect(done.or(intro).or(typeA).or(typeB).first()).toBeVisible()
    if (await done.isVisible()) return
    // After each tap wait for that control to be gone (disabled/exited) so the
    // next iteration never grabs a screen that is animating out.
    if (await intro.isVisible()) {
      await intro.click()
      await expect(intro).toBeHidden()
    } else if ((await typeA.count()) > 0) {
      await typeA.first().click()
      await expect(typeA).toHaveCount(0)
    } else if ((await typeB.count()) > 0) {
      await typeB.first().click()
      await expect(typeB).toHaveCount(0)
    }
  }
  throw new Error('lesson did not reach the summary')
}

test.describe('@screenshot learn-celebration', () => {
  test.use({ mockTables: { cards: MINI_LEARN_CARDS, user_card_progress: [], review_logs: [] } })

  test('tap skips to the end state; it fits the phone; screenshot', async ({ authedPage }, testInfo) => {
    await authedPage.goto('/home')
    await authedPage.waitForLoadState('networkidle')
    await authedPage.getByRole('button', { name: /^Aprender/ }).click()
    await authedPage.waitForLoadState('networkidle') // plan loaded; the intro stops re-mounting
    await finishMiniLesson(authedPage)

    const root = authedPage.getByTestId('learn-celebration')
    // Tap while the animation is really playing (the pops last ~2 s, so there is time).
    await expect(root).toHaveAttribute('data-state', 'playing')
    await root.click({ position: { x: 5, y: 5 }, force: true }) // tap anywhere
    await expect(root).toHaveAttribute('data-state', 'final')
    const cta = authedPage.getByRole('button', { name: 'Voltar ao início' })
    await expect(cta).toBeVisible()
    await expect(cta).toBeFocused()
    await expect(root.locator('[data-character="あ"]')).toBeVisible()

    // Fits without scrolling on small phones (or at least the CTA is on screen).
    for (const size of [
      { width: 375, height: 667 },
      { width: 390, height: 844 },
    ]) {
      await authedPage.setViewportSize(size)
      const fits = await authedPage.evaluate(() => {
        const btn = [...document.querySelectorAll('button')].find((b) => /Voltar ao início/.test(b.textContent ?? ''))
        const r = btn?.getBoundingClientRect()
        return {
          noScroll: document.documentElement.scrollHeight <= window.innerHeight,
          ctaOnScreen: !!r && r.bottom <= window.innerHeight && r.top >= 0,
        }
      })
      expect(fits.noScroll, `no scroll at ${size.width}x${size.height}`).toBe(true)
      expect(fits.ctaOnScreen, `CTA on screen at ${size.width}x${size.height}`).toBe(true)
    }

    await authedPage.setViewportSize({ width: 375, height: 667 })
    await authedPage.screenshot({
      path: `screenshots/learn-celebration-${testInfo.project.name}.png`,
      fullPage: true,
    })
  })
})

test.describe('@screenshot review-celebration', () => {
  test.use({ mockTables: { cards: REVIEW_FEEDBACK_CARDS, user_card_progress: REVIEW_FEEDBACK_PROGRESS } })

  // These options exist only in "Modo fácil" (hard mode, the default, has none).
  test.beforeEach(async ({ authedPage }) => {
    await authedPage.addInitScript(() => localStorage.setItem('tango-easy-review', 'on'))
  })

  test('capture review end state (reduced motion) with the hanko stamp', async ({ authedPage }, testInfo) => {
    await authedPage.emulateMedia({ reducedMotion: 'reduce' })
    await authedPage.goto('/home')
    await authedPage.waitForLoadState('networkidle')
    await authedPage.getByRole('button', { name: /Revisar tudo/ }).click()
    await authedPage.waitForLoadState('networkidle')

    const tiles = authedPage.locator('button:has(span[lang="ja"])')
    await expect(tiles).toHaveCount(6)
    await expectStable(tiles.first())
    await tiles.filter({ hasText: 'あ' }).first().click() // correct
    await authedPage.getByRole('button', { name: /Bom|Good/ }).click()

    const root = authedPage.getByTestId('review-celebration')
    await expect(root).toHaveAttribute('data-state', 'final')
    await expect(authedPage.getByRole('img', { name: 'Concluído' })).toBeVisible()
    await authedPage.screenshot({
      path: `screenshots/review-celebration-${testInfo.project.name}.png`,
      fullPage: true,
    })
  })
})
