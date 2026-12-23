import { describe, expect, it } from "vitest"

import { ClientPortalUnavailableError } from "../lib/client-portal/errors"
import type {
  ClientPortalSource,
  DossierKind,
} from "../lib/client-portal/types"

export interface ClientPortalContractFixture {
  readonly orgA: string
  readonly orgB: string
  readonly emptyOrg: string
  readonly unavailableOrg: string
  /** Known Org A dossier with at least one shared document and one unshared document. */
  readonly orgADossierWithDocsId: string
  /** Known Org A dossier with zero shared documents. */
  readonly orgADossierWithoutDocsId: string
  /** Internal unshared document ID attached to `orgADossierWithDocsId` (must never be exposed). */
  readonly orgAUnsharedDocumentId: string
  /** Previously shared document ID whose access was revoked (must never be exposed). */
  readonly orgARevokedDocumentId: string
  /** Known Org B dossier ID (must never leak to Org A). */
  readonly orgBDossierId: string
  /** Known shared document ID attached to `orgBDossierId` (must never leak to Org A). */
  readonly orgBSharedDocumentId: string
}

const READ_METHODS = [
  "listDossiers",
  "getDossier",
  "listSharedDocuments",
  "openSharedDocument",
] as const

const MALFORMED_IDS = [
  "",
  "   ",
  "../dos-a-1",
  "dos-a-1/secret",
  "dos-a-1\\secret",
  "dos%2Fa-1",
  "dos\0a",
  ".".repeat(200),
] as const

export async function readStreamBytes(
  stream: ReadableStream<Uint8Array>
): Promise<Uint8Array> {
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (value) {
        chunks.push(value)
        total += value.byteLength
      }
    }
  } finally {
    reader.releaseLock()
  }
  const combined = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    combined.set(chunk, offset)
    offset += chunk.byteLength
  }
  return combined
}

/**
 * Shared behavioral contract suite for every `ClientPortalSource` adapter
 * (#183, #185, ADR-0011).
 */
