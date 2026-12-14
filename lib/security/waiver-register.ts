import * as yaml from "js-yaml"

/**
 * Dependency waiver register (#122).
 *
 * One active fenced block in `docs/security/waiver-register.md` is the
 * machine-readable contract. This module extracts it, validates it against the
 * seven-field format in that document, and reports errors a caller can print.
 *
 * The function is pure except for the injectable "today": the default is the
 * current UTC date, and tests pass a fixed date so they never depend on the
 * wall clock. The CLI (`scripts/validate-waivers.mjs`) is a thin wrapper around
 * `validateWaiverRegister`; #123 can call the same function before it consults
 * the audit output.
 */

/** The info string of the one machine-readable block the validator reads. */
export const ACTIVE_REGISTER_FENCE = "yaml waiver-register"

/** The info string of the documentation-only example block. Never parsed. */
export const EXAMPLE_REGISTER_FENCE = "yaml waiver-example"

/** The seven fields every entry must have, and must have only. */
export const WAIVER_FIELDS = [
  "package",
  "advisory",
  "reachability",
  "owner",
  "opened",
  "expiry",
  "review",
] as const

export type WaiverField = (typeof WAIVER_FIELDS)[number]

/** Maximum number of calendar days between `opened` and `expiry`. */
export const MAX_WAIVER_DAYS = 90

export interface Waiver {
  package: string
  advisory: string
  reachability: string
  owner: string
  opened: string
  expiry: string
  review: string
}

export type WaiverIssueCode =
  | "missing_register"
  | "duplicate_register_block"
  | "unterminated_register"
  | "empty_register"
  | "invalid_yaml"
  | "invalid_root"
  | "missing_waivers"
  | "invalid_waivers"
  | "invalid_entry"
  | "missing_field"
  | "unknown_field"
  | "invalid_type"
  | "empty_field"
  | "invalid_date"
  | "opened_after_review"
  | "review_after_expiry"
  | "expiry_exceeds_window"
  | "expired_waiver"
  | "duplicate_waiver"
  | "review_overdue"

export interface WaiverIssue {
  /** Stable machine-readable failure class. */
  code: WaiverIssueCode
  /** Human-readable, ready for a CLI or a CI log. */
  message: string
  /** `register`, `waivers[0]`, … — where the problem was found. */
  entity: string
  /** The offending field, when the problem belongs to one. */
  field?: string
  /** Present when the problem belongs to an identifiable waiver. */
  package?: string
  advisory?: string
}

export interface WaiverValidationResult {
  ok: boolean
  /** UTC date the expiry comparison used, `YYYY-MM-DD`. */
  today: string
  /**
   * Entries that passed every check. Only the accepted register is exposed;
   * when `ok` is false this is empty for the failed entries but may contain
   * the entries that did pass.
   */
  waivers: Waiver[]
  errors: WaiverIssue[]
  /** `review_overdue` only: the waiver is still unexpired. */
  warnings: WaiverIssue[]
}

export interface WaiverValidationOptions {
  /**
   * UTC date (`YYYY-MM-DD`) or `Date` used for the expiry check. Defaults to
   * the current UTC date. An invalid value throws a `TypeError`: it is caller
   * input, not register content.
   */
  today?: string | Date
}

interface FencedBlock {
  content: string
  startLine: number
}

interface FenceScan {
  blocks: FencedBlock[]
  unterminatedLines: number[]
}

const DAY_MS = 86_400_000
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof Date)
  )
}

/**
 * Parse a strict `YYYY-MM-DD` calendar date to a UTC midnight timestamp.
 * Returns `null` for a malformed string or a date that does not exist
 * (`2026-02-30`, `2026-13-01`, …).
 */
function parseIsoDate(value: string): number | null {
  const match = ISO_DATE.exec(value)
  if (match === null) return null

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(0)
  date.setUTCHours(0, 0, 0, 0)
  date.setUTCFullYear(year, month - 1, day)

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null
  }
  return date.getTime()
}

