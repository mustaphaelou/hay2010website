import { afterAll, beforeAll, describe, expect, it } from "vitest"

import {
  ClientPortalConfigurationError,
  getClientPortalSource,
} from "../lib/client-portal"
import { ClientPortalUnavailableError } from "../lib/client-portal/errors"
import { createOdooClientPortalSource } from "../lib/client-portal/providers/odoo"
import { readRuntimeConfig } from "../lib/runtime-config"
import { PDF_101, PLAN_101 } from "../scripts/odoo-test-fixtures.mjs"
import {
  readStreamBytes,
  runClientPortalSourceContract,
} from "./client-portal-source.contract"
import {
  startOdooTestServer,
  type OdooTestServerHandle,
} from "./odoo-test-server"

const ORG_A = "FIX-ORG-A"
const ORG_B = "FIX-ORG-B"
const EMPTY_ORG = "FIX-ORG-EMPTY"
const UNAVAILABLE_ORG = "FIX-ORG-UNAVAILABLE"

let server!: OdooTestServerHandle

beforeAll(async () => {
  server = await startOdooTestServer()
}, 30_000)

afterAll(async () => {
  await server?.stop()
})

function createSource(): ReturnType<typeof createOdooClientPortalSource> {
  return createOdooClientPortalSource({
    url: server.url,
    database: server.database,
    apiKey: server.apiKey,
  })
}

runClientPortalSourceContract("odoo JSON-2", createSource, {
  orgA: ORG_A,
  orgB: ORG_B,
  emptyOrg: EMPTY_ORG,
  unavailableOrg: UNAVAILABLE_ORG,
  orgADossierWithDocsId: "101",
  orgADossierWithoutDocsId: "102",
  orgAUnsharedDocumentId: "9003",
  orgARevokedDocumentId: "9004",
  orgBDossierId: "201",
  orgBSharedDocumentId: "9101",
})

