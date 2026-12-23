# UI.md — Design System & UI Patterns

## Core Philosophy

This app must feel **native on mobile**. Every interaction — taps, transitions, feedback —
should feel as close to a native iOS/Android app as possible, built on the web.
Desktop is supported but mobile is the primary target.

---

## Layout

- Max content width: `390px` centred on desktop (mimics a phone screen)
- Full-screen on mobile — no visible browser chrome when installed as PWA
- Safe area insets must be respected (`env(safe-area-inset-*)`) for notched devices
- Bottom navigation bar (if used) must sit above the home indicator on iOS

---

## Tailwind Config

- Mobile-first breakpoints — default styles are mobile, `md:` is desktop
- Custom colours are defined in `tailwind.config.ts` — never use arbitrary hex inline
- Spacing and sizing use Tailwind scale only — no arbitrary pixel values unless unavoidable

### Colour Palette (define in config)

| Token | Use |
|---|---|
| `primary` | CTAs, active states, progress fills |
| `success` | Correct answer highlight |
| `danger` | Wrong answer highlight / shake |
| `muted` | Inactive cards, unseen characters |
| `card-bg` | Flashcard surface (white; page `background` is a light grey so the card reads as a raised surface) |
| `border-strong` | Boundaries of interactive components and cards (>= 3:1 against both page and card surfaces). `border` stays subtle for dividers only |

---

## shadcn/ui Usage

- Use shadcn components as a base — always customise to match the design system
- Do not use shadcn components unstyled out of the box
- Preferred components: `Button`, `Card`, `Progress`, `Badge`, `Dialog`, `Toaster`
- Import from `@/components/ui/` — never directly from Radix

---

## Flashcard UI

The card is the centrepiece of the app. It must feel substantial and tactile.

- Large, centred character display — minimum `text-8xl` on mobile
- Card surface has soft shadow and rounded corners (`rounded-3xl`)
- Answer choices are large tap targets — minimum `48px` height, comfortable padding
- Multiple-choice cards (lessons and easy-mode reviews): the answer options are visible as soon as the card appears — there is no tap-to-reveal step and no pointer affordance on the card face
- Flip cards (hard-mode reviews, the default; `FlipCard`): the whole unrevealed card is tappable (pointer cursor) and "Mostrar resposta" is the accessible path. Each face rotates on its own (`.45s`, `backface-visibility: hidden`, perspective 1200px, no `preserve-3d`); min height 15rem; no animation with reduced motion
- Cards, option tiles and grid keys use `border-border-strong` so their boundary meets WCAG 1.4.11 (3:1)
- No hover states as primary feedback — use `active:` states for tap feedback
- Correct answer: green background flash that **holds** on green until the user taps Next
- Wrong answer: red background flash + horizontal shake animation (Framer Motion), holding on red (tapped option) + green (correct option) until the user taps Next

---

## Framer Motion Patterns

### Page Transitions
All route changes use a shared `PageTransition` wrapper:
```tsx
<motion.div
  initial={{ opacity: 0, y: 16 }}
  animate={{ opacity: 1, y: 0 }}
  exit={{ opacity: 0, y: -16 }}
  transition={{ duration: 0.2, ease: 'easeOut' }}
/>
```

### Card Answer Feedback
Feedback holds on the final color instead of fading back to white — `onAnswer`
fires once the hold begins, but the session view waits for an explicit **Next**
tap before advancing.
```tsx
// Correct — pulse; fill/border come from theme classes (bg-success/20 border-success-border), stays
animate={{ scale: [1, 1.04, 1] }}

// Wrong — shake; fill/border from theme classes (bg-danger/20 border-danger-border), stays
animate={{ x: [0, -8, 8, -8, 8, 0] }}
transition={{ duration: 0.4 }}
```

### Card Transition (next card)
Slide out current card, slide in next — horizontal swipe feel:
```tsx
variants={{
  enter: { x: 60, opacity: 0 },
  center: { x: 0, opacity: 1 },
  exit: { x: -60, opacity: 0 },
}}
```

---

## Typography

- Japanese characters: system font stack with CJK fallbacks
  ```css
  font-family: 'Hiragino Sans', 'Yu Gothic', 'Meiryo', sans-serif;
  ```
