import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { spawnSync } from "node:child_process"
import os from "node:os"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  evaluateAuditGate,
  type AuditAdvisory,
  type AuditReport,
  type AuditVulnerability,
  type RuntimeImportIndex,
} from "../lib/security/audit-gate"
import { scanRuntimeImports } from "../lib/security/runtime-imports"

/**
 * Runtime-reachability-aware dependency audit gate (#123).
 *
 * Seam: the pure `evaluateAuditGate({ production, development, registerMarkdown,
 * today, imports })` function. Tests pass fixture audit reports and an explicit
 * import index, so no assertion shells out to npm, depends on the wall clock or
 * reads the installed tree.
 */

const TODAY = "2026-12-13"

const NO_IMPORTS: RuntimeImportIndex = {
  runtime: {},
  admin: {},
  files: [],
  packages: [],
}

function advisory(
  packageName: string,
  id: string,
  severity: "low" | "moderate" | "high" | "critical" = "high"
): AuditAdvisory {
  return {
    source: 1,
    name: packageName,
    dependency: packageName,
    title: `${packageName}: ${id}`,
    url: `https://github.com/advisories/${id}`,
    severity,
    range: "<99.0.0",
  }
}

function vulnerability(
  name: string,
  severity: "low" | "moderate" | "high" | "critical",
  via: Array<string | AuditAdvisory>
): AuditVulnerability {
  return {
    name,
    severity,
    isDirect: false,
    via,
    effects: [],
    range: "",
    nodes: [`node_modules/${name}`],
    fixAvailable: false,
  }
}

function auditReport(
  vulnerabilities: Record<string, AuditVulnerability>
): AuditReport {
  const counts = { info: 0, low: 0, moderate: 0, high: 0, critical: 0, total: 0 }
  for (const entry of Object.values(vulnerabilities)) {
    if (
      entry.severity === "info" ||
      entry.severity === "low" ||
      entry.severity === "moderate" ||
      entry.severity === "high" ||
      entry.severity === "critical"
    ) {
      counts[entry.severity] += 1
    }
    counts.total += 1
  }
  return {
    auditReportVersion: 2,
    vulnerabilities,
    metadata: { vulnerabilities: counts },
  }
}

/** One active register block with the supplied YAML body. */
function activeRegister(body: string): string {
  return [
    "# Waiver register",
    "",
    "```yaml waiver-register",
    body,
    "```",
    "",
  ].join("\n")
}

interface EntryOverrides {
  [field: string]: string
}

/** A valid waiver entry, opened 2026-12-13 and expiring 2027-03-01. */
function waiverEntry(overrides: EntryOverrides = {}): string {
  const fields: EntryOverrides = {
    package: '"cross-spawn"',
    advisory: '"GHSA-ghv9-86vm-4v8m"',
    reachability:
      '"Build-only CLI: reached through cross-env and execa; no application source imports it."',
    owner: '"HAY2010 website maintainer"',
    opened: `"${TODAY}"`,
    expiry: '"2027-03-01"',
    review: '"2027-02-01"',
    ...overrides,
  }
  return [
    "waivers:",
    ...Object.entries(fields).map(
      ([field, value], index) =>
        `${index === 0 ? "  - " : "    "}${field}: ${value}`
    ),
  ].join("\n")
}

function crossSpawnReport(): AuditReport {
  return auditReport({
    "cross-spawn": vulnerability("cross-spawn", "critical", [
      advisory("cross-spawn", "GHSA-ghv9-86vm-4v8m", "critical"),
    ]),
  })
}

