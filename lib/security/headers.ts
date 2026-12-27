/**
 * The baseline security header contract — ticket #107 (spec #104, "Browser and
 * session contract").
 *
 * One module owns the header values a response carries:
 *
 * - `DOCUMENT_SECURITY_HEADERS` is applied by the request pipeline (`proxy.ts`)
 *   to every document response it answers — pages, the back office, the health
 *   endpoint, the 410 body, redirects, rewrites and the 404 document.
 * - `STATIC_ASSET_SECURITY_HEADERS` is the subset `next.config.ts` applies to
 *   the immutable asset families the proxy matcher skips (`/_next/static/**`
 *   and `/_next/image/**`). An asset is not a document: it gets the transport,
 *   type, referrer and opener protections, never a document CSP.
 *
 * The module is deliberately pure (Web `Headers` in, Web `Headers` out) so the
 * request pipeline owns the contract while callers (Next's `headers()` config,
 * the suite) share the exact values. The HSTS value is the one deployment
 * posture switch: the spec ramps it from five minutes to one year with
 * subdomains through `HSTS_MAX_AGE` / `HSTS_INCLUDE_SUBDOMAINS`.
 *
 * Frame protection lives in the CSP (`frame-ancestors`), not a legacy
 * `X-Frame-Options`. HSTS starts at five minutes with neither `preload` nor
 * `includeSubDomains`; the ramp to a year and subdomains is a later, deliberate
 * change (spec #104).
 *
 * ## Report-only CSP (#108)
 *
 * The enforced value above stays `frame-ancestors 'none'` during the
 * observation window. A second, report-only policy carries the per-request
 * nonce and the full directive set the spec lists; it never replaces the
 * enforced header. The nonce reaches the rendered document through the
 * `x-nonce` request header, so the enforced phase can read it with
 * `headers().get("x-nonce")` without another request-pipeline change.
 *
 * One CSP per response is intentional: when #108's policy is later enforced it
 * must include `frame-ancestors 'none'` itself rather than inheriting it.
 */

import { MEDIA_PUBLIC_ORIGIN } from "../payload/media-host"

/** One response header name/value pair. */
export interface SecurityHeader {
  readonly key: string
  readonly value: string
}

/**
 * Request header carrying the per-request CSP nonce to the rendered document
 * (Next 16 CSP guide). It is never written on the response: the policy below
 * already makes the value public, but the request header is what a future
 * enforced phase reads in a Server Component.
 */
export const CSP_NONCE_REQUEST_HEADER = "x-nonce"

/**
 * The individual contract values: the source both header sets are built from.
 */
