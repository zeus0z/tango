/**
 * LearnCelebrationSummary — end-of-lesson screen with the hiragana map (variant "1a").
 *
 * The kana learned in this lesson start grey on the map and pop one by one
 * (scale overshoot + glow + fill to their real status colour, sparkle burst +
 * ring), each with a rising xylophone ding (C D E G C ...). A closing chord
 * follows, then the summary text and CTA fade in.
 *
 * Timings are the approved mock's (mocks/session-end-animations.html, L1):
 * pop i at 350 ms + i * 270 ms, chord/reveal right after the last pop.
 *
 * - The map shows the progress AFTER the lesson was saved (the mastery query is
 *   refetched on mount; we wait for it, max 0.8 s; once ready it is latched, so a later
 *   background refetch never restarts or stalls the animation).
 * - Reduced motion: static end state + a short fade and one soft chord.
 * - Tapping anywhere while it plays skips to the end state and silences sound.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlphabetProgressMap } from '@/components/AlphabetProgressMap'
import { useCharacterMasteryMap } from '@/features/home/hooks/useHomeData'
import { t } from '@/lib/constants/strings'
import { tokenColor, type ParticleSystem } from '@/lib/particles'
import { playChord, playTileDing, stopSfx, unlockAudio } from '@/lib/sfx'
import { usePrefersReducedMotion } from '@/lib/useReducedMotion'
import type { MasteryState } from '@/types'
import { useTimeline } from '../hooks/useTimeline'
import { ParticleLayer } from './ParticleLayer'
import { animatableCharacters, popSchedule, type SummaryStats } from '../utils/celebration'
import { Reveal, ReturnHomeButton, SkipHint, StatsGrid } from './SummaryParts'

/** Max wait for the post-save mastery map before animating with what we have. */
const MAP_WAIT_MS = 800

const LEGEND: Array<{ key: MasteryState; cls: string }> = [
  { key: 'Unseen', cls: 'bg-status-unseen border border-border-strong/40' },
  { key: 'Learning', cls: 'bg-status-learning' },
  { key: 'Review', cls: 'bg-status-reviewing' },
  { key: 'Mastered', cls: 'bg-status-mastered' },
]

interface LearnCelebrationSummaryProps extends SummaryStats {
  userId: string
  /** Characters introduced in this lesson (base + dakuten), in lesson order. */
  learnedCharacters: string[]
}

