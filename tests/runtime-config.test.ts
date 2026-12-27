import { describe, expect, it } from "vitest"

import {
  inspectRuntimeConfig,
  readRuntimeConfig,
  RuntimeConfigError,
} from "../lib/runtime-config"

/**
 * Runtime Config — the one module every active environment read goes through
 * (#79). These tests use plain `EnvSource` records: no `process.env` mutation,
 * no module cache reset, no HTTP server. They assert the contract a caller
 * observes, never internal helpers.
 */

/** The public production apex: the documented fallback for previews/local work. */
const FALLBACK_ORIGIN = "https://hay2010.ma"

/**
 * A signing secret that satisfies the runtime floor (#109): at least 32
 * characters drawn from at least 12 different characters. Tests that only need
 * a valid CMS environment share it; the strength matrix asserts the rule.
 */
const VALID_SECRET = "runtime-config-unit-secret-4f8a1c0d9e2b7"
/** The Better Auth signing secret is separate from Payload's. */
const VALID_BETTER_AUTH_SECRET = "runtime-config-better-auth-7d2e9b4a6c1f"

describe("fixture-mode defaults", () => {
  it("resolves an empty environment to the documented fixture defaults", () => {
    const config = readRuntimeConfig({})

    expect(config).toEqual({
      isBuildPhase: false,
      siteEnv: "production",
      isStaging: false,
      appVersion: "dev",
      serverUrl: FALLBACK_ORIGIN,
      databaseUrl: null,
      payloadSecret: null,
      betterAuthSecret: null,
      clientAuthSecret: null,
      oauth: {
        google: null,
        linkedin: null,
        facebook: null,
      },
      clientPortal: { source: "disabled", enabled: false, odoo: null },
      forms: { flagEnabled: false, enabled: false },
      content: {
        mode: "fixture",
        scenario: "p1",
      },
      storage: { enabled: false },
      map: {
        pmtilesUrl: "https://media.hay2010.eguidar.com/maps/morocco.pmtiles",
      },
      hsts: { maxAge: 300, includeSubDomains: false },
    })
  })

  it("reads and validates MAP_PMTILES_URL (default, explicit URL, off, invalid)", () => {
    expect(readRuntimeConfig({}).map).toEqual({
      pmtilesUrl: "https://media.hay2010.eguidar.com/maps/morocco.pmtiles",
    })
    expect(readRuntimeConfig({ MAP_PMTILES_URL: "   " }).map).toEqual({
      pmtilesUrl: "https://media.hay2010.eguidar.com/maps/morocco.pmtiles",
    })
    expect(
      readRuntimeConfig({
        MAP_PMTILES_URL:
          "  https://media.hay2010.ma/maps/morocco-20261225.pmtiles  ",
      }).map
    ).toEqual({
      pmtilesUrl: "https://media.hay2010.ma/maps/morocco-20261225.pmtiles",
    })
    expect(
      readRuntimeConfig({ MAP_PMTILES_URL: "  OFF  " }).map
    ).toEqual({
      pmtilesUrl: null,
    })

    for (const invalid of [
      "not-a-url",
      "ftp://media.hay2010.eguidar.com/maps/morocco.pmtiles",
      "javascript:alert(1)",
      "https://user:pass@media.hay2010.eguidar.com/maps/morocco.pmtiles",
    ]) {
      const inspection = inspectRuntimeConfig({ MAP_PMTILES_URL: invalid })
      expect(inspection.ok, `expected invalid MAP_PMTILES_URL: ${invalid}`).toBe(
        false
      )
      expect(inspection.issues).toEqual([
        {
          variable: "MAP_PMTILES_URL",
          code: "invalid_url",
          message:
            "MAP_PMTILES_URL must be a valid http:// or https:// URL without userinfo, or \"off\".",
        },
      ])
    }
  })

  it("reads the HSTS ramp from the environment, failing safe on invalid input", () => {
    expect(readRuntimeConfig({}).hsts).toEqual({
      maxAge: 300,
      includeSubDomains: false,
    })
    expect(
      readRuntimeConfig({
        HSTS_MAX_AGE: "31536000",
        HSTS_INCLUDE_SUBDOMAINS: "true",
      }).hsts
    ).toEqual({ maxAge: 31536000, includeSubDomains: true })
    expect(
      inspectRuntimeConfig({ HSTS_MAX_AGE: "soon" }).issues
    ).toEqual([
      {
        variable: "HSTS_MAX_AGE",
        code: "invalid_number",
        message: "HSTS_MAX_AGE must be a positive integer.",
      },
    ])
  })

  it("trims values and treats whitespace-only values as unset", () => {
    const config = readRuntimeConfig({
      CONTENT_SOURCE: "  fixture  ",
      CONTENT_SCENARIO: "  p2  ",
      SITE_ENV: "  PRODUCTION  ",
      FORMS_ENABLED: "  TRUE  ",
      APP_VERSION: "  v1.2.3  ",
      PAYLOAD_SECRET: "  ",
      NEXT_PUBLIC_SERVER_URL: "  ",
      DATABASE_URL: "  ",
    })

    expect(config.content).toEqual({
      mode: "fixture",
      scenario: "p2",
    })
    expect(config.siteEnv).toBe("production")
    expect(config.isStaging).toBe(false)
    // The Phase 1 code floor holds even when the kill switch is "true".
    expect(config.forms).toEqual({ flagEnabled: true, enabled: false })
    expect(config.appVersion).toBe("v1.2.3")
    expect(config.payloadSecret).toBeNull()
    expect(config.databaseUrl).toBeNull()
    expect(config.serverUrl).toBe(FALLBACK_ORIGIN)
  })

  it("normalises the content scenario to a trimmed non-empty string", () => {
    expect(readRuntimeConfig({}).content.scenario).toBe("p1")
    expect(readRuntimeConfig({ CONTENT_SCENARIO: "  " }).content.scenario).toBe(
      "p1"
    )
    expect(
      readRuntimeConfig({ CONTENT_SCENARIO: " p1-recrutement " }).content
        .scenario
    ).toBe("p1-recrutement")
  })

  it("reads SITE_ENV case-insensitively and fails closed to production", () => {
    expect(readRuntimeConfig({ SITE_ENV: " Staging " }).siteEnv).toBe("staging")
    expect(readRuntimeConfig({ SITE_ENV: "STAGING" }).isStaging).toBe(true)
    for (const value of ["production", "preview", "", "staging-ish"]) {
      const config = readRuntimeConfig({ SITE_ENV: value })
      expect(config.siteEnv, `SITE_ENV=${JSON.stringify(value)}`).toBe(
        "production"
      )
      expect(config.isStaging).toBe(false)
    }
  })

  it("falls back APP_VERSION to dev only when unset or blank", () => {
    expect(readRuntimeConfig({}).appVersion).toBe("dev")
    expect(readRuntimeConfig({ APP_VERSION: "   " }).appVersion).toBe("dev")
    expect(readRuntimeConfig({ APP_VERSION: " abc123 " }).appVersion).toBe(
      "abc123"
    )
  })

  it("reports the raw forms switch and the code-floor effective value separately", () => {
    expect(readRuntimeConfig({}).forms).toEqual({
      flagEnabled: false,
      enabled: false,
    })
    expect(readRuntimeConfig({ FORMS_ENABLED: "true" }).forms).toEqual({
      flagEnabled: true,
      enabled: false,
    })
    for (const value of ["1", "yes", "on", "false", ""]) {
      expect(
        readRuntimeConfig({ FORMS_ENABLED: value }).forms.flagEnabled,
        `FORMS_ENABLED=${JSON.stringify(value)}`
      ).toBe(false)
    }
  })
})

