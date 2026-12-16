/**
 * Color theme options for the Tango app.
 *
 * Each theme is a full set of CSS custom-property overrides matching the
 * shadcn/Tailwind token system defined in src/index.css. Applying a theme
 * writes every token onto document.documentElement.style — no React
 * re-render is needed, the CSS cascade handles it (same technique as
 * src/lib/fonts.ts#applyFont, just fanned out over every token key).
 *
 * Persisted to localStorage only (not Supabase) — matches the precedent
 * already shipped by the font picker (PER-40). See docs/CODE_PRACTICES.md.
 */

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const THEME_STORAGE_KEY = 'tango-theme'
export const DEFAULT_THEME_ID: ThemeId = 'vibrant'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ThemeId = 'vibrant' | 'default' | 'midnight' | 'sakura' | 'torii'

/** Every CSS custom property a theme must supply — see src/index.css :root. */
export type ThemeTokenKey =
  | 'background'
  | 'foreground'
  | 'card'
  | 'card-foreground'
  | 'card-bg'
  | 'card-bg-foreground'
  | 'popover'
  | 'popover-foreground'
  | 'primary'
  | 'primary-foreground'
  | 'secondary'
  | 'secondary-foreground'
  | 'accent'
  | 'accent-foreground'
  | 'muted'
  | 'muted-foreground'
  | 'destructive'
  | 'destructive-foreground'
  | 'danger'
  | 'danger-foreground'
  | 'success'
  | 'success-foreground'
  | 'border'
  | 'border-strong'
  | 'success-border'
  | 'danger-border'
  | 'input'
  | 'ring'
  | 'chart-1'
  | 'chart-2'
  | 'chart-3'
  | 'chart-4'
  | 'chart-5'
  | 'status-unseen'
  | 'status-unseen-foreground'
  | 'status-learning'
  | 'status-learning-foreground'
  | 'status-reviewing'
  | 'status-reviewing-foreground'
  | 'status-mastered'
  | 'status-mastered-foreground'
  | 'rating-hard'
  | 'rating-hard-foreground'
  | 'rating-good'
  | 'rating-good-foreground'
  | 'rating-easy'
  | 'rating-easy-foreground'
  | 'brand-gradient-from'
  | 'brand-gradient-via'
  | 'brand-gradient-to'
  | 'brand-gradient-scrim'
  | 'cta-learn'
  | 'cta-learn-border'
  | 'cta-learn-foreground'
  | 'cta-learn-gradient'
  | 'cta-learn-tip'
  | 'cta-review'
  | 'cta-review-border'
  | 'cta-review-foreground'
  | 'cta-infinite'
  | 'cta-infinite-border'
  | 'cta-infinite-foreground'
  | 'milestone'
  | 'milestone-border'
  | 'milestone-foreground'
  | 'milestone-hint'
  | 'tone-good'
  | 'tone-mid'
  | 'tone-bad'
  | 'heat-0'
  | 'heat-1'
  | 'heat-2'
  | 'heat-3'
  | 'heat-4'

export interface ThemeOption {
  /** Stable identifier stored in localStorage and Zustand. */
  id: ThemeId
  /** Label shown in the theme picker (pt-BR). */
  label: string
  /**
   * Raw hex colors (source palette, dominance/visual order) rendered as a
   * cheap 2x2 swatch cluster in the picker — a thumbnail of the palette's
   * identity, not a literal dump of the applied CSS tokens.
   */
  swatch: [string, string, string, string]
  /** CSS custom-property overrides. Bare key names, no leading "--". */
  tokens: Record<ThemeTokenKey, string>
}

// ---------------------------------------------------------------------------
// Shared constants — feedback colors stay identical across every theme so
// correct/wrong SRS signals remain universally recognizable regardless of
// which theme is active.
// ---------------------------------------------------------------------------

// success-border / danger-border are the 2px borders of the answer feedback state
// (>= 3:1 against the feedback fill and the card on every theme).
const FEEDBACK_TOKENS = {
  destructive: '0 72% 51%',
  'destructive-foreground': '0 0% 100%',
  danger: '0 72% 51%',
  'danger-foreground': '0 0% 100%',
  success: '142 71% 45%',
  'success-foreground': '0 0% 100%',
  'success-border': '142 72% 29%',
  'danger-border': '0 74% 42%',
} as const

