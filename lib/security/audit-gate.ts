import {
  validateWaiverRegister,
  type Waiver,
  type WaiverIssue,
  type WaiverValidationResult,
} from "./waiver-register.ts"

/**
 * Runtime-reachability-aware dependency audit gate (#123).
 *
 * The gate runs `npm audit --omit=dev --json` against the production tree and
 * fails on any high or critical advisory that is not excused by a valid entry
 * in `docs/security/waiver-register.md`. The full development tree is reported,
 * never gated.
 *
 * Reachability is decided from a static-import scan of the source that ships in
 * the running app (`lib/security/runtime-imports.ts`). A package imported by
 * runtime source is `runtime` and cannot be waived; a package that source never
 * imports is `build-only` and needs a dated waiver. The conservative direction
 * is deliberate: the scanner errs toward calling a package runtime-reachable,
 * and an unrecognised advisory identifier fails closed rather than passing.
 *
 * The function is pure: audit reports, the register Markdown and the import
 * index are inputs. The CLI wrapper (`scripts/audit-dependencies.mjs`) is the
 * only part that shells out to npm or reads the filesystem, which is what lets
 * the tests use fixtures and an explicit date.
 */

export type AuditSeverity = "info" | "low" | "moderate" | "high" | "critical"

/** One advisory object inside a vulnerability's `via` list. */
export interface AuditAdvisory {
  source?: number
  name?: string
  dependency?: string
  title?: string
  url?: string
  severity?: string
  range?: string
  cwe?: string[]
}

/** One entry of the `vulnerabilities` map npm audit emits. */
export interface AuditVulnerability {
  name?: string
  severity?: string
  isDirect?: boolean
  via?: Array<string | AuditAdvisory>
  effects?: string[]
  range?: string
  nodes?: string[]
  fixAvailable?: boolean | Record<string, unknown>
}

export interface AuditReport {
  auditReportVersion?: number
  vulnerabilities?: Record<string, AuditVulnerability>
  metadata?: { vulnerabilities?: Record<string, number> }
  error?: { code?: string; summary?: string; detail?: string }
}

/**
 * Packages imported directly by source under `app/`, `lib/`, `components/`,
 * `collections/` and `globals/`, split by whether the importing file is
 * public/server code (`runtime`) or the authenticated admin bundle (`admin`).
 * Admin-only imports are recorded on the finding but do not make a package
 * runtime-reachable: no unauthenticated request can load them.
 */
export interface RuntimeImportIndex {
  runtime: Record<string, string[]>
  admin: Record<string, string[]>
  files: string[]
  packages: string[]
}

export type Reachability = "runtime" | "build-only"

export type FindingStatus = "waived" | "unwaived" | "runtime-blocked"

/** An advisory resolved to the package that actually carries it. */
export interface ResolvedAdvisory {
  /** Root package whose `via` contains the advisory object. */
  package: string
  /** `GHSA-…` identifier. */
  advisory: string
  title: string
  /** Severity on the advisory object, which can differ from the package's. */
  advisorySeverity: AuditSeverity
  url: string
  /** Every vulnerable package that links to this root, root included. */
  affected: string[]
}

export interface AuditFinding extends ResolvedAdvisory {
  /** Severity npm audit assigned to the root package entry. */
  packageSeverity: AuditSeverity
  classification: Reachability
  classificationReason: string
  /** Runtime files importing the package directly; empty when build-only. */
  importSources: string[]
  /** Admin files importing the package directly, recorded for the reviewer. */
  adminImportSources: string[]
  waiver?: Waiver
  status: FindingStatus
}

export interface AuditGateError {
  code: string
  message: string
  package?: string
  advisory?: string
}

export interface AuditSummary {
  total: number
  highCritical: number
  severityCounts: Record<AuditSeverity, number>
  /** High/critical package names, sorted. */
  packages: string[]
}

export interface AuditGateResult {
  ok: boolean
  today: string
  production: AuditSummary
  /** Present only when a full development-tree report was supplied. */
  development: AuditSummary | null
  findings: AuditFinding[]
  errors: AuditGateError[]
  waiverValidation: WaiverValidationResult
}

export interface AuditGateOptions {
  production: AuditReport
  development?: AuditReport | null
  registerMarkdown: string
  /** UTC date (`YYYY-MM-DD`) or `Date`; defaults to the current UTC date. */
  today?: string | Date
  imports: RuntimeImportIndex
}

const HIGH_CRITICAL = new Set<AuditSeverity>(["high", "critical"])
const SEVERITIES: AuditSeverity[] = [
  "info",
  "low",
  "moderate",
  "high",
  "critical",
]

function isAdvisory(value: string | AuditAdvisory): value is AuditAdvisory {
  return typeof value === "object" && value !== null
}

