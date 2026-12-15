/**
 * AnswerFeedback — wraps any content and marks it as correct (green) or wrong
 * (red + horizontal shake) via Framer Motion + theme tokens.
 *
 * The marking holds on its final state instead of fading back — callers keep
 * `feedback` set until they unmount/replace this instance (e.g. on advancing to
 * the next card), so the marking stays visible until the user moves on.
 *
 * Colours come from theme CSS variables (--success / --danger for the tinted
 * fill, --success-border / --danger-border for the 2px border), so it works on
 * every theme (see src/lib/themes.ts). Fill and border are applied through CSS
 * classes (not animated hex values); Framer Motion only drives the motion
 * (a small pulse for correct, a shake for wrong) and reports completion.
 *
 * The wrapper is purely presentational: it responds to `feedback` prop
 * and fires `onAnimationComplete` when the animation ends.
 */

import { motion, type AnimationDefinition } from 'framer-motion'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type FeedbackState = 'idle' | 'correct' | 'wrong'

interface AnswerFeedbackProps {
  feedback: FeedbackState
  onAnimationComplete?: (definition: AnimationDefinition) => void
  className?: string
  children: ReactNode
}

export function AnswerFeedback({
  feedback,
  onAnimationComplete,
  className,
  children,
}: AnswerFeedbackProps) {
  const isCorrect = feedback === 'correct'
  const isWrong = feedback === 'wrong'

  return (
    <motion.div
      className={cn(
        className,
        'transition-colors duration-300',
        isCorrect && 'border-success-border bg-success/20',
        isWrong && 'border-danger-border bg-danger/20',
      )}
      animate={
        isCorrect
          ? { scale: [1, 1.04, 1] }
          : isWrong
            ? { x: [0, -8, 8, -8, 8, 0] }
            : {}
      }
      transition={
        isCorrect
          ? { duration: 0.4 }
          : isWrong
            ? { duration: 0.4 }
            : {}
      }
      onAnimationComplete={onAnimationComplete}
    >
      {children}
    </motion.div>
  )
}
