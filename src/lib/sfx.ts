/**
 * sfx.ts — tiny Web Audio synthesizer for the session-end celebrations.
 *
 * No audio files, no network: every sound is built from oscillators and
 * filtered noise with short envelopes (ported 1:1 from
 * mocks/session-end-animations.html).
 *
 *  - The AudioContext is created lazily by `unlockAudio()`, which the session
 *    calls from the user's taps (autoplay policy). Nothing is created at import.
 *  - Every function fails silently: no AudioContext, blocked/suspended context,
 *    hidden document, or the "Sons" setting off => the call is a no-op.
 *  - `stopSfx()` fades the current sound group out (used by tap-to-skip).
 *
 * The on/off preference is persisted to localStorage (same pattern as the theme
 * and font pickers) and mirrored in the Zustand store for the Account page.
 */

import { useAppStore } from './store'
import { writePersistedSfxEnabled } from './sfxSetting'

// ---------------------------------------------------------------------------
// Setting (persisted)
// ---------------------------------------------------------------------------

export { SFX_STORAGE_KEY, getPersistedSfxEnabled } from './sfxSetting'

/** Persist the preference and apply it immediately (the store is the single source of truth). */
export function persistSfxEnabled(value: boolean): void {
  writePersistedSfxEnabled(value)
  useAppStore.getState().setSfxEnabled(value)
}

export function isSfxEnabled(): boolean {
  return useAppStore.getState().sfxEnabled
}

// ---------------------------------------------------------------------------
// Musical constants
// ---------------------------------------------------------------------------

const C5 = 523.25
/** Pentatonic degrees (semitones) — C D E G, then the next octave. */
const PENTATONIC = [0, 2, 4, 7]
/** Highest ding index (C7); longer lessons repeat the top note. */
const MAX_NOTE_INDEX = 8

/** Frequency of the i-th ding: C5 D5 E5 G5 C6 D6 E6 G6 C7 (clamped). */
export function noteFrequency(index: number): number {
  const i = Math.max(0, Math.min(MAX_NOTE_INDEX, Math.floor(index)))
  const semitones = Math.floor(i / 4) * 12 + PENTATONIC[i % 4]
  return C5 * Math.pow(2, semitones / 12)
}

/** C major + octave (closing chord). */
export const CHORD = [523.25, 659.25, 783.99, 1046.5]

// ---------------------------------------------------------------------------
// Audio graph
// ---------------------------------------------------------------------------

let ctx: AudioContext | null = null
let noiseBuffer: AudioBuffer | null = null
let master: GainNode | null = null

/**
 * Create (once) and resume the AudioContext. Call from a user gesture.
 * Never throws; the returned promise resolves once the context has resumed
 * (iOS Safari only plays sounds started after that).
 */
export function unlockAudio(): Promise<void> {
  try {
    if (typeof window === 'undefined') return Promise.resolve()
    if (!ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctor) return Promise.resolve()
      ctx = new Ctor()
    }
    // 'interrupted' is iOS Safari's state after a call / tab switch.
    if (ctx.state !== 'running') return ctx.resume().catch(() => undefined)
  } catch {
    // Audio not allowed — stay silent.
  }
  return Promise.resolve()
}

/** The master gain of the current sound group, or null when we must stay silent. */
function out(): { c: AudioContext; m: GainNode } | null {
  try {
    if (!isSfxEnabled() || !ctx || ctx.state !== 'running') return null
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return null
    if (!master) {
      master = ctx.createGain()
      master.gain.value = 0.6
      master.connect(ctx.destination)
    }
    return { c: ctx, m: master }
  } catch {
    return null
  }
}

interface ToneOptions {
  type?: OscillatorType
  peak?: number
  a?: number
  d?: number
  at?: number
  f2?: number
}