describe("Odoo client portal runtime configuration (#185)", () => {
  const ODOO_URL = "https://odoo.internal.example/portal-base/"
  const ODOO_DATABASE = "hay2010_portal"
  const ODOO_API_KEY = "odoo-api-key-value-0123456789abcdef"
  const COMPLETE = {
    CONTENT_SOURCE: "fixture",
    CLIENT_PORTAL_SOURCE: "odoo",
    ODOO_URL,
    ODOO_DATABASE,
    ODOO_API_KEY,
  }
  const portalIssueKeys = (inspection: ReturnType<typeof inspectRuntimeConfig>) =>
    inspection.clientPortalIssues.map(
      (entry) => `${entry.variable}:${entry.code}`
    )

  it("accepts odoo in staging and production with a complete, validated connection", () => {
    for (const SITE_ENV of ["staging", "production"]) {
      const inspection = inspectRuntimeConfig({ ...COMPLETE, SITE_ENV })
      expect(inspection.ok, SITE_ENV).toBe(true)
      expect(inspection.clientPortal).toEqual({ source: "odoo", enabled: true })
      if (inspection.ok) {
        expect(inspection.config.clientPortal).toEqual({
          source: "odoo",
          enabled: true,
          odoo: {
            url: "https://odoo.internal.example/portal-base",
            database: ODOO_DATABASE,
            apiKey: ODOO_API_KEY,
          },
        })
      }
    }
  })

  it("requires all three Odoo values when CLIENT_PORTAL_SOURCE=odoo and disables the portal without invalidating the site", () => {
    for (const missing of ["ODOO_URL", "ODOO_DATABASE", "ODOO_API_KEY"] as const) {
      const env: Record<string, string> = { ...COMPLETE }
      delete env[missing]
      const inspection = inspectRuntimeConfig(env)
      expect(inspection.ok, `missing ${missing}`).toBe(true)
      expect(inspection.clientPortal.enabled, `missing ${missing}`).toBe(false)
      expect(inspection.issues).toEqual([])
      expect(portalIssueKeys(inspection)).toContain(`${missing}:missing`)
      if (inspection.ok) {
        expect(inspection.config.clientPortal).toEqual({
          source: "odoo",
          enabled: false,
          odoo: null,
        })
      }
    }
  })

  it("rejects an Odoo URL with userinfo, query, fragment, bad scheme or whitespace", () => {
    for (const url of [
      "ftp://odoo.internal.example",
      "https://user:pass@odoo.internal.example",
      "https://odoo.internal.example/?db=1",
      "https://odoo.internal.example/#portal",
      "https://odoo.internal.example/pa th",
      "not-a-url",
    ]) {
      const inspection = inspectRuntimeConfig({ ...COMPLETE, ODOO_URL: url })
      expect(inspection.ok, url).toBe(true)
      expect(inspection.clientPortal.enabled, url).toBe(false)
      expect(portalIssueKeys(inspection), url).toEqual(["ODOO_URL:invalid_url"])
    }
  })

  it("rejects unsafe ODOO_DATABASE and ODOO_API_KEY header values", () => {
    for (const [variable, value] of [
      ["ODOO_DATABASE", "db\r\nX-Injected: 1"],
      ["ODOO_DATABASE", "db with spaces"],
      ["ODOO_API_KEY", "key\nsecond-line"],
      ["ODOO_API_KEY", "key with spaces"],
    ] as const) {
      const inspection = inspectRuntimeConfig({ ...COMPLETE, [variable]: value })
      expect(inspection.ok, `${variable} ${JSON.stringify(value)}`).toBe(true)
      expect(inspection.clientPortal.enabled).toBe(false)
      expect(portalIssueKeys(inspection)).toEqual([
        `${variable}:unsafe_header_value`,
      ])
    }
  })

  it("never echoes the Odoo secret, database or URL in issues or thrown errors", () => {
    const inspection = inspectRuntimeConfig({
      ...COMPLETE,
      ODOO_URL: "https://user:url-secret@odoo.internal.example",
      ODOO_API_KEY: "api-key\r\nX-Leak: secret",
      CLIENT_AUTH_SECRET: "a".repeat(32),
      CONTENT_SOURCE: "cms",
      DATABASE_URL: "postgres://u:p@127.0.0.1:5432/hay2010",
      PAYLOAD_SECRET: "payload-secret-0123456789abcdefghij",
      BETTER_AUTH_SECRET: "0123456789abcdefghijklmnopqrstuv",
      NEXT_PUBLIC_SERVER_URL: "https://staging.hay2010.ma",
    })
    expect(inspection.ok).toBe(true)
    expect(inspection.issues).toEqual([])
    expect(inspection.clientPortal.enabled).toBe(false)
    const texts = inspection.clientPortalIssues
      .map((entry) => entry.message)
      .join("\n")
    expect(texts.length).toBeGreaterThan(0)
    for (const secret of [
      "url-secret",
      ODOO_API_KEY,
      ODOO_DATABASE,
      "odoo.internal.example",
    ]) {
      expect(texts).not.toContain(secret)
    }
    if (inspection.ok) {
      expect(JSON.stringify(inspection.config.clientPortal)).not.toContain(
        "url-secret"
      )
      expect(JSON.stringify(inspection.config.clientPortal)).not.toContain(
        "X-Leak"
      )
    }
  })

  it("ignores ODOO_* unless CLIENT_PORTAL_SOURCE=odoo", () => {
    for (const CLIENT_PORTAL_SOURCE of ["disabled", "fixture"]) {
      const inspection = inspectRuntimeConfig({
        CONTENT_SOURCE: "fixture",
        SITE_ENV: "staging",
        CLIENT_PORTAL_SOURCE,
        ODOO_URL: "not-a-url",
        ODOO_DATABASE: "bad\nvalue",
        ODOO_API_KEY: "",
      })
      expect(inspection.ok, CLIENT_PORTAL_SOURCE).toBe(true)
      if (inspection.ok) {
        expect(inspection.config.clientPortal.odoo).toBeNull()
      }
    }
  })
})

