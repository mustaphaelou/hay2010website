"use client"

import { useEffect, useRef, useState } from "react"
import { Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/components/ui/button"
import { COMPANY } from "@/lib/site/company"

/**
 * The secondary Contact action: copy the public mailbox in one click (ticket
 * #65). It sits beside the primary bare `mailto:` pill for visitors whose
 * desktop has no configured mail client.
 *
 * The interaction is deliberately storage-free: the confirmation is React
 * state for two seconds, not a persisted flag, and no cookie, form or network
 * request is involved. Clipboard access is best-effort — when the API is
 * unavailable or denied, the address on the page is selected so the visitor
 * can copy it with the keyboard, and the polite status region says so instead
 * of claiming a success that did not happen.
 *
 * Both labels are rendered and crossfaded by `globals.css` (2 px blur +
 * opacity, opt-in under `prefers-reduced-motion: no-preference`); the copied
 * layer is pre-rendered so the button never changes width mid-confirmation.
 * The two-second reset is cleaned up when the component unmounts.
 *
 * The accessible name stays stable — it names the action and the mailbox — so
 * the button does not announce itself twice. The polite status region below is
 * the single confirmation announcement; the visible crossfade is `aria-hidden`.
 */
const CONFIRMATION_MS = 2000

const IDLE_LABEL = "Copier l’adresse"
const COPIED_LABEL = "Adresse copiée"
const MANUAL_MESSAGE =
  "La copie automatique n’est pas disponible\u00a0: l’adresse est sélectionnée, copiez-la avec le clavier."

type CopyState = "idle" | "copied" | "manual"

export function ContactCopyButton({
  /** Id of the visible mailbox anchor the fallback selects. */
  targetId,
}: {
  readonly targetId: string
}) {
  const [state, setState] = useState<CopyState>("idle")
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // A visitor can navigate away before the confirmation resets: never leave a
  // timer writing to an unmounted component.
  useEffect(() => {
    return () => {
      if (resetTimer.current !== null) clearTimeout(resetTimer.current)
    }
  }, [])

  function scheduleReset() {
    if (resetTimer.current !== null) clearTimeout(resetTimer.current)
    resetTimer.current = setTimeout(() => {
      resetTimer.current = null
      setState("idle")
    }, CONFIRMATION_MS)
  }

  async function copyAddress() {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("The Clipboard API is unavailable")
      }
      await navigator.clipboard.writeText(COMPANY.email)
      setState("copied")
    } catch {
      // No clipboard access: the mailto text stays plain and selectable, so
      // select it and announce the manual route rather than failing silently.
      selectAddress(targetId)
      setState("manual")
    }
    scheduleReset()
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        data-copy-button="true"
        data-copy-state={state}
        aria-label={`${IDLE_LABEL} ${COMPANY.email}`}
        className="border-surface/50 text-surface hover:border-surface focus-visible:outline-surface"
        onClick={copyAddress}
      >
        <span className="grid justify-items-center">
          <span
            aria-hidden="true"
            data-copy-layer="idle"
            className="col-start-1 row-start-1 inline-flex items-center gap-2 whitespace-nowrap"
          >
            <HugeiconsIcon icon={Copy01Icon} strokeWidth={1.4} />
            {IDLE_LABEL}
          </span>
          <span
            aria-hidden="true"
            data-copy-layer="copied"
            className="col-start-1 row-start-1 inline-flex items-center gap-2 whitespace-nowrap"
          >
            <HugeiconsIcon icon={Tick02Icon} strokeWidth={1.4} />
            {COPIED_LABEL}
          </span>
        </span>
      </Button>
      <span
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-copy-status="true"
        className="sr-only"
      >
        {state === "copied"
          ? COPIED_LABEL
          : state === "manual"
            ? MANUAL_MESSAGE
            : ""}
      </span>
    </>
  )
}

/** Select the mailbox text so a blocked clipboard still leaves a manual route. */
function selectAddress(targetId: string) {
  const target = document.getElementById(targetId)
  const selection = window.getSelection()
  if (!target || !selection) return

  const range = document.createRange()
  range.selectNodeContents(target)
  selection.removeAllRanges()
  selection.addRange(range)
}
