/**
 * Object-storage lifecycle (#86) — live CMS HTTP + real S3 wire seam.
 *
 * The suite that boots a real Payload instance against a disposable Postgres is
 * the highest existing seam. Until #86 it ran on the local-disk fallback, where
 * a rights withdrawal deletes nothing on a bucket and the promise the public
 * bucket makes is invisible. This file points the same server at a tiny
 * in-memory S3 server (`scripts/s3-test-server.mjs`) and asserts what a bucket
 * can observe:
 *
 * - an upload through the collection's HTTP surface really puts the original
 *   and every generated size into the bucket;
 * - the URL in the response is the absolute public custom-domain URL;
 * - setting **Droits sur l'image** to *retirés* deletes every one of those keys
 *   while the record survives with its evidence fields;
 * - deleting a record deletes its keys, and removing the image from a page
 *   deletes nothing;
 * - a failed purge fails the save, so a record can never claim to be withdrawn
 *   while its bytes are still public.
 *
 * The fixture is generated in-process by sharp: a real EXIF-bearing, rotated
 * JPEG, so the sanitisation promise is proved on a file that actually carries
 * metadata instead of on a synthetic buffer that could not carry any.
 */
import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { SEED_ACCOUNTS, seedPassword } from "../../lib/payload/seed-accounts"

const BASE_URL = (process.env.CMS_TEST_BASE_URL ?? "http://127.0.0.1:3130").replace(/\/+$/, "")
const S3_URL = (process.env.CMS_TEST_S3_URL ?? "").replace(/\/+$/, "")
const S3_BUCKET = process.env.CMS_TEST_S3_BUCKET ?? ""
const S3_PUBLIC_ORIGIN = (process.env.CMS_TEST_S3_PUBLIC_URL ?? "").replace(/\/+$/, "")
const PASSWORD = seedPassword()

const RIGHTS_REFERENCE = "AUT-TEST-R2-86"

type Session = string

interface RestMediaSize {
  filename?: string | null
  url?: string | null
}

interface RestMedia {
  id: number
  filename: string
  url: string
  prefix?: string | null
  width?: number | null
  height?: number | null
  mimeType?: string | null
  rightsStatus: string
  rightsReference?: string | null
  sizes?: Record<string, RestMediaSize | null> | null
}

interface ObjectListing {
  objects: Array<{ key: string; size: number; contentType: string }>
}

function account(role: "developer" | "owner"): { email: string } {
  const found = SEED_ACCOUNTS.find((candidate) => candidate.role === role)
  if (!found) throw new Error(`No seed account for role ${role}`)
  return found
}

function requireHarness() {
  if (!S3_URL || !S3_BUCKET || !S3_PUBLIC_ORIGIN) {
    throw new Error(
      "tests/cms/media-storage.test.ts needs the loopback S3 harness; run it through `npm run test:cms`"
    )
  }
}

function headers(session: Session | null): Record<string, string> {
  return {
    "Accept-Language": "fr",
    ...(session ? { Authorization: `JWT ${session}` } : {}),
  }
}

