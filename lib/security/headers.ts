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
 * the suite, #108) share the exact values. Nothing here reads the environment:
 * staging and production serve the same set.
 *
 * Frame protection lives in the CSP (`frame-ancestors`), not a legacy
 * `X-Frame-Options`. HSTS starts at five minutes with neither `preload` nor
 * `includeSubDomains`; the ramp to a year and subdomains is a later, deliberate
 * change (spec #104).
 *
 * ## Extension seam for #108
 *
 * #108 adds report-only CSP enforcement and a per-request nonce on top of this
 * set, in the same request pipeline:
 *
 * ```ts
 * const headers = applyDocumentSecurityHeaders(response.headers)
 * headers.set("Content-Security-Policy", policyWithNonce) // replaces the
 * headers.set("Content-Security-Policy-Report-Only", reportOnly) // frame policy
 * ```
 *
 * One CSP per response is intentional: the enforced policy must include
 * `frame-ancestors 'none'` itself when it replaces the baseline value. Values
 * can be composed from `SECURITY_HEADERS` instead of copied.
 */

/** One response header name/value pair. */
export interface SecurityHeader {
  readonly key: string
  readonly value: string
}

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
export function applyDocumentSecurityHeaders(target: Headers): Headers {
  return applyHeaderSet(target, DOCUMENT_SECURITY_HEADERS)
}

/**
 * Apply the static-asset subset to a response's headers.
 *
 * @returns the same `Headers` object, for chaining.
 */
export function applyStaticAssetSecurityHeaders(target: Headers): Headers {
  return applyHeaderSet(target, STATIC_ASSET_SECURITY_HEADERS)
}
