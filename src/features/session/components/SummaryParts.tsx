/**
 * Shared building blocks of the session summary screens (plain, learn
 * celebration, review celebration).
 */

import type { ReactNode, Ref } from 'react'
import { motion } from 'framer-motion'
import { t } from '@/lib/constants/strings'
import { accuracyOf, type SummaryStats } from '../utils/celebration'

// ---------------------------------------------------------------------------
// Reveal — the summary's fade-in (0.3 s, y 16 -> 0). Hidden content is inert so
// it cannot be tapped or focused before it appears.
// ---------------------------------------------------------------------------

interface RevealProps {
  show: boolean
  /** Jump straight to the end state (tap-to-skip / reduced motion). */
  instant?: boolean
  className?: string
  children: ReactNode
}

export function Reveal({ show, instant = false, className, children }: RevealProps) {
  return (
    <motion.div
      initial={false}
      animate={show ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
      transition={{ duration: instant ? 0 : 0.3, ease: 'easeOut' }}
      className={className}
      data-revealed={show}
      // `inert` keeps the not-yet-visible content out of the tab order / taps.
      inert={!show}
    >
      {children}
    </motion.div>
  )
}

// ---------------------------------------------------------------------------
// Stat card + grid
// ---------------------------------------------------------------------------

interface StatCardProps {
  label: string
  value: string
  highlight?: boolean
  /** Smaller card for screens that must fit a phone without scrolling. */
  compact?: boolean
}

export function StatCard({ label, value, highlight = false, compact = false }: StatCardProps) {
  return (
    <div
      className={`flex h-full flex-col items-center justify-center rounded-2xl bg-card-bg px-2 shadow-sm ${
        compact ? 'py-2' : 'py-4'
      }`}
    >
      <span
        className={`font-bold ${compact ? 'text-xl' : 'text-2xl'} ${highlight ? 'text-primary' : 'text-foreground'}`}
      >
        {value}
      </span>
      <span className={`text-xs text-muted-foreground ${compact ? 'mt-0' : 'mt-1'}`}>{label}</span>
    </div>
  )
}

/** The three stat cards. `shown(i)` says whether card i is revealed yet. */
export function StatsGrid({
  stats,
  shown,
  instant,
  compact = false,
}: {
  stats: SummaryStats
  shown: (index: number) => boolean
  instant?: boolean
  compact?: boolean
}) {
  const accuracy = accuracyOf(stats)
  return (
    <div className={`w-full grid grid-cols-3 ${compact ? 'gap-2' : 'gap-3'}`}>
      <Reveal show={shown(0)} instant={instant}>
        <StatCard compact={compact} label={t.sessionSummary.reviewed} value={String(stats.totalReviewed)} />
      </Reveal>
      <Reveal show={shown(1)} instant={instant}>
        <StatCard
          compact={compact}
          label={t.sessionSummary.accuracy}
          value={`${accuracy}%`}
          highlight={accuracy >= 80}
        />
      </Reveal>
      <Reveal show={shown(2)} instant={instant}>
        <StatCard compact={compact} label={t.sessionSummary.learned} value={String(stats.newLearned)} />
      </Reveal>
    </div>
  )
}

export function ReturnHomeButton({
  onClick,
  ref,
}: {
  onClick: () => void
  ref?: Ref<HTMLButtonElement>
}) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      className="w-full min-h-[56px] rounded-2xl bg-primary text-primary-foreground font-bold text-base active:scale-95 transition-transform duration-75 shadow-sm"
    >
      {t.sessionSummary.returnHome}
    </button>
  )
}

/**
 * "Toque para pular" hint, shown while a celebration plays. It is absolutely
 * centred inside its (relative) parent, which is the slot the CTA will occupy,
 * so it never overlaps the CTA (the CTA is hidden while the hint shows) and
 * never covers anything on short screens.
 */
export function SkipHint({ show }: { show: boolean }) {
  if (!show) return null
  return (
    <p
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-muted-foreground opacity-80"
    >
      {t.sessionSummary.tapToSkip}
    </p>
  )
}
