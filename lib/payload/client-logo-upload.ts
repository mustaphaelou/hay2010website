/**
 * Logo client upload validation (#70) — the one rule Payload does not own.
 *
 * A Logo client is served as uploaded (SVG, transparent PNG or WebP), so the
 * collection's `upload.mimeTypes` allow-list and Payload 3.94's pre-hook
 * inspection already reject everything else: `generateFileData →
 * checkFileRestrictions` sniffs magic bytes (a renamed JPG or a spoofed
 * `Content-Type` is refused) and sanitises the SVG XML (`<script>`, `on*`,
 * `<foreignObject>`, `javascript:` URIs, …) **before** any collection hook
 * runs, answering HTTP 400 with a `path: "file"` validation error.
 * Re-implementing those checks here would be unreachable code; their
 * behavioural proof is `tests/cms/client-logos-upload.test.ts`.
 *
 * What Payload does not offer is a per-collection file-size ceiling: these
 * hooks add the spec #68 hard maximum of 500 KB (512,000 bytes) on the uploaded
 * buffer, with a French default message and English when the admin UI language
 * is English. `path: "file"` attaches the message to the upload input in the
 * Payload admin form and to the `file` field in the REST validation body.
 *
 * Two hooks, one rule, because Payload's update path is destructive *before*
 * document validation:
 *
 * - `validateClientLogoUpload` (`beforeValidate`) is the create-path gate the
 *   ticket specifies. It runs after `generateFileData`, which is still before
 *   `uploadFiles`, so a rejected logo never reaches disk or the bucket.
 * - `validateClientLogoReplacement` (`beforeOperation`) guards *updates*.
 *   `updateDocument` calls `deleteAssociatedFiles` when a new file is present
 *   **before** the collection `beforeValidate` hooks run (verified in 3.94.2,
 *   `collections/operations/utilities/update.js:91` vs the collection hook
 *   call below it): a `beforeValidate`-only rejection would leave the record
 *   pointing at a deleted file and break the live Accueil. `beforeOperation`
 *   is the earliest collection hook, so refusing an oversized replacement
 *   there leaves the stored file, its bytes and the record untouched.
 *
 * The `!req.file` guard keeps metadata-only updates (rename, Active/Hidden
 * toggle) out of the size rule.
 */
import { ValidationError } from "payload"
import type {
  CollectionBeforeOperationHook,
  CollectionBeforeValidateHook,
  PayloadRequest,
} from "payload"

/** Hard ceiling of a Logo client mark: 500 KB, i.e. 512,000 bytes (spec #68). */
export const CLIENT_LOGO_MAX_BYTES = 512_000

const SIZE_MESSAGES = {
  fr: "Fichier trop volumineux : 500 Ko maximum (512 000 octets).",
  en: "File too large: 500 KB maximum (512,000 bytes).",
} as const

type Language = keyof typeof SIZE_MESSAGES

/** The admin UI language, French unless it is English. */
function messageLanguage(language: string | undefined): Language {
  return typeof language === "string" && language.startsWith("en") ? "en" : "fr"
}

/** The localized oversize message for one upload, or `null` when it fits. */
function oversizeMessage(
  file: PayloadRequest["file"],
  language: string | undefined
): string | null {
  if (!file) return null
  const sizeBytes = typeof file.size === "number" ? file.size : (file.data?.length ?? 0)
  return sizeBytes > CLIENT_LOGO_MAX_BYTES ? SIZE_MESSAGES[messageLanguage(language)] : null
}

function rejectOversize(message: string): never {
  throw new ValidationError({ errors: [{ message, path: "file" }] })
}

/** Create-path gate: the uploaded buffer must fit the 500 KB ceiling. */
export const validateClientLogoUpload: CollectionBeforeValidateHook = ({ data, req }) => {
  // A metadata-only PATCH carries no new upload: nothing to size-check.
  const message = oversizeMessage(req.file, req.i18n?.language)
  if (message) rejectOversize(message)
  return data
}

/**
 * Update-path gate, ahead of Payload's deletion of the replaced file (see the
 * module comment). Create operations are handled by `validateClientLogoUpload`
 * so the rule has a single owner per path.
 */
export const validateClientLogoReplacement: CollectionBeforeOperationHook = ({
  operation,
  req,
}) => {
  if (operation !== "update") return
  const message = oversizeMessage(req.file, req.i18n?.language)
  if (message) rejectOversize(message)
}