describe("audit gate — production tree decisions", () => {
  it("fails on an unwaived high or critical advisory", () => {
    const result = evaluateAuditGate({
      production: crossSpawnReport(),
      registerMarkdown: activeRegister("waivers: []"),
      today: TODAY,
      imports: NO_IMPORTS,
    })

    expect(result.ok).toBe(false)
    expect(result.findings).toHaveLength(1)
    expect(result.findings[0]).toMatchObject({
      package: "cross-spawn",
      advisory: "GHSA-ghv9-86vm-4v8m",
      status: "unwaived",
      classification: "build-only",
    })
    expect(result.errors.map((error) => error.code)).toContain(
      "unwaived_advisory"
    )
  })

  it("fails a runtime-reachable advisory even when a waiver exists", () => {
    const result = evaluateAuditGate({
      production: crossSpawnReport(),
      registerMarkdown: activeRegister(waiverEntry()),
      today: TODAY,
      imports: {
        runtime: { "cross-spawn": ["lib/server-runner.ts"] },
        admin: {},
        files: ["lib/server-runner.ts"],
        packages: ["cross-spawn"],
      },
    })

    expect(result.ok).toBe(false)
    expect(result.findings[0]).toMatchObject({
      status: "runtime-blocked",
      classification: "runtime",
      importSources: ["lib/server-runner.ts"],
    })
    expect(result.errors.map((error) => error.code)).toContain(
      "runtime_advisory_ineligible"
    )
  })

  it("passes a build-only advisory with a valid waiver", () => {
    const result = evaluateAuditGate({
      production: crossSpawnReport(),
      registerMarkdown: activeRegister(waiverEntry()),
      today: TODAY,
      imports: NO_IMPORTS,
    })

    expect(result.errors).toEqual([])
    expect(result.ok).toBe(true)
    expect(result.findings[0]).toMatchObject({
      status: "waived",
      classification: "build-only",
    })
    expect(result.findings[0].waiver?.owner).toBe("HAY2010 website maintainer")
  })

  it("fails a build-only advisory whose waiver has expired", () => {
    const result = evaluateAuditGate({
      production: crossSpawnReport(),
      registerMarkdown: activeRegister(waiverEntry()),
      today: "2027-03-02",
      imports: NO_IMPORTS,
    })

    expect(result.ok).toBe(false)
    expect(result.findings[0].status).toBe("unwaived")
    expect(
      result.errors.map((error) => error.code),
      "the expired waiver must be reported, not silently ignored"
    ).toContain("expired_waiver")
  })

  it("never gates the development tree", () => {
    const development = auditReport({
      vitest: vulnerability("vitest", "high", [
        advisory("vitest", "GHSA-aaaa-bbbb-cccc", "high"),
      ]),
    })
    const result = evaluateAuditGate({
      production: auditReport({}),
      development,
      registerMarkdown: activeRegister("waivers: []"),
      today: TODAY,
      imports: NO_IMPORTS,
    })

    expect(result.errors).toEqual([])
    expect(result.ok).toBe(true)
    expect(result.development?.total).toBe(1)
    expect(result.development?.packages).toEqual(["vitest"])
    expect(result.findings).toEqual([])
  })
})

describe("audit gate — advisory resolution", () => {
  it("maps a transitive package to the root package and advisory", () => {
    const crossSpawn = advisory("cross-spawn", "GHSA-ghv9-86vm-4v8m", "critical")
    const production = auditReport({
      "cross-spawn": vulnerability("cross-spawn", "critical", [crossSpawn]),
      execa: vulnerability("execa", "critical", ["cross-spawn"]),
      shadcn: vulnerability("shadcn", "critical", ["execa"]),
      "@dotenvx/dotenvx": vulnerability("@dotenvx/dotenvx", "critical", [
        "execa",
      ]),
    })

    const result = evaluateAuditGate({
      production,
      registerMarkdown: activeRegister("waivers: []"),
      today: TODAY,
      imports: NO_IMPORTS,
    })

    expect(result.findings).toHaveLength(1)
    expect(result.findings[0]).toMatchObject({
      package: "cross-spawn",
      advisory: "GHSA-ghv9-86vm-4v8m",
      affected: [
        "@dotenvx/dotenvx",
        "cross-spawn",
        "execa",
        "shadcn",
      ],
    })
  })

  it("does not accept a waiver for an affected package instead of the root", () => {
    const production = auditReport({
      "cross-spawn": vulnerability("cross-spawn", "critical", [
        advisory("cross-spawn", "GHSA-ghv9-86vm-4v8m", "critical"),
      ]),
      execa: vulnerability("execa", "critical", ["cross-spawn"]),
    })

    const result = evaluateAuditGate({
      production,
      registerMarkdown: activeRegister(
        waiverEntry({ package: '"execa"' })
      ),
      today: TODAY,
      imports: NO_IMPORTS,
    })

    expect(result.ok).toBe(false)
    expect(result.findings[0].package).toBe("cross-spawn")
    expect(result.findings[0].status).toBe("unwaived")
  })

  it("fails closed on a high/critical entry with no resolvable advisory", () => {
    const production = auditReport({
      mystery: vulnerability("mystery", "high", ["not-in-the-report"]),
    })

    const result = evaluateAuditGate({
      production,
      registerMarkdown: activeRegister("waivers: []"),
      today: TODAY,
      imports: NO_IMPORTS,
    })

    expect(result.ok).toBe(false)
    expect(result.errors.map((error) => error.code)).toContain(
      "unresolved_advisory"
    )
  })
})