async function login(role: "developer" | "owner"): Promise<Session> {
  const response = await fetch(`${BASE_URL}/api/users/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept-Language": "fr" },
    body: JSON.stringify({ email: account(role).email, password: PASSWORD }),
  })
  expect(response.status, `${role} login must succeed`).toBe(200)
  const body = (await response.json()) as { token?: string }
  expect(body.token, `${role} login must return a JWT`).toBeTruthy()
  return body.token as string
}

async function json<T>(response: Response): Promise<T> {
  return (await response.json()) as T
}

/** A Blob-safe copy of an upload payload (Node's Buffer is ArrayBufferLike). */
function blobPart(bytes: Uint8Array): BlobPart {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy
}

async function uploadMedia(
  session: Session,
  filename: string,
  bytes: Uint8Array,
  mimeType = "image/jpeg"
): Promise<RestMedia> {
  const form = new FormData()
  form.set(
    "_payload",
    JSON.stringify({
      alt: `Photographie de test ${filename}`,
      rightsBasis: "company-owned",
      rightsStatus: "cleared",
      rightsReference: RIGHTS_REFERENCE,
      peoplePresent: false,
      releaseStatus: "not-required",
      clientMarks: false,
    })
  )
  form.set("file", new Blob([blobPart(bytes)], { type: mimeType }), filename)

  const response = await fetch(`${BASE_URL}/api/media`, {
    method: "POST",
    headers: headers(session),
    body: form,
  })
  const body = await json<{ doc?: RestMedia; errors?: unknown }>(response)
  if (![200, 201].includes(response.status) || !body.doc) {
    throw new Error(`uploading ${filename} failed: ${response.status} ${JSON.stringify(body)}`)
  }
  createdIds.add(body.doc.id)
  return body.doc
}

async function patchMedia(session: Session, id: number, body: unknown): Promise<Response> {
  return fetch(`${BASE_URL}/api/media/${id}`, {
    method: "PATCH",
    headers: { ...headers(session), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
}

async function deleteMedia(session: Session, id: number): Promise<Response> {
  return fetch(`${BASE_URL}/api/media/${id}`, {
    method: "DELETE",
    headers: headers(session),
  })
}

async function getMedia(session: Session, id: number): Promise<{ status: number; doc?: RestMedia }> {
  const response = await fetch(`${BASE_URL}/api/media/${id}?depth=0`, {
    headers: headers(session),
  })
  if (response.status !== 200) return { status: response.status }
  return { status: response.status, doc: await json<RestMedia>(response) }
}

async function patchHomepage(session: Session, image: number | null): Promise<Response> {
  return fetch(`${BASE_URL}/api/globals/homepage`, {
    method: "POST",
    headers: { ...headers(session), "Content-Type": "application/json" },
    body: JSON.stringify({ hero: { image }, _status: "published" }),
  })
}

/**
 * Poll the public homepage until `predicate` holds.
 *
 * The media `afterChange` hook revalidates the route asynchronously, so a PATCH
 * can return before the next render lands; a bounded poll keeps the assertion
 * strict without sleeping for a fixed delay.
 */
async function waitForHome(predicate: (html: string) => boolean): Promise<string> {
  let html = await fetchHome()
  for (let attempt = 0; attempt < 20 && !predicate(html); attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 250))
    html = await fetchHome()
  }
  return html
}

async function fetchHome(): Promise<string> {
  const response = await fetch(`${BASE_URL}/`, {
    headers: { "Accept-Language": "fr" },
  })
  return response.text()
}

/**
 * The object keys one upload owns.
 *
 * This mirrors the storage path the plugin writes: the original plus every
 * generated size, under the document prefix when one is set. It is deliberately
 * derived from the API response rather than from our own `storedUploadKeys`, so
 * a drift between what Payload reports and what the bucket contains fails the
 * test instead of being asserted away.
 */
function objectKeys(doc: RestMedia): string[] {
  const prefix = doc.prefix?.trim().replace(/^\/+|\/+$/g, "") ?? ""
  const names = [
    doc.filename,
    ...Object.keys(doc.sizes ?? {})
      .sort()
      .map((size) => doc.sizes?.[size]?.filename),
  ]
  return names
    .filter((name): name is string => typeof name === "string" && name.length > 0)
    .map((name) => (prefix ? `${prefix}/${name}` : name))
}

/** Every key currently in the test bucket (the suite owns one bucket). */
async function listObjectKeys(prefix = ""): Promise<string[]> {
  const url = new URL(`${S3_URL}/__test/objects`)
  url.searchParams.set("bucket", S3_BUCKET)
  url.searchParams.set("prefix", prefix)
  const response = await fetch(url)
  expect(response.status, "the loopback S3 object listing must answer").toBe(200)
  const listing = await json<ObjectListing>(response)
  return listing.objects.map((object) => object.key)
}

/** Read an object back from the test bucket (the bytes the adapter wrote). */
async function readObject(key: string): Promise<Buffer> {
  const response = await fetch(`${S3_URL}/${S3_BUCKET}/${key}`)
  expect(response.status, `object ${key} must exist in the bucket`).toBe(200)
  return Buffer.from(await response.arrayBuffer())
}

async function objectExists(key: string): Promise<boolean> {
  const response = await fetch(`${S3_URL}/${S3_BUCKET}/${key}`, { method: "HEAD" })
  return response.status === 200
}

/**
 * Map the configured public custom domain to the loopback test server.
 *
 * The adapter must produce the real production origin; the harness cannot
 * resolve it, so assertions that need the bytes read the same path through the
 * in-memory store. This rewrite is the only place that knows about the test
 * server, and it is applied to URLs the application returned.
 */
function servedUrl(publicUrl: string): string {
  const resolved = new URL(publicUrl, BASE_URL)
  return `${S3_URL}/${S3_BUCKET}${resolved.pathname}`
}

function injectedFailure(operation: "put" | "delete"): Promise<Response> {
  const url = new URL(`${S3_URL}/__test/fail-next`)
  url.searchParams.set("operation", operation)
  // The purge deletes the original and every size in parallel, and each
  // DeleteObject is retried by the SDK. The failure budget is shared by those
  // concurrent commands, so a handful would be spread thin enough that every
  // key eventually succeeds. 20 is enough to fail every key; whatever the
  // client does not consume is cleared by `clearInjectedFailures` before the
  // next real operation, because the exact retry count is timing-dependent.
  url.searchParams.set("count", "20")
  return fetch(url, { method: "POST" })
}

/**
 * Drop whatever injected failures the SDK's retries did not consume.
 *
 * The failure budget is consumed by the client's retry attempts, and how many
 * attempts actually happen is timing-dependent (observed once on the ARM CI
 * runner). Without this, the leftover budget would fail the *next* real delete
 * and the assertion after it would report a phantom purge failure.
 */
async function clearInjectedFailures(): Promise<void> {
  const response = await fetch(`${S3_URL}/__test/fail-clear`, {
    method: "POST",
  })
  expect(response.status, "the failure budget must be clearable").toBe(204)
}

/**
 * The EXIF-bearing photograph: 1600×2400 with orientation 6, so the sanitised
 * file is 2400×1600. Landscape is deliberate — every configured width
 * (thumbnail 400, card 800, hero 1920, og 1200) is then generated, so the test
 * really observes all of them in the bucket.
 */
async function exifJpeg(): Promise<Buffer> {
  return sharp({
    create: {
      width: 1600,
      height: 2400,
      channels: 3,
      background: { r: 190, g: 60, b: 40 },
    },
  })
    .withMetadata({ orientation: 6 })
    .withExif({
      IFD0: { Make: "HAY2010", Model: "Test Camera" },
      IFD3: {
        GPSLatitudeRef: "N",
        GPSLatitude: "33/1 35/1 0/1",
        GPSLongitudeRef: "W",
        GPSLongitude: "7/1 35/1 0/1",
      },
    })
    .jpeg({ quality: 88 })
    .toBuffer()
}

/** A plain, large-enough JPEG so every configured size is generated. */
async function plainJpeg(): Promise<Buffer> {
  return sharp({
    create: {
      width: 2400,
      height: 1600,
      channels: 3,
      background: { r: 40, g: 90, b: 160 },
    },
  })
    .jpeg({ quality: 82 })
    .toBuffer()
}

let developer: Session
let owner: Session
let exifBytes: Buffer
let plainBytes: Buffer
const createdIds = new Set<number>()
let homepageTouched = false

beforeAll(async () => {
  requireHarness()
  developer = await login("developer")
  owner = await login("owner")
  exifBytes = await exifJpeg()
  plainBytes = await plainJpeg()
})

afterAll(async () => {
  if (homepageTouched) {
    await patchHomepage(owner, null).catch(() => undefined)
  }
  for (const id of createdIds) {
    await deleteMedia(developer, id).catch(() => undefined)
  }
})

describe("R2 object lifecycle (#86)", () => {
  it("stores the sanitised original plus every generated size, and returns absolute CDN URLs", async () => {
    const doc = await uploadMedia(developer, "photo-exif-orientation.jpg", exifBytes)
    const keys = objectKeys(doc)

    // The response URL is absolute and built from the configured public origin,
    // not from the request host (which is the loopback CMS server).
    expect(new URL(doc.url).origin).toBe(new URL(S3_PUBLIC_ORIGIN).origin)
    expect(doc.url).toBe(`${S3_PUBLIC_ORIGIN}/${doc.filename}`)

    // Five objects: the original and the four image sizes the collection
    // declares. If Payload adds a size later, the assertion below still lists
    // every size the API reports instead of hard-coding four names.
    expect(keys).toHaveLength(1 + Object.keys(doc.sizes ?? {}).length)
    expect(keys.length).toBeGreaterThanOrEqual(5)

    const listed = await listObjectKeys()
    for (const key of keys) expect(listed).toContain(key)

    for (const size of Object.values(doc.sizes ?? {})) {
      expect(size?.url, "each generated size must expose its absolute URL").toBeTruthy()
      expect(new URL(size?.url as string).origin).toBe(new URL(S3_PUBLIC_ORIGIN).origin)
      expect(listed).toContain(`${doc.prefix ? `${doc.prefix}/` : ""}${size?.filename}`)
    }

    // The original in the bucket is rotated upright and carries no EXIF: sharp
    // applies orientation 6 to the pixels before dropping the tag. The document
    // metadata reflects the sanitised file too, because the strip runs before
    // Payload computes dimensions and generates sizes.
    const storedOriginal = await readObject(doc.filename)
    const originalMetadata = await sharp(storedOriginal).metadata()
    expect(originalMetadata.orientation).toBeUndefined()
    expect(originalMetadata.exif).toBeUndefined()
    expect(originalMetadata.width).toBe(2400)
    expect(originalMetadata.height).toBe(1600)
    expect(doc.width).toBe(2400)
    expect(doc.height).toBe(1600)

    // A derivative must not reintroduce metadata the original dropped.
    for (const size of Object.values(doc.sizes ?? {})) {
      if (!size?.filename) continue
      const storedSize = await readObject(
        `${doc.prefix ? `${doc.prefix}/` : ""}${size.filename}`
      )
      const sizeMetadata = await sharp(storedSize).metadata()
      expect(sizeMetadata.orientation, `${size.filename} must not carry orientation`).toBeUndefined()
      expect(sizeMetadata.exif, `${size.filename} must not carry EXIF`).toBeUndefined()
    }
  })

  it("withdrawing the rights deletes every object and keeps the evidence record", async () => {
    const doc = await uploadMedia(developer, "photo-withdrawal.jpg", plainBytes)
    const keys = objectKeys(doc)
    expect(keys.length).toBeGreaterThanOrEqual(5)
    for (const key of keys) expect(await objectExists(key), `${key} must exist before withdrawal`).toBe(true)

    const revoke = await patchMedia(developer, doc.id, { rightsStatus: "revoked" })
    expect(revoke.status, "revoking cleared rights must succeed").toBe(200)

    // The bytes are gone, every size included.
    for (const key of keys) {
      expect(await objectExists(key), `${key} must be deleted by the withdrawal`).toBe(false)
    }
    const listed = await listObjectKeys()
    for (const key of keys) expect(listed).not.toContain(key)

    // The public URL the record advertised before withdrawal now 404s.
    const publicResponse = await fetch(servedUrl(doc.url))
    expect(publicResponse.status, "a withdrawn image must not be publicly fetchable").toBe(404)

    // The record survives as the documentary evidence, with its rights trail.
    const record = await getMedia(developer, doc.id)
    expect(record.status).toBe(200)
    expect(record.doc?.rightsStatus).toBe("revoked")
    expect(record.doc?.rightsReference).toBe(RIGHTS_REFERENCE)
    expect(record.doc?.filename).toBe(doc.filename)

    // A withdrawn record owns no bytes. Replacing its file directly must fail
    // before the plugin's afterChange can store anything, or the record would
    // claim "retirés" over a fresh public object.
    const replacement = new FormData()
    replacement.set("_payload", JSON.stringify({ rightsStatus: "revoked" }))
    replacement.set(
      "file",
      new Blob([blobPart(plainBytes)], { type: "image/jpeg" }),
      "photo-withdrawal-replacement.jpg"
    )
    const replace = await fetch(`${BASE_URL}/api/media/${doc.id}`, {
      method: "PATCH",
      headers: headers(developer),
      body: replacement,
    })
    expect(replace.status, "a withdrawn image must not accept a new file").toBe(400)
    expect(JSON.stringify(await json<unknown>(replace))).toContain("retirée")
    const keysAfterReplace = await listObjectKeys()
    expect(
      keysAfterReplace.some((key) => key.includes("photo-withdrawal-replacement"))
    ).toBe(false)
  })

  it("deleting the record deletes its objects", async () => {
    const doc = await uploadMedia(developer, "photo-deletion.jpg", plainBytes)
    const keys = objectKeys(doc)
    for (const key of keys) expect(await objectExists(key), `${key} must exist before deletion`).toBe(true)

    const deleted = await deleteMedia(developer, doc.id)
    expect(deleted.status, "the developer may delete a media record").toBe(200)
    createdIds.delete(doc.id)

    for (const key of keys) {
      expect(await objectExists(key), `${key} must be deleted with the record`).toBe(false)
    }
    expect((await getMedia(developer, doc.id)).status).toBe(404)
  })

  it("removing an image from a page deletes nothing", async () => {
    const doc = await uploadMedia(developer, "photo-page-detach.jpg", plainBytes)
    const keys = objectKeys(doc)

    homepageTouched = true
    const attach = await patchHomepage(owner, doc.id)
    expect(attach.status, "the cleared image must attach to the published homepage").toBe(200)

    const detach = await patchHomepage(owner, null)
    expect(detach.status, "the page must save without the image").toBe(200)
    homepageTouched = false

    // Removing it from a page is not a withdrawal: the upload may serve another
    // page, so its bytes stay in the bucket.
    for (const key of keys) {
      expect(await objectExists(key), `${key} must survive a page detach`).toBe(true)
    }
  })

  it("fails the save when the withdrawal purge cannot delete", async () => {
    const doc = await uploadMedia(developer, "photo-failed-purge.jpg", plainBytes)
    const keys = objectKeys(doc)

    await injectedFailure("delete")
    const revoke = await patchMedia(developer, doc.id, { rightsStatus: "revoked" })
    expect(revoke.status, "a failed purge must surface as a failed save").toBeGreaterThanOrEqual(500)

    // The record must still say cleared: it would be a lie to mark it withdrawn
    // while the bytes remain publicly readable.
    const record = await getMedia(developer, doc.id)
    expect(record.status).toBe(200)
    expect(record.doc?.rightsStatus).toBe("cleared")
    for (const key of keys) {
      expect(await objectExists(key), `${key} must remain until the purge succeeds`).toBe(true)
    }

    await clearInjectedFailures()

    // Cleaning up through the normal delete path exercises the plugin's own
    // afterDelete purge once the injected failure has been consumed.
    expect((await deleteMedia(developer, doc.id)).status).toBe(200)
    createdIds.delete(doc.id)
    for (const key of keys) expect(await objectExists(key)).toBe(false)
  })

  it("strips EXIF when a JPEG is declared with a non-canonical part type", async () => {
    // The multipart part type is caller-controlled: busboy lowercases it but does
    // not canonicalise it, so `application/octet-stream` used to skip the strip
    // while Payload accepted the bytes as image/jpeg afterwards. The decision now
    // comes from the bytes, so the same upload is sanitised like any other.
    const doc = await uploadMedia(
      developer,
      "photo-declaree-octet-stream.jpg",
      exifBytes,
      "application/octet-stream"
    )

    const storedOriginal = await readObject(doc.filename)
    const metadata = await sharp(storedOriginal).metadata()
    expect(metadata.format).toBe("jpeg")
    expect(metadata.orientation, "no orientation tag may survive").toBeUndefined()
    expect(metadata.exif, "no EXIF/GPS block may survive").toBeUndefined()

    // The sanitised buffer is rotated upright exactly like the canonical upload,
    // and the record reports the detected (canonical) type.
    expect(doc.width).toBe(2400)
    expect(doc.height).toBe(1600)
    expect(doc.mimeType).toBe("image/jpeg")
  })

  it("canonicalises a declared type that contradicts the bytes", async () => {
    // The label may disagree with the bytes in the other direction too (a JPEG
    // declared `image/png`). The strip decides from the bytes and writes back the
    // canonical type, so the record cannot keep advertising a format the stored
    // file is not — and the EXIF is gone either way.
    const doc = await uploadMedia(
      developer,
      "photo-declaree-png.jpg",
      exifBytes,
      "image/png"
    )

    const storedOriginal = await readObject(doc.filename)
    const metadata = await sharp(storedOriginal).metadata()
    expect(metadata.format).toBe("jpeg")
    expect(metadata.exif, "no EXIF/GPS block may survive").toBeUndefined()
    expect(doc.mimeType, "the record follows the bytes, not the label").toBe(
      "image/jpeg"
    )
  })

  it("serves media without the image optimizer so a withdrawal leaves no origin copy", async () => {
    const doc = await uploadMedia(developer, "photo-sans-optimiseur.jpg", plainBytes)
    const heroUrl = doc.sizes?.hero?.url ?? doc.url

    homepageTouched = true
    expect((await patchHomepage(owner, doc.id)).status).toBe(200)

    // The hero serves the stored derivative directly: no `/_next/image` request,
    // so the origin never holds a second copy of the bytes.
    const attached = await waitForHome((html) => html.includes(heroUrl))
    expect(attached, "the hero must render the stored derivative").toContain(heroUrl)
    expect(
      attached,
      "media must not be routed through the image optimizer"
    ).not.toContain("/_next/image")

    // The optimizer refuses the media host outright, so no derivative can be
    // minted or re-persisted at this origin — before or after a withdrawal.
    const optimizerUrl = `${BASE_URL}/_next/image?url=${encodeURIComponent(
      doc.url
    )}&w=1920&q=75`
    expect(
      (await fetch(optimizerUrl)).status,
      "the optimizer must refuse the media host"
    ).toBe(400)

    expect(
      (await patchMedia(developer, doc.id, { rightsStatus: "revoked" })).status
    ).toBe(200)
    expect(
      (await fetch(servedUrl(doc.url))).status,
      "the withdrawn bytes are gone from the bucket"
    ).toBe(404)
    expect(
      (await fetch(optimizerUrl)).status,
      "the optimizer still refuses the withdrawn media URL"
    ).toBe(400)

    expect((await patchHomepage(owner, null)).status).toBe(200)
    homepageTouched = false
  })
})
