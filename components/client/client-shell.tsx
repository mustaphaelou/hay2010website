import Link from "next/link"
import type { ReactNode } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  Building01Icon,
  Folder01Icon,
  Mail01Icon,
  UserIcon,
} from "@hugeicons/core-free-icons"

import { SiteLogo } from "@/components/site/site-logo"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import type { ClientContactSession } from "@/lib/auth/client-policy"
import { cn } from "@/lib/utils"

import { ClientSignOutButton } from "./client-sign-out-button"

export type ClientShellNavKey = "dossiers" | "dossier-detail"

/**
 * Private Espace client shell (#182/#183, ADR-0011).
 *
 * - Unauthenticated (sign-in screen): minimal top bar, centered form container
 *   and support footer.
 * - Authenticated: responsive shadcn/ui dashboard layout with organisation
 *   scope identity, dossier navigation, contact identity and sign-out action.
 *   Uses HAY2010 tokens only — zero demo metrics, charts or public site chrome.
 */
export function ClientShell({
  session,
  activeNav = "dossiers",
  children,
}: {
  session?: ClientContactSession | null
  activeNav?: ClientShellNavKey
  children: ReactNode
}) {
  if (!session) {
    return (
      <div className="flex min-h-svh flex-col bg-surface text-foreground">
        <a href="#contenu" data-skip-link>
          Aller au contenu
        </a>
        <header className="border-b border-border bg-surface">
          <div className="mx-auto flex h-14 max-w-[var(--container-page)] items-center justify-between gap-4 px-[var(--spacing-gutter)]">
            <div className="flex items-center gap-3">
              <Link
                href="/espace-client/connexion"
                className="inline-flex items-center gap-3 rounded-[var(--radius-control)] focus-visible:outline-electric"
                aria-label="HAY2010 — Espace client"
              >
                <SiteLogo size="sm" priority />
              </Link>
              <Separator orientation="vertical" className="h-5" />
              <Badge variant="secondary">Espace client</Badge>
            </div>
          </div>
        </header>

        <main
          id="contenu"
          tabIndex={-1}
          className="mx-auto flex w-full max-w-[var(--container-page)] flex-1 flex-col px-[var(--spacing-gutter)] py-12"
        >
          {children}
        </main>

        <footer className="border-t border-border bg-surface py-6">
          <div className="mx-auto flex max-w-[var(--container-page)] flex-wrap items-center justify-between gap-3 px-[var(--spacing-gutter)] text-meta text-subtle">
            <p>
              Accès privé réservé aux contacts invités par HAY2010. Aucune
              inscription publique n’est disponible. Besoin d’aide{"\u00a0"}?{" "}
              <a
                href="mailto:contact@hay2010.ma"
                className="text-ink underline underline-offset-4"
              >
                contact@hay2010.ma
              </a>
              .
            </p>
          </div>
        </footer>
      </div>
    )
  }

  const dossiersActive =
    activeNav === "dossiers" || activeNav === "dossier-detail"

  return (
    <div className="flex min-h-svh flex-col bg-paper text-foreground lg:flex-row">
      <a href="#contenu" data-skip-link>
        Aller au contenu
      </a>

      {/* Desktop sidebar */}
      <aside className="hidden w-72 shrink-0 flex-col border-r border-border bg-surface lg:flex">
        <div className="flex h-14 items-center gap-3 border-b border-border px-5">
          <Link
            href="/espace-client"
            className="inline-flex items-center gap-3 rounded-[var(--radius-control)] focus-visible:outline-electric"
            aria-label="HAY2010 — Espace client"
          >
            <SiteLogo size="sm" priority />
          </Link>
          <Separator orientation="vertical" className="h-5" />
          <Badge variant="secondary">Espace client</Badge>
        </div>

        <div className="flex flex-1 flex-col gap-6 p-5">
          {/* Organisation scope */}
          <section
            aria-label="Organisation active"
            className="flex flex-col gap-2 rounded-[var(--radius-control)] border border-border bg-paper/70 p-3.5"
          >
            <div className="flex items-center gap-1.5 text-meta font-medium text-subtle">
              <HugeiconsIcon
                icon={Building01Icon}
                strokeWidth={1.75}
                className="size-3.5 shrink-0"
              />
              <span>Organisation client</span>
            </div>
            <p className="text-sm font-medium leading-snug text-ink">
              {session.organisationLabel}
            </p>
            <p className="text-meta tabular-nums text-subtle">
              Réf.{"\u00a0"}: {session.organisationRef}
            </p>
          </section>

          {/* Primary portal navigation */}
          <nav
            aria-label="Navigation de l’Espace client"
            className="flex flex-col gap-1"
          >
            <p className="mb-1 px-2 text-meta font-medium text-subtle">
              Consultation
            </p>
            <Link
              href="/espace-client"
              aria-current={activeNav === "dossiers" ? "page" : undefined}
              className={cn(
                "flex min-h-10 items-center gap-2.5 rounded-[var(--radius-control)] px-3 text-sm font-medium transition-colors duration-150 focus-visible:outline-electric",
                dossiersActive
                  ? "bg-paper text-ink"
                  : "text-body hover:bg-paper/60 hover:text-ink"
              )}
            >
              <HugeiconsIcon
                icon={Folder01Icon}
                strokeWidth={1.75}
                className={cn(
                  "size-4 shrink-0",
                  dossiersActive ? "text-electric" : "text-subtle"
                )}
              />
              <span>Dossiers</span>
            </Link>
          </nav>
        </div>

        {/* Contact identity & sign-out */}
        <div className="flex flex-col gap-3 border-t border-border p-5">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1.5 text-sm font-medium text-ink">
              <HugeiconsIcon
                icon={UserIcon}
                strokeWidth={1.75}
                className="size-4 shrink-0 text-subtle"
              />
              <span className="truncate">{session.name}</span>
            </div>
            <div className="flex items-center gap-1.5 text-meta text-subtle">
              <HugeiconsIcon
                icon={Mail01Icon}
                strokeWidth={1.75}
                className="size-3.5 shrink-0"
              />
              <span className="truncate">{session.email}</span>
            </div>
          </div>
          <ClientSignOutButton />
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar (mobile/tablet full header + desktop context bar) */}
        <header className="border-b border-border bg-surface">
          <div className="flex h-14 items-center justify-between gap-4 px-5 lg:px-8">
            <div className="flex min-w-0 items-center gap-3 lg:hidden">
              <Link
                href="/espace-client"
                className="inline-flex shrink-0 items-center rounded-[var(--radius-control)] focus-visible:outline-electric"
                aria-label="HAY2010 — Espace client"
              >
                <SiteLogo size="sm" priority />
              </Link>
              <Separator orientation="vertical" className="h-5" />
              <Badge variant="secondary">Espace client</Badge>
            </div>

            <div className="hidden min-w-0 items-center gap-2 text-sm text-subtle lg:flex">
              <span className="truncate font-medium text-ink">
                {session.organisationLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-meta">Lecture seule</span>
            </div>

            <div className="flex shrink-0 items-center gap-2 lg:hidden">
              <ClientSignOutButton />
            </div>
          </div>

          {/* Mobile/tablet organisation strip + navigation */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-paper/50 px-5 py-2.5 lg:hidden">
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-medium text-ink">
                {session.organisationLabel}
              </span>
              <span className="truncate text-meta text-subtle">
                {session.name} · {session.organisationRef}
              </span>
            </div>
            <nav aria-label="Navigation mobile de l’Espace client">
              <Link
                href="/espace-client"
                aria-current={activeNav === "dossiers" ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-control)] border border-border bg-surface px-3 text-sm font-medium text-ink focus-visible:outline-electric",
                  dossiersActive && "border-ink/30"
                )}
              >
                <HugeiconsIcon
                  icon={Folder01Icon}
                  strokeWidth={1.75}
                  className="size-4 text-electric"
                />
                <span>Dossiers</span>
              </Link>
            </nav>
          </div>
        </header>

        <main
          id="contenu"
          tabIndex={-1}
          className="mx-auto flex w-full max-w-[var(--container-page)] flex-1 flex-col px-5 py-8 lg:px-8 lg:py-10"
        >
          {children}
        </main>

        <footer className="border-t border-border bg-surface py-5">
          <div className="mx-auto flex max-w-[var(--container-page)] flex-wrap items-center justify-between gap-3 px-5 text-meta text-subtle lg:px-8">
            <p>
              Accès privé en lecture seule réservé aux contacts invités par
              HAY2010.
            </p>
            <p>
              Besoin d’aide{"\u00a0"}?{" "}
              <a
                href="mailto:contact@hay2010.ma"
                className="text-ink underline underline-offset-4"
              >
                contact@hay2010.ma
              </a>
            </p>
          </div>
        </footer>
      </div>
    </div>
  )
}
