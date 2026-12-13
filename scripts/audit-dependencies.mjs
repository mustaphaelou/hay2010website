#!/usr/bin/env node
/**
 * Runtime-reachability-aware dependency audit gate (#123).
 *
 * Runs `npm audit --omit=dev --json` against the production tree, resolves
 * every high/critical advisory to the package that carries it, classifies that
 * package from a static scan of the shipping source, and fails on any advisory
 * that a valid entry in docs/security/waiver-register.md does not excuse. The
 * full development tree is reported, never gated.
 *
 * The same pure function is used by tests with fixture JSON, a fixture register
 * and an explicit --today, so no assertion shells out to npm or depends on the
 * wall clock.
 *
 * Exit codes:
 *   0  every high/critical production advisory is validly waived
 *   1  the register or the audit gate failed
 *   2  usage error, unreadable input, or npm audit produced no usable JSON
 */
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import {
  describeAuditGate,
  evaluateAuditGate,
} from "../lib/security/audit-gate.ts"
import { scanRuntimeImports } from "../lib/security/runtime-imports.ts"

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
)
const defaultRegister = path.join(
  projectRoot,
  "docs",
  "security",
  "waiver-register.md"
)

class UsageError extends Error {}

function usage() {
  return [
    "Usage: node scripts/audit-dependencies.mjs [options]",
    "",
    "Gate high/critical advisories in the production dependency tree on",
    "runtime reachability and a dated waiver (#123).",
    "",
    "Options:",
    "  --audit-json <path>      Production audit JSON (default: run npm audit)",
    "  --dev-audit-json <path>  Full audit JSON, report only (default: run npm audit)",
    "  --register <path>        Waiver register Markdown",
    "                           (default: docs/security/waiver-register.md)",
    "  --today <date>           UTC validation date, YYYY-MM-DD",
    "                           (default: current UTC date)",
    "  --root <dir>             Source tree to scan (default: repository root)",
    "  -h, --help               Show this help",
    "",
    "Exit codes: 0 pass, 1 gate or register failure, 2 usage/input error.",
  ].join("\n")
}

function parseArgs(argv) {
  const options = {
    help: false,
    auditJson: null,
    devAuditJson: null,
    register: null,
    today: undefined,
    root: projectRoot,
  }

  const takeValue = (arg, index) => {
    const value = argv[index + 1]
    if (value === undefined || value.startsWith("--")) {
      throw new UsageError(`${arg} requires a value`)
    }
    return value
  }

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === "--help" || arg === "-h") {
      options.help = true
      continue
    }

    const long = arg.match(/^--(audit-json|dev-audit-json|register|today|root)=(.*)$/)
    if (long) {
      if (long[2] === "") throw new UsageError(`--${long[1]} requires a value`)
      options[long[1].replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())] =
        long[2]
      continue
    }

    if (arg === "--audit-json") {
      options.auditJson = takeValue(arg, index)
      index += 1
      continue
    }
    if (arg === "--dev-audit-json") {
      options.devAuditJson = takeValue(arg, index)
      index += 1
      continue
    }
    if (arg === "--register") {
      options.register = takeValue(arg, index)
      index += 1
      continue
    }
    if (arg === "--today") {
      options.today = takeValue(arg, index)
      index += 1
      continue
    }
    if (arg === "--root") {
      options.root = takeValue(arg, index)
      index += 1
      continue
    }
    if (arg.startsWith("--")) {
      throw new UsageError(`unknown argument ${JSON.stringify(arg)}`)
    }
    throw new UsageError(`unexpected argument ${JSON.stringify(arg)}`)
  }

  return options
}

/** Run an npm audit command and parse its JSON, tolerating exit code 1. */
function runAudit(args, label) {
  const result = spawnSync("npm", args, {
    cwd: projectRoot,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    timeout: 180_000,
  })

  if (result.error) {
    throw new Error(`${label}: npm audit could not run: ${result.error.message}`)
  }

  const stdout = (result.stdout ?? "").trim()
  if (stdout === "") {
    const detail = (result.stderr ?? "").trim()
    throw new Error(
      `${label}: npm audit produced no JSON${detail ? `: ${detail}` : ""}`
    )
  }

  try {
    const parsed = JSON.parse(stdout)
    if (parsed?.error) {
      throw new Error(
        `${label}: npm audit failed: ${parsed.error.summary ?? parsed.error.code ?? "unknown error"}`
      )
    }
    return parsed
  } catch {
    // npm can prepend a notice; take the first JSON object in that case.
    const start = stdout.indexOf("{")
    if (start >= 0) {
      try {
        const parsed = JSON.parse(stdout.slice(start))
        if (parsed?.error) {
          throw new Error(
            `${label}: npm audit failed: ${parsed.error.summary ?? parsed.error.code ?? "unknown error"}`
          )
        }
        return parsed
      } catch {
        // fall through
      }
    }
    throw new Error(`${label}: npm audit output was not valid JSON`)
  }
}

