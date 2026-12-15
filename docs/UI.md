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
- The answer options are visible as soon as the card appears — there is no tap-to-reveal step and no pointer affordance on the card face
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

| State | Colour | Tailwind class |
|---|---|---|
| Unseen | Grey | `bg-muted` |
| Learning | Amber | `bg-amber-200` |
| Review | Blue | `bg-blue-200` |
| Mastered | Green | `bg-green-300` |

---

## Rating Buttons

Shown after a correct answer. Three buttons in a row, full width of the card:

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
- **Theme-token approach**: every theme in `src/lib/themes.ts` writes its own tokens inline on `<html>` (overriding `src/index.css`), and `index.html` has a hand-synced copy that re-applies the saved theme at startup (Original is not in that table; it matches `:root`). Any token change must be made in all three places (index.css `:root`, themes.ts, index.html). `border-strong` (interactive boundaries, cards) and `success-border` / `danger-border` (feedback borders) are part of every theme.
- Per-theme values (HSL) and measured contrast:

| Theme | page bg / card | muted-foreground (on card / page) | border-strong (on card / page) | success-border / danger-border vs feedback fill |
|---|---|---|---|---|
| Original | `220 14% 96%` / `0 0% 100%` | `220 9% 36%` (7.03 / 6.41) | `220 9% 42%` (5.61 / 5.11) | `142 72% 29%` 4.27 / `0 74% 42%` 4.69 |
| Meia-noite (dark) | `216 18% 16%` / `217 10% 25%` | `216 10% 75%` (5.73 / 8.00) | `216 10% 58%` (3.40 / 4.75) | `142 69% 58%` 4.49 / `0 91% 71%` 3.62 |
| Sakura | `0 55% 95%` / `0 45% 99%` | `244 10% 36%` (7.33 / 6.51) | `244 10% 42%` (5.90 / 5.24) | `142 72% 29%` 4.17 / `0 74% 42%` 4.58 |
| Torii | `30 15% 94%` / `30 20% 99%` | `30 5% 36%` (6.50 / 5.83) | `30 6% 40%` (5.54 / 4.97) | `142 72% 29%` 4.19 / `0 74% 42%` 4.60 |

- Surfaces that sit on the page (cards, inputs, bottom nav, list rows) use `bg-card` + `border-border-strong` (or `/40`-`/60` for decorative groupings); `bg-background` is reserved for the page itself. Unseen cells (`bg-muted`) get a `border-border-strong/40` outline.
- Hover styles are wrapped in `[@media(hover:hover)]:` so taps on touch devices do not leave a sticky highlight; touch feedback uses `active:`.
- Interactive controls (option tiles, grid keys, Exit/back buttons, speaker) have a `focus-visible:ring-2 ring-ring` focus ring.
- Answer feedback pairs a tinted fill with a 2px border so state is not carried by fill alone.
- Japanese characters must have `lang="ja"` on their container for correct rendering

---

## Implementation Notes (kept in sync with code)

- **Toaster is `sonner`**, not Radix toast (React 19 compatibility — see STACK.md). Imported and mounted by F7 in `App.tsx`.
- **Layout shell** is at `src/components/Layout.tsx`; page transitions at `src/components/PageTransition.tsx` (the Framer Motion `PageTransitions` snippet above is the live pattern).
- **Mastery cells** in `AlphabetProgressMap` use the Tailwind tokens from the Mastery State Colours table above — match those classes if adding new state-coloured surfaces elsewhere.
- **Card answer animations** (`AnswerFeedback`): fill and border come from theme tokens through CSS classes, never hard-coded hex — correct = `bg-success/20` + `border-success-border`, wrong = `bg-danger/20` + `border-danger-border` (2px border). Framer Motion only drives motion: a small scale pulse for correct, the `x: [0, -8, 8, -8, 8, 0]` shake for wrong. The marking holds until the user taps `NextButton`; `onAnswer` fires when the hold begins and no card surface auto-advances.
- **Tap target sizing actually enforced in shipped code:**
  - Session rating buttons: ≥56px height. Good (primary) is visually dominant via `flex-2`. Used only by Review All's correct-answer path.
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
