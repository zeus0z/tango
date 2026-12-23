/**
 * HardReviewStage — the sliding flip card and its footer, shared by both
 * hard-mode review views. It owns the reveal state and the card audio.
 */

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useIsPresent } from 'framer-motion'
import { FlipCard } from '@/features/cards'
import { playAnswerKana, stopKana } from '@/features/cards/utils/speak'
import { usePrefersReducedMotion } from '@/lib/useReducedMotion'
import { cn } from '@/lib/utils'
import { t } from '@/lib/constants/strings'
import type { HardEntry } from '../utils/hardReviewQueue'

/** Footer buttons swap in place: they ignore taps this long, against double taps. */
export const TAP_GUARD_MS = 250

interface HardReviewStageProps {
  entry: HardEntry
  /** Unique per presentation, also when the same card comes back at once. */
  cardKey: string
  /** What happens to a missed card. */
  againNote: string
  /** Called once per card. The entry that comes next decides its own audio. */
  onRate: (correct: boolean) => void
}

const FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background'
const RATE_BUTTON = cn(
  'flex-1 min-h-[56px] rounded-2xl font-semibold text-sm border active:opacity-80 active:scale-95 transition-transform duration-75 cursor-pointer',
  FOCUS,
)

interface SlideProps {
  cardKey: string
  onMount: (cardKey: string) => void
  children: ReactNode
}

/** The card that is sliding out must not take taps or focus. */
function Slide({ cardKey, onMount, children }: SlideProps) {
  const present = useIsPresent()
  useEffect(() => onMount(cardKey), [cardKey, onMount])
  return (
    <div inert={!present} className="flex w-full flex-1 min-h-min flex-col">
      {children}
    </div>
  )
}

export function HardReviewStage({ entry, cardKey, againNote, onRate }: HardReviewStageProps) {
  const reduced = usePrefersReducedMotion()
  const id = useId()
  const [revealedKey, setRevealedKey] = useState<string | null>(null)
  const revealed = revealedKey === cardKey
  // Buttons become live TAP_GUARD_MS after each card change and each reveal.
  const phase = `${cardKey}:${revealed}`
  const [readyPhase, setReadyPhase] = useState<string | null>(null)
  const ready = readyPhase === phase
  // The new card enters only after the old one left.
  const [shownKey, setShownKey] = useState<string | null>(null)
  const shown = shownKey === cardKey
  const revealRef = useRef<HTMLButtonElement>(null)
  const ratedKey = useRef<string | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => setReadyPhase(phase), TAP_GUARD_MS)
    return () => clearTimeout(timer)
  }, [phase])

  useEffect(() => {
    // Wait for the card too: the button's description is its prompt.
    if (ready && shown && !revealed) revealRef.current?.focus({ preventScroll: true })
  }, [ready, shown, revealed])

  // Leaving or ending the session silences the clip.
  useEffect(() => stopKana, [])

  function reveal() {
    if (revealed) return
    setRevealedKey(cardKey)
    // Synchronous, inside the tap: iOS only allows audio during a user gesture.
    playAnswerKana(entry.card.character, entry.card.romaji)
  }

  function rate(correct: boolean) {
    if (ratedKey.current === cardKey) return
    ratedKey.current = cardKey
    stopKana()
    onRate(correct)
  }

  const offset = reduced ? 0 : 60

  return (
    <div
      data-testid="content"
      className="mx-auto flex w-full max-w-2xl flex-1 min-h-0 flex-col justify-start [justify-content:safe_center] overflow-y-auto px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] gap-3 tall:pt-6 tall:gap-4"
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={cardKey}
          variants={{
            enter: { x: offset, opacity: reduced ? 1 : 0 },
            center: { x: 0, opacity: 1 },
            exit: { x: -offset, opacity: reduced ? 1 : 0 },
          }}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ duration: reduced ? 0 : 0.22, ease: 'easeOut' }}
          className="flex w-full flex-1 min-h-min flex-col"
        >
          <Slide cardKey={cardKey} onMount={setShownKey}>
            <FlipCard id={id} card={entry.card} direction={entry.direction} revealed={revealed} onReveal={reveal} />
          </Slide>
        </motion.div>
      </AnimatePresence>

      <div className="w-full shrink-0">
        <p className="text-center text-xs text-muted-foreground">
          {revealed ? againNote : t.hardReview.tapNote}
        </p>
        {revealed ? (
          <div className="w-full flex gap-2 px-1 mt-4">
            <button
              key="missed"
              type="button"
              disabled={!ready}
              onClick={() => rate(false)}
              className={cn(RATE_BUTTON, 'bg-rating-hard text-rating-hard-foreground border-rating-hard-foreground/25')}
            >
              {t.hardReview.missed}
            </button>
            <button
              key="got-it"
              type="button"
              disabled={!ready}
              onClick={() => rate(true)}
              className={cn(RATE_BUTTON, 'bg-rating-easy text-rating-easy-foreground border-rating-easy-foreground/25')}
            >
              {t.hardReview.gotIt}
            </button>
          </div>
        ) : (
          <div className="w-full px-1 mt-4">
            <button
              ref={revealRef}
              type="button"
              // The card may still be on its way in: never reveal one that is not there.
              disabled={!ready || !shown}
              onClick={reveal}
              // A key held since the last rating must not reveal the next card.
              onKeyDown={(e) => {
                if (e.repeat) e.preventDefault()
              }}
              aria-describedby={`${id}-prompt ${id}-hint`}
              className={cn(
                'inline-flex items-center justify-center w-full min-h-[56px] h-14 rounded-2xl bg-primary px-8 text-base font-bold text-primary-foreground shadow-md hover:bg-primary/90 active:opacity-80 cursor-pointer',
                FOCUS,
              )}
            >
              {t.hardReview.reveal}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
