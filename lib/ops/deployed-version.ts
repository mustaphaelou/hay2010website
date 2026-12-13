/**
 * Deployed-version assertion (#119).
 *
 * "The deployment finished" must mean "the origin serves this commit", not
 * "Coolify returned `finished`". The one observable that distinguishes the two
 * is `/api/health`'s `version` field, which the image receives as `APP_VERSION`
 * from the commit sha (docs/ops/deploy.md).
 *
 * This module is the single assertion: `scripts/assert-deployed-version.mjs`
 * runs it in the CI deploy job, and `scripts/check-ops.mjs` runs it against a
 * local production server with a known `APP_VERSION`, so the same comparison
 * exists locally and in the workflow. It owns the only health-response JSON
 * parser on this path.
 *
 * Retry: a container that just restarted can answer the old release, a 503 or
 * nothing at all for a few seconds. The default budget is 12 attempts ten
 * seconds apart (about two minutes), bounded at both ends; every failed attempt
 * is retried, including a version mismatch, because the old container may still
 * own the socket while the new one warms up.
 *
 * Safety: the result carries the expected version, the served version, the URL
 * and a short transport detail. It never carries a request header, an Access
 * service token or an environment value, so a CI log can print it as-is.
 */

/** The workflow's budget: 12 attempts, ten seconds apart (about two minutes). */
export const DEFAULT_ATTEMPTS = 12
export const DEFAULT_RETRY_DELAY_MS = 10_000
export const DEFAULT_REQUEST_TIMEOUT_MS = 10_000

/** Upper bounds keep a typo in an argument list from becoming a hung job. */
export const MAX_ATTEMPTS = 60
export const MAX_RETRY_DELAY_MS = 60_000
export const MAX_REQUEST_TIMEOUT_MS = 60_000

export interface DeployedVersionOptions {
  /** Origin of the deployment, e.g. `https://staging.hay2010.ma`. */
  readonly baseUrl: string
  /** The commit sha the deployment must serve (CI: `github.sha`). */
  readonly expectVersion: string
  /** Maximum number of health probes. Defaults to 12. */
  readonly attempts?: number
  /** Wait between probes, in milliseconds. Defaults to 10 s. */
  readonly retryDelayMs?: number
  /** Per-request timeout, in milliseconds. Defaults to 10 s. */
  readonly requestTimeoutMs?: number
  /** Extra request headers, e.g. the Cloudflare Access service token pair. */
  readonly headers?: Readonly<Record<string, string>>
}

export type DeployedVersionFailureReason =
  | "mismatch"
  | "unreachable"
  | "invalid-response"

export interface DeployedVersionResult {
  readonly ok: boolean
  /** The probed `/api/health` URL, safe to print. */
  readonly url: string
  readonly expected: string
  /** The last version the deployment served, or null when none was readable. */
  readonly actual: string | null
  readonly attempts: number
  readonly reason: DeployedVersionFailureReason | null
  /** A short transport or response detail; never a header or a credential. */
  readonly detail: string | null
}

/** The Access service-token environment pair, as GitHub passes it to the CLI. */
export interface AccessEnvironment {
  readonly CF_ACCESS_CLIENT_ID?: string
  readonly CF_ACCESS_CLIENT_SECRET?: string
}

/**
 * Build the health URL from a deployment origin. An absolute path deliberately
 * replaces any path on the base, so `https://host/` and `https://host/prefix`
 * both probe the origin's `/api/health`.
 */
export function healthUrl(baseUrl: string): string {
  return new URL("/api/health", baseUrl).toString()
}

/**
 * Send the Cloudflare Access service-token headers only when both halves are
 * configured. A half-configured pair is a configuration error, not a reason to
 * probe anonymously and report an opaque failure.
 */
export function accessHeaders(
  environment: AccessEnvironment
): Record<string, string> {
  const clientId = (environment.CF_ACCESS_CLIENT_ID ?? "").trim()
  const clientSecret = (environment.CF_ACCESS_CLIENT_SECRET ?? "").trim()

  if (clientId === "" && clientSecret === "") return {}
  if (clientId === "" || clientSecret === "") {
    throw new Error(
      "CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET must be set together"
    )
  }

  return {
    "CF-Access-Client-Id": clientId,
    "CF-Access-Client-Secret": clientSecret,
  }
}