describe("inspection", () => {
  it("returns the same operational fields as a valid strict read", () => {
    const inspection = inspectRuntimeConfig({ SITE_ENV: "staging" })

    expect(inspection.ok).toBe(true)
    expect(inspection.siteEnv).toBe("staging")
    expect(inspection.isStaging).toBe(true)
    expect(inspection.appVersion).toBe("dev")
    expect(inspection.forms).toEqual({ flagEnabled: false, enabled: false })
    expect(inspection.database).toEqual({ status: "unconfigured", url: null })
    if (!inspection.ok) throw new Error("expected a valid configuration")
    expect(inspection.config.content.mode).toBe("fixture")
    expect(inspection.issues).toEqual([])
  })

  it("throws a secret-free RuntimeConfigError for an unknown CONTENT_SOURCE", () => {
    const env = { CONTENT_SOURCE: "cmss" }
    const inspection = inspectRuntimeConfig(env)

    expect(inspection.ok).toBe(false)
    expect(inspection.config).toBeNull()
    expect(inspection.issues).toEqual([
      {
        variable: "CONTENT_SOURCE",
        code: "invalid_enum",
        message: expect.stringContaining("CONTENT_SOURCE"),
      },
    ])

    expect(() => readRuntimeConfig(env)).toThrow(RuntimeConfigError)
    try {
      readRuntimeConfig(env)
    } catch (error) {
      if (!(error instanceof RuntimeConfigError)) throw error
      expect(error.issues).toEqual(inspection.issues)
      expect(error.message).toContain("CONTENT_SOURCE")
      expect(error.message).not.toContain("cmss")
    }
  })
})

/** The `variable:code` sequence of an invalid inspection, in report order. */
function issueKeys(
  inspection: ReturnType<typeof inspectRuntimeConfig>
): string[] {
  expect(inspection.ok).toBe(false)
  return inspection.issues.map((issue) => `${issue.variable}:${issue.code}`)
}

