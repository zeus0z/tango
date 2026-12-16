/**
 * Controls of the "Marcar os que já sei" edit mode on /progress:
 *   - KnownKanaIntro   — explanatory note + one shortcut chip per row (あ行, か行, …)
 *   - KnownKanaSaveBar — sticky Cancelar / Salvar (n) bar
 */

import { GENKI_ORDER, GROUP_ROW_LABELS, HIRAGANA } from '@/lib/constants/hiragana'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { t } from '@/lib/constants/strings'

/** group_name → characters of that row, in Genki order. */
const CHARS_BY_GROUP: Record<string, string[]> = {}
for (const { group_name, character } of HIRAGANA) {
  ;(CHARS_BY_GROUP[group_name] ??= []).push(character)
}

interface KnownKanaIntroProps {
  selected: ReadonlySet<string>
  isSelectable: (character: string) => boolean
  /** Receives every selectable character of the tapped row and whether to select them. */
  onToggleRow: (characters: string[], select: boolean) => void
}

export function KnownKanaIntro({ selected, isSelectable, onToggleRow }: KnownKanaIntroProps) {
  return (
    <>
      <div className="rounded-xl border border-primary/45 bg-accent px-3 py-2.5 text-[13px] leading-[18px] text-accent-foreground">
        {t.knownKana.editNoteLead}
        <b>{t.knownKana.editNoteEmphasis}</b>
        {t.knownKana.editNoteTail}
      </div>
      <div
        role="group"
        aria-label={t.knownKana.rowChipsAriaLabel}
        className="flex gap-1.5 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {GENKI_ORDER.map((groupName) => {
          const selectable = (CHARS_BY_GROUP[groupName] ?? []).filter(isSelectable)
          const allOn = selectable.length > 0 && selectable.every((c) => selected.has(c))
          return (
            <button
              key={groupName}
              type="button"
              disabled={selectable.length === 0}
              aria-pressed={allOn}
              onClick={() => onToggleRow(selectable, !allOn)}
              className={cn(
                'h-8 flex-none rounded-full border px-3 font-ja text-sm',
                allOn
                  ? 'border-primary bg-accent text-accent-foreground'
                  : 'border-border-strong bg-card text-foreground',
                'disabled:opacity-45',
              )}
            >
              {GROUP_ROW_LABELS[groupName] ?? groupName}
            </button>
          )
        })}
      </div>
    </>
  )
}

interface KnownKanaSaveBarProps {
  count: number
  saving: boolean
  onCancel: () => void
  onSave: () => void
}

export function KnownKanaSaveBar({ count, saving, onCancel, onSave }: KnownKanaSaveBarProps) {
  return (
    <div className="sticky bottom-0 z-10 mt-auto bg-gradient-to-t from-background from-[62%] to-transparent px-4 pb-4 pt-7">
      <div className="flex gap-2.5">
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="flex-1 rounded-2xl px-0 font-bold"
          disabled={saving}
          onClick={onCancel}
        >
          {t.knownKana.cancel}
        </Button>
        <Button
          type="button"
          size="lg"
          className="flex-[2] rounded-2xl px-0 font-bold"
          disabled={count === 0 || saving}
          onClick={onSave}
        >
          {count > 0 ? t.knownKana.saveWithCount(count) : t.knownKana.save}
        </Button>
      </div>
    </div>
  )
}
