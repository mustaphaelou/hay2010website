import { describe, expect, it } from "vitest"

import { baseUrl, fetchPage } from "./helpers"
import { scenario } from "./scenarios"

/**
 * Baseline security headers — ticket #107, spec #104 "Browser and session
 * contract".
 *
 * A visitor, a crawler or a browser sees six headers on every document the
 * request pipeline answers, in both postures:
 *
 *   X-Content-Type-Options: nosniff
 *   Referrer-Policy: strict-origin-when-cross-origin
 *   Permissions-Policy: camera=(), microphone=(), geolocation=()
 *   Cross-Origin-Opener-Policy: same-origin
 *   Content-Security-Policy: frame-ancestors 'none'
 *   Strict-Transport-Security: max-age=300
 *
 * Frame protection lives in the CSP, never in a legacy `X-Frame-Options`.
 * HSTS starts at five minutes, with no `preload` and no `includeSubDomains`.
 *
 * Static assets cannot pass through the proxy (its matcher skips
 * `/_next/static` and `/_next/image`), so `next.config.ts` gives them the
 * transport/type/referrer/opener subset, never the document CSP.
 *
 * #108 adds a second, report-only policy with a per-request nonce (spec #104
 * "Browser and session contract": report-only first, enforced later). It never
 * replaces or loosens the enforced `frame-ancestors 'none'` policy above, and
 * it covers the back office as well as the public documents.
 *
 * The expected values are literals from the specification, not imports from
 * the module under test: the served header set is the contract.
 */

const DOCUMENT_SECURITY_HEADERS = [
  ["x-content-type-options", "nosniff"],
  ["referrer-policy", "strict-origin-when-cross-origin"],
  ["permissions-policy", "camera=(), microphone=(), geolocation=()"],
  ["cross-origin-opener-policy", "same-origin"],
  ["content-security-policy", "frame-ancestors 'none'"],
  ["strict-transport-security", "max-age=300"],
] as const

const STATIC_ASSET_SECURITY_HEADERS = [
  ["x-content-type-options", "nosniff"],
  ["referrer-policy", "strict-origin-when-cross-origin"],
  ["cross-origin-opener-policy", "same-origin"],
  ["strict-transport-security", "max-age=300"],
] as const

/**
 * The report-only policy, as the specification lists it. The nonce is the only
 * per-request value; everything else is an exact literal so a missing, extra
 * or reordered directive fails the test.
 */
function expectedReportOnlyPolicy(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    `style-src 'self' 'nonce-${nonce}'`,
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "img-src 'self' data: https://media.hay2010.eguidar.com",
    "connect-src 'self' https://media.hay2010.eguidar.com",
    "worker-src 'self' blob:",
  ].join("; ")
}

/**
 * A CSP nonce must be unpredictable and unique per request. The implementation
 * uses the base64 form the Next guide documents; the test only requires a
 * base64 value with at least 128 bits of material, so a stronger encoding
 * (base64url, a longer random source) would still pass.
 */
const NONCE_SOURCE = /'nonce-([A-Za-z0-9+/]{32,}={0,2})'/

function nonceOf(headers: Headers): string {
  const policy = headers.get("content-security-policy-report-only")
  expect(policy, "the report-only CSP must be served").not.toBeNull()
  const nonce = (policy as string).match(NONCE_SOURCE)?.[1]
  expect(
    nonce,
    `the report-only CSP must carry an unpredictable base64 nonce, got: ${policy}`
  ).toBeTruthy()
  return nonce as string
}

/** The five surfaces the acceptance criteria name explicitly. */
const DOCUMENT_SURFACES = [
  ["the home page", "/"],
  ["a Rubrique", "/a-propos"],
  ["the Contact Rubrique", "/contact"],
  ["a Page utilitaire", "/carrieres"],
  ["the health endpoint", "/api/health"],
] as const

/** Report-only coverage: public documents plus the authenticated surface. */
const REPORT_ONLY_SURFACES = [
  ...DOCUMENT_SURFACES,
  ["the back-office login", "/admin/login"],
] as const

async function fetchHeaders(path: string): Promise<{
  readonly status: number
  readonly headers: Headers
}> {
  const response = await fetch(`${baseUrl}${path}`, {
    redirect: "manual",
    headers: { accept: "text/html,application/xhtml+xml,application/json" },
  })
  await response.body?.cancel()
  return { status: response.status, headers: response.headers }
}

function expectHeaders(
  headers: Headers,
  expected: readonly (readonly [string, string])[],
  label: string
): void {
  for (const [name, value] of expected) {
    expect(headers.get(name), `${label} must carry ${name}`).toBe(value)
  }
}