describe("content mode and the Next.js production-build phase", () => {
  it("keeps the configured CMS source during next build — never a fixture downgrade", () => {
    const inspection = inspectRuntimeConfig({
      CONTENT_SOURCE: "cms",
      NEXT_PHASE: "phase-production-build",
    })

    expect(inspection.ok).toBe(true)
    if (!inspection.ok) return
    expect(inspection.config.isBuildPhase).toBe(true)
    expect(inspection.config.content).toEqual({
      mode: "cms",
      scenario: "p1",
    })
    expect(inspection.config.databaseUrl).toBeNull()
    expect(inspection.config.payloadSecret).toBeNull()
    expect(inspection.config.serverUrl).toBe(FALLBACK_ORIGIN)
    expect(inspection.database).toEqual({ status: "unconfigured", url: null })
    expect(
      readRuntimeConfig({
        CONTENT_SOURCE: "cms",
        NEXT_PHASE: "phase-production-build",
      }).content.mode
    ).toBe("cms")
  })

  it("tolerates a Coolify-like build environment without ever substituting fixture content", () => {
    // The exact combination Coolify produced on 2026-11-29: CMS mode injected
    // into the image build, database, secret and origin only available once the
    // container starts. The build must resolve (Payload's descriptor is built
    // then) and must not claim a different source.
    const config = readRuntimeConfig({
      CONTENT_SOURCE: "cms",
      NEXT_PHASE: "phase-production-build",
      DATABASE_URL: "",
      PAYLOAD_SECRET: "",
      NEXT_PUBLIC_SERVER_URL: "",
    })

    expect(config.isBuildPhase).toBe(true)
    expect(config.content.mode).toBe("cms")
    expect(config.content.scenario).toBe("p1")
    expect(config.databaseUrl).toBeNull()
    expect(config.payloadSecret).toBeNull()
    expect(config.serverUrl).toBe(FALLBACK_ORIGIN)
  })

  it("keeps a real CMS build when a valid database is available", () => {
    const config = readRuntimeConfig({
      CONTENT_SOURCE: "cms",
      NEXT_PHASE: "phase-production-build",
      DATABASE_URL: "postgres://build:build@127.0.0.1:5432/hay2010",
      NEXT_PUBLIC_SERVER_URL: "https://build.hay2010.ma",
    })

    expect(config.isBuildPhase).toBe(true)
    expect(config.content.mode).toBe("cms")
    expect(config.databaseUrl).toBe(
      "postgres://build:build@127.0.0.1:5432/hay2010"
    )
    // A build tolerates a blank secret even when it stays in CMS mode.
    expect(config.payloadSecret).toBeNull()
  })

  it("tolerates a blank build-time origin while staying in CMS mode", () => {
    const config = readRuntimeConfig({
      CONTENT_SOURCE: "cms",
      NEXT_PHASE: "phase-production-build",
      DATABASE_URL: "postgres://build:build@127.0.0.1:5432/hay2010",
      PAYLOAD_SECRET: "  ",
      NEXT_PUBLIC_SERVER_URL: "  ",
    })

    expect(config.content.mode).toBe("cms")
    expect(config.payloadSecret).toBeNull()
    expect(config.serverUrl).toBe(FALLBACK_ORIGIN)
  })

  it("does not relax anything when NEXT_PHASE is absent", () => {
    const inspection = inspectRuntimeConfig({ CONTENT_SOURCE: "cms" })

    expect(issueKeys(inspection)).toEqual([
      "DATABASE_URL:missing",
      "PAYLOAD_SECRET:missing",
      "BETTER_AUTH_SECRET:missing",
      "NEXT_PUBLIC_SERVER_URL:missing",
    ])
    expect(inspection.database).toEqual({ status: "invalid", url: null })
  })
})

describe("runtime CMS validation", () => {
  it("accepts a complete CMS environment and trims its values", () => {
    const config = readRuntimeConfig({
      CONTENT_SOURCE: " cms ",
      DATABASE_URL: "  postgresql://user:pass@db.internal:5432/hay2010  ",
      PAYLOAD_SECRET: `  ${VALID_SECRET}  `,
      BETTER_AUTH_SECRET: `  ${VALID_BETTER_AUTH_SECRET}  `,
      NEXT_PUBLIC_SERVER_URL: "  https://staging.hay2010.ma/  ",
    })

    expect(config.content.mode).toBe("cms")
    expect(config.databaseUrl).toBe(
      "postgresql://user:pass@db.internal:5432/hay2010"
    )
    expect(config.payloadSecret).toBe(VALID_SECRET)
    expect(config.betterAuthSecret).toBe(VALID_BETTER_AUTH_SECRET)
    expect(config.serverUrl).toBe("https://staging.hay2010.ma")
  })

  it("fails closed on a missing payload secret", () => {
    const inspection = inspectRuntimeConfig({
      CONTENT_SOURCE: "cms",
      DATABASE_URL: "postgres://user:pass@db:5432/hay2010",
      PAYLOAD_SECRET: "   ",
      BETTER_AUTH_SECRET: VALID_BETTER_AUTH_SECRET,
      NEXT_PUBLIC_SERVER_URL: "https://hay2010.ma",
    })

    expect(issueKeys(inspection)).toEqual(["PAYLOAD_SECRET:missing"])
    expect(inspection.database).toEqual({
      status: "configured",
      url: "postgres://user:pass@db:5432/hay2010",
    })
  })

  it("fails closed on a missing canonical origin", () => {
    const inspection = inspectRuntimeConfig({
      CONTENT_SOURCE: "cms",
      DATABASE_URL: "postgres://user:pass@db:5432/hay2010",
      PAYLOAD_SECRET: VALID_SECRET,
      BETTER_AUTH_SECRET: VALID_BETTER_AUTH_SECRET,
      NEXT_PUBLIC_SERVER_URL: " ",
    })

    expect(issueKeys(inspection)).toEqual(["NEXT_PUBLIC_SERVER_URL:missing"])
  })

  it("reports a missing database as invalid for the health probe, never skipped", () => {
    const inspection = inspectRuntimeConfig({
      CONTENT_SOURCE: "cms",
      PAYLOAD_SECRET: VALID_SECRET,
      BETTER_AUTH_SECRET: VALID_BETTER_AUTH_SECRET,
      NEXT_PUBLIC_SERVER_URL: "https://hay2010.ma",
    })

    expect(issueKeys(inspection)).toEqual(["DATABASE_URL:missing"])
    expect(inspection.database).toEqual({ status: "invalid", url: null })
  })

  it("reports a malformed database as invalid for the health probe", () => {
    const inspection = inspectRuntimeConfig({
      CONTENT_SOURCE: "cms",
      DATABASE_URL: "mysql://user:pass@db:3306/hay2010",
      PAYLOAD_SECRET: VALID_SECRET,
      BETTER_AUTH_SECRET: VALID_BETTER_AUTH_SECRET,
      NEXT_PUBLIC_SERVER_URL: "https://hay2010.ma",
    })

    expect(issueKeys(inspection)).toEqual(["DATABASE_URL:invalid_database_url"])
    expect(inspection.database).toEqual({ status: "invalid", url: null })
  })
})

