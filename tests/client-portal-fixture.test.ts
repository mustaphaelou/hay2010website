import { describe, expect, it } from "vitest"

import {
  ClientPortalConfigurationError,
  formatDossierUpdatedAt,
  getClientPortalSource,
} from "../lib/client-portal"
import { createFixtureClientPortalSource } from "../lib/client-portal/providers/fixture"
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
      clientPortal: { source: "fixture" as const, enabled: true },
    }
    expect(() => getClientPortalSource(craftedProdFixture)).toThrow(
      ClientPortalConfigurationError
    )

    const craftedOdoo = {
      ...disabledRuntime,
      clientPortal: { source: "odoo" as const, enabled: true },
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

  it("rejects fixture in production, odoo, and unknown values in Runtime Config", () => {
    expect(() =>
      readRuntimeConfig({
        CONTENT_SOURCE: "fixture",
        SITE_ENV: "production",
        CLIENT_PORTAL_SOURCE: "fixture",
      })
    ).toThrow(RuntimeConfigError)

    expect(() =>
      readRuntimeConfig({
        CONTENT_SOURCE: "fixture",
        SITE_ENV: "staging",
        CLIENT_PORTAL_SOURCE: "odoo",
      })
    ).toThrow(RuntimeConfigError)

    expect(() =>
      readRuntimeConfig({
        CONTENT_SOURCE: "fixture",
        SITE_ENV: "staging",
        CLIENT_PORTAL_SOURCE: "unknown",
      })
    ).toThrow(RuntimeConfigError)
  })

  it("formats dossier timestamps deterministically in French", () => {
    const formatted = formatDossierUpdatedAt("2026-12-18T14:30:00.000Z")
    expect(formatted).toContain("18")
    expect(formatted).toContain("2026")
  })
})
