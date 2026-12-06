/**
 * Logo client upload validation (#70) — live CMS HTTP seam.
 *
 * `lib/payload/client-logo-upload.ts` owns ALL user-facing upload errors
 * (story 22): the 500 KB ceiling (512,000 bytes), declared/actual format and
 * SVG safety, each with a concrete French-default message and an English one
 * on `Accept-Language: en`. It runs in `beforeOperation`, ahead of Payload
 * core's `generateFileData → checkFileRestrictions` (3.94 runs that at
 * `create.js:135`, after `beforeOperation` at `:73` and before `beforeValidate`
 * at `:183`), so the localized `ValidationError` wins over Payload's English
 * core messages. Those core checks still run as defence in depth.
 *
 * Every write goes through the exact REST multipart contract the admin form
 * uses: `file` = the Blob, `_payload` = JSON document data, never a manual
 * `Content-Type`. The created records are deleted in `afterAll`, so
 * `cms.test.ts` (which asserts a pristine corpus with zero Logo client) stays
 * independent of the order this file runs in.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { SEED_ACCOUNTS, seedPassword } from "../../lib/payload/seed-accounts"

const BASE_URL = (process.env.CMS_TEST_BASE_URL ?? "http://127.0.0.1:3130").replace(/\/+$/, "")
const PASSWORD = seedPassword()

/** The hard ceiling of a Logo client mark (spec #68): 500 KB = 512,000 bytes. */
const MAX_UPLOAD_BYTES = 512_000

/** The exact localized messages the single upload gate must report. */
const MESSAGES = {
  fr: {
    format:
      "Format non pris en charge : seuls les logos SVG, PNG ou WebP sont acceptés.",
    unsafeSvg:
      "Logo SVG refusé : le fichier contient du code ou des éléments non sûrs (script, gestionnaire d’événements, foreignObject ou URI javascript:).",
  },
  en: {
    format: "Unsupported format: only SVG, PNG or WebP logos are accepted.",
    unsafeSvg:
      "Unsafe SVG rejected: the file contains script, event handler, foreignObject or javascript: URI content.",
  },
} as const

type Session = string

interface RestClientLogo {
  id: number
  name: string
  isActive?: boolean | null
  url?: string | null
  filename?: string | null
  mimeType?: string | null
  filesize?: number | null
}

/** A validation failure as Payload reports it over REST. */
interface RestErrorEntry {
  message?: string
  path?: string
  /** Payload wraps a `ValidationError`'s own `{ errors }` bag here. */
  data?: { errors?: RestErrorEntry[] }
}

/* ------------------------------------------------------------------------- *
 * Valid upload payloads (no binary fixtures are checked in)
 * ------------------------------------------------------------------------- */

/** 1×1 transparent PNG. */
const PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
)

/** 1×1 WebP. */
const WEBP_BYTES = Buffer.from(
  "UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAUAmJaQAA3AA/vuUAAA=",
  "base64"
)

/** A real JPEG: never an allowed Logo client format. */
const JPEG_BYTES = Buffer.from(
  "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AfwD/2Q==",
  "base64"
)

/** A valid SVG mark: the `xmlns` root is what makes Payload sniff it as SVG. */
const SVG_MARK = Buffer.from(
  '<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 40"><text x="4" y="28" font-family="sans-serif" font-size="20">Acme</text></svg>'
)

/** A valid SVG padded with NUL bytes to an exact byte length. */
function pngOfSize(bytes: number): Buffer {
  if (bytes < PNG_BYTES.length) throw new Error(`a padded PNG cannot be smaller than ${PNG_BYTES.length} bytes`)
  return Buffer.concat([PNG_BYTES, Buffer.alloc(bytes - PNG_BYTES.length, 0)])
}

/** Build a valid SVG document around an unsafe fragment. */
function svgWithOpenTag(openTag: string, inner = ""): Buffer {
  return Buffer.from(
    `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" ${openTag}>${inner}</svg>`
  )
}

/* ------------------------------------------------------------------------- *
 * HTTP helpers (JWT + multipart, no manual Content-Type)
 * ------------------------------------------------------------------------- */

function account(role: "owner"): { email: string } {
  const found = SEED_ACCOUNTS.find((candidate) => candidate.role === role)
  if (!found) throw new Error(`No seed account for role ${role}`)
  return found
}

function headers(session: Session | null, extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Accept-Language": "fr",
    ...(session ? { Authorization: `JWT ${session}` } : {}),
    ...extra,
  }
}

