import { afterEach, describe, expect, it, vi } from "vitest"

import { logRequestError } from "../lib/observability/request-error-log"

/**
 * Structured error logging (#110) — the unit seam for the one line a handled
 * server failure writes.
 *
 * The seam is stderr, not an internal helper: the test throws an error whose
 * message, like a real failing request, carries a secret, an email address and
 * a token, then asserts the single emitted line is valid JSON carrying only
 * route, status and error class. Nothing from the thrown value may reach the
 * logger's output, including its message or stack.
 */

const ROUTE = "/app/(frontend)/a-propos/page"

/** A named error class, so the log has a class to report and not just "Error". */
class ForcedFailure extends Error {
  override name = "ForcedFailure"
}

describe("request error logging", () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("writes one JSON line with route, status and error class only", () => {
    const written: string[] = []
    const write = vi.spyOn(process.stderr, "write")
    write.mockImplementation(((chunk: string | Uint8Array) => {
      written.push(
        typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8")
      )
      return true
    }) as typeof process.stderr.write)

    const secret = "s3cr3t-database-password"
    const email = "victime@example.com"
    const token = "Bearer eyJhbGciOiJIUzI1NiJ9.c2VjcmV0LXRva2Vu"
    const error = new ForcedFailure(
      `request failed: password=${secret} email=${email} authorization=${token}`
    )

    logRequestError(error, ROUTE)

    expect(written, "one handled failure emits exactly one line").toHaveLength(
      1
    )

    const [line] = written
    expect(
      line.endsWith("\n"),
      "the event is one newline-terminated line"
    ).toBe(true)
    expect(
      line.trimEnd(),
      "the event cannot span more than one line"
    ).not.toContain("\n")

    const event = JSON.parse(line) as Record<string, unknown>
    expect(event).toEqual({
      route: ROUTE,
      status: 500,
      errorClass: "ForcedFailure",
    })

    for (const sensitive of [secret, email, token, "request failed"]) {
      expect(line, `the log must not contain ${sensitive}`).not.toContain(
        sensitive
      )
    }
  })
})
