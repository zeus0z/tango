/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DEFAULT_THEME_ID, THEME_OPTIONS, hslToHex, type ThemeTokenKey } from './themes'

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const indexHtml = read('../../index.html')
const indexCss = read('../index.css')
const viteConfig = read('../../vite.config.ts')

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

type Tokens = Record<string, string>
type Rgb = [number, number, number]

const defaultTheme = THEME_OPTIONS.find((t) => t.id === DEFAULT_THEME_ID)!
const vibrant = THEME_OPTIONS.find((t) => t.id === 'vibrant')!
const ALL_KEYS = Object.keys(defaultTheme.tokens) as ThemeTokenKey[]

function parseRootDefaults(css: string): Tokens {
  const block = /:root\s*\{([\s\S]*?)\}/.exec(css)
  if (!block) throw new Error(':root block not found in src/index.css')
  const out: Tokens = {}
  for (const m of block[1].matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) out[m[1]] = m[2].trim()
  return out
}

function parseInlineThemes(html: string): Record<string, Tokens> {
  const m = /var themes = (\{[\s\S]*?\});\s*\n\s*\/\//.exec(html)
  if (!m) throw new Error('inline themes table not found in index.html')
  return new Function(`return ${m[1]}`)() as Record<string, Tokens>
}

function hslToRgb(hsl: string): Rgb {
  const [h, s, l] = hsl.replace(/%/g, '').split(/\s+/).map(Number)
  const sat = s / 100
  const lig = l / 100
  const a = sat * Math.min(lig, 1 - lig)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    return lig - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)))
  }
  return [f(0), f(8), f(4)]
}

function luminance([r, g, b]: Rgb): number {
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

function contrastRgb(a: Rgb, b: Rgb): number {
  const la = luminance(a)
  const lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

const contrast = (a: string, b: string) => contrastRgb(hslToRgb(a), hslToRgb(b))

// ---------------------------------------------------------------------------
// Structure
// ---------------------------------------------------------------------------

describe('themes: structure', () => {
  it('Vibrante is the first option and the default; older themes stay selectable', () => {
    expect(THEME_OPTIONS.map((t) => t.id)).toEqual(['vibrant', 'default', 'midnight', 'sakura', 'torii'])
    expect(THEME_OPTIONS[0].label).toBe('Vibrante')
    expect(DEFAULT_THEME_ID).toBe('vibrant')
  })

  it.each(THEME_OPTIONS.map((t) => [t.id, t] as const))('%s defines every token key', (_id, theme) => {
    expect(Object.keys(theme.tokens).sort()).toEqual([...ALL_KEYS].sort())
    for (const key of ALL_KEYS) {
      expect(theme.tokens[key], `${theme.id}.${key}`).toMatch(/^[\d.]+( [\d.]+%){0,2}$/)
    }
  })

  it('shares correct/wrong fills across themes', () => {
    for (const theme of THEME_OPTIONS) {
      expect(theme.tokens.danger).toBe('0 72% 51%')
      expect(theme.tokens.success).toBe('142 71% 45%')
    }
  })
})

// ---------------------------------------------------------------------------
// Older themes must look exactly as they did at git HEAD before Vibrante
// (values copied from `git show HEAD:src/lib/themes.ts`).
// ---------------------------------------------------------------------------

const FROZEN: Record<string, Record<string, string>> = {
  default: {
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
    destructive: '0 72% 51%',
    'destructive-foreground': '0 0% 100%',
    danger: '0 72% 51%',
    'danger-foreground': '0 0% 100%',
    success: '142 71% 45%',
    'success-foreground': '0 0% 100%',
    'success-border': '142 72% 29%',
    'danger-border': '0 74% 42%',
  },
  midnight: {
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
    destructive: '0 72% 51%',
    'destructive-foreground': '0 0% 100%',
    danger: '0 72% 51%',
    'danger-foreground': '0 0% 100%',
    success: '142 71% 45%',
    'success-foreground': '0 0% 100%',
    'success-border': '142 69% 58%',
    'danger-border': '0 91% 71%',
  },
  sakura: {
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
    destructive: '0 72% 51%',
    'destructive-foreground': '0 0% 100%',
    danger: '0 72% 51%',
    'danger-foreground': '0 0% 100%',
    success: '142 71% 45%',
    'success-foreground': '0 0% 100%',
    'success-border': '142 72% 29%',
    'danger-border': '0 74% 42%',
  },
  torii: {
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
    destructive: '0 72% 51%',
    'destructive-foreground': '0 0% 100%',
    danger: '0 72% 51%',
    'danger-foreground': '0 0% 100%',
    success: '142 71% 45%',
    'success-foreground': '0 0% 100%',
    'success-border': '142 72% 29%',
    'danger-border': '0 74% 42%',
  },
}


describe('themes: older themes are unchanged', () => {
  it.each(Object.keys(FROZEN).map((id) => [id] as const))('%s keeps its original tokens', (id) => {
    const theme = THEME_OPTIONS.find((t) => t.id === id)!
    for (const [key, value] of Object.entries(FROZEN[id])) {
      expect(theme.tokens[key as ThemeTokenKey], `${id}.${key}`).toBe(value)
    }
  })
})

// ---------------------------------------------------------------------------
// Sync between themes.ts, src/index.css :root and the index.html inline script
// ---------------------------------------------------------------------------

describe('themes: index.css, index.html and the manifest stay in sync with themes.ts', () => {
  const root = parseRootDefaults(indexCss)
  const inline = parseInlineThemes(indexHtml)
  const others = THEME_OPTIONS.filter((t) => t.id !== DEFAULT_THEME_ID)

  it(':root defaults equal the default theme', () => {
    for (const key of ALL_KEYS) expect(root[key], `:root --${key}`).toBe(defaultTheme.tokens[key])
  })

  it('the inline script has an entry for every theme except the default', () => {
    expect(Object.keys(inline).sort()).toEqual(others.map((t) => t.id).sort())
  })

  it.each(others.map((t) => [t.id, t] as const))(':root + inline entry reproduces %s', (_id, theme) => {
    const effective = { ...root, ...inline[theme.id] }
    for (const key of ALL_KEYS) expect(effective[key], `${theme.id}.${key}`).toBe(theme.tokens[key])
    for (const key of Object.keys(inline[theme.id])) expect(ALL_KEYS as string[]).toContain(key)
  })

  it('meta theme-color and the PWA manifest use the default theme background', () => {
    const hex = hslToHex(defaultTheme.tokens.background)
    expect(hex).toBe('#0a0a0a')
    expect(indexHtml).toContain(`<meta name="theme-color" content="${hex}"`)
    expect(/theme_color:\s*'([^']+)'/.exec(viteConfig)?.[1]).toBe(hex)
    expect(/background_color:\s*'([^']+)'/.exec(viteConfig)?.[1]).toBe(hex)
  })

  it('applyTheme-style hex conversion handles other themes', () => {
    expect(hslToHex('0 0% 100%')).toBe('#ffffff')
    expect(hslToHex('216 18% 16%')).toBe('#212730')
  })
})

