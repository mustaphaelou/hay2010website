import { HugeiconsIcon } from "@hugeicons/react"
import {
  AlertCircleIcon,
  Download04Icon,
  File02Icon,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  formatDossierUpdatedAt,
  formatFileSize,
  formatMediaTypeLabel,
  normalizeMediaType,
  type SharedDocumentMeta,
} from "@/lib/client-portal"

function documentDownloadHref(dossierId: string, documentId: string): string {
  return `/api/espace-client/dossiers/${encodeURIComponent(dossierId)}/documents/${encodeURIComponent(documentId)}`
}

export function SharedDocumentsSection({
  dossierId,
  dossierReference,
  documents,
  unavailable,
}: {
  dossierId: string
  dossierReference: string
  documents: readonly SharedDocumentMeta[]
  unavailable: boolean
}) {
  return (
    <section aria-labelledby="documents-partages-titre">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>
              <h2 id="documents-partages-titre">Documents partagés</h2>
            </CardTitle>
            {!unavailable && documents.length > 0 ? (
              <Badge variant="secondary">
                {documents.length}{" "}
                {documents.length === 1 ? "document" : "documents"}
              </Badge>
            ) : null}
          </div>
          <CardDescription>
            Fichiers mis à disposition par HAY2010 pour le dossier{" "}
            <span className="font-medium tabular-nums text-ink">
              {dossierReference}
            </span>
            .
          </CardDescription>
        </CardHeader>
        <CardContent>
          {unavailable ? (
            <Alert variant="destructive">
              <HugeiconsIcon
                icon={AlertCircleIcon}
                strokeWidth={1.75}
                className="size-4"
              />
              <AlertTitle>Documents temporairement indisponibles</AlertTitle>
              <AlertDescription>
                La liste des documents partagés ne peut pas être consultée pour
                le moment. Aucune donnée de substitution n’est affichée.
                Veuillez réessayer dans quelques instants ou contacter{" "}
                <a
                  href="mailto:contact@hay2010.ma"
                  className="font-medium underline underline-offset-4"
                >
                  contact@hay2010.ma
                </a>
                .
              </AlertDescription>
            </Alert>
          ) : documents.length === 0 ? (
            <div className="flex flex-col items-start gap-2 rounded-[var(--radius-control)] border border-border bg-paper/60 p-5">
              <div className="flex size-9 items-center justify-center rounded-[var(--radius-control)] border border-border bg-surface text-subtle">
                <HugeiconsIcon
                  icon={File02Icon}
                  strokeWidth={1.75}
                  className="size-4"
                />
              </div>
              <p className="text-sm font-medium text-ink">
                Aucun document partagé pour ce dossier.
              </p>
              <p className="text-sm leading-relaxed text-subtle">
                Les documents transmis par HAY2010 pour ce dossier apparaîtront
                ici dès leur mise à disposition.
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-[var(--radius-control)] border border-border">
              {/* Desktop / tablet table */}
              <div className="hidden md:block">
                <Table stickyHeader>
                  <caption className="sr-only">
                    Documents partagés pour le dossier {dossierReference}, triés
                    du plus récent au plus ancien.
                  </caption>
                  <TableHeader sticky>
                    <TableRow>
                      <TableHead scope="col">Document</TableHead>
                      <TableHead scope="col">Type</TableHead>
                      <TableHead scope="col">Taille</TableHead>
                      <TableHead scope="col">Partagé le</TableHead>
                      <TableHead scope="col" className="text-right">
                        <span className="sr-only">Action</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {documents.map((doc) => {
                      const mime = normalizeMediaType(doc.mediaType)
                      return (
                        <TableRow key={doc.id} data-document-id={doc.id}>
                          <TableCell className="max-w-sm">
                            <div className="flex items-center gap-2.5">
                              <HugeiconsIcon
                                icon={File02Icon}
                                strokeWidth={1.75}
                                className="size-4 shrink-0 text-subtle"
                              />
                              <span className="break-words font-medium text-ink">
                                {doc.filename}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <Badge
                              variant="outline"
                              data-media-type={mime}
                              title={mime}
                            >
                              {formatMediaTypeLabel(doc.mediaType)}
                            </Badge>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <span className="tabular-nums text-subtle">
                              {formatFileSize(doc.sizeBytes)}
                            </span>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <time
                              dateTime={doc.sharedAt}
                              className="text-subtle"
                            >
                              {formatDossierUpdatedAt(doc.sharedAt)}
                            </time>
                          </TableCell>
                          <TableCell className="text-right">
                            <a
                              href={documentDownloadHref(dossierId, doc.id)}
                              download={doc.filename}
                              aria-label={`Télécharger ${doc.filename}`}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-control)] border border-border bg-surface px-3 text-sm font-medium whitespace-nowrap text-ink transition-colors duration-150 hover:bg-paper focus-visible:outline-electric"
                            >
                              <HugeiconsIcon
                                icon={Download04Icon}
                                strokeWidth={1.75}
                                className="size-4 shrink-0 text-subtle"
                              />
                              <span>Télécharger</span>
                            </a>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile stacked list */}
              <ul
                aria-label={`Documents partagés pour le dossier ${dossierReference}`}
                className="divide-y divide-border md:hidden"
              >
                {documents.map((doc) => {
                  const mime = normalizeMediaType(doc.mediaType)
                  return (
                    <li
                      key={doc.id}
                      data-document-id={doc.id}
                      className="flex flex-col gap-3 p-4"
                    >
                      <div className="flex items-start gap-2.5">
                        <HugeiconsIcon
                          icon={File02Icon}
                          strokeWidth={1.75}
                          className="mt-0.5 size-4 shrink-0 text-subtle"
                        />
                        <p className="break-words text-sm font-medium leading-snug text-ink">
                          {doc.filename}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-meta text-subtle">
                        <Badge
                          variant="outline"
                          data-media-type={mime}
                          title={mime}
                        >
                          {formatMediaTypeLabel(doc.mediaType)}
                        </Badge>
                        <span className="tabular-nums">
                          {formatFileSize(doc.sizeBytes)}
                        </span>
                        <time dateTime={doc.sharedAt}>
                          {formatDossierUpdatedAt(doc.sharedAt)}
                        </time>
                      </div>
                      <a
                        href={documentDownloadHref(dossierId, doc.id)}
                        download={doc.filename}
                        aria-label={`Télécharger ${doc.filename}`}
                        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-paper focus-visible:outline-electric"
                      >
                        <HugeiconsIcon
                          icon={Download04Icon}
                          strokeWidth={1.75}
                          className="size-4 shrink-0 text-subtle"
                        />
                        <span>Télécharger</span>
                      </a>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  )
}