/** Resolve the validation date, rejecting bad caller input instead of guessing. */
function resolveValidationDate(today?: string | Date): string {
  if (today === undefined) return new Date().toISOString().slice(0, 10)

  if (today instanceof Date) {
    if (Number.isNaN(today.getTime())) {
      throw new TypeError("today must be a valid Date")
    }
    return today.toISOString().slice(0, 10)
  }

  if (typeof today === "string") {
    const trimmed = today.trim()
    if (parseIsoDate(trimmed) === null) {
      throw new TypeError(
        `today must be a real UTC date in YYYY-MM-DD form; received ${JSON.stringify(today)}`
      )
    }
    return trimmed
  }

  throw new TypeError("today must be a YYYY-MM-DD string or a Date")
}

/**
 * Find every fenced block whose info string is the active-register marker.
 * An unterminated fence is reported separately so the caller can fail closed
 * instead of silently reading to the end of the document.
 */
function scanRegisterBlocks(markdown: string): FenceScan {
  const lines = markdown.split(/\r?\n/)
  const blocks: FencedBlock[] = []
  const unterminatedLines: number[] = []
  let index = 0

  while (index < lines.length) {
    const opening = /^( {0,3})(`{3,}|~{3,})(.*)$/.exec(lines[index])
    if (opening === null) {
      index += 1
      continue
    }

    const fence = opening[2]
    const fenceChar = fence[0]
    const startLine = index + 1
    const info = opening[3].trim()
    const content: string[] = []
    let closed = false
    index += 1

    for (; index < lines.length; index += 1) {
      const closing = /^( {0,3})(`{3,}|~{3,})\s*$/.exec(lines[index])
      if (
        closing !== null &&
        closing[2][0] === fenceChar &&
        closing[2].length >= fence.length
      ) {
        closed = true
        break
      }
      content.push(lines[index])
    }

    if (info === ACTIVE_REGISTER_FENCE) {
      if (closed) {
        blocks.push({ content: content.join("\n"), startLine })
      } else {
        unterminatedLines.push(startLine)
      }
    }
    index += 1
  }

  return { blocks, unterminatedLines }
}

function describeType(value: unknown): string {
  if (value === null) return "null"
  if (value instanceof Date) return "a YAML date (quote it to keep a string)"
  if (Array.isArray(value)) return "an array"
  return typeof value
}

/**
 * Validate a waiver-register Markdown document.
 *
 * The active block must exist exactly once, parse as YAML, and contain a
 * `waivers` sequence. Every entry must have exactly the seven fields; dates
 * must be real `YYYY-MM-DD` strings, ordered `opened <= review <= expiry`,
 * with `expiry <= opened + 90 days`. An expired entry and a duplicate
 * `(package, advisory)` pair are errors. A passed `review` date on an
 * unexpired waiver is a warning, not a failure.
 */
