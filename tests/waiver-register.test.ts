import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  validateWaiverRegister,
  type WaiverValidationResult,
} from "../lib/security/waiver-register"

/**
 * Dependency waiver register (#122).
 *
 * Seam: the pure `validateWaiverRegister(markdown, { today })` function. The
 * tests pass fixture Markdown directly, so the real register is never mutated
 * and no assertion depends on the wall clock. The one test that reads the
 * committed register is the acceptance test for "the real register passes".
 */

const REGISTER_PATH = path.join(
  process.cwd(),
  "docs",
  "security",
  "waiver-register.md"
)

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

/** A valid entry, opened 2026-01-01 and expiring exactly 90 days later. */
function validEntry(overrides: EntryOverrides = {}): string {
  const fields: EntryOverrides = {
    package: '"build-only-cli"',
    advisory: '"GHSA-aaaa-bbbb-cccc"',
    reachability:
      '"Build-only CLI; it is not imported by server code and is absent from the runtime image."',
    owner: '"developer"',
    opened: '"2026-01-01"',
    expiry: '"2026-04-01"',
    review: '"2026-03-01"',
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

/** A register with one entry, validated long before its expiry. */
function validateOneEntry(
  overrides: EntryOverrides = {},
  today = "2026-01-15"
): WaiverValidationResult {
  return validateWaiverRegister(activeRegister(validEntry(overrides)), {
    today,
  })
}

function codes(result: WaiverValidationResult): string[] {
  return result.errors.map((error) => error.code)
}

describe("waiver register — the committed document", () => {
  it("passes the real committed register without mutating it", () => {
    const result = validateWaiverRegister(readFileSync(REGISTER_PATH, "utf8"))

    expect(result.errors, JSON.stringify(result.errors, null, 2)).toEqual([])
    expect(result.ok).toBe(true)
    expect(result.warnings).toEqual([])
    // #123 opened the register with seven build-only entries. The three
    // cross-spawn waivers were retired after #127 resolved 7.1.2 (fixed for
    // GHSA-ghv9-86vm-4v8m and its follow-up advisories), and the two happy-dom
    // waivers were retired when the root override raised it to 21.0.4 (fixed
    // for GHSA-834v-8h66-3h79 and GHSA-c8p4-j97h-3vg8), leaving dompurify as
    // the two remaining entries. The shape is the contract here: the audit
    // gate consumes these fields, so a silent change to the active block must
    // fail this guard.
    expect(result.waivers).toHaveLength(2)
    expect(
      result.waivers.map((waiver) => waiver.package).sort()
    ).toEqual(["dompurify", "dompurify"])
    for (const waiver of result.waivers) {
      expect(waiver.owner).toBe("HAY2010 website maintainer")
      expect(waiver.opened).toBe("2026-12-13")
      expect(waiver.expiry).toBe("2027-03-01")
    }
  })

  it("has exactly one active block and a documented example outside it", () => {
    const markdown = readFileSync(REGISTER_PATH, "utf8")

    expect(markdown.match(/^```yaml waiver-register$/gm)).toHaveLength(1)
    expect(markdown).toContain("```yaml waiver-example")
    expect(markdown).toContain("GHSA-0000-0000-0000")
  })
})

describe("waiver register — valid input", () => {
  it("passes a valid entry and exposes its seven fields", () => {
    const result = validateOneEntry()

    expect(result.errors).toEqual([])
    expect(result.ok).toBe(true)
    expect(result.waivers).toEqual([
      {
        package: "build-only-cli",
        advisory: "GHSA-aaaa-bbbb-cccc",
        reachability:
          "Build-only CLI; it is not imported by server code and is absent from the runtime image.",
        owner: "developer",
        opened: "2026-01-01",
        expiry: "2026-04-01",
        review: "2026-03-01",
      },
    ])
  })

  it("accepts an empty waivers sequence as a valid register", () => {
    const result = validateWaiverRegister(activeRegister("waivers: []"), {
      today: "2026-12-13",
    })

    expect(result.errors).toEqual([])
    expect(result.ok).toBe(true)
    expect(result.waivers).toEqual([])
  })

  it("accepts an expiry exactly 90 days after opened", () => {
    const result = validateOneEntry({
      opened: '"2026-01-01"',
      expiry: '"2026-04-01"',
    })

    expect(result.errors).toEqual([])
    expect(result.ok).toBe(true)
  })

  it("accepts a waiver on its expiry date and warns when review has passed", () => {
    const result = validateWaiverRegister(
      activeRegister(
        validEntry({
          opened: '"2026-01-01"',
          review: '"2026-01-10"',
          expiry: '"2026-04-01"',
        })
      ),
      { today: "2026-04-01" }
    )

    expect(result.errors).toEqual([])
    expect(result.ok).toBe(true)
    expect(result.warnings.map((warning) => warning.code)).toEqual([
      "review_overdue",
    ])
  })
})

describe("waiver register — the active block", () => {
  it("fails when the active register block is missing", () => {
    const result = validateWaiverRegister("# Register\n\nNo block here.\n", {
      today: "2026-12-13",
    })

    expect(result.ok).toBe(false)
    expect(codes(result)).toEqual(["missing_register"])
  })

  it("fails when the active register block is empty", () => {
    const result = validateWaiverRegister(activeRegister(""), {
      today: "2026-12-13",
    })

    expect(result.ok).toBe(false)
    expect(codes(result)).toEqual(["empty_register"])
  })

  it("fails when the block has no waivers sequence", () => {
    const result = validateWaiverRegister(activeRegister("owners: []"), {
      today: "2026-12-13",
    })

    expect(result.ok).toBe(false)
    expect(codes(result)).toEqual(["missing_waivers"])
  })

  it("fails when waivers is not a sequence", () => {
    const result = validateWaiverRegister(activeRegister("waivers: null"), {
      today: "2026-12-13",
    })

    expect(result.ok).toBe(false)
    expect(codes(result)).toEqual(["invalid_waivers"])
  })

  it("fails on more than one active register block", () => {
    const result = validateWaiverRegister(
      [
        "# Register",
        "```yaml waiver-register",
        "waivers: []",
        "```",
        "",
        "```yaml waiver-register",
        "waivers: []",
        "```",
      ].join("\n"),
      { today: "2026-12-13" }
    )

    expect(result.ok).toBe(false)
    expect(codes(result)).toEqual(["duplicate_register_block"])
    expect(result.errors[0].message).toContain("exactly one")
  })

  it("ignores a documented example fence", () => {
    const example = [
      "```yaml waiver-example",
      "waivers:",
      "  - package: 42",
      "    expiry: not-a-date",
      "```",
    ].join("\n")

    const result = validateWaiverRegister(
      `${activeRegister("waivers: []")}\n## Example\n\n${example}\n`,
      { today: "2026-12-13" }
    )

    expect(result.ok).toBe(true)
    expect(result.errors).toEqual([])
  })
})

describe("waiver register — entry schema", () => {
  it("fails on a missing field", () => {
    const result = validateWaiverRegister(
      activeRegister(`waivers:
  - package: "build-only-cli"
    advisory: "GHSA-aaaa-bbbb-cccc"
    reachability: "Build-only CLI."
    opened: "2026-01-01"
    expiry: "2026-04-01"
    review: "2026-03-01"`),
      { today: "2026-01-15" }
    )

    expect(result.ok).toBe(false)
    expect(codes(result)).toEqual(["missing_field"])
    expect(result.errors[0].message).toContain("owner")
  })

  it("fails on an unknown field", () => {
    const result = validateOneEntry({ severity: '"high"' })

    expect(result.ok).toBe(false)
    expect(codes(result)).toEqual(["unknown_field"])
    expect(result.errors[0].message).toContain("severity")
  })

  it("fails on a wrong field type", () => {
    // js-yaml 5's core schema resolves dates to strings, so use a value that
    // is unambiguously not a string to exercise the type check.
    const result = validateOneEntry({ opened: "42" })

    expect(result.ok).toBe(false)
    expect(codes(result)).toEqual(["invalid_type"])
    expect(result.errors[0].message).toContain("opened")
  })

  it("fails on an empty field", () => {
    const result = validateOneEntry({ owner: '"   "' })

    expect(result.ok).toBe(false)
    expect(codes(result)).toEqual(["empty_field"])
  })
})

describe("waiver register — dates", () => {
  it("fails on a malformed calendar date", () => {
    for (const date of ['"2026-02-30"', '"13/12/2026"', '"2026-1-1"']) {
      const result = validateOneEntry({ opened: date })

      expect(result.ok, date).toBe(false)
      expect(codes(result), date).toEqual(["invalid_date"])
    }
  })

  it("fails when opened is after review", () => {
    const result = validateOneEntry({
      opened: '"2026-03-01"',
      review: '"2026-02-01"',
      expiry: '"2026-04-01"',
    })

    expect(result.ok).toBe(false)
    expect(codes(result)).toEqual(["opened_after_review"])
  })

  it("fails when review is after expiry", () => {
    const result = validateOneEntry({
      review: '"2026-05-01"',
      expiry: '"2026-04-01"',
    })

    expect(result.ok).toBe(false)
    expect(codes(result)).toEqual(["review_after_expiry"])
  })

  it("fails when expiry is more than 90 days after opened", () => {
    const result = validateOneEntry({
      opened: '"2026-01-01"',
      review: '"2026-03-01"',
      expiry: '"2026-04-02"',
    })

    expect(result.ok).toBe(false)
    expect(codes(result)).toEqual(["expiry_exceeds_window"])
    expect(result.errors[0].message).toContain("90")
  })

  it("fails an expired entry against the injected validation date", () => {
    const result = validateWaiverRegister(
      activeRegister(
        validEntry({
          opened: '"2026-01-01"',
          review: '"2026-03-01"',
          expiry: '"2026-04-01"',
        })
      ),
      { today: "2026-04-02" }
    )

    expect(result.ok).toBe(false)
    expect(codes(result)).toEqual(["expired_waiver"])
    expect(result.errors[0].message).toContain("2026-04-01")
  })

  it("fails an expired entry with the current UTC date by default", () => {
    const result = validateWaiverRegister(
      activeRegister(
        validEntry({
          opened: '"2020-01-01"',
          review: '"2020-02-01"',
          expiry: '"2020-03-01"',
        })
      )
    )

    expect(result.ok).toBe(false)
    expect(codes(result)).toContain("expired_waiver")
  })
})

describe("waiver register — duplicates", () => {
  it("fails on a duplicate package and advisory pair", () => {
    const duplicate = validEntry({
      owner: '"someone-else"',
      opened: '"2026-02-01"',
      review: '"2026-03-01"',
      expiry: '"2026-05-01"',
    })
    const result = validateWaiverRegister(
      activeRegister(
        `${validEntry()}\n${duplicate.replace(/^waivers:\n/, "")}`
      ),
      { today: "2026-01-15" }
    )

    expect(result.ok).toBe(false)
    expect(codes(result)).toEqual(["duplicate_waiver"])
    expect(result.errors[0].message).toContain("build-only-cli")
    expect(result.errors[0].message).toContain("GHSA-aaaa-bbbb-cccc")
  })
})