describe(`baseline security headers (${scenario.name})`, () => {
  it("serves the document header set on every public surface", async () => {
    for (const [label, path] of DOCUMENT_SURFACES) {
      const { headers } = await fetchHeaders(path)
      expectHeaders(headers, DOCUMENT_SECURITY_HEADERS, label)
    }
  })

  it("keeps frame protection in the CSP, not in X-Frame-Options", async () => {
    for (const [label, path] of DOCUMENT_SURFACES) {
      const { headers } = await fetchHeaders(path)
      expect(
        headers.get("x-frame-options"),
        `${label} must not carry the legacy frame header`
      ).toBeNull()
      expect(
        headers.get("content-security-policy"),
        `${label} must deny framing through the CSP`
      ).toContain("frame-ancestors 'none'")
    }
  })

  it("serves the report-only CSP with a per-request nonce on public and back-office responses", async () => {
    for (const [label, path] of REPORT_ONLY_SURFACES) {
      const { status, headers } = await fetchHeaders(path)
      expect(status, `${label} must answer`).toBeGreaterThan(0)

      const nonce = nonceOf(headers)
      expect(
        headers.get("content-security-policy-report-only"),
        `${label} must serve the exact report-only directives`
      ).toBe(expectedReportOnlyPolicy(nonce))
    }
  })

  it("generates a unique nonce for every request", async () => {
    const first = await fetchHeaders("/")
    const second = await fetchHeaders("/")
    const firstNonce = nonceOf(first.headers)
    const secondNonce = nonceOf(second.headers)

    expect(firstNonce, "two requests must not reuse a nonce").not.toBe(
      secondNonce
    )
    expect(
      first.headers.get("content-security-policy-report-only"),
      "the policy value must differ with the nonce"
    ).not.toBe(second.headers.get("content-security-policy-report-only"))
  })

  it("keeps the enforced CSP at frame-ancestors 'none' only", async () => {
    for (const [label, path] of REPORT_ONLY_SURFACES) {
      const { headers } = await fetchHeaders(path)
      expect(
        headers.get("content-security-policy"),
        `${label} must not enforce the nonce policy yet`
      ).toBe("frame-ancestors 'none'")
    }
  })

  it("serves the static asset subset from the framework headers() config", async () => {
    const page = await fetchPage("/")
    const href = page.document
      .querySelector('link[rel="stylesheet"]')
      ?.getAttribute("href")
    expect(href, "the home page must reference a build stylesheet").toMatch(
      /^\/_next\/static\//
    )

    const asset = await fetch(new URL(href as string, `${baseUrl}/`), {
      redirect: "manual",
    })
    await asset.body?.cancel()

    expect(asset.status, "the stylesheet must be served").toBe(200)
    expectHeaders(
      asset.headers,
      STATIC_ASSET_SECURITY_HEADERS,
      "a static asset"
    )
    expect(
      asset.headers.get("content-security-policy"),
      "the document CSP is not an asset header"
    ).toBeNull()
    expect(
      asset.headers.get("content-security-policy-report-only"),
      "an asset is not a document: no report-only policy either"
    ).toBeNull()
    expect(
      asset.headers.get("permissions-policy"),
      "Permissions-Policy is a document header"
    ).toBeNull()
  })

  it("carries the baseline on 410, 404, gated rewrite, back office and redirect responses", async () => {
    const transferResponses = [
      ["the 410 document", "/blog/ancien-article", 410],
      ["the router 404", "/cette-page-n-existe-pas", 404],
      ["a gated rewrite", "/realisations/projet-non-publie", 404],
    ] as const

    for (const [label, path, status] of transferResponses) {
      const observed = await fetchHeaders(path)
      expect(observed.status, `${label} status`).toBe(status)
      expectHeaders(observed.headers, DOCUMENT_SECURITY_HEADERS, label)
      nonceOf(observed.headers)
    }

    // A proxy-owned permanent redirect (the legacy shortlink keeps its value
    // and drops the query).
    const redirect = await fetchHeaders("/?p=143")
    expect(redirect.status, "the legacy shortlink must redirect").toBe(301)
    expectHeaders(
      redirect.headers,
      DOCUMENT_SECURITY_HEADERS,
      "a proxy redirect"
    )

    // The back office keeps its own behaviour (auth redirect or login
    // document) and still carries the baseline.
    const admin = await fetchHeaders("/admin")
    expect(admin.status, "/admin must not be a legacy 410").not.toBe(410)
    expectHeaders(admin.headers, DOCUMENT_SECURITY_HEADERS, "the back office")
  })
})