// ---------------------------------------------------------------------------
// WCAG contrast (Vibrante only; older themes are frozen above)
// ---------------------------------------------------------------------------

type Pair = [name: string, fg: ThemeTokenKey, bg: ThemeTokenKey, min: number]

const PAIRS: Pair[] = [
  ['foreground/background', 'foreground', 'background', 4.5],
  ['card-foreground/card', 'card-foreground', 'card', 4.5],
  ['primary-foreground/primary', 'primary-foreground', 'primary', 4.5],
  ['muted-foreground/background', 'muted-foreground', 'background', 4.5],
  ['muted-foreground/card', 'muted-foreground', 'card', 4.5],
  ['border-strong/background', 'border-strong', 'background', 3],
  ['border-strong/card', 'border-strong', 'card', 3],
  ['primary/background', 'primary', 'background', 3],
  ['status-unseen', 'status-unseen-foreground', 'status-unseen', 4.5],
  ['status-learning', 'status-learning-foreground', 'status-learning', 4.5],
  ['status-reviewing', 'status-reviewing-foreground', 'status-reviewing', 4.5],
  ['status-mastered', 'status-mastered-foreground', 'status-mastered', 4.5],
  ['rating-hard', 'rating-hard-foreground', 'rating-hard', 4.5],
  ['rating-good', 'rating-good-foreground', 'rating-good', 4.5],
  ['rating-easy', 'rating-easy-foreground', 'rating-easy', 4.5],
  ['cta-review', 'cta-review-foreground', 'cta-review', 4.5],
  ['cta-infinite', 'cta-infinite-foreground', 'cta-infinite', 4.5],
  ['milestone text', 'milestone-foreground', 'milestone', 4.5],
  ['milestone hint', 'milestone-hint', 'milestone', 4.5],
  ['cta-learn-tip/background', 'cta-learn-tip', 'background', 4.5],
  ['tone-good/card', 'tone-good', 'card', 4.5],
  ['tone-mid/card', 'tone-mid', 'card', 4.5],
  ['tone-bad/card', 'tone-bad', 'card', 4.5],
  ['wordmark gradient from/background', 'brand-gradient-from', 'background', 3],
  ['wordmark gradient via/background', 'brand-gradient-via', 'background', 3],
  ['wordmark gradient to/background', 'brand-gradient-to', 'background', 3],
  ['heat-1/background', 'heat-1', 'background', 3],
  ['heat-2/background', 'heat-2', 'background', 3],
  ['heat-3/background', 'heat-3', 'background', 3],
  ['heat-4/background', 'heat-4', 'background', 3],
  ['heat-0 (empty day)/background', 'heat-0', 'background', 2],
]

describe('themes: Vibrante WCAG contrast', () => {
  it.each(PAIRS.map((p) => [p[0], p] as const))('%s', (_name, [, fg, bg, min]) => {
    expect(contrast(vibrant.tokens[fg], vibrant.tokens[bg])).toBeGreaterThanOrEqual(min)
  })

  it('primary is far from the wrong-answer red in hue', () => {
    const hue = (hsl: string) => Number(hsl.split(' ')[0])
    const diff = Math.abs(hue(vibrant.tokens.primary) - hue(vibrant.tokens.danger))
    expect(Math.min(diff, 360 - diff)).toBeGreaterThanOrEqual(30)
  })

  it('white text over every point of the scrimmed CTA gradient is >= 4.5:1', () => {
    const t = vibrant.tokens
    const scrim = Number(t['brand-gradient-scrim'])
    const stops = [t['brand-gradient-from'], t['brand-gradient-via'], t['brand-gradient-to']].map(hslToRgb)
    let worst = Infinity
    for (let seg = 0; seg < 2; seg++) {
      for (let i = 0; i <= 20; i++) {
        const k = i / 20
        const px = stops[seg].map((c, idx) => (c + (stops[seg + 1][idx] - c) * k) * (1 - scrim)) as Rgb
        worst = Math.min(worst, contrastRgb([1, 1, 1], px))
      }
    }
    expect(worst).toBeGreaterThanOrEqual(4.5)
  })
})
