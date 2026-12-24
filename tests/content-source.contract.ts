/**
 * Shared behavioural contract for every `ContentSource` adapter (#204).
 *
 * The suite runs against both real adapters inside the database-free test
 * gate: the fixture adapter over a scenario corpus and the CMS adapter over
 * the in-memory Payload fake. It asserts snapshot behaviour through the seam
 * only: uniform shapes, canonical order, narrowing, raw unfiltered links,
 * stored Published-revision facts, no derived Actualité eligibility, media
 * rights enforcement, draft isolation and storage error propagation.
 */
import { describe, expect, it } from "vitest"

import type {
  ActualiteCandidate,
  CareersChannel,
  ClientLogo,
  ContentLink,
  ContentSource,
  DomainSlug,
  JobOpeningCandidate,
  RubriqueKey,
} from "../lib/content/types"

export interface RawLinkProbe {
  readonly pageKey: RubriqueKey
  /** Raw links the snapshot must keep, including a link to a non-public Rubrique. */
  readonly expectedSnapshotLinks: readonly ContentLink[]
  /** The raw link legacy getPage still filters out (CMS); absent when both agree. */
  readonly legacyDropsLink?: ContentLink
}

export interface ContentSourceContractFixture {
  readonly expectedRubriqueOrder: readonly RubriqueKey[]
  readonly expectedDomaineOrder: readonly DomainSlug[]
  readonly expectedOffreOrder: readonly string[]
  readonly expectedRealisationOrder?: readonly string[]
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

function removeLinks(value: unknown, dropped: readonly ContentLink[]): unknown {
  if (Array.isArray(value)) {
    return value
      .filter((item) => {
        if (!item || typeof item !== "object") return true
        const record = item as Record<string, unknown>
        return !dropped.some(
          (link) =>
            record.label === link.label && record.href === link.href
        )
      })
      .map((item) => removeLinks(item, dropped))
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        removeLinks(item, dropped),
      ])
    )
  }
  return value
}

function jobDocument(candidate: JobOpeningCandidate): Record<string, unknown> {
  const { hasPublishedRevision, openingStatus, ...document } = candidate
  void hasPublishedRevision
  void openingStatus
  return document
}

function actualiteDocument(candidate: ActualiteCandidate): Record<string, unknown> {
  return {
    slug: candidate.slug,
    title: candidate.title,
    ...(candidate.publishedAt !== undefined
      ? { publishedAt: candidate.publishedAt }
      : {}),
    blocks: candidate.blocks,
  }
}

/**
 * Run the ContentSource contract against one adapter.
 *
 * Expected canonical order arrays are independent literals supplied by the
 * caller (never derived from the implementation under test). Draft isolation
 * and storage failure tests run for adapters that expose the fake hooks.
 */
