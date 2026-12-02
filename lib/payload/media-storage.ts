/**
 * Media object lifecycle — the bytes, not the plugin options.
 *
 * `lib/payload/storage.ts` decides *where* an upload lands (bucket, endpoint,
 * public URL). This module decides *when a stored object must stop existing*,
 * and enforces the two promises the public bucket makes:
 *
 * 1. **Deleting a record deletes its objects.** Payload's own `afterDelete` in
 *    `@payloadcms/plugin-cloud-storage` already does this; nothing here repeats
 *    it.
 * 2. **Withdrawing an image deletes its objects.** This is the one the plugin
 *    cannot do, because `rightsStatus: revoked` is a field change, not a
 *    delete — and `disablePayloadAccessControl: true` means no Payload route
 *    stands between the world and the bucket. See `purgeOnRevoke`.
 *
 * Removing an image from a page (a hero slot, a gallery) is **not** a
 * withdrawal: the record stays in the library, other pages may still use it,
 * and the file must survive. Only the two events above destroy bytes.
 *
 * Versioning: R2 exposes no version-control surface (no API, no CLI command),
 * so `DeleteObject` is a permanent delete on an unversioned bucket. If object
 * versioning is ever enabled outside this codebase, a revoked image's prior
 * versions would survive the delete; `docs/adr/0004-*` records that limit.
 */
import {
  DeleteObjectCommand,
  S3Client,
  type S3ClientConfig,
} from "@aws-sdk/client-s3"
import type { CollectionBeforeChangeHook } from "payload"

import {
  readRuntimeConfig,
  type ObjectStorageConfig,
} from "@/lib/runtime-config"

/** The subset of an upload document this module needs. Prefix may be absent. */
export interface StoredUploadSource {
  readonly filename?: string | null
  readonly prefix?: string | null
  readonly sizes?: Readonly<
    Record<string, { readonly filename?: string | null } | null | undefined>
  > | null
}

/** Normalised object-key segment; blank and whitespace-only count as absent. */
function segment(value: string | null | undefined): string {
  return value?.trim().replace(/^\/+|\/+$/g, "") ?? ""
}

/**
 * Every object key one upload row owns: the original plus each generated size.
 *
 * Mirrors the key rules the plugin applies on write (`buildStoragePathData` in
 * `@payloadcms/plugin-cloud-storage`): a document prefix that is already inside
 * the collection prefix is used as-is, otherwise it is nested beneath it. The
 * `media` collection declares no collection prefix, `client-logos` declares
 * `client-logos` — pass the latter when purging logo uploads.
 *
 * Order is deterministic (original first, then sizes by name) so a test can
 * assert it without depending on object insertion order.
 */
export function storedUploadKeys(
  doc: StoredUploadSource,
  collectionPrefix = ""
): string[] {
  const collection = segment(collectionPrefix)
  const docPrefix = segment(doc.prefix)
  const withinCollection =
    !collection ||
    docPrefix === collection ||
    docPrefix.startsWith(`${collection}/`)
  const derivedPrefix = docPrefix && !withinCollection
    ? `${collection}/${docPrefix}`
    : docPrefix || collection

  const names = [
    doc.filename,
    ...Object.keys(doc.sizes ?? {})
      .sort()
      .map((size) => doc.sizes?.[size]?.filename),
  ]

  return names
    .map(segment)
    .filter((name) => name.length > 0)
    .map((name) => (derivedPrefix ? `${derivedPrefix}/${name}` : name))
}

/** An S3 client built from a validated, enabled `ObjectStorageConfig`. */
function storageClient(
  storage: Extract<ObjectStorageConfig, { enabled: true }>
): S3Client {
  const config: S3ClientConfig = {
    credentials: {
      accessKeyId: storage.accessKeyId,
      secretAccessKey: storage.secretAccessKey,
    },
    region: storage.region,
    endpoint: storage.endpoint,
    forcePathStyle: true,
  }
  return new S3Client(config)
}

/**
 * Delete the given object keys from the configured bucket.
 *
 * A no-op when object storage is disabled (dev, the merge gate, the disposable
 * Postgres check): the local-disk fallback deletes its own files, and there is
 * no bucket to talk to. Never throws for a missing key — S3 `DeleteObject` is
 * idempotent and a key that was never written must not block a revocation.
 */
export async function purgeStoredKeys(keys: readonly string[]): Promise<void> {
  const storage = readRuntimeConfig().storage
  if (!storage.enabled || keys.length === 0) return

  const client = storageClient(storage)
  try {
    await Promise.all(
      keys.map((key) =>
        client.send(
          new DeleteObjectCommand({ Bucket: storage.bucket, Key: key })
        )
      )
    )
  } finally {
    client.destroy()
  }
}

/**
 * Purge the objects of one upload row.
 *
 * Returns the keys it attempted, so the caller can log them on failure and a
 * test can assert the mapping without a network call.
 */
export async function purgeStoredUpload(
  doc: StoredUploadSource,
  collectionPrefix = ""
): Promise<string[]> {
  const keys = storedUploadKeys(doc, collectionPrefix)
  await purgeStoredKeys(keys)
  return keys
}

/** The value that means "the Administrateur withdrew the image". */
const REVOKED = "revoked"

/**
 * `beforeChange` hook for the `media` collection: withdrawing an image destroys
 * its bytes.
 *
 * Deliberately a `beforeChange` and not an `afterChange`: if the purge fails,
 * the save must fail with it and the record must keep its previous rights
 * status. An `afterChange` would commit `revoked` first, leaving the bytes
 * public under a record that claims they are withdrawn — the exact lie this
 * change exists to remove.
 *
 * The record itself survives with every evidence field intact: the rights
 * trail is the audit artefact, the photograph is the liability. Re-clearing a
 * revoked image therefore requires re-uploading the file.
 */
export const purgeOnRevoke: CollectionBeforeChangeHook = async ({
  data,
  originalDoc,
}) => {
  const next = data.rightsStatus ?? originalDoc?.rightsStatus
  const previous = originalDoc?.rightsStatus
  if (next !== REVOKED || previous === REVOKED) return data

  await purgeStoredUpload(originalDoc as StoredUploadSource)
  return data
}