- UI text: system sans-serif (Tailwind default)
- Character display size: always large enough to be unambiguous at a glance

---

## Mastery State Colours (Progress Map)

Stage colours are theme tokens (`status-*` + `status-*-foreground`), never hard-coded Tailwind palette classes, so every theme (including dark ones) controls them. Tailwind: `bg-status-learning text-status-learning-foreground`, etc.

| State | Token | Original / Sakura / Torii / Meia-noite | Vibrante |
|---|---|---|---|
| Unseen | `status-unseen` | the theme's own `muted` / `muted-foreground` | dark neutral `0 0% 14%` |
| Learning | `status-learning` | amber (was `bg-amber-200`) | orange `26 95% 54%` |
| Review | `status-reviewing` | blue (was `bg-blue-200`) | pink `330 72% 46%` |
| Mastered | `status-mastered` | green (was `bg-green-300`) | purple `284 55% 46%` |

Older themes (Original, Meia-noite, Sakura, Torii) are frozen: a unit test pins every token they had before Vibrante, and the new tokens reproduce the former hard-coded Tailwind classes in HSL. Rating buttons (Hard/Good/Easy chips after an answer) use `rating-hard`, `rating-good`, `rating-easy` (+ `-foreground`) tokens: pastel fills with dark text on light themes, deep tinted fills with light text on dark themes.

---

## Rating Buttons

Hard-mode reviews (default): after the reveal, two equal buttons — **Errei** (`rating-hard` tokens) and **Acertei** (`rating-easy` tokens), at least `56px` tall, in the place of "Mostrar resposta".

Easy mode: shown after a correct answer. Three buttons in a row, full width of the card:

| Button | Colour |
|---|---|
| Hard | Amber/orange tint |
| Good | Green tint (default/primary) |
| Easy | Blue tint |