/** Same fills, lighter borders — for dark surfaces (Vibrante, Meia-noite). */
const DARK_FEEDBACK_TOKENS = {
  ...FEEDBACK_TOKENS,
  'success-border': '142 69% 58%',
  'danger-border': '0 91% 71%',
} as const

/**
 * Progress-stage colors (hiragana map, badges, chips) for the light themes and
 * Meia-noite: the former hard-coded Tailwind amber-200 / blue-200 / green-300
 * (+ -900 text) converted to HSL, so those themes look exactly as before.
 * `status-unseen` is per theme (it is that theme's own muted pair).
 */
const CLASSIC_STATUS_TOKENS = {
  'status-learning': '48 97% 77%',
  'status-learning-foreground': '22 78% 26%',
  'status-reviewing': '213 97% 87%',
  'status-reviewing-foreground': '224 64% 33%',
  'status-mastered': '142 77% 73%',
  'status-mastered-foreground': '144 61% 20%',
} as const

/** Post-answer rating chips (was red/amber/green -100 + -800); every older theme keeps them. */
const LIGHT_RATING_TOKENS = {
  'rating-hard': '0 93% 94%',
  'rating-hard-foreground': '0 70% 35%',
  'rating-good': '48 96% 89%',
  'rating-good-foreground': '23 83% 31%',
  'rating-easy': '141 84% 93%',
  'rating-easy-foreground': '143 64% 24%',
} as const

/** Rating chips on Vibrante: deep tinted fill + light text (all >= 7:1). */
const DARK_RATING_TOKENS = {
  'rating-hard': '0 55% 22%',
  'rating-hard-foreground': '0 90% 85%',
  'rating-good': '32 60% 20%',
  'rating-good-foreground': '38 95% 75%',
  'rating-easy': '142 45% 18%',
  'rating-easy-foreground': '142 70% 78%',
} as const

/**
 * Home-screen cards, milestone banner, score text and study-heatmap ramp for
 * the four older themes: the former hard-coded Tailwind green/blue/purple
 * values (green-50/200/900, blue-50/200/900, purple-50/200/900, green-100/300/
 * 900/700, green/amber/red-600, green-200..500) converted to HSL, so those
 * themes look exactly as before. `cta-learn-gradient` 0 = no gradient layer.
 * `heat-0` (empty cell) is per theme.
 */
const CLASSIC_UI_TOKENS = {
  'cta-learn': '138 76% 97%',
  'cta-learn-border': '141 79% 85%',
  'cta-learn-foreground': '144 61% 20%',
  'cta-learn-gradient': '0',
  'cta-learn-tip': '142 76% 36%',
  'cta-review': '214 100% 97%',
  'cta-review-border': '213 97% 87%',
  'cta-review-foreground': '224 64% 33%',
  'cta-infinite': '270 100% 98%',
  'cta-infinite-border': '269 100% 92%',
  'cta-infinite-foreground': '274 66% 32%',
  milestone: '141 84% 93%',
  'milestone-border': '142 77% 73%',
  'milestone-foreground': '144 61% 20%',
  'milestone-hint': '142 72% 29%',
  'tone-good': '142 76% 36%',
  'tone-mid': '32 95% 44%',
  'tone-bad': '0 72% 51%',
  'heat-1': '141 79% 85%',
  'heat-2': '142 77% 73%',
  'heat-3': '142 69% 58%',
  'heat-4': '142 71% 45%',
} as const

/** Flat "gradient" of a single color + no scrim: themes other than Vibrante. */
function flatGradient(primary: string) {
  return {
    'brand-gradient-from': primary,
    'brand-gradient-via': primary,
    'brand-gradient-to': primary,
    'brand-gradient-scrim': '0',
  } as const
}