function tone(freq: number, o: ToneOptions = {}): void {
  const dest = out()
  if (!dest) return
  try {
    const { c, m } = dest
    const { type = 'sine', peak = 0.4, a = 0.004, d = 0.5, at = 0, f2 } = o
    const t0 = c.currentTime + at
    const osc = c.createOscillator()
    const g = c.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t0)
    if (f2) osc.frequency.exponentialRampToValueAtTime(f2, t0 + a + d)
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.exponentialRampToValueAtTime(peak, t0 + a)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d)
    osc.connect(g).connect(m)
    osc.start(t0)
    osc.stop(t0 + a + d + 0.05)
  } catch {
    // ignore
  }
}

interface NoiseOptions {
  dur?: number
  type?: BiquadFilterType
  f0?: number
  f1?: number
  q?: number
  peak?: number
  a?: number
  at?: number
}

function noise(o: NoiseOptions = {}): void {
  const dest = out()
  if (!dest) return
  try {
    const { c, m } = dest
    const { dur = 0.3, type = 'bandpass', f0 = 1000, f1, q = 1, peak = 0.3, a = 0.01, at = 0 } = o
    if (!noiseBuffer) {
      const n = c.sampleRate * 2
      noiseBuffer = c.createBuffer(1, n, c.sampleRate)
      const data = noiseBuffer.getChannelData(0)
      for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1
    }
    const t0 = c.currentTime + at
    const src = c.createBufferSource()
    src.buffer = noiseBuffer
    const filter = c.createBiquadFilter()
    filter.type = type
    filter.Q.value = q
    filter.frequency.setValueAtTime(f0, t0)
    if (f1) filter.frequency.exponentialRampToValueAtTime(f1, t0 + dur)
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.exponentialRampToValueAtTime(peak, t0 + a)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    src.connect(filter).connect(g).connect(m)
    src.start(t0, Math.random() * 1.5)
    src.stop(t0 + dur + 0.05)
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// Public sounds
// ---------------------------------------------------------------------------

/** Xylophone-like ding at `freq` (marimba-ish partials). */
export function playDing(freq: number, volume = 1): void {
  tone(freq, { peak: 0.42 * volume, d: 0.75 })
  tone(freq * 4, { peak: 0.1 * volume, d: 0.16 })
  tone(freq * 2, { peak: 0.09 * volume, d: 0.3 })
}

/** The i-th ding of the rising scale, with a tiny mallet click (tile pop). */
export function playTileDing(index: number): void {
  playDing(noteFrequency(index))
  noise({ dur: 0.05, type: 'highpass', f0: 2500, peak: 0.12, a: 0.002 })
}

/** Closing chord (C major + octave), lightly arpeggiated. */
export function playChord(volume = 1, duration = 1.4): void {
  CHORD.forEach((f, i) => {
    tone(f, { type: 'triangle', peak: 0.2 * volume, a: 0.02, d: duration, at: i * 0.045 })
    tone(f * 2, { peak: 0.04 * volume, d: duration * 0.5, at: i * 0.045 })
  })
}

/** Paper rustle (stamp being lifted/dropped). */
export function playRustle(): void {
  noise({ dur: 0.2, type: 'bandpass', f0: 900, f1: 250, q: 0.8, peak: 0.14, a: 0.08 })
}

/** Soft low thud of the hanko hitting the page. */
export function playThud(): void {
  tone(150, { f2: 42, peak: 0.95, a: 0.003, d: 0.3 })
  noise({ dur: 0.09, type: 'lowpass', f0: 700, f1: 200, peak: 0.5, a: 0.002 })
  noise({ dur: 0.28, type: 'highpass', f0: 3200, peak: 0.07, a: 0.01, at: 0.03 })
}

/** Fade out whatever is playing (tap-to-skip). The next sound starts clean. */
export function stopSfx(): void {
  const m = master
  if (!m || !ctx) return
  master = null
  try {
    const t = ctx.currentTime
    m.gain.cancelScheduledValues(t)
    m.gain.setTargetAtTime(0, t, 0.015)
    setTimeout(() => {
      try {
        m.disconnect()
      } catch {
        // already gone
      }
    }, 300)
  } catch {
    // ignore
  }
}
