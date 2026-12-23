import { describe, expect, it } from "vitest"

import {
  buildContentDispositionHeader,
  ClientPortalConfigurationError,
  formatDossierUpdatedAt,
  formatFileSize,
  formatMediaTypeLabel,
  getClientPortalSource,
  safeDownloadMediaType,
} from "../lib/client-portal"
import {
  createFixtureClientPortalSource,
  getFixtureClientPortalSource,
} from "../lib/client-portal/providers/fixture"
import { readRuntimeConfig, RuntimeConfigError } from "../lib/runtime-config"
import { runClientPortalSourceContract } from "./client-portal-source.contract"

runClientPortalSourceContract(
  "fixture",
  () => createFixtureClientPortalSource(),
  {
    orgA: "FIX-ORG-A",
    orgB: "FIX-ORG-B",
    emptyOrg: "FIX-ORG-EMPTY",
    unavailableOrg: "FIX-ORG-UNAVAILABLE",
    orgADossierWithDocsId: "dos-a-projet-bt",
    orgADossierWithoutDocsId: "dos-a-demande-eclairage",
    orgAUnsharedDocumentId: "doc-a-internal-note",
    orgARevokedDocumentId: "doc-a-revoked-draft",
    orgBDossierId: "dos-b-devis-froid",
    orgBSharedDocumentId: "doc-b-devis-pdf",
  }
)

describe("getClientPortalSource fail-closed selection (#183)", () => {
  it("refuses disabled, odoo, and fixture-in-production without falling back", () => {
    const disabledRuntime = readRuntimeConfig({
      CONTENT_SOURCE: "fixture",
      SITE_ENV: "staging",
      CLIENT_PORTAL_SOURCE: "disabled",
    })
    expect(() => getClientPortalSource(disabledRuntime)).toThrow(
      ClientPortalConfigurationError
    )

    // Defense in depth even if a crafted RuntimeConfig reaches the factory.
    const craftedProdFixture = {
      ...disabledRuntime,
      siteEnv: "production" as const,
      isStaging: false,
      clientPortal: { source: "fixture" as const, enabled: true, odoo: null },
    }
    expect(() => getClientPortalSource(craftedProdFixture)).toThrow(
      ClientPortalConfigurationError
    )

    const craftedOdoo = {
      ...disabledRuntime,
      clientPortal: { source: "odoo" as const, enabled: true, odoo: null },
    }
    expect(() => getClientPortalSource(craftedOdoo)).toThrow(
      ClientPortalConfigurationError
    )
  })

  it("returns the fixture source when CLIENT_PORTAL_SOURCE=fixture in staging", async () => {
    const stagingRuntime = readRuntimeConfig({
      CONTENT_SOURCE: "fixture",
      SITE_ENV: "staging",
      CLIENT_PORTAL_SOURCE: "fixture",
    })
    const source = getClientPortalSource(stagingRuntime)
    const dossiers = await source.listDossiers("FIX-ORG-A")
    expect(dossiers.length).toBeGreaterThan(0)
  })

  it("rejects fixture in production and unknown values, and disables odoo without its connection", () => {
    expect(() =>
      readRuntimeConfig({
        CONTENT_SOURCE: "fixture",
        SITE_ENV: "production",
        CLIENT_PORTAL_SOURCE: "fixture",
      })
    ).toThrow(RuntimeConfigError)

    const missingOdoo = readRuntimeConfig({
      CONTENT_SOURCE: "fixture",
      SITE_ENV: "staging",
      CLIENT_PORTAL_SOURCE: "odoo",
    })
    expect(missingOdoo.clientPortal).toEqual({
      source: "odoo",
      enabled: false,
      odoo: null,
    })
    expect(() => getClientPortalSource(missingOdoo)).toThrow(
      ClientPortalConfigurationError
    )

    expect(() =>
      readRuntimeConfig({
        CONTENT_SOURCE: "fixture",
        SITE_ENV: "staging",
        CLIENT_PORTAL_SOURCE: "unknown",
      })
    ).toThrow(RuntimeConfigError)
  })

  it("selects the Odoo source for a complete odoo runtime and never the fixture source", () => {
    const runtime = readRuntimeConfig({
      CONTENT_SOURCE: "fixture",
      SITE_ENV: "production",
      CLIENT_PORTAL_SOURCE: "odoo",
      ODOO_URL: "https://odoo.internal.example/",
      ODOO_DATABASE: "hay2010_portal",
      ODOO_API_KEY: "odoo-api-key-value-0123456789abcdef",
    })
    const source = getClientPortalSource(runtime)
    expect(source).not.toBe(getFixtureClientPortalSource())
    expect(Object.keys(source).sort()).toEqual([
      "getDossier",
      "listDossiers",
      "listSharedDocuments",
      "openSharedDocument",
    ])
  })

  it("formats dossier timestamps deterministically in French", () => {
    const formatted = formatDossierUpdatedAt("2026-12-18T14:30:00.000Z")
    expect(formatted).toContain("18")
    expect(formatted).toContain("2026")
  })
})

