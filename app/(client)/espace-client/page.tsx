import { Suspense } from "react"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowRight01Icon } from "@hugeicons/core-free-icons"

import { ClientShell } from "@/components/client/client-shell"
import {
  DossierKindBadge,
  DossierListEmptyState,
  DossierListSkeleton,
  DossierUnavailableState,
} from "@/components/client/dossier-states"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import type { ClientContactSession } from "@/lib/auth/client-policy"
import { getClientSession } from "@/lib/auth/client-session"
import {
  ClientPortalConfigurationError,
  ClientPortalUnavailableError,
  formatDossierUpdatedAt,
  getClientPortalSource,
  type DossierSummary,
} from "@/lib/client-portal"
import { inspectRuntimeConfig, type RuntimeConfig } from "@/lib/runtime-config"

export const metadata = {
  title: "Dossiers",
}

async function DossierListSection({
  runtime,
  session,
}: {
  runtime: RuntimeConfig
  session: ClientContactSession
}) {
  let dossiers: readonly DossierSummary[] | null = null
  let unavailable = false

  try {
    const source = getClientPortalSource(runtime)
    dossiers = await source.listDossiers(session.organisationRef)
  } catch (error) {
    if (
      error instanceof ClientPortalUnavailableError ||
      error instanceof ClientPortalConfigurationError
    ) {
      unavailable = true
    } else {
      throw error
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <Badge variant="accent">Organisation vérifiée</Badge>
            {!unavailable && dossiers && dossiers.length > 0 ? (
              <Badge variant="secondary">
                {dossiers.length}{" "}
                {dossiers.length === 1 ? "dossier" : "dossiers"}
              </Badge>
            ) : null}
          </div>
          <h1 className="text-title-sm font-medium text-ink">Dossiers client</h1>
          <p className="max-w-2xl text-copy text-body">
            Suivi en lecture seule des demandes, devis et projets de{" "}
            <strong className="font-medium text-ink">
              {session.organisationLabel}
            </strong>
            .
          </p>
        </div>
      </header>

      {unavailable ? (
        <DossierUnavailableState />
      ) : !dossiers || dossiers.length === 0 ? (
        <DossierListEmptyState organisationLabel={session.organisationLabel} />
      ) : (
        <div className="overflow-hidden rounded-[var(--radius-control)] border border-border bg-card">
          {/* Desktop / tablet table */}
          <div className="hidden md:block">
            <Table>
              <caption className="sr-only">
                Liste des dossiers client de {session.organisationLabel}, triés
                du plus récent au plus ancien.
              </caption>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Référence</TableHead>
                  <TableHead scope="col">Titre</TableHead>
                  <TableHead scope="col">Type</TableHead>
                  <TableHead scope="col">Statut</TableHead>
                  <TableHead scope="col">Dernière mise à jour</TableHead>
                  <TableHead scope="col" className="text-right">
                    <span className="sr-only">Action</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dossiers.map((dossier) => (
                  <TableRow key={dossier.id} data-dossier-id={dossier.id}>
                    <TableCell className="whitespace-nowrap">
                      <span className="font-medium tabular-nums text-ink">
                        {dossier.reference}
                      </span>
                    </TableCell>
                    <TableCell className="max-w-sm">
                      <Link
                        href={`/espace-client/dossiers/${encodeURIComponent(dossier.id)}`}
                        className="rounded-[var(--radius-control)] font-medium text-ink underline-offset-4 hover:underline focus-visible:outline-electric"
                      >
                        {dossier.title}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <DossierKindBadge kind={dossier.kind} />
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        data-status-code={dossier.status.code}
                      >
                        {dossier.status.label}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <time dateTime={dossier.updatedAt} className="text-subtle">
                        {formatDossierUpdatedAt(dossier.updatedAt)}
                      </time>
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        href={`/espace-client/dossiers/${encodeURIComponent(dossier.id)}`}
                        aria-label={`Consulter le dossier ${dossier.reference}`}
                        className="inline-flex min-h-9 items-center gap-1 rounded-[var(--radius-control)] px-2 text-sm font-medium text-ink hover:bg-paper focus-visible:outline-electric"
                      >
                        <span>Consulter</span>
                        <HugeiconsIcon
                          icon={ArrowRight01Icon}
                          strokeWidth={1.75}
                          className="size-4 text-subtle"
                        />
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile stacked list */}
          <ul
            aria-label={`Dossiers de ${session.organisationLabel}`}
            className="divide-y divide-border md:hidden"
          >
            {dossiers.map((dossier) => (
              <li key={dossier.id} data-dossier-id={dossier.id}>
                <Link
                  href={`/espace-client/dossiers/${encodeURIComponent(dossier.id)}`}
                  className="flex flex-col gap-3 p-5 transition-colors duration-150 hover:bg-paper/60 focus-visible:outline-electric focus-visible:outline-offset-[-2px]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-meta font-medium tabular-nums text-subtle">
                      {dossier.reference}
                    </span>
                    <DossierKindBadge kind={dossier.kind} />
                  </div>
                  <p className="text-base font-medium leading-snug text-ink">
                    {dossier.title}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge
                      variant="outline"
                      data-status-code={dossier.status.code}
                    >
                      {dossier.status.label}
                    </Badge>
                    <time
                      dateTime={dossier.updatedAt}
                      className="text-meta text-subtle"
                    >
                      {formatDossierUpdatedAt(dossier.updatedAt)}
                    </time>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

export default async function ClientPortalHomePage() {
  const inspection = inspectRuntimeConfig()
  if (!inspection.ok || !inspection.config.clientPortal.enabled) {
    notFound()
  }

  // Run authentication before any Suspense boundary so unauthenticated requests
  // always return a real HTTP 307 redirect instead of a streamed 200 shell.
  const session = await getClientSession()
  if (!session) {
    redirect("/espace-client/connexion")
  }

  return (
    <ClientShell session={session} activeNav="dossiers">
      <Suspense fallback={<DossierListSkeleton />}>
        <DossierListSection runtime={inspection.config} session={session} />
      </Suspense>
    </ClientShell>
  )
}