/**
 * #109 — the signing-secret floor.
 *
 * The rule is a pure function of configuration: a *running* CMS deployment must
 * present a secret of at least 32 characters drawn from at least 12 different
 * characters, while `next build` may run without one (Coolify exposes runtime
 * variables to the build, which never signs a session). The CMS acceptance
 * suite observes the refusal on a real server; this seam pins the matrix.
 */
describe("payload secret strength (#109)", () => {
  /** A complete runtime CMS environment; each case overrides the secret. */
  const RUNTIME_CMS = {
    CONTENT_SOURCE: "cms",
    DATABASE_URL: "postgres://user:pass@db:5432/hay2010",
    BETTER_AUTH_SECRET: VALID_BETTER_AUTH_SECRET,
    NEXT_PUBLIC_SERVER_URL: "https://hay2010.ma",
  } as const

  it("accepts the secrets the CMS harness, CI and compose verification use", () => {
    for (const secret of [
      // scripts/test-cms.mjs — the CMS acceptance server.
      "hay2010-test-cms-only-not-a-secret",
      // .github/workflows/ci.yml — the migrate step run before check:ops.
      "ci-ops-check-only-not-a-secret-value",
      // scripts/verify-compose.mjs — the live Compose stack.
      "verify-compose-placeholder-not-a-secret",
    ]) {
      expect(
        readRuntimeConfig({ ...RUNTIME_CMS, PAYLOAD_SECRET: secret })
          .payloadSecret,
        secret
      ).toBe(secret)
    }
  })

  it("accepts a 32-character secret with enough variety", () => {
    const secret = "0123456789abcdefghijklmnopqrstuv"
    expect(secret).toHaveLength(32)

    expect(
      readRuntimeConfig({ ...RUNTIME_CMS, PAYLOAD_SECRET: secret })
        .payloadSecret
    ).toBe(secret)
  })

  it("refuses a high-variety secret shorter than 32 characters", () => {
    const secret = "runtime-cms-unit-secret-4f8a1c0"
    expect(secret).toHaveLength(31)

    expect(
      issueKeys(
        inspectRuntimeConfig({ ...RUNTIME_CMS, PAYLOAD_SECRET: secret })
      )
    ).toEqual(["PAYLOAD_SECRET:weak_secret"])
  })

  it("refuses a long secret with too little variety", () => {
    for (const secret of [
      "a".repeat(32),
      "12345678901234567890123456789012",
      "passwordpasswordpasswordpassword",
    ]) {
      const inspection = inspectRuntimeConfig({
        ...RUNTIME_CMS,
        PAYLOAD_SECRET: secret,
      })

      expect(issueKeys(inspection), secret).toEqual([
        "PAYLOAD_SECRET:weak_secret",
      ])
      expect(inspection.config).toBeNull()
    }
  })

  it("reports a secret-free weak-secret issue and refuses the strict read", () => {
    const weak = "a".repeat(32)
    const env = { ...RUNTIME_CMS, PAYLOAD_SECRET: weak }
    const inspection = inspectRuntimeConfig(env)
    if (inspection.ok) throw new Error("expected the weak secret to be refused")

    expect(inspection.config).toBeNull()
    expect(inspection.issues).toHaveLength(1)
    const [weakIssue] = inspection.issues
    expect(weakIssue.variable).toBe("PAYLOAD_SECRET")
    expect(weakIssue.code).toBe("weak_secret")
    expect(weakIssue.message).toMatch(/\b32\b/)
    expect(weakIssue.message).not.toContain(weak)

    expect(() => readRuntimeConfig(env)).toThrow(RuntimeConfigError)
    try {
      readRuntimeConfig(env)
    } catch (error) {
      if (!(error instanceof RuntimeConfigError)) throw error
      expect(error.issues).toEqual(inspection.issues)
      expect(error.message).not.toContain(weak)
    }
  })

  it("keeps reporting an absent secret as missing, not weak", () => {
    expect(
      issueKeys(inspectRuntimeConfig({ ...RUNTIME_CMS, PAYLOAD_SECRET: "   " }))
    ).toEqual(["PAYLOAD_SECRET:missing"])
  })

  it("does not enforce the floor outside CMS mode", () => {
    // Fixture mode signs no Payload session: a leftover placeholder must not
    // stop a fixture server or the database-free merge gate.
    const weak = "a".repeat(32)
    expect(readRuntimeConfig({ PAYLOAD_SECRET: weak }).payloadSecret).toBe(weak)
  })

  it("does not enforce the floor during next build", () => {
    const weak = "a".repeat(32)
    const config = readRuntimeConfig({
      CONTENT_SOURCE: "cms",
      NEXT_PHASE: "phase-production-build",
      PAYLOAD_SECRET: weak,
    })

    expect(config.isBuildPhase).toBe(true)
    expect(config.payloadSecret).toBe(weak)
  })
})

