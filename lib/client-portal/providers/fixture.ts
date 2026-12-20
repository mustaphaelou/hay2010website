/**
 * Deterministic fixture implementation of `ClientPortalSource` (#183, ADR-0011).
 *
 * Used strictly in local development and tests (`CLIENT_PORTAL_SOURCE=fixture`
 * outside production). Never imported by `app/(client)/` or
 * `components/client/` — every caller goes through `getClientPortalSource()`.
 *
 * Corpus intentionally covers:
 * - `FIX-ORG-A`: request, quote and project dossiers stored in
 *   non-chronological order so descending `updatedAt` sorting is exercised;
 *   dossiers with shared documents, a dossier with zero shared documents, an
 *   internal unshared document (`shared: false`), and a revoked document
 *   (`shared: false`, `revokedAt` set) that must never surface.
 * - `FIX-ORG-B`: distinct dossier and shared document that must never leak to
 *   Org A (and vice versa).
 * - `FIX-ORG-EMPTY`: active organisation with zero dossiers.
 * - `FIX-ORG-UNAVAILABLE`: deterministic upstream failure throwing
 *   `ClientPortalUnavailableError` across every read method.
 */
import { ClientPortalUnavailableError } from "../errors"
import { isSafePortalIdentifier } from "../id"
import type {
  ClientPortalSource,
  DossierDetail,
  DossierSummary,
  SharedDocumentDownload,
  SharedDocumentMeta,
} from "../types"

interface FixtureDocumentRecord extends SharedDocumentMeta {
  readonly shared: boolean
  readonly revokedAt?: string
  readonly content: string
}

function buildMinimalPdf(title: string, line: string): string {
  const safe = (value: string) =>
    value
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\x20-\x7E]/g, " ")
      .replace(/[()\\]/g, "\\$&")
  const stream = `BT /F1 12 Tf 48 760 Td (${safe(title)}) Tj 0 -20 Td (${safe(line)}) Tj ET`
  const objects = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n",
    `4 0 obj << /Length ${stream.length} >> stream\n${stream}\nendstream endobj\n`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
  ]
  let body = "%PDF-1.4\n"
  const offsets: number[] = []
  for (const obj of objects) {
    offsets.push(body.length)
    body += obj
  }
  const xrefOffset = body.length
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const offset of offsets) {
    body += `${String(offset).padStart(10, "0")} 00000 n \n`
  }
  body += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  return body
}

function isDocumentShared(doc: FixtureDocumentRecord): boolean {
  return doc.shared === true && !doc.revokedAt
}

interface FixtureDossierRecord extends DossierDetail {
  readonly organisationRef: string
  readonly documents: readonly FixtureDocumentRecord[]
}

const UNAVAILABLE_ORG_REF = "FIX-ORG-UNAVAILABLE"

/**
 * Intentionally non-chronological order to verify that `listDossiers()` sorts
 * deterministically by `updatedAt` descending.
 */
