/**
 * CorrectMark — round check badge that marks the correct option after an answer,
 * so "correct" is not signalled by colour alone.
 *
 * Absolutely positioned at the top-right corner of its `relative` parent, so it
 * adds no layout size:
 *  - 'sm' (~14px): slightly overlaps the corner of a narrow RomajiGrid cell.
 *  - 'md' (~20px): sits inside the corner of a CardTypeB tile.
 */

import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { t } from '@/lib/constants/strings'

interface CorrectMarkProps {
  size: 'sm' | 'md'
}

export function CorrectMark({ size }: CorrectMarkProps) {
  return (
    <span
      data-testid="correct-mark"
      className={cn(
        'pointer-events-none absolute z-10 flex items-center justify-center rounded-full',
        'bg-success-border text-background',
        size === 'sm' ? '-top-1 -right-1 size-3.5' : 'top-1 right-1 size-5',
      )}
    >
      <Check aria-hidden="true" strokeWidth={4} className={size === 'sm' ? 'size-2.5' : 'size-3.5'} />
      <span className="sr-only">{t.session.correctOption}</span>
    </span>
  )
}
