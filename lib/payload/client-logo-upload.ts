/**
 * Logo client upload validation (#70, spec #68) — every user-facing upload
 * error, localized.
 *
 * A Logo client is served as uploaded (SVG, transparent PNG or WebP). Payload
 * 3.94 still sniffs magic bytes and sanitises SVG XML in
 * `generateFileData → checkFileRestrictions`, which is useful defence in depth —
 * but that core check runs **after** the collection `beforeOperation` hook
 * (`create.js:73`) and **before** `beforeValidate` (`create.js:135` vs `:183`),
 * and its messages (`Invalid MIME type: image/jpeg.`,
 * `SVG file contains potentially harmful content.`) are English regardless of
 * the admin language. A `beforeValidate`-only hook would therefore arrive too
 * late, and a format/SVG error would escape unlocalized (story 22).
 *
 * So this module owns one `beforeOperation` hook for BOTH create and update:
 * it runs before Payload's own file checks and rejects with a localized
 * `ValidationError({ errors: [{ message, path: "file" }] })`, which attaches the
 * message to the upload input in the admin form and to the `file` field in the
 * REST body. Three rules, each with its own concrete message so callers (and
 * tests) can tell them apart:
 *
 * 1. the 500 KB hard ceiling (512,000 bytes) on the uploaded buffer;
 * 2. a declared MIME outside the allow-list, or magic bytes that do not match
 *    the declared type (a renamed JPG is still refused);
 * 3. an SVG carrying script, an inline `on*` handler, `<foreignObject>` or a
 *    `javascript:` URI.
 *
 * `req.file` is populated by the multipart parser before collection hooks on
 * both paths (verified in 3.94.2: `create.js:38` and `update.js:43` read it
 * ahead of `buildBeforeOperation`). The `!req.file` guard keeps metadata-only
 * PATCHes (rename, Active/Hidden toggle) out of all three rules. Rejecting in
 * `beforeOperation` also means an oversized/unsafe replacement never reaches
 * `updateDocument`'s deletion of the file it would have replaced, so the live
 * Accueil keeps serving the original mark.
 */
import { ValidationError } from "payload"
import type { CollectionBeforeOperationHook, PayloadRequest } from "payload"

/** Hard ceiling of a Logo client mark: 500 KB, i.e. 512,000 bytes (spec #68). */
export const CLIENT_LOGO_MAX_BYTES = 512_000

/** The only formats a Logo client may be uploaded as. */
const ALLOWED_MIME_TYPES = ["image/svg+xml", "image/png", "image/webp"] as const

type Language = "fr" | "en"
type Rule = "size" | "format" | "unsafeSvg"

/** One concrete message per rule per language; French is the fallback. */
const MESSAGES: Readonly<Record<Rule, Readonly<Record<Language, string>>>> = {
  size: {
    fr: "Fichier trop volumineux : 500 Ko maximum (512 000 octets).",
    en: "File too large: 500 KB maximum (512,000 bytes).",
  },
  format: {
    fr: "Format non pris en charge : seuls les logos SVG, PNG ou WebP sont acceptés.",
    en: "Unsupported format: only SVG, PNG or WebP logos are accepted.",
  },
  unsafeSvg: {
    fr: "Logo SVG refusé : le fichier contient du code ou des éléments non sûrs (script, gestionnaire d’événements, foreignObject ou URI javascript:).",
    en: "Unsafe SVG rejected: the file contains script, event handler, foreignObject or javascript: URI content.",
  },
}

/** The admin UI language, French unless it is English. */
function messageLanguage(language: string | undefined): Language {
  return typeof language === "string" && language.startsWith("en") ? "en" : "fr"
}

function reject(message: string): never {
  throw new ValidationError({ errors: [{ message, path: "file" }] })
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

/** The bytes really are a PNG, not merely named `*.png`. */
function isPng(bytes: Buffer): boolean {
  return bytes.length >= PNG_SIGNATURE.length && bytes.subarray(0, 8).equals(PNG_SIGNATURE)
}

/** The bytes really are a WebP: a RIFF container with `WEBP` at offset 8. */
function isWebp(bytes: Buffer): boolean {
  return (
    bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  )
}

/** An SVG root after an optional XML declaration, carrying its `xmlns`. */
function isSvg(bytes: Buffer): boolean {
  const root = /^\s*(?:<\?xml[^>]*\?>\s*)?<svg\b([^>]*)>/iu.exec(bytes.toString("utf8"))
  return root !== null && /\bxmlns\s*=/iu.test(root[1])
}

/** Declared MIME must be allowed AND match what the bytes actually are. */
function matchesDeclaredFormat(mimeType: string, bytes: Buffer): boolean {
  if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(mimeType)) return false
  if (mimeType === "image/png") return isPng(bytes)
  if (mimeType === "image/webp") return isWebp(bytes)
  return isSvg(bytes)
}

/** Script, inline event handler, foreignObject or a `javascript:` URI. */
function hasUnsafeSvg(bytes: Buffer): boolean {
  const source = bytes.toString("utf8")
  return (
    /<script/iu.test(source) ||
    /\son[a-z]+\s*=/iu.test(source) ||
    /<foreignobject/iu.test(source) ||
    /javascript:/iu.test(source)
  )
}

/**
 * The single upload gate, registered in `beforeOperation` only (see the module
 * comment for why that is the earliest safe point in Payload 3.94).
 */
export const validateClientLogoUpload: CollectionBeforeOperationHook = ({ req }) => {
  const file: PayloadRequest["file"] = req.file
  // A metadata-only PATCH carries no new upload: nothing to validate.
  if (!file) return

  const message = (rule: Rule): string => MESSAGES[rule][messageLanguage(req.i18n?.language)]
  const bytes = file.data ?? Buffer.alloc(0)
  const sizeBytes = typeof file.size === "number" ? file.size : bytes.length

  if (sizeBytes > CLIENT_LOGO_MAX_BYTES) reject(message("size"))
  if (!matchesDeclaredFormat(file.mimetype, bytes)) reject(message("format"))
  if (file.mimetype === "image/svg+xml" && hasUnsafeSvg(bytes)) reject(message("unsafeSvg"))
}
