"use client"

import { Cancel01Icon, Menu01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState } from "react"

import { SiteLogo } from "@/components/site/site-logo"
import { Button } from "@/components/ui/button"
import type { NavigationItem } from "@/lib/site/rubriques"

/**
 * The one navigation component: desktop row + mobile drawer trigger + drawer.
 *
 * The published item list is computed on the server (gates applied there) and
 * passed as props; the only client-side concern is the current section and the
 * drawer's state.
 *
 * Accessibility contract (ticket #21 acceptance):
 * - the current section carries `aria-current="page"`, in the row and drawer,
 *   and a visible rule under the label — the attribute alone is not a sighted
 *   cue (WCAG 2.4.7);
 * - the trigger and the close button are shadcn `Button`s (44 px targets);
 * - the drawer is a native modal `<dialog>`: `showModal()` gives the focus
 *   trap, the Escape handling and the inert background for free;
 * - opening locks the page by CSS, not by writing `body.style.overflow`
 *   (`html:has(dialog:modal)` in `globals.css`), so there is no script to undo
 *   and no sideways shift;
 * - focus returns to the trigger on close (Escape, close button or a link);
 * - the closed dialog is display:none, so it is inert to keyboard and screen
 *   readers, and no-JS visitors get the drawer's links through a `<noscript>`
 *   fallback for the mobile breakpoint.
 *
 * The drawer's motion (ticket #60) lives in `globals.css` inside
 * `prefers-reduced-motion: no-preference`; under `reduce` it opens and closes
 * in one frame and the links are never motion-gated.
 */

const DRAWER_ID = "menu-mobile"

/** Is `href` the section the visitor is in? Domain children mark their parent. */
function isCurrentSection(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/"
  return pathname === href || pathname.startsWith(`${href}/`)
}

export interface SiteNavigationProps {
  readonly items: readonly NavigationItem[]
  readonly utilities: readonly NavigationItem[]
  readonly contactEmail: string
  readonly contactMailto: string
  readonly base: string
}

export function SiteNavigation({
  items,
  utilities,
  contactEmail,
  contactMailto,
  base,
}: SiteNavigationProps) {
  const pathname = usePathname() ?? "/"
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const drawerRef = useRef<HTMLDialogElement>(null)

  // Open/close the native modal. The page scroll lock is CSS: see globals.css.
  useEffect(() => {
    const drawer = drawerRef.current
    if (!drawer) return

    if (open) {
      if (!drawer.open) drawer.showModal()
      return
    }

    if (drawer.open) drawer.close()
  }, [open])

  function closeDrawer() {
    setOpen(false)
    triggerRef.current?.focus()
  }

  return (
    <>
      <nav
        aria-label="Navigation principale"
        className="hidden items-center gap-7 lg:flex"
      >
        {items.map((item) => {
          const current = isCurrentSection(item.href, pathname)
          return (
            <Link
              key={item.key}
              href={item.href}
              aria-current={current ? "page" : undefined}
              className="relative inline-flex min-h-11 items-center text-sm font-medium text-body transition-[color,opacity] duration-150 ease-out hover:text-ink active:text-ink active:opacity-70 aria-[current=page]:text-ink"
            >
              {/*
               * The underline is anchored to the label, not to the padded link
               * box: the link's 44 px hit area grows around the text while the
               * rule keeps its exact 1 px position 6 px under the label (#59).
               */}
              <span className="relative">
                {item.label}
                {current ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[7px] h-px bg-ink"
                  />
                ) : null}
              </span>
            </Link>
          )
        })}
      </nav>

      <Button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={DRAWER_ID}
        aria-label="Ouvrir le menu"
        onClick={() => setOpen(true)}
        variant="outline"
        size="icon"
        className="lg:hidden"
      >
        <HugeiconsIcon icon={Menu01Icon} strokeWidth={1.4} className="size-6" />
      </Button>

      <dialog
        id={DRAWER_ID}
        ref={drawerRef}
        aria-label="Menu"
        onClose={closeDrawer}
        className="site-drawer m-0 h-svh max-h-none w-screen max-w-none border-0 bg-surface p-0 text-ink"
      >
        <div className="site-drawer-surface flex h-full flex-col">
          <div className="flex items-center justify-between">
            <Link
              href="/"
              aria-label="HAY2010 — accueil"
              onClick={closeDrawer}
              className="site-drawer-logo flex shrink-0 items-center"
            >
              <SiteLogo />
            </Link>
            <Button
              type="button"
              aria-label="Fermer le menu"
              onClick={() => drawerRef.current?.close()}
              variant="outline"
              size="icon"
            >
              <HugeiconsIcon
                icon={Cancel01Icon}
                strokeWidth={1.4}
                className="size-6"
              />
            </Button>
          </div>

          <nav
            aria-label="Navigation mobile"
            className="mbs-10 flex flex-col gap-1"
          >
            {items.map((item) => (
              <Link
                key={item.key}
                href={item.href}
                onClick={closeDrawer}
                aria-current={
                  isCurrentSection(item.href, pathname) ? "page" : undefined
                }
                className="border-be border-line/70 py-4 font-heading text-2xl font-medium text-ink aria-[current=page]:text-copper"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          {utilities.length > 0 ? (
            <nav
              aria-label="Informations"
              className="mbs-6 flex flex-col gap-2"
            >
              {utilities.map((item) => (
                <Link
                  key={item.key}
                  href={item.href}
                  onClick={closeDrawer}
                  className="text-sm font-medium text-body hover:text-ink"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          ) : null}

          <p className="mbs-auto border-bs border-line pbs-6 text-sm text-body">
            {base} ·{" "}
            <a
              href={contactMailto}
              className="font-medium text-ink underline decoration-line underline-offset-4 transition-colors hover:decoration-ink"
            >
              {contactEmail}
            </a>
          </p>
        </div>
      </dialog>

      {/*
       * No-JS fallback: without JavaScript the dialog cannot be opened, so the
       * drawer's links would be unreachable on mobile. Keep them in the flow at
       * the mobile breakpoint instead (the desktop row is unaffected).
       */}
      <noscript>
        <style>{`
          @media (max-width: 1023px) {
            #${DRAWER_ID} { display: block; position: static; width: auto; height: auto; opacity: 1; translate: none; }
            #${DRAWER_ID} > div { height: auto; }
            #${DRAWER_ID} button { display: none; }
          }
        `}</style>
      </noscript>
    </>
  )
}
