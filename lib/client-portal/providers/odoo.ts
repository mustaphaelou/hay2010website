/**
 * Read-only Odoo 19+/20 JSON-2 implementation of `ClientPortalSource`
 * (#185, ADR-0011).
 *
 * Wire contract (settled 2026-12-23):
 * - `POST {ODOO_URL}/json/2/{model}/{method}` with `Authorization: bearer`,
 *   `X-Odoo-Database`, `Content-Type: application/json; charset=utf-8` and
 *   `User-Agent: HAY2010-Website`.
 * - One `search_read` of `hay2010.dossier` per organisation, ordered
 *   `write_date desc, id desc`; the adapter sorts too.
 * - `hay2010.document` is visible only for an owned dossier and when
 *   `shared = true` and `revoked_at` is false/null.
 * - Downloads re-check dossier ownership and the shared document, then read
 *   `ir.attachment.datas` server-side and stream the decoded bytes.
 *
 * Every identifier is validated before any RPC. Malformed identifiers answer
 * `null` (404); upstream failure, malformed payloads, size mismatches and
 * timeouts throw `ClientPortalUnavailableError` (503) with a static message.
 * No credential, URL, database name or upstream error text ever leaves this
 * module, and there is no fallback to fixture data.
 */
import type { OdooClientPortalConfig } from "../../runtime-config"
import {
  ClientPortalUnavailableError,
  type ClientPortalSource,
  type DossierDetail,
  type DossierDetailField,
  type DossierKind,
  type DossierSummary,
  type SharedDocumentDownload,
  type SharedDocumentMeta,
} from "../types"

/** Server-side timeout for one JSON-2 call (no retries). */
export const ODOO_REQUEST_TIMEOUT_MS = 10_000
export const ODOO_USER_AGENT = "HAY2010-Website"

const DOSSIER_FIELDS = [
  "id",
  "organisation_ref",
  "kind",
  "reference",
  "title",
  "status_code",
  "status_label",
  "summary",
  "details",
  "write_date",
] as const

const DOCUMENT_FIELDS = [
  "id",
  "dossier_id",
  "shared",
  "revoked_at",
  "filename",
  "media_type",
  "size_bytes",
  "shared_at",
] as const

const DOCUMENT_OPEN_FIELDS = [...DOCUMENT_FIELDS, "attachment_id"] as const

/** A shared document is visible only while shared and not revoked. */
const SHARED_DOCUMENT_CONDITIONS = [
  ["shared", "=", true],
  ["revoked_at", "=", false],
] as const

const ODOO_DATETIME =
  /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?$/

type OdooRecord = Record<string, unknown>

interface DossierRow {
  readonly numericId: number
  readonly summary: DossierSummary
}

interface DocumentRow {
  readonly numericId: number
  readonly meta: SharedDocumentMeta
  readonly attachmentId: number | null
}

function unavailable(): never {
  throw new ClientPortalUnavailableError()
}

function isRecord(value: unknown): value is OdooRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function recordArray(value: unknown): OdooRecord[] {
  if (!Array.isArray(value)) unavailable()
  const records: OdooRecord[] = []
  for (const entry of value) {
    if (!isRecord(entry)) unavailable()
    records.push(entry)
  }
  return records
}

function positiveInteger(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? value
    : null
}

function requirePositiveInteger(value: unknown): number {
  const parsed = positiveInteger(value)
  if (parsed === null) unavailable()
  return parsed
}

/** A positive Odoo integer identifier from a route string, or null. */
function parseOdooIdentifier(value: string): number | null {
  if (typeof value !== "string" || !/^[1-9][0-9]{0,15}$/.test(value))
    return null
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null
}

/** Odoo many2one value: `[id, display_name]` in search_read/read results. */
function many2oneId(value: unknown): number | null {
  if (Array.isArray(value)) {
    return value.length > 0 ? positiveInteger(value[0]) : null
  }
  return positiveInteger(value)
}

function requireString(value: unknown): string {
  if (typeof value !== "string") unavailable()
  return value
}