describe("shared document helpers (#184)", () => {
  it("formats file sizes in French SI units", () => {
    expect(formatFileSize(0)).toBe("0 o")
    expect(formatFileSize(-12)).toBe("0 o")
    expect(formatFileSize(Number.NaN)).toBe("0 o")
    expect(formatFileSize(850)).toBe("850 o")
    expect(formatFileSize(42_000)).toBe("42 ko")
    expect(formatFileSize(1_200_000)).toBe("1,2 Mo")
    expect(formatFileSize(2_500_000_000)).toBe("2,5 Go")
  })

  it("formats media types into clean French labels", () => {
    expect(formatMediaTypeLabel("application/pdf")).toBe("PDF")
    expect(formatMediaTypeLabel("text/plain; charset=utf-8")).toBe("Texte")
    expect(formatMediaTypeLabel("text/csv")).toBe("CSV")
    expect(formatMediaTypeLabel("image/png")).toBe("Image PNG")
    expect(
      formatMediaTypeLabel("application/x-custom-format; charset=utf-8")
    ).toBe("application/x-custom-format")
  })

  it("validates download Content-Type against a safe allowlist", () => {
    expect(safeDownloadMediaType("application/pdf")).toBe("application/pdf")
    expect(safeDownloadMediaType("APPLICATION/PDF; foo=bar")).toBe(
      "application/pdf"
    )
    expect(safeDownloadMediaType("text/plain; charset=utf-8")).toBe(
      "text/plain; charset=utf-8"
    )
    expect(safeDownloadMediaType("text/html")).toBe("application/octet-stream")
    expect(safeDownloadMediaType("image/svg+xml")).toBe(
      "application/octet-stream"
    )
    expect(safeDownloadMediaType("text/javascript\r\nX-Injected: 1")).toBe(
      "application/octet-stream"
    )
  })

  it("builds safe attachment Content-Disposition headers", () => {
    expect(buildContentDispositionHeader("cctp-projet-prj-2026-003.pdf")).toBe(
      'attachment; filename="cctp-projet-prj-2026-003.pdf"; filename*=UTF-8\'\'cctp-projet-prj-2026-003.pdf'
    )

    const injected = buildContentDispositionHeader(
      '../evil\\path/"quote"\r\nX-Evil: 1.pdf'
    )
    expect(injected.startsWith("attachment; ")).toBe(true)
    expect(injected).not.toContain("\r")
    expect(injected).not.toContain("\n")
    expect(injected).not.toContain("..")
    expect(injected).not.toContain("\\")
    expect(injected).not.toContain("/")

    const accented = buildContentDispositionHeader("résumé-été.pdf")
    expect(accented).toContain('filename="resume-ete.pdf"')
    expect(accented).toContain("filename*=UTF-8''r%C3%A9sum%C3%A9-%C3%A9t%C3%A9.pdf")

    expect(buildContentDispositionHeader("")).toBe(
      'attachment; filename="document"; filename*=UTF-8\'\'document'
    )

    // Non-BMP emoji straddling the 180 UTF-16 code unit boundary must never throw URIError.
    const emojiBoundary = `${"a".repeat(179)}😀.pdf`
    const emojiHeader = buildContentDispositionHeader(emojiBoundary)
    expect(emojiHeader.startsWith('attachment; filename="')).toBe(true)
    expect(emojiHeader).toContain("filename*=UTF-8''")
    expect(emojiHeader).toContain(encodeURIComponent("😀"))
  })
})