const FIXTURE_DOSSIERS: readonly FixtureDossierRecord[] = [
  {
    organisationRef: "FIX-ORG-A",
    id: "dos-a-demande-eclairage",
    kind: "request",
    reference: "DEM-2026-014",
    title: "Remise à niveau de l’éclairage du site logistique",
    status: { code: "received", label: "Demande reçue" },
    updatedAt: "2026-12-08T09:15:00.000Z",
    summary:
      "Demande d’évaluation technique transmise par votre organisation pour la mise à niveau de l’éclairage des zones extérieures et de chargement.",
    details: [
      { label: "Domaine concerné", value: "Éclairage" },
      { label: "Site", value: "Zone logistique — Rabat (exemple)" },
      { label: "Nature", value: "Demande d’étude initiale" },
    ],
    documents: [],
  },
  {
    organisationRef: "FIX-ORG-A",
    id: "dos-a-projet-bt",
    kind: "project",
    reference: "PRJ-2026-003",
    title: "Renforcement de la distribution basse tension — Bâtiment Nord",
    status: { code: "in_progress", label: "En cours d’exécution" },
    updatedAt: "2026-12-18T14:30:00.000Z",
    summary:
      "Projet de réorganisation des tableaux divisionnaires et des départs basse tension du Bâtiment Nord, suivi en lecture seule dans cet espace.",
    details: [
      { label: "Domaine concerné", value: "Électricité & réseaux" },
      { label: "Site", value: "Bâtiment Nord — Rabat (exemple)" },
      { label: "Référent côté client", value: "Nadia Benali" },
      { label: "Mode de suivi", value: "Consultation seule" },
    ],
    documents: [
      {
        id: "doc-a-cctp",
        filename: "cctp-projet-prj-2026-003.pdf",
        mediaType: "application/pdf",
        sizeBytes: 0, // computed from `content` at read time
        sharedAt: "2026-12-18T15:10:00.000Z",
        shared: true,
        content: buildMinimalPdf(
          "HAY2010 - CCTP (fixture)",
          "Dossier : PRJ-2026-003 - Organisation : FIX-ORG-A"
        ),
      },
      {
        id: "doc-a-planning-pdf",
        filename: "planning-intervention-prj-2026-003.txt",
        mediaType: "text/plain; charset=utf-8",
        sizeBytes: 0, // computed from `content` at read time
        sharedAt: "2026-12-17T11:00:00.000Z",
        shared: true,
        content:
          "HAY2010 — Document de démonstration (fixture)\nDossier : PRJ-2026-003\nObjet : Synthèse partagée pour tests d’accès.\n",
      },
      {
        id: "doc-a-compte-rendu",
        filename: "compte-rendu-visite-2026-12-18.txt",
        mediaType: "text/plain; charset=utf-8",
        sizeBytes: 0,
        sharedAt: "2026-12-18T14:00:00.000Z",
        shared: true,
        content:
          "HAY2010 — Compte rendu de visite (fixture)\nDossier : PRJ-2026-003\nRéférence organisation : FIX-ORG-A\n",
      },
      {
        id: "doc-a-internal-note",
        filename: "note-interne-non-partagee.txt",
        mediaType: "text/plain; charset=utf-8",
        sizeBytes: 0,
        sharedAt: "2026-12-18T14:25:00.000Z",
        shared: false,
        content:
          "CONFIDENTIEL INTERNE — Ne doit jamais être exposé dans l’Espace client.",
      },
      {
        id: "doc-a-revoked-draft",
        filename: "ancien-bordereau-retire.pdf",
        mediaType: "application/pdf",
        sizeBytes: 0,
        sharedAt: "2026-12-12T09:00:00.000Z",
        shared: false,
        revokedAt: "2026-12-18T16:00:00.000Z",
        content: buildMinimalPdf(
          "ACCES RETIRE",
          "Ne doit jamais etre expose dans l'Espace client."
        ),
      },
    ],
  },
  {
    organisationRef: "FIX-ORG-A",
    id: "dos-a-devis-maintenance",
    kind: "quote",
    reference: "DEV-2026-041",
    title: "Maintenance préventive annuelle des groupes de climatisation",
    status: { code: "under_review", label: "En cours d’étude" },
    updatedAt: "2026-12-14T16:45:00.000Z",
    summary:
      "Proposition tarifaire transmise pour la maintenance préventive annuelle des équipements de froid et climatisation.",
    details: [
      { label: "Domaine concerné", value: "Maintenance & rénovation" },
      { label: "Site", value: "Siège administratif — Rabat (exemple)" },
      { label: "Validité du devis", value: "Communiquée sur le document source" },
    ],
    documents: [
      {
        id: "doc-a-devis-ref",
        filename: "recapitulatif-dev-2026-041.txt",
        mediaType: "text/plain; charset=utf-8",
        sizeBytes: 0,
        sharedAt: "2026-12-14T16:40:00.000Z",
        shared: true,
        content:
          "HAY2010 — Récapitulatif de devis (fixture)\nDossier : DEV-2026-041\n",
      },
    ],
  },
  {
    organisationRef: "FIX-ORG-B",
    id: "dos-b-devis-froid",
    kind: "quote",
    reference: "DEV-2026-088",
    title: "Remplacement de la centrale de traitement d’air — Atelier Bêta",
    status: { code: "sent", label: "Transmis" },
    updatedAt: "2026-12-16T10:20:00.000Z",
    summary:
      "Devis réservé exclusivement à Société Exemple Bêta concernant la centrale de traitement d’air.",
    details: [
      { label: "Domaine concerné", value: "Froid & climatisation" },
      { label: "Site", value: "Atelier Bêta — Témara (exemple)" },
      { label: "Référent côté client", value: "Karim Idrissi" },
    ],
    documents: [
      {
        id: "doc-b-devis-pdf",
        filename: "proposition-dev-2026-088-beta.txt",
        mediaType: "text/plain; charset=utf-8",
        sizeBytes: 0,
        sharedAt: "2026-12-16T10:15:00.000Z",
        shared: true,
        content:
          "HAY2010 — Proposition réservée à FIX-ORG-B (fixture)\nDossier : DEV-2026-088\n",
      },
    ],
  },
]

