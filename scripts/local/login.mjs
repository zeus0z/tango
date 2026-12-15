#!/usr/bin/env node
/**
 * `pnpm local:login [redirectPath]` — print a one-time magic-link URL for the
 * local test user. Opening it logs the user into the local app (default lands
 * on /home). Local stack only; no Google involved. Output is the URL alone on
 * stdout so agents can capture it: `URL=$(pnpm -s local:login)`.
 */
import { APP_URL, generateLoginLink } from './lib.mjs'

const path = process.argv[2] ?? '/home'
try {
  console.log(await generateLoginLink({ redirectTo: `${APP_URL}${path}` }))
} catch (e) {
  console.error(`local:login: ${e.message}\nIs the stack up? Run \`pnpm local\`.`)
  process.exit(1)
}