// ---------------------------------------------------------------------------
// Available themes (order = display order in picker)
// ---------------------------------------------------------------------------

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'vibrant',
    label: 'Vibrante',
    // Dark base with a warm-to-cool brand gradient (yellow #FEDA75, orange
    // #FA7E1E, pink #D62976, purple #962FBF). Neutrals are near-black, with
    // raised surfaces a step lighter. `primary` is a magenta (hue 322) adjusted
    // so white text on it is >= 4.5:1 and it is >= 3:1 against the page, and
    // far enough from the wrong-answer red (hue 0) to stay distinguishable.
    // The gradient scrim darkens it 30% so white text on any stop is >= 4.5:1.
    swatch: ['#FEDA75', '#FA7E1E', '#D62976', '#962FBF'],
    tokens: {
      background: '0 0% 4%',
      foreground: '0 0% 96%',
      card: '0 0% 8%',
      'card-foreground': '0 0% 96%',
      'card-bg': '240 3% 11%',
      'card-bg-foreground': '0 0% 96%',
      popover: '240 3% 11%',
      'popover-foreground': '0 0% 96%',
      primary: '322 78% 46%',
      'primary-foreground': '0 0% 100%',
      secondary: '0 0% 15%',
      'secondary-foreground': '0 0% 96%',
      accent: '322 30% 16%',
      'accent-foreground': '322 80% 88%',
      muted: '0 0% 14%',
      'muted-foreground': '0 0% 66%',
      border: '0 0% 15%',
      'border-strong': '0 0% 42%',
      input: '0 0% 21%',
      ring: '322 78% 46%',
      'chart-1': '26 95% 54%',
      'chart-2': '330 75% 47%',
      'chart-3': '284 60% 45%',
      'chart-4': '43 98% 73%',
      'chart-5': '235 60% 58%',
      'status-unseen': '0 0% 14%',
      'status-unseen-foreground': '0 0% 72%',
      'status-learning': '26 95% 54%',
      'status-learning-foreground': '0 0% 6%',
      'status-reviewing': '330 72% 46%',
      'status-reviewing-foreground': '0 0% 100%',
      'status-mastered': '284 55% 46%',
      'status-mastered-foreground': '0 0% 100%',
      ...DARK_RATING_TOKENS,
      'brand-gradient-from': '26 95% 54%',
      'brand-gradient-via': '330 75% 47%',
      'brand-gradient-to': '284 60% 45%',
      'brand-gradient-scrim': '0.3',
      // Learn CTA = gradient layer over a pink-tinted base; review/infinite
      // cards are dark surfaces with a pink / neutral outline.
      'cta-learn': '330 75% 47%',
      'cta-learn-border': '330 75% 47%',
      'cta-learn-foreground': '0 0% 100%',
      'cta-learn-gradient': '1',
      'cta-learn-tip': '330 90% 72%',
      'cta-review': '330 60% 17%',
      'cta-review-border': '330 72% 46%',
      'cta-review-foreground': '0 0% 96%',
      'cta-infinite': '0 0% 8%',
      'cta-infinite-border': '0 0% 42%',
      'cta-infinite-foreground': '0 0% 96%',
      milestone: '284 40% 16%',
      'milestone-border': '284 55% 46%',
      'milestone-foreground': '0 0% 96%',
      'milestone-hint': '0 0% 72%',
      'tone-good': '142 69% 58%',
      'tone-mid': '38 95% 60%',
      'tone-bad': '0 91% 71%',
      // Heatmap ramp: orange -> pink -> purple; empty cells lifted off the page.
      'heat-0': '0 0% 28%',
      'heat-1': '26 95% 54%',
      'heat-2': '355 80% 56%',
      'heat-3': '330 75% 47%',
      'heat-4': '284 60% 48%',
      ...DARK_FEEDBACK_TOKENS,
    },
  },
  {
    id: 'default',
    // "Original", not "Padrão" — the font picker's default option is also
    // labeled "Padrão", and both pickers live on the same Account page.
    label: 'Original',
    // Sourced from https://colorhunt.co/palette/1b4ef53874ff5996fff4ceff —
    // its accent hue (~228°) is nearly identical to the app's shipped
    // --primary, so this theme reuses the current :root values verbatim
    // rather than re-deriving them, avoiding any regression risk on the
    // one theme every existing user already sees.
    swatch: ['#F4CEFF', '#5996FF', '#3874FF', '#1B4EF5'],
    tokens: {
      background: '220 14% 96%',
      foreground: '222 47% 11%',
      card: '0 0% 100%',
      'card-foreground': '222 47% 11%',
      'card-bg': '0 0% 100%',
      'card-bg-foreground': '220 9% 10%',
      popover: '0 0% 100%',
      'popover-foreground': '222 47% 11%',
      primary: '230 70% 50%',
      'primary-foreground': '0 0% 100%',
      secondary: '220 9% 90%',
      'secondary-foreground': '222 47% 11%',
      accent: '220 9% 95%',
      'accent-foreground': '222 47% 11%',
      muted: '220 9% 90%',
      'muted-foreground': '220 9% 36%',
      border: '220 13% 91%',
      'border-strong': '220 9% 42%',
      input: '220 13% 91%',
      ring: '230 70% 50%',
      'chart-1': '230 70% 50%',
      'chart-2': '142 71% 45%',
      'chart-3': '38 92% 50%',
      'chart-4': '200 80% 50%',
      'chart-5': '0 72% 51%',
      'status-unseen': '220 9% 90%',
      'status-unseen-foreground': '220 9% 36%',
      ...CLASSIC_STATUS_TOKENS,
      ...LIGHT_RATING_TOKENS,
      ...CLASSIC_UI_TOKENS,
      'heat-0': '220 9% 90%',
      ...flatGradient('230 70% 50%'),
      ...FEEDBACK_TOKENS,
    },
  },
  {
    id: 'midnight',
    label: 'Meia-noite',
    // https://colorhunt.co/palette/222831393e4600adb5eeeeee — an actual dark
    // theme: background/card/popover are dark charcoal-navy (from #222831 /
    // #393E46), foreground is light (#EEEEEE), teal accent brightened a
    // touch (from #00ADB5) since saturated hues need more lightness to pop
    // against a dark surface.
    swatch: ['#EEEEEE', '#00ADB5', '#393E46', '#222831'],
    tokens: {
      background: '216 18% 16%',
      foreground: '0 0% 93%',
      card: '217 10% 25%',
      'card-foreground': '0 0% 93%',
      'card-bg': '217 10% 25%',
      'card-bg-foreground': '0 0% 93%',
      popover: '217 10% 25%',
      'popover-foreground': '0 0% 93%',
      primary: '183 100% 45%',
      'primary-foreground': '216 18% 14%',
      secondary: '217 8% 22%',
      'secondary-foreground': '0 0% 93%',
      accent: '183 35% 24%',
      'accent-foreground': '183 70% 82%',
      muted: '217 10% 22%',
      'muted-foreground': '216 10% 75%',
      border: '217 10% 30%',
      'border-strong': '216 10% 58%',
      input: '217 10% 30%',
      ring: '183 100% 45%',
      'chart-1': '183 100% 45%',
      'chart-2': '0 0% 93%',
      'chart-3': '217 15% 55%',
      'chart-4': '183 50% 30%',
      'chart-5': '217 10% 40%',
      'status-unseen': '217 10% 22%',
      'status-unseen-foreground': '216 10% 75%',
      ...CLASSIC_STATUS_TOKENS,
      ...LIGHT_RATING_TOKENS,
      ...CLASSIC_UI_TOKENS,
      'heat-0': '217 10% 22%',
      ...flatGradient('183 100% 45%'),
      ...DARK_FEEDBACK_TOKENS,
    },
  },
  {
    id: 'sakura',
    label: 'Sakura',
    // https://colorhunt.co/palette/ffc7c7ffe2e2f6f6f68785a2 — background is
    // a visibly pink-tinted light surface (derived from #FFE2E2) rather than
    // the palette's near-white member, so the theme actually reads as pink
    // instead of collapsing to gray. Foreground stays the muted purple
    // (#8785A2-derived hue) for a light UI with a distinct identity.
    swatch: ['#F6F6F6', '#FFE2E2', '#FFC7C7', '#8785A2'],
    tokens: {
      background: '0 55% 95%',
      foreground: '244 15% 20%',
      card: '0 45% 99%',
      'card-foreground': '244 15% 20%',
      'card-bg': '0 45% 99%',
      'card-bg-foreground': '244 15% 20%',
      popover: '0 45% 99%',
      'popover-foreground': '244 15% 20%',
      primary: '244 20% 42%',
      'primary-foreground': '0 0% 100%',
      secondary: '0 30% 93%',
      'secondary-foreground': '244 15% 20%',
      accent: '0 90% 90%',
      'accent-foreground': '0 55% 35%',
      muted: '0 20% 92%',
      'muted-foreground': '244 10% 36%',
      border: '0 30% 88%',
      'border-strong': '244 10% 42%',
      input: '0 30% 88%',
      ring: '244 20% 42%',
      'chart-1': '244 20% 42%',
      'chart-2': '244 15% 20%',
      'chart-3': '0 90% 85%',
      'chart-4': '0 60% 90%',
      'chart-5': '0 20% 92%',
      'status-unseen': '0 20% 92%',
      'status-unseen-foreground': '244 10% 36%',
      ...CLASSIC_STATUS_TOKENS,
      ...LIGHT_RATING_TOKENS,
      ...CLASSIC_UI_TOKENS,
      'heat-0': '0 20% 92%',
      ...flatGradient('244 20% 42%'),
      ...FEEDBACK_TOKENS,
    },
  },
  {
    id: 'torii',
    label: 'Torii',
    // https://colorhunt.co/palette/000000cb2957ddddddeeeeee — red + black
    // reads as the classic torii-gate color pairing, a fitting name for a
    // Japanese-learning app (kept untranslated, like "Sakura"). Background
    // gets a warm cream tint (like aged rice paper) instead of a neutral
    // gray, so it reads distinctly from both Original and Sakura.
    swatch: ['#EEEEEE', '#DDDDDD', '#CB2957', '#000000'],
    tokens: {
      background: '30 15% 94%',
      foreground: '0 0% 9%',
      card: '30 20% 99%',
      'card-foreground': '0 0% 9%',
      'card-bg': '30 20% 99%',
      'card-bg-foreground': '0 0% 9%',
      popover: '30 20% 99%',
      'popover-foreground': '0 0% 9%',
      primary: '343 66% 48%',
      'primary-foreground': '0 0% 100%',
      secondary: '30 8% 90%',
      'secondary-foreground': '0 0% 9%',
      accent: '343 55% 93%',
      'accent-foreground': '343 66% 30%',
      muted: '30 6% 89%',
      'muted-foreground': '30 5% 36%',
      border: '30 10% 85%',
      'border-strong': '30 6% 40%',
      input: '30 10% 85%',
      ring: '343 66% 48%',
      'chart-1': '343 66% 48%',
      'chart-2': '0 0% 9%',
      'chart-3': '30 10% 85%',
      'chart-4': '30 12% 92%',
      'chart-5': '30 6% 89%',
      'status-unseen': '30 6% 89%',
      'status-unseen-foreground': '30 5% 36%',
      ...CLASSIC_STATUS_TOKENS,
      ...LIGHT_RATING_TOKENS,
      ...CLASSIC_UI_TOKENS,
      'heat-0': '30 6% 89%',
      ...flatGradient('343 66% 48%'),
      ...FEEDBACK_TOKENS,
    },
  },
]

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Set every theme token as a CSS custom property on <html>. No React
 * re-render is needed — the CSS cascade handles it, same as applyFont().
 */
