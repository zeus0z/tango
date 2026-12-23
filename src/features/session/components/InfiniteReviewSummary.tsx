/** End screen of a hard-mode Infinite Review ("Prática encerrada"). */

import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { t } from '@/lib/constants/strings'
import { accuracyOf } from '../utils/celebration'
import { ReturnHomeButton, StatCard } from './SummaryParts'

interface InfiniteReviewSummaryProps {
  hits: number
  misses: number
  onAgain: () => void
}

function Score({ value, label, tone }: { value: string; label: string; tone: string }) {
  return (
    <div className="text-center">
      <p className={`text-5xl font-bold tabular-nums ${tone}`}>{value}</p>
      <p className="mt-2 text-sm text-muted-foreground">{label}</p>
    </div>
  )
}

export function InfiniteReviewSummary({ hits, misses, onAgain }: InfiniteReviewSummaryProps) {
  const navigate = useNavigate()
  const homeRef = useRef<HTMLButtonElement>(null)
  const total = hits + misses
  const accuracy = accuracyOf({ totalReviewed: total, totalCorrect: hits, newLearned: 0 })

  useEffect(() => {
    homeRef.current?.focus()
  }, [])

  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-8 px-6 py-10">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-foreground">{t.hardReview.endTitle}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t.hardReview.endSubtitle}</p>
      </div>

      <div
        data-testid="final-score"
        className="flex items-center justify-center gap-8 w-full rounded-3xl shadow-md border-2 border-border-strong bg-card-bg py-8"
      >
        <Score value={`✓ ${hits}`} label={t.hardReview.hits} tone="text-tone-good" />
        <div className="h-16 w-px bg-border-strong/50" />
        <Score value={`✗ ${misses}`} label={t.hardReview.misses} tone="text-tone-bad" />
      </div>

      <div className="w-full grid grid-cols-2 gap-3">
        <StatCard label={t.sessionSummary.reviewed} value={String(total)} />
        <StatCard label={t.sessionSummary.accuracy} value={`${accuracy}%`} highlight={accuracy >= 80} />
      </div>

      <div className="w-full flex flex-col gap-3">
        <ReturnHomeButton ref={homeRef} onClick={() => navigate('/home')} />
        <button
          type="button"
          onClick={onAgain}
          className="w-full min-h-[48px] rounded-2xl border border-border-strong bg-card text-base font-medium hover:bg-accent cursor-pointer"
        >
          {t.hardReview.again}
        </button>
      </div>
    </div>
  )
}
