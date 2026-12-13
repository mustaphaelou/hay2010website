import { spawn } from "node:child_process"
import http from "node:http"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  accessHeaders,
  assertDeployedVersion,
  describeDeployedVersion,
} from "../lib/ops/deployed-version"

/**
 * Deploy-version assertion (#119).
 *
 * Seam: the shared module the CI deploy job and `scripts/check-ops.mjs` both
 * call. The tests run it against a real loopback HTTP server, so the behaviour
 * observed is the one a deployment produces — a status code, a JSON body and a
 * request header — never a mocked fetch or a private step.
 *
 * "Finished" means serving this commit: the assertion must pass on a matching
 * version, fail with both versions and the URL on a mismatch, keep retrying
 * while a restarted container warms up, and stop at a bounded number of
 * attempts. No real Coolify or Cloudflare is involved.
 */

const EXPECTED = "0123456789abcdef0123456789abcdef01234567"
const OLD = "fedcba9876543210fedcba9876543210fedcba98"
const ACCESS_SECRET = "test-access-secret-never-print"

interface HealthRequest {
  readonly url: string
  readonly headers: http.IncomingHttpHeaders
}

interface HealthOutcome {
  status?: number
  body?: unknown
  delayMs?: number
  /** Leave the request unanswered, so the client's request timeout fires. */
  hang?: boolean
}

interface HealthServer {
  readonly baseUrl: string
  readonly requests: HealthRequest[]
  close(): Promise<void>
}

/**
 * A real loopback `/api/health`, answering per request number (1-based) so a
 * test can model a container that warms up, a mismatch, or a hang.
 */
async function startHealthServer(
  respond: (request: number) => HealthOutcome
): Promise<HealthServer> {
  const requests: HealthRequest[] = []
  const server = http.createServer((request, response) => {
    requests.push({ url: request.url ?? "", headers: request.headers })
    const outcome = respond(requests.length)
    if (outcome.hang) return

    const send = () => {
      response.statusCode = outcome.status ?? 200
      response.setHeader("content-type", "application/json")
      response.end(JSON.stringify(outcome.body ?? {}))
    }
    if (outcome.delayMs) setTimeout(send, outcome.delayMs)
    else send()
  })

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const address = server.address()
  if (address === null || typeof address === "string") {
    throw new Error("the loopback health server did not bind a TCP port")
  }

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    requests,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections()
        server.close(() => resolve())
      }),
  }
}

/** Run the shared CLI exactly as the workflow does. */
async function runCli(
  args: string[],
  env: Record<string, string> = {}
): Promise<{ status: number; stdout: string; stderr: string }> {
  const child = spawn(
    process.execPath,
    [path.join(process.cwd(), "scripts", "assert-deployed-version.mjs"), ...args],
    {
      cwd: process.cwd(),
      env: { ...process.env, ...env },
      stdio: ["ignore", "pipe", "pipe"],
    }
  )
  let stdout = ""
  let stderr = ""
  child.stdout.setEncoding("utf8")
  child.stderr.setEncoding("utf8")
  child.stdout.on("data", (chunk: string) => {
    stdout += chunk
  })
  child.stderr.on("data", (chunk: string) => {
    stderr += chunk
  })
  const status = await new Promise<number>((resolve, reject) => {
    child.on("error", reject)
    child.on("close", (code) => resolve(code ?? -1))
  })
  return { status, stdout, stderr }
}

