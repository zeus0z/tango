# FEATURES.md — App Feature Specification

## 1. Authentication

- Supported methods: **Google Sign-In** via Google Identity Services (primary) — **Email + Password** is temporarily disabled, see Implementation Notes below
- All routes except `/` (landing page) require authentication
- On first login, a user profile and progress record is created automatically
- Auth state is managed via Supabase Auth and persisted via the Supabase JS client
- After login, redirect to `/home`

---

## 2. Landing Page (`/`)

The only public-facing page. Must be polished enough to advertise the app.
Content: headline, short description, login/signup CTA.
This is the only page where SEO matters — use proper meta tags and Open Graph.
Single centered column on all breakpoints, sized to fit one viewport — no scrolling.

---

## 3. Home Screen (`/home`)

Shown after login. Displays:
- **Daily goal tracker**: "X new cards learned today" with a visual progress bar (target: 5/day)
- **Alphabet progress map**: grid of all hiragana characters, each cell colour-coded by mastery state
  - Unseen (grey), Learning (yellow), Review (blue), Mastered (green)
- **Milestones**: contextual banners, e.g. "You completed the vowel group!"
- **Session mode selector**: two spaced-repetition buttons to start a session, plus a separate **Infinite Review** button
  - A small **green note** sits under the 🌱 Learn button: _"Do this daily to become fluent in Japanese."_ — daily spaced repetition is the primary path; Infinite Review is optional practice.
- Tapping the avatar navigates to the **Account page** (see §3.5) — it is not a dropdown menu.

### Session Modes
| Mode | Description |
|---|---|
| 🌱 Learn | 5 new cards (Genki order) — new-character teaching only, no due reviews mixed in |
| 📚 Review All | Every card due today based on full FSRS history |
| ♾️ Infinite Review | Endless practice of all learnt cards of one script — opens a setup screen first (see §5.5). Practice-only, does **not** touch FSRS. |

---

## 3.5 Account Page (`/account`)

