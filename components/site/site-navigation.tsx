"use client"

import {
  ArrowUpRight01Icon,
  Cancel01Icon,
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
 * The one header + navigation component, identical on every route: the brand
 * badge on the start, the published rubriques in a centered pill `<nav>`, then
 * the accent « Nous contacter » pill and (while the bar is narrower than
 * 64 rem) the menu trigger on the end.
 *
 * Only the surface treatment follows the page underneath:
 * - Accueil (`/`): the bar is an overlay on the navy hero, the badge is the
 *   white stencil and the pill is frosted glass;
 * - every other route: the bar is sticky and solid on paper, the badge is the
 *   full-colour artwork and the pill sits on navy.
 *
 * Structure, labels, active state and hit areas never differ between routes, so
 * a visitor sees the same navbar everywhere.
 *
 * The bar is its own size container: the switch between the inline pill and the
 * drawer trigger is a container query on the header's width (64 rem, i.e. the
 * 1024 px breakpoint at the default type size), so the bar answers the space it
 * actually has — including when a reader enlarges the root font size. The row
 * itself is one three-column grid at every width; the middle column is simply
 * empty while the pill is hidden.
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
  const overlay = pathname === "/"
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
      data-header-variant={overlay ? "hero-overlay" : "solid"}
      className={cn(
        "@container inset-bs-0 z-40",
        overlay
          ? "absolute inset-x-0 text-surface"
          : "sticky border-be border-line bg-surface"
      )}
    >
      <div
        className={cn(
          "mx-auto grid max-w-page grid-cols-[1fr_auto_1fr] items-center gap-4 px-gutter",
          overlay
            ? "min-h-[var(--header-height)] pbs-3 @5xl:pbs-5"
            : "h-[var(--header-height)]"
        )}
      >
        <Link
          href="/"
          aria-label="HAY2010 — accueil"
          className={cn(
            "col-start-1 flex shrink-0 items-center justify-self-start transition-[opacity] duration-150 ease-out active:opacity-80 motion-safe:transition-[opacity,scale] motion-safe:active:scale-[0.97]",
            overlay && "focus-visible:outline-surface"
          )}
        >
          <SiteLogo priority tone={overlay ? "white" : "color"} />
        </Link>

        <nav
          aria-label="Navigation principale"
          className={cn(
            "col-start-2 hidden items-center gap-1 justify-self-center rounded-full p-1 @5xl:flex",
            overlay
              ? "bg-surface/10 shadow-glass backdrop-blur-lg backdrop-saturate-150"
              : "bg-navy shadow-xs"
          )}
        >
          {items.map((item) => {
            const current = isCurrentSection(item.href, pathname)
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "relative inline-flex min-h-11 items-center rounded-full px-4 text-sm font-medium transition-[color,background-color,opacity] duration-150 ease-out focus-visible:outline-surface motion-safe:transition-[color,background-color,opacity,scale] motion-safe:active:scale-[0.97]",
                  current
                    ? "bg-surface text-navy shadow-xs active:opacity-90"
                    : "text-surface/85 hover:bg-surface/12 hover:text-surface active:opacity-80"
                )}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>

        <div className="col-start-3 flex items-center gap-2.5 justify-self-end">
          {contactItem ? (
            <Link
              href={contactItem.href}
              className={cn(
                "group/header-cta inline-flex min-h-11 shrink-0 items-center gap-3 rounded-full bg-orange py-1.5 ps-header-cta pe-1.5 text-sm font-semibold text-navy transition-[background-color,color,opacity] duration-150 ease-out active:opacity-90 motion-safe:transition-[background-color,color,opacity,scale] motion-safe:active:scale-[0.97]",
                overlay
                  ? "hover:bg-surface focus-visible:outline-surface"
                  : "hover:bg-navy hover:text-surface"
              )}
            >
              <span>
                <span className="hidden @[40rem]:inline">Nous contacter</span>
                <span className="@[40rem]:hidden">{contactItem.label}</span>
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full bg-navy text-surface motion-safe:transition-[translate,background-color,color] motion-safe:duration-150 motion-safe:ease-out motion-safe:group-hover/header-cta:translate-x-0.5 motion-safe:group-hover/header-cta:-translate-y-0.5",
                  !overlay &&
                    "group-hover/header-cta:bg-surface group-hover/header-cta:text-navy"
                )}
              >
                <HugeiconsIcon
                  icon={ArrowUpRight01Icon}
                  strokeWidth={1.6}
                  className="size-4"
                />
              </span>
            </Link>
          ) : null}

          <Button
            ref={triggerRef}
            type="button"
            aria-expanded={open}
            aria-controls={DRAWER_ID}
            aria-label="Ouvrir le menu"
            onClick={() => setOpen(true)}
            variant="outline"
            size="icon"
            className={cn(
              "active:opacity-80 @5xl:hidden",
              overlay &&
                "border-surface/15 bg-surface/10 text-surface shadow-glass backdrop-blur-lg hover:border-surface/35 hover:bg-surface/20 focus-visible:outline-surface"
            )}
          >
            <HugeiconsIcon
              icon={Menu01Icon}
              strokeWidth={1.4}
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