/**
 * Better Auth signs its own session cookies and OAuth state. It gets a
 * dedicated secret with the same strength floor as Payload's, never the same
 * value; the three social providers are optional but all-or-nothing pairs.
 */
describe("Better Auth secret and social providers", () => {
  const RUNTIME_CMS = {
    CONTENT_SOURCE: "cms",
    DATABASE_URL: "postgres://user:pass@db:5432/hay2010",
    PAYLOAD_SECRET: VALID_SECRET,
    NEXT_PUBLIC_SERVER_URL: "https://hay2010.ma",
  } as const

  it("requires a dedicated Better Auth secret in a running CMS", () => {
    expect(issueKeys(inspectRuntimeConfig(RUNTIME_CMS))).toEqual([
      "BETTER_AUTH_SECRET:missing",
    ])

    const weak = "a".repeat(32)
    const inspection = inspectRuntimeConfig({
      ...RUNTIME_CMS,
      BETTER_AUTH_SECRET: weak,
    })
    expect(issueKeys(inspection)).toEqual(["BETTER_AUTH_SECRET:weak_secret"])
    if (inspection.ok) throw new Error("expected the weak secret to be refused")
    const [weakIssue] = inspection.issues
    expect(weakIssue.variable).toBe("BETTER_AUTH_SECRET")
    expect(weakIssue.message).toMatch(/\bBETTER_AUTH_SECRET\b/)
    expect(weakIssue.message).toMatch(/\b32\b/)
    expect(weakIssue.message).not.toContain(weak)
  })

  it("accepts and trims a strong Better Auth secret", () => {
    const config = readRuntimeConfig({
      ...RUNTIME_CMS,
      BETTER_AUTH_SECRET: `  ${VALID_BETTER_AUTH_SECRET}  `,
    })
    expect(config.betterAuthSecret).toBe(VALID_BETTER_AUTH_SECRET)
  })

  it("tolerates an absent Better Auth secret during next build and in fixture mode", () => {
    expect(
      readRuntimeConfig({
        CONTENT_SOURCE: "cms",
        NEXT_PHASE: "phase-production-build",
      }).betterAuthSecret
    ).toBeNull()
    const weak = "a".repeat(32)
    expect(readRuntimeConfig({ BETTER_AUTH_SECRET: weak }).betterAuthSecret).toBe(
      weak
    )
  })

  it("treats each social provider as an all-or-nothing credential pair", () => {
    for (const [idVar, secretVar] of [
      ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
      ["LINKEDIN_CLIENT_ID", "LINKEDIN_CLIENT_SECRET"],
      ["FACEBOOK_CLIENT_ID", "FACEBOOK_CLIENT_SECRET"],
    ] as const) {
      const missingSecret = inspectRuntimeConfig({ [idVar]: "some-client-id" })
      expect(issueKeys(missingSecret), idVar).toEqual([
        `${secretVar}:incomplete_credentials`,
      ])
      const missingId = inspectRuntimeConfig({ [secretVar]: "some-client-secret" })
      expect(issueKeys(missingId), secretVar).toEqual([
        `${idVar}:incomplete_credentials`,
      ])
    }
  })

  it("maps complete pairs, trims them and disables blank pairs", () => {
    const config = readRuntimeConfig({
      GOOGLE_CLIENT_ID: " google-id ",
      GOOGLE_CLIENT_SECRET: " google-secret ",
      LINKEDIN_CLIENT_ID: "linkedin-id",
      LINKEDIN_CLIENT_SECRET: "linkedin-secret",
      FACEBOOK_CLIENT_ID: "   ",
      FACEBOOK_CLIENT_SECRET: "   ",
    })
    expect(config.oauth).toEqual({
      google: { clientId: "google-id", clientSecret: "google-secret" },
      linkedin: { clientId: "linkedin-id", clientSecret: "linkedin-secret" },
      facebook: null,
    })
  })

  it("collects every half-configured provider without echoing a credential", () => {
    const inspection = inspectRuntimeConfig({
      GOOGLE_CLIENT_ID: "google-client-value",
      LINKEDIN_CLIENT_SECRET: "linkedin-secret-value",
      FACEBOOK_CLIENT_ID: "facebook-client-value",
    })
    expect(issueKeys(inspection)).toEqual([
      "GOOGLE_CLIENT_SECRET:incomplete_credentials",
      "LINKEDIN_CLIENT_ID:incomplete_credentials",
      "FACEBOOK_CLIENT_SECRET:incomplete_credentials",
    ])
    for (const issue of inspection.issues) {
      expect(issue.message).not.toContain("client-value")
      expect(issue.message).not.toContain("secret-value")
    }
  })
})

