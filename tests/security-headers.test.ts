import { describe, expect, it } from "vitest"

import { hstsHeaderValue } from "../lib/security/headers"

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
