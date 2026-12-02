/**
 * Upload size ceiling for the `media` collection.
 *
 * Payload 3.94 has **no** upload-size option: `UploadConfig` carries no
 * `maxFileSize`/`limits.fileSize`, and `checkFileRestrictions` only inspects
 * file types. The 20 MB ceiling the content model requires
 * (`docs/content/content-model.md` §5.8) is therefore enforced here, as a
 * `beforeChange` hook, instead of via collection config that does not exist.
 *
 * The ceiling matters twice over in this deployment: an unbounded upload is
 * buffered in the Node process (`sharp` re-encodes it for metadata stripping),
 * and the resulting object is written to a public bucket with no further
 * editorial review.
 */
import { ValidationError } from "payload"
import type { CollectionBeforeOperationHook } from "payload"

/** One upload, 20 MB. Kept as a named export so tests assert the real number. */
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024

/** The message the Administrateur sees, in the admin's language. */
const TOO_LARGE_MESSAGE =
  "Le fichier dépasse la limite de 20 Mo. Compressez l’image avant de l’envoyer."

/**
 * `beforeOperation` hook: reject an upload above the ceiling.
 *
 * `beforeOperation` is the earliest collection hook that sees `req.file`, and it
 * runs before Payload's `generateFileData` decodes the image and generates its
 * sizes. That ordering is the point: the ceiling bounds the work, not merely
 * the stored result. A `beforeChange` hook would reject only after the image had
 * already been decoded and resized.
 */
export const enforceUploadSize: CollectionBeforeOperationHook = ({ req }) => {
  const size = req.file?.size ?? req.file?.data?.byteLength
  if (typeof size !== "number" || size <= MAX_UPLOAD_BYTES) return

  throw new ValidationError({
    errors: [{ message: TOO_LARGE_MESSAGE, path: "file" }],
  })
}
