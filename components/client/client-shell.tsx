import Link from "next/link"
import type { ReactNode } from "react"

import { SiteLogo } from "@/components/site/site-logo"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import type { ClientContactSession } from "@/lib/auth/client-policy"

import { ClientSignOutButton } from "./client-sign-out-button"

export function ClientShell({
  session,
  children,
}: {
  session?: ClientContactSession | null
  children: ReactNode
}) {
  return (
    <div className="flex min-h-svh flex-col bg-paper text-foreground">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-14 max-w-[var(--container-page)] items-center justify-between gap-4 px-[var(--spacing-gutter)]">
          <div className="flex items-center gap-3">
            <Link
              href={session ? "/espace-client" : "/espace-client/connexion"}
              className="inline-flex items-center gap-3 rounded-[var(--radius-control)] focus-visible:outline-electric"
              aria-label="HAY2010 — Espace client"
            >
              <SiteLogo size="sm" priority />
            </Link>
            <Separator orientation="vertical" className="h-5" />
            <Badge variant="secondary">Espace client</Badge>
          </div>
          {session ? <ClientSignOutButton /> : null}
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
          <p>Accès privé réservé aux contacts invités par HAY2010.</p>
          <p>
            Besoin d’aide ?{" "}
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
  )
}
