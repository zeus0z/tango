/**
 * ReviewCelebrationSummary — end-of-review screen with the hanko stamp (variant "2b").
 *
 * The "完了" (kanryou, done) stamp slams onto the summary: rustle as it lifts
 * (250 ms), thud + squash + screen shake + ink dust + ripple on impact (450 ms),
 * then title, stats and CTA reveal in order; ~1.75 s in total. Timings are the
 * approved mock's (mocks/session-end-animations.html, R2).
 *
 * 完了 is not hiragana, so the stamp carries the pt-BR translation
 * ("Concluído") as its accessible name.
 *
 * - Reduced motion: static end state + a short fade and one soft chord.
 * - Tapping anywhere while it plays skips to the end state and silences sound.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { t } from '@/lib/constants/strings'
import { tokenColor, type ParticleSystem } from '@/lib/particles'
import { playChord, playRustle, playThud, stopSfx, unlockAudio } from '@/lib/sfx'
import { usePrefersReducedMotion } from '@/lib/useReducedMotion'
import { useTimeline } from '../hooks/useTimeline'
import { ParticleLayer } from './ParticleLayer'
import type { SummaryStats } from '../utils/celebration'
import { Reveal, ReturnHomeButton, SkipHint, StatsGrid } from './SummaryParts'

/** Steps of the timeline (what has happened so far). */
const STEP = { idle: 0, fall: 1, impact: 2, head: 3, stat0: 4, stat1: 5, stat2: 6, cta: 7 } as const

/** Rough ink edges for the stamp (static SVG filter, applied once — not animated). */
function RoughFilter() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
      <filter id="hanko-rough" x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="4" result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale="3.5" result="d" />
        <feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="1" seed="9" result="n2" />
        <feColorMatrix
          in="n2"
          type="matrix"
          values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  9 0 0 0 -3.1"
          result="m"
        />
        <feComposite in="d" in2="m" operator="in" />
      </filter>
    </svg>
  )
}

export function ReviewCelebrationSummary(stats: SummaryStats) {
  const navigate = useNavigate()
  const reduced = usePrefersReducedMotion()
  const { at, clear } = useTimeline()
  const particles = useRef<ParticleSystem | null>(null)
  const stampRef = useRef<HTMLDivElement>(null)
  const ctaRef = useRef<HTMLButtonElement>(null)

  const [step, setStep] = useState<number>(STEP.idle)
  const [finished, setFinished] = useState(false)
  const [skipped, setSkipped] = useState(false)
  const final = reduced || finished
  const running = !final
  const animating = !reduced && !skipped

  useEffect(() => {
    if (reduced) {
      at(0, () => playChord(0.5, 1.2))
      return clear
    }

    at(250, () => {
      playRustle()
      setStep(STEP.fall)
    })
    at(450, () => {
      playThud()
      setStep(STEP.impact)
      const r = stampRef.current?.getBoundingClientRect()
      if (r && particles.current) {
        const x = r.left + r.width / 2
        const y = r.top + r.height / 2
        const ink = tokenColor('danger')
        particles.current.ring(x, y, ink, 110, 0.5)
        particles.current.burst(x, y, 18, {
          speed: [60, 200],
          life: [0.5, 0.9],
          gravity: 120,
          shapes: ['circle'],
          size: [1.5, 3.5],
          colors: [ink, tokenColor('muted-foreground'), tokenColor('border-strong')],
        })
      }
    })
    at(640, () => setStep(STEP.head))
    at(840, () => setStep(STEP.stat0))
    at(930, () => setStep(STEP.stat1))
    at(1020, () => setStep(STEP.stat2))
    at(1250, () => setStep(STEP.cta))
    at(1750, () => setFinished(true))
    return clear
  }, [reduced, at, clear])

  // End state reached (animation done, skipped, or reduced motion): focus the CTA.
  useEffect(() => {
    if (final) ctaRef.current?.focus()
  }, [final])

  const skip = useCallback(() => {
    unlockAudio()
    clear()
    stopSfx()
    particles.current?.clear()
    setSkipped(true)
    setFinished(true)
  }, [clear])

  const stampVisible = final || step >= STEP.fall

  return (
    <>
      <div
        onClick={running ? (e) => { if (!(e.target as HTMLElement).closest('button, a')) skip() } : undefined}
        data-testid="review-celebration"
        data-state={final ? 'final' : 'playing'}
        className={`flex min-h-svh flex-col items-center justify-center gap-8 overflow-x-hidden px-6 py-10 ${
          reduced ? 'animate-in fade-in duration-[450ms]' : ''
        } ${animating && step >= STEP.impact ? 'animate-screen-shake' : ''}`}
      >
        <RoughFilter />

        {/* Hanko stamp: 完了 = "done". Accessible name is its translation. */}
        <div
          ref={stampRef}
          role="img"
          aria-label={t.sessionSummary.stampLabel}
          data-testid="hanko-stamp"
          style={{ opacity: stampVisible ? 1 : 0, transform: 'rotate(-7deg)' }}
          className={`relative h-32 w-32 ${animating && step >= STEP.fall ? 'animate-stamp-fall' : ''}`}
        >
          <div
            aria-hidden="true"
            lang="ja"
            style={{
              filter: 'url(#hanko-rough)',
              fontFamily: '"Noto Serif JP", "Hiragino Mincho ProN", "Yu Mincho", serif',
            }}
            className={`absolute inset-0 flex flex-col items-center justify-center rounded-[18px] border-[6px] border-danger bg-danger/[0.07] text-5xl font-black leading-none text-danger after:absolute after:inset-[5px] after:rounded-[11px] after:border-2 after:border-danger after:content-[''] ${
              animating && step >= STEP.impact ? 'animate-stamp-squash' : ''
            }`}
          >
            <span>完</span>
            <span>了</span>
          </div>
        </div>

        <div role="status" aria-live="polite" className="text-center">
          <Reveal show={final || step >= STEP.head} instant={!animating}>
            <h1 className="text-2xl font-bold text-foreground">{t.sessionSummary.title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{t.sessionSummary.subtitle}</p>
          </Reveal>
        </div>

        <StatsGrid
          stats={stats}
          shown={(i) => final || step >= STEP.stat0 + i}
          instant={!animating}
        />

        <div className="relative w-full">
          <Reveal show={final || step >= STEP.cta} instant={!animating} className="w-full">
            <ReturnHomeButton ref={ctaRef} onClick={() => navigate('/home')} />
          </Reveal>
          <SkipHint show={running && step < STEP.cta} />
        </div>
      </div>

      <ParticleLayer systemRef={particles} />
    </>
  )
}