function asSeverity(value: unknown): AuditSeverity {
  return typeof value === "string" &&
    (SEVERITIES as string[]).includes(value)
    ? (value as AuditSeverity)
    : "info"
}

/** `GHSA-ghv9-86vm-4v8m` from a GitHub advisory URL, title or identifier. */
export function advisoryId(advisory: AuditAdvisory): string | null {
  const candidate = [advisory.url, advisory.title, advisory.name]
    .filter((value): value is string => typeof value === "string")
    .join(" ")

  const match = /(GHSA-[0-9a-z-]{8,}|CVE-\d{4}-\d{4,})/i.exec(candidate)
  return match === null ? null : match[1]
}

/**
 * Follow a vulnerability's `via` string links until an entry that carries the
 * advisory object is reached. The package whose `via` contains the object is
 * the root the waiver must name; the package we started from is only affected.
 */
function resolveEntry(
  name: string,
  vulnerabilities: Record<string, AuditVulnerability>,
  ancestors: ReadonlySet<string>
): ResolvedAdvisory[] {
  const entry = vulnerabilities[name]
  if (!entry) return []

  const via = Array.isArray(entry.via) ? entry.via : []
  const resolved: ResolvedAdvisory[] = []

  for (const link of via) {
    if (isAdvisory(link)) {
      // The gate is about high/critical advisories. A high/critical package can
      // sit in a chain that also carries a moderate advisory (for example a
      // CLI's glob matcher); that moderate advisory is reported by npm audit but
      // must not be promoted into a blocking finding by association.
      if (!HIGH_CRITICAL.has(asSeverity(link.severity))) continue
      const id = advisoryId(link)
      if (id === null) continue
      resolved.push({
        package: name,
        advisory: id,
        title: link.title ?? `${name} advisory`,
        advisorySeverity: asSeverity(link.severity),
        url:
          link.url ??
          `https://github.com/advisories/${encodeURIComponent(id)}`,
        affected: [name],
      })
      continue
    }

    if (ancestors.has(link)) continue
    for (const nested of resolveEntry(
      link,
      vulnerabilities,
      new Set([...ancestors, name])
    )) {
      resolved.push({
        ...nested,
        affected: [...new Set([...nested.affected, name])],
      })
    }
  }

  return resolved
}

function summarize(report: AuditReport | null | undefined): AuditSummary | null {
  if (report === null || report === undefined) return null

  const entries = Object.values(report.vulnerabilities ?? {})
  const severityCounts = Object.fromEntries(
    SEVERITIES.map((severity) => [severity, 0])
  ) as Record<AuditSeverity, number>
  const packages: string[] = []

  for (const [name, entry] of Object.entries(report.vulnerabilities ?? {})) {
    const severity = asSeverity(entry.severity)
    severityCounts[severity] += 1
    if (HIGH_CRITICAL.has(severity)) packages.push(name)
  }

  return {
    total: entries.length,
    highCritical: packages.length,
    severityCounts,
    packages: packages.sort(),
  }
}

function classify(
  packageName: string,
  imports: RuntimeImportIndex
): Pick<AuditFinding, "classification" | "classificationReason" | "importSources" | "adminImportSources"> {
  const importSources = [...(imports.runtime[packageName] ?? [])].sort()
  const adminImportSources = [...(imports.admin[packageName] ?? [])].sort()

  if (importSources.length > 0) {
    return {
      classification: "runtime",
      classificationReason: `imported by runtime source: ${importSources.join(", ")}`,
      importSources,
      adminImportSources,
    }
  }

  const adminNote =
    adminImportSources.length > 0
      ? `; imported only by admin source: ${adminImportSources.join(", ")}`
      : "; no source import"
  return {
    classification: "build-only",
    classificationReason: `not imported by runtime source (scanned ${imports.files.length} file(s))${adminNote}`,
    importSources,
    adminImportSources,
  }
}

function waiverKey(packageName: string, advisory: string): string {
  return `${packageName}\u0000${advisory.toUpperCase()}`
}

function issueToError(issue: WaiverIssue): AuditGateError {
  return {
    code: issue.code,
    message: issue.message,
    package: issue.package,
    advisory: issue.advisory,
  }
}

/**
 * Evaluate the audit gate.
 *
 * Every high/critical advisory in the production tree must be covered by a
 * valid waiver. A runtime-reachable one fails even with a waiver: the register
 * is for packages an attacker cannot reach, not for accepting a live risk.
 */
