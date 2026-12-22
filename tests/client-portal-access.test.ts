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
  DossierDetail,
  DossierSummary,
  SharedDocumentDownload,
  SharedDocumentMeta,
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

const DOSSIER_DETAIL: DossierDetail = {
  ...DOSSIER,
  summary: "Résumé du dossier de test.",
  details: [{ label: "Localisation", value: "Rabat" }],
}

const SHARED_DOCUMENT: SharedDocumentMeta = {
  id: "doc-a-cctp",
  filename: "cctp-projet-prj-2026-003.pdf",
  mediaType: "application/pdf",
  sizeBytes: 2048,
  sharedAt: "2026-12-18T15:10:00.000Z",
}

function createDownload(): SharedDocumentDownload {
  return {
    meta: SHARED_DOCUMENT,
    stream: new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("shared-document"))
        controller.close()
      },
    }),
  }
}

function createSource(
  overrides: Partial<ClientPortalSource> = {}
): ClientPortalSource {
  return {
    listDossiers: vi.fn(async () => [DOSSIER]),
    getDossier: vi.fn(async () => DOSSIER_DETAIL),
    listSharedDocuments: vi.fn(async () => [SHARED_DOCUMENT]),
    openSharedDocument: vi.fn(async () => createDownload()),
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

describe("createEspaceClientAccess — getDossier", () => {
  it("returns the dossier and its Documents partagés bound to the session organisation", async () => {
    const portalSource = createSource()
    const { portal, session } = await authorised(portalSource)

    expect(await portal.getDossier(DOSSIER.id)).toEqual({
      status: "ok",
      dossier: DOSSIER_DETAIL,
      documents: { status: "ok", documents: [SHARED_DOCUMENT] },
    })
    expect(portalSource.getDossier).toHaveBeenCalledWith(
      session.organisationRef,
      DOSSIER.id
    )
    expect(portalSource.listSharedDocuments).toHaveBeenCalledWith(
      session.organisationRef,
      DOSSIER.id
    )
  })

  it("returns ok with an empty Documents partagés list", async () => {
    const portalSource = createSource({
      listSharedDocuments: vi.fn(async () => []),
    })
    const { portal } = await authorised(portalSource)

    expect(await portal.getDossier(DOSSIER.id)).toEqual({
      status: "ok",
      dossier: DOSSIER_DETAIL,
      documents: { status: "ok", documents: [] },
    })
  })

  it("returns not-found for malformed identifiers before selecting a source", async () => {
    for (const identifier of ["", "bad..id", "../secret", "dossier/secret"]) {
      const portalSource = createSource()
      const { portal, resolveSource } = await authorised(portalSource)

      expect(await portal.getDossier(identifier)).toEqual({
        status: "not-found",
      })
      expect(resolveSource).not.toHaveBeenCalled()
      expect(portalSource.getDossier).not.toHaveBeenCalled()
      expect(portalSource.listSharedDocuments).not.toHaveBeenCalled()
    }
  })

  it("returns not-found when the source does not return the dossier", async () => {
    const portalSource = createSource({
      getDossier: vi.fn(async () => null),
    })
    const { portal } = await authorised(portalSource)

    expect(await portal.getDossier(DOSSIER.id)).toEqual({
      status: "not-found",
    })
    expect(portalSource.listSharedDocuments).not.toHaveBeenCalled()
  })

  it("returns not-found when the Documents partagés listing is null", async () => {
    const portalSource = createSource({
      listSharedDocuments: vi.fn(async () => null),
    })
    const { portal } = await authorised(portalSource)

    expect(await portal.getDossier(DOSSIER.id)).toEqual({
      status: "not-found",
    })
  })

  it("maps expected source-selection failures to unavailable without reading", async () => {
    for (const failure of [
      new ClientPortalUnavailableError(),
      new ClientPortalConfigurationError(),
    ]) {
      const portalSource = createSource()
      const access = await createEspaceClientAccess({
        inspectRuntime: () => ENABLED_INSPECTION,
        resolveSession: async () => SESSION,
        resolveSource: () => {
          throw failure
        },
      })
      if (access.status !== "authorised") {
        throw new Error("Expected authorised access")
      }

      expect(await access.portal.getDossier(DOSSIER.id)).toEqual({
        status: "unavailable",
      })
      expect(portalSource.getDossier).not.toHaveBeenCalled()
      expect(portalSource.listSharedDocuments).not.toHaveBeenCalled()
    }
  })

  it("maps expected dossier failures to unavailable without reading documents", async () => {
    for (const failure of [
      new ClientPortalUnavailableError(),
      new ClientPortalConfigurationError(),
    ]) {
      const portalSource = createSource({
        getDossier: vi.fn(async () => {
          throw failure
        }),
      })
      const { portal } = await authorised(portalSource)

      expect(await portal.getDossier(DOSSIER.id)).toEqual({
        status: "unavailable",
      })
      expect(portalSource.listSharedDocuments).not.toHaveBeenCalled()
    }
  })

  it("keeps the dossier with an unavailable documents sub-result", async () => {
    for (const failure of [
      new ClientPortalUnavailableError(),
      new ClientPortalConfigurationError(),
    ]) {
      const portalSource = createSource({
        listSharedDocuments: vi.fn(async () => {
          throw failure
        }),
      })
      const { portal } = await authorised(portalSource)

      expect(await portal.getDossier(DOSSIER.id)).toEqual({
        status: "ok",
        dossier: DOSSIER_DETAIL,
        documents: { status: "unavailable" },
      })
    }
  })

  it("propagates unexpected source-selection failures", async () => {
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

    await expect(access.portal.getDossier(DOSSIER.id)).rejects.toBe(
      selectionFailure
    )
  })

  it("propagates unexpected dossier and Documents partagés failures", async () => {
    const dossierFailure = new Error("unexpected dossier failure")
    const withDossierFailure = createSource({
      getDossier: vi.fn(async () => {
        throw dossierFailure
      }),
    })
    const first = await authorised(withDossierFailure)
    await expect(first.portal.getDossier(DOSSIER.id)).rejects.toBe(
      dossierFailure
    )

    const documentsFailure = new Error("unexpected documents failure")
    const withDocumentsFailure = createSource({
      listSharedDocuments: vi.fn(async () => {
        throw documentsFailure
      }),
    })
    const second = await authorised(withDocumentsFailure)
    await expect(second.portal.getDossier(DOSSIER.id)).rejects.toBe(
      documentsFailure
    )
  })
})

describe("createEspaceClientAccess — openSharedDocument", () => {
  it("returns not-found for malformed dossier or document identifiers without selecting a source", async () => {
    for (const [dossierId, documentId] of [
      ["bad..id", SHARED_DOCUMENT.id],
      [DOSSIER.id, "bad..id"],
      ["", SHARED_DOCUMENT.id],
      [DOSSIER.id, ""],
      ["../secret", SHARED_DOCUMENT.id],
      [DOSSIER.id, "dossier/secret"],
    ]) {
      const portalSource = createSource()
      const { portal, resolveSource } = await authorised(portalSource)

      expect(await portal.openSharedDocument(dossierId, documentId)).toEqual({
        status: "not-found",
      })
      expect(resolveSource).not.toHaveBeenCalled()
      expect(portalSource.openSharedDocument).not.toHaveBeenCalled()
    }
  })

  it("returns the Organisation-bound download", async () => {
    const download = createDownload()
    const portalSource = createSource({
      openSharedDocument: vi.fn(async () => download),
    })
    const { portal, session } = await authorised(portalSource)

    const outcome = await portal.openSharedDocument(
      DOSSIER.id,
      SHARED_DOCUMENT.id
    )
    expect(outcome).toEqual({ status: "ok", value: download })
    expect(portalSource.openSharedDocument).toHaveBeenCalledWith(
      session.organisationRef,
      DOSSIER.id,
      SHARED_DOCUMENT.id
    )
  })

  it("returns not-found when the source returns no download", async () => {
    const portalSource = createSource({
      openSharedDocument: vi.fn(async () => null),
    })
    const { portal } = await authorised(portalSource)

    expect(
      await portal.openSharedDocument(DOSSIER.id, SHARED_DOCUMENT.id)
    ).toEqual({ status: "not-found" })
  })

  it("maps expected source failures to unavailable", async () => {
    for (const failure of [
      new ClientPortalUnavailableError(),
      new ClientPortalConfigurationError(),
    ]) {
      const portalSource = createSource({
        openSharedDocument: vi.fn(async () => {
          throw failure
        }),
      })
      const { portal } = await authorised(portalSource)

      expect(
        await portal.openSharedDocument(DOSSIER.id, SHARED_DOCUMENT.id)
      ).toEqual({ status: "unavailable" })
    }
  })

  it("maps expected source-selection failures to unavailable without reading", async () => {
    for (const failure of [
      new ClientPortalUnavailableError(),
      new ClientPortalConfigurationError(),
    ]) {
      const portalSource = createSource()
      const access = await createEspaceClientAccess({
        inspectRuntime: () => ENABLED_INSPECTION,
        resolveSession: async () => SESSION,
        resolveSource: () => {
          throw failure
        },
      })
      if (access.status !== "authorised") {
        throw new Error("Expected authorised access")
      }

      expect(
        await access.portal.openSharedDocument(DOSSIER.id, SHARED_DOCUMENT.id)
      ).toEqual({ status: "unavailable" })
      expect(portalSource.openSharedDocument).not.toHaveBeenCalled()
    }
  })

  it("propagates unexpected source and source-selection failures", async () => {
    const failure = new Error("unexpected download failure")
    const portalSource = createSource({
      openSharedDocument: vi.fn(async () => {
        throw failure
      }),
    })
    const { portal } = await authorised(portalSource)

    await expect(
      portal.openSharedDocument(DOSSIER.id, SHARED_DOCUMENT.id)
    ).rejects.toBe(failure)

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

    await expect(
      access.portal.openSharedDocument(DOSSIER.id, SHARED_DOCUMENT.id)
    ).rejects.toBe(selectionFailure)
  })
})
