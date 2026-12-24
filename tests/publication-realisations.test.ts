/**
 * Réalisation / Chantier en cours publication through the injectable reader
 * seam (#203/#206).
 *
 * No module mock: `createPublicationReader` is driven directly with an
 * in-memory `ContentSource` and explicit `PublicationPolicySet`s. The reader
 * owns the decision, the hidden-link filtering and the error propagation; the
 * site module keeps the selection helpers (`isOngoingCaseStudy`,
 * `selectCompletedCaseStudies`, `selectOngoingCaseStudies`) and reads through
 * the same seam.
 */
import { describe, expect, it, vi } from "vitest"

import {
  REALISATION_BLOCKER_CODES,
  scenarioRealisationPublicationPolicy,
  scenarioRubriquePublicationPolicy,
  type PublicationCondition,
  type PublicationPolicy,
} from "../lib/content/publication-decision"
import {
  PRODUCTION_PUBLICATION_POLICIES,
  type PublicationPolicySet,
} from "../lib/content/publication-policies"
import { createPublicationReader } from "../lib/content/publication-reading"
import type {
  CaseStudyDocument,
  ContentSource,
  RealisationFamilySnapshot,
  RealisationSnapshot,
  RubriqueSnapshot,
} from "../lib/content/types"
import {
  isOngoingCaseStudy,
  selectCompletedCaseStudies,
  selectOngoingCaseStudies,
} from "../lib/site/projects"

const ONE = "eclairage-public-rabat-sale-2024"

function project(
  slug: string,
  overrides: Partial<CaseStudyDocument> = {}
): CaseStudyDocument {
  return {
    slug,
    title: `Projet ${slug}`,
    service: "Service",
    location: "Rabat",
    year: 2026,
    scope: "Scope",
    ...overrides,
  }
}

function snapshot(
  slug: string,
  options: {
    revision?: boolean
    document?: CaseStudyDocument | null
  } = {}
): RealisationSnapshot {
  return {
    slug,
    hasPublishedRevision: options.revision ?? true,
    document:
      options.document === undefined ? project(slug) : options.document,
  }
}

function family(
  candidates: readonly RealisationSnapshot[],
  hasPublishedCaseStudy = true
): RealisationFamilySnapshot {
  return { candidates, hasPublishedCaseStudy }
}

const unusedLegacy = async (): Promise<never> => {
  throw new Error("the reader must never call a legacy ContentSource method")
}

function emptySource(): ContentSource {
  return {
    readRubriqueSnapshots: async () => [],
    readDomaineSnapshots: async () => [],
    readRealisationSnapshots: async () => family([]),
    readActualiteSnapshots: async () => [],
    readOffreEmploiSnapshots: async () => [],
    getPublishState: unusedLegacy,
    getPage: unusedLegacy,
    listPublishedDomains: unusedLegacy,
    getDomainPublishState: unusedLegacy,
    getDomain: unusedLegacy,
    listActualiteCandidates: unusedLegacy,
    listJobOpeningCandidates: unusedLegacy,
    getCareersChannel: unusedLegacy,
    getMedia: unusedLegacy,
    getClientLogos: unusedLegacy,
    listCaseStudies: unusedLegacy,
    getCaseStudy: unusedLegacy,
    getCaseStudyPublishState: unusedLegacy,
    hasPublishedCaseStudy: unusedLegacy,
  }
}

function sourceWith(overrides: Partial<ContentSource>): ContentSource {
  return { ...emptySource(), ...overrides }
}

function realisationsSource(
  candidates: readonly RealisationSnapshot[],
  hasPublishedCaseStudy = true
): ContentSource {
  return sourceWith({
    readRealisationSnapshots: async () =>
      family(candidates, hasPublishedCaseStudy),
  })
}