describe("audit gate — register failures", () => {
  it("fails on a duplicate (package, advisory) pair even when the tree is clean", () => {
    const first = waiverEntry()
    const second = waiverEntry().split("\n").slice(1).join("\n")
    const register = activeRegister([first, second].join("\n"))

    const result = evaluateAuditGate({
      production: auditReport({}),
      registerMarkdown: register,
      today: TODAY,
      imports: NO_IMPORTS,
    })

    expect(result.ok).toBe(false)
    expect(result.errors.map((error) => error.code)).toContain(
      "duplicate_waiver"
    )
  })

  it("fails on an incomplete waiver entry even when the tree is clean", () => {
    const incomplete = waiverEntry()
      .split("\n")
      .filter((line) => !line.trimStart().startsWith("owner:"))
      .join("\n")

    const result = evaluateAuditGate({
      production: auditReport({}),
      registerMarkdown: activeRegister(incomplete),
      today: TODAY,
      imports: NO_IMPORTS,
    })

    expect(result.ok).toBe(false)
    expect(result.errors.map((error) => error.code)).toEqual(["missing_field"])
  })
})

describe("runtime import scan", () => {
  it("separates runtime imports, admin imports and build-only packages", () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "hay-imports-"))
    try {
      mkdirSync(path.join(root, "app", "(payload)"), { recursive: true })
      mkdirSync(path.join(root, "components", "admin"), { recursive: true })
      mkdirSync(path.join(root, "lib"), { recursive: true })
      mkdirSync(path.join(root, "tests"), { recursive: true })

      writeFileSync(
        path.join(root, "app", "page.tsx"),
        [
          'import { x } from "runtime-package"',
          'import "side-effect-package"',
          'const dynamic = await import("dynamic-package")',
          'import local from "@/lib/local"',
          'import fs from "node:fs"',
        ].join("\n")
      )
      writeFileSync(
        path.join(root, "lib", "local.ts"),
        'export { thing } from "@scope/package/subpath"\n'
      )
      writeFileSync(
        path.join(root, "app", "(payload)", "layout.tsx"),
        'import { RootLayout } from "@payloadcms/next/layouts"\n'
      )
      writeFileSync(
        path.join(root, "components", "admin", "editor.tsx"),
        'import { useField } from "@payloadcms/ui"\n'
      )
      writeFileSync(
        path.join(root, "next.config.ts"),
        'import { withPayload } from "@payloadcms/next/withPayload"\n'
      )
      writeFileSync(
        path.join(root, "tests", "ignored.test.ts"),
        'import { expect } from "vitest"\n'
      )

      const index = scanRuntimeImports(root)

      expect(index.runtime).toMatchObject({
        "runtime-package": ["app/page.tsx"],
        "side-effect-package": ["app/page.tsx"],
        "dynamic-package": ["app/page.tsx"],
        "@scope/package": ["lib/local.ts"],
        "@payloadcms/next": ["next.config.ts"],
      })
      expect(index.runtime).not.toHaveProperty("vitest")
      expect(index.runtime).not.toHaveProperty("@/lib/local")
      expect(index.runtime).not.toHaveProperty("node:fs")
      expect(index.admin).toMatchObject({
        "@payloadcms/ui": ["components/admin/editor.tsx"],
        "@payloadcms/next": ["app/(payload)/layout.tsx"],
      })
      expect(index.packages).toContain("runtime-package")
      expect(index.packages).not.toContain("vitest")
      expect(index.files).toContain("app/page.tsx")
      expect(index.files).not.toContain("tests/ignored.test.ts")
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})

