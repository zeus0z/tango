/**
 * SessionProgress — Thin progress bar at the top of the session screen.
 * Shows "X / Y" label and animates fill left-to-right as cards complete.
 */

import { motion } from 'framer-motion'
import { t } from '@/lib/constants/strings'

interface SessionProgressProps {
  current: number
  total: number
  onExit?: () => void
}

export function SessionProgress({ current, total, onExit }: SessionProgressProps) {
  const pct = total > 0 ? (current / total) * 100 : 0

  return (
    <div className="w-full flex flex-col px-4 pt-4 gap-1">
      {onExit ? (
        <div className="flex items-center justify-between mb-1">
          <button
            type="button"
            onClick={onExit}
            className="min-h-[44px] px-3 -ml-1 rounded-lg border border-border-strong bg-card text-sm font-semibold text-foreground transition-colors [@media(hover:hover)]:hover:bg-accent active:bg-accent cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            {t.common.backHome}
          </button>
          <span className="text-sm font-semibold text-foreground tabular-nums">
            {current} / {total}
          </span>
        </div>
      ) : (
        <p className="text-sm font-semibold text-foreground text-right">
          {current} / {total}
        </p>
      )}

      {/* Fill bar */}
      <div className="w-full h-1.5 rounded-full bg-border-strong/25 overflow-hidden">
        <motion.div
          className="h-full rounded-full bg-brand-gradient"
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
        />
      </div>
    </div>
  )
}