describe("deployed version assertion (#119)", () => {
  it("passes when the deployed health endpoint serves the expected commit", async () => {
    const server = await startHealthServer(() => ({
      body: { status: "ok", version: EXPECTED },
    }))
    try {
      const result = await assertDeployedVersion({
        baseUrl: server.baseUrl,
        expectVersion: EXPECTED,
        attempts: 3,
        retryDelayMs: 5,
      })

      expect(result.ok).toBe(true)
      expect(result.actual).toBe(EXPECTED)
      expect(result.attempts).toBe(1)
      expect(result.url).toBe(`${server.baseUrl}/api/health`)
      expect(server.requests).toHaveLength(1)
    } finally {
      await server.close()
    }
  })

  it("fails with both versions and the URL when the deployment serves an older commit", async () => {
    const server = await startHealthServer(() => ({
      body: { status: "ok", version: OLD },
    }))
    try {
      const result = await assertDeployedVersion({
        baseUrl: server.baseUrl,
        expectVersion: EXPECTED,
        attempts: 2,
        retryDelayMs: 5,
      })

      expect(result.ok).toBe(false)
      expect(result.actual).toBe(OLD)
      expect(result.attempts).toBe(2)
      expect(server.requests).toHaveLength(2)

      const message = describeDeployedVersion(result)
      expect(message).toContain(EXPECTED)
      expect(message).toContain(OLD)
      expect(message).toContain(result.url)
    } finally {
      await server.close()
    }
  })

  it("retries while a restarted container warms up and passes once it catches up", async () => {
    const server = await startHealthServer((request) =>
      request < 3
        ? { body: { status: "ok", version: OLD } }
        : { body: { status: "ok", version: EXPECTED } }
    )
    try {
      const result = await assertDeployedVersion({
        baseUrl: server.baseUrl,
        expectVersion: EXPECTED,
        attempts: 5,
        retryDelayMs: 10,
      })

      expect(result.ok).toBe(true)
      expect(result.attempts).toBe(3)
      expect(server.requests).toHaveLength(3)
    } finally {
      await server.close()
    }
  })

  it("retries a warming container that answers 503, then passes", async () => {
    const server = await startHealthServer((request) =>
      request === 1
        ? { status: 503, body: { status: "error", version: EXPECTED } }
        : { body: { status: "ok", version: EXPECTED } }
    )
    try {
      const result = await assertDeployedVersion({
        baseUrl: server.baseUrl,
        expectVersion: EXPECTED,
        attempts: 3,
        retryDelayMs: 5,
      })

      expect(result.ok).toBe(true)
      expect(result.attempts).toBe(2)
      expect(server.requests).toHaveLength(2)
    } finally {
      await server.close()
    }
  })

  it("stops at the bounded attempt count and reports the last served version", async () => {
    const server = await startHealthServer(() => ({
      body: { status: "ok", version: OLD },
    }))
    try {
      const startedAt = Date.now()
      const result = await assertDeployedVersion({
        baseUrl: server.baseUrl,
        expectVersion: EXPECTED,
        attempts: 3,
        retryDelayMs: 5,
      })
      const elapsedMs = Date.now() - startedAt

      expect(result.ok).toBe(false)
      expect(result.attempts).toBe(3)
      expect(server.requests).toHaveLength(3)
      // Three attempts and two short waits: bounded, not an open-ended poll.
      expect(elapsedMs).toBeLessThan(5_000)
      expect(describeDeployedVersion(result)).toContain(OLD)
    } finally {
      await server.close()
    }
  })

  it("bounds each request even when the endpoint never answers", async () => {
    const server = await startHealthServer(() => ({ hang: true }))
    try {
      const startedAt = Date.now()
      const result = await assertDeployedVersion({
        baseUrl: server.baseUrl,
        expectVersion: EXPECTED,
        attempts: 2,
        retryDelayMs: 5,
        requestTimeoutMs: 50,
      })
      const elapsedMs = Date.now() - startedAt

      expect(result.ok).toBe(false)
      expect(result.attempts).toBe(2)
      expect(result.actual).toBeNull()
      expect(elapsedMs).toBeLessThan(5_000)
      expect(describeDeployedVersion(result)).toContain(EXPECTED)
      expect(describeDeployedVersion(result)).toContain(result.url)
    } finally {
      await server.close()
    }
  })

  it("sends the Cloudflare Access service headers only when the pair is configured", async () => {
    const server = await startHealthServer(() => ({
      body: { status: "ok", version: EXPECTED },
    }))
    try {
      const headers = accessHeaders({
        CF_ACCESS_CLIENT_ID: "service-token-id.access",
        CF_ACCESS_CLIENT_SECRET: ACCESS_SECRET,
      })
      const result = await assertDeployedVersion({
        baseUrl: server.baseUrl,
        expectVersion: EXPECTED,
        attempts: 1,
        headers,
      })

      expect(result.ok).toBe(true)
      expect(server.requests[0]?.headers["cf-access-client-id"]).toBe(
        "service-token-id.access"
      )
      expect(server.requests[0]?.headers["cf-access-client-secret"]).toBe(
        ACCESS_SECRET
      )
      // The result is safe to print in a public CI log.
      expect(JSON.stringify(result)).not.toContain(ACCESS_SECRET)
    } finally {
      await server.close()
    }
  })

  it("sends no Access headers when no service token is configured", async () => {
    const server = await startHealthServer(() => ({
      body: { status: "ok", version: EXPECTED },
    }))
    try {
      await assertDeployedVersion({
        baseUrl: server.baseUrl,
        expectVersion: EXPECTED,
        attempts: 1,
      })

      expect(server.requests[0]?.headers["cf-access-client-id"]).toBeUndefined()
      expect(
        server.requests[0]?.headers["cf-access-client-secret"]
      ).toBeUndefined()
    } finally {
      await server.close()
    }
  })

  it("refuses a half-configured Access service token instead of probing anonymously", () => {
    expect(() =>
      accessHeaders({ CF_ACCESS_CLIENT_ID: "service-token-id.access" })
    ).toThrow(/CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET/)
    expect(() =>
      accessHeaders({ CF_ACCESS_CLIENT_SECRET: ACCESS_SECRET })
    ).toThrow(/CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET/)
  })
})

