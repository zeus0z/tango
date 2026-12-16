/**
 * SessionSummary — Shown when the session queue empties.
 *
 * Displays: total reviewed, accuracy %, new cards learned, return home button.
 *
 * Celebration variants (docs/UI.md "Session-end celebrations"):
 *  - mode="learn" + learnedCharacters: the hiragana map where the new kana pop in
 *    (LearnCelebrationSummary).
 *  - mode="review": the 完了 hanko stamp (ReviewCelebrationSummary).
 *  - otherwise (e.g. a lesson that taught nothing new): the plain summary.
 */

import { motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { t } from '@/lib/constants/strings'
import { LearnCelebrationSummary } from './LearnCelebrationSummary'
import { ReviewCelebrationSummary } from './ReviewCelebrationSummary'
import { animatableCharacters, type SummaryStats } from '../utils/celebration'
import { ReturnHomeButton, StatsGrid } from './SummaryParts'

interface SessionSummaryProps extends SummaryStats {
  /** Which celebration to play. Omit for the plain summary. */
  mode?: 'learn' | 'review'
  /** Needed by the learn celebration to read the saved progress map. */
  userId?: string
  /** Learn only: characters introduced in the lesson (base + dakuten), in order. */
  learnedCharacters?: string[]
}

export function SessionSummary({
  totalReviewed,
  totalCorrect,
  newLearned,
  mode,
  userId,
  learnedCharacters,
}: SessionSummaryProps) {
  const navigate = useNavigate()
  const stats = { totalReviewed, totalCorrect, newLearned }

  if (mode === 'review') {
    return <ReviewCelebrationSummary {...stats} />
  }
  const animatable = animatableCharacters(learnedCharacters ?? [])
  if (mode === 'learn' && userId && animatable.length > 0) {
    return <LearnCelebrationSummary {...stats} userId={userId} learnedCharacters={animatable} />
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="flex flex-col items-center justify-center flex-1 gap-8 px-6 py-10"
    >
      {/* Header */}
      <div className="text-center">
        <p className="text-4xl mb-2">🎉</p>
        <h1 className="text-2xl font-bold text-foreground">{t.sessionSummary.title}</h1>
        <p className="text-sm text-muted-foreground mt-1">{t.sessionSummary.subtitle}</p>
      </div>

      {/* Stats grid */}
      <StatsGrid stats={stats} shown={() => true} instant />

      {/* Return home */}
      <ReturnHomeButton onClick={() => navigate('/home')} />
    </motion.div>
  )
}