Buttons must be large enough to tap comfortably without looking — at least `56px` tall.
Good should be visually the most prominent (it's the default path).

---

## Progress Bar (Session)

- Thin bar at the top of the session screen
- Fills left to right as cards are completed
- Smooth animated fill (Framer Motion `layout` prop or CSS transition)
- Shows card count label: "6 / 13"

---

## Toast Notifications

Use shadcn `Toaster` for:
- Auth errors
- Save failures (when a review result can't be persisted)
- Milestone achievements (e.g. "Hiragana vowels complete!")

Keep toasts brief, non-blocking, and auto-dismissed after 3 seconds.

---

## Accessibility

- All tap targets minimum `44x44px`
- Colour is never the only indicator of state — always pair with text or icon
- Focus states visible for keyboard users (desktop)
- Contrast targets (WCAG AA): 4.5:1 normal text, 3:1 large text and UI component boundaries.
- **Theme-token approach**: every theme in `src/lib/themes.ts` writes its own tokens inline on `<html>` (overriding `src/index.css`), and `index.html` has a hand-synced copy that re-applies the saved theme at startup (the default theme, Vibrante, is not in that table; it matches `:root`). Any token change must be made in all three places (index.css `:root`, themes.ts, index.html); `src/lib/themes.test.ts` parses index.html and index.css and fails if they drift from the themes. The inline script also updates `<meta name="theme-color">` from the theme's background, as `applyTheme()` does. `border-strong` (interactive boundaries, cards) and `success-border` / `danger-border` (feedback borders) are part of every theme, as are the `status-*`, `rating-*`, `cta-*`, `milestone-*`, `tone-*`, `heat-*` and `brand-gradient-*` tokens (the `ThemeTokenKey` type forces every theme to define them).
- Per-theme values (HSL) and measured contrast:

| Theme | page bg / card | muted-foreground (on card / page) | border-strong (on card / page) | success-border / danger-border vs feedback fill |
|---|---|---|---|---|
| Vibrante (default, dark) | `0 0% 4%` / `0 0% 8%` | `0 0% 66%` (7.75 / 8.35) | `0 0% 42%` (3.45 / 3.72) | `142 69% 58%` / `0 91% 71%` (dark feedback borders) |
| Original | `220 14% 96%` / `0 0% 100%` | `220 9% 36%` (7.03 / 6.41) | `220 9% 42%` (5.61 / 5.11) | `142 72% 29%` 4.27 / `0 74% 42%` 4.69 |
| Meia-noite (dark) | `216 18% 16%` / `217 10% 25%` | `216 10% 75%` (5.73 / 8.00) | `216 10% 58%` (3.40 / 4.75) | `142 69% 58%` 4.49 / `0 91% 71%` 3.62 |
| Sakura | `0 55% 95%` / `0 45% 99%` | `244 10% 36%` (7.33 / 6.51) | `244 10% 42%` (5.90 / 5.24) | `142 72% 29%` 4.17 / `0 74% 42%` 4.58 |
| Torii | `30 15% 94%` / `30 20% 99%` | `30 5% 36%` (6.50 / 5.83) | `30 6% 40%` (5.54 / 4.97) | `142 72% 29%` 4.19 / `0 74% 42%` 4.60 |

- **Vibrante** (id `vibrant`, default for users with nothing saved; saved choices, including Original, are kept): dark base inspired by the well-known social-photo-app palette (no brand names or logos). Neutrals `0 0% 4%` page, `0 0% 8%` card, `240 3% 11%` flashcard/popover, text `0 0% 96%`. `primary` is magenta `322 78% 46%` (white text 5.0:1, 3.9:1 against the page as ring/border; hue is far from `danger` red so wrong answers stay distinguishable). Charts reuse the gradient colours. Uses `DARK_FEEDBACK_TOKENS`. Vibrante is treated as dark like Meia-noite (there is no `.dark` class toggle: dark themes are just token sets; `theme-color` / manifest are set to its near-black page colour `#0a0a0a`).
- **Brand gradient tokens**: `--brand-gradient-from/via/to` (HSL triplets) and `--brand-gradient-scrim` (0-1 alpha of black laid over the gradient). Vibrante: orange `26 95% 54%` to pink `330 75% 47%` to purple `284 60% 45%`, scrim `0.3`. Every other theme sets from = via = to = its `primary` and scrim `0`, i.e. a flat primary, so they look unchanged. Utilities: `bg-brand-gradient` (fills, progress bars, avatar ring), `bg-brand-gradient-cta` (gradient plus scrim, for buttons with text; white text over every stop is >= 4.5:1), `text-brand-gradient` (gradient-clipped text, only on dark/large uses; never orange text on a light surface). Applied sparingly: main Learn CTA on Home, progress bar fills, the `単語` wordmark, and a thin ring around the Home avatar button.

- **Per-theme UI tokens** (so no hard-coded palette classes remain for these): `cta-learn`/`cta-review`/`cta-infinite` (+ `-border`, `-foreground`; `cta-learn-gradient` 1 turns on the gradient layer over the Learn card, `cta-learn-tip` is the helper line colour), `milestone` (+ `-border`, `-foreground`, `-hint`), `tone-good/mid/bad` (score text), `heat-0..4` (study heatmap; heat-0 = empty day). Older themes: green/blue/purple 50/200/900, green 100/300/900/700, green/amber/red 600, green 200..500. Vibrante: gradient Learn card, pink-tinted review card, neutral infinite card, purple milestone, orange-pink-purple heat ramp.
- Text inputs use `border-border-strong` (not the `input` token), so Vibrante's `input` (`0 0% 21%`) is decorative only.

- Surfaces that sit on the page (cards, inputs, bottom nav, list rows) use `bg-card` + `border-border-strong` (or `/40`-`/60` for decorative groupings); `bg-background` is reserved for the page itself. Unseen cells (`bg-muted`) get a `border-border-strong/40` outline.
- Hover styles are wrapped in `[@media(hover:hover)]:` so taps on touch devices do not leave a sticky highlight; touch feedback uses `active:`.
- Interactive controls (option tiles, grid keys, Exit/back buttons, speaker) have a `focus-visible:ring-2 ring-ring` focus ring.
- Answer feedback pairs a tinted fill with a 2px border so state is not carried by fill alone.
- Japanese characters must have `lang="ja"` on their container for correct rendering

## Session-end celebrations

Two one-shot animations on the session summary (approved mock: `mocks/session-end-animations.html`). Colours come from theme/brand-gradient tokens only.

- **1a Learn map** (`LearnCelebrationSummary`): the lesson's kana start grey (`unseen`) on the full hiragana map (`AlphabetProgressMap size="sm"`, `tileEffects`). Tile `i` pops at `350 + i*270 ms` (step shrinks to `max(110, 1350/n)` ms for lessons over 5 kana): `tile-pop` keyframe (scale overshoot, glow, colour fill to the real status colour through `--pop-bg`/`--pop-fg`), a gradient sparkle burst and a ring (canvas), and a xylophone ding rising C D E G C (continuing up the scale after 5). A closing chord, a `tile-pulse` on the new tiles, then the stats and the CTA fade in (~+650 ms).
- **2b Review stamp** (`ReviewCelebrationSummary`): the "完了" hanko (`danger` token) falls with `stamp-fall`/`stamp-squash` (250-450 ms), impact at 450 ms (thud, `screen-shake`, ring + ink-dust particles), heading at 640 ms, stat cards at 840/930/1020 ms, CTA at 1250 ms, done at ~1750 ms. Paper rustle on the fall.
- **Reduced motion**: `usePrefersReducedMotion` renders the final state directly with a 450 ms fade and a single soft chord; no pops, particles or shake.
- **Tap to skip**: a tap anywhere jumps to the end state and stops the sounds (hint "Toque para pular").
- **Accessibility**: the stamp is `role="img"` with `aria-label="Concluído"`; content not yet revealed is `inert`.
- **Sound**: `src/lib/sfx.ts`, Web Audio only; the context is created lazily on the learner's taps (`unlockAudio`) and every call fails silently. Toggle: Account page, "Sons".
- Keyframes live in `tailwind.config.ts`: `tile-pop`, `tile-pulse`, `stamp-fall`, `stamp-squash`, `screen-shake`.

---

## Implementation Notes (kept in sync with code)

- **Toaster is `sonner`**, not Radix toast (React 19 compatibility — see STACK.md). Imported and mounted by F7 in `App.tsx`.
- **Layout shell** is at `src/components/Layout.tsx`; page transitions at `src/components/PageTransition.tsx` (the Framer Motion `PageTransitions` snippet above is the live pattern).
- **Mastery cells** in `AlphabetProgressMap` use the Tailwind tokens from the Mastery State Colours table above — match those classes if adding new state-coloured surfaces elsewhere.
- **Card answer animations** (`AnswerFeedback`): fill and border come from theme tokens through CSS classes, never hard-coded hex — correct = `bg-success/20` + `border-success-border`, wrong = `bg-danger/20` + `border-danger-border` (2px border). Framer Motion only drives motion: a small scale pulse for correct, the `x: [0, -8, 8, -8, 8, 0]` shake for wrong. The correct option is always green after an answer and carries `CorrectMark` (check badge, `bg-success-border`), so it is not colour alone. The marking holds until the card is replaced (`NextButton`, or auto-advance after a correct answer where the view uses it); `onAnswer` fires when the hold begins.
- **Tap target sizing actually enforced in shipped code:**
  - Session rating buttons: ≥56px height. Good (primary) is visually dominant via `flex-2`. Used only by Review All's correct-answer path in easy mode. In hard mode (default) the two buttons are **Errei** / **Acertei**, equal width, also ≥56px.
  - `NextButton`: ≥56px height, same styling as `IntroduceCharacter`'s "Got it →" CTA. Used everywhere else an answer needs acknowledging.
  - Session mode buttons on /home: ≥56px tall, full-width.
  - Weak cards / list rows: ≥48px.
  - shadcn `input.tsx` primitive: ≥48px.
- **Study heatmap** (PER-16 `StudyHeatmap`) is hand-rolled — no charting library. Gray for zero days, increasing primary-green opacity for higher counts, today gets a ring indicator. Last 12 weeks × 7 days.
- **AlphabetProgressMap prop contract** (defined by A5, consumed by A6):
  ```ts
  interface AlphabetProgressMapProps {
    progress: Record<string, MasteryState>      // character → state
    size?: 'sm' | 'md' | 'lg'                   // default 'md'
    onCellPress?: (character: string) => void   // undefined = non-interactive
  }
  ```
  Home uses `size='sm'` non-interactive; Progress uses `size='lg'` with `onCellPress`.