/** Log the Administrateur in and return its JWT (the REST Authorization scheme). */
async function login(): Promise<Session> {
  const response = await fetch(`${BASE_URL}/api/users/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept-Language": "fr" },
    body: JSON.stringify({ email: account("owner").email, password: PASSWORD }),
  })
  expect(response.status, "owner login must succeed").toBe(200)
  const body = (await response.json()) as { token?: string }
  expect(body.token, "owner login must return a JWT").toBeTruthy()
  return body.token as string
}

async function rest(
  session: Session | null,
  path: string,
  init: { method?: string; body?: unknown } = {}
): Promise<Response> {
  const requestHeaders = headers(session)
  if (init.body !== undefined) requestHeaders["Content-Type"] = "application/json"
  return fetch(`${BASE_URL}${path}`, {
    method: init.method ?? "GET",
    headers: requestHeaders,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
}

async function restJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T
}

/** A Blob-safe copy of an upload payload (Node's Buffer is ArrayBufferLike). */
function blobPart(bytes: Uint8Array | string): BlobPart {
  if (typeof bytes === "string") return bytes
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy
}

interface UploadSpec {
  name: string
  filename: string
  bytes: Uint8Array | string
  mimeType: string
  isActive?: boolean
  language?: string
}

/** Create a Logo client exactly like the admin form: multipart `file` + `_payload`. */
async function uploadClientLogo(session: Session, spec: UploadSpec): Promise<Response> {
  const form = new FormData()
  form.set("_payload", JSON.stringify({ name: spec.name, isActive: spec.isActive ?? true }))
  form.set("file", new Blob([blobPart(spec.bytes)], { type: spec.mimeType }), spec.filename)
  return fetch(`${BASE_URL}/api/client-logos`, {
    method: "POST",
    headers: headers(session, spec.language ? { "Accept-Language": spec.language } : {}),
    body: form,
  })
}

/** Replace the file of an existing Logo client (multipart PATCH, like the admin). */
async function replaceClientLogoFile(
  session: Session,
  id: number,
  file: { filename: string; bytes: Uint8Array | string; mimeType: string }
): Promise<Response> {
  const form = new FormData()
  // An explicit empty payload keeps the update a pure file replacement.
  form.set("_payload", JSON.stringify({}))
  form.set("file", new Blob([blobPart(file.bytes)], { type: file.mimeType }), file.filename)
  return fetch(`${BASE_URL}/api/client-logos/${id}`, {
    method: "PATCH",
    headers: headers(session),
    body: form,
  })
}

/**
 * Assert an upload was rejected at HTTP 400 and return its validation failure.
 *
 * A red run can reach here after an unexpected success: the created record is
 * registered for cleanup before failing, so the suite never leaves a mark
 * behind in a seeded database.
 */
async function rejectedUpload(
  response: Response,
  expectation: string
): Promise<{ message: string; path: string }> {
  const body = (await response.json()) as { errors?: RestErrorEntry[]; doc?: RestClientLogo }
  if (response.status !== 400) {
    if (body.doc?.id) createdIds.push(body.doc.id)
    throw new Error(`${expectation}: expected HTTP 400, got ${response.status} ${JSON.stringify(body)}`)
  }
  const envelope = body.errors?.[0]
  const failure = envelope?.data?.errors?.[0] ?? envelope
  if (!failure?.message) {
    throw new Error(`expected a Payload validation error, got ${JSON.stringify(body)}`)
  }
  return { message: failure.message, path: failure.path ?? "" }
}

/**
 * The absolute URL of a stored upload.
 *
 * Local-disk mode hands back a root-relative URL. Object-storage mode (#86)
 * hands back the configured public origin (`S3_PUBLIC_URL`), which is the real
 * production custom domain and does not resolve inside the harness; rewrite
 * only that origin to the loopback S3 test server so the bytes can still be
 * fetched and assertions stay about the stored object, not a mock.
 */
function absolute(url: string): string {
  const resolved = new URL(url, BASE_URL)
  const testOrigin = process.env.CMS_TEST_S3_PUBLIC_URL
  const testServer = process.env.CMS_TEST_S3_URL
  const testBucket = process.env.CMS_TEST_S3_BUCKET
  if (
    testOrigin &&
    testServer &&
    testBucket &&
    resolved.origin === new URL(testOrigin).origin
  ) {
    return `${testServer}/${testBucket}${resolved.pathname}`
  }
  return resolved.toString()
}

async function getClientLogo(session: Session, id: number): Promise<RestClientLogo> {
  const response = await rest(session, `/api/client-logos/${id}`)
  expect(response.status, `GET client-logos/${id} must answer 200`).toBe(200)
  // A collection findByID returns the document itself (no `{ doc }` wrapper).
  return restJson<RestClientLogo>(response)
}

/** A stored upload is publicly served while its record is active. */
async function expectServed(url: string | null | undefined, label: string): Promise<void> {
  expect(url, `${label} must expose a URL`).toBeTruthy()
  const response = await fetch(absolute(url as string))
  expect(response.status, `${label} must be served`).toBe(200)
  expect((await response.arrayBuffer()).byteLength, `${label} must serve its bytes`).toBeGreaterThan(0)
}

let owner: Session
const createdIds: number[] = []

beforeAll(async () => {
  owner = await login()
})

afterAll(async () => {
  for (const id of createdIds) {
    await rest(owner, `/api/client-logos/${id}`, { method: "DELETE" })
  }
})

describe("Logo client upload validation (#70)", () => {
  it("uploads and serves a valid SVG, transparent PNG and WebP mark at or below 500 KB", async () => {
    const marks = [
      { name: "Logo SVG valide", filename: "logo-valide.svg", bytes: SVG_MARK, mimeType: "image/svg+xml" },
      { name: "Logo PNG valide", filename: "logo-valide.png", bytes: PNG_BYTES, mimeType: "image/png" },
      { name: "Logo WebP valide", filename: "logo-valide.webp", bytes: WEBP_BYTES, mimeType: "image/webp" },
    ]

    for (const mark of marks) {
      const response = await uploadClientLogo(owner, mark)
      expect(
        [200, 201],
        `a ${mark.mimeType} mark at or below 500 KB must upload (got ${response.status})`
      ).toContain(response.status)
      const { doc } = await restJson<{ doc: RestClientLogo }>(response)
      createdIds.push(doc.id)

      expect(doc.mimeType, `the stored ${mark.mimeType} mark keeps its MIME type`).toBe(mark.mimeType)
      expect(doc.filesize, "the stored size is the uploaded byte length").toBe(Buffer.from(mark.bytes).length)
      await expectServed(doc.url, mark.filename)
    }
  })

  it("accepts a mark at exactly the 500 KB ceiling (512,000 bytes)", async () => {
    const atLimit = pngOfSize(MAX_UPLOAD_BYTES)
    expect(atLimit.length).toBe(MAX_UPLOAD_BYTES)

    const response = await uploadClientLogo(owner, {
      name: "Logo 500 Ko",
      filename: "logo-500-ko.png",
      bytes: atLimit,
      mimeType: "image/png",
    })
    expect(
      [200, 201],
      "a file of exactly 512,000 bytes is at the limit, not over it"
    ).toContain(response.status)
    const { doc } = await restJson<{ doc: RestClientLogo }>(response)
    createdIds.push(doc.id)
    expect(doc.filesize).toBe(MAX_UPLOAD_BYTES)
    await expectServed(doc.url, "the mark at the limit")
  })

  it("rejects a mark over 500 KB with a French message stating the limit", async () => {
    const response = await uploadClientLogo(owner, {
      name: "Logo trop lourd",
      filename: "logo-trop-lourd.png",
      bytes: pngOfSize(MAX_UPLOAD_BYTES + 1),
      mimeType: "image/png",
    })
    const error = await rejectedUpload(
      response,
      "a file over 512,000 bytes must be rejected"
    )
    // `path: "file"` is what attaches the message to the upload input in the
    // Payload admin form; the REST body carries the same pair.
    expect(error.path, "the error must be attached to the file input").toBe("file")
    expect(error.message, "the French default states the 500 Ko limit").toMatch(/500\s*Ko/)
    expect(error.message, "the message states the byte ceiling").toMatch(/512\s*000\s*octets/)
  })

  it("rejects the same oversized mark with an English message when the admin language is English", async () => {
    const response = await uploadClientLogo(owner, {
      name: "Logo too heavy",
      filename: "logo-too-heavy.png",
      bytes: pngOfSize(MAX_UPLOAD_BYTES + 1),
      mimeType: "image/png",
      language: "en",
    })
    const error = await rejectedUpload(response, "an oversized mark must be rejected")
    expect(error.path).toBe("file")
    expect(error.message, "the English message states the 500 KB limit").toMatch(/500\s*KB/)
    expect(error.message).not.toMatch(/Ko\b/)
  })

  it("rejects a JPG and a disguised JPG (declared PNG) with the localized format error", async () => {
    const jpg = await uploadClientLogo(owner, {
      name: "Photo JPG",
      filename: "photo.jpg",
      bytes: JPEG_BYTES,
      mimeType: "image/jpeg",
    })
    const jpgError = await rejectedUpload(jpg, "a JPG is never an allowed Logo client format")
    expect(jpgError.path).toBe("file")
    expect(jpgError.message, "the French default owns the format error").toBe(
      MESSAGES.fr.format
    )

    // Same bytes, declared as an allowed format and named .png: the magic-byte
    // check must still identify a JPEG and refuse it, in French by default.
    const disguised = await uploadClientLogo(owner, {
      name: "Photo déguisée",
      filename: "photo-deguisee.png",
      bytes: JPEG_BYTES,
      mimeType: "image/png",
    })
    const disguisedError = await rejectedUpload(disguised, "a disguised JPG must be rejected")
    expect(disguisedError.path).toBe("file")
    expect(disguisedError.message, "a spoofed MIME keeps the French message").toBe(
      MESSAGES.fr.format
    )

    // The same spoof is localized in English when the admin language is English.
    const english = await uploadClientLogo(owner, {
      name: "Disguised JPG",
      filename: "disguised-jpg.png",
      bytes: JPEG_BYTES,
      mimeType: "image/png",
      language: "en",
    })
    const englishError = await rejectedUpload(english, "a spoofed JPG must be rejected in English")
    expect(englishError.path).toBe("file")
    expect(englishError.message).toBe(MESSAGES.en.format)

    // Nothing reached the collection.
    const response = await rest(owner, "/api/client-logos?limit=100&depth=0")
    expect(response.status).toBe(200)
    const names = (await restJson<{ docs: RestClientLogo[] }>(response)).docs.map((doc) => doc.name)
    expect(names).not.toContain("Photo JPG")
    expect(names).not.toContain("Photo déguisée")
    expect(names).not.toContain("Disguised JPG")
  })

  it("rejects SVGs carrying <script>, on* handlers, <foreignObject> or javascript: URIs", async () => {
    const unsafeSvgs: Array<{ label: string; bytes: Buffer }> = [
      {
        label: "script",
        bytes: svgWithOpenTag("", "<script>alert(1)</script><rect width=\"10\" height=\"10\" />"),
      },
      {
        label: "onload",
        bytes: Buffer.from(
          '<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" onload="alert(1)"><rect width="10" height="10" /></svg>'
        ),
      },
      {
        label: "onclick",
        bytes: svgWithOpenTag("", '<rect width="10" height="10" onclick="alert(1)" />'),
      },
      {
        label: "foreignObject",
        bytes: svgWithOpenTag(
          "",
          '<foreignObject width="10" height="10"><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject>'
        ),
      },
      {
        label: "javascript",
        bytes: svgWithOpenTag("", '<a href="javascript:alert(1)"><rect width="10" height="10" /></a>'),
      },
    ]

    for (const variant of unsafeSvgs) {
      const response = await uploadClientLogo(owner, {
        name: `Logo XSS ${variant.label}`,
        filename: `logo-xss-${variant.label}.svg`,
        bytes: variant.bytes,
        mimeType: "image/svg+xml",
      })
      const error = await rejectedUpload(
        response,
        `an SVG with ${variant.label} must be rejected`
      )
      expect(error.path, `the ${variant.label} error must be attached to the file input`).toBe("file")
      expect(
        error.message,
        `the ${variant.label} rejection must carry the French security message`
      ).toBe(MESSAGES.fr.unsafeSvg)
    }

    // One vector in English proves the SVG message is localized too, not just
    // the size and format ones.
    const english = await uploadClientLogo(owner, {
      name: "Logo XSS English",
      filename: "logo-xss-english.svg",
      bytes: svgWithOpenTag("", "<script>alert(1)</script>"),
      mimeType: "image/svg+xml",
      language: "en",
    })
    const englishError = await rejectedUpload(english, "an unsafe SVG must be rejected in English")
    expect(englishError.path).toBe("file")
    expect(englishError.message).toBe(MESSAGES.en.unsafeSvg)
  })

  it("re-runs the same checks when an existing file is replaced and keeps the stored file", async () => {
    const created = await uploadClientLogo(owner, {
      name: "Logo remplaçable",
      filename: "logo-remplacable.png",
      bytes: PNG_BYTES,
      mimeType: "image/png",
    })
    expect([200, 201]).toContain(created.status)
    const { doc } = await restJson<{ doc: RestClientLogo }>(created)
    createdIds.push(doc.id)
    const storedFilename = doc.filename
    const storedUrl = doc.url
    await expectServed(storedUrl, "the original mark")

    // An unsupported format on PATCH is refused exactly like on create.
    const badFormat = await replaceClientLogoFile(owner, doc.id, {
      filename: "logo-remplacement.jpg",
      bytes: JPEG_BYTES,
      mimeType: "image/jpeg",
    })
    const badFormatError = await rejectedUpload(badFormat, "a JPG replacement must be rejected")
    expect(badFormatError.path).toBe("file")
    expect(badFormatError.message, "the replacement carries the same French format error").toBe(
      MESSAGES.fr.format
    )

    // An oversized replacement is refused too: the same 500 KB rule applies.
    const tooBig = await replaceClientLogoFile(owner, doc.id, {
      filename: "logo-remplacement.png",
      bytes: pngOfSize(MAX_UPLOAD_BYTES + 1),
      mimeType: "image/png",
    })
    const tooBigError = await rejectedUpload(tooBig, "an oversized replacement must be rejected")
    expect(tooBigError.path).toBe("file")
    expect(tooBigError.message, "the replacement error states the limit").toMatch(/500\s*Ko/)

    // Both refusals left the stored record and its bytes untouched.
    const unchanged = await getClientLogo(owner, doc.id)
    expect(unchanged.filename, "a rejected replacement must not change the stored file").toBe(storedFilename)
    expect(unchanged.url, "a rejected replacement must not change the served URL").toBe(storedUrl)
    await expectServed(unchanged.url, "the unchanged mark")

    // A valid replacement still goes through: the gate is not a blanket refusal.
    const goodReplacement = await replaceClientLogoFile(owner, doc.id, {
      filename: "logo-remplace.svg",
      bytes: SVG_MARK,
      mimeType: "image/svg+xml",
    })
    expect(goodReplacement.status, "a valid SVG replacement must be accepted").toBe(200)
    const replaced = await getClientLogo(owner, doc.id)
    expect(replaced.filename).toBe("logo-remplace.svg")
    await expectServed(replaced.url, "the replacement mark")
  })

  it("does not run the upload rules on a metadata-only rename or toggle", async () => {
    const created = await uploadClientLogo(owner, {
      name: "Logo métadonnées",
      filename: "logo-metadonnees.png",
      bytes: PNG_BYTES,
      mimeType: "image/png",
    })
    expect([200, 201]).toContain(created.status)
    const { doc } = await restJson<{ doc: RestClientLogo }>(created)
    createdIds.push(doc.id)

    const rename = await rest(owner, `/api/client-logos/${doc.id}`, {
      method: "PATCH",
      body: { name: "Logo métadonnées renommé" },
    })
    expect(rename.status, "a rename must not be blocked by the upload rules").toBe(200)

    const toggle = await rest(owner, `/api/client-logos/${doc.id}`, {
      method: "PATCH",
      body: { isActive: false },
    })
    expect(toggle.status, "a toggle must not be blocked by the upload rules").toBe(200)

    const updated = await getClientLogo(owner, doc.id)
    expect(updated.name).toBe("Logo métadonnées renommé")
    expect(updated.isActive).toBe(false)
    expect(updated.filename, "the file is untouched by a metadata-only update").toBe(
      "logo-metadonnees.png"
    )
  })

  it("rejects a JSON external-source create that would bypass every upload rule", async () => {
    // Payload 3.94 also accepts `{ filename, url }` as an upload source and
    // fetches it server-side; `req.file` is never set on that path, so the 500 KB
    // ceiling, the format check and the SVG rules would all return early. The
    // collection now disables that transport, so the create is refused before any
    // fetch — the URL never resolves, so only the policy can answer.
    const response = await rest(owner, "/api/client-logos", {
      method: "POST",
      body: {
        name: "Logo source externe",
        filename: "logo-source-externe.png",
        url: "https://source-externe.invalid/logo.png",
      },
    })
    expect(response.status, "the external-source transport is disabled").toBe(400)
    expect(JSON.stringify(await restJson(response))).toMatch(
      /disabled for this collection/i
    )
  })
})
