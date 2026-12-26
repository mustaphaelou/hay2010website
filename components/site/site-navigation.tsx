"use client"

import {
  ArrowRight02Icon,
  Cancel01Icon,
  Mail01Icon,
  Menu01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState } from "react"

import { SiteLogo } from "@/components/site/site-logo"
import { Button } from "@/components/ui/button"
import type { NavigationItem } from "@/lib/site/rubriques"
import { cn } from "@/lib/utils"

/**
 * The one header + navigation component, Tesla-like (ADR-0009 §2):
 *
 * - 56 px sticky, solid white bar; logotype at the start, five flat rubriques
 *   centred on desktop, a small utility icon cluster at the end;
 * - NO permanent header CTA. The blue commercial button belongs to the hero
 *   and the closing bands, where a visitor is actually deciding to act;
 * - the active rubrique is a quiet flat grey chip, not a coloured pill;
 * - below 64 rem the row switches — on the header's own inline size, not the
 *   viewport — to the drawer trigger and a full-screen native `<dialog>`.
 *
 * The published item list is computed on the server (gates applied there) and
 * passed as props; the only client-side concerns are the active route and the
 * drawer's open state.
 */

const DRAWER_ID = "menu-mobile"

/** Is `href` the section the visitor is in? Domain children mark their parent. */
function isCurrentSection(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/"
  return pathname === href || pathname.startsWith(`${href}/`)
}

/** Raise the scroll hairline once the page has moved (one rAF per scroll). */
function useScrolled(): boolean {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    let frame = 0

    const sync = () => {
      frame = 0
      const next = window.scrollY > 4
      setScrolled((previous) => (previous === next ? previous : next))
    }

    const onScroll = () => {
      if (frame === 0) frame = window.requestAnimationFrame(sync)
    }

    frame = window.requestAnimationFrame(sync)
    window.addEventListener("scroll", onScroll, { passive: true })

    return () => {
      window.removeEventListener("scroll", onScroll)
      if (frame !== 0) window.cancelAnimationFrame(frame)
    }
  }, [])

  return scrolled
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
  const scrolled = useScrolled()
  const contactItem = items.find((item) => item.href === "/contact") ?? null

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
    <header
      data-header-variant="solid"
      data-scrolled={scrolled ? "" : undefined}
      className="@container sticky inset-bs-0 z-40 bg-surface text-ink"
    >
      <div
        className="mx-auto grid h-[var(--header-height)] max-w-page grid-cols-[1fr_auto_1fr] items-center gap-3 px-gutter"
      >
        <Link
          href="/"
          aria-label="HAY2010 — accueil"
          className="col-start-1 flex shrink-0 items-center justify-self-start rounded-[var(--radius-control)] transition-[opacity] duration-150 ease-out active:opacity-80 motion-safe:transition-[opacity,scale] motion-safe:active:scale-[0.97]"
        >
          <SiteLogo priority size="sm" />
        </Link>

        <nav
          aria-label="Navigation principale"
          className="col-start-2 hidden items-center gap-1 justify-self-center @5xl:flex"
        >
          {items.map((item) => {
            const current = isCurrentSection(item.href, pathname)
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "relative inline-flex min-h-9 items-center rounded-[var(--radius-control)] px-3.5 text-sm font-medium transition-[color,background-color,opacity] duration-150 ease-out after:absolute after:-inset-y-1 after:inset-x-0 focus-visible:outline-electric motion-safe:transition-[color,background-color,opacity,scale] motion-safe:active:scale-[0.97]",
                  current
                    ? "bg-paper text-ink active:opacity-90"
                    : "text-ink/80 hover:bg-ink/5 hover:text-ink active:opacity-70"
                )}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>

        <div className="col-start-3 flex items-center gap-1 justify-self-end">
          {contactItem ? (
            <Link
              href={contactItem.href}
              aria-label="Nous contacter"
              className="hidden size-11 items-center justify-center rounded-[var(--radius-control)] text-ink/80 transition-[color,background-color,opacity] duration-150 ease-out hover:bg-ink/5 hover:text-ink focus-visible:outline-electric active:opacity-70 motion-safe:active:scale-[0.97] @5xl:inline-flex"
            >
              <HugeiconsIcon
                icon={Mail01Icon}
                strokeWidth={1.5}
                aria-hidden="true"
                className="size-5"
              />
            </Link>
          ) : null}

          <Button
            ref={triggerRef}
            type="button"
            aria-expanded={open}
            aria-controls={DRAWER_ID}
            aria-label="Ouvrir le menu"
            onClick={() => setOpen(true)}
            variant="ghost"
            square
            className="@5xl:hidden"
          >
            <HugeiconsIcon
              icon={Menu01Icon}
              strokeWidth={1.5}
              aria-hidden="true"
              className="size-6"
            />
          </Button>
        </div>
      </div>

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
              <SiteLogo size="sm" />
            </Link>
            <Button
              type="button"
              aria-label="Fermer le menu"
              onClick={() => drawerRef.current?.close()}
              variant="ghost"
              square
            >
              <HugeiconsIcon
                icon={Cancel01Icon}
                strokeWidth={1.5}
                aria-hidden="true"
                className="size-6"
              />
            </Button>
          </div>

          <nav
            aria-label="Navigation mobile"
            className="mbs-10 flex flex-col"
          >
            {items.map((item) => (
              <Link
                key={item.key}
                href={item.href}
                onClick={closeDrawer}
                aria-current={
                  isCurrentSection(item.href, pathname) ? "page" : undefined
                }
                className="group flex items-center justify-between gap-4 border-be border-line py-4 font-heading text-2xl font-medium tracking-tight text-ink aria-[current=page]:text-electric-deep"
              >
                <span>{item.label}</span>
                <HugeiconsIcon
                  icon={ArrowRight02Icon}
                  strokeWidth={1.5}
                  aria-hidden="true"
                  className="size-5 shrink-0 text-subtle/60 transition-[color,transform] duration-150 ease-out group-hover:text-electric motion-safe:group-hover:translate-x-0.5"
                />
              </Link>
            ))}
          </nav>

          {utilities.length > 0 ? (
            <nav aria-label="Informations" className="mbs-6 flex flex-col gap-1">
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

          <p className="mbs-auto flex flex-wrap items-center gap-x-1.5 border-bs border-line pbs-6 text-sm text-subtle">
            {base} ·{" "}
            <a
              href={contactMailto}
              className="inline-flex min-h-11 items-center font-medium text-ink underline decoration-line-strong underline-offset-4 transition-[color,text-decoration-color,opacity] duration-150 ease-out hover:decoration-ink active:opacity-70"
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
          @container (width < 64rem) {
            #${DRAWER_ID} { display: block; position: static; width: auto; height: auto; opacity: 1; translate: none; }
            #${DRAWER_ID} > div { height: auto; }
            #${DRAWER_ID} button { display: none; }
          }
        `}</style>
      </noscript>
    </header>
  )
}
