#!/usr/bin/env node
/**
 * Assert that a deployment serves this commit (#119).
 *
 * Usage:
 *   node scripts/assert-deployed-version.mjs \
 *     --url https://staging.hay2010.ma \
 *     --expect-version "$(git rev-parse HEAD)"
 *
 * The CI deploy job runs this immediately after Coolify reports `finished`
 * (docs/ops/deploy.md §1); an operator runs the same command after a manual
 * deploy or a rollback. It is a thin wrapper around
 * `lib/ops/deployed-version.ts`, which `scripts/check-ops.mjs` also uses — one
 * assertion, two call sites, no second health parser.
 *
 * Cloudflare Access: set CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET to
 * send the service-token headers. Set neither to probe anonymously; setting
 * only one is a configuration error. The secret is never printed.
 *
 * Exit codes:
 *   0  the deployment serves the expected version
 *   1  the bounded retries were spent without a matching version
 *   2  usage or configuration error (bad argument, half an Access pair)
 */
import {
  DEFAULT_ATTEMPTS,
  DEFAULT_REQUEST_TIMEOUT_MS,
  DEFAULT_RETRY_DELAY_MS,
  MAX_ATTEMPTS,
  MAX_REQUEST_TIMEOUT_MS,
  MAX_RETRY_DELAY_MS,
  accessHeaders,
  assertDeployedVersion,
  describeDeployedVersion,
} from "../lib/ops/deployed-version.ts"

class UsageError extends Error {}

function usage() {
  return [
    "Usage: node scripts/assert-deployed-version.mjs --url <origin> --expect-version <sha>",
    "",
    "Read <origin>/api/health and exit 0 only when its `version` equals",
    "<sha>. Retries a bounded number of times so a just-restarted container",
    "can warm up, and prints both versions and the URL on failure.",
    "",
    "Options:",
    `  --url <origin>                Deployment origin (e.g. https://staging.hay2010.ma)`,
    `  --expect-version <sha>        Version the origin must report (CI: github.sha)`,
    `  --attempts <n>                Health probes, 1..${MAX_ATTEMPTS} (default: ${DEFAULT_ATTEMPTS})`,
    `  --delay-ms <n>                Wait between probes, 0..${MAX_RETRY_DELAY_MS} ms`,
    `                                (default: ${DEFAULT_RETRY_DELAY_MS})`,
    `  --request-timeout-ms <n>      Per-request timeout, 1..${MAX_REQUEST_TIMEOUT_MS} ms`,
    `                                (default: ${DEFAULT_REQUEST_TIMEOUT_MS})`,
    "  -h, --help                    Show this help",
    "",
    "Environment (all optional, sent only as a pair):",
    "  CF_ACCESS_CLIENT_ID           Cloudflare Access service-token id",
    "  CF_ACCESS_CLIENT_SECRET       Cloudflare Access service-token secret",
    "",
    "Exit codes: 0 match, 1 version assertion failed, 2 usage/configuration error.",
  ].join("\n")
}

function integerFlag(name, raw) {
  if (raw === undefined || !/^\d+$/.test(raw)) {
    throw new UsageError(`${name} requires a non-negative integer`)
  }
  return Number(raw)
}

function parseArgs(argv) {
  const options = {
    help: false,
    url: undefined,
    expectVersion: undefined,
    attempts: undefined,
    retryDelayMs: undefined,
    requestTimeoutMs: undefined,
  }

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]

    if (arg === "-h" || arg === "--help") {
      options.help = true
      continue
    }

    const equals = arg.indexOf("=")
    const name = equals === -1 ? arg : arg.slice(0, equals)
    const inline = equals === -1 ? undefined : arg.slice(equals + 1)

    const takeValue = () => {
      if (inline !== undefined) {
        if (inline === "") throw new UsageError(`${name} requires a value`)
        return inline
      }
      const value = argv[index + 1]
      if (value === undefined || value.startsWith("--")) {
        throw new UsageError(`${name} requires a value`)
      }
      index += 1
      return value
    }

    if (name === "--url") {
      options.url = takeValue()
      continue
    }
    if (name === "--expect-version") {
      options.expectVersion = takeValue()
      continue
    }
    if (name === "--attempts") {
      options.attempts = integerFlag(name, takeValue())
      continue
    }
    if (name === "--delay-ms") {
      options.retryDelayMs = integerFlag(name, takeValue())
      continue
    }
    if (name === "--request-timeout-ms") {
      options.requestTimeoutMs = integerFlag(name, takeValue())
      continue
    }

    throw new UsageError(`unknown argument ${JSON.stringify(arg)}`)
  }

  return options
}

async function main(argv) {
  let options
  try {
    options = parseArgs(argv)
  } catch (error) {
    if (!(error instanceof UsageError)) throw error
    console.error(`[deploy-version] ${error.message}\n\n${usage()}`)
    return 2
  }

  if (options.help) {
    console.log(usage())
    return 0
  }

  if (options.url === undefined || options.url === "") {
    console.error(`[deploy-version] --url is required\n\n${usage()}`)
    return 2
  }
  if (options.expectVersion === undefined || options.expectVersion === "") {
    console.error(`[deploy-version] --expect-version is required\n\n${usage()}`)
    return 2
  }

  let parsed
  try {
    parsed = new URL(options.url)
  } catch {
    console.error(`[deploy-version] --url must be an absolute URL\n\n${usage()}`)
    return 2
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    console.error(`[deploy-version] --url must use http or https\n\n${usage()}`)
    return 2
  }

  let headers
  try {
    headers = accessHeaders(process.env)
  } catch (error) {
    console.error(
      `[deploy-version] ${error instanceof Error ? error.message : String(error)}`
    )
    return 2
  }

  const attempts = options.attempts ?? DEFAULT_ATTEMPTS
  const retryDelayMs = options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS
  const requestTimeoutMs =
    options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS
  if (attempts < 1 || attempts > MAX_ATTEMPTS) {
    console.error(`[deploy-version] --attempts must be 1..${MAX_ATTEMPTS}`)
    return 2
  }

  console.log(
    `[deploy-version] asserting ${parsed.origin}/api/health serves ${options.expectVersion}` +
      ` (${attempts} attempts, ${retryDelayMs} ms apart)`
  )

  let result
  try {
    result = await assertDeployedVersion({
      baseUrl: parsed.toString(),
      expectVersion: options.expectVersion,
      attempts,
      retryDelayMs,
      requestTimeoutMs,
      headers,
    })
  } catch (error) {
    console.error(
      `[deploy-version] ${error instanceof Error ? error.message : String(error)}`
    )
    return 2
  }

  if (result.ok) {
    console.log(`[deploy-version] PASS  ${describeDeployedVersion(result)}`)
    return 0
  }

  // One line GitHub renders as an error annotation; it carries the expected
  // version, the served version and the URL, never a header or a token.
  console.error(`::error::${describeDeployedVersion(result)}`)
  return 1
}

process.exitCode = await main(process.argv.slice(2))
