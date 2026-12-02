/**
 * Object storage for media — Cloudflare R2 through the S3 API
 * (`docs/hosting/deployment-decision.md` §4.3, content model §5.8).
 *
 * The plugin is configured from a validated `ObjectStorageConfig` (Runtime
 * Config, #79) and falls back to Payload's local-disk upload when `S3_BUCKET`
 * is unset (dev, the merge gate and the disposable-Postgres CMS verification
 * never need object storage).
 *
 * `alwaysInsertFields: true` is deliberate: it keeps the `_objectkey` column in
 * the generated schema whether or not S3 is enabled, so the committed
 * migrations are identical in every environment. Without it, a database
 * migrated without the plugin fails at runtime with
 * `column "_objectkey" does not exist` as soon as `S3_BUCKET` is set
 * (verified in the #29 research).
 */
import type { S3StorageOptions } from "@payloadcms/storage-s3"
import type { S3ClientConfig } from "@aws-sdk/client-s3"

import {
  readRuntimeConfig,
  type ObjectStorageConfig,
} from "@/lib/runtime-config"

/** Key of an upload inside the bucket: `prefix` folds into the object key. */
function objectKey(filename: string, prefix?: string | null): string {
  return prefix ? `${prefix}/${filename}` : filename
}

/**
 * Collection prefix of the Logo client uploads (#69). Kept next to the `media`
 * mapping so both upload collections live under their own key space in the
 * bucket (`client-logos/<filename>`).
 */
export const CLIENT_LOGOS_PREFIX = "client-logos"

/**
 * The S3 client configuration shared by the storage plugin and the
 * delete-on-revocation hook. One definition keeps the two clients talking to
 * the same bucket with the same signer, endpoint and path-style setting.
 */
export function s3ClientConfig(
  storage: ObjectStorageConfig
): S3ClientConfig {
  const active = storage.enabled ? storage : undefined
  return {
    credentials: {
      accessKeyId: active?.accessKeyId ?? "",
      secretAccessKey: active?.secretAccessKey ?? "",
    },
    region: active?.region ?? "auto",
    endpoint: active?.endpoint,
    forcePathStyle: true,
  }
}

/**
 * The exact `s3Storage()` options for this environment.
 *
 * R2 specifics (deployment decision §4.3): `region: 'auto'`, `forcePathStyle`,
 * uploads through `S3_ENDPOINT`, public reads through `S3_PUBLIC_URL`; R2
 * buckets are private, so the adapter must not serve through the Payload route
 * (`disablePayloadAccessControl: true`) but generate the public CDN URL.
 *
 * That last flag is why withdrawal must delete objects rather than rely on
 * access control: nothing of ours sits between a browser and the bucket. See
 * `lib/payload/media-storage.ts` and ADR-0004.
 */
export function s3StorageOptions(
  storage: ObjectStorageConfig = readRuntimeConfig().storage
): S3StorageOptions {
  const active = storage.enabled ? storage : undefined

  return {
    enabled: active !== undefined,
    // Constant schema in every environment — see the file header.
    alwaysInsertFields: true,
    bucket: active?.bucket ?? "",
    collections: {
      media: {
        disablePayloadAccessControl: true,
        generateFileURL: ({ filename, prefix }) =>
          active
            ? `${active.publicUrl}/${objectKey(filename, prefix)}`
            : objectKey(filename, prefix),
      },
      // Logo client uploads (#68/#69) live under their own prefix so the
      // operational trust-strip marks never mix with editorial photography.
      // Same rules as `media`: private R2 bucket, public CDN URL, no Payload
      // file route (`disablePayloadAccessControl: true`).
      "client-logos": {
        prefix: CLIENT_LOGOS_PREFIX,
        disablePayloadAccessControl: true,
        generateFileURL: ({ filename, prefix }) => {
          // A document prefix may already carry the collection prefix; an empty
          // one falls back to it, matching the plugin's storage-path rules.
          const key = objectKey(filename, prefix || CLIENT_LOGOS_PREFIX)
          return active ? `${active.publicUrl}/${key}` : key
        },
      },
    },
    config: s3ClientConfig(storage),
  }
}