describe("universal value validation", () => {
  it("rejects a non-Postgres DATABASE_URL in fixture mode", () => {
    const inspection = inspectRuntimeConfig({
      DATABASE_URL: "mysql://user:pass@db:3306/hay2010",
    })

    expect(issueKeys(inspection)).toEqual(["DATABASE_URL:invalid_database_url"])
    expect(inspection.database).toEqual({ status: "invalid", url: null })
    expect(() =>
      readRuntimeConfig({ DATABASE_URL: "mysql://user:pass@db:3306/hay2010" })
    ).toThrow(RuntimeConfigError)
  })

  it("rejects a non-Postgres DATABASE_URL at build time too", () => {
    const inspection = inspectRuntimeConfig({
      CONTENT_SOURCE: "cms",
      NEXT_PHASE: "phase-production-build",
      DATABASE_URL: "sqlite://local.db",
    })

    expect(issueKeys(inspection)).toEqual(["DATABASE_URL:invalid_database_url"])
    expect(inspection.database).toEqual({ status: "invalid", url: null })
  })

  it("accepts only the postgres:// and postgresql:// schemes", () => {
    for (const databaseUrl of [
      "postgres://user:pass@db:5432/hay2010",
      "POSTGRESQL://user:pass@db:5432/hay2010",
    ]) {
      expect(
        readRuntimeConfig({ DATABASE_URL: databaseUrl }).databaseUrl,
        databaseUrl
      ).toBe(databaseUrl)
    }
  })

  it("rejects a malformed NEXT_PUBLIC_SERVER_URL in fixture mode", () => {
    for (const serverUrl of ["not a url", "ftp://hay2010.ma", "mailto:x@y.z"]) {
      const inspection = inspectRuntimeConfig({
        NEXT_PUBLIC_SERVER_URL: serverUrl,
      })
      expect(
        issueKeys(inspection),
        `NEXT_PUBLIC_SERVER_URL=${JSON.stringify(serverUrl)}`
      ).toEqual(["NEXT_PUBLIC_SERVER_URL:invalid_url"])
    }
  })

  it("rejects a malformed NEXT_PUBLIC_SERVER_URL at build time too", () => {
    const inspection = inspectRuntimeConfig({
      CONTENT_SOURCE: "cms",
      NEXT_PHASE: "phase-production-build",
      NEXT_PUBLIC_SERVER_URL: "ftp://hay2010.ma",
    })

    expect(issueKeys(inspection)).toEqual([
      "NEXT_PUBLIC_SERVER_URL:invalid_url",
    ])
  })

  it("normalises a valid origin to a bare HTTP(S) origin", () => {
    for (const [raw, expected] of [
      ["https://staging.hay2010.ma/", "https://staging.hay2010.ma"],
      ["http://localhost:3000/path?q=1#frag", "http://localhost:3000"],
      ["https://hay2010.ma///", "https://hay2010.ma"],
    ] as const) {
      expect(
        readRuntimeConfig({ NEXT_PUBLIC_SERVER_URL: raw }).serverUrl,
        raw
      ).toBe(expected)
    }
  })
})

describe("Cloudflare R2 object storage", () => {
  const COMPLETE_R2 = {
    S3_BUCKET: "hay2010",
    S3_ENDPOINT: "https://account.r2.cloudflarestorage.com",
    S3_ACCESS_KEY_ID: "access-key",
    S3_SECRET_ACCESS_KEY: "secret-key",
    S3_PUBLIC_URL: "https://media.hay2010.ma/",
  } as const

  it("disables storage cleanly when S3_BUCKET is unset or blank", () => {
    for (const bucket of [undefined, "", "   "]) {
      const inspection = inspectRuntimeConfig({
        S3_BUCKET: bucket,
        // Companion placeholders are ignored while the bucket is blank.
        S3_ENDPOINT: "not a url",
        S3_PUBLIC_URL: "ftp://media.hay2010.ma",
        S3_ACCESS_KEY_ID: "",
        S3_SECRET_ACCESS_KEY: "",
      })
      expect(inspection.ok, `S3_BUCKET=${JSON.stringify(bucket)}`).toBe(true)
      if (!inspection.ok) continue
      expect(inspection.config.storage).toEqual({ enabled: false })
    }
  })

  it("fails closed on every missing companion of a set S3_BUCKET", () => {
    const inspection = inspectRuntimeConfig({ S3_BUCKET: "hay2010" })

    expect(issueKeys(inspection)).toEqual([
      "S3_ENDPOINT:missing",
      "S3_ACCESS_KEY_ID:missing",
      "S3_SECRET_ACCESS_KEY:missing",
      "S3_PUBLIC_URL:missing",
    ])
    expect(() => readRuntimeConfig({ S3_BUCKET: "hay2010" })).toThrow(
      RuntimeConfigError
    )
  })

  it("fails closed on each individual missing credential or endpoint", () => {
    for (const [missing, expected] of [
      ["S3_ENDPOINT", "S3_ENDPOINT:missing"],
      ["S3_ACCESS_KEY_ID", "S3_ACCESS_KEY_ID:missing"],
      ["S3_SECRET_ACCESS_KEY", "S3_SECRET_ACCESS_KEY:missing"],
      ["S3_PUBLIC_URL", "S3_PUBLIC_URL:missing"],
    ] as const) {
      const env: Record<string, string | undefined> = { ...COMPLETE_R2 }
      env[missing] = " "
      expect(issueKeys(inspectRuntimeConfig(env)), missing).toEqual([expected])
    }
  })

  it("rejects a non-HTTP(S) S3_PUBLIC_URL", () => {
    for (const publicUrl of ["not a url", "ftp://media.hay2010.ma"]) {
      const inspection = inspectRuntimeConfig({
        ...COMPLETE_R2,
        S3_PUBLIC_URL: publicUrl,
      })
      expect(
        issueKeys(inspection),
        `S3_PUBLIC_URL=${JSON.stringify(publicUrl)}`
      ).toEqual(["S3_PUBLIC_URL:invalid_url"])
    }
  })

  it("maps a complete R2 configuration, trimming values and defaulting the region", () => {
    const config = readRuntimeConfig({
      ...COMPLETE_R2,
      S3_ENDPOINT: " https://account.r2.cloudflarestorage.com ",
      S3_ACCESS_KEY_ID: " access-key ",
      S3_SECRET_ACCESS_KEY: " secret-key ",
      S3_PUBLIC_URL: " https://media.hay2010.ma/// ",
      S3_REGION: "   ",
    })

    expect(config.storage).toEqual({
      enabled: true,
      bucket: "hay2010",
      endpoint: "https://account.r2.cloudflarestorage.com",
      region: "auto",
      accessKeyId: "access-key",
      secretAccessKey: "secret-key",
      publicUrl: "https://media.hay2010.ma",
    })
  })

  it("keeps an explicit S3_REGION and a public URL path", () => {
    const config = readRuntimeConfig({
      ...COMPLETE_R2,
      S3_REGION: " eu-west-1 ",
      S3_PUBLIC_URL: "https://cdn.example.test/media/",
    })

    expect(config.storage).toMatchObject({
      enabled: true,
      region: "eu-west-1",
      publicUrl: "https://cdn.example.test/media",
    })
  })
})