export function validateWaiverRegister(
  markdown: string,
  options: WaiverValidationOptions = {}
): WaiverValidationResult {
  const today = resolveValidationDate(options.today)
  const todayMs = parseIsoDate(today)
  // resolveValidationDate guarantees this, but keep the compiler honest.
  if (todayMs === null) throw new TypeError("today must be a real date")

  const errors: WaiverIssue[] = []
  const warnings: WaiverIssue[] = []
  const waivers: Waiver[] = []

  const fail = (): WaiverValidationResult => ({
    ok: errors.length === 0,
    today,
    waivers,
    errors,
    warnings,
  })

  const scan = scanRegisterBlocks(markdown)
  const activeCount = scan.blocks.length + scan.unterminatedLines.length

  if (activeCount === 0) {
    errors.push({
      code: "missing_register",
      entity: "register",
      message:
        'no fenced block with info string "yaml waiver-register" was found; the register document must contain exactly one active register block',
    })
    return fail()
  }

  if (activeCount > 1) {
    const lines = [
      ...scan.blocks.map((block) => block.startLine),
      ...scan.unterminatedLines,
    ].sort((a, b) => a - b)
    errors.push({
      code: "duplicate_register_block",
      entity: "register",
      message: `found ${activeCount} active register blocks (lines ${lines.join(", ")}); exactly one "yaml waiver-register" block is allowed`,
    })
    return fail()
  }

  if (scan.unterminatedLines.length === 1) {
    errors.push({
      code: "unterminated_register",
      entity: "register",
      message: `the "yaml waiver-register" block opened on line ${scan.unterminatedLines[0]} is not closed`,
    })
    return fail()
  }

  const block = scan.blocks[0]
  const body = block.content.trim()

  if (body === "") {
    errors.push({
      code: "empty_register",
      entity: "register",
      message:
        "the active register block is empty; declare `waivers: []` for a register with no exceptions",
    })
    return fail()
  }

  let root: unknown
  try {
    root = yaml.load(body)
  } catch (error) {
    const detail =
      error instanceof Error ? error.message.split("\n")[0] : String(error)
    errors.push({
      code: "invalid_yaml",
      entity: "register",
      message: `the active register block is not valid YAML: ${detail}`,
    })
    return fail()
  }

  if (!isRecord(root)) {
    errors.push({
      code: "invalid_root",
      entity: "register",
      message:
        'the active register block must be a mapping with a "waivers" sequence',
    })
    return fail()
  }

  if (!Object.hasOwn(root, "waivers")) {
    errors.push({
      code: "missing_waivers",
      entity: "register",
      message:
        'the active register block has no "waivers" sequence; use `waivers: []` when there are no exceptions',
    })
    return fail()
  }

  for (const key of Object.keys(root)) {
    if (key === "waivers") continue
    errors.push({
      code: "unknown_field",
      entity: "register",
      message: `register.${key}: unknown top-level field; the block accepts only "waivers"`,
    })
  }

  const rawWaivers = root.waivers
  if (!Array.isArray(rawWaivers)) {
    errors.push({
      code: "invalid_waivers",
      entity: "register",
      message:
        '"waivers" must be a sequence; use `waivers: []` when there are no exceptions',
    })
    return fail()
  }

  const seen = new Set<string>()

  rawWaivers.forEach((rawEntry, index) => {
    const entity = `waivers[${index}]`
    if (!isRecord(rawEntry)) {
      errors.push({
        code: "invalid_entry",
        entity,
        message: `${entity}: every waiver must be a mapping with exactly the seven fields ${WAIVER_FIELDS.join(", ")}`,
      })
      return
    }

    const entryErrors: WaiverIssue[] = []
    const values: Partial<Record<WaiverField, string>> = {}

    for (const field of WAIVER_FIELDS) {
      if (!Object.hasOwn(rawEntry, field)) {
        entryErrors.push({
          code: "missing_field",
          entity,
          field,
          message: `${entity}.${field}: missing required field; every entry needs exactly ${WAIVER_FIELDS.join(", ")}`,
        })
        continue
      }

      const value = rawEntry[field]
      if (typeof value !== "string") {
        entryErrors.push({
          code: "invalid_type",
          entity,
          field,
          message: `${entity}.${field}: expected a non-empty string, received ${describeType(value)}${field === "opened" || field === "expiry" || field === "review" ? " (quote dates so YAML keeps them as strings)" : ""}`,
        })
        continue
      }

      const trimmed = value.trim()
      if (trimmed === "") {
        entryErrors.push({
          code: "empty_field",
          entity,
          field,
          message: `${entity}.${field}: must not be empty`,
        })
        continue
      }

      values[field] = trimmed
    }

    for (const key of Object.keys(rawEntry)) {
      if ((WAIVER_FIELDS as readonly string[]).includes(key)) continue
      entryErrors.push({
        code: "unknown_field",
        entity,
        field: key,
        package: values.package,
        advisory: values.advisory,
        message: `${entity}.${key}: unknown field; entries accept exactly ${WAIVER_FIELDS.join(", ")}`,
      })
    }

    const dates: Partial<Record<"opened" | "expiry" | "review", number>> = {}
    for (const field of ["opened", "expiry", "review"] as const) {
      const value = values[field]
      if (value === undefined) continue
      const parsed = parseIsoDate(value)
      if (parsed === null) {
        entryErrors.push({
          code: "invalid_date",
          entity,
          field,
          package: values.package,
          advisory: values.advisory,
          message: `${entity}.${field}: "${value}" is not a real calendar date in YYYY-MM-DD form`,
        })
        continue
      }
      dates[field] = parsed
    }

    const opened = values.opened
    const expiry = values.expiry
    const review = values.review

    if (
      dates.opened !== undefined &&
      dates.review !== undefined &&
      dates.opened > dates.review
    ) {
      entryErrors.push({
        code: "opened_after_review",
        entity,
        package: values.package,
        advisory: values.advisory,
        message: `${entity}: opened "${opened}" is after review "${review}" (opened <= review required)`,
      })
    }

    if (
      dates.review !== undefined &&
      dates.expiry !== undefined &&
      dates.review > dates.expiry
    ) {
      entryErrors.push({
        code: "review_after_expiry",
        entity,
        package: values.package,
        advisory: values.advisory,
        message: `${entity}: review "${review}" is after expiry "${expiry}" (review <= expiry required)`,
      })
    }

    if (dates.opened !== undefined && dates.expiry !== undefined) {
      const days = Math.round((dates.expiry - dates.opened) / DAY_MS)
      if (days > MAX_WAIVER_DAYS) {
        entryErrors.push({
          code: "expiry_exceeds_window",
          entity,
          package: values.package,
          advisory: values.advisory,
          message: `${entity}: expiry "${expiry}" is ${days} days after opened "${opened}"; the maximum is ${MAX_WAIVER_DAYS} days`,
        })
      }
    }

    const expired = dates.expiry !== undefined ? dates.expiry < todayMs : false
    if (expired) {
      entryErrors.push({
        code: "expired_waiver",
        entity,
        package: values.package,
        advisory: values.advisory,
        message: `${entity}: expired on ${expiry}; the validation date is ${today}. Remove, renew or re-waive the entry`,
      })
    }

    if (values.package !== undefined && values.advisory !== undefined) {
      const key = `${values.package}\u0000${values.advisory}`
      if (seen.has(key)) {
        entryErrors.push({
          code: "duplicate_waiver",
          entity,
          package: values.package,
          advisory: values.advisory,
          message: `${entity}: duplicate (package, advisory) pair ("${values.package}", "${values.advisory}"); only one entry per pair is allowed`,
        })
      } else {
        seen.add(key)
      }
    }

    if (!expired && dates.review !== undefined && dates.review < todayMs) {
      warnings.push({
        code: "review_overdue",
        entity,
        package: values.package,
        advisory: values.advisory,
        message: `${entity}: review date ${review} has passed (today ${today}); the waiver is still unexpired but the owner must re-set review`,
      })
    }

    errors.push(...entryErrors)

    if (entryErrors.length === 0) {
      waivers.push({
        package: values.package ?? "",
        advisory: values.advisory ?? "",
        reachability: values.reachability ?? "",
        owner: values.owner ?? "",
        opened: values.opened ?? "",
        expiry: values.expiry ?? "",
        review: values.review ?? "",
      })
    }
  })

  return fail()
}

/** One-line summary for a CLI or CI log. */
export function describeWaiverValidation(
  result: WaiverValidationResult
): string {
  const waiverCount = result.waivers.length
  if (result.ok) {
    return `PASS: ${waiverCount} waiver${waiverCount === 1 ? "" : "s"}, ${result.warnings.length} warning${result.warnings.length === 1 ? "" : "s"} (today ${result.today})`
  }
  return `FAIL: ${result.errors.length} error${result.errors.length === 1 ? "" : "s"}, ${result.warnings.length} warning${result.warnings.length === 1 ? "" : "s"} (today ${result.today})`
}