/** One probe's observation, before the attempt budget is applied. */
interface ProbeOutcome {
  readonly actual: string | null
  /** Null only when the response is healthy and the version is readable. */
  readonly reason: DeployedVersionFailureReason | null
  readonly detail: string | null
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function requireIntegerInRange(
  label: string,
  value: number,
  minimum: number,
  maximum: number
): number {
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new Error(
      `${label} must be an integer between ${minimum} and ${maximum}, got ${String(value)}`
    )
  }
  return value
}

function resolveBudget(options: DeployedVersionOptions): {
  attempts: number
  retryDelayMs: number
  requestTimeoutMs: number
} {
  if (options.baseUrl.trim() === "") {
    throw new Error("a deployment base URL is required")
  }
  if (options.expectVersion.trim() === "") {
    throw new Error("an expected version is required")
  }

  return {
    attempts: requireIntegerInRange(
      "attempts",
      options.attempts ?? DEFAULT_ATTEMPTS,
      1,
      MAX_ATTEMPTS
    ),
    retryDelayMs: requireIntegerInRange(
      "retryDelayMs",
      options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS,
      0,
      MAX_RETRY_DELAY_MS
    ),
    requestTimeoutMs: requireIntegerInRange(
      "requestTimeoutMs",
      options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS,
      1,
      MAX_REQUEST_TIMEOUT_MS
    ),
  }
}

async function probe(
  url: string,
  headers: Readonly<Record<string, string>>,
  requestTimeoutMs: number
): Promise<ProbeOutcome> {
  let response: Response
  try {
    response = await fetch(url, {
      // `no-store` and `no-cache` keep a CDN or a proxy from replaying the
      // previous release's report after Coolify switched containers.
      cache: "no-store",
      headers: {
        accept: "application/json",
        "cache-control": "no-cache",
        ...headers,
      },
      redirect: "manual",
      signal: AbortSignal.timeout(requestTimeoutMs),
    })
  } catch (error) {
    return { actual: null, reason: "unreachable", detail: errorMessage(error) }
  }

  let text = ""
  try {
    text = await response.text()
  } catch (error) {
    return { actual: null, reason: "unreachable", detail: errorMessage(error) }
  }

  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    body = undefined
  }
  const version =
    typeof body === "object" && body !== null
      ? (body as { version?: unknown }).version
      : undefined
  const actual = typeof version === "string" ? version : null

  // A 503 is the transient warm-up answer: the container is up but not ready.
  // Report it as unreachable so the attempt is retried, not accepted.
  if (response.status !== 200) {
    return {
      actual,
      reason: "unreachable",
      detail: `HTTP ${response.status}`,
    }
  }
  if (actual === null) {
    return {
      actual: null,
      reason: "invalid-response",
      detail: "the health response does not carry a string version",
    }
  }

  return { actual, reason: null, detail: null }
}

/** @param {number} milliseconds */
function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

/**
 * Probe `/api/health` until it serves `expectVersion` or the attempt budget is
 * spent. Never throws for a deployment failure; returns a printable result so
 * both the CLI and the ops check can report the same observations.
 */
export async function assertDeployedVersion(
  options: DeployedVersionOptions
): Promise<DeployedVersionResult> {
  const { attempts, retryDelayMs, requestTimeoutMs } = resolveBudget(options)
  const url = healthUrl(options.baseUrl)
  const headers = options.headers ?? {}

  let last: ProbeOutcome = {
    actual: null,
    reason: "unreachable",
    detail: "no probe was made",
  }
  let attempt = 0

  for (attempt = 1; attempt <= attempts; attempt += 1) {
    last = await probe(url, headers, requestTimeoutMs)
    if (last.reason === null && last.actual === options.expectVersion) {
      return {
        ok: true,
        url,
        expected: options.expectVersion,
        actual: last.actual,
        attempts: attempt,
        reason: null,
        detail: null,
      }
    }
    if (attempt < attempts) await delay(retryDelayMs)
  }

  return {
    ok: false,
    url,
    expected: options.expectVersion,
    actual: last.actual,
    attempts,
    reason: last.reason,
    detail: last.detail,
  }
}

/**
 * The one printable summary. On failure it names the expected version, the
 * served version (or that none was readable), the URL and the attempt count.
 */
export function describeDeployedVersion(
  result: DeployedVersionResult
): string {
  if (result.ok) {
    return `deployed version matches: ${result.actual} at ${result.url} (attempt ${result.attempts})`
  }

  const served = result.actual ?? "no readable version"
  const detail = result.detail === null ? "" : ` (${result.detail})`
  return (
    `deployed version mismatch: expected ${result.expected}, ` +
    `got ${served} from ${result.url} after ${result.attempts} attempt(s)${detail}`
  )
}