describe("diagnostics and operational safety", () => {
  it("collects every independent issue in a single pass", () => {
    const inspection = inspectRuntimeConfig({
      CONTENT_SOURCE: "cmss",
      DATABASE_URL: "sqlite://local.db",
      NEXT_PUBLIC_SERVER_URL: "not a url",
      S3_BUCKET: "hay2010",
    })

    expect(issueKeys(inspection)).toEqual([
      "CONTENT_SOURCE:invalid_enum",
      "DATABASE_URL:invalid_database_url",
      "NEXT_PUBLIC_SERVER_URL:invalid_url",
      "S3_ENDPOINT:missing",
      "S3_ACCESS_KEY_ID:missing",
      "S3_SECRET_ACCESS_KEY:missing",
      "S3_PUBLIC_URL:missing",
    ])
  })

  it("keeps staging, version and forms observable when configuration fails", () => {
    const inspection = inspectRuntimeConfig({
      CONTENT_SOURCE: "cms",
      SITE_ENV: "STAGING",
      APP_VERSION: " build-42 ",
      FORMS_ENABLED: "true",
    })

    expect(inspection.ok).toBe(false)
    expect(inspection.config).toBeNull()
    expect(inspection.isStaging).toBe(true)
    expect(inspection.siteEnv).toBe("staging")
    expect(inspection.appVersion).toBe("build-42")
    expect(inspection.forms).toEqual({ flagEnabled: true, enabled: false })
    expect(inspection.database).toEqual({ status: "invalid", url: null })
  })

  it("keeps a configured database observable when another variable fails", () => {
    const inspection = inspectRuntimeConfig({
      CONTENT_SOURCE: "cms",
      DATABASE_URL: "postgres://user:pass@db:5432/hay2010",
      PAYLOAD_SECRET: VALID_SECRET,
      NEXT_PUBLIC_SERVER_URL: "https://hay2010.ma",
      S3_BUCKET: "hay2010",
    })

    expect(inspection.ok).toBe(false)
    expect(inspection.config).toBeNull()
    expect(inspection.database).toEqual({
      status: "configured",
      url: "postgres://user:pass@db:5432/hay2010",
    })
  })

  it("never embeds raw values, credentials or hostnames in diagnostics", () => {
    const forbidden = [
      "db-password-value",
      "db.internal",
      "payload-secret-value",
      "server.internal",
      "s3.internal",
      "access-value",
      "s3-secret-value",
      "public.internal",
      "better-auth-secret-value",
      "google-client-secret-value",
    ]
    const env = {
      CONTENT_SOURCE: "cms",
      DATABASE_URL: "mysql://dbuser:db-password-value@db.internal:3306/hay2010",
      PAYLOAD_SECRET: "payload-secret-value-0123456789abcdef",
      BETTER_AUTH_SECRET: "better-auth-secret-value-0123456789abcdef",
      GOOGLE_CLIENT_ID: "google-client-id-value",
      GOOGLE_CLIENT_SECRET: "google-client-secret-value-0123456789",
      NEXT_PUBLIC_SERVER_URL: "ftp://server.internal",
      S3_BUCKET: "hay2010",
      S3_ENDPOINT: "https://s3.internal",
      S3_ACCESS_KEY_ID: "access-value",
      S3_SECRET_ACCESS_KEY: "s3-secret-value",
      S3_PUBLIC_URL: "ftp://public.internal",
    }

    const inspection = inspectRuntimeConfig(env)
    expect(issueKeys(inspection)).toEqual([
      "DATABASE_URL:invalid_database_url",
      "NEXT_PUBLIC_SERVER_URL:invalid_url",
      "S3_PUBLIC_URL:invalid_url",
    ])
    for (const issue of inspection.issues) {
      expect(issue.message).not.toBe("")
      for (const value of forbidden) {
        expect(issue.message).not.toContain(value)
      }
    }

    try {
      readRuntimeConfig(env)
      throw new Error("readRuntimeConfig should have thrown")
    } catch (error) {
      if (!(error instanceof RuntimeConfigError)) throw error
      expect(error.issues).toHaveLength(inspection.issues.length)
      for (const value of forbidden) {
        expect(error.message).not.toContain(value)
      }
    }
  })
})
