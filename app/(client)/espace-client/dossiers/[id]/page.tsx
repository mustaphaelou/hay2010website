import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  ArrowLeft01Icon,
  Calendar01Icon,
} from "@hugeicons/core-free-icons"

import { ClientShell } from "@/components/client/client-shell"
import {
  DossierKindBadge,
  DossierUnavailableState,
} from "@/components/client/dossier-states"
import { SharedDocumentsSection } from "@/components/client/shared-documents-section"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { getClientSession } from "@/lib/auth/client-session"
import {
  ClientPortalConfigurationError,
  ClientPortalUnavailableError,
  formatDossierUpdatedAt,
  getClientPortalSource,
  isSafePortalIdentifier,
  type DossierDetail,
  type SharedDocumentMeta,
} from "@/lib/client-portal"
import { inspectRuntimeConfig } from "@/lib/runtime-config"

export const metadata = {
  title: "Détail du dossier",
}

export default async function ClientDossierDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const inspection = inspectRuntimeConfig()
  if (!inspection.ok || !inspection.config.clientPortal.enabled) {
    notFound()
  }

  const session = await getClientSession()
  if (!session) {
    redirect("/espace-client/connexion")
  }

  const { id } = await params
  if (!isSafePortalIdentifier(id)) {
    notFound()
  }

  let dossier: DossierDetail | null = null
  let documents: readonly SharedDocumentMeta[] = []
  let unavailable = false
  let documentsUnavailable = false

  try {
    const source = getClientPortalSource(inspection.config)
    dossier = await source.getDossier(session.organisationRef, id)
    if (dossier) {
      try {
        const listed = await source.listSharedDocuments(
          session.organisationRef,
          id
        )
        if (listed === null) {
          dossier = null
        } else {
          documents = listed
        }
      } catch (docError) {
        if (
          docError instanceof ClientPortalUnavailableError ||
          docError instanceof ClientPortalConfigurationError
        ) {
          documentsUnavailable = true
        } else {
          throw docError
        }
      }
    }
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

  if (unavailable) {
    return (
      <ClientShell session={session} activeNav="dossier-detail">
        <DossierUnavailableState showBackLink />
      </ClientShell>
    )
  }

  if (!dossier) {
    notFound()
  }

  return (
    <ClientShell session={session} activeNav="dossier-detail">
      <div className="flex flex-col gap-8">
        <nav aria-label="Fil d’Ariane">
          <Link
            href="/espace-client"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-control)] text-sm font-medium text-ink underline-offset-4 hover:underline focus-visible:outline-electric"
          >
            <HugeiconsIcon
              icon={ArrowLeft01Icon}
              strokeWidth={1.75}
              className="size-4"
            />
            <span>Retour aux dossiers</span>
          </Link>
        </nav>

        <header className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <DossierKindBadge kind={dossier.kind} />
            <Badge variant="outline" data-status-code={dossier.status.code}>
              {dossier.status.label}
            </Badge>
          </div>
          <h1 className="text-title-sm font-medium text-ink">{dossier.title}</h1>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-subtle">
            <span className="font-medium tabular-nums text-ink">
              Référence{"\u00a0"}: {dossier.reference}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <HugeiconsIcon
                icon={Calendar01Icon}
                strokeWidth={1.75}
                className="size-4 shrink-0"
              />
              <span>
                Dernière mise à jour{"\u00a0"}:{" "}
                <time dateTime={dossier.updatedAt}>
                  {formatDossierUpdatedAt(dossier.updatedAt)}
                </time>
              </span>
            </span>
          </div>
        </header>

        <Card>
          <CardHeader>
            <CardTitle>Résumé</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="max-w-3xl text-copy leading-relaxed text-body">
              {dossier.summary}
            </p>
          </CardContent>
        </Card>

        {dossier.details.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>Informations du dossier</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
                {dossier.details.map((field) => (
                  <div
                    key={field.label}
                    className="flex flex-col gap-1 border-b border-border pb-4 last:border-b-0 sm:[&:nth-last-child(-n+2)]:border-b-0 sm:[&:nth-last-child(-n+2)]:pb-0"
                  >
                    <dt className="text-meta font-medium text-subtle">
                      {field.label}
                    </dt>
                    <dd className="text-sm font-medium text-ink">
                      {field.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
        ) : null}

        <SharedDocumentsSection
          dossierId={dossier.id}
          dossierReference={dossier.reference}
          documents={documents}
          unavailable={documentsUnavailable}
        />

        <Separator />

        <p className="text-sm leading-relaxed text-subtle">
          Ce dossier est affiché en lecture seule pour{" "}
          <strong className="font-medium text-ink">
            {session.organisationLabel}
          </strong>
          . Pour toute demande de précision, contactez HAY2010 à{" "}
          <a
            href="mailto:contact@hay2010.ma"
            className="font-medium text-ink underline underline-offset-4"
          >
            contact@hay2010.ma
          </a>
          .
        </p>
      </div>
    </ClientShell>
  )
}