export function runContentSourceContract(
  name: string,
  createSource: () => ContentSource | Promise<ContentSource>,
  fixture: ContentSourceContractFixture
): void {
  describe(`ContentSource contract: ${name}`, () => {
    it("lists rubrique snapshots in canonical registry order with legacy parity and narrowing", async () => {
      const source = await createSource()
      const snapshots = await source.readRubriqueSnapshots()

      expect(snapshots.map((snapshot) => snapshot.key)).toEqual(
        fixture.expectedRubriqueOrder
      )
      for (const snapshot of snapshots) {
        expect(Object.keys(snapshot)).not.toContain("decision")
        expect(Object.keys(snapshot)).not.toContain("hasRequiredContent")
        expect(
          snapshot.hasPublishedRevision,
          `Published-revision fact parity for ${snapshot.key}`
        ).toBe((await source.getPublishState(snapshot.key)).published)
        const legacyDocument = await source.getPage(snapshot.key)
        const dropsLink =
          snapshot.key === fixture.rawLinks.pageKey
            ? fixture.rawLinks.legacyDropsLink
            : undefined
        // The snapshot keeps raw links. Legacy getPage may still filter the
        // one known non-public target until #205–#208; everything else matches.
        expect(
          dropsLink
            ? removeLinks(snapshot.document, [dropsLink])
            : snapshot.document,
          `raw page document parity for ${snapshot.key}`
        ).toEqual(legacyDocument)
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

    it("lists domaine snapshots in CDC order with legacy parity, narrowing and the unknown-slug guard", async () => {
      const source = await createSource()
      const snapshots = await source.readDomaineSnapshots()

      expect(snapshots.map((snapshot) => snapshot.slug)).toEqual(
        fixture.expectedDomaineOrder
      )
      for (const snapshot of snapshots) {
        expect(Object.keys(snapshot)).not.toContain("decision")
        expect(
          snapshot.hasPublishedRevision,
          `Published-revision fact parity for ${snapshot.slug}`
        ).toBe((await source.getDomainPublishState(snapshot.slug)).published)
        expect(
          snapshot.document,
          `raw domain document parity for ${snapshot.slug}`
        ).toEqual(await source.getDomain(snapshot.slug))
      }
      for (const candidate of await source.listPublishedDomains()) {
        expect(
          snapshots.find((snapshot) => snapshot.slug === candidate.slug)
            ?.document,
          `listPublishedDomains candidate parity for ${candidate.slug}`
        ).toEqual(candidate)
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

    it("returns the whole réalisation family snapshot with both candidate and family facts", async () => {
      const source = await createSource()
      const family = await source.readRealisationSnapshots()
      const legacyCandidates = await source.listCaseStudies()

      expect(family.hasPublishedCaseStudy).toBe(
        await source.hasPublishedCaseStudy()
      )
      expect(family.candidates.map((candidate) => candidate.slug)).toEqual(
        legacyCandidates.map((document) => document.slug)
      )
      if (fixture.expectedRealisationOrder) {
        expect(family.candidates.map((candidate) => candidate.slug)).toEqual(
          fixture.expectedRealisationOrder
        )
      }
      for (const candidate of family.candidates) {
        expect(Object.keys(candidate)).not.toContain("decision")
        expect(
          candidate.hasPublishedRevision,
          `Published-revision fact parity for réalisation ${candidate.slug}`
        ).toBe((await source.getCaseStudyPublishState(candidate.slug)).published)
        expect(candidate.document).toEqual(
          await source.getCaseStudy(candidate.slug)
        )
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
      const legacyCandidates = await source.listActualiteCandidates()

      expect(snapshots.map((snapshot) => snapshot.slug)).toEqual(
        legacyCandidates.map((candidate) => candidate.slug)
      )
      for (const [index, snapshot] of snapshots.entries()) {
        const candidate = legacyCandidates[index]
        expect(Object.keys(snapshot)).not.toContain("hasRequiredContent")
        expect(Object.keys(snapshot)).not.toContain("decision")
        expect(snapshot.hasPublishedRevision).toBe(
          candidate.hasPublishedRevision
        )
        expect(snapshot.document).toEqual(actualiteDocument(candidate))
        if (snapshot.document) {
          expect(Object.keys(snapshot.document)).not.toContain(
            "hasRequiredContent"
          )
        }
      }

      const known = snapshots[0]
      if (known) {
        expect(await source.readActualiteSnapshots(known.slug)).toEqual([known])
      }
      expect(await source.readActualiteSnapshots("actualite-inconnue")).toEqual(
        []
      )
    })

    it("lists offre d'emploi snapshots in canonical order with record facts and narrowing", async () => {
      const source = await createSource()
      const snapshots = await source.readOffreEmploiSnapshots()
      const legacyCandidates = await source.listJobOpeningCandidates()

      expect(snapshots.map((snapshot) => snapshot.slug)).toEqual(
        fixture.expectedOffreOrder
      )
      expect(snapshots.map((snapshot) => snapshot.slug)).toEqual(
        legacyCandidates.map((candidate) => candidate.slug)
      )
      for (const [index, snapshot] of snapshots.entries()) {
        const candidate = legacyCandidates[index]
        expect(Object.keys(snapshot)).not.toContain("decision")
        expect(Object.keys(snapshot)).not.toContain("hasRequiredContent")
        expect(snapshot.hasPublishedRevision).toBe(
          candidate.hasPublishedRevision
        )
        expect(snapshot.openingStatus).toBe(candidate.openingStatus)
        expect(snapshot.closingAt).toBe(candidate.closingAt)
        expect(snapshot.document).toEqual(jobDocument(candidate))
        if (snapshot.document) {
          expect(Object.keys(snapshot.document)).not.toContain(
            "hasPublishedRevision"
          )
          expect(Object.keys(snapshot.document)).not.toContain("openingStatus")
        }
      }

      const known = snapshots[0]
      if (known) {
        expect(await source.readOffreEmploiSnapshots(known.slug)).toEqual([known])
      }
      expect(await source.readOffreEmploiSnapshots("offre-inconnue")).toEqual([])
      expect(await source.readOffreEmploiSnapshots("")).toEqual([])
    })

    it("returns raw unfiltered page links from snapshots while legacy getPage keeps its behaviour", async () => {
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
          `snapshot must keep raw link ${link.href}`
        ).toContainEqual(link)
      }

      const legacyDocument = await source.getPage(fixture.rawLinks.pageKey)
      const legacyLinks = collectLinks(legacyDocument?.blocks)
      if (fixture.rawLinks.legacyDropsLink) {
        expect(snapshotLinks).toContainEqual(fixture.rawLinks.legacyDropsLink)
        expect(legacyLinks).not.toContainEqual(fixture.rawLinks.legacyDropsLink)
      } else {
        expect(legacyLinks).toEqual(snapshotLinks)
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
