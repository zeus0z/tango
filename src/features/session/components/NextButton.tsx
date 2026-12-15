/**
 * NextButton — single CTA shown after an answer's feedback has been marked.
 *
 * Used everywhere an answer needs explicit acknowledgement before advancing:
 * Learn mode (both outcomes), Review All's wrong-answer path, and
 * Infinite Review (both outcomes). Review All's correct-answer path
 * uses RatingButtons instead. After a CORRECT answer in Learn / Infinite Review
 * the view auto-advances (useAutoAdvance); tapping this button just skips the wait.
 */

import { Button } from '@/components/ui/button'
import { t } from '@/lib/constants/strings'

interface NextButtonProps {
  onClick: () => void
  disabled?: boolean
}

export function NextButton({ onClick, disabled = false }: NextButtonProps) {
  return (
    <Button
      size="lg"
      disabled={disabled}
      className="w-full min-h-[56px] text-base font-bold rounded-2xl shadow-md"
      onClick={onClick}
    >
      {t.common.next}
    </Button>
  )
}
