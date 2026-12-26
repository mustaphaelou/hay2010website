/**
 * Shared behavioural contract for every `ContentSource` adapter (#204/#208).
 *
 * The suite runs against both real adapters inside the database-free test
 * gate: the fixture adapter over a scenario corpus and the CMS adapter over
 * the in-memory Payload fake. It asserts snapshot behaviour through the seam
 * only: the eight-method surface, uniform raw snapshot shapes, canonical order,
 * narrowing, raw unfiltered links (including closed Rubriques), stored
 * Published-revision facts, no derived Actualité eligibility, media rights
 * enforcement, draft isolation and storage error propagation. The expected
 * facts are independent literals supplied by each harness — never read back
 * through another source method.
 */
import { describe, expect, it } from "vitest"

import type {
  CareersChannel,
  ClientLogo,
  ContentLink,
  ContentSource,
  DomainSlug,
  RubriqueKey,
} from "../lib/content/types"

export interface RawLinkProbe {
  readonly pageKey: RubriqueKey
  /** Raw page links the snapshot must keep, including a closed Rubrique. */
  readonly expectedSnapshotLinks: readonly ContentLink[]
  readonly domainSlug?: DomainSlug
  /** Raw domain links the snapshot must keep, including a closed Rubrique. */
  readonly expectedDomainLinks?: readonly ContentLink[]
}

export interface RubriqueExpectation {
  readonly key: RubriqueKey
  readonly hasPublishedRevision: boolean
  readonly hasDocument: boolean
}

export interface DomaineExpectation {
  readonly slug: DomainSlug
  readonly hasPublishedRevision: boolean
  readonly hasDocument: boolean
}

export interface RealisationExpectation {
  readonly slug: string
  readonly hasPublishedRevision: boolean
  readonly hasDocument: boolean
}

export interface ActualiteExpectation {
  readonly slug: string
  readonly hasPublishedRevision: boolean
  readonly hasDocument: boolean
}

export interface OffreExpectation {
  readonly slug: string
  readonly hasPublishedRevision: boolean
  readonly hasDocument: boolean
  readonly openingStatus: "open" | "closed"
  readonly closingAt?: string
}

export interface ContentSourceContractFixture {
  readonly expectedRubriques: readonly RubriqueExpectation[]
  readonly expectedDomaines: readonly DomaineExpectation[]
  readonly expectedRealisations: readonly RealisationExpectation[]
  readonly expectedActualites: readonly ActualiteExpectation[]
  readonly expectedOffres: readonly OffreExpectation[]
  readonly expectedRealisationFamilyFact: boolean
  readonly rawLinks: RawLinkProbe
  readonly clearedMediaId?: string
  readonly pendingMediaId?: string
  readonly unknownMediaId: string
  readonly expectedClientLogos: readonly ClientLogo[]
  readonly expectedCareersChannel: CareersChannel
  /** Count of storage reads, when the adapter can be observed (CMS fake). */
  readonly readCallCount?: () => number
  readonly resetReadCallCount?: () => void
  /** Inject a storage failure at the adapter's read boundary (CMS fake). */
  readonly failReads?: (error: Error) => void
  readonly clearReadFailure?: () => void
  /** Save newer drafts beside the published rows (CMS fake). */
  readonly saveNewerDrafts?: () => void
}

function collectLinks(value: unknown): ContentLink[] {
  if (Array.isArray(value)) return value.flatMap(collectLinks)
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>
    if (typeof record.label === "string" && typeof record.href === "string") {
      return [{ label: record.label, href: record.href }]
    }
    return Object.values(record).flatMap(collectLinks)
  }
  return []
}

const VERDICT_OR_DERIVED_KEYS = new Set([
  "decision",
  "verdict",
  "blockers",
  "hasRequiredContent",
])

function decisionShapedKeys(value: unknown, trail = "$"): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item, index) =>
      decisionShapedKeys(item, `${trail}[${index}]`)
    )
  }
  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).flatMap(
      ([key, child]) => [
        ...(VERDICT_OR_DERIVED_KEYS.has(key) ? [`${trail}.${key}`] : []),
        ...decisionShapedKeys(child, `${trail}.${key}`),
      ]
    )
  }
  return []
}

