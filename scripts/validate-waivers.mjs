#!/usr/bin/env node
/**
 * Validate the dependency waiver register (#122).
 *
 * Reads the one active `yaml waiver-register` block in
 * docs/security/waiver-register.md, applies the seven-field contract documented
 * there, and exits non-zero on a failed register. #123 consumes the same pure
 * validator from `lib/security/waiver-register.ts`; this script is the CI and
 * operator entry point, not a second implementation.
 *
 * Exit codes:
 *   0  the register is valid
 *   1  at least one validation error
 *   2  usage error, or the register file cannot be read
 */
import { readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import {
  describeWaiverValidation,
  validateWaiverRegister,
} from "../lib/security/waiver-register.ts"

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
    "Usage: node scripts/validate-waivers.mjs [--file <path>] [--today YYYY-MM-DD]",
    "",
    "Validate the active `yaml waiver-register` block in the dependency waiver",
    "register (#122).",
    "",
    "Options:",
    "  --file <path>   Register Markdown file",
    "                  (default: docs/security/waiver-register.md)",
    "  --today <date>  UTC validation date, YYYY-MM-DD",
    "                  (default: current UTC date)",
    "  -h, --help      Show this help",
    "",
    "Exit codes: 0 valid, 1 validation errors, 2 usage or read error.",
  ].join("\n")
}

function parseArgs(argv) {
  let file = null
  let today

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]

    if (arg === "--help" || arg === "-h") return { help: true }

    if (arg === "--file" || arg === "--today") {
      const value = argv[index + 1]
      if (value === undefined || value.startsWith("--")) {
        throw new UsageError(`${arg} requires a value`)
      }
      if (arg === "--file") file = value
      else today = value
      index += 1
      continue
    }

    if (arg.startsWith("--file=")) {
      file = arg.slice("--file=".length)
      if (file === "") throw new UsageError("--file requires a path")
      continue
    }

    if (arg.startsWith("--today=")) {
      today = arg.slice("--today=".length)
      if (today === "") throw new UsageError("--today requires a date")
      continue
    }

    throw new UsageError(`unknown argument ${JSON.stringify(arg)}`)
  }

  return { help: false, file, today }
}

function main(argv) {
  let options
  try {
    options = parseArgs(argv)
  } catch (error) {
    if (!(error instanceof UsageError)) throw error
    console.error(`[validate-waivers] ${error.message}\n\n${usage()}`)
    return 2
  }

  if (options.help) {
    console.log(usage())
    return 0
  }

  const registerPath = options.file
    ? path.resolve(options.file)
    : defaultRegister
  const displayPath = path.relative(process.cwd(), registerPath) || registerPath

  let markdown
  try {
    markdown = readFileSync(registerPath, "utf8")
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    console.error(`[validate-waivers] cannot read ${displayPath}: ${detail}`)
    return 2
  }

  let result
  try {
    result = validateWaiverRegister(
      markdown,
      options.today === undefined ? {} : { today: options.today }
    )
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    console.error(`[validate-waivers] ${detail}`)
    return 2
  }

  console.log(`[validate-waivers] register: ${displayPath}`)
  console.log(`[validate-waivers] ${describeWaiverValidation(result)}`)
  for (const error of result.errors) {
    console.log(`  error    ${error.message}`)
  }
  for (const warning of result.warnings) {
    console.log(`  warning  ${warning.message}`)
  }

  return result.ok ? 0 : 1
}

process.exitCode = main(process.argv.slice(2))
