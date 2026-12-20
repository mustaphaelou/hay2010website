/**
 * Domain types and read-only source interface for the Espace client
 * (#183, ADR-0011).
 *
 * Zero write methods exist in v1. Every method receives the authorised
 * `organisationRef` derived server-side from the active client session —
 * never from a URL, query parameter or request body.
 */

/** Canonical kind of a **Dossier client**. */
export type DossierKind = "request" | "quote" | "project"

/** French display labels for each dossier kind. */
export const DOSSIER_KIND_LABELS: Readonly<Record<DossierKind, string>> = {
  request: "Demande",
  quote: "Devis",
  project: "Projet",
}

/** Opaque status pair supplied directly by the system of record. */
export interface DossierStatus {
  readonly code: string
  readonly label: string
}

/** Summary row rendered in the Espace client dossier list. */
export interface DossierSummary {
  readonly id: string
  readonly kind: DossierKind
  readonly reference: string
  readonly title: string
  readonly status: DossierStatus
  /** ISO-8601 timestamp of the latest source-side update. */
  readonly updatedAt: string
}

/** One neutral label/value detail field supplied by the source. */
export interface DossierDetailField {
  readonly label: string
  readonly value: string
}

/** Full read-only detail payload for a single **Dossier client**. */
export interface DossierDetail extends DossierSummary {
  readonly summary: string
  readonly details: readonly DossierDetailField[]
}

/** Metadata of one **Document partagé** explicitly exposed to the client. */
export interface SharedDocumentMeta {
  readonly id: string
  readonly filename: string
  readonly mediaType: string
  readonly sizeBytes: number
  /** ISO-8601 timestamp when the document was shared with the organisation. */
  readonly sharedAt: string
}

/** Streaming download handle returned by `openSharedDocument`. */
export interface SharedDocumentDownload {
  readonly meta: SharedDocumentMeta
  readonly stream: ReadableStream<Uint8Array>
}

/**
 * Single read-only boundary between the Espace client and the system of
 * record (fixture in local/tests, Odoo in #185).
 */
export interface ClientPortalSource {
  listDossiers(organisationRef: string): Promise<readonly DossierSummary[]>
  getDossier(
    organisationRef: string,
    dossierId: string
  ): Promise<DossierDetail | null>
  listSharedDocuments(
    organisationRef: string,
    dossierId: string
  ): Promise<readonly SharedDocumentMeta[] | null>
  openSharedDocument(
    organisationRef: string,
    dossierId: string,
    documentId: string
  ): Promise<SharedDocumentDownload | null>
}
