/**
 * useLessonExitGuard — confirm-before-leaving protection for an unfinished lesson.
 *
 * While `active` is true:
 *  - `requestExit()` (the in-app Exit button) opens a confirmation dialog;
 *  - any router navigation away (browser back, links) is blocked with
 *    `useBlocker` and surfaces the same dialog (requires a data router);
 *  - `beforeunload` makes the browser warn on refresh / tab close.
 * Confirming leaves WITHOUT saving; "Continuar lição" dismisses the dialog.
 * When `active` is false (lesson saved / nothing to lose) nothing is intercepted.
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useBlocker, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { t } from '@/lib/constants/strings'

export interface LessonExitGuardOptions {
  /** Where to go after the user confirms leaving. */
  exitTo?: string
  /** Show the dialog / block navigation (false while saving: only beforeunload stays). */
  intercept?: boolean
  /** Called when the user confirms leaving the unsaved lesson. */
  onLeave?: () => void
}

export function useLessonExitGuard(active: boolean, options: LessonExitGuardOptions = {}): {
  requestExit: () => void
  dialog: ReactNode
  /** True while the confirmation dialog is showing. */
  dialogOpen: boolean
} {
  const { exitTo = '/home', intercept = true, onLeave } = options
  const navigate = useNavigate()
  const [manualOpen, setManualOpen] = useState(false)

  // Read inside the blocker callback so it always sees the latest value, and
  // so confirming can disable the guard before navigating.
  const guardRef = useRef(active && intercept)
  const onLeaveRef = useRef(onLeave)
  useEffect(() => {
    guardRef.current = active && intercept
    onLeaveRef.current = onLeave
  })

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      guardRef.current && currentLocation.pathname !== nextLocation.pathname,
  )

  // Guard turned off while a navigation was pending (e.g. save started): release it.
  useEffect(() => {
    if (!(active && intercept) && blocker.state === 'blocked') blocker.reset()
  }, [active, intercept, blocker])

  // Browser-level guard: refresh / close tab.
  useEffect(() => {
    if (!active) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [active])

  const requestExit = useCallback(() => {
    if (guardRef.current) setManualOpen(true)
    else navigate(exitTo)
  }, [navigate, exitTo])

  const isBlocked = blocker.state === 'blocked'
  const guarded = active && intercept
  // Guard turned off (e.g. save started): drop a pending manual request so the
  // dialog cannot pop up again later over another screen.
  if (!guarded && manualOpen) setManualOpen(false)
  const open = (manualOpen || isBlocked) && guarded

  const cancel = useCallback(() => {
    setManualOpen(false)
    if (blocker.state === 'blocked') blocker.reset()
  }, [blocker])

  const confirm = useCallback(() => {
    guardRef.current = false
    onLeaveRef.current?.()
    setManualOpen(false)
    if (blocker.state === 'blocked') blocker.proceed()
    else navigate(exitTo)
  }, [blocker, navigate, exitTo])

  const dialog = (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) cancel()
      }}
    >
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{t.session.exitLessonTitle}</DialogTitle>
          <DialogDescription>{t.session.exitLessonDescription}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button size="sm" autoFocus onClick={cancel}>
            {t.session.continueLesson}
          </Button>
          <Button variant="outline" size="sm" onClick={confirm}>
            {t.session.exitAnyway}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )

  return { requestExit, dialog, dialogOpen: open }
}
