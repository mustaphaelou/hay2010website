import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  AlertCircleIcon,
  ArrowLeft01Icon,
  Folder02Icon,
} from "@hugeicons/core-free-icons"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { DOSSIER_KIND_LABELS, type DossierKind } from "@/lib/client-portal/types"

export function DossierKindBadge({ kind }: { kind: DossierKind }) {
  const variant =
    kind === "project"
      ? "accent"
      : kind === "quote"
        ? "secondary"
        : "outline"
  return <Badge variant={variant}>{DOSSIER_KIND_LABELS[kind]}</Badge>
}

export function DossierListEmptyState({
  organisationLabel,
}: {
  organisationLabel: string
}) {
  return (
    <Card>
      <CardHeader className="items-start">
        <div className="flex size-10 items-center justify-center rounded-[var(--radius-control)] border border-border bg-paper text-subtle">
          <HugeiconsIcon
            icon={Folder02Icon}
            strokeWidth={1.75}
            className="size-5"
          />
        </div>
        <CardTitle className="mt-2">Aucun dossier pour le moment</CardTitle>
        <CardDescription className="max-w-xl">
          Aucun dossier n’est actuellement disponible pour{" "}
          <strong className="font-medium text-ink">{organisationLabel}</strong>.
          Les demandes, devis et projets ouverts par HAY2010 apparaîtront
          automatiquement dans cet espace.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-sm leading-relaxed text-body">
          Si vous attendez un dossier en cours, contactez l’équipe HAY2010 à{" "}
          <a
            href="mailto:contact@hay2010.ma"
            className="font-medium text-ink underline underline-offset-4"
          >
            contact@hay2010.ma
          </a>
          .
        </p>
      </CardContent>
    </Card>
  )
}

export function DossierUnavailableState({
  showBackLink = false,
}: {
  showBackLink?: boolean
}) {
  return (
    <div className="flex flex-col gap-6">
      {showBackLink ? (
        <div>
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
        </div>
      ) : null}

      <Alert variant="destructive">
        <HugeiconsIcon
          icon={AlertCircleIcon}
          strokeWidth={1.75}
          className="size-4"
        />
        <AlertTitle>Service temporairement indisponible</AlertTitle>
        <AlertDescription>
          Les informations de vos dossiers ne peuvent pas être consultées pour
          le moment. Aucune donnée de substitution n’est affichée. Veuillez
          réessayer dans quelques instants ou contacter{" "}
          <a
            href="mailto:contact@hay2010.ma"
            className="font-medium underline underline-offset-4"
          >
            contact@hay2010.ma
          </a>
          .
        </AlertDescription>
      </Alert>
    </div>
  )
}

export function DossierListSkeleton() {
  return (
    <div
      className="overflow-hidden rounded-[var(--radius-control)] border border-border bg-card"
      aria-busy="true"
      aria-label="Chargement des dossiers"
    >
      <div className="border-b border-border bg-paper/60 px-4 py-3">
        <Skeleton className="h-4 w-full max-w-xl" />
      </div>
      <div className="divide-y divide-border">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div
            key={idx}
            className="flex flex-wrap items-center justify-between gap-4 p-4"
          >
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-4 w-64 max-w-full" />
            <Skeleton className="h-5 w-16" />
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-4 w-32" />
          </div>
        ))}
      </div>
    </div>
  )
}