export function applyTheme(tokens: Record<ThemeTokenKey, string>): void {
  const root = document.documentElement.style
  for (const [key, value] of Object.entries(tokens)) {
    root.setProperty(`--${key}`, value)
  }
  // Keep the browser / phone status bar in step with the page background.
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', hslToHex(tokens.background))
}

/** "0 0% 4%" -> "#0a0a0a". index.html's inline script has the same conversion. */
export function hslToHex(hsl: string): string {
  const [h, s, l] = hsl.replace(/%/g, '').split(/\s+/).map(Number)
  const sat = s / 100
  const lig = l / 100
  const a = sat * Math.min(lig, 1 - lig)
  const channel = (n: number) => {
    const k = (n + h / 30) % 12
    const v = lig - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)))
    return Math.round(v * 255)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${channel(0)}${channel(8)}${channel(4)}`
}

/**
 * Return the saved theme id from localStorage, or the default.
 * Safe to call during module initialisation (before React mounts).
 */
export function getPersistedThemeId(): ThemeId {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY)
    return THEME_OPTIONS.some((t) => t.id === stored) ? (stored as ThemeId) : DEFAULT_THEME_ID
  } catch {
    return DEFAULT_THEME_ID
  }
}

/**
 * Persist the chosen theme id and apply its tokens.
 * Call this from the store's setThemeId action or directly from a handler.
 */
export function persistAndApplyTheme(themeId: ThemeId): void {
  const option = THEME_OPTIONS.find((t) => t.id === themeId)
  if (!option) return
  try {
    localStorage.setItem(THEME_STORAGE_KEY, themeId)
  } catch {
    // localStorage unavailable — still apply in-memory
  }
  applyTheme(option.tokens)
}