describe("Odoo JSON-2 provider mapping and fail-closed behaviour (#185)", () => {
  it("maps the Odoo dossier projection, sorts by updatedAt descending and converts naive UTC to ISO-8601 Z", async () => {
    const source = createSource()
    const dossiers = await source.listDossiers(ORG_A)
    expect(dossiers.map((dossier) => dossier.id)).toEqual(["101", "103", "102"])
    expect(dossiers[0]).toEqual({
      id: "101",
      kind: "project",
      reference: "ODOO-PRJ-101",
      title: "Projet Odoo - Renforcement de la distribution basse tension",
      status: { code: "in_progress", label: "En cours d’exécution" },
      updatedAt: "2026-12-18T14:30:00.000Z",
    })

    const detail = await source.getDossier(ORG_A, "101")
    expect(detail).toEqual({
      ...dossiers[0],
      summary:
        "Projet Odoo de réorganisation des tableaux divisionnaires du Bâtiment Nord.",
      details: [
        { label: "Site", value: "Bâtiment Nord — Rabat" },
        { label: "Lot", value: "Électricité & réseaux" },
        { label: "Suivi", value: "Consultation seule" },
      ],
    })
  })

  it("maps shared Odoo document metadata, sorted by sharedAt descending, and streams exact bytes", async () => {
    const source = createSource()
    const docs = await source.listSharedDocuments(ORG_A, "101")
    expect(docs).toEqual([
      {
        id: "9001",
        filename: "cahier-des-charges-prj-101.pdf",
        mediaType: "application/pdf",
        sizeBytes: Buffer.byteLength(PDF_101, "utf8"),
        sharedAt: "2026-12-18T15:10:00.000Z",
      },
      {
        id: "9002",
        filename: "planning-intervention-prj-101.txt",
        mediaType: "text/plain; charset=utf-8",
        sizeBytes: Buffer.byteLength(PLAN_101, "utf8"),
        sharedAt: "2026-12-17T11:00:00.000Z",
      },
    ])

    const opened = await source.openSharedDocument(ORG_A, "101", "9001")
    expect(opened?.meta).toEqual(docs?.[0])
    const bytes = await readStreamBytes(opened!.stream)
    expect(new TextDecoder().decode(bytes)).toBe(PDF_101)
    expect(bytes.byteLength).toBe(docs?.[0]?.sizeBytes)

    const textDoc = await source.openSharedDocument(ORG_A, "101", "9002")
    const textBytes = await readStreamBytes(textDoc!.stream)
    expect(new TextDecoder().decode(textBytes)).toBe(PLAN_101)
  })

  it("rejects malformed identifiers before any RPC", async () => {
    const source = createSource()
    await server.reset()
    for (const bad of ["abc", "0", "00101", "-1", "1.5", "9e3", "101x"]) {
      expect(await source.getDossier(ORG_A, bad), `dossier ${bad}`).toBeNull()
      expect(
        await source.listSharedDocuments(ORG_A, bad),
        `dossier ${bad}`
      ).toBeNull()
      expect(
        await source.openSharedDocument(ORG_A, bad, "9001"),
        `dossier ${bad}`
      ).toBeNull()
      expect(
        await source.openSharedDocument(ORG_A, "101", bad),
        `document ${bad}`
      ).toBeNull()
    }
    expect(await source.listDossiers("   ")).toEqual([])
    expect(await source.getDossier("   ", "101")).toBeNull()
    expect(await source.listSharedDocuments("   ", "101")).toBeNull()
    expect(await source.openSharedDocument("   ", "101", "9001")).toBeNull()
    expect(await server.requests()).toEqual([])
  })

  it("the loopback fake validates the bearer key, database header, JSON content type and User-Agent", async () => {
    const baseHeaders = {
      Authorization: `bearer ${server.apiKey}`,
      "X-Odoo-Database": server.database,
      "Content-Type": "application/json; charset=utf-8",
      "User-Agent": "HAY2010-Website",
    }
    const post = (overrides: Record<string, string> = {}) =>
      fetch(`${server.url}/json/2/hay2010.dossier/search_read`, {
        method: "POST",
        headers: { ...baseHeaders, ...overrides },
        body: JSON.stringify({
          domain: [["organisation_ref", "=", ORG_A]],
          fields: ["id"],
        }),
      })

    expect((await post()).status).toBe(200)
    expect(
      (await post({ Authorization: `Bearer ${server.apiKey}` })).status
    ).toBe(200)
    expect((await post({ Authorization: "bearer wrong-key" })).status).toBe(401)
    expect(
      (await post({ Authorization: `bearer  ${server.apiKey}` })).status
    ).toBe(401)
    expect(
      (await post({ Authorization: `bearer\t${server.apiKey}` })).status
    ).toBe(401)
    expect((await post({ Authorization: server.apiKey })).status).toBe(401)
    expect((await post({ "X-Odoo-Database": "wrong_db" })).status).toBe(401)
    expect((await post({ "Content-Type": "text/plain" })).status).toBe(400)
    expect((await post({ "User-Agent": "some-other-client" })).status).toBe(400)
  })

  it("answers domain and malformed-route failures with static error messages", async () => {
    const headers = {
      Authorization: `bearer ${server.apiKey}`,
      "X-Odoo-Database": server.database,
      "Content-Type": "application/json; charset=utf-8",
      "User-Agent": "HAY2010-Website",
    }
    const rejectedDomain = await fetch(
      `${server.url}/json/2/hay2010.dossier/search_read`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          domain: [["organisation_ref", "ilike", ORG_A]],
          fields: ["id"],
        }),
      }
    )
    expect(rejectedDomain.status).toBe(400)
    expect(await rejectedDomain.json()).toEqual({
      name: "odoo.http.BadRequest",
      message: "invalid request",
      arguments: [],
      context: {},
    })

    const malformedRoute = await fetch(
      `${server.url}/json/2/%E0%A4%A/search_read`,
      { method: "POST", headers, body: "{}" }
    )
    expect(malformedRoute.status).toBe(500)
    expect(await malformedRoute.json()).toEqual({
      name: "odoo.exceptions.UserError",
      message: "internal test server error",
      arguments: [],
      context: {},
    })
  })

  it("maps HTTP errors, malformed payloads and bad credentials to a static ClientPortalUnavailableError", async () => {
    const source = createSource()
    const secretMessages = [server.apiKey, server.database, server.url]

    await server.failNext(1)
    const httpError = await source.listDossiers(ORG_A).then(
      () => null,
      (error: unknown) => error
    )
    expect(httpError).toBeInstanceOf(ClientPortalUnavailableError)
    expect((httpError as Error).message).toBe(
      "Le service de suivi des dossiers est temporairement indisponible."
    )

    await server.enqueueResponse({ status: 200, raw: "not-json" })
    await expect(source.listDossiers(ORG_A)).rejects.toBeInstanceOf(
      ClientPortalUnavailableError
    )

    await server.enqueueResponse({ status: 200, json: { unexpected: true } })
    await expect(source.listDossiers(ORG_A)).rejects.toBeInstanceOf(
      ClientPortalUnavailableError
    )

    await server.enqueueResponse({ status: 200, json: [] })
    await expect(source.listDossiers(ORG_A)).resolves.toEqual([])

    const wrongKey = createOdooClientPortalSource({
      url: server.url,
      database: server.database,
      apiKey: "wrong-api-key-value",
    })
    const authError = await wrongKey.listDossiers(ORG_A).then(
      () => null,
      (error: unknown) => error
    )
    expect(authError).toBeInstanceOf(ClientPortalUnavailableError)
    for (const secret of secretMessages) {
      expect(String(authError)).not.toContain(secret)
      expect((authError as Error).message).not.toContain(secret)
    }
  })

  it("rejects an attachment whose decoded bytes do not match size_bytes", async () => {
    const source = createSource()
    await server.corruptNextAttachment()
    await expect(
      source.openSharedDocument(ORG_A, "101", "9001")
    ).rejects.toBeInstanceOf(ClientPortalUnavailableError)
  })

  it("rejects a dossier row whose returned id differs from the requested id (exact-ID re-authorisation)", async () => {
    const source = createSource()
    try {
      await server.reset()
      await server.misreportNextDossierId()
      expect(await source.getDossier(ORG_A, "101")).toBeNull()
      expect(await server.requests()).toEqual([
        expect.objectContaining({
          model: "hay2010.dossier",
          method: "search_read",
        }),
      ])

      await server.reset()
      await server.misreportNextDossierId()
      expect(await source.listSharedDocuments(ORG_A, "101")).toBeNull()
      expect(await server.requests()).toEqual([
        expect.objectContaining({
          model: "hay2010.dossier",
          method: "search_read",
        }),
      ])

      await server.reset()
      await server.misreportNextDossierId()
      expect(await source.openSharedDocument(ORG_A, "101", "9001")).toBeNull()
      expect(await server.requests()).toEqual([
        expect.objectContaining({
          model: "hay2010.dossier",
          method: "search_read",
        }),
      ])
    } finally {
      await server.reset()
    }
  })

  it("treats a malformed dossier id in the upstream payload as unavailable", async () => {
    const source = createSource()
    try {
      await server.reset()
      await server.enqueueResponse({
        status: 200,
        json: [{ id: "not-an-integer", organisation_ref: ORG_A }],
      })
      await expect(source.getDossier(ORG_A, "101")).rejects.toBeInstanceOf(
        ClientPortalUnavailableError
      )
    } finally {
      await server.reset()
    }
  })

  it("resolves the configured Odoo source from Runtime Config and fails closed when its connection is absent", async () => {
    const runtime = readRuntimeConfig({
      CONTENT_SOURCE: "fixture",
      SITE_ENV: "production",
      CLIENT_PORTAL_SOURCE: "odoo",
      ODOO_URL: `${server.url}/`,
      ODOO_DATABASE: server.database,
      ODOO_API_KEY: server.apiKey,
    })
    expect(runtime.clientPortal.odoo).toEqual({
      url: server.url,
      database: server.database,
      apiKey: server.apiKey,
    })
    const source = getClientPortalSource(runtime)
    expect((await source.listDossiers(ORG_A)).length).toBe(3)

    expect(() =>
      getClientPortalSource({
        ...runtime,
        clientPortal: { source: "odoo", enabled: true, odoo: null },
      })
    ).toThrow(ClientPortalConfigurationError)
  })
})
