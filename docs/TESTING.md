# TESTING.md — Automated tests & screenshots

Tango has two test layers:

| Layer | Tool | Runs in | Use for |
|---|---|---|---|
| **Unit / integration** | Vitest + React Testing Library | jsdom (no browser) | Pure logic (FSRS scheduling), service transforms, prop-driven components. Fast — gates every PR. |
| **End-to-end** | Playwright | Real Chromium | Whole-app user flows + screenshots of every screen. |

Rule of thumb: many cheap Vitest tests for logic; a few Playwright tests for flows.

---

# Unit & integration (Vitest + RTL)

## Commands

| Command | What it does |
|---|---|
| `pnpm test` | Run all unit/integration tests once (used in CI) |
| `pnpm test:watch` | Re-run on change |
| `pnpm test:coverage` | Run with a V8 coverage report (`coverage/`, gitignored) |

Tests are **co-located** next to source as `*.test.ts(x)` and run in **jsdom** via
`vitest.config.ts` (standalone — it skips the PWA/react-compiler plugins). The build
ignores them: `tsconfig.app.json` excludes `*.test.*` + `src/test`, so `pnpm build`
stays clean.

## What's covered

- **FSRS scheduling** — `src/lib/fsrs.test.ts` pins `scheduleNext` state transitions
  and due-date ordering. The scheduler uses `enable_fuzz: true`, so tests assert on
  **state / direction**, never exact intervals.
- **Mastery mapping** — `useHomeData.test.ts` covers `fsrsStateToMastery` (incl. the
  ≥21-day "Mastered" threshold).
- **Service transforms** — `home.service.test.ts` + `progress.service.test.ts` assert
  dedup, the `cards`-join normalization, per-day aggregation, and weak-card
  accuracy/filter/sort. They mock only the Supabase boundary.
- **Component** — `DailyGoalTracker.test.tsx` is the canonical RTL example.

## Mocking Supabase in service tests

Services chain PostgREST builders and `await` the result. `src/test/supabase-mock.ts`
exposes `createSupabaseMock(resultsByTable)`: `from(table)` returns a chainable,
*thenable* builder that resolves the `{ data, error }` configured for that table.
Wire it per-file with `vi.hoisted` + `vi.mock('@/lib/supabase', …)` and mutate the
fixtures in `beforeEach` (see the service test files for the pattern).

`src/test/setup.ts` registers `@testing-library/jest-dom` matchers and cleans up RTL
renders after each test.

> Deferred: `buildSession.ts` calls the same table multiple times per function, which
> the table-keyed mock can't disambiguate — needs a call-sequence mock or a small
> refactor. Not covered yet.

---

# End-to-end (Playwright)

Playwright drives a real browser and captures screenshots of every screen without
manually running the app.

## Commands

| Command | What it does |
|---|---|
| `pnpm test:e2e` | Run all specs headless across both projects |
| `pnpm test:e2e:ui` | Open the Playwright UI runner (watch/debug) |
| `pnpm screenshots` | Capture every route × viewport into `screenshots/` |
| `pnpm exec playwright show-report` | Open the last HTML report |

Playwright auto-starts the dev server (`webServer` in `playwright.config.ts`) on a
dedicated port (**5179**), so you don't need `pnpm dev` running. First-time setup:
`pnpm exec playwright install chromium`.

## Where things land

| Output | Path | Tracked? |
|---|---|---|
| HTML test report | `playwright-report/` | gitignored |
| Failure screenshots / traces / videos | `test-results/` | gitignored |
| Intentional screenshots | `screenshots/<route>-<project>.png` | gitignored |

To commit screenshots into the repo (e.g. for design review), drop `/screenshots`
from `.gitignore`.

## Targets (projects)

Two Chromium projects, matching the mobile-first PWA:
- `mobile-chromium` — Pixel 5 viewport
- `desktop-chromium` — Desktop Chrome viewport

## Auth is mocked — no backend, no secrets

Only `/` and `/login` are public; `/home`, `/session`, `/progress` are behind
`<ProtectedRoute>` (reads the Supabase session). Tests **never** touch a real
Supabase project:

1. The webServer boots the app with a **dummy** Supabase URL
   (`https://test.supabase.co`, project ref `test`) — see `playwright.config.ts`.
2. `tests/e2e/fixtures/auth.ts` seeds a fake session into
   `localStorage['sb-test-auth-token']` (the key `supabase-js` derives from that
   ref) with a far-future `expires_at`, so `getSession()` returns it with **no
   network call** and the route guard renders.
3. `tests/e2e/fixtures/supabase-mock.ts` intercepts `**/rest/v1/**` and
   `**/auth/v1/**`, returning JSON fixtures per table (`user_card_progress`,
   `review_logs`, …) so pages render deterministic data.

### Writing an authenticated test

