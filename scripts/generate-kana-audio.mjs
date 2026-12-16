#!/usr/bin/env node
/**
 * One-time build tool — renders the kana sound manifest (and the two voice
 * preview greetings) to static MP3s using a local VOICEVOX engine, then
 * loudness-normalizes them with ffmpeg.
 *
 * Voices: male = 青山龍星 (Aoyama Ryūsei, speaker 13), female = 春日部つむぎ
 * (Kasukabe Tsumugi, speaker 8). Credits "VOICEVOX:青山龍星" and
 * "VOICEVOX:春日部つむぎ" are required wherever the audio is used.
 *
 * Prerequisites (not repo dependencies, dev-machine only):
 *   - ffmpeg on PATH
 *   - a running VOICEVOX engine (HTTP API on http://127.0.0.1:50021, override
 *     with the VOICEVOX_URL env var):
 *       docker run -d --name tango-voicevox -p 127.0.0.1:50021:50021 voicevox/voicevox_engine:cpu-latest
 *
 * Usage:
 *   node scripts/generate-kana-audio.mjs [--force]
 *
 * Output:
 *   public/audio/kana/<voice>/<id>.mp3     (one per manifest entry, per voice)
 *   public/audio/voice-preview/<voice>.mp3 (greeting sample, per voice)
 * Idempotent — existing files are skipped unless --force is passed.
 */

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const MANIFEST_PATH = join(__dirname, 'kana-sounds.json')
const KANA_DIR = join(ROOT, 'public', 'audio', 'kana')
const PREVIEW_DIR = join(ROOT, 'public', 'audio', 'voice-preview')
const ENGINE = (process.env.VOICEVOX_URL ?? 'http://127.0.0.1:50021').replace(/\/+$/, '')

const VOICES = { male: 13, female: 8 }
const PREVIEW_TEXT = 'こんにちは！一緒に日本語を勉強しましょう。'
const KANA_SPEED = 0.85
const PREVIEW_SPEED = 0.95

const MAX_CONSECUTIVE_FAILURES = 5

const force = process.argv.includes('--force')

function checkFfmpeg() {
  const result = spawnSync('ffmpeg', ['-version'], { stdio: 'pipe' })
  if (result.error || result.status !== 0) {
    console.error('Missing prerequisite: "ffmpeg" not found on PATH.')
    process.exit(1)
  }
}

async function checkEngine() {
  try {
    const res = await fetch(`${ENGINE}/version`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
  } catch (err) {
    console.error(`VOICEVOX engine not reachable at ${ENGINE} (${err.message}).`)
    console.error('  Start it with: docker run -d --name tango-voicevox -p 127.0.0.1:50021:50021 voicevox/voicevox_engine:cpu-latest')
    process.exit(1)
  }
}

/** Render `text` with the given speaker to a WAV buffer. */
async function synthesize(text, speaker, speedScale) {
  const qRes = await fetch(
    `${ENGINE}/audio_query?speaker=${speaker}&text=${encodeURIComponent(text)}`,
    { method: 'POST' },
  )
  if (!qRes.ok) throw new Error(`audio_query failed: HTTP ${qRes.status}`)
  const query = await qRes.json()
  query.speedScale = speedScale
  query.prePhonemeLength = 0.05
  query.postPhonemeLength = 0.25

  const sRes = await fetch(`${ENGINE}/synthesis?speaker=${speaker}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(query),
  })
  if (!sRes.ok) throw new Error(`synthesis failed: HTTP ${sRes.status}`)
  return Buffer.from(await sRes.arrayBuffer())
}

function encodeMp3(wavPath, outPath) {
  const result = spawnSync(
    'ffmpeg',
    ['-y', '-i', wavPath, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '44100', '-ac', '1', '-b:a', '64k', outPath],
    { stdio: 'pipe', encoding: 'utf-8' },
  )
  if (result.status !== 0) throw new Error(`ffmpeg failed:\n${result.stderr || result.stdout}`)
}

async function render(label, text, speaker, speedScale, outPath, stats) {
  if (existsSync(outPath) && !force) {
    stats.skipped++
    return
  }
  if (stats.consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) return
  const wavPath = join(tmpdir(), `tango-voicevox-${process.pid}-${Math.random().toString(36).slice(2)}.wav`)
  try {
    writeFileSync(wavPath, await synthesize(text, speaker, speedScale))
    encodeMp3(wavPath, outPath)
    stats.generated++
    stats.consecutiveFailures = 0
    console.log(`✓ ${label}`)
  } catch (err) {
    stats.failed.push(label)
    stats.consecutiveFailures++
    console.error(`✗ ${label}: ${err.message}`)
  } finally {
    if (existsSync(wavPath)) rmSync(wavPath, { force: true })
  }
}

async function main() {
  checkFfmpeg()
  await checkEngine()

  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf-8'))
  const stats = { generated: 0, skipped: 0, failed: [], consecutiveFailures: 0 }
  mkdirSync(PREVIEW_DIR, { recursive: true })

  for (const [voice, speaker] of Object.entries(VOICES)) {
    mkdirSync(join(KANA_DIR, voice), { recursive: true })
    for (const { id, text } of manifest) {
      await render(`${voice}/${id}.mp3`, text, speaker, KANA_SPEED, join(KANA_DIR, voice, `${id}.mp3`), stats)
    }
    await render(`voice-preview/${voice}.mp3`, PREVIEW_TEXT, speaker, PREVIEW_SPEED, join(PREVIEW_DIR, `${voice}.mp3`), stats)
  }

  if (stats.consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
    console.error(`\nAborted after ${MAX_CONSECUTIVE_FAILURES} consecutive failures — is the VOICEVOX engine running at ${ENGINE}?`)
  }
  console.log(`\nDone. Generated ${stats.generated}, skipped ${stats.skipped} (already existed), failed ${stats.failed.length}.`)
  if (stats.failed.length > 0) {
    console.error(`Failed: ${stats.failed.join(', ')}`)
    process.exit(1)
  }
}

main()