export function runClientPortalSourceContract(
  name: string,
  createSource: () => ClientPortalSource | Promise<ClientPortalSource>,
  fixture: ClientPortalContractFixture
): void {
  describe(`ClientPortalSource contract: ${name}`, () => {
    it("exposes strictly read-only operations", async () => {
      const source = await createSource()
      for (const method of READ_METHODS) {
        expect(typeof source[method], `${method} must be a function`).toBe(
          "function"
        )
      }
      const forbiddenWrite =
        /^(create|update|delete|remove|upsert|write|save|upload|post|put|patch|accept|sign|send)/i
      const keys = Object.keys(source).filter((key) => forbiddenWrite.test(key))
      expect(keys, "no write method may exist on ClientPortalSource").toEqual(
        []
      )
    })

    it("lists Org A dossiers across all 3 kinds sorted by updatedAt descending", async () => {
      const source = await createSource()
      const dossiers = await source.listDossiers(fixture.orgA)
      expect(dossiers.length).toBeGreaterThanOrEqual(3)

      const kinds = new Set<DossierKind>(dossiers.map((item) => item.kind))
      expect(kinds).toEqual(
        new Set<DossierKind>(["request", "quote", "project"])
      )

      const ids = dossiers.map((item) => item.id)
      expect(ids).toContain(fixture.orgADossierWithDocsId)
      expect(ids).toContain(fixture.orgADossierWithoutDocsId)
      expect(ids).not.toContain(fixture.orgBDossierId)

      for (let i = 0; i < dossiers.length; i += 1) {
        const current = dossiers[i]
        expect(current.id.length).toBeGreaterThan(0)
        expect(current.reference.length).toBeGreaterThan(0)
        expect(current.title.length).toBeGreaterThan(0)
        expect(current.status.code.length).toBeGreaterThan(0)
        expect(current.status.label.length).toBeGreaterThan(0)
        const ts = Date.parse(current.updatedAt)
        expect(
          Number.isNaN(ts),
          `invalid updatedAt: ${current.updatedAt}`
        ).toBe(false)
        if (i > 0) {
          const prevTs = Date.parse(dossiers[i - 1].updatedAt)
          expect(
            prevTs >= ts,
            `dossiers must be sorted by updatedAt descending (${dossiers[i - 1].id} before ${current.id})`
          ).toBe(true)
        }
      }
    })

    it("scopes dossier lists strictly per organisation", async () => {
      const source = await createSource()
      const [orgADossiers, orgBDossiers] = await Promise.all([
        source.listDossiers(fixture.orgA),
        source.listDossiers(fixture.orgB),
      ])
      const orgAIds = new Set(orgADossiers.map((item) => item.id))
      const orgBIds = new Set(orgBDossiers.map((item) => item.id))

      expect(orgBIds.has(fixture.orgBDossierId)).toBe(true)
      for (const id of orgBIds) {
        expect(orgAIds.has(id), `Org B dossier ${id} leaked to Org A`).toBe(
          false
        )
      }
      for (const id of orgAIds) {
        expect(orgBIds.has(id), `Org A dossier ${id} leaked to Org B`).toBe(
          false
        )
      }
    })

    it("returns an empty array for an organisation with no dossiers", async () => {
      const source = await createSource()
      const dossiers = await source.listDossiers(fixture.emptyOrg)
      expect(dossiers).toEqual([])
    })

    it("returns dossier details for the authorised organisation only", async () => {
      const source = await createSource()
      const detail = await source.getDossier(
        fixture.orgA,
        fixture.orgADossierWithDocsId
      )
      expect(detail).not.toBeNull()
      expect(detail?.id).toBe(fixture.orgADossierWithDocsId)
      expect(detail?.reference.length).toBeGreaterThan(0)
      expect(detail?.title.length).toBeGreaterThan(0)
      expect(detail?.summary.length).toBeGreaterThan(0)
      expect(Array.isArray(detail?.details)).toBe(true)
      expect(detail?.details.length).toBeGreaterThan(0)

      // Symmetric cross-org isolation
      expect(
        await source.getDossier(fixture.orgA, fixture.orgBDossierId)
      ).toBeNull()
      expect(
        await source.getDossier(fixture.orgB, fixture.orgADossierWithDocsId)
      ).toBeNull()
      expect(
        await source.getDossier(fixture.emptyOrg, fixture.orgADossierWithDocsId)
      ).toBeNull()
    })

    it("returns null for unknown and malformed dossier identifiers", async () => {
      const source = await createSource()
      expect(
        await source.getDossier(fixture.orgA, "does-not-exist-999")
      ).toBeNull()
      for (const badId of MALFORMED_IDS) {
        expect(
          await source.getDossier(fixture.orgA, badId),
          `malformed dossier ID ${JSON.stringify(badId)} must return null`
        ).toBeNull()
      }
    })

    it("lists only shared documents, distinguishes empty from missing, and hides unshared files", async () => {
      const source = await createSource()
      const docs = await source.listSharedDocuments(
        fixture.orgA,
        fixture.orgADossierWithDocsId
      )
      expect(docs).not.toBeNull()
      expect(docs!.length).toBeGreaterThan(0)
      for (const doc of docs!) {
        expect(doc.id).not.toBe(fixture.orgAUnsharedDocumentId)
        expect(doc.id).not.toBe(fixture.orgARevokedDocumentId)
        expect(doc.id).not.toBe(fixture.orgBSharedDocumentId)
        expect(doc.filename.length).toBeGreaterThan(0)
        expect(doc.mediaType.length).toBeGreaterThan(0)
        expect(doc.sizeBytes).toBeGreaterThan(0)
        expect(Number.isNaN(Date.parse(doc.sharedAt))).toBe(false)
      }

      // Dossier with zero shared documents -> [] (distinct from null)
      const emptyDocs = await source.listSharedDocuments(
        fixture.orgA,
        fixture.orgADossierWithoutDocsId
      )
      expect(emptyDocs).toEqual([])

      // Foreign, unknown, and malformed dossier IDs -> null
      expect(
        await source.listSharedDocuments(fixture.orgA, fixture.orgBDossierId)
      ).toBeNull()
      expect(
        await source.listSharedDocuments(fixture.orgA, "missing-dossier")
      ).toBeNull()
      for (const badId of MALFORMED_IDS) {
        expect(
          await source.listSharedDocuments(fixture.orgA, badId),
          `malformed dossier ID ${JSON.stringify(badId)} must return null`
        ).toBeNull()
      }
    })

    it("streams an authorised shared document and refuses unshared, revoked, foreign, or malformed IDs", async () => {
      const source = await createSource()
      const docs = await source.listSharedDocuments(
        fixture.orgA,
        fixture.orgADossierWithDocsId
      )
      expect(docs).not.toBeNull()
      expect(docs!.length).toBeGreaterThan(0)

      // Every listed shared document must stream exact bytes matching sizeBytes
      for (const target of docs!) {
        const opened = await source.openSharedDocument(
          fixture.orgA,
          fixture.orgADossierWithDocsId,
          target.id
        )
        expect(opened).not.toBeNull()
        expect(opened?.meta).toEqual(target)
        const bytes = await readStreamBytes(opened!.stream)
        expect(bytes.byteLength).toBe(target.sizeBytes)
      }

      const orgADoc = docs![0]

      // Unshared document must never open
      expect(
        await source.openSharedDocument(
          fixture.orgA,
          fixture.orgADossierWithDocsId,
          fixture.orgAUnsharedDocumentId
        )
      ).toBeNull()

      // Revoked / no-longer-shared document must never open
      expect(
        await source.openSharedDocument(
          fixture.orgA,
          fixture.orgADossierWithDocsId,
          fixture.orgARevokedDocumentId
        )
      ).toBeNull()

      // Cross-org document access must return null (symmetric both ways)
      expect(
        await source.openSharedDocument(
          fixture.orgA,
          fixture.orgBDossierId,
          fixture.orgBSharedDocumentId
        )
      ).toBeNull()
      expect(
        await source.openSharedDocument(
          fixture.orgA,
          fixture.orgADossierWithDocsId,
          fixture.orgBSharedDocumentId
        )
      ).toBeNull()
      expect(
        await source.openSharedDocument(
          fixture.orgB,
          fixture.orgADossierWithDocsId,
          orgADoc.id
        )
      ).toBeNull()
      expect(
        await source.openSharedDocument(
          fixture.orgB,
          fixture.orgBDossierId,
          orgADoc.id
        )
      ).toBeNull()

      // Malformed document IDs must return null
      for (const badId of MALFORMED_IDS) {
        expect(
          await source.openSharedDocument(
            fixture.orgA,
            fixture.orgADossierWithDocsId,
            badId
          ),
          `malformed document ID ${JSON.stringify(badId)} must return null`
        ).toBeNull()
      }
    })

    it("throws ClientPortalUnavailableError on upstream failure across every method", async () => {
      const source = await createSource()
      await expect(
        source.listDossiers(fixture.unavailableOrg)
      ).rejects.toBeInstanceOf(ClientPortalUnavailableError)
      await expect(
        source.getDossier(fixture.unavailableOrg, fixture.orgADossierWithDocsId)
      ).rejects.toBeInstanceOf(ClientPortalUnavailableError)
      await expect(
        source.listSharedDocuments(
          fixture.unavailableOrg,
          fixture.orgADossierWithDocsId
        )
      ).rejects.toBeInstanceOf(ClientPortalUnavailableError)
      await expect(
        source.openSharedDocument(
          fixture.unavailableOrg,
          fixture.orgADossierWithDocsId,
          fixture.orgAUnsharedDocumentId
        )
      ).rejects.toBeInstanceOf(ClientPortalUnavailableError)
    })
  })
}
