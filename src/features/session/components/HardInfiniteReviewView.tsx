/**
 * Infinite Review in hard mode. PURE PRACTICE: it must not import anything that
 * saves reviews, logs or daily counters.
 */

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { playAnswerKana } from '@/features/cards/utils/speak'
import { t } from '@/lib/constants/strings'
import type { Card } from '@/types'
import { useLessonInProgressFlag } from '../hooks/useLessonInProgressFlag'
import { ratePractice, startPractice } from '../utils/hardReviewQueue'
import { HardReviewStage } from './HardReviewStage'
import { InfiniteReviewSummary } from './InfiniteReviewSummary'

const NO_SCORE = { hits: 0, misses: 0 }

export function HardInfiniteReviewView({ cards }: { cards: Card[] }) {
  useLessonInProgressFlag()
  const navigate = useNavigate()
  const [practice, setPractice] = useState(() => startPractice(cards))
  const [turn, setTurn] = useState(0)
  const [score, setScore] = useState(NO_SCORE)
  const [ended, setEnded] = useState(false)

  const current = practice.upcoming[0]

  function handleRate(correct: boolean) {
    const next = ratePractice(practice, correct)
    setPractice(next)
    setTurn((n) => n + 1)
    setScore((s) => (correct ? { ...s, hits: s.hits + 1 } : { ...s, misses: s.misses + 1 }))
    const entry = next.upcoming[0]
    if (entry.direction === 'sound-to-kana') playAnswerKana(entry.card.character, entry.card.romaji)
  }

  function handleExit() {
    if (score.hits + score.misses === 0) {
      navigate('/home')
      return
    }
    setEnded(true)
  }

  function handleAgain() {
    setPractice(startPractice(cards))
    setTurn((n) => n + 1)
    setScore(NO_SCORE)
    setEnded(false)
  }

  if (ended) return <InfiniteReviewSummary {...score} onAgain={handleAgain} />
  if (!current) return null

  return (
    <div className="flex h-dvh-safe w-full flex-col overflow-hidden">
      <div className="flex items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-1 tall:pb-2">
        <button
          type="button"
          onClick={handleExit}
          className="min-h-[44px] px-3 -ml-1 rounded-lg border border-border-strong bg-card text-sm font-semibold text-foreground transition-colors [@media(hover:hover)]:hover:bg-accent active:bg-accent cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          {t.common.exit}
        </button>
        <span
          role="img"
          aria-label={t.hardReview.scoreLabel(score.hits, score.misses)}
          data-testid="score"
          className="text-sm font-semibold text-foreground tabular-nums"
        >
          <span className="text-tone-good">✓ {score.hits}</span> ·{' '}
          <span className="text-tone-bad">✗ {score.misses}</span>
        </span>
      </div>
      <HardReviewStage
        entry={current}
        cardKey={`${current.card.id}-${turn}`}
        againNote={t.hardReview.againNoteInfinite}
        onRate={handleRate}
      />
    </div>
  )
}
