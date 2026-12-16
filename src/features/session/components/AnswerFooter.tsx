/**
 * AnswerFooter — fixed-height slot under the quiz card.
 *
 * Reserves the height of one button so the card above never jumps or pushes the
 * layout past the viewport when the slot's content changes:
 *  - `status="correct"`: shows a "Correto!" confirmation (the view auto-advances
 *    on its own, so there is no Next button).
 *  - `status="wrong"`: announces "Resposta incorreta" to screen readers; the
 *    Next button (children) is what the user sees.
 *  - Otherwise renders `children` (Next after a wrong answer, or the rating
 *    buttons in Review All).
 * A single persistent live region announces both outcomes.
 */

import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { t } from '@/lib/constants/strings'

export type AnswerStatus = 'correct' | 'wrong' | null

interface AnswerFooterProps {
  status?: AnswerStatus
  children?: ReactNode
}

export function AnswerFooter({ status = null, children }: AnswerFooterProps) {
  const correct = status === 'correct'
  return (
    <div className="w-full shrink-0 min-h-[56px] flex flex-col justify-end">
      <div
        role="status"
        aria-live="polite"
        className={cn(
          correct
            ? 'flex-1 flex items-center justify-center rounded-2xl border-2 border-success-border bg-success/20 text-base font-bold text-foreground'
            : 'sr-only',
        )}
      >
        {status === 'correct' ? t.session.correctFeedback : status === 'wrong' ? t.session.wrongFeedback : ''}
      </div>
      {children}
    </div>
  )
}