function expectSnapshotShape(
  snapshot: object,
  required: readonly string[],
  optional: readonly string[] = []
): void {
  const keys = Object.keys(snapshot)
  for (const key of required) {
    expect(keys, `snapshot exposes ${key}`).toContain(key)
  }
  for (const key of keys) {
    expect(
      [...required, ...optional],
      `snapshot carries only raw fact fields (unexpected ${key})`
    ).toContain(key)
  }
  expect(
    decisionShapedKeys(snapshot),
    "a snapshot is raw facts, never a verdict or a derived rule"
  ).toEqual([])
}

/**
 * Run the ContentSource contract against one adapter.
 *
 * Expected canonical orders, revision facts and document presence are
 * independent literals supplied by the caller (never derived from the
 * implementation under test). Draft isolation and storage failure tests run
 * for adapters that expose the fake hooks.
 */
export function runContentSourceContract(
  name: string,
  createSource: () => ContentSource | Promise<ContentSource>,
  fixture: ContentSourceContractFixture
): void {
  describe(`ContentSource contract: ${name}`, () => {
    it("exposes only the eight ContentSource methods", async () => {
      const source = await createSource()
      expect(Object.keys(source).sort()).toEqual([
        "getCareersChannel",
        "getClientLogos",
        "getMedia",
        "readActualiteSnapshots",
        "readDomaineSnapshots",
        "readOffreEmploiSnapshots",
        "readRealisationSnapshots",
        "readRubriqueSnapshots",
      ])
    })

    it("lists rubrique snapshots in canonical registry order with raw shapes and narrowing", async () => {
      const source = await createSource()
      const snapshots = await source.readRubriqueSnapshots()

      expect(
        snapshots.map((snapshot) => ({
          key: snapshot.key,
          hasPublishedRevision: snapshot.hasPublishedRevision,
          hasDocument: snapshot.document !== null,
        }))
      ).toEqual(fixture.expectedRubriques)

      for (const snapshot of snapshots) {
        expectSnapshotShape(snapshot, [
          "key",
          "hasPublishedRevision",
          "document",
        ])
        if (snapshot.document !== null) {
          expect(snapshot.document.key).toBe(snapshot.key)
        }
      }

      const first = snapshots[0]
      expect(first).toBeDefined()
      if (first) {
        expect(await source.readRubriqueSnapshots(first.key)).toEqual([first])
      }
      expect(
        await source.readRubriqueSnapshots("rubrique-inconnue" as RubriqueKey)
      ).toEqual([])
      expect(
        await source.readRubriqueSnapshots(" accueil " as RubriqueKey)
      ).toEqual([])
    })

    it("lists domaine snapshots in canonical CDC order, narrows, and never queries an unknown slug", async () => {
      const source = await createSource()
      const snapshots = await source.readDomaineSnapshots()

      expect(
        snapshots.map((snapshot) => ({
          slug: snapshot.slug,
          hasPublishedRevision: snapshot.hasPublishedRevision,
          hasDocument: snapshot.document !== null,
        }))
      ).toEqual(fixture.expectedDomaines)

      for (const snapshot of snapshots) {
        expectSnapshotShape(snapshot, [
          "slug",
          "hasPublishedRevision",
          "document",
        ])
        if (snapshot.document !== null) {
          expect(snapshot.document.slug).toBe(snapshot.slug)
        }
      }

      const known = snapshots[0]
      expect(known).toBeDefined()
      if (known) {
        expect(await source.readDomaineSnapshots(known.slug)).toEqual([known])
      }

      const beforeUnknown = fixture.readCallCount?.() ?? 0
      for (const slug of [
        "domaine-inconnu",
        "",
        " eclairage-public ",
        "eclairage-public/",
        "eclairage-public?x=1",
      ]) {
        expect(
          await source.readDomaineSnapshots(slug),
          `unknown or malformed domaine slug ${JSON.stringify(slug)}`
        ).toEqual([])
      }
      if (fixture.readCallCount) {
        expect(
          fixture.readCallCount(),
          "unknown Domaine slugs must never reach storage"
        ).toBe(beforeUnknown)
      }
    })

    it("returns the réalisation family snapshot with raw candidate facts, narrowing and the family fact", async () => {
      const source = await createSource()
      const family = await source.readRealisationSnapshots()

      expect(family.hasPublishedCaseStudy).toBe(
        fixture.expectedRealisationFamilyFact
      )
      expect(
        family.candidates.map((candidate) => ({
          slug: candidate.slug,
          hasPublishedRevision: candidate.hasPublishedRevision,
          hasDocument: candidate.document !== null,
        }))
      ).toEqual(fixture.expectedRealisations)

      for (const candidate of family.candidates) {
        expectSnapshotShape(candidate, [
          "slug",
          "hasPublishedRevision",
          "document",
        ])
        if (candidate.document !== null) {
          expect(candidate.document.slug).toBe(candidate.slug)
        }
      }

      if (fixture.expectedRealisations.length === 0) {
        expect(family, "documented empty family stub").toEqual({
          candidates: [],
          hasPublishedCaseStudy: fixture.expectedRealisationFamilyFact,
        })
      }

      const known = family.candidates[0]
      if (known) {
        expect(await source.readRealisationSnapshots(known.slug)).toEqual({
          candidates: [known],
          hasPublishedCaseStudy: family.hasPublishedCaseStudy,
        })
      }
      expect(await source.readRealisationSnapshots("realisation-inconnue")).toEqual({
        candidates: [],
        hasPublishedCaseStudy: family.hasPublishedCaseStudy,
      })
    })

    it("returns raw actualité snapshots without deriving required content", async () => {
      const source = await createSource()
      const snapshots = await source.readActualiteSnapshots()

      expect(
        snapshots.map((snapshot) => ({
          slug: snapshot.slug,
          hasPublishedRevision: snapshot.hasPublishedRevision,
          hasDocument: snapshot.document !== null,
        }))
      ).toEqual(fixture.expectedActualites)

      for (const snapshot of snapshots) {
        expectSnapshotShape(snapshot, [
          "slug",
          "hasPublishedRevision",
          "document",
        ])
        if (snapshot.document !== null) {
          expect(snapshot.document.slug).toBe(snapshot.slug)
          expect(Object.keys(snapshot.document)).not.toContain(
            "hasRequiredContent"
          )
        }
      }

      if (fixture.expectedActualites.length === 0) {
        expect(await source.readActualiteSnapshots(), "documented empty stub").toEqual(
          []
        )
      }

      const known = snapshots[0]
      if (known) {
        expect(await source.readActualiteSnapshots(known.slug)).toEqual([known])
      }
      expect(await source.readActualiteSnapshots("actualite-inconnue")).toEqual(
        []
      )
      expect(await source.readActualiteSnapshots("")).toEqual([])
    })

    it("lists offre d'emploi snapshots in canonical order with raw record facts and narrowing", async () => {
      const source = await createSource()
      const snapshots = await source.readOffreEmploiSnapshots()

      expect(
        snapshots.map((snapshot) => ({
          slug: snapshot.slug,
          hasPublishedRevision: snapshot.hasPublishedRevision,
          hasDocument: snapshot.document !== null,
          openingStatus: snapshot.openingStatus,
          ...(snapshot.closingAt !== undefined
            ? { closingAt: snapshot.closingAt }
            : {}),
        }))
      ).toEqual(fixture.expectedOffres)

      for (const snapshot of snapshots) {
        expectSnapshotShape(
          snapshot,
          ["slug", "hasPublishedRevision", "document", "openingStatus"],
          ["closingAt"]
        )
        if (snapshot.document !== null) {
          expect(snapshot.document.slug).toBe(snapshot.slug)
          expect(snapshot.document).not.toHaveProperty("hasPublishedRevision")
          expect(snapshot.document).not.toHaveProperty("openingStatus")
        }
      }

      const known = snapshots[0]
      if (known) {
        expect(await source.readOffreEmploiSnapshots(known.slug)).toEqual([known])
      }
      expect(await source.readOffreEmploiSnapshots("offre-inconnue")).toEqual([])
      expect(await source.readOffreEmploiSnapshots("")).toEqual([])
    })

    it("returns raw unfiltered page and domain links, including closed Rubriques", async () => {
      const source = await createSource()
      const snapshots = await source.readRubriqueSnapshots(
        fixture.rawLinks.pageKey
      )
      expect(snapshots).toHaveLength(1)
      const snapshotDocument = snapshots[0]?.document
      expect(snapshotDocument).not.toBeNull()
      const snapshotLinks = collectLinks(snapshotDocument?.blocks)

      for (const link of fixture.rawLinks.expectedSnapshotLinks) {
        expect(
          snapshotLinks,
          `snapshot must keep raw page link ${link.label} -> ${link.href}`
        ).toContainEqual(link)
      }

      if (fixture.rawLinks.domainSlug !== undefined) {
        const domainSnapshots = await source.readDomaineSnapshots(
          fixture.rawLinks.domainSlug
        )
        expect(domainSnapshots).toHaveLength(1)
        const domainLinks = collectLinks(domainSnapshots[0]?.document?.blocks)
        for (const link of fixture.rawLinks.expectedDomainLinks ?? []) {
          expect(
            domainLinks,
            `snapshot must keep raw domain link ${link.label} -> ${link.href}`
          ).toContainEqual(link)
        }
      }
    })

    it("enforces Droits sur l'image on media reads", async () => {
      const source = await createSource()
      if (fixture.clearedMediaId !== undefined) {
        const cleared = await source.getMedia(fixture.clearedMediaId)
        expect(cleared).not.toBeNull()
        expect(cleared?.rights.status).toBe("cleared")
      }
      if (fixture.pendingMediaId !== undefined) {
        expect(await source.getMedia(fixture.pendingMediaId)).toBeNull()
      }
      expect(await source.getMedia(fixture.unknownMediaId)).toBeNull()
    })

    it("keeps Logo client and careers channel parity", async () => {
      const source = await createSource()
      expect(await source.getClientLogos()).toEqual(
        fixture.expectedClientLogos
      )
      expect(await source.getCareersChannel()).toEqual(
        fixture.expectedCareersChannel
      )
    })

    const draftTest = fixture.saveNewerDrafts ? it : it.skip
    draftTest(
      "isolates all five snapshot families from newer drafts",
      async () => {
        const source = await createSource()
        const before = {
          rubriques: await source.readRubriqueSnapshots(),
          domaines: await source.readDomaineSnapshots(),
          realisations: await source.readRealisationSnapshots(),
          actualites: await source.readActualiteSnapshots(),
          offres: await source.readOffreEmploiSnapshots(),
        }
        fixture.saveNewerDrafts?.()
        expect({
          rubriques: await source.readRubriqueSnapshots(),
          domaines: await source.readDomaineSnapshots(),
          realisations: await source.readRealisationSnapshots(),
          actualites: await source.readActualiteSnapshots(),
          offres: await source.readOffreEmploiSnapshots(),
        }).toEqual(before)
      }
    )

    const failureTest = fixture.failReads ? it : it.skip
    failureTest(
      "propagates storage errors unchanged from every stored snapshot read",
      async () => {
        const source = await createSource()
        const failure = new Error("storage read failure")
        fixture.failReads?.(failure)
        try {
          await expect(source.readRubriqueSnapshots()).rejects.toBe(failure)
          await expect(source.readDomaineSnapshots()).rejects.toBe(failure)
          await expect(source.readOffreEmploiSnapshots()).rejects.toBe(failure)
        } finally {
          fixture.clearReadFailure?.()
        }
        expect((await source.readRubriqueSnapshots()).length).toBeGreaterThan(0)
      }
    )
  })
}