describe("deploy-version CLI (#119)", () => {
  it("exits 0 and reports the match on the expected commit", async () => {
    const server = await startHealthServer(() => ({
      body: { status: "ok", version: EXPECTED },
    }))
    try {
      const run = await runCli([
        "--url",
        server.baseUrl,
        "--expect-version",
        EXPECTED,
        "--attempts",
        "2",
        "--delay-ms",
        "5",
      ])

      expect(run.status, run.stderr).toBe(0)
      expect(run.stdout).toContain("PASS")
      expect(run.stdout).toContain(EXPECTED)
    } finally {
      await server.close()
    }
  })

  it("exits 1 with an error annotation naming both versions and the URL, never the token", async () => {
    const server = await startHealthServer(() => ({
      body: { status: "ok", version: OLD },
    }))
    try {
      const run = await runCli(
        [
          "--url",
          server.baseUrl,
          "--expect-version",
          EXPECTED,
          "--attempts",
          "1",
        ],
        {
          CF_ACCESS_CLIENT_ID: "service-token-id.access",
          CF_ACCESS_CLIENT_SECRET: ACCESS_SECRET,
        }
      )

      expect(run.status, run.stderr).toBe(1)
      expect(run.stderr).toContain("::error::")
      expect(run.stderr).toContain(EXPECTED)
      expect(run.stderr).toContain(OLD)
      expect(run.stderr).toContain(`${server.baseUrl}/api/health`)
      expect(`${run.stdout}${run.stderr}`).not.toContain(ACCESS_SECRET)
      // The Access headers did reach the deployment.
      expect(server.requests[0]?.headers["cf-access-client-id"]).toBe(
        "service-token-id.access"
      )
    } finally {
      await server.close()
    }
  })

  it("exits 2 on a usage error", async () => {
    const run = await runCli(["--url", "http://127.0.0.1:1"])

    expect(run.status).toBe(2)
    expect(run.stderr).toContain("--expect-version")
  })

  it("exits 2 when only half of the Access pair is configured", async () => {
    const server = await startHealthServer(() => ({
      body: { status: "ok", version: EXPECTED },
    }))
    try {
      const run = await runCli(
        [
          "--url",
          server.baseUrl,
          "--expect-version",
          EXPECTED,
          "--attempts",
          "1",
        ],
        { CF_ACCESS_CLIENT_ID: "service-token-id.access" }
      )

      expect(run.status).toBe(2)
      expect(run.stderr).toContain("CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET")
    } finally {
      await server.close()
    }
  })

  it("accepts the documented defaults when the bounds are omitted", async () => {
    const server = await startHealthServer(() => ({
      body: { status: "ok", version: EXPECTED },
    }))
    try {
      const run = await runCli([
        "--url",
        `${server.baseUrl}/`,
        "--expect-version",
        EXPECTED,
      ])

      expect(run.status, run.stderr).toBe(0)
    } finally {
      await server.close()
    }
  })
})