const encoder = new TextEncoder()

function toSummary(record: FixtureDossierRecord): DossierSummary {
  return {
    id: record.id,
    kind: record.kind,
    reference: record.reference,
    title: record.title,
    status: { code: record.status.code, label: record.status.label },
    updatedAt: record.updatedAt,
  }
}

function toDetail(record: FixtureDossierRecord): DossierDetail {
  return {
    ...toSummary(record),
    summary: record.summary,
    details: record.details.map((field) => ({
      label: field.label,
      value: field.value,
    })),
  }
}

function toDocumentMeta(doc: FixtureDocumentRecord): SharedDocumentMeta {
  const bytes = encoder.encode(doc.content)
  return {
    id: doc.id,
    filename: doc.filename,
    mediaType: doc.mediaType,
    sizeBytes: bytes.byteLength,
    sharedAt: doc.sharedAt,
  }
}

function findScopedDossier(
  organisationRef: string,
  dossierId: string
): FixtureDossierRecord | null {
  if (!isSafePortalIdentifier(dossierId)) return null
  return (
    FIXTURE_DOSSIERS.find(
      (record) =>
        record.organisationRef === organisationRef && record.id === dossierId
    ) ?? null
  )
}

function assertUpstreamAvailable(organisationRef: string): void {
  if (organisationRef === UNAVAILABLE_ORG_REF) {
    throw new ClientPortalUnavailableError()
  }
}

function createByteStream(bytes: Uint8Array): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes)
      controller.close()
    },
  })
}

/** Build a fresh, isolated fixture `ClientPortalSource` instance. */
export function createFixtureClientPortalSource(): ClientPortalSource {
  return {
    async listDossiers(
      organisationRef: string
    ): Promise<readonly DossierSummary[]> {
      assertUpstreamAvailable(organisationRef)
      if (!organisationRef || !isSafePortalIdentifier(organisationRef)) {
        return []
      }
      return FIXTURE_DOSSIERS.filter(
        (record) => record.organisationRef === organisationRef
      )
        .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
        .map(toSummary)
    },

    async getDossier(
      organisationRef: string,
      dossierId: string
    ): Promise<DossierDetail | null> {
      assertUpstreamAvailable(organisationRef)
      if (!organisationRef || !isSafePortalIdentifier(organisationRef)) {
        return null
      }
      const dossier = findScopedDossier(organisationRef, dossierId)
      return dossier ? toDetail(dossier) : null
    },

    async listSharedDocuments(
      organisationRef: string,
      dossierId: string
    ): Promise<readonly SharedDocumentMeta[] | null> {
      assertUpstreamAvailable(organisationRef)
      if (!organisationRef || !isSafePortalIdentifier(organisationRef)) {
        return null
      }
      const dossier = findScopedDossier(organisationRef, dossierId)
      if (!dossier) return null
      return dossier.documents
        .filter(isDocumentShared)
        .sort((a, b) => Date.parse(b.sharedAt) - Date.parse(a.sharedAt))
        .map(toDocumentMeta)
    },

    async openSharedDocument(
      organisationRef: string,
      dossierId: string,
      documentId: string
    ): Promise<SharedDocumentDownload | null> {
      assertUpstreamAvailable(organisationRef)
      if (
        !organisationRef ||
        !isSafePortalIdentifier(organisationRef) ||
        !isSafePortalIdentifier(documentId)
      ) {
        return null
      }
      const dossier = findScopedDossier(organisationRef, dossierId)
      if (!dossier) return null
      const doc = dossier.documents.find(
        (candidate) => candidate.id === documentId && isDocumentShared(candidate)
      )
      if (!doc) return null
      const bytes = encoder.encode(doc.content)
      return {
        meta: {
          id: doc.id,
          filename: doc.filename,
          mediaType: doc.mediaType,
          sizeBytes: bytes.byteLength,
          sharedAt: doc.sharedAt,
        },
        stream: createByteStream(bytes),
      }
    },
  }
}

let cachedFixtureSource: ClientPortalSource | null = null

/** Process-wide fixture source instance resolved by `getClientPortalSource()`. */
export function getFixtureClientPortalSource(): ClientPortalSource {
  cachedFixtureSource ??= createFixtureClientPortalSource()
  return cachedFixtureSource
}