export function LearnCelebrationSummary({
  userId,
  learnedCharacters,
  ...stats
}: LearnCelebrationSummaryProps) {
  const navigate = useNavigate()
  const reduced = usePrefersReducedMotion()
  const { at, clear } = useTimeline()
  const particles = useRef<ParticleSystem | null>(null)
  const mapRef = useRef<HTMLDivElement>(null)

  // Only kana that exist on the map can animate; keep lesson order, no duplicates.
  // (Keyed by content so a re-render with a new array never restarts the timeline.)
  const charsKey = learnedCharacters.join(',')
  const chars = useMemo(() => animatableCharacters(charsKey.split(',')), [charsKey])

  // Progress after the save: refetched on mount (the lesson invalidated it).
  const { data: masteryMap, isFetching } = useCharacterMasteryMap(userId)
  const [waitedTooLong, setWaitedTooLong] = useState(false)
  useEffect(() => {
    const id = window.setTimeout(() => setWaitedTooLong(true), MAP_WAIT_MS)
    return () => window.clearTimeout(id)
  }, [])
  // Latched: after the first post-mount fetch settles (or the wait runs out) we
  // never go back to "waiting", whatever isFetching does later.
  const [latched, setLatched] = useState(false)
  const settled = (!!masteryMap && !isFetching) || waitedTooLong
  if (settled && !latched) setLatched(true) // set-state-during-render latch
  const ready = latched || settled
  // The fetch failed / never arrived: skip the map animation, show the summary.
  // Latched too, when ready first becomes true: a map arriving after the cap must
  // not start the animation late (or steal the CTA focus).
  const [noMapDecision, setNoMapDecision] = useState<boolean | null>(null)
  if (ready && noMapDecision === null) setNoMapDecision(!masteryMap)
  const noMap = noMapDecision === true

  // --- animation state ------------------------------------------------------
  const [popped, setPopped] = useState(0) // how many tiles have popped
  const [pulse, setPulse] = useState(false)
  const [revealStep, setRevealStep] = useState(0) // 0 none, 1 head, 2 stats, 3 CTA
  const [finished, setFinished] = useState(false)
  const [skipped, setSkipped] = useState(false)
  const final = reduced || finished || noMap
  const running = ready && !final
  const ctaRef = useRef<HTMLButtonElement>(null)

  /** Status colour the tile ends on: its real state, 'Learning' when unknown/not saved yet. */
  const finalStatus = useCallback(
    (c: string): MasteryState => {
      const s = masteryMap?.[c]
      return s && s !== 'Unseen' ? s : 'Learning'
    },
    [masteryMap],
  )

  // Progress shown on the map: real data, with the lesson's kana grey until they pop.
  const shownProgress = useMemo(() => {
    const p: Record<string, MasteryState> = { ...(masteryMap ?? {}) }
    chars.forEach((c, i) => {
      p[c] = final || i < popped ? finalStatus(c) : 'Unseen'
    })
    return p
  }, [masteryMap, chars, popped, final, finalStatus])

  const tileEffects = useMemo(() => {
    if (final) return undefined
    const e: Record<string, 'pop' | 'pulse'> = {}
    chars.slice(0, popped).forEach((c) => {
      e[c] = pulse ? 'pulse' : 'pop'
    })
    return e
  }, [final, chars, popped, pulse])

  const tileCenter = useCallback((c: string) => {
    const el = mapRef.current?.querySelector<HTMLElement>(`[data-character="${c}"]`)
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  }, [])

  // --- the timeline ---------------------------------------------------------
  useEffect(() => {
    if (!ready || noMap) return

    // Bring the lesson's row into view if the map is taller than the screen.
    const first = chars[0]
      ? mapRef.current?.querySelector<HTMLElement>(`[data-character="${chars[0]}"]`)
      : null
    if (first && typeof first.scrollIntoView === 'function') {
      const r = first.getBoundingClientRect()
      if (r.top < 0 || r.bottom > window.innerHeight) {
        first.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' })
      }
    }

    if (reduced) {
      // Static end state (rendered by `final`) + one soft chord.
      at(0, () => playChord(0.5, 1.2))
      return clear
    }

    const { popAt, endAt } = popSchedule(chars.length)
    chars.forEach((c, i) => {
      at(popAt(i), () => {
        setPopped(i + 1)
        const center = tileCenter(c)
        if (center && particles.current) {
          particles.current.burst(center.x, center.y, 14, { speed: [60, 170], life: [0.45, 0.85] })
          particles.current.ring(center.x, center.y, tokenColor('brand-gradient-via'), 34, 0.4)
        }
        playTileDing(i)
      })
    })
    at(endAt, () => {
      playChord(1, 1.6)
      setPulse(true)
      setRevealStep(1)
    })
    at(endAt + 100, () => setRevealStep(2))
    at(endAt + 200, () => setRevealStep(3))
    at(endAt + 650, () => setFinished(true))
    return clear
  }, [ready, noMap, reduced, chars, at, clear, tileCenter])

  // End state reached (animation done, skipped, or reduced motion): focus the CTA.
  useEffect(() => {
    if (final && ready) ctaRef.current?.focus()
  }, [final, ready])

  const skip = useCallback(() => {
    unlockAudio()
    clear()
    stopSfx()
    particles.current?.clear()
    setSkipped(true)
    setFinished(true)
  }, [clear])

  const instant = reduced || skipped

  return (
    <div
      onClick={
        running
          ? (e) => {
              // The CTA (and any link) keeps its own behaviour.
              if (!(e.target as HTMLElement).closest('button, a')) skip()
            }
          : undefined
      }
      data-testid="learn-celebration"
      data-state={final ? 'final' : running ? 'playing' : 'waiting'}
      className="relative mx-auto flex min-h-svh w-full max-w-2xl flex-col items-center gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      {/* Hiragana map */}
      <section
        aria-labelledby="learn-summary-map-heading"
        className={`w-full ${noMap ? 'hidden' : ready ? (reduced ? 'animate-in fade-in duration-[450ms]' : '') : 'opacity-0'}`}
      >
        <h2
          id="learn-summary-map-heading"
          className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground"
        >
          {t.home.hiraganaProgress}
        </h2>
        <div ref={mapRef}>
          <AlphabetProgressMap progress={shownProgress} size="xs" tileEffects={tileEffects} />
        </div>
        <div className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1">
          {LEGEND.map(({ key, cls }) => (
            <div key={key} className="flex items-center gap-1.5">
              <span className={`h-3 w-3 rounded-sm ${cls}`} aria-hidden="true" />
              <span className="text-xs text-muted-foreground">{t.mastery[key]}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Summary text + CTA (revealed after the closing chord; the title shows while waiting) */}
      <div className="flex w-full flex-col items-center gap-3">
        {/* Single announcement: the waiting title is hidden from AT, only the final reveal is live. */}
        <div
          role="status"
          aria-live={ready ? 'polite' : 'off'}
          aria-hidden={ready ? undefined : true}
          className="text-center"
        >
          <Reveal show={final || revealStep >= 1 || !ready} instant={instant}>
            <h1 className="text-2xl font-bold text-foreground">{t.sessionSummary.title}</h1>
          </Reveal>
        </div>

        <StatsGrid compact stats={stats} shown={() => final || revealStep >= 2} instant={instant} />

        <div className="relative w-full">
          <Reveal show={final || revealStep >= 3} instant={instant} className="w-full">
            <ReturnHomeButton ref={ctaRef} onClick={() => navigate('/home')} />
          </Reveal>
          <SkipHint show={running && revealStep < 3} />
        </div>
      </div>

      <ParticleLayer systemRef={particles} />
    </div>
  )
}
