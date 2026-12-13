import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * Dependabot auto-merge classifier (#121).
 *
 * The classifier is the control: only development dependencies and GitHub
 * Actions are eligible. The test feeds it real files and package.json pairs, so
 * a grouped PR that mixes a production package into the development group
 * cannot auto-merge.
 */
const SCRIPT = path.join(
  process.cwd(),
  "scripts",
  "dependabot-automerge.mjs"
)

function decide(
  files: string[],
  base: Record<string, unknown> | null,
  head: Record<string, unknown>
): { status: number; output: string; eligible: boolean } {
  const dir = mkdtempSync(path.join(os.tmpdir(), "dependabot-"))
  try {
    const filesPath = path.join(dir, "files.txt")
    const basePath = path.join(dir, "base-package.json")
    const headPath = path.join(dir, "head-package.json")
    writeFileSync(filesPath, `${files.join("\n")}\n`)
    if (base) writeFileSync(basePath, JSON.stringify(base))
    writeFileSync(headPath, JSON.stringify(head))
    const result = spawnSync(
      process.execPath,
      [
        SCRIPT,
        "--files",
        filesPath,
        "--base-package",
        basePath,
        "--head-package",
        headPath,
      ],
      { encoding: "utf8" }
    )
    const output = `${result.stdout ?? ""}${result.stderr ?? ""}`
    return {
      status: result.status ?? -1,
      output,
      eligible: /^eligible=true$/m.test(output),
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

describe("Dependabot auto-merge classifier (#121)", () => {
  it("allows a GitHub Actions update", () => {
    const decision = decide([".github/workflows/ci.yml"], null, {})
    expect(decision.status).toBe(0)
    expect(decision.eligible).toBe(true)
  })

  it("allows a development dependency update", () => {
    const decision = decide(
      ["package.json", "package-lock.json"],
      { devDependencies: { vitest: "5.0.0" } },
      { devDependencies: { vitest: "5.1.0" } }
    )
    expect(decision.eligible).toBe(true)
  })

  it("refuses a production dependency update", () => {
    const decision = decide(
      ["package.json"],
      { dependencies: { pg: "8.0.0" } },
      { dependencies: { pg: "8.1.0" } }
    )
    expect(decision.eligible).toBe(false)
    expect(decision.output).toContain("production dependency")
  })

  it("refuses Payload and Next/React even when they are dev dependencies", () => {
    for (const name of ["payload", "@payloadcms/next", "next", "react"]) {
      const decision = decide(
        ["package.json"],
        { devDependencies: { [name]: "1.0.0" } },
        { devDependencies: { [name]: "1.1.0" } }
      )
      expect(decision.eligible, name).toBe(false)
      expect(decision.output).toContain("manual dependency")
    }
  })

  it("refuses a grouped PR that mixes development and production", () => {
    const decision = decide(
      ["package.json"],
      {
        dependencies: { pg: "8.0.0" },
        devDependencies: { vitest: "5.0.0" },
      },
      {
        dependencies: { pg: "8.1.0" },
        devDependencies: { vitest: "5.1.0" },
      }
    )
    expect(decision.eligible).toBe(false)
  })

  it("refuses a lockfile-only change with no package.json decision", () => {
    const decision = decide(["package-lock.json"], {}, {})
    expect(decision.eligible).toBe(false)
    expect(decision.output).toContain("no package.json dependency change")
  })
})
