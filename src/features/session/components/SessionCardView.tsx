/**
 * SessionCardView — Drives the study loop for a single session.
 *
 * Supports two modes:
 *  - Teaching mode (learn): receives a TeachingItem[] plan and renders
 *    IntroduceCharacter screens or CardTypeA/B drills per item kind.
 *    Handles requeue logic for wrong answers.
 *  - Legacy card mode (review-all): receives a flat Card[]
 *    and runs the original FSRS-driven loop.
 *
 * Review mode: FSRS scheduling + Supabase persistence runs on every rating via persistReview.
 * Learn mode: a session is ONE lesson (one curriculum group). Answers are buffered
 * in memory and written in one batch by saveLesson only when the lesson is finished;
 * leaving mid-lesson (after a confirmation) saves nothing. Zustand daily counters
 * are bumped only after a successful save.
 */

import { useState, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { CardTypeA, CardTypeB } from '@/features/cards'
import { useAppStore } from '@/lib/store'
import { unlockAudio } from '@/lib/sfx'
import type { Card, SessionMode } from '@/types'
import type { UIRating } from '@/lib/fsrs'
import { saveReview } from '../utils/reviewSaves'
import { HardReviewSessionView } from './HardReviewSessionView'
import {
  prepareLessonWrites,
  writeLesson,
  discardLessonLogs,
  type LessonAnswer,
  type LessonWrites,
} from '../utils/saveLesson'
import { useAutoAdvance } from '../hooks/useAutoAdvance'
import { useLessonExitGuard } from '../hooks/useLessonExitGuard'
import { useLessonInProgressFlag } from '../hooks/useLessonInProgressFlag'
import { trackPending } from '@/lib/pwa/lessonState'
import type { TeachingItem } from '../utils/buildSession'
import { RatingButtons } from './RatingButtons'
import { t } from '@/lib/constants/strings'
import { NextButton } from './NextButton'
import { AnswerFooter } from './AnswerFooter'
import { SessionProgress } from './SessionProgress'
import { SessionSummary } from './SessionSummary'
import { IntroduceCharacter } from './IntroduceCharacter'

// ---------------------------------------------------------------------------
// Session stats
// ---------------------------------------------------------------------------

interface SessionStats {
  totalReviewed: number
  totalCorrect: number
  newLearned: number
}

// ---------------------------------------------------------------------------
// Props — two overloads:
//   1. Teaching mode (mode === 'learn'): teachingPlan required
//   2. Review mode: initialQueue + newCardIds
// ---------------------------------------------------------------------------

interface TeachingSessionProps {
  mode: 'learn'
  teachingPlan: TeachingItem[]
  userId: string
}

interface ReviewSessionProps {
  mode: Exclude<SessionMode, 'learn'>
  initialQueue: Card[]
  userId: string
  newCardIds: Set<string>
}

// Union prop — session page passes the appropriate variant
type SessionCardViewProps = TeachingSessionProps | ReviewSessionProps

function isTeachingMode(props: SessionCardViewProps): props is TeachingSessionProps {
  return props.mode === 'learn'
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function SessionCardView(props: SessionCardViewProps) {
  if (isTeachingMode(props)) {
    return <TeachingSessionView {...props} />
  }
  return <ReviewSessionView {...props} />
}

/** Hard mode (flip cards) is the default; "Modo fácil" shows options. */
function ReviewSessionView(props: ReviewSessionProps) {
  const easy = useAppStore((s) => s.easyReview)
  return easy ? <EasyReviewSessionView {...props} /> : <HardReviewSessionView {...props} />
}

// ===========================================================================
// Teaching session (Learn mode — PER-23)
// ===========================================================================

function TeachingSessionView({ teachingPlan, userId }: TeachingSessionProps) {
  const [plan, setPlan] = useState<TeachingItem[]>(teachingPlan)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [showNextButton, setShowNextButton] = useState(false)
  const [nextDisabled, setNextDisabled] = useState(false)
  const [pendingWrong, setPendingWrong] = useState(false)
  const [direction, setDirection] = useState<1 | -1>(1)
  const [phase, setPhase] = useState<'drilling' | 'saving' | 'error' | 'done'>('drilling')
  const [totalItems, setTotalItems] = useState(teachingPlan.length)

  // In-memory lesson buffer — nothing is written to Supabase until the lesson ends.
  const answersRef = useRef<LessonAnswer[]>([])
  // New characters introduced this lesson (both bases and derived)
  const introducedRef = useRef<Set<string>>(new Set())
  // Characters (base + dakuten) introduced this lesson, in order — the tiles the
  // end-of-lesson map animates.
  const [learnedChars, setLearnedChars] = useState<string[]>([])
  const savingRef = useRef(false)
  // Final payload, computed ONCE on the first save attempt and re-sent verbatim
  // on every retry (never re-chained from a fresh read).
  const writesRef = useRef<LessonWrites | null>(null)
  const [requeueCount, setRequeueCount] = useState(0)

  const [stats, setStats] = useState<SessionStats>({
    totalReviewed: 0,
    totalCorrect: 0,
    newLearned: 0,
  })

  const queryClient = useQueryClient()
  const incrementReviewed = useAppStore((s) => s.incrementReviewed)
  const incrementLearned = useAppStore((s) => s.incrementLearned)

  const currentItem = plan[currentIndex]

  // Warn before leaving while the lesson is unsaved (and something would be lost).
  // While saving only beforeunload stays on (no dialog / router block mid-request).
  const { requestExit, dialog: exitDialog, dialogOpen: exitDialogOpen } = useLessonExitGuard(
    phase !== 'done' && currentIndex > 0,
    {
      intercept: phase === 'drilling' || phase === 'error',
      // Leaving from the error screen: drop any logs that already landed.
      onLeave: () => {
        const writes = writesRef.current
        if (phase !== 'error' || !writes) return
        // Tracked so a pending PWA update waits for the discard to finish.
        void trackPending((async () => {
          // If the save actually landed the logs are kept; refresh the caches.
          if ((await discardLessonLogs(writes)) === 'landed') {
            void queryClient.invalidateQueries({ queryKey: ['home'] })
            void queryClient.invalidateQueries({ queryKey: ['progress'] })
            void queryClient.invalidateQueries({ queryKey: ['session', 'learnt-counts'] })
          }
        })())
      },
    },
  )

  // Hold the PWA-update flag for the whole lesson view (declared after the guard
  // so the guard's beforeunload handler is removed first on unmount).
  useLessonInProgressFlag()

  // -------------------------------------------------------------------------
  // Finish the lesson: save the whole buffer in one go. Retryable.
  // -------------------------------------------------------------------------
  const finishLesson = useCallback(async () => {
    if (savingRef.current) return
    savingRef.current = true
    setPhase('saving')
    try {
      writesRef.current ??= await prepareLessonWrites(userId, answersRef.current)
      await writeLesson(writesRef.current)
      incrementReviewed(answersRef.current.length)
      incrementLearned(introducedRef.current.size)
      // Home / Progress maps and learnt counts are cached — refresh them now
      // that the lesson's cards actually exist in the DB.
      void queryClient.invalidateQueries({ queryKey: ['home'] })
      void queryClient.invalidateQueries({ queryKey: ['progress'] })
      void queryClient.invalidateQueries({ queryKey: ['session', 'learnt-counts'] })
      // (The teaching-plan query has gcTime: 0, so the next Learn visit builds a fresh plan.)
      setPhase('done')
    } catch (err) {
      console.error('Failed to save lesson:', err)
      setPhase('error')
    } finally {
      savingRef.current = false
    }
  }, [userId, incrementReviewed, incrementLearned, queryClient])

  // -------------------------------------------------------------------------
  // Advance to the next plan item (declared first so callbacks can reference it)
  // -------------------------------------------------------------------------
  const advanceToNext = useCallback(() => {
    const nextIndex = currentIndex + 1
    setDirection(1)

    if (nextIndex >= plan.length) {
      void finishLesson()
    } else {
      setCurrentIndex(nextIndex)
      setShowNextButton(false)
      setNextDisabled(false)
    }
  }, [currentIndex, plan.length, finishLesson])

  // -------------------------------------------------------------------------
  // Handle advance from an introduction screen
  // -------------------------------------------------------------------------
  const handleIntroAdvance = useCallback(() => {
    if (!currentItem) return

    // Count characters introduced as "new learned"
    // (Any tap may be the user's last: start the audio context inside the gesture.)
    unlockAudio()
    const introduced: Card[] = []
    if (currentItem.kind === 'introduce') {
      introduced.push(currentItem.card)
    } else if (currentItem.kind === 'introduce-pair') {
      // A known/already-seen base is only the reference: just the derived kana is new.
      if (!currentItem.baseKnown) introduced.push(currentItem.card)
      introduced.push(currentItem.derivedCard)
    }

    let addedCount = 0
    const addedChars: string[] = []
    for (const introducedCard of introduced) {
      if (!introducedRef.current.has(introducedCard.id)) {
        introducedRef.current.add(introducedCard.id)
        addedChars.push(introducedCard.character)
        addedCount++
      }
    }
    if (addedChars.length > 0) setLearnedChars((prev) => [...prev, ...addedChars])

    setStats((prev) => ({
      ...prev,
      newLearned: prev.newLearned + addedCount,
    }))

    advanceToNext()
  }, [currentItem, advanceToNext])

  // -------------------------------------------------------------------------
  // Handle answer from a drill card.
  //
  // Learn mode never asks the user to judge difficulty — every correct
  // drill answer auto-rates 'Good', every wrong one auto-rates 'Again'.
  //
  // The answer is only BUFFERED here (in memory). It is persisted, together
  // with the rest of the lesson, by finishLesson.
  // -------------------------------------------------------------------------
  const handleDrillAnswer = useCallback(
    (correct: boolean) => {
      if (!currentItem || currentItem.kind !== 'drill') return
      unlockAudio()

      answersRef.current.push({
        id: crypto.randomUUID(),
        cardId: currentItem.card.id,
        rating: correct ? 'Good' : 'Again',
        at: new Date(),
      })

      setStats((prev) => ({
        ...prev,
        totalReviewed: prev.totalReviewed + 1,
        totalCorrect: prev.totalCorrect + (correct ? 1 : 0),
      }))
      setPendingWrong(!correct)
      setShowNextButton(true)
    },
    [currentItem],
  )

  // -------------------------------------------------------------------------
  // Handle the "Next" tap: requeue a wrong drill to the end of the plan, or
  // simply advance for a correct one.
  // -------------------------------------------------------------------------
  const handleDrillNext = useCallback(() => {
    if (nextDisabled) return
    setNextDisabled(true)

    if (pendingWrong) {
      setPlan((prev) => {
        const updated = [...prev]
        const item = updated[currentIndex]
        updated.splice(currentIndex, 1)
        updated.push(item)
        return updated
      })
      setTotalItems((n) => n + 1)
      setRequeueCount((n) => n + 1)
      setPendingWrong(false)
      setDirection(1)
      setShowNextButton(false)
      setNextDisabled(false)
    } else {
      advanceToNext()
    }
  }, [nextDisabled, pendingWrong, currentIndex, advanceToNext])

  // Correct drill answer: let the green feedback show, then move on by itself.
  // (Wrong answers keep the feedback up until the user taps Next.)
  useAutoAdvance(
    phase === 'drilling' &&
      showNextButton &&
      !pendingWrong &&
      !exitDialogOpen &&
      currentItem?.kind === 'drill',
    handleDrillNext,
  )

  // -------------------------------------------------------------------------
  // Saving / save failed / summary
  // -------------------------------------------------------------------------
  if (phase === 'saving') {
    return (
      <div className="flex min-h-svh items-center justify-center">
        <p className="text-muted-foreground text-sm">{t.session.savingLesson}</p>
      </div>
    )
  }

  if (phase === 'error') {
    return (
      <div className="flex min-h-svh flex-col items-center justify-center gap-4 px-6">
        <h1 className="text-xl font-bold text-foreground text-center">
          {t.session.saveLessonFailedTitle}
        </h1>
        <p role="alert" className="text-destructive text-sm text-center">
          {t.session.saveLessonFailedHint}
        </p>
        <Button size="lg" className="w-full min-h-[56px] rounded-2xl font-bold" onClick={() => void finishLesson()}>
          {t.session.retrySave}
        </Button>
        <Button variant="outline" size="lg" className="w-full min-h-[48px] rounded-2xl" onClick={requestExit}>
          {t.common.exit}
        </Button>
        {exitDialog}
      </div>
    )
  }

  if (phase === 'done' || !currentItem) {
    return (
      <SessionSummary
        mode="learn"
        userId={userId}
        learnedCharacters={learnedChars}
        totalReviewed={stats.totalReviewed}
        totalCorrect={stats.totalCorrect}
        newLearned={stats.newLearned}
      />
    )
  }

  const progress = Math.min(currentIndex, totalItems)

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------
  return (
    <div className="flex h-dvh-safe w-full flex-col overflow-hidden">
      <SessionProgress current={progress} total={totalItems} onExit={requestExit} />
      {exitDialog}

      <div className="mx-auto flex w-full max-w-2xl flex-1 min-h-0 flex-col justify-start [justify-content:safe_center] overflow-y-auto px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] gap-3 tall:pt-6 tall:gap-4">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`item-${currentIndex}-${requeueCount}`}
            variants={{
              enter: { x: direction * 60, opacity: 0 },
              center: { x: 0, opacity: 1 },
              exit: { x: direction * -60, opacity: 0 },
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="flex w-full flex-1 min-h-min flex-col"
          >
            {(currentItem.kind === 'introduce' || currentItem.kind === 'introduce-pair') && (
              <IntroduceCharacter
                card={currentItem.card}
                derived={currentItem.kind === 'introduce-pair' ? currentItem.derivedCard : undefined}
                onAdvance={handleIntroAdvance}
              />
            )}

            {currentItem.kind === 'drill' && currentItem.cardType === 'A' && (
              <CardTypeA
                card={currentItem.card}
                onAnswer={handleDrillAnswer}
                mnemonicHidden={true}
                showPrompt={true}
              />
            )}

            {currentItem.kind === 'drill' && currentItem.cardType === 'B' && (
              <CardTypeB
                card={currentItem.card}
                onAnswer={handleDrillAnswer}
                mnemonicHidden={true}
              />
            )}
          </motion.div>
        </AnimatePresence>

        {/* Drill footer: Next appears ONLY after a wrong answer (the user must press
            it). A correct answer shows "Correto!" and auto-advances (useAutoAdvance). */}
        {currentItem.kind === 'drill' && (
          <AnswerFooter status={showNextButton ? (pendingWrong ? 'wrong' : 'correct') : null}>
            {showNextButton && pendingWrong && (
              <NextButton onClick={handleDrillNext} disabled={nextDisabled} autoFocus />
            )}
          </AnswerFooter>
        )}
      </div>
    </div>
  )
}

// ===========================================================================
// Easy review session (review-all with options)
// ===========================================================================

function EasyReviewSessionView({ initialQueue, userId, newCardIds }: ReviewSessionProps) {
  const navigate = useNavigate()
  // Hold the PWA-update flag while this review session is open.
  useLessonInProgressFlag()
  const [queue, setQueue] = useState<Card[]>(initialQueue)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [showRatingButtons, setShowRatingButtons] = useState(false)
  const [ratingDisabled, setRatingDisabled] = useState(false)
  const [showNextButton, setShowNextButton] = useState(false)
  const [nextDisabled, setNextDisabled] = useState(false)
  const [direction, setDirection] = useState<1 | -1>(1)
  const [stats, setStats] = useState<SessionStats>({
    totalReviewed: 0,
    totalCorrect: 0,
    newLearned: 0,
  })
  const [done, setDone] = useState(false)
  const [totalCards, setTotalCards] = useState(initialQueue.length)
  // Part of the card key: a requeued last card keeps its id and index, so without
  // this it would not remount and its tiles would stay locked.
  const [requeueCount, setRequeueCount] = useState(0)

  const incrementReviewed = useAppStore((s) => s.incrementReviewed)
  const incrementLearned = useAppStore((s) => s.incrementLearned)

  const currentCard = queue[currentIndex]
  const cardKey = `${currentCard?.id}-${currentIndex}-${requeueCount}`
  // Card key of the last save: a double submit must not save the card twice.
  const savedKey = useRef<string | null>(null)

  const handleAnswer = useCallback(
    (correct: boolean) => {
      if (!currentCard) return
      unlockAudio() // may be the last tap of the session (audio needs a user gesture)

      if (!correct) {
        if (savedKey.current === cardKey) return
        savedKey.current = cardKey
        // PER-39: update UI immediately — Next button appears right away.
        setStats((prev) => ({
          ...prev,
          totalReviewed: prev.totalReviewed + 1,
        }))
        incrementReviewed()
        setShowNextButton(true)

        // Persist in the background — do not block the UI.
        saveReview(userId, currentCard.id, 'Again').catch((err: unknown) => {
          console.error('Failed to persist review:', err)
          toast.error(t.session.couldNotSaveReview)
        })
      } else {
        setShowRatingButtons(true)
      }
    },
    [currentCard, cardKey, userId, incrementReviewed],
  )

  // -------------------------------------------------------------------------
  // Handle the "Next" tap on a wrong answer: requeue toward the end.
  // -------------------------------------------------------------------------
  const handleWrongNext = useCallback(() => {
    if (nextDisabled) return
    setNextDisabled(true)

    setQueue((prev) => {
      const newQueue = [...prev]
      const card = newQueue[currentIndex]
      newQueue.splice(currentIndex, 1)
      newQueue.push(card)
      return newQueue
    })
    setTotalCards((n) => n + 1)
    setRequeueCount((n) => n + 1)

    setDirection(1)
    setShowNextButton(false)
    setNextDisabled(false)
  }, [nextDisabled, currentIndex])

  const handleRate = useCallback(
    async (rating: UIRating) => {
      if (!currentCard || ratingDisabled || savedKey.current === cardKey) return
      savedKey.current = cardKey
      unlockAudio() // the last rating tap starts the audio context for the stamp sounds
      setRatingDisabled(true)

      try {
        await saveReview(userId, currentCard.id, rating)
      } catch (err) {
        console.error('Failed to persist review:', err)
        toast.error(t.session.couldNotSaveReview)
      }

      const isNew = newCardIds.has(currentCard.id)
      setStats((prev) => ({
        totalReviewed: prev.totalReviewed + 1,
        totalCorrect: prev.totalCorrect + 1,
        newLearned: prev.newLearned + (isNew ? 1 : 0),
      }))
      incrementReviewed()
      if (isNew) incrementLearned()

      const nextIndex = currentIndex + 1
      setDirection(1)

      if (nextIndex >= queue.length) {
        setDone(true)
      } else {
        setCurrentIndex(nextIndex)
        setShowRatingButtons(false)
        setRatingDisabled(false)
      }
    },
    [
      currentCard,
      cardKey,
      currentIndex,
      queue.length,
      ratingDisabled,
      userId,
      newCardIds,
      incrementReviewed,
      incrementLearned,
    ],
  )

  if (done || !currentCard) {
    return (
      <SessionSummary
        mode="review"
        totalReviewed={stats.totalReviewed}
        totalCorrect={stats.totalCorrect}
        newLearned={stats.newLearned}
      />
    )
  }

  const progress = Math.min(currentIndex, totalCards)

  return (
    <div className="flex h-dvh-safe w-full flex-col overflow-hidden">
      <SessionProgress current={progress} total={totalCards} onExit={() => navigate('/home')} />

      <div className="mx-auto flex w-full max-w-2xl flex-1 min-h-0 flex-col justify-start [justify-content:safe_center] overflow-y-auto px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] gap-3 tall:pt-6 tall:gap-4">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={cardKey}
            variants={{
              enter: { x: direction * 60, opacity: 0 },
              center: { x: 0, opacity: 1 },
              exit: { x: direction * -60, opacity: 0 },
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="flex w-full flex-1 min-h-min flex-col"
          >
            {/* Review modes always use TypeB */}
            <CardTypeB
              card={currentCard}
              onAnswer={handleAnswer}
              mnemonicHidden={true}
            />
          </motion.div>
        </AnimatePresence>

        <AnswerFooter status={showNextButton ? 'wrong' : null}>
          {showRatingButtons && <RatingButtons onRate={handleRate} disabled={ratingDisabled} />}
          {showNextButton && <NextButton onClick={handleWrongNext} disabled={nextDisabled} autoFocus />}
        </AnswerFooter>
      </div>
    </div>
  )
}