```ts
import { test, expect } from './fixtures/auth'

test('home renders', async ({ authedPage }) => {
  await authedPage.goto('/home')
  await expect(authedPage.getByText('tester@tango.app')).toBeVisible()
})
```

Use the plain `page` (from `@playwright/test`) for public/unauthenticated cases.
Override mock data per-describe with `test.use({ mockTables: { review_logs: [] } })`.

## Files

```
playwright.config.ts          # projects, webServer (dummy env), reporters
tests/e2e/
  fixtures/auth.ts            # FAKE_SESSION, seedSession, authedPage fixture
  fixtures/supabase-mock.ts   # mockSupabase() — REST/auth interception + fixtures
  public.spec.ts             # landing + login (no auth)
  auth-guard.spec.ts         # protected routes redirect when unauthenticated
  home.spec.ts               # authed /home with mocked data
  screenshots.spec.ts        # @screenshot — capture every route × viewport
```

## CI

Not wired in yet (local-only by choice). To add later: a job that runs
`pnpm exec playwright install --with-deps chromium` + `pnpm test:e2e` and uploads
`playwright-report/` as an artifact. The mock-auth approach means **no Supabase
secrets are needed** in CI.

---

# Local testing (for humans and AI agents)

Goal: run and fully test the app on this machine, against a **local** Supabase
database, before pushing to `dev` (staging).

## Requirements

- **Node tooling runs in WSL, not Windows** (Windows node/pnpm break). From
  Windows: `wsl.exe -e bash -ic 'cd /mnt/c/<path-to-repo> && pnpm <cmd>' 2>&1 | tr -d '\r'`.
- **Playwright in WSL** needs `PLAYWRIGHT_HOST_PLATFORM_OVERRIDE=ubuntu24.04-x64`
  (also for `pnpm exec playwright install chromium`).
- Docker running (the local Supabase stack, project id `tango`, API
  `127.0.0.1:54321`, DB `54322`, Studio `54323`, Mailpit `54324`).

## Commands

| Command | What it does |
|---|---|
| `pnpm check` | `lint` + unit tests + `build`, failing fast |
| `pnpm check:all` | `check` + mocked e2e (`test:e2e`, port 5179) |
| `pnpm local` | Docker check, `supabase start` if needed, `migration up --local`, seed cards if missing, writes `.env.local` if missing, ensures the test user, starts Vite on 5173 against the local stack, prints app/Studio/Mailpit URLs |
| `pnpm local:login` | Prints a one-time magic-link URL for the test user (redirects to `/home`). Optional arg: path, e.g. `pnpm -s local:login /progress` |
| `pnpm test:local` | Real-database smoke test (`tests/local`, config `playwright.local.config.ts`, port **5180**): magic-link login, Home shows DB data, Learn session renders. Needs the stack running; in WSL set `PLAYWRIGHT_HOST_PLATFORM_OVERRIDE=ubuntu24.04-x64`. The first run is slow while Vite warms up its dependency cache (the test warms the server and retries the Learn step) |

`pnpm local` never resets or wipes the database. It fails with a list if a migration file on disk is not applied locally (applied-but-unknown versions from another branch only warn), and fails if something already listens on 5173 (use `APP_PORT=5175 pnpm local` and `APP_PORT=5175 pnpm local:login`; `config.toml` allows redirects to ports 5173 and 5180 only, so add yours there for local use).

A manual `pnpm dev` uses `.env` / `.env.local` as they are and **may point at the hosted DB**. The local stack is only guaranteed when started through `pnpm local` (which forces the local URL/key) or `pnpm test:local`. (`pnpm seed` = `supabase db reset`
is destructive: humans only, never on a shared stack.)

## Test user and login (no Google)

- User: `tango-local@tango.test` (created idempotently with the admin API).
- Production only offers Google login, so locally we use a **magic link** instead:
  `pnpm local:login` prints a one-time URL; open it in the browser (or with
  Playwright `page.goto`) and it signs the user in and lands on
  `http://localhost:5173/home`. Links are single-use: generate a new one each time.
- `supabase/config.toml` enables the email provider (`[auth.email] enable_signup = true`)
  for local use only. That file is **local-only: never run `supabase config push`**.
  (Admin-generated magic links also work with the provider disabled; restarting the
  stack is only needed to pick up config changes.)
- `test:local` resets only this user's `user_card_progress` / `review_logs`, acting as
  the user itself (the `service_role` has no table grants in this schema).

## What must pass before pushing to `dev` (staging)

1. `pnpm check` (0 lint errors, unit tests, build)
2. `pnpm test:e2e` (mocked suite, both projects, 0 failures)
3. `pnpm test:local`, whenever DB, migrations, RLS or auth code changed

## Hard rule: the hosted project is never touched from scripts

Staging and production share one hosted Supabase project. Scripts and agents must
never run `supabase link`, `db push`, `config push`, or use remote URLs/keys. The
`scripts/local/` helpers refuse any non-localhost Supabase URL.
