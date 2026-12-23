/**
 * speak.ts — kana pronunciation playback.
 *
 * Primary path: static, PWA-precached MP3 clips generated once via
 * `pnpm generate:audio` (see scripts/generate-kana-audio.mjs), keyed by
 * voice (male/female folder) and romaji so hiragana and katakana share the same file per sound.
 *
 * Fallback: Web Speech API, used only when a clip is missing or fails to
 * play (e.g. a sound not yet in scripts/kana-sounds.json) — never the
 * primary path.
 */

import { useAppStore } from '@/lib/store'
import type { Voice } from '@/lib/voiceSetting'

let currentAudio: HTMLAudioElement | null = null

function fallbackSpeak(character: string): void {
  if (!('speechSynthesis' in window)) return
  const u = new SpeechSynthesisUtterance(character)
  u.lang = 'ja-JP'
  u.rate = 0.85
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(u)
}

function cancelSpeech(): void {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel()
}

/** Stop the current clip (and any speech fallback); its late events are ignored. */
export function stopKana(): void {
  currentAudio?.pause()
  currentAudio = null
  cancelSpeech()
}

function play(character: string, romaji: string, silentIfBlocked: boolean): void {
  stopKana()

  const audio = new Audio(`/audio/kana/${useAppStore.getState().voice}/${romaji}.mp3`)
  currentAudio = audio
  // Ignore late events from a clip that has since been replaced (paused).
  audio.addEventListener('error', () => {
    if (currentAudio === audio) fallbackSpeak(character)
  })
  audio.play().catch((err: unknown) => {
    if (currentAudio !== audio) return
    if (err instanceof DOMException && err.name === 'AbortError') return
    if (silentIfBlocked && err instanceof DOMException && err.name === 'NotAllowedError') return
    fallbackSpeak(character)
  })
}

export function playKana(character: string, romaji: string): void {
  play(character, romaji, false)
}

/**
 * Automatic clip for the kana just answered. Silent when "Sons" is off (the speaker
 * buttons call playKana directly). Call it inside the tap handler: iOS only allows
 * audio during a user gesture. A clip blocked by autoplay stays silent.
 */
export function playAnswerKana(character: string, romaji: string): void {
  if (!useAppStore.getState().sfxEnabled) return
  play(character, romaji, true)
}

/** Play the greeting sample for a voice (Account page). No speech fallback; errors are swallowed. */
export function playVoicePreview(voice: Voice): void {
  currentAudio?.pause()
  try {
    const audio = new Audio(`/audio/voice-preview/${voice}.mp3`)
    currentAudio = audio
    audio.play().catch(() => undefined)
  } catch {
    // ignore
  }
}
