import { describe, expect, it, vi } from "vitest"

import type { ClientContactSession } from "../lib/auth/client-policy"
import {
  createEspaceClientAccess,
  type EspaceClientRuntimeInspection,
} from "../lib/client-portal/access"
import {
  ClientPortalConfigurationError,
  ClientPortalUnavailableError,
} from "../lib/client-portal/errors"
import type {
  ClientPortalSource,
  DossierSummary,
} from "../lib/client-portal/types"
import { readRuntimeConfig } from "../lib/runtime-config"

const ENABLED_RUNTIME = readRuntimeConfig({
  CONTENT_SOURCE: "fixture",
  SITE_ENV: "staging",
  CLIENT_PORTAL_SOURCE: "fixture",
})
const DISABLED_RUNTIME = readRuntimeConfig({
  CONTENT_SOURCE: "fixture",
  SITE_ENV: "staging",
})

const ENABLED_INSPECTION: EspaceClientRuntimeInspection = {
  ok: true,
  config: ENABLED_RUNTIME,
}
const DISABLED_INSPECTION: EspaceClientRuntimeInspection = {
  ok: true,
  config: DISABLED_RUNTIME,
}
const INVALID_INSPECTION: EspaceClientRuntimeInspection = {
  ok: false,
  config: null,
}

const SESSION: ClientContactSession = {
  id: "contact-a",
  email: "contact-a@exemple.test",
  name: "Nadia Benali",
  organisationId: "org-a",
  organisationRef: "FIX-ORG-A",
  organisationLabel: "Société Exemple Alpha",
}

const DOSSIER: DossierSummary = {
  id: "dossier-1",
  kind: "project",
  reference: "PRJ-2026-003",
  title: "Renforcement de la distribution basse tension",
  status: { code: "in_progress", label: "En cours d’exécution" },
  updatedAt: "2026-12-18T15:10:00.000Z",
}

function createSource(
  overrides: Partial<ClientPortalSource> = {}
): ClientPortalSource {
  return {
    listDossiers: vi.fn(async () => [DOSSIER]),
    getDossier: vi.fn(async () => null),
    listSharedDocuments: vi.fn(async () => []),
    openSharedDocument: vi.fn(async () => null),
    ...overrides,
  }
}

async function authorised(portalSource: ClientPortalSource = createSource()) {
  const resolveSource = vi.fn(() => portalSource)
  const access = await createEspaceClientAccess({
    inspectRuntime: () => ENABLED_INSPECTION,
    resolveSession: async () => SESSION,
    resolveSource,
  })
  if (access.status !== "authorised") {
    throw new Error(`Expected authorised access, got ${access.status}`)
  }
  return {
    access,
    portal: access.portal,
    session: access.session,
    portalSource,
    resolveSource,
  }
}

