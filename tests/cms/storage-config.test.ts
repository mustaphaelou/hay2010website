/**
 * Object-storage configuration checks (no database, no network).
 *
 * The S3 plugin must map the deployment-decision §6.2 environment to Cloudflare
 * R2, and fall back to Payload's local disk when `S3_BUCKET` is unset. The
 * schema must NOT depend on that switch: `alwaysInsertFields` keeps
 * `_objectkey` in every environment, which is what makes the committed
 * migration identical in dev (local disk), CI and production (R2).
 */
import { describe, expect, it } from "vitest"

import { s3StorageOptions } from "../../lib/payload/storage"
import type { ObjectStorageConfig } from "../../lib/runtime-config"

/** Minimal `collection` argument of `generateFileURL` (it is unused by our mapper). */
const COLLECTION = {} as never

describe("object storage configuration", () => {
  it("falls back to the local disk without S3_BUCKET", () => {
    const options = s3StorageOptions({ enabled: false })

    expect(options.enabled).toBe(false)
    // Constant schema in every environment (see lib/payload/storage.ts).
    expect(options.alwaysInsertFields).toBe(true)
    expect(options.bucket).toBe("")
    expect(options.config.region).toBe("auto")
    expect(options.config.endpoint).toBeUndefined()
    expect(options.config.credentials).toEqual({
      accessKeyId: "",
      secretAccessKey: "",
    })
  })

  it("maps the R2 environment to the S3 plugin", () => {
    const storage: ObjectStorageConfig = {
      enabled: true,
      bucket: "hay2010-media",
      endpoint: "https://account.r2.cloudflarestorage.com",
      region: "auto",
      accessKeyId: "access-key",
      secretAccessKey: "secret-key",
      publicUrl: "https://media.hay2010.ma",
    }
    const options = s3StorageOptions(storage)

    expect(options.enabled).toBe(true)
    expect(options.bucket).toBe("hay2010-media")
    expect(options.config.region).toBe("auto")
    expect(options.config.forcePathStyle).toBe(true)
    expect(options.config.endpoint).toBe("https://account.r2.cloudflarestorage.com")
    expect(options.config.credentials).toEqual({
      accessKeyId: "access-key",
      secretAccessKey: "secret-key",
    })

    const media = options.collections.media
    if (!media || media === true) throw new Error("media storage options must be configured")
    expect(media.disablePayloadAccessControl).toBe(true)
    expect(
      media.generateFileURL?.({ collection: COLLECTION, filename: "photo.png", prefix: "hero" })
    ).toBe("https://media.hay2010.ma/hero/photo.png")
  })

  it("stores client logos under their own prefix, with public CDN URLs (#69)", () => {
    const options = s3StorageOptions({
      enabled: true,
      bucket: "hay2010-media",
      endpoint: "https://account.r2.cloudflarestorage.com",
      region: "auto",
      accessKeyId: "access-key",
      secretAccessKey: "secret-key",
      publicUrl: "https://media.hay2010.ma",
    })

    const logos = options.collections["client-logos"]
    if (!logos || logos === true)
      throw new Error("client-logos storage options must be configured")

    // The upload is served straight from the public CDN: the R2 bucket is
    // private, so the Payload file route must never be used (ADR-0003 keeps
    // logos operational, not rights-evidenced).
    expect(logos.disablePayloadAccessControl).toBe(true)
    expect(logos.prefix).toBe("client-logos")
    expect(
      logos.generateFileURL?.({
        collection: COLLECTION,
        filename: "acme.svg",
        prefix: logos.prefix ?? "client-logos",
      })
    ).toBe("https://media.hay2010.ma/client-logos/acme.svg")

    // The local-disk fallback and the storage-independent schema are unchanged.
    expect(options.alwaysInsertFields).toBe(true)
    expect(s3StorageOptions({ enabled: false }).enabled).toBe(false)
  })
})