function requireNonEmptyString(value: unknown): string {
  const text = requireString(value)
  if (text.trim().length === 0) unavailable()
  return text
}

function requireSizeBytes(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    unavailable()
  }
  return value
}

/** Odoo naive UTC datetime (`YYYY-MM-DD HH:MM:SS`) → ISO-8601 `…Z`. */
function odooDatetimeToIso(value: unknown): string {
  if (typeof value !== "string") unavailable()
  const match = ODOO_DATETIME.exec(value)
  if (!match) unavailable()
  const fraction = match[7] ? `.${match[7]}` : ""
  const parsed = Date.parse(
    `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6]}${fraction}Z`
  )
  if (Number.isNaN(parsed)) unavailable()
  const date = new Date(parsed)
  if (
    date.getUTCFullYear() !== Number(match[1]) ||
    date.getUTCMonth() + 1 !== Number(match[2]) ||
    date.getUTCDate() !== Number(match[3]) ||
    date.getUTCHours() !== Number(match[4]) ||
    date.getUTCMinutes() !== Number(match[5]) ||
    date.getUTCSeconds() !== Number(match[6])
  ) {
    unavailable()
  }
  return date.toISOString()
}

function parseDossierKind(value: unknown): DossierKind {
  if (value !== "request" && value !== "quote" && value !== "project") {
    unavailable()
  }
  return value
}

function parseDossierSummaryRow(
  row: OdooRecord,
  organisationRef: string
): DossierRow | null {
  if (typeof row.organisation_ref !== "string") unavailable()
  if (row.organisation_ref !== organisationRef) return null
  const numericId = requirePositiveInteger(row.id)
  const summary: DossierSummary = {
    id: String(numericId),
    kind: parseDossierKind(row.kind),
    reference: requireNonEmptyString(row.reference),
    title: requireNonEmptyString(row.title),
    status: {
      code: requireNonEmptyString(row.status_code),
      label: requireNonEmptyString(row.status_label),
    },
    updatedAt: odooDatetimeToIso(row.write_date),
  }
  return { numericId, summary }
}

function parseDossierDetails(value: unknown): DossierDetailField[] {
  if (!Array.isArray(value)) unavailable()
  return value.map((entry) => {
    if (!isRecord(entry)) unavailable()
    return {
      label: requireString(entry.label),
      value: requireString(entry.value),
    }
  })
}

function parseDossierDetailRow(
  row: OdooRecord,
  organisationRef: string
): DossierDetail | null {
  const summary = parseDossierSummaryRow(row, organisationRef)
  if (!summary) return null
  return {
    ...summary.summary,
    summary: requireString(row.summary),
    details: parseDossierDetails(row.details),
  }
}

function parseDocumentRow(
  row: OdooRecord,
  dossierId: number,
  requireAttachment: boolean
): DocumentRow | null {
  const relatedDossierId = many2oneId(row.dossier_id)
  if (relatedDossierId === null) unavailable()
  if (relatedDossierId !== dossierId) return null

  if (typeof row.shared !== "boolean") unavailable()
  if (!row.shared) return null
  // A revoked document (any truthy `revoked_at`) is never visible.
  if (row.revoked_at) return null

  const numericId = requirePositiveInteger(row.id)
  const meta: SharedDocumentMeta = {
    id: String(numericId),
    filename: requireNonEmptyString(row.filename),
    mediaType: requireNonEmptyString(row.media_type),
    sizeBytes: requireSizeBytes(row.size_bytes),
    sharedAt: odooDatetimeToIso(row.shared_at),
  }

  let attachmentId: number | null = null
  if (requireAttachment) {
    attachmentId = many2oneId(row.attachment_id)
    if (attachmentId === null) unavailable()
  }

  return { numericId, meta, attachmentId }
}

function isUsableOrganisationRef(value: string): boolean {
  return typeof value === "string" && value.trim().length > 0
}