describe("createEspaceClientAccess — access gate", () => {
  it("returns disabled for an invalid runtime inspection without resolving a session or source", async () => {
    const resolveSession = vi.fn(async () => SESSION)
    const resolveSource = vi.fn(() => createSource())

    const access = await createEspaceClientAccess({
      inspectRuntime: () => INVALID_INSPECTION,
      resolveSession,
      resolveSource,
    })

    expect(access).toEqual({ status: "disabled" })
    expect(resolveSession).not.toHaveBeenCalled()
    expect(resolveSource).not.toHaveBeenCalled()
  })

  it("returns disabled when the portal is not enabled", async () => {
    const resolveSession = vi.fn(async () => SESSION)
    const resolveSource = vi.fn(() => createSource())

    const access = await createEspaceClientAccess({
      inspectRuntime: () => DISABLED_INSPECTION,
      resolveSession,
      resolveSource,
    })

    expect(access).toEqual({ status: "disabled" })
    expect(resolveSession).not.toHaveBeenCalled()
    expect(resolveSource).not.toHaveBeenCalled()
  })

  it("returns anonymous for no Contact client session and forwards request headers", async () => {
    const requestHeaders = new Headers({
      cookie: "hay2010-client.session_token=stub",
    })
    const resolveSession = vi.fn(async () => null)
    const resolveSource = vi.fn(() => createSource())

    const access = await createEspaceClientAccess(
      {
        inspectRuntime: () => ENABLED_INSPECTION,
        resolveSession,
        resolveSource,
      },
      requestHeaders
    )

    expect(access).toEqual({ status: "anonymous" })
    expect(resolveSession).toHaveBeenCalledWith(requestHeaders)
    expect(resolveSource).not.toHaveBeenCalled()
  })

  it("returns an authorised portal with the active session and lazy source selection", async () => {
    const portalSource = createSource()
    const resolveSource = vi.fn(() => portalSource)

    const access = await createEspaceClientAccess({
      inspectRuntime: () => ENABLED_INSPECTION,
      resolveSession: async () => SESSION,
      resolveSource,
    })

    expect(access.status).toBe("authorised")
    if (access.status !== "authorised") return
    expect(access.session).toEqual(SESSION)
    expect(resolveSource).not.toHaveBeenCalled()

    expect(await access.portal.listDossiers()).toEqual({
      status: "ok",
      value: [DOSSIER],
    })
    expect(resolveSource).toHaveBeenCalledWith(ENABLED_RUNTIME)
    expect(portalSource.listDossiers).toHaveBeenCalledWith(
      SESSION.organisationRef
    )
  })
})

describe("createEspaceClientAccess — listDossiers", () => {
  it("returns ok for populated and empty lists", async () => {
    for (const dossiers of [[DOSSIER], []]) {
      const portalSource = createSource({
        listDossiers: vi.fn(async () => dossiers),
      })
      const { portal, session } = await authorised(portalSource)

      expect(await portal.listDossiers()).toEqual({
        status: "ok",
        value: dossiers,
      })
      expect(portalSource.listDossiers).toHaveBeenCalledWith(
        session.organisationRef
      )
    }
  })

  it("maps expected source failures from listing to unavailable", async () => {
    for (const failure of [
      new ClientPortalUnavailableError(),
      new ClientPortalConfigurationError(),
    ]) {
      const portalSource = createSource({
        listDossiers: vi.fn(async () => {
          throw failure
        }),
      })
      const { portal } = await authorised(portalSource)

      expect(await portal.listDossiers()).toEqual({ status: "unavailable" })
    }
  })

  it("maps expected source-selection failures to unavailable", async () => {
    for (const failure of [
      new ClientPortalUnavailableError(),
      new ClientPortalConfigurationError(),
    ]) {
      const portalSource = createSource()
      const resolveSource = vi.fn(() => {
        throw failure
      })
      const access = await createEspaceClientAccess({
        inspectRuntime: () => ENABLED_INSPECTION,
        resolveSession: async () => SESSION,
        resolveSource,
      })
      if (access.status !== "authorised") {
        throw new Error("Expected authorised access")
      }

      expect(await access.portal.listDossiers()).toEqual({
        status: "unavailable",
      })
      expect(portalSource.listDossiers).not.toHaveBeenCalled()
    }
  })

  it("propagates unexpected listing and source-selection failures", async () => {
    const listingFailure = new Error("unexpected upstream failure")
    const listingSource = createSource({
      listDossiers: vi.fn(async () => {
        throw listingFailure
      }),
    })
    const first = await authorised(listingSource)
    await expect(first.portal.listDossiers()).rejects.toBe(listingFailure)

    const selectionFailure = new Error("unexpected selection failure")
    const access = await createEspaceClientAccess({
      inspectRuntime: () => ENABLED_INSPECTION,
      resolveSession: async () => SESSION,
      resolveSource: () => {
        throw selectionFailure
      },
    })
    if (access.status !== "authorised") {
      throw new Error("Expected authorised access")
    }
    await expect(access.portal.listDossiers()).rejects.toBe(selectionFailure)
  })
})
