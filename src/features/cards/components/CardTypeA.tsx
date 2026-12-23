/**
 * CardTypeA — Symbol → Sound (Full Grid)
 *
 * Card face: shows the Japanese character (≥text-8xl, lang="ja").
 * Below it the full romaji sound grid (RomajiGrid) is shown immediately — there
 * is no tap-to-reveal step. Tapping any romaji cell IS the answer, and plays the
 * correct kana's clip (unless "Sons" is off).
 *
 * PRESENTATIONAL: receives a Card + callbacks, no data fetching, no FSRS.
 */

import { useState } from 'react'
import { motion } from 'framer-motion'
import { Volume2 } from 'lucide-react'
import type { Card } from '@/types'
import { Button } from '@/components/ui/button'
import { SHOW_MNEMONICS } from '@/lib/constants/features'
import { AnswerFeedback, type FeedbackState } from './AnswerFeedback'
import { MnemonicViewer } from './MnemonicViewer'
import { RomajiGrid } from './RomajiGrid'
import { cn } from '@/lib/utils'
import { playAnswerKana, playKana } from '../utils/speak'
import { t } from '@/lib/constants/strings'

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface CardTypeAProps {
  /** The flashcard data (character, romaji, optional example word). */
  card: Card
  /**
   * Called when the user taps a romaji cell.
   * `correct` is true when the tapped romaji matches card.romaji.
   */
  onAnswer: (correct: boolean) => void
  /**
   * Only used when SHOW_MNEMONICS is on (src/lib/constants/features.ts; currently off).
   * When true (default): mnemonic sits behind a "Ver mnemônico" button.
   * When false: mnemonic is shown by default with no button.
   */
  mnemonicHidden?: boolean
  /** When true, shows "Qual som ele faz?" prompt above the romaji grid (Learn mode). */
  showPrompt?: boolean
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function CardTypeA({ card, onAnswer, mnemonicHidden = true, showPrompt = false }: CardTypeAProps) {
  const [feedback, setFeedback] = useState<FeedbackState>('idle')
  const [mnemonicOpen, setMnemonicOpen] = useState(false)

  function handleAnswer(correct: boolean) {
    setFeedback(correct ? 'correct' : 'wrong')
    // Fire onAnswer immediately alongside the color change.
    // Do NOT gate on onAnimationComplete — that 0.4–0.5s delay before the
    // Next button appeared was the bug fixed by PER-39. The visual flash
    // animation still runs; we just decouple it from downstream state.
    onAnswer(correct)
  }

  return (
    <div className="flex flex-1 min-h-min flex-col items-center w-full gap-3 tall:gap-4">
      {/* ── Card face ─────────────────────────────────────────────────────── */}
      <AnswerFeedback
        feedback={feedback}
        className={cn(
          'relative w-full rounded-3xl shadow-md border-2 border-border-strong',
          'bg-card-bg',
          'flex flex-1 min-h-[6rem] max-h-[20rem] flex-col items-center justify-center',
          'py-4 px-4',
        )}
      >
        {/* Speaker button — top-right */}
        <button
          type="button"
          aria-label={t.common.playPronunciation}
          onClick={() => playKana(card.character, card.romaji)}
          className={cn(
            'absolute top-3 right-3',
            'flex items-center justify-center',
            'w-12 h-12 rounded-full',
            'text-muted-foreground [@media(hover:hover)]:hover:text-foreground',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            'transition-transform duration-75 active:scale-90',
          )}
        >
          <Volume2 size={22} />
        </button>

        {/* Front: large Japanese character */}
        <p
          lang="ja"
          className="font-ja text-[length:clamp(3.5rem,14dvh,6rem)] text-foreground leading-none select-none"
        >
          {card.character}
        </p>

      </AnswerFeedback>

      {/* ── Romaji grid (always shown — no tap-to-reveal) ─────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="w-full shrink-0 flex flex-col gap-2"
      >
        {showPrompt && (
          <p className="text-center text-sm font-medium text-foreground tall:text-base">
            {t.introduce.promptQuiz}
          </p>
        )}
        <RomajiGrid
          correctRomaji={card.romaji}
          onSelect={() => playAnswerKana(card.character, card.romaji)}
          onAnswer={handleAnswer}
        />
      </motion.div>

      {/* ── Mnemonic affordance (gated by SHOW_MNEMONICS; temporarily off) ── */}
      {SHOW_MNEMONICS && card.mnemonics_pt && card.mnemonics_pt.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="w-full flex flex-col items-start gap-2"
        >
          {mnemonicHidden ? (
            <>
              <Button
                variant="ghost"
                size="sm"
                className="text-primary hover:text-primary/80 hover:bg-primary/10"
                onClick={() => setMnemonicOpen((prev) => !prev)}
              >
                {t.common.showMnemonic}
              </Button>
              {mnemonicOpen && (
                <MnemonicViewer
                  mnemonics={card.mnemonics_pt}
                  keywords={card.mnemonic_keyword ?? undefined}
                  textClassName="text-muted-foreground px-1"
                />
              )}
            </>
          ) : (
            <MnemonicViewer
              mnemonics={card.mnemonics_pt}
              keywords={card.mnemonic_keyword ?? undefined}
              textClassName="text-muted-foreground px-1"
            />
          )}
        </motion.div>
      )}
    </div>
  )
}
