import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

/** Minimal AudioContext fake that records the nodes created. */
function installFakeAudio(state: AudioContextState = 'running') {
  const created = { osc: 0, noise: 0, resume: 0 }
  const param = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
    setTargetAtTime: vi.fn(),
  })
  const node = () => ({ connect: vi.fn((n: unknown) => n), disconnect: vi.fn() })
  class FakeCtx {
    state = state
    currentTime = 0
    sampleRate = 8000
    destination = {}
    createGain() {
      return { ...node(), gain: param() }
    }
    createOscillator() {
      created.osc++
      return { ...node(), frequency: param(), type: 'sine', start: vi.fn(), stop: vi.fn() }
    }
    createBiquadFilter() {
      return { ...node(), frequency: param(), Q: param(), type: 'lowpass' }
    }
    createBufferSource() {
      created.noise++
      return { ...node(), buffer: null, start: vi.fn(), stop: vi.fn() }
    }
    createBuffer(_c: number, n: number) {
      return { getChannelData: () => new Float32Array(n) }
    }
    resume() {
      created.resume++
      return Promise.resolve()
    }
  }
  vi.stubGlobal('AudioContext', FakeCtx)
  return created
}

async function loadSfx() {
  vi.resetModules()
  return import('./sfx')
}

beforeEach(() => {
  localStorage.clear()
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('sfx', () => {
  it('rising pentatonic scale C D E G C, continuing for longer lessons', async () => {
    const { noteFrequency } = await loadSfx()
    const f = [0, 1, 2, 3, 4].map(noteFrequency)
    expect(f.map((x) => Math.round(x * 100) / 100)).toEqual([523.25, 587.33, 659.25, 783.99, 1046.5])
    expect(noteFrequency(5)).toBeGreaterThan(noteFrequency(4))
    expect(noteFrequency(6)).toBeGreaterThan(noteFrequency(5))
    // clamped at the top of the scale
    expect(noteFrequency(40)).toBe(noteFrequency(8))
  })

  it('fails silently without any AudioContext', async () => {
    vi.stubGlobal('AudioContext', undefined)
    const sfx = await loadSfx()
    expect(() => {
      sfx.unlockAudio()
      sfx.playTileDing(0)
      sfx.playChord()
      sfx.playThud()
      sfx.playRustle()
      sfx.stopSfx()
    }).not.toThrow()
  })

  it('creates the context lazily, only on unlockAudio', async () => {
    const created = installFakeAudio('suspended')
    const sfx = await loadSfx()
    sfx.playTileDing(0)
    expect(created.osc).toBe(0) // nothing yet: no context, no gesture
    sfx.unlockAudio()
    expect(created.resume).toBe(1)
  })

  it('unlockAudio returns the resume promise and also resumes an "interrupted" context', async () => {
    const created = installFakeAudio('interrupted' as AudioContextState)
    const sfx = await loadSfx()
    const p = sfx.unlockAudio()
    expect(p).toBeInstanceOf(Promise)
    await p
    expect(created.resume).toBe(1)
  })

  it('plays nothing while the context is suspended (autoplay blocked)', async () => {
    const created = installFakeAudio('suspended')
    const sfx = await loadSfx()
    sfx.unlockAudio()
    sfx.playTileDing(0)
    expect(created.osc).toBe(0)
  })

  it('synthesizes dings, chord, rustle and thud once unlocked', async () => {
    const created = installFakeAudio('running')
    const sfx = await loadSfx()
    sfx.unlockAudio()
    sfx.playTileDing(0)
    expect(created.osc).toBe(3) // fundamental + two partials
    expect(created.noise).toBe(1) // mallet click
    sfx.playChord()
    expect(created.osc).toBe(3 + CHORD_OSCS)
    sfx.playRustle()
    sfx.playThud()
    expect(created.noise).toBeGreaterThan(1)
    expect(() => sfx.stopSfx()).not.toThrow()
  })

  it('is silent when the "Sons" setting is off, and persists the setting', async () => {
    const created = installFakeAudio('running')
    const sfx = await loadSfx()
    expect(sfx.getPersistedSfxEnabled()).toBe(true) // default on
    sfx.unlockAudio()
    sfx.persistSfxEnabled(false)
    expect(localStorage.getItem(sfx.SFX_STORAGE_KEY)).toBe('off')
    expect(sfx.getPersistedSfxEnabled()).toBe(false)
    sfx.playTileDing(0)
    sfx.playChord()
    expect(created.osc).toBe(0)

    sfx.persistSfxEnabled(true)
    sfx.playTileDing(0)
    expect(created.osc).toBe(3)
  })
})

const CHORD_OSCS = 8 // 4 chord notes x (note + octave partial)