describe("audit gate CLI — fixture inputs", () => {
  const SCRIPT = path.join(process.cwd(), "scripts", "audit-dependencies.mjs")

  function runCli(
    audit: AuditReport,
    register: string,
    extraArgs: string[] = []
  ): { status: number | null; output: string } {
    const root = mkdtempSync(path.join(os.tmpdir(), "hay-audit-cli-"))
    try {
      const auditPath = path.join(root, "audit.json")
      const registerPath = path.join(root, "register.md")
      writeFileSync(auditPath, JSON.stringify(audit, null, 2))
      writeFileSync(registerPath, register)

      const result = spawnSync(
        process.execPath,
        [
          SCRIPT,
          "--audit-json",
          auditPath,
          "--register",
          registerPath,
          "--today",
          TODAY,
          "--root",
          root,
          ...extraArgs,
        ],
        { encoding: "utf8", timeout: 30_000 }
      )
      return {
        status: result.status,
        output: `${result.stdout ?? ""}${result.stderr ?? ""}`,
      }
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }

  it("exits non-zero on an unwaived high or critical advisory", () => {
    const { status, output } = runCli(
      crossSpawnReport(),
      activeRegister("waivers: []")
    )

    expect(status, output).toBe(1)
    expect(output).toContain("GHSA-ghv9-86vm-4v8m")
    expect(output).toContain("build-only")
    expect(output).toContain("unwaived")
  })

  it("exits zero for a build-only advisory with a valid waiver", () => {
    const { status, output } = runCli(
      crossSpawnReport(),
      activeRegister(waiverEntry())
    )

    expect(status, output).toBe(0)
    expect(output).toContain("PASS")
    expect(output).toContain("waived")
  })

  it("exits non-zero when the waiver has expired against --today", () => {
    const { status, output } = runCli(
      crossSpawnReport(),
      activeRegister(waiverEntry()),
      ["--today", "2027-03-02"]
    )

    expect(status, output).toBe(1)
    expect(output).toContain("expired")
  })

  it("reports a development-tree advisory without failing", () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "hay-audit-cli-"))
    try {
      const productionPath = path.join(root, "production.json")
      const developmentPath = path.join(root, "development.json")
      const registerPath = path.join(root, "register.md")
      writeFileSync(productionPath, JSON.stringify(auditReport({})))
      writeFileSync(
        developmentPath,
        JSON.stringify(
          auditReport({
            vitest: vulnerability("vitest", "high", [
              advisory("vitest", "GHSA-dev0-only0-test", "high"),
            ]),
          })
        )
      )
      writeFileSync(registerPath, activeRegister("waivers: []"))

      const result = spawnSync(
        process.execPath,
        [
          SCRIPT,
          "--audit-json",
          productionPath,
          "--dev-audit-json",
          developmentPath,
          "--register",
          registerPath,
          "--today",
          TODAY,
          "--root",
          root,
        ],
        { encoding: "utf8", timeout: 30_000 }
      )
      const output = `${result.stdout ?? ""}${result.stderr ?? ""}`

      expect(result.status, output).toBe(0)
      expect(output).toContain("development tree")
      expect(output).toContain("vitest")
      expect(output).toContain("never gated")
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})

describe("audit gate — the committed register", () => {
  it("validates the real register against a fixed date", () => {
    const result = evaluateAuditGate({
      production: auditReport({}),
      registerMarkdown: readFileSync(
        path.join(process.cwd(), "docs", "security", "waiver-register.md"),
        "utf8"
      ),
      today: TODAY,
      imports: NO_IMPORTS,
    })

    expect(result.errors, JSON.stringify(result.errors, null, 2)).toEqual([])
    expect(result.ok).toBe(true)
    // The three cross-spawn entries were retired after #127 resolved 7.1.2,
    // and the two happy-dom entries were retired after the root override raised
    // it to 21.0.4. Two dompurify waivers remain.
    expect(result.waiverValidation.waivers).toHaveLength(2)
    expect(
      result.waiverValidation.waivers.map((waiver) => waiver.package).sort()
    ).toEqual(["dompurify", "dompurify"])
  })
})

describe("audit gate — fails closed", () => {
  it("does not turn an npm audit error payload into a green gate", () => {
    const result = evaluateAuditGate({
      production: {
        auditReportVersion: 2,
        error: {
          code: "ENOLOCK",
          summary: "This command requires an existing lockfile.",
        },
        vulnerabilities: {},
      },
      registerMarkdown: activeRegister("waivers: []"),
      today: TODAY,
      imports: NO_IMPORTS,
    })

    expect(result.ok).toBe(false)
    expect(result.errors.map((error) => error.code)).toContain(
      "audit_unavailable"
    )
  })
})
