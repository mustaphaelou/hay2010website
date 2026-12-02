/**
 * Object-storage configuration checks (no database, no network).
 *
 * The S3 plugin must map the deployment environment to Cloudflare R2, and fall
 * back to Payload's local disk when `S3_BUCKET` is unset. The schema must NOT
 * depend on that switch: `alwaysInsertFields` keeps `_objectkey` in every
 * environment, which is what makes the committed migration identical in dev
 * (local disk), CI and production (R2).
 *
 * The public origin is asserted as a literal on purpose: it is a build-time
 * constant (`lib/payload/media-host.ts`) that `images.remotePatterns` depends
 * on, so moving it must be a deliberate edit here and in `next.config.ts`, not
 * something a refactor can silently drag along.
 */
import { describe, expect, it } from "vitest"

import { storedUploadKeys } from "../../lib/payload/media-storage"
import { s3StorageOptions } from "../../lib/payload/storage"
import type { ObjectStorageConfig } from "../../lib/runtime-config"

/** Minimal `collection` argument of `generateFileURL` (it is unused by our mapper). */
const COLLECTION = {} as never

/** The validated R2 environment these tests map through the plugin. */
const R2_ENVIRONMENT: ObjectStorageConfig = {
  enabled: true,
  bucket: "hay2010",
  endpoint: "https://account.r2.cloudflarestorage.com",
  region: "auto",
  accessKeyId: "access-key",
  secretAccessKey: "secret-key",
  publicUrl: "https://media.hay2010.eguidar.com",
}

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
    const options = s3StorageOptions(R2_ENVIRONMENT)

    expect(options.enabled).toBe(true)
    expect(options.bucket).toBe("hay2010")
    expect(options.config.region).toBe("auto")
    expect(options.config.forcePathStyle).toBe(true)
    expect(options.config.endpoint).toBe(
      "https://account.r2.cloudflarestorage.com"
    )
    expect(options.config.credentials).toEqual({
      accessKeyId: "access-key",
      secretAccessKey: "secret-key",
    })

    const media = options.collections.media
    if (!media || media === true)
      throw new Error("media storage options must be configured")
    expect(media.disablePayloadAccessControl).toBe(true)
    expect(
      media.generateFileURL?.({
        collection: COLLECTION,
        filename: "photo.png",
        prefix: "hero",
      })
    ).toBe("https://media.hay2010.eguidar.com/hero/photo.png")
  })

  it("stores client logos under their own prefix, with public CDN URLs (#69)", () => {
    const options = s3StorageOptions(R2_ENVIRONMENT)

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
    ).toBe("https://media.hay2010.eguidar.com/client-logos/acme.svg")

    // The local-disk fallback and the storage-independent schema are unchanged.
    expect(options.alwaysInsertFields).toBe(true)
    expect(s3StorageOptions({ enabled: false }).enabled).toBe(false)
  })
})

describe("stored object keys", () => {
  it("covers the original and every generated size", () => {
    const keys = storedUploadKeys({
      filename: "photo.jpg",
      sizes: {
        thumbnail: { filename: "photo-400x300.jpg" },
        card: { filename: "photo-800x600.jpg" },
        hero: { filename: "photo-1920x1440.jpg" },
        og: { filename: "photo-1200x630.jpg" },
      },
    })

    // Original first, then sizes in a stable order: withdrawal must delete all
    // five objects, never only the original the record points at most visibly.
    expect(keys).toEqual([
      "photo.jpg",
      "photo-800x600.jpg",
      "photo-1920x1440.jpg",
      "photo-1200x630.jpg",
      "photo-400x300.jpg",
    ])
  })

  it("folds the document prefix into the key, as the plugin does on write", () => {
    expect(
      storedUploadKeys({
        filename: "photo.jpg",
        prefix: "hero",
        sizes: { thumbnail: { filename: "photo-400x300.jpg" } },
      })
    ).toEqual(["hero/photo.jpg", "hero/photo-400x300.jpg"])
  })

  it("treats a blank or whitespace prefix as absent", () => {
    expect(
      storedUploadKeys({ filename: "photo.jpg", prefix: "   " })
    ).toEqual(["photo.jpg"])
  })

  it("falls back to the collection prefix for client logos", () => {
    expect(
      storedUploadKeys({ filename: "acme.svg" }, "client-logos")
    ).toEqual(["client-logos/acme.svg"])
  })

  it("keeps a document prefix that already sits inside the collection prefix", () => {
    expect(
      storedUploadKeys(
        { filename: "acme.svg", prefix: "client-logos/acme" },
        "client-logos"
      )
    ).toEqual(["client-logos/acme/acme.svg"])
  })

  it("ignores missing, null and blank size filenames", () => {
    expect(
      storedUploadKeys({
        filename: "photo.jpg",
        sizes: {
          thumbnail: { filename: null },
          card: { filename: "  " },
          hero: undefined,
          og: { filename: "photo-1200x630.jpg" },
        },
      })
    ).toEqual(["photo.jpg", "photo-1200x630.jpg"])
  })

  it("returns no keys for a document without a file", () => {
    expect(storedUploadKeys({ filename: null })).toEqual([])
  })
})