function scenarioPolicySet(
  overrides: {
    readonly rubriques?: Parameters<typeof scenarioRubriquePublicationPolicy>[0]
    readonly realisations?: Parameters<
      typeof scenarioRealisationPublicationPolicy
    >[0]
  } = {}
): PublicationPolicySet {
  return {
    ...PRODUCTION_PUBLICATION_POLICIES,
    rubrique: scenarioRubriquePublicationPolicy(overrides.rubriques ?? {}),
    realisation: scenarioRealisationPublicationPolicy(
      overrides.realisations ?? {}
    ),
  }
}

function blockerCodes(outcome: {
  readonly status: string
  readonly blockers?: readonly { readonly code: string }[]
}): readonly string[] {
  return outcome.blockers?.map((blocker) => blocker.code) ?? []
}

describe("PublicationReader — Réalisation decisions", () => {
  it("returns the public fiche when the revision, the document and the family member all exist", async () => {
    const raw = project(ONE)
    const reader = createPublicationReader(
      realisationsSource([snapshot(ONE, { document: raw })]),
      PRODUCTION_PUBLICATION_POLICIES
    )

    await expect(
      reader.read({ family: "realisation", slug: ONE })
    ).resolves.toEqual({ status: "public", document: raw })
    await expect(reader.list("realisation")).resolves.toEqual([raw])
  })

  it("names the exact blocker for a missing Published revision", async () => {
    const reader = createPublicationReader(
      realisationsSource([snapshot(ONE, { revision: false })]),
      PRODUCTION_PUBLICATION_POLICIES
    )

    const outcome = await reader.read({ family: "realisation", slug: ONE })
    expect(outcome).toEqual({
      status: "not-public",
      blockers: [
        {
          code: REALISATION_BLOCKER_CODES.publishedRevisionMissing,
          message: expect.any(String),
          source: "state",
        },
      ],
    })
    expect("document" in outcome).toBe(false)
  })

  it("names the missing required page document when a published record has no content", async () => {
    const reader = createPublicationReader(
      realisationsSource([snapshot(ONE, { document: null })]),
      PRODUCTION_PUBLICATION_POLICIES
    )

    const outcome = await reader.read({ family: "realisation", slug: ONE })
    expect(outcome).toEqual({
      status: "not-public",
      blockers: [
        {
          code: REALISATION_BLOCKER_CODES.pageDocumentMissing,
          message: expect.any(String),
          source: "state",
        },
      ],
    })
    expect("document" in outcome).toBe(false)
  })

  it("keeps every fiches not public while no published family member exists", async () => {
    const reader = createPublicationReader(
      realisationsSource([snapshot(ONE)], false),
      PRODUCTION_PUBLICATION_POLICIES
    )

    const outcome = await reader.read({ family: "realisation", slug: ONE })
    expect(outcome).toEqual({
      status: "not-public",
      blockers: [
        {
          code: REALISATION_BLOCKER_CODES.familyClosed,
          message: expect.any(String),
          source: "state",
        },
      ],
    })
    expect("document" in outcome).toBe(false)
    await expect(reader.list("realisation")).resolves.toEqual([])
  })

  it("returns every blocker it can name in the stable order when the family is closed too", async () => {
    const reader = createPublicationReader(
      realisationsSource([snapshot(ONE, { document: null })], false),
      PRODUCTION_PUBLICATION_POLICIES
    )

    const outcome = await reader.read({ family: "realisation", slug: ONE })
    expect(blockerCodes(outcome)).toEqual([
      REALISATION_BLOCKER_CODES.pageDocumentMissing,
      REALISATION_BLOCKER_CODES.familyClosed,
    ])
    expect("document" in outcome).toBe(false)
  })

  it("treats an unknown slug, an absent candidate and a malformed slug as unknown", async () => {
    const read = vi.fn(async () => family([snapshot(ONE)]))
    const reader = createPublicationReader(
      sourceWith({ readRealisationSnapshots: read }),
      PRODUCTION_PUBLICATION_POLICIES
    )

    await expect(
      reader.read({ family: "realisation", slug: "slug-inconnu" })
    ).resolves.toEqual({ status: "unknown" })
    expect(read, "an unknown valid slug reads the family snapshot once").toHaveBeenCalledTimes(1)

    for (const slug of ["", " ", " padded", "a b", "/realisations/x", "x?y", "x#y"]) {
      await expect(
        reader.read({ family: "realisation", slug })
      ).resolves.toEqual({ status: "unknown" })
    }
    expect(
      read,
      "a malformed slug is not a semantic subject and never reads the source"
    ).toHaveBeenCalledTimes(1)
    expect(await reader.list("realisation")).toEqual([project(ONE)])
  })

  it("applies the injected scenario gate and reports its exact closed blocker", async () => {
    const reader = createPublicationReader(
      realisationsSource([snapshot(ONE)]),
      scenarioPolicySet({
        realisations: {
          [ONE]: { open: false, message: "Fermé pour le scénario." },
        },
      })
    )

    await expect(
      reader.read({ family: "realisation", slug: ONE })
    ).resolves.toEqual({
      status: "not-public",
      blockers: [
        {
          code: REALISATION_BLOCKER_CODES.scenarioClosed,
          message: "Fermé pour le scénario.",
          source: "code",
        },
      ],
    })

    const open = createPublicationReader(
      realisationsSource([snapshot(ONE)]),
      scenarioPolicySet({ realisations: { [ONE]: { open: true } } })
    )
    await expect(
      open.read({ family: "realisation", slug: ONE })
    ).resolves.toEqual({ status: "public", document: project(ONE) })
  })

  it("preserves the adapter's featured-then-newest candidate order", async () => {
    const featuredOld = project("featured-old", {
      featured: true,
      publishedAt: "2024-01-01",
    })
    const newest = project("newest", { publishedAt: "2026-01-01" })
    const older = project("older", { publishedAt: "2025-01-01" })
    const draft = project("draft", { publishedAt: "2026-06-01" })
    const reader = createPublicationReader(
      realisationsSource([
        snapshot("featured-old", { document: featuredOld }),
        snapshot("newest", { document: newest }),
        snapshot("older", { document: older }),
        snapshot("draft", { document: draft, revision: false }),
      ]),
      PRODUCTION_PUBLICATION_POLICIES
    )

    expect((await reader.list("realisation")).map((item) => item.slug)).toEqual(
      ["featured-old", "newest", "older"]
    )
    await expect(
      reader.read({ family: "realisation", slug: "newest" })
    ).resolves.toEqual({ status: "public", document: newest })
  })

  it("counts an ongoing Chantier en cours as a published member and feeds the selection helpers", async () => {
    const ongoingNew = project("ongoing-new", {
      status: "ongoing",
      publishedAt: "2026-11-01",
    })
    const completed = project("completed", { publishedAt: "2024-01-01" })
    const ongoingOld = project("ongoing-old", {
      status: "ongoing",
      publishedAt: "2026-01-01",
    })
    const reader = createPublicationReader(
      realisationsSource([
        snapshot("ongoing-new", { document: ongoingNew }),
        snapshot("completed", { document: completed }),
        snapshot("ongoing-old", { document: ongoingOld }),
      ]),
      PRODUCTION_PUBLICATION_POLICIES
    )

    const documents = await reader.list("realisation")
    expect(documents.map((item) => item.slug)).toEqual([
      "ongoing-new",
      "completed",
      "ongoing-old",
    ])
    expect(isOngoingCaseStudy(documents[0])).toBe(true)
    expect(isOngoingCaseStudy(documents[1])).toBe(false)
    expect(selectCompletedCaseStudies(documents).map((item) => item.slug)).toEqual([
      "completed",
    ])
    expect(selectOngoingCaseStudies(documents).map((item) => item.slug)).toEqual([
      "ongoing-new",
      "ongoing-old",
    ])
    expect(
      selectOngoingCaseStudies(documents, 1).map((item) => item.slug)
    ).toEqual(["ongoing-new"])
    await expect(
      reader.read({ family: "realisation", slug: "ongoing-new" })
    ).resolves.toEqual({ status: "public", document: ongoingNew })
  })

  it("filters relatedProjects links targeting closed rubriques while keeping the rest", async () => {
    const raw = project(ONE, {
      relatedProjects: [
        { label: "Références et partenaires", href: "/references-et-partenaires" },
        { label: "Nous contacter", href: "/contact" },
        { label: "Courriel", href: "mailto:contact@hay2010.ma" },
        { label: "Site", href: "https://example.com/actualites" },
        {
          label: "Domaine",
          href: "/domaines-activite/eclairage-public",
        },
        { label: "Actualités", href: "/actualites/" },
      ],
    })
    const rubrique = (
      key: "contact" | "references-et-partenaires" | "actualites",
      document: boolean
    ): RubriqueSnapshot => ({
      key,
      hasPublishedRevision: true,
      document: document
        ? { key, title: `${key} title`, blocks: [] }
        : null,
    })
    const reader = createPublicationReader(
      sourceWith({
        readRubriqueSnapshots: async () => [
          rubrique("contact", true),
          rubrique("references-et-partenaires", false),
          rubrique("actualites", false),
        ],
        readRealisationSnapshots: async () =>
          family([snapshot(ONE, { document: raw })]),
      }),
      scenarioPolicySet({
        rubriques: {
          contact: { open: true },
          "references-et-partenaires": { open: false },
          actualites: { open: false },
        },
        realisations: { [ONE]: { open: true } },
      })
    )

    const outcome = await reader.read({ family: "realisation", slug: ONE })
    expect(outcome.status).toBe("public")
    if (outcome.status !== "public") throw new Error("expected public")
    expect(outcome.document.relatedProjects).toEqual([
      { label: "Nous contacter", href: "/contact" },
      { label: "Courriel", href: "mailto:contact@hay2010.ma" },
      { label: "Site", href: "https://example.com/actualites" },
      { label: "Domaine", href: "/domaines-activite/eclairage-public" },
    ])
    expect(raw.relatedProjects).toHaveLength(6)
    expect((await reader.list("realisation"))[0]?.relatedProjects).toHaveLength(4)
  })

  it("propagates a family read failure unchanged and retries after the rejection is evicted", async () => {
    const failure = new Error("database unavailable")
    let calls = 0
    const reader = createPublicationReader(
      sourceWith({
        readRealisationSnapshots: async () => {
          calls += 1
          if (calls === 1) throw failure
          return family([snapshot(ONE)])
        },
      }),
      PRODUCTION_PUBLICATION_POLICIES
    )

    await expect(
      reader.read({ family: "realisation", slug: ONE })
    ).rejects.toBe(failure)
    await expect(reader.list("realisation")).resolves.toEqual([project(ONE)])
    expect(calls).toBe(2)
  })

  it("throws a Publication invariant when a policy makes a document-less candidate public", async () => {
    const permissive: PublicationPolicySet = {
      ...PRODUCTION_PUBLICATION_POLICIES,
      realisation: { family: "realisation", conditions: [] },
    }
    const reader = createPublicationReader(
      realisationsSource([snapshot(ONE, { document: null })]),
      permissive
    )

    await expect(
      reader.read({ family: "realisation", slug: ONE })
    ).rejects.toThrow(/Publication invariant violated/)
    await expect(reader.list("realisation")).rejects.toThrow(
      /Publication invariant violated/
    )
  })

  it("throws a Publication invariant when the complete state cannot satisfy a state condition", async () => {
    const undecidableCondition: PublicationCondition = {
      code: "realisation.test-state-required",
      kind: "revision",
      message: "Fact missing from the snapshot.",
      isMet: () => undefined,
    }
    const undecidable: PublicationPolicy = {
      family: "realisation",
      conditions: [undecidableCondition],
    }
    const reader = createPublicationReader(
      realisationsSource([snapshot(ONE)]),
      { ...PRODUCTION_PUBLICATION_POLICIES, realisation: undecidable }
    )

    await expect(
      reader.read({ family: "realisation", slug: ONE })
    ).rejects.toThrow(/Publication invariant violated/)
  })
})
