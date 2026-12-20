/**
 * Shared-document formatting and safe HTTP download header helpers
 * (#184, ADR-0011).
 */

const BASE_MIME_LABELS: Readonly<Record<string, string>> = {
  "application/pdf": "PDF",
  "text/plain": "Texte",
  "text/csv": "CSV",
  "image/png": "Image PNG",
  "image/jpeg": "Image JPEG",
  "image/webp": "Image WebP",
  "application/msword": "Document Word",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    "Document Word",
  "application/vnd.ms-excel": "Feuille Excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
    "Feuille Excel",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation":
    "Présentation",
  "application/vnd.oasis.opendocument.text": "Document texte",
  "application/vnd.oasis.opendocument.spreadsheet": "Feuille de calcul",
  "application/zip": "Archive ZIP",
  "application/octet-stream": "Fichier binaire",
}

const SAFE_DOWNLOAD_MEDIA_TYPES = new Set<string>(Object.keys(BASE_MIME_LABELS))

const FRENCH_NUMBER_ONE_DECIMAL = new Intl.NumberFormat("fr-FR", {
  maximumFractionDigits: 1,
})

function extractBaseMediaType(raw: string): string {
  if (typeof raw !== "string") return ""
  const base = raw.split(";")[0]?.trim().toLowerCase() ?? ""
  return /^[a-z0-9][a-z0-9.+-]*\/[a-z0-9][a-z0-9.+-]*$/.test(base) ? base : ""
}

/** Format a byte count using French SI units (`o`, `ko`, `Mo`, `Go`). */
export function formatFileSize(sizeBytes: number): string {
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) return "0 o"
  if (sizeBytes < 1_000) return `${Math.round(sizeBytes)} o`
  if (sizeBytes < 1_000_000) {
    return `${FRENCH_NUMBER_ONE_DECIMAL.format(sizeBytes / 1_000)} ko`
  }
  if (sizeBytes < 1_000_000_000) {
    return `${FRENCH_NUMBER_ONE_DECIMAL.format(sizeBytes / 1_000_000)} Mo`
  }
  return `${FRENCH_NUMBER_ONE_DECIMAL.format(sizeBytes / 1_000_000_000)} Go`
}

/** Return a clean French label (or parameter-free MIME type) for display. */
export function formatMediaTypeLabel(mediaType: string): string {
  const base = extractBaseMediaType(mediaType)
  if (!base) return "Fichier"
  return BASE_MIME_LABELS[base] ?? base
}

/** Return the normalized parameter-free MIME type for semantic attributes. */
export function normalizeMediaType(mediaType: string): string {
  return extractBaseMediaType(mediaType) || "application/octet-stream"
}

/**
 * Validate a source-supplied media type for HTTP download responses.
 * Never reflects arbitrary parameters or active content types (`text/html`,
 * `image/svg+xml`, scripts); unknown types fall back to
 * `application/octet-stream`.
 */
export function safeDownloadMediaType(raw: string): string {
  const base = extractBaseMediaType(raw)
  if (!base || !SAFE_DOWNLOAD_MEDIA_TYPES.has(base)) {
    return "application/octet-stream"
  }
  if (base === "text/plain") {
    return "text/plain; charset=utf-8"
  }
  return base
}

function encodeRfc5987(value: string): string {
  return encodeURIComponent(value).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  )
}

function sanitizeDownloadBasename(filename: string): string {
  if (typeof filename !== "string") return "document"
  // Remove control characters (including CR, LF and NUL) first.
  const withoutControl = filename.replace(/[\u0000-\u001f\u007f]+/g, "")
  // Strip any path prefix on either POSIX or Windows separators.
  const segments = withoutControl.split(/[\\/]+/)
  const rawLeaf = segments[segments.length - 1] ?? ""
  const cleaned = rawLeaf
    .replace(/\.\.+/g, ".")
    .replace(/["':;]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[. ]+/, "")
  if (!cleaned) return "document"
  return Array.from(cleaned).slice(0, 180).join("")
}

/**
 * Build a strict `Content-Disposition: attachment` header with both a safe
 * ASCII fallback `filename` and an RFC 5987 UTF-8 `filename*`.
 */
export function buildContentDispositionHeader(filename: string): string {
  const safeUnicode = sanitizeDownloadBasename(filename)
  const asciiFallback = safeUnicode
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, "_")
    .replace(/["\\/:;]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
  const finalAscii = asciiFallback || "document"
  return `attachment; filename="${finalAscii}"; filename*=UTF-8''${encodeRfc5987(safeUnicode)}`
}
