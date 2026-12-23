/** Review All in hard mode: flip cards, rated Errei (Again) or Acertei (Good). */

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { playAnswerKana } from '@/features/cards/utils/speak'
import { unlockAudio } from '@/lib/sfx'
import { useAppStore } from '@/lib/store'
import { t } from '@/lib/constants/strings'
import type { Card } from '@/types'
import { useLessonInProgressFlag } from '../hooks/useLessonInProgressFlag'
import type { SummaryStats } from '../utils/celebration'
import { buildEntries, requeueToEnd } from '../utils/hardReviewQueue'
import { saveReview } from '../utils/reviewSaves'
import { HardReviewStage } from './HardReviewStage'
import { SessionProgress } from './SessionProgress'
import { SessionSummary } from './SessionSummary'

interface HardReviewSessionViewProps {
  initialQueue: Card[]
  userId: string
  newCardIds: Set<string>
}

export function HardReviewSessionView({ initialQueue, userId, newCardIds }: HardReviewSessionViewProps) {
  const navigate = useNavigate()
  useLessonInProgressFlag()
  const incrementReviewed = useAppStore((s) => s.incrementReviewed)
  const incrementLearned = useAppStore((s) => s.incrementLearned)
  const [queue, setQueue] = useState(() => buildEntries(initialQueue))
  const [index, setIndex] = useState(0)
  const [requeues, setRequeues] = useState(0)
  const [stats, setStats] = useState<SummaryStats>({ totalReviewed: 0, totalCorrect: 0, newLearned: 0 })

  const current = queue[index]
  if (!current) return <SessionSummary mode="review" {...stats} />

  function handleRate(correct: boolean) {
    unlockAudio() // the last rating tap starts the audio context for the stamp sounds
    const { id } = current.card
    saveReview(userId, id, correct ? 'Good' : 'Again').catch((err: unknown) => {
      console.error('Failed to persist review:', err)
      toast.error(t.session.couldNotSaveReview)
    })

    const isNew = correct && newCardIds.has(id)
    setStats((prev) => ({
      totalReviewed: prev.totalReviewed + 1,
      totalCorrect: prev.totalCorrect + (correct ? 1 : 0),
      newLearned: prev.newLearned + (isNew ? 1 : 0),
    }))
    incrementReviewed()
    if (isNew) incrementLearned()

    const nextQueue = correct ? queue : requeueToEnd(queue, index)
    const nextIndex = correct ? index + 1 : index
    setQueue(nextQueue)
    setIndex(nextIndex)
    if (!correct) setRequeues((n) => n + 1)

    const next = nextQueue[nextIndex]
    if (next?.direction === 'sound-to-kana') playAnswerKana(next.card.character, next.card.romaji)
  }

  const total = queue.length + requeues

  return (
    <div className="flex h-dvh-safe w-full flex-col overflow-hidden">
      <SessionProgress current={index} total={total} onExit={() => navigate('/home')} />
      <HardReviewStage
        entry={current}
        cardKey={`${current.card.id}-${index}-${requeues}`}
        againNote={t.hardReview.againNoteReview}
        onRate={handleRate}
      />
    </div>
  )
}