export function evaluateAuditGate(options: AuditGateOptions): AuditGateResult {
  const waiverValidation = validateWaiverRegister(
    options.registerMarkdown,
    options.today === undefined ? {} : { today: options.today }
  )

  const errors: AuditGateError[] = waiverValidation.errors.map(issueToError)
  // An npm audit error payload (registry outage, missing lockfile, ENOLOCK) is
  // not an empty tree. Fail closed instead of reporting "0 advisories" and a
  // green gate.
  if (options.production.error !== undefined) {
    errors.push({
      code: "audit_unavailable",
      message: `production audit failed: ${options.production.error.summary ?? options.production.error.code ?? "unknown error"}`,
    })
  }
  const accepted = new Map<string, Waiver>()
  for (const waiver of waiverValidation.waivers) {
    accepted.set(waiverKey(waiver.package, waiver.advisory), waiver)
  }

  // The validator reports an expired entry as an error and withholds it from
  // `waivers`; remember the pair so the finding can say "expired", not "absent".
  const expired = new Set<string>()
  for (const issue of waiverValidation.errors) {
    if (
      issue.code === "expired_waiver" &&
      issue.package !== undefined &&
      issue.advisory !== undefined
    ) {
      expired.add(waiverKey(issue.package, issue.advisory))
    }
  }

  const vulnerabilities = options.production.vulnerabilities ?? {}
  const grouped = new Map<string, ResolvedAdvisory>()

  for (const [name, entry] of Object.entries(vulnerabilities)) {
    if (!HIGH_CRITICAL.has(asSeverity(entry.severity))) continue
    const resolvedEntries = resolveEntry(name, vulnerabilities, new Set([name]))
    if (resolvedEntries.length === 0) {
      errors.push({
        code: "unresolved_advisory",
        package: name,
        message: `${name}: the production audit reports ${entry.severity} severity but no advisory identifier could be resolved from its "via" links; the gate fails closed`,
      })
      continue
    }
    for (const resolved of resolvedEntries) {
      const key = `${resolved.package}\u0000${resolved.advisory}`
      const existing = grouped.get(key)
      if (existing === undefined) {
        grouped.set(key, resolved)
        continue
      }
      grouped.set(key, {
        ...existing,
        affected: [...new Set([...existing.affected, ...resolved.affected])].sort(),
      })
    }
  }

  const findings: AuditFinding[] = []
  for (const resolved of [...grouped.values()].sort((left, right) =>
    `${left.package}\u0000${left.advisory}`.localeCompare(
      `${right.package}\u0000${right.advisory}`
    )
  )) {
    const key = waiverKey(resolved.package, resolved.advisory)
    const waiver = accepted.get(key)
    const reachability = classify(resolved.package, options.imports)
    const packageSeverity = asSeverity(vulnerabilities[resolved.package]?.severity)

    let status: FindingStatus
    if (reachability.classification === "runtime") {
      status = "runtime-blocked"
      errors.push({
        code: "runtime_advisory_ineligible",
        package: resolved.package,
        advisory: resolved.advisory,
        message: `${resolved.package} ${resolved.advisory}: runtime-reachable high/critical advisory; a waiver cannot excuse it — upgrade, replace or remove the package (${reachability.classificationReason})`,
      })
    } else if (waiver !== undefined) {
      status = "waived"
    } else {
      status = "unwaived"
      const expiredNote = expired.has(key)
        ? " the matching waiver has expired"
        : ""
      errors.push({
        code: "unwaived_advisory",
        package: resolved.package,
        advisory: resolved.advisory,
        message: `${resolved.package} ${resolved.advisory}: high/critical advisory in the production tree with no valid waiver.${expiredNote} Add a dated waiver only if the package is not runtime-reachable`,
      })
    }

    findings.push({
      ...resolved,
      packageSeverity,
      ...reachability,
      waiver,
      status,
    })
  }

  return {
    ok: errors.length === 0,
    today: waiverValidation.today,
    production: summarize(options.production) as AuditSummary,
    development: summarize(options.development ?? null),
    findings,
    errors,
    waiverValidation,
  }
}

/** One-line summary for a CLI or CI log. */
export function describeAuditGate(result: AuditGateResult): string {
  const total = result.findings.length
  const waived = result.findings.filter(
    (finding) => finding.status === "waived"
  ).length
  const blocked = total - waived
  if (result.ok) {
    return `PASS: ${total} high/critical advisor${total === 1 ? "y" : "ies"} in the production tree, ${waived} waived, 0 unwaived`
  }
  const registerFailures = result.errors.filter(
    (error) =>
      !["unwaived_advisory", "runtime_advisory_ineligible"].includes(error.code)
  ).length
  return `FAIL: ${blocked} unwaived or runtime-reachable high/critical advisor${blocked === 1 ? "y" : "ies"}, ${registerFailures} register error${registerFailures === 1 ? "" : "s"} (today ${result.today})`
}