Reached by tapping the avatar on Home. Full-screen settings page (not a dropdown), holding:
- **Revisões** (first section) — on/off switch "Modo fácil" / "Mostra opções de resposta nas revisões" (default **off**). Off = **hard mode** (the default): reviews are flip cards with no options. On = **easy mode**: reviews show multiple-choice options. Applies to Review All and Infinite Review only; lessons (Aprender) are unaffected. Persisted on the device (localStorage `tango-easy-review`, `on`/`off`; unknown/missing = off), mirrored in the Zustand store (`easyReview`).
- **Aparência** — theme picker (color theme, live preview via a small multi-color swatch per option) and font picker (Japanese glyph font, e.g. textbook-style Klee One). Both apply immediately, no reload.
- **Sons** — on/off switch for the end-of-session sound effects and the kana clip played automatically on each answer (default on; the speaker button and the introduction screen still play when off). Persisted on the device (localStorage `tango-sfx`).
- **Voz da pronúncia** (inside the Sons section) — segmented two-button control (`radiogroup`): "♀ Feminina" / "♂ Masculina" (default Masculina; arrow keys move the selection). Selecting a voice (or re-clicking it) plays a greeting preview regardless of the Sons setting. Persisted on the device (localStorage `tango-voice`; unknown/missing = `male`), mirrored in the Zustand store (`voice`). A credit line is always shown: "Vozes: VOICEVOX:春日部つむぎ · VOICEVOX:青山龍星" (required by the voices' terms of use).
- **Conta** — sign out; danger zone to reset all progress (wipes FSRS state + review history for the account, confirm dialog required).

Preference is **local to the device** (localStorage), not synced across devices — same behaviour as the font picker.

---

## 4. Card Types

### Type A — Symbol → Sound (Full Grid)
- **Front**: Japanese character (e.g. `あ`)
- **Options**: Full romaji sound grid displayed as the traditional hiragana chart layout. Shown immediately together with the card — there is no tap-to-reveal step
- User taps the correct romaji sound from the grid
- This is intentionally harder — no process of elimination, must truly know the character
- After an answer the correct cell is green with a check mark. A correct sound that is not on the chart (dakuten/handakuten) appears as an extra green cell in the bottom row after a wrong answer
- Grid layout will be provided via screenshot reference — match it exactly

### Type B — Sound → Symbol (6 Options)
- **Front**: Romaji sound (e.g. `ka`)
- **Options**: 6 hiragana characters displayed as a grid of tappable cards. Shown immediately together with the card — there is no tap-to-reveal step
- Distractors are always from the same phonetic family when possible
- (e.g. for `ka`, mix in characters from the k-group + 1–2 random others)
- After an answer the correct tile is green with a check mark, also when another tile was tapped (which turns red)

### Flip card — reviews in hard mode (default)
- No options. The learner thinks (or writes on paper), reveals, then rates themself: **Errei** or **Acertei**
- Two directions, alternating by position in the queue, starting with kana → sound:
  - **kana → sound**: front shows the kana and "Qual é o som?" (no speaker)
  - **sound → kana**: front shows the romaji, "Escreva no papel" and a speaker button
- A kana whose romaji is shared with another hiragana (じ/ぢ, ず/づ) is always asked kana → sound, because the romaji alone would be ambiguous
- Back: speaker, kana and romaji. The answer is not in the DOM before the reveal
- Tap the card or "Mostrar resposta" to reveal. The card flips (no animation with `prefers-reduced-motion`)

---

## 4.5 Kana Pronunciation Audio

- Tapping the speaker icon (Card Type A, Card Type B, and the character introduction screen) plays a native-quality recording of the kana's sound.
- Every answer on Type A and Type B, right or wrong, plays the **correct** kana's clip at the tap. The "Sons" setting off silences this automatic clip (not the speaker buttons or the introduction screen).
- Hard-mode flip cards: revealing plays the card's clip; rating stops the current clip and, when the next card is sound → kana, plays that card's clip in the same tap (iOS only allows audio during a gesture). Leaving or ending the session stops the audio. "Sons" off silences these automatic clips; the speaker button still plays.
- The introduction screen (`IntroduceCharacter`) also auto-plays audio on mount: base character first, then the derived character (for dakuten/handakuten pairs) 900 ms later.
- Audio is a **static, offline-precached MP3 per sound**, keyed by **romaji** (not by glyph) — so hiragana and katakana share the exact same clip for identical sounds, and homophones (`じ`/`ぢ` → `ji`, `ず`/`づ` → `zu`) don't need duplicate files.
- If a clip is missing or fails to play, playback falls back to the browser's Web Speech API so the app never goes silent — this fallback is not the primary path and should stay that way. Exception: an automatic clip blocked by the browser's autoplay policy stays silent.

---

## 5. Study Session (`/session`)

### Flow
Review modes (Review All, Infinite Review) come in two flavours, chosen by the "Modo fácil" setting (§3.5): **hard mode** (default, flip cards) and **easy mode** (multiple choice). Lessons are always multiple choice.

1. User selects a session mode from Home
2. Cards are loaded and queued based on mode logic
3. One card shown at a time, full screen, distraction-free
4. Progress bar at top: "Card 6 of 13"
5. User answers: taps a choice (lessons, easy mode) or reveals the flip card and rates themself (hard mode)
6. Multiple choice: the result is revealed and **stays visible** (correct/incorrect highlight does not
   auto-clear) until the user taps **Next**
7. What happens next depends on the mode and the answer:
   - **Wrong** (Learn and easy mode): auto-rated **Again**, card re-enters the queue — no rating
     buttons, just a **Next** button once the marking has been seen
   - **Correct, Learn mode**: silently auto-rated **Good** in the background (Learn
     mode never asks the user to judge difficulty — that's a Review-mode concern) —
     just a **Next** button
   - **Correct, Review All easy mode**: show 3 rating buttons — **Hard**,
     **Good**, **Easy** — picking one both rates and advances
   - **Infinite Review easy mode**: just a **Next** button either way — this
     mode never rates or persists anything (see §5.5)
   - **Review All hard mode**: **Errei** = rated **Again**, the card moves to the end of the session
     (total + 1); **Acertei** = rated **Good**, next card. The next card appears immediately;
     the save runs in the background
8. On rating (automatic or user-chosen), FSRS schedules the next review and saves to
   DB — except Infinite Review, which never writes to FSRS. In Review All each rating is saved
   exactly once; saves for the same card run one after another; a failed save shows a toast.
   Opening a review session always builds a fresh queue, after waiting (up to 5 s) for pending saves
9. Session ends when queue is empty → summary screen (Infinite Review never ends on its own —
   see §5.5)

### Session Summary Screen
- Total cards reviewed
- Accuracy percentage
- Number of new cards learned
- Button to return home
- **Celebration animations** (see UI.md, "Session-end celebrations"): after a Learn lesson the summary shows the hiragana map and the kana just learned pop in one by one with rising xylophone dings and a closing chord; when Review All ends, a "完了" hanko stamp slams onto the summary (thud, paper rustle, screen shake, ink dust). Tap anywhere skips to the end state; `prefers-reduced-motion` gets a static end state with a short fade. Infinite Review has no celebration (its hard-mode end screen is described in §5.5).

### Card Animation
- Smooth transition between cards (Framer Motion)
- Correct answer: green highlight, animates in then **stays** until the card changes (auto-advance in Learn and Infinite Review, rating tap in Review All)
- Hard-mode flip cards: same slide between cards, plus a 0.45 s flip on reveal (both off with `prefers-reduced-motion`)
- Wrong answer: red highlight + shake animation, then **stays** red on the tapped
  option with the correct option marked green, until **Next** is tapped

---

## 5.5 Infinite Review (`/infinite-review` → `/session`)

A **secondary, optional** practice mode. Unlike spaced repetition (which surfaces only due cards), Infinite Review drills **every card the user has already learnt** of a chosen script, looping forever until the user exits.

**It is pure practice: it never writes to FSRS, `user_card_progress`, `review_logs`, or the daily counters.** The real spaced-repetition schedule is never distorted by it.

### Setup / details screen (`/infinite-review`)
1. Tapping the ♾️ button on Home opens this screen (not a session directly).
2. Explains what the mode does and that it does not affect the spaced-repetition schedule.
3. **Single-select** script chooser: hiragana / katakana / kanji. Scripts with **no learnt cards** are disabled (e.g. katakana/kanji until those decks exist).
4. **Start** → navigates to `/session` with `{ mode: 'infinite-review', script }`.
5. Back returns to Home.

### Session flow — hard mode (default)
1. Loads all learnt cards of the chosen script (any state, `reps > 0`), shuffled.
2. Flip cards (§4), no progress bar. The header shows **✕ Sair** and the score "✓ N · ✗ M".
3. **Errei**: the card returns after 2 other cards (fewer when there are not 2). **Acertei**: the card leaves this pass and comes back in the next one with its direction flipped (unless its romaji is ambiguous).
4. The pool is reshuffled and appended when it runs short — it loops forever, never showing the same card twice in a row unless it is the only one.
5. **Sair** with no answers goes straight to Home. Otherwise the end screen "Prática encerrada" shows the score, Revisados and Precisão, with "Voltar ao início" and "Praticar de novo" (new shuffle, score 0).

### Session flow — easy mode
1. Same card loading as above.
2. One Type B card at a time; the 6 options are shown right away (no tap to reveal) and the user answers. Feedback
   stays on screen and a **Next** button appears — no FSRS rating buttons (no
   scheduling) either way.
3. Wrong answers requeue toward the end.
4. When the queue is exhausted it **reshuffles and restarts** — the session never auto-ends.
5. A header shows an **Exit** button (→ Home) and a running "X reviewed this session" counter. No summary screen.

---

## 6. Curriculum & Deck Structure

- Cards are **pre-built and seeded** in the database — users do not create their own
- Order follows **Genki I/II** phonetic groupings:
  - Day 1: Vowels (あ い う え お)
  - Day 2: K-group (か き く け こ)
  - Day 3: S-group (さ し す せ そ) — and so on
- Each character has both a Type A and Type B card
- Katakana deck unlocks after hiragana is 80% mastered
- Each card back optionally shows a **Genki example word** using that character

---

## 7. Progress & Stats (`/progress`)

- Alphabet progress map (same as home, but larger and interactive)
- Tap any character to see its mastery state and next review date
- Study history: cards reviewed per day (calendar heatmap style)
- Weak cards section: characters with lowest retention rate
- **Mark known kana** (Option B): the hiragana map has a "Marcar os que já sei" toggle that switches it to a selectable grid (row chips あ行…ぱ行 as shortcuts, sticky Cancelar / Salvar (n) bar). Kana already Revisando/Dominado are dimmed and not selectable; Aprendendo kana can be promoted. Dakuten/handakuten tiles are markable. The detail dialog of an unseen kana has "Já sei este" (saves immediately); a known-but-never-reviewed kana shows next review + stability instead of fake stats, plus "Desfazer". Known kana are scheduled 3-14 days out, skipped by Learn, and reviewed normally in Review All / Infinite Review. See DATABASE.md "Known kana". No Home first-run hint (the mock has none).

---

## 8. Future Features (do not build yet)

- Drawing card type (motor memory, self-rated)
- AI-powered weak spot detection (FastAPI backend)
- AI-generated mnemonics for hard characters
- Katakana and Kanji decks beyond hiragana

---

## Implementation Notes (kept in sync with code)

> Reflects what is actually shipped. Specs above describe intent; this section records reality.

### §1 Auth (PER-11, PER-33, and Google Identity Services migration)
- `src/features/auth/` — `useAuth` hook + `AppAuthProvider` (mounted once between `ErrorBoundary` and the router in `App.tsx`) subscribe to `supabase.auth.onAuthStateChange` and sync the session into the Zustand auth slot.
- `LoginPage` shows Google Sign-In only — the tab toggle and email/password form are commented out in place (not deleted), pending a custom SMTP provider. See `docs/email-templates.md` "Future polish". Auth errors → sonner toast. On success: the session appears via `onAuthStateChange` and a `useEffect` navigates to `/home`.
- **Google sign-in uses Google Identity Services (GIS), not a Supabase OAuth redirect.** `GoogleSignInButton` (`src/features/auth/components/GoogleSignInButton.tsx`) loads `https://accounts.google.com/gsi/client`, renders Google's standard sign-in button via `google.accounts.id.renderButton`, and on success calls `supabase.auth.signInWithIdToken({ provider: 'google', token, nonce })` with the ID token GIS returns — entirely client-side, no redirect through `*.supabase.co`. This avoids the `<project-ref>.supabase.co` domain showing on Google's consent screen (the free alternative to Supabase's paid Custom Domains feature). The Google provider must still be **enabled** in Supabase Dashboard → Authentication → Providers → Google (same Client ID as `VITE_GOOGLE_CLIENT_ID`), since `signInWithIdToken` verifies the token's audience against it — but the consent screen no longer needs to be published to Production, since GoTrue's hosted `/authorize` redirect is never used.
- **Auth resolution pattern (PER-33, revised — single subscription):** There is exactly **one** `supabase.auth.onAuthStateChange` subscription in the app, owned by `useAuthListener` (mounted once at boot via `AppAuthProvider`), which writes `session` + `sessionResolved` into the Zustand store — no `getSession()` call, to avoid a race with cached-session restoration on load. `ProtectedRoute` reads that store state rather than subscribing itself. It used to maintain its own, independent `onAuthStateChange` subscription, created fresh every time the protected layout mounted (i.e. right after sign-in navigates there); a brand-new subscriber's first event can be delivered before a just-completed sign-in's session is visible to it, which caused an intermittent bounce back to `/` on the first Google sign-in attempt (a second attempt always worked, since lock contention had settled by then). The OAuth-redirect-specific race handling (pending `?code=`/`#access_token=` detection, skip-one-null-event, 8s timeout) that existed for the old `signInWithOAuth` redirect flow is still correctly removed — GIS resolves the credential synchronously in-page — but that's a separate concern from the fresh-subscriber race above, which is generic to `onAuthStateChange` and was fixed by consolidating to a single subscription instead.
- Profile + initial progress rows are created server-side by the `handle_new_user` trigger from D1.
- shadcn `input.tsx` and `label.tsx` primitives were added by this issue.

### §2 Landing (PER-12)
- Full SEO / OG / Twitter Card head tags injected via `index.html`; PWA manifest + icon links stay owned by F8.
- Trimmed to a single centered column with no card preview, so the whole page fits one
  viewport (mobile and desktop) without scrolling.

### §3 Home (PER-15)
- `AlphabetProgressMap` lives at `src/components/AlphabetProgressMap.tsx` (shared — PER-16 imports it). Props: `{ progress: Record<string, MasteryState>; size?: 'sm' | 'md' | 'lg'; onCellPress?: (character: string) => void }`. Home uses `size='sm'` non-interactive; Progress uses `size='lg'` with `onCellPress`.
- **Daily goal** definition: count of distinct `card_id`s with `was_correct = true` in `review_logs` since UTC midnight. Target 5/day.
- **Mastery threshold (locked-in convention)**: FSRS `state === 'Review'` AND `stability >= 21` days → `Mastered`. Lower stability stays `Review`. `Learning` and `New` (Unseen) map 1:1.
- **Mode handoff** to `/session`: React Router location state — `navigate('/session', { state: { mode } })`.
- Milestone banner derives from `progress` grouped by `group_name` from constants (e.g. "You completed the vowel group!").

### §3.5 Account Page (PER-36, retroactively includes PER-40 font picker)
- `src/pages/AccountPage.tsx` (route `/account`): `PageTransition`-only wrapper (no `Layout`) — same pattern as `InfiniteReviewPage.tsx`, since this is a secondary screen reached via a back button, not a primary bottom-nav destination.
- **Theme picker**: `src/lib/themes.ts` — `THEME_OPTIONS` (5 themes, in picker order: `vibrant`/"Vibrante" (dark, the default for users with nothing saved), `default`/"Original", `midnight`/"Meia-noite", `sakura`/"Sakura", `torii`/"Torii"; `DEFAULT_THEME_ID = 'vibrant'`), each a full set of CSS custom-property overrides (HSL triplets, one per `ThemeTokenKey`: shadcn tokens plus status, rating, gradient, home-card, tone and heatmap tokens) plus a 4-hex `swatch` for the picker's 2×2 preview cluster. `applyTheme()` writes every token onto `document.documentElement.style` — no React re-render needed. `persistAndApplyTheme()` + `getPersistedThemeId()` follow the exact localStorage pattern below (key `tango-theme`). Success/danger feedback colors are intentionally **constant across all themes** so correct/wrong SRS signals stay recognizable regardless of active theme. Themes were hand-authored per-theme (not derived programmatically): Original, Meia-noite, Sakura and Torii from Color Hunt palettes (lightest member for surfaces, darkest for ink, mid-lightness/high-saturation for `--primary`), Vibrante from a gradient palette on near-black neutrals.
- **Font picker** (PER-40, moved here from the old avatar dropdown): `src/lib/fonts.ts` — `FONT_OPTIONS`, `loadFont()` (lazy `@fontsource` import), `persistAndApply()` (sets `--font-ja`), `getPersistedFontId()` (localStorage key `tango-ja-font`).
- **Reset-progress danger zone** (2026-07-22, moved here from Progress page): `ResetProgressSection` (`src/features/progress/components/ResetProgressSection.tsx`) now renders under "Conta" instead of at the bottom of `ProgressPage.tsx` — Settings is the conventional home for an account-wide destructive action. `useResetProgress` (`src/features/progress/hooks/useResetProgress.ts`) also now clears the Zustand `studySession` (`clearStudySession`) and `dailyProgress` (`resetDailyProgress`) slots on success, in addition to invalidating TanStack Query — previously a mid-session reset left stale in-memory counters until a full reload.
- Both pickers are backed by a matching Zustand slot in `src/lib/store.ts` (`fontId`/`setFontId`, `themeId`/`setThemeId`) seeded from localStorage on store creation, so the picker shows the right selection on first render.
- **FOUT/FOUC prevention**: `index.html` has two inline `<script>` blocks that run before any React code, reading the persisted font/theme ids from localStorage and applying the CSS custom properties directly — eliminating the flash of the default font/theme on load. The theme table there is hand-duplicated from `THEME_OPTIONS`; `src/lib/themes.test.ts` parses it (and the `:root` defaults in `src/index.css`) and fails if they drift from the default theme.
- Persistence is **localStorage only**, not Supabase — a deliberate PER-36 deviation from the ticket's own suggested design (which proposed a `profiles.theme_id` column), matching the precedent already set by the font picker.

### §4 Cards (PER-13)
- `src/features/cards/` exports `CardTypeA`, `CardTypeB`, `RomajiGrid`, `AnswerFeedback` via the barrel. `CorrectMark` (internal) is the check badge on the green option.
- Type A back is a 10×5 grid + lone `n` + backspace + blue checkmark, matching `docs/sounds_options.jpeg` exactly. Romaji uses `'fu'` for ふ (not `'hu'`) — must match `hiragana.ts`.
- Type B picks 5 distractors via `getDistractors` from `src/lib/constants/distractors.ts` (same-phonetic-family preference).
- Presentational only — `(card, onAnswer)` in, no Supabase / no FSRS / no data fetching. The session screen wires those.
- Animations: correct → green flash that **holds** on green; wrong → red flash + horizontal shake that **holds** on red (tapped option) + green (correct option, with `CorrectMark`; CardTypeB derives every tile from one `selected` state and only the tapped tile reports). `onAnswer` fires once the hold begins; the session view (not the card) decides when to actually advance, via a Next button.
- Option order: CardTypeB shuffles correct + 5 distractors with `Math.random()` on every mount (not seeded by `card.id`) — the same card shows a different tile layout every time it's presented.

### §5 Session (PER-14)
- Queue builders in `src/features/session/utils/buildSession.ts` (Learn / Review All) hit Supabase directly per the "Session Building Logic" section of `docs/DATABASE.md`. Learn mode is new-character teaching only — it no longer merges in FSRS-due cards.
- `persistReview.ts` runs `ts-fsrs.repeat()`, persists the full FSRS card state to `user_card_progress`, and appends a `review_logs` row. `was_correct` is `true` for Hard/Good/Easy and `false` for Again. Maps ts-fsrs `State` enum ↔ DB string.
- Card-type selection: Type A for unseen/Learning cards (recognition); Type B for Review (recall).
- Wrong answers auto-rate `Again` and requeue at the END of the queue, so the user re-sees them before the session ends — the requeue/advance is now deferred to an explicit `NextButton` tap rather than firing automatically.
- **Learn mode never shows rating buttons.** `TeachingSessionView` auto-rates every correct drill answer `Good` (no user choice) and every wrong one `Again` (unchanged), then shows `NextButton` either way. `RatingButtons.tsx` is not imported here at all.
- Rating buttons (`RatingButtons.tsx`): Hard (amber, secondary) / **Good (primary, ≥56px, flex-2)** / Easy (blue) — used **only** by `ReviewSessionView`'s correct-answer path (Review All). Its wrong-answer path uses `NextButton` like everywhere else.
- `NextButton.tsx`: single CTA, styled like `IntroduceCharacter`'s "Got it →" button. Used for: Learn mode (both outcomes), Review All's wrong-answer path, and Infinite Review (both outcomes, see §5.5).
- **Session-end celebrations (2026-12-16)**: `SessionSummary` is a dispatcher (`mode` `learn`/`review`). `LearnCelebrationSummary` (variant 1a) reuses `AlphabetProgressMap` through its new `tileEffects` prop and the post-save mastery map (`useCharacterMasteryMap`, waits for the refetch, 1.5 s max); `SessionCardView` collects the kana introduced during the lesson (base, plus derived kana for pairs, dakuten included). If none of them is on the hiragana map the plain summary is shown. `ReviewCelebrationSummary` (variant 2b) is used by Review All. Sounds are synthesized in `src/lib/sfx.ts` (Web Audio, lazy context unlocked on the learner's taps, silent failure, `Sons` setting from the store; the same setting gates the per-answer kana clip, see §4.5); particles in `src/lib/particles.ts` (canvas, theme tokens only).
- Summary screen derives counters from session-local state, then "return home" → `/home`.
- Session-internal state (queue, queue index, daily counters) lives in the Zustand `studySession` + `dailyProgress` slots.

- **Auto-advance on correct (2026-12-15)**: where a correct answer's only follow-up is `NextButton` (Learn drills, Infinite Review), the view advances by itself after `AUTO_ADVANCE_DELAY_MS` (900 ms, `src/features/session/hooks/useAutoAdvance.ts`) so the green feedback is seen; tapping Next earlier advances immediately and cancels the timer. Wrong answers keep feedback + manual Next. Review All's correct path (Hard/Good/Easy) is NOT auto-advanced — rating is a user choice.
- **Lessons save only when finished (2026-12-15)**: a Learn session is one curriculum group = one lesson. Answers are buffered in memory (FSRS state chained in order per card) and written in one batch when the lesson ends (see DATABASE.md). While saving the screen shows "Salvando lição…"; on failure an error with "Tentar de novo" is shown and nothing is dropped; retries re-send the identical, once-computed payload (idempotent), and leaving from that error screen best-effort deletes any lesson log rows that landed. Leaving mid-lesson saves nothing and the group restarts from zero next time. Exit guard: the in-app "Início" button, router navigation (`useBlocker`) and browser back all open a confirm dialog ("Sair da lição?" / "Continuar lição" / "Sair mesmo assim"); `beforeunload` guards refresh/tab close. The dialog/blocker is active only while drilling or on the save-error screen; while saving only `beforeunload` stays. A requeued wrong answer remounts its card (`requeueCount` in the key). The teaching-plan query is frozen for the lesson (`staleTime: Infinity`, no refetch, `SessionPage` keeps the first plan) so a background refetch cannot unmount it. Legacy partial-group wipe (`isLegacyAbandonedPartial`): fewer than half the base cards seen AND every seen base card has <= 2 reps. No guard once the lesson is saved. Zustand daily counters are incremented only after a successful save. Review sessions still save per card.

### §4.5 Kana Audio (PER-35)
- `src/features/cards/utils/speak.ts` exports `playKana(character, romaji)`. Primary path: `new Audio('/audio/kana/${voice}/${romaji}.mp3').play()` (`voice` = store value, `male` or `female`), cancelling any in-flight clip via a module-level ref first (mirrors the old `speechSynthesis.cancel()` behaviour without touching unrelated page speech). On an `error` event or a rejected `play()` promise (e.g. autoplay-blocked, missing file), it falls back to `SpeechSynthesisUtterance` — the same logic the old `speakHiragana` used, now private to this module. `playAnswerKana(character, romaji)` is the automatic per-answer clip: a no-op when `sfxEnabled` is false, otherwise `playKana`. It is called synchronously in the tap handler (CardTypeB `handleTap`; CardTypeA via `RomajiGrid`'s `onSelect`) because iOS only allows audio during a user gesture.
- Clips live in `public/audio/kana/male/*.mp3` and `public/audio/kana/female/*.mp3` (102 files each), plus `public/audio/voice-preview/{male,female}.mp3` (greeting sample used by the Account page via `playVoicePreview`). All are precached by the PWA (recursive `**/*.{...,mp3}` glob in `vite.config.ts`), so both voices work offline.
- **Generation** (one-time, dev-machine only — not run in CI or at build time): `pnpm generate:audio` runs `scripts/generate-kana-audio.mjs`, which reads `scripts/kana-sounds.json` (the manifest: `{ id, text, script }`, `id` = romaji filename stem) and, for each voice (male = VOICEVOX speaker 13, female = speaker 8) and each entry, calls a local VOICEVOX engine (`http://127.0.0.1:50021`, override with `VOICEVOX_URL`; start it with `docker run -d --name tango-voicevox -p 127.0.0.1:50021:50021 voicevox/voicevox_engine:cpu-latest`) to render a WAV, then `ffmpeg` loudness-normalizes it to MP3. It also renders the two preview greetings. Idempotent — pass `--force` to regenerate.
- The manifest intentionally covers the **full standard kana inventory** (46 gojūon + 25 dakuten/handakuten + 33 youon = 102 unique romaji), not just the 71 currently-seeded `HIRAGANA` entries — so katakana and youon curriculum additions get audio "for free" without touching this pipeline again. `speak.test.ts`'s "kana audio manifest coverage" test guards that every seeded romaji has a manifest entry.
- **Future extension — kanji / example words are out of scope for this pipeline.** Kanji have per-word readings (unbounded set, not a fixed per-glyph sound), so they'd need a `"word"`-scripted section in the same manifest keyed by `example_word_romaji`, generated per word as vocabulary is added — not built yet.
- Voices: VOICEVOX (free text-to-speech software), used only as a one-time build tool; the repo ships only the resulting static MP3s. Male = 青山龍星 (Aoyama Ryūsei), female = 春日部つむぎ (Kasukabe Tsumugi). **Credits are required** wherever the audio is used: "VOICEVOX:青山龍星" and "VOICEVOX:春日部つむぎ" (shown on the Account page). Note: 青山龍星's terms require prior approval from ななはぴ if a company is ever involved in the product.

### §5.5 Infinite Review (PER-26)
- Read-only queue builder `buildInfiniteReviewQueue(userId, script)` in `buildSession.ts`: like Review All but **no `due` filter** and `.eq('type', script)`; "learnt" = `user_card_progress.reps > 0`. `fetchLearntScriptCounts(userId)` returns per-script learnt counts to drive the setup screen's enable/disable.
- Hooks: `useInfiniteReviewQueue` + `useLearntScriptCounts` in `useSessionQueue.ts`.
- Setup screen `src/pages/InfiniteReviewPage.tsx` (route `/infinite-review`): single-select script chooser → `navigate('/session', { state: { mode: 'infinite-review', script } })`.
- `InfiniteReviewSessionView.tsx`: adapted from `ReviewSessionView` but **zero persistence** — no `persistReview`, no `fetchCardProgress`, no `incrementReviewed/incrementLearned`. Loops forever (reshuffle on exhaustion), Exit button → `/home`, no `SessionSummary`. Both correct and wrong answers show a `NextButton` (feedback stays visible) rather than calling `advance()` immediately — same pacing as every other mode, still with no rating and no persistence.
- `SessionPage` branches on `mode === 'infinite-review'` before the learn/review split, reusing the loading/error/empty scaffolding.

### §5 Hard mode (flip reviews)
- `SessionCardView` (review mode) and `InfiniteReviewSessionView` pick the easy view or the hard view from `useAppStore(s => s.easyReview)`; the setting lives in `src/lib/easyReviewSetting.ts` + `easyReview.ts`.
- Queue rules are pure functions in `features/session/utils/hardReviewQueue.ts`. `HardReviewStage` (card + footer, shared by both views) wraps `FlipCard` from `features/cards`. Footer buttons ignore taps for `TAP_GUARD_MS` (250 ms) after they appear (double-tap protection); "Mostrar resposta" also stays off until the new card is shown.
- Review All saves go through `features/session/utils/reviewSaves.ts` (`saveReview`: serialised per card, waiting at most 5 s for the previous save, tracked by `trackPending`; `waitForReviewSaves`), used by both hard and easy mode. Both review queue queries are per-visit snapshots (same options as the teaching plan).
- Infinite Review hard mode imports no save, review log or daily counter.

### §7 Progress (PER-16)
- `src/features/progress/` ships:
  - `progress.service.ts`: three Supabase queries (full progress map, last-84-day per-day counts, top-10 weak cards with ≥3 reviews sorted by accuracy ascending).
  - `useProgressData.ts`: TanStack Query hooks; reuses `fsrsStateToMastery` from `src/features/home/hooks/useHomeData.ts` to stay aligned with A5.
  - `CharacterDetailDialog.tsx`: shadcn `Dialog` showing character (lang="ja"), romaji, group/genki order, coloured mastery pill, relative next-review date, reps/lapses/accuracy. Unseen cards show a "not seen yet" state.
  - `StudyHeatmap.tsx`: hand-rolled 12-week × 7-day CSS grid with month + day-of-week labels, green-opacity scale, today ring.
  - `WeakCardsList.tsx`: full-width tappable rows (≥48px), accuracy colour-coded.
- `AlphabetProgressMap` consumed with `size='lg'` and `onCellPress` → opens the detail dialog. Component not modified — A5 still owns it.

---

## Temporarily disabled: mnemonics in study flows

The mnemonic UI ("Ver mnemônico" button, `MnemonicViewer`, and the "Como lembrar" block on the introduction screens) is hidden everywhere. It is gated by `SHOW_MNEMONICS` in `src/lib/constants/features.ts` (currently `false`). Flip it to `true` to bring it back. Component, data fields (`mnemonics_pt`, `mnemonic_keyword`) and DB are untouched.