export const SECURITY_HEADERS = {
  contentTypeOptions: {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  referrerPolicy: {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  permissionsPolicy: {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  crossOriginOpenerPolicy: {
    key: "Cross-Origin-Opener-Policy",
    value: "same-origin",
  },
  contentSecurityPolicy: {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'",
  },
  strictTransportSecurity: {
    key: "Strict-Transport-Security",
    value: "max-age=300",
  },
} as const satisfies Record<string, SecurityHeader>

/**
 * Every document response: pages, the back office, `/api/health`, the 410 body,
 * redirects, gate rewrites and the 404 document.
 */
export const DOCUMENT_SECURITY_HEADERS: readonly SecurityHeader[] = [
  SECURITY_HEADERS.contentTypeOptions,
  SECURITY_HEADERS.referrerPolicy,
  SECURITY_HEADERS.permissionsPolicy,
  SECURITY_HEADERS.crossOriginOpenerPolicy,
  SECURITY_HEADERS.contentSecurityPolicy,
  SECURITY_HEADERS.strictTransportSecurity,
]

/**
 * The static-asset subset: HSTS, nosniff, referrer and opener. No CSP (an asset
 * is not a document to frame) and no permissions policy (there is no document
 * to grant permissions to).
 */
export const STATIC_ASSET_SECURITY_HEADERS: readonly SecurityHeader[] = [
  SECURITY_HEADERS.contentTypeOptions,
  SECURITY_HEADERS.referrerPolicy,
  SECURITY_HEADERS.crossOriginOpenerPolicy,
  SECURITY_HEADERS.strictTransportSecurity,
]

/**
 * The HSTS value for the current deployment posture (spec #104). The first
 * stage is five minutes; the deliberate ramp is `HSTS_MAX_AGE=31536000` plus
 * `HSTS_INCLUDE_SUBDOMAINS=true`, with no `preload` in either stage. Invalid or
 * absent values fail safe to the five-minute stage.
 */
export function hstsHeaderValue(
  env: Readonly<Record<string, string | undefined>> = {}
): string {
  const parsed = Number.parseInt(env.HSTS_MAX_AGE ?? "", 10)
  const maxAge = Number.isFinite(parsed) && parsed > 0 ? parsed : 300
  const includeSubDomains =
    env.HSTS_INCLUDE_SUBDOMAINS?.trim().toLowerCase() === "true"
  return `max-age=${maxAge}${includeSubDomains ? "; includeSubDomains" : ""}`
}

/** Write one header set onto a response, replacing any previous value. */
function applyHeaderSet(
  target: Headers,
  headers: readonly SecurityHeader[]
): Headers {
  for (const { key, value } of headers) target.set(key, value)
  return target
}

/**
 * Apply the document set to a response's headers.
 *
 * @returns the same `Headers` object, for chaining.
 */
export function applyDocumentSecurityHeaders(
  target: Headers,
  hsts: string = SECURITY_HEADERS.strictTransportSecurity.value
): Headers {
  applyHeaderSet(target, DOCUMENT_SECURITY_HEADERS)
  target.set(SECURITY_HEADERS.strictTransportSecurity.key, hsts)
  return target
}

/**
 * Apply the static-asset subset to a response's headers.
 *
 * @returns the same `Headers` object, for chaining.
 */
export function applyStaticAssetSecurityHeaders(
  target: Headers,
  hsts: string = SECURITY_HEADERS.strictTransportSecurity.value
): Headers {
  applyHeaderSet(target, STATIC_ASSET_SECURITY_HEADERS)
  target.set(SECURITY_HEADERS.strictTransportSecurity.key, hsts)
  return target
}

/**
 * The report-only policy for one request (spec #104 "Browser and session
 * contract", ticket #108). The directive list is exact: no `upgrade-insecure-
 * requests`, no `font-src`, nothing beyond what the spec names.
 *
 * It applies to the public documents and the back office alike. The admin
 * bundle is Payload's own UI; during the report-only window its inline styles
 * and scripts are reported rather than blocked, so no looser directive is
 * needed to keep the back office usable. That exception is documented in
 * `docs/security/evidence/csp-report-only.md`; it must be re-checked before
 * enforcement.
 */
function normaliseExtraOrigins(
  extraConnectOrigins: readonly string[]
): readonly string[] {
  const seen = new Set<string>([MEDIA_PUBLIC_ORIGIN])
  const extras: string[] = []
  for (const raw of extraConnectOrigins) {
    const trimmed = raw.trim()
    if (!trimmed) continue
    try {
      const parsed = new URL(trimmed)
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") continue
      const origin = parsed.origin
      if (seen.has(origin)) continue
      seen.add(origin)
      extras.push(origin)
    } catch {
      continue
    }
  }
  return extras
}

export function reportOnlyContentSecurityPolicy(
  nonce: string,
  extraConnectOrigins: readonly string[] = []
): string {
  const connectSources = [
    "'self'",
    MEDIA_PUBLIC_ORIGIN,
    ...normaliseExtraOrigins(extraConnectOrigins),
  ]
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    `style-src 'self' 'nonce-${nonce}'`,
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    `img-src 'self' data: ${MEDIA_PUBLIC_ORIGIN}`,
    `connect-src ${connectSources.join(" ")}`,
    "worker-src 'self' blob:",
  ].join("; ")
}

/**
 * Apply the report-only policy to a response's headers.
 *
 * @returns the same `Headers` object, for chaining.
 */
export function applyReportOnlyContentSecurityPolicy(
  target: Headers,
  nonce: string,
  extraConnectOrigins: readonly string[] = []
): Headers {
  target.set(
    "Content-Security-Policy-Report-Only",
    reportOnlyContentSecurityPolicy(nonce, extraConnectOrigins)
  )
  return target
}
