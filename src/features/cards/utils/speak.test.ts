import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { playAnswerKana, playKana, playVoicePreview, stopKana } from './speak'
import { useAppStore } from '@/lib/store'
import { HIRAGANA } from '@/lib/constants/hiragana'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import kanaSounds from '../../../../scripts/kana-sounds.json'

class FakeAudio {
  src: string
  play = vi.fn().mockResolvedValue(undefined)
  pause = vi.fn()
  addEventListener = vi.fn()
  constructor(src: string) {
    this.src = src
  }
}

describe('playKana', () => {
  let instances: FakeAudio[]

  beforeEach(() => {
    instances = []
    vi.stubGlobal(
      'Audio',
      vi.fn().mockImplementation(function (src: string) {
        const instance = new FakeAudio(src)
        instances.push(instance)
        return instance
      }),
    )
    vi.stubGlobal('speechSynthesis', { cancel: vi.fn(), speak: vi.fn() })
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      vi.fn().mockImplementation(function (text: string) {
        return { text, lang: '', rate: 1 }
      }),
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    useAppStore.setState({ voice: 'male', sfxEnabled: initialSfxEnabled })
  })

  const initialSfxEnabled = useAppStore.getState().sfxEnabled

  it('playAnswerKana plays the clip when sounds are on', () => {
    useAppStore.setState({ sfxEnabled: true })
    playAnswerKana('か', 'ka')
    expect(instances[0].src).toBe('/audio/kana/male/ka.mp3')
    expect(instances[0].play).toHaveBeenCalled()
  })

  it('playAnswerKana is silent when sounds are off, while playKana still plays', () => {
    useAppStore.setState({ sfxEnabled: false })
    playAnswerKana('か', 'ka')
    expect(instances).toHaveLength(0)
    expect(window.speechSynthesis.speak).not.toHaveBeenCalled()

    playKana('か', 'ka')
    expect(instances[0].play).toHaveBeenCalled()
  })

  it('plays the female folder when the female voice is selected', () => {
    useAppStore.setState({ voice: 'female' })
    playKana('か', 'ka')
    expect(instances[0].src).toBe('/audio/kana/female/ka.mp3')
  })

  it('plays the voice preview and stops the current clip first', () => {
    playKana('か', 'ka')
    playVoicePreview('female')
    expect(instances[0].pause).toHaveBeenCalled()
    expect(instances[1].src).toBe('/audio/voice-preview/female.mp3')
    expect(window.speechSynthesis.speak).not.toHaveBeenCalled()
  })

  it('swallows preview playback errors', async () => {
    vi.stubGlobal(
      'Audio',
      vi.fn().mockImplementation(function (src: string) {
        const i = new FakeAudio(src)
        i.play = vi.fn().mockRejectedValue(new Error('blocked'))
        return i
      }),
    )
    expect(() => playVoicePreview('male')).not.toThrow()
    await new Promise((r) => setTimeout(r, 0))
    const AudioMock = window.Audio as unknown as { mock: { results: { value: FakeAudio }[] } }
    expect(AudioMock.mock.results).toHaveLength(1)
    expect(AudioMock.mock.results[0].value.play).toHaveBeenCalled()
    expect(window.speechSynthesis.speak).not.toHaveBeenCalled()
  })

  it('ignores a late error event from a replaced clip', () => {
    playKana('か', 'ka')
    playVoicePreview('male')
    const errorHandler = instances[0].addEventListener.mock.calls.find(([e]) => e === 'error')?.[1]
    errorHandler()
    expect(window.speechSynthesis.speak).not.toHaveBeenCalled()
  })

  it('ignores a late play() rejection from a replaced clip', async () => {
    let rejectFirst: (e: unknown) => void = () => undefined
    vi.stubGlobal(
      'Audio',
      vi.fn().mockImplementation(function (src: string) {
        const i = new FakeAudio(src)
        if (instances.length === 0) {
          i.play = vi.fn().mockReturnValue(new Promise((_, rej) => (rejectFirst = rej)))
        }
        instances.push(i)
        return i
      }),
    )
    playKana('か', 'ka')
    playKana('き', 'ki')
    rejectFirst(new Error('late'))
    await new Promise((r) => setTimeout(r, 0))
    expect(window.speechSynthesis.speak).not.toHaveBeenCalled()
  })

  it('does not fall back on an AbortError from the current clip', async () => {
    vi.stubGlobal(
      'Audio',
      vi.fn().mockImplementation(function (src: string) {
        const i = new FakeAudio(src)
        i.play = vi.fn().mockRejectedValue(new DOMException('aborted', 'AbortError'))
        return i
      }),
    )
    playKana('か', 'ka')
    await new Promise((r) => setTimeout(r, 0))
    expect(window.speechSynthesis.speak).not.toHaveBeenCalled()
  })

  it('plays the mp3 keyed by romaji', () => {
    playKana('か', 'ka')
    expect(instances).toHaveLength(1)
    expect(instances[0].src).toBe('/audio/kana/male/ka.mp3')
    expect(instances[0].play).toHaveBeenCalled()
  })

  it('pauses the in-flight clip before playing the next one', () => {
    playKana('か', 'ka')
    playKana('き', 'ki')
    expect(instances[0].pause).toHaveBeenCalled()
    expect(instances[1].src).toBe('/audio/kana/male/ki.mp3')
  })

  it('falls back to speechSynthesis when play() rejects', async () => {
    instances = []
    vi.stubGlobal(
      'Audio',
      vi.fn().mockImplementation(function (src: string) {
        const instance = new FakeAudio(src)
        instance.play = vi.fn().mockRejectedValue(new Error('blocked'))
        instances.push(instance)
        return instance
      }),
    )

    playKana('か', 'ka')
    await vi.waitFor(() => {
      expect(window.speechSynthesis.speak).toHaveBeenCalled()
    })
    expect(window.SpeechSynthesisUtterance).toHaveBeenCalledWith('か')
  })

  function rejectPlayWith(err: unknown) {
    vi.stubGlobal(
      'Audio',
      vi.fn().mockImplementation(function (src: string) {
        const i = new FakeAudio(src)
        i.play = vi.fn().mockRejectedValue(err)
        instances.push(i)
        return i
      }),
    )
  }

  /** Play a clip and fail it, so the speech fallback is speaking. */
  function playWithFallback() {
    playKana('か', 'ka')
    instances[0].addEventListener.mock.calls.find(([e]) => e === 'error')?.[1]()
    expect(window.speechSynthesis.speak).toHaveBeenCalledTimes(1)
    // The fallback itself cancels before speaking; only count what comes after.
    vi.mocked(window.speechSynthesis.cancel).mockClear()
  }

  it('stopKana pauses the clip and cancels the speech fallback', () => {
    playWithFallback()
    stopKana()
    expect(instances[0].pause).toHaveBeenCalled()
    expect(window.speechSynthesis.cancel).toHaveBeenCalled()
  })

  it('the next clip cancels the speech fallback', () => {
    playWithFallback()
    playKana('き', 'ki')
    expect(window.speechSynthesis.cancel).toHaveBeenCalled()
  })

  it('stopKana ignores late events of the stopped clip', () => {
    playKana('か', 'ka')
    stopKana()
    instances[0].addEventListener.mock.calls.find(([e]) => e === 'error')?.[1]()
    expect(window.speechSynthesis.speak).not.toHaveBeenCalled()
  })

  it('an automatic clip blocked by autoplay stays silent', async () => {
    useAppStore.setState({ sfxEnabled: true })
    rejectPlayWith(new DOMException('blocked', 'NotAllowedError'))
    playAnswerKana('か', 'ka')
    await new Promise((r) => setTimeout(r, 0))
    expect(window.speechSynthesis.speak).not.toHaveBeenCalled()
  })

  it('a tapped speaker still falls back when play() is not allowed', async () => {
    rejectPlayWith(new DOMException('blocked', 'NotAllowedError'))
    playKana('か', 'ka')
    await vi.waitFor(() => expect(window.speechSynthesis.speak).toHaveBeenCalled())
  })

  it('falls back to speechSynthesis on an audio error event', () => {
    playKana('か', 'ka')
    const errorHandler = instances[0].addEventListener.mock.calls.find(([event]) => event === 'error')?.[1]
    expect(errorHandler).toBeDefined()

    errorHandler()

    expect(window.speechSynthesis.speak).toHaveBeenCalled()
    expect(window.SpeechSynthesisUtterance).toHaveBeenCalledWith('か')
  })
})

describe('kana audio manifest coverage', () => {
  it('has a static clip for every seeded hiragana romaji', () => {
    const manifestIds = new Set((kanaSounds as { id: string }[]).map((s) => s.id))
    const missing = HIRAGANA.filter((h) => !manifestIds.has(h.romaji)).map((h) => h.romaji)
    expect(missing).toEqual([])
  })
})

describe('kana audio assets on disk', () => {
  const audioRoot = join(process.cwd(), 'public', 'audio')
  const ids = (kanaSounds as { id: string }[]).map((s) => s.id)

  it.each(['male', 'female'])('has a clip for every manifest id (%s)', (voice) => {
    const missing = ids.filter((id) => !existsSync(join(audioRoot, 'kana', voice, `${id}.mp3`)))
    expect(missing).toEqual([])
  })

  it('has both voice preview files', () => {
    expect(existsSync(join(audioRoot, 'voice-preview', 'male.mp3'))).toBe(true)
    expect(existsSync(join(audioRoot, 'voice-preview', 'female.mp3'))).toBe(true)
  })
})
