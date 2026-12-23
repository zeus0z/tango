/** A full-width on/off row (title, hint, knob) for the Account page. */

import { cn } from '@/lib/utils'

interface SettingSwitchProps {
  label: string
  hint: string
  checked: boolean
  onToggle: () => void
}

export function SettingSwitch({ label, hint, checked, onToggle }: SettingSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border border-border-strong bg-card px-4 py-2 text-left transition-colors duration-100 hover:bg-muted/40 active:bg-muted/60 cursor-pointer"
    >
      <span className="flex flex-col">
        <span className="text-sm font-semibold text-foreground">{label}</span>
        <span className="text-xs text-muted-foreground">{hint}</span>
      </span>
      <span
        aria-hidden="true"
        className={cn(
          'flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-150',
          checked ? 'bg-primary' : 'bg-muted',
        )}
      >
        <span
          className={cn(
            'h-5 w-5 rounded-full shadow-sm transition-transform duration-150',
            checked ? 'translate-x-5 bg-primary-foreground' : 'translate-x-0 bg-muted-foreground',
          )}
        />
      </span>
    </button>
  )
}