function readJson(file, label) {
  let text
  try {
    text = readFileSync(path.resolve(file), "utf8")
  } catch (error) {
    throw new Error(`${label}: cannot read ${file}: ${error.message}`)
  }
  try {
    return JSON.parse(text)
  } catch {
    throw new Error(`${label}: ${file} is not valid JSON`)
  }
}

function formatCounts(summary) {
  const counts = summary.severityCounts
  return `critical ${counts.critical}, high ${counts.high}, moderate ${counts.moderate}, low ${counts.low}, info ${counts.info}`
}

function main(argv) {
  let options
  try {
    options = parseArgs(argv)
  } catch (error) {
    if (!(error instanceof UsageError)) throw error
    console.error(`[audit:deps] ${error.message}\n\n${usage()}`)
    return 2
  }

  if (options.help) {
    console.log(usage())
    return 0
  }

  const registerPath = options.register
    ? path.resolve(options.register)
    : defaultRegister
  const displayRegister = path.relative(process.cwd(), registerPath) || registerPath

  let registerMarkdown
  try {
    registerMarkdown = readFileSync(registerPath, "utf8")
  } catch (error) {
    console.error(
      `[audit:deps] cannot read ${displayRegister}: ${error.message}`
    )
    return 2
  }

  let production
  let development = null
  try {
    production =
      options.auditJson === null
        ? runAudit(["audit", "--omit=dev", "--json"], "production tree")
        : readJson(options.auditJson, "production tree")
    development =
      options.devAuditJson !== null
        ? readJson(options.devAuditJson, "development tree")
        : options.auditJson === null
          ? runAudit(["audit", "--json"], "development tree")
          : null
  } catch (error) {
    console.error(`[audit:deps] ${error.message}`)
    return 2
  }

  let imports
  try {
    imports = scanRuntimeImports(path.resolve(options.root))
  } catch (error) {
    console.error(
      `[audit:deps] cannot scan ${options.root}: ${error.message}`
    )
    return 2
  }

  let result
  try {
    result = evaluateAuditGate({
      production,
      development,
      registerMarkdown,
      today: options.today,
      imports,
    })
  } catch (error) {
    console.error(`[audit:deps] ${error.message}`)
    return 2
  }

  console.log(`[audit:deps] register: ${displayRegister}`)
  console.log(
    `[audit:deps] production tree: ${result.production.total} advisories (${formatCounts(result.production)}); ${result.production.highCritical} high/critical`
  )
  if (result.development === null) {
    console.log(
      "[audit:deps] development tree: not scanned (fixture input); it is report-only in CI"
    )
  } else {
    console.log(
      `[audit:deps] development tree (report only, never gated): ${result.development.total} advisories (${formatCounts(result.development)})`
    )
    if (result.development.packages.length > 0) {
      console.log(
        `[audit:deps] development high/critical packages: ${result.development.packages.join(", ")}`
      )
    }
  }
  console.log(
    `[audit:deps] reachability scan: ${imports.files.length} file(s), ${imports.packages.length} package(s), ${Object.keys(imports.runtime).length} runtime-reachable, ${Object.keys(imports.admin).length} admin-only`
  )

  if (result.findings.length > 0) {
    console.log("[audit:deps] production findings:")
    for (const finding of result.findings) {
      const waiver = finding.waiver
        ? `; waiver expires ${finding.waiver.expiry} (${finding.waiver.owner})`
        : ""
      console.log(
        `  ${finding.status.padEnd(15)} ${finding.package} ${finding.advisory} [${finding.packageSeverity}] ${finding.classification} — ${finding.classificationReason}${waiver}`
      )
    }
  }

  if (result.errors.length > 0) {
    console.log("[audit:deps] errors:")
    for (const error of result.errors) {
      console.log(`  ${error.message}`)
    }
  }
  for (const warning of result.waiverValidation.warnings) {
    console.log(`  warning: ${warning.message}`)
  }

  console.log(`[audit:deps] ${describeAuditGate(result)}`)
  return result.ok ? 0 : 1
}

process.exitCode = main(process.argv.slice(2))
