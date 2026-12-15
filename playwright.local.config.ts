import { defineConfig, devices } from '@playwright/test'
import { getStatusEnv } from './scripts/local/lib.mjs'

/**
 * Real-database smoke test (`pnpm test:local`). Separate from the mocked
 * suite in playwright.config.ts (port 5179): this one boots the app against
 * the LOCAL Supabase stack (read from `supabase status`, local hosts only) on
 * port 5180 and signs in as the local test user through a magic link.
 *
 * Requires the local stack to be running (`pnpm local` brings it up).
 * Never touches the hosted project — see docs/TESTING.md.
 */

const PORT = 5180
const BASE_URL = `http://localhost:${PORT}`
const env = getStatusEnv()

export default defineConfig({
  testDir: './tests/local',
  outputDir: './test-results-local',
  fullyParallel: false,
  workers: 1,
  retries: 1,
  reporter: [['list']],
  use: { baseURL: BASE_URL, screenshot: 'only-on-failure' },
  projects: [{ name: 'local-desktop', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `pnpm exec vite --port ${PORT} --strictPort`,
    url: BASE_URL,
    reuseExistingServer: false,
    stdout: 'ignore',
    stderr: 'pipe',
    env: { VITE_SUPABASE_URL: env.API_URL, VITE_SUPABASE_ANON_KEY: env.ANON_KEY },
  },
})