function decodeBase64(datas: string): Uint8Array | null {
  const compact = datas.replace(/\s+/g, "")
  if (compact.length % 4 !== 0) return null
  if (
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
      compact
    )
  ) {
    return null
  }
  const bytes = Buffer.from(compact, "base64")
  // Reject non-canonical encodings instead of silently accepting junk.
  if (bytes.toString("base64") !== compact) return null
  return new Uint8Array(bytes)
}

function toByteStream(bytes: Uint8Array): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes)
      controller.close()
    },
  })
}

/**
 * Call one JSON-2 method. Every transport, HTTP or decoding failure becomes
 * the static safe `ClientPortalUnavailableError`; the API key never appears in
 * a message, cause or log.
 */
async function callOdooJson2(
  baseUrl: string,
  config: OdooClientPortalConfig,
  model: string,
  method: string,
  params: Record<string, unknown>
): Promise<unknown> {
  const endpoint = `${baseUrl}/json/2/${encodeURIComponent(model)}/${encodeURIComponent(method)}`
  let response: Response
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `bearer ${config.apiKey}`,
        "X-Odoo-Database": config.database,
        "Content-Type": "application/json; charset=utf-8",
        "User-Agent": ODOO_USER_AGENT,
      },
      body: JSON.stringify(params),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(ODOO_REQUEST_TIMEOUT_MS),
    })
  } catch {
    unavailable()
  }

  if (!response.ok) {
    try {
      await response.body?.cancel()
    } catch {
      // The response is already unusable; keep the static error below.
    }
    unavailable()
  }

  try {
    return await response.json()
  } catch {
    unavailable()
  }
}

/**
 * Build a fresh `ClientPortalSource` bound to one validated Odoo connection.
 * The connection is expected to come from `RuntimeConfig.clientPortal.odoo`.
 */
