import { spawnSync } from "node:child_process"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * Backup watchdog configuration deadline (#120).
 *
 * The script is the gate: before the deadline, absent configuration is a
 * notice; on/after it, the same absence is an error annotation and exit 1.
 * The clock is injected so the test never depends on the calendar.
 */
const SCRIPT = path.join(
  process.cwd(),
  "scripts",
  "check-backup-config-deadline.mjs"
)

function run(now: string, env: Record<string, string> = {}) {
  const result = spawnSync(process.execPath, [SCRIPT, "--now", now], {
    cwd: process.cwd(),
    encoding: "utf8",
    env: {
      ...process.env,
      R2_CONFIG_DEADLINE: "2027-01-31",
      R2_ENDPOINT: "",
      BACKUP_BUCKET: "",
      AWS_ACCESS_KEY_ID: "",
      AWS_SECRET_ACCESS_KEY: "",
      ...env,
    },
  })
  return {
    status: result.status ?? -1,
    output: `${result.stdout ?? ""}${result.stderr ?? ""}`,
  }
}

const CONFIGURED = {
  R2_ENDPOINT: "https://example.r2.cloudflarestorage.com",
  BACKUP_BUCKET: "hay2010-backups",
  AWS_ACCESS_KEY_ID: "test-key",
  AWS_SECRET_ACCESS_KEY: "test-secret",
}

describe("backup watchdog configuration deadline (#120)", () => {
  it("passes when the R2 configuration is present", () => {
    const result = run("2027-02-01", CONFIGURED)
    expect(result.status).toBe(0)
    expect(result.output).toContain("configuration present")
  })

  it("is a notice, not a failure, before the deadline", () => {
    const result = run("2027-01-30")
    expect(result.status).toBe(0)
    expect(result.output).toContain("::notice")
    expect(result.output).not.toContain("::error::")
  })

  it("fails with an error annotation on and after the deadline", () => {
    for (const now of ["2027-01-31", "2027-02-01"]) {
      const result = run(now)
      expect(result.status, now).toBe(1)
      expect(result.output, now).toContain("::error::")
      expect(result.output, now).toContain("still absent after the deadline")
    }
  })

  it("rejects an invalid deadline instead of silently passing", () => {
    const result = run("2027-02-01", { R2_CONFIG_DEADLINE: "soon" })
    expect(result.status).toBe(2)
    expect(result.output).toContain("invalid backup configuration deadline")
  })
})
