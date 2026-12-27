import { describe, expect, it } from "vitest"

import {
  hstsHeaderValue,
  reportOnlyContentSecurityPolicy,
  SECURITY_HEADERS,
} from "../lib/security/headers"

/**
 * HSTS ramp switch (#107, spec #104).
 *
 * The ramp is a deployment posture, not a per-route decision: the first stage
 * is five minutes, and the deliberate ramp is one year with subdomains. Neither
 * stage may carry `preload`. Invalid input fails safe to the first stage.
 */
describe("HSTS ramp (#107)", () => {
  it("defaults to five minutes with no subdomains or preload", () => {
    expect(hstsHeaderValue({})).toBe("max-age=300")
    expect(hstsHeaderValue({ HSTS_MAX_AGE: "soon" })).toBe("max-age=300")
    expect(hstsHeaderValue({ HSTS_MAX_AGE: "0" })).toBe("max-age=300")
  })

  it("serves the one-year stage through the environment switch", () => {
    expect(
      hstsHeaderValue({
        HSTS_MAX_AGE: "31536000",
        HSTS_INCLUDE_SUBDOMAINS: "true",
      })
    ).toBe("max-age=31536000; includeSubDomains")
  })

  it("never emits preload", () => {
    const long = hstsHeaderValue({
      HSTS_MAX_AGE: "31536000",
      HSTS_INCLUDE_SUBDOMAINS: "true",
    })
    expect(long).not.toContain("preload")
  })
})

describe("Carte de présence CSP and permissions (#227, ADR-0014)", () => {
  it("keeps geolocation disabled and allows only the first-party R2 origin and blob workers", () => {
    expect(SECURITY_HEADERS.permissionsPolicy.value).toBe(
      "camera=(), microphone=(), geolocation=()"
    )
    expect(reportOnlyContentSecurityPolicy("test-nonce-value")).toBe(
      [
        "default-src 'self'",
        "script-src 'self' 'nonce-test-nonce-value' 'strict-dynamic'",
        "style-src 'self' 'nonce-test-nonce-value'",
        "object-src 'none'",
        "base-uri 'none'",
        "frame-ancestors 'none'",
        "form-action 'self'",
        "img-src 'self' data: https://media.hay2010.eguidar.com",
        "connect-src 'self' https://media.hay2010.eguidar.com",
        "worker-src 'self' blob:",
      ].join("; ")
    )
  })

  it("appends valid deduplicated runtime connect-src origins without losing 'self' or the media origin", () => {
    const csp = reportOnlyContentSecurityPolicy("test-nonce-value", [
      "https://tiles.example.com",
      "https://tiles.example.com",
      "https://media.hay2010.eguidar.com",
      "",
      "  ",
    ])
    expect(csp).toContain(
      "connect-src 'self' https://media.hay2010.eguidar.com https://tiles.example.com"
    )
    expect(
      csp.match(/https:\/\/media\.hay2010\.eguidar\.com/g)?.length
    ).toBe(2) // once in img-src, once in connect-src
    expect(csp.match(/https:\/\/tiles\.example\.com/g)?.length).toBe(1)
  })
})