export function createOdooClientPortalSource(
  config: OdooClientPortalConfig
): ClientPortalSource {
  const baseUrl = config.url.replace(/\/+$/, "")

  async function searchRead(
    model: string,
    params: Record<string, unknown>
  ): Promise<OdooRecord[]> {
    return recordArray(
      await callOdooJson2(baseUrl, config, model, "search_read", params)
    )
  }

  async function fetchDossierRows(
    organisationRef: string,
    dossierId?: number
  ): Promise<OdooRecord[]> {
    const domain: unknown[] = [["organisation_ref", "=", organisationRef]]
    if (dossierId !== undefined) domain.push(["id", "=", dossierId])
    const rows = await searchRead("hay2010.dossier", {
      domain,
      fields: [...DOSSIER_FIELDS],
      order: "write_date desc, id desc",
    })
    // Defence in depth: never rely on the upstream domain filter alone.
    const authorised: OdooRecord[] = []
    for (const row of rows) {
      if (typeof row.organisation_ref !== "string") unavailable()
      if (row.organisation_ref !== organisationRef) continue
      if (dossierId !== undefined) {
        // The response must carry the exact requested dossier id; a different
        // valid id is treated as not found, a malformed id as unavailable.
        if (requirePositiveInteger(row.id) !== dossierId) continue
      }
      authorised.push(row)
    }
    return authorised
  }

  function sharedDocumentDomain(
    dossierId: number,
    documentId?: number
  ): unknown[] {
    const domain: unknown[] = []
    if (documentId !== undefined) domain.push(["id", "=", documentId])
    domain.push(["dossier_id", "=", dossierId])
    for (const [field, operator, value] of SHARED_DOCUMENT_CONDITIONS) {
      domain.push([field, operator, value])
    }
    return domain
  }

  async function fetchDocumentRows(
    dossierId: number,
    domain: unknown[],
    fields: readonly string[]
  ): Promise<OdooRecord[]> {
    return searchRead("hay2010.document", {
      domain,
      fields: [...fields],
      order: "shared_at desc, id desc",
    })
  }

  function sortNewestFirst<T>(
    rows: T[],
    timestampOf: (row: T) => string,
    numericIdOf: (row: T) => number
  ): T[] {
    return rows.sort(
      (left, right) =>
        Date.parse(timestampOf(right)) - Date.parse(timestampOf(left)) ||
        numericIdOf(right) - numericIdOf(left)
    )
  }

  return {
    async listDossiers(
      organisationRef: string
    ): Promise<readonly DossierSummary[]> {
      if (!isUsableOrganisationRef(organisationRef)) return []
      const rows = await fetchDossierRows(organisationRef)
      const summaries: DossierRow[] = []
      for (const row of rows) {
        const parsed = parseDossierSummaryRow(row, organisationRef)
        if (parsed) summaries.push(parsed)
      }
      return sortNewestFirst(
        summaries,
        (row) => row.summary.updatedAt,
        (row) => row.numericId
      ).map((row) => row.summary)
    },

    async getDossier(
      organisationRef: string,
      dossierId: string
    ): Promise<DossierDetail | null> {
      if (!isUsableOrganisationRef(organisationRef)) return null
      const numericId = parseOdooIdentifier(dossierId)
      if (numericId === null) return null
      const rows = await fetchDossierRows(organisationRef, numericId)
      if (rows.length === 0) return null
      for (const row of rows) {
        const detail = parseDossierDetailRow(row, organisationRef)
        if (detail) return detail
      }
      return null
    },

    async listSharedDocuments(
      organisationRef: string,
      dossierId: string
    ): Promise<readonly SharedDocumentMeta[] | null> {
      if (!isUsableOrganisationRef(organisationRef)) return null
      const numericDossierId = parseOdooIdentifier(dossierId)
      if (numericDossierId === null) return null

      const dossierRows = await fetchDossierRows(
        organisationRef,
        numericDossierId
      )
      if (dossierRows.length === 0) return null

      const documentRows = await fetchDocumentRows(
        numericDossierId,
        sharedDocumentDomain(numericDossierId),
        DOCUMENT_FIELDS
      )
      const documents: DocumentRow[] = []
      for (const row of documentRows) {
        const parsed = parseDocumentRow(row, numericDossierId, false)
        if (parsed) documents.push(parsed)
      }
      return sortNewestFirst(
        documents,
        (row) => row.meta.sharedAt,
        (row) => row.numericId
      ).map((row) => row.meta)
    },

    async openSharedDocument(
      organisationRef: string,
      dossierId: string,
      documentId: string
    ): Promise<SharedDocumentDownload | null> {
      if (!isUsableOrganisationRef(organisationRef)) return null
      const numericDossierId = parseOdooIdentifier(dossierId)
      const numericDocumentId = parseOdooIdentifier(documentId)
      if (numericDossierId === null || numericDocumentId === null) return null

      // Re-check dossier ownership (organisation + id) before anything else.
      const dossierRows = await fetchDossierRows(
        organisationRef,
        numericDossierId
      )
      if (dossierRows.length === 0) return null

      // Re-check the shared document: id + dossier + shared/revoked.
      const documentRows = await fetchDocumentRows(
        numericDossierId,
        sharedDocumentDomain(numericDossierId, numericDocumentId),
        DOCUMENT_OPEN_FIELDS
      )
      let document: DocumentRow | null = null
      for (const row of documentRows) {
        const parsed = parseDocumentRow(row, numericDossierId, true)
        if (parsed && parsed.numericId === numericDocumentId) {
          document = parsed
        }
      }
      if (!document || document.attachmentId === null) return null

      const attachmentRecords = recordArray(
        await callOdooJson2(baseUrl, config, "ir.attachment", "read", {
          ids: [document.attachmentId],
          fields: ["datas"],
        })
      )
      const attachment = attachmentRecords.find(
        (record) => positiveInteger(record.id) === document.attachmentId
      )
      if (!attachment) unavailable()
      const datas = attachment.datas
      if (typeof datas !== "string") unavailable()
      const bytes = decodeBase64(datas)
      if (bytes === null) unavailable()
      if (bytes.byteLength !== document.meta.sizeBytes) unavailable()

      return {
        meta: document.meta,
        stream: toByteStream(bytes),
      }
    },
  }
}
