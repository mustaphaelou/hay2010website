import { describe, expect, it, vi } from "vitest"

import {
  ACTUALITE_BLOCKER_CODES,
  DOMAINE_BLOCKER_CODES,
  OFFRE_EMPLOI_BLOCKER_CODES,
  REALISATION_BLOCKER_CODES,
  RUBRIQUE_BLOCKER_CODES,
  scenarioActualitePublicationPolicy,
  scenarioDomainePublicationPolicy,
  scenarioOffreEmploiPublicationPolicy,
  scenarioRealisationPublicationPolicy,
  scenarioRubriquePublicationPolicy,
  type PublicationBlocker,
} from "../lib/content/publication-decision"
import {
  PRODUCTION_PUBLICATION_POLICIES,
  type PublicationPolicySet,
} from "../lib/content/publication-policies"
import { createPublicationReader } from "../lib/content/publication-reading"
import type {
  ActualiteDocument,
  ActualiteSnapshot,
  CaseStudyDocument,
  ContentBlock,
  ContentSource,
  DomainDocument,
  DomainSlug,
  DomaineSnapshot,
  JobOpening,
  OffreEmploiSnapshot,
  PageDocument,
  RealisationFamilySnapshot,
  RealisationSnapshot,
  RubriqueKey,
  RubriqueSnapshot,
} from "../lib/content/types"

/* ------------------------------------------------------------------------- *
 * In-memory ContentSource double and snapshot builders
 * ------------------------------------------------------------------------- */

const unexpectedNonPublicationRead = async (): Promise<never> => {
  throw new Error(
    "the reader must never call a non-publication ContentSource method"
  )
}

function emptySource(): ContentSource {
  return {
    readRubriqueSnapshots: async () => [],
    readDomaineSnapshots: async () => [],
    readRealisationSnapshots: async () => ({
      candidates: [],
      hasPublishedCaseStudy: false,
    }),
    readActualiteSnapshots: async () => [],
    readOffreEmploiSnapshots: async () => [],
    getCareersChannel: unexpectedNonPublicationRead,
    getMedia: unexpectedNonPublicationRead,
    getClientLogos: unexpectedNonPublicationRead,
  }
}

function sourceWith(overrides: Partial<ContentSource>): ContentSource {
  return { ...emptySource(), ...overrides }
}

function pageDocument(
  key: RubriqueKey,
  blocks: ContentBlock[] = []
): PageDocument {
  return {
    key,
    title: `${key} title`,
    description: `${key} description`,
    blocks,
  }
}

function rubriqueSnapshot(
  key: RubriqueKey,
  options: { revision?: boolean; document?: PageDocument | null } = {}
): RubriqueSnapshot {
  return {
    key,
    hasPublishedRevision: options.revision ?? true,
    document:
      options.document === undefined ? pageDocument(key) : options.document,
  }
}

function domainDocument(
  slug: DomainSlug,
  blocks: ContentBlock[] = []
): DomainDocument {
  return {
    slug,
    title: `${slug} title`,
    summary: `${slug} summary`,
    description: `${slug} description`,
    blocks,
  }
}

function domaineSnapshot(
  slug: DomainSlug,
  options: { revision?: boolean; document?: DomainDocument | null } = {}
): DomaineSnapshot {
  return {
    slug,
    hasPublishedRevision: options.revision ?? true,
    document:
      options.document === undefined ? domainDocument(slug) : options.document,
  }
}

function caseStudyDocument(
  slug: string,
  relatedProjects?: readonly { label: string; href: string }[]
): CaseStudyDocument {
  return {
    slug,
    title: `${slug} title`,
    service: "Éclairage public",
    location: "Rabat",
    year: 2025,
    scope: `${slug} scope`,
    ...(relatedProjects ? { relatedProjects } : {}),
  }
}

function realisationSnapshot(
  slug: string,
  options: { revision?: boolean; document?: CaseStudyDocument | null } = {}
): RealisationSnapshot {
  return {
    slug,
    hasPublishedRevision: options.revision ?? true,
    document:
      options.document === undefined
        ? caseStudyDocument(slug)
        : options.document,
  }
}

function realisationFamily(
  candidates: readonly RealisationSnapshot[],
  hasPublishedCaseStudy = true
): RealisationFamilySnapshot {
  return { candidates, hasPublishedCaseStudy }
}

function actualiteDocument(
  slug: string,
  options: { title?: string; blocks?: ContentBlock[]; publishedAt?: string } = {}
): ActualiteDocument {
  return {
    slug,
    title: options.title ?? `${slug} title`,
    ...(options.publishedAt ? { publishedAt: options.publishedAt } : {}),
    blocks: options.blocks ?? [{ kind: "intro", paragraphs: ["Texte."] }],
  }
}

function actualiteSnapshot(
  slug: string,
  options: { revision?: boolean; document?: ActualiteDocument | null } = {}
): ActualiteSnapshot {
  return {
    slug,
    hasPublishedRevision: options.revision ?? true,
    document:
      options.document === undefined
        ? actualiteDocument(slug)
        : options.document,
  }
}

function jobOpening(
  slug: string,
  options: { closingAt?: string } = {}
): JobOpening {
  return {
    slug,
    title: `${slug} title`,
    contractType: "CDI",
    location: "Rabat",
    summary: `${slug} summary`,
    ...(options.closingAt !== undefined ? { closingAt: options.closingAt } : {}),
  }
}

function offreSnapshot(
  slug: string,
  options: {
    revision?: boolean
    openingStatus?: "open" | "closed"
    closingAt?: string
    document?: JobOpening | null
  } = {}
): OffreEmploiSnapshot {
  return {
    slug,
    hasPublishedRevision: options.revision ?? true,
    document:
      options.document === undefined
        ? jobOpening(slug, { closingAt: options.closingAt })
        : options.document,
    openingStatus: options.openingStatus ?? "open",
    ...(options.closingAt !== undefined ? { closingAt: options.closingAt } : {}),
  }
}

interface ScenarioOverrides {
  readonly rubriques?: Parameters<typeof scenarioRubriquePublicationPolicy>[0]
  readonly domaines?: Parameters<typeof scenarioDomainePublicationPolicy>[0]
  readonly realisations?: Parameters<typeof scenarioRealisationPublicationPolicy>[0]
  readonly actualite?: Parameters<typeof scenarioActualitePublicationPolicy>[0]
  readonly offres?: Parameters<typeof scenarioOffreEmploiPublicationPolicy>[0]
}

function scenarioPolicySet(overrides: ScenarioOverrides = {}): PublicationPolicySet {
  return {
    rubrique: scenarioRubriquePublicationPolicy(overrides.rubriques ?? {}),
    domaine: scenarioDomainePublicationPolicy(overrides.domaines ?? {}),
    realisation: scenarioRealisationPublicationPolicy(overrides.realisations ?? {}),
    actualite: scenarioActualitePublicationPolicy(
      overrides.actualite ?? { open: false }
    ),
    "offre-emploi": scenarioOffreEmploiPublicationPolicy(overrides.offres ?? {}),
  }
}

function blockerCodes(blockers: readonly PublicationBlocker[]): string[] {
  return blockers.map((blocker) => blocker.code)
}

function heroLinksIn(document: { readonly blocks: readonly ContentBlock[] }) {
  const hero = document.blocks.find((block) => block.kind === "hero")
  if (!hero || hero.kind !== "hero") throw new Error("hero block missing")
  return hero.links
}

/* ------------------------------------------------------------------------- *
 * Reader seam tests — production and scenario policy sets
 * ------------------------------------------------------------------------- */

describe("PublicationReader — core read/list behaviour", () => {
  it("reads and lists all five families under the production policy set", async () => {
    const asOf = new Date("2026-06-01T12:00:00Z")

    const source = sourceWith({
      readRubriqueSnapshots: async () => [
        rubriqueSnapshot("accueil"),
        rubriqueSnapshot("a-propos", { revision: false }),
        rubriqueSnapshot("references-et-partenaires"),
        rubriqueSnapshot("contact"),
        rubriqueSnapshot("mentions-legales", {
          revision: false,
          document: { key: "mentions-legales", blocks: [] },
        }),
      ],
      readDomaineSnapshots: async () => [
        domaineSnapshot("eclairage-public"),
        domaineSnapshot("energies-renouvelables"),
        domaineSnapshot("installations-electriques", { document: null }),
      ],
      readRealisationSnapshots: async () =>
        realisationFamily([
          realisationSnapshot("projet-a"),
          realisationSnapshot("projet-b", { document: null }),
          realisationSnapshot("projet-c", { revision: false }),
        ]),
      readActualiteSnapshots: async () => [actualiteSnapshot("actualite-a")],
      readOffreEmploiSnapshots: async () => [
        offreSnapshot("offre-a", { closingAt: "2099-12-31" }),
        offreSnapshot("offre-b", { openingStatus: "closed" }),
        offreSnapshot("offre-c", { closingAt: "2000-01-01" }),
        offreSnapshot("offre-d", { revision: false }),
      ],
    })
    const reader = createPublicationReader(source, PRODUCTION_PUBLICATION_POLICIES)

    // Rubriques: public document, not-public without a document, unknown.
    const accueil = await reader.read({ family: "rubrique", key: "accueil" })
    expect(accueil).toEqual({
      status: "public",
      document: pageDocument("accueil"),
    })

    const aPropos = await reader.read({ family: "rubrique", key: "a-propos" })
    expect(aPropos.status).toBe("not-public")
    if (aPropos.status === "not-public") {
      expect(blockerCodes(aPropos.blockers)).toEqual([
        RUBRIQUE_BLOCKER_CODES.publishedRevisionMissing,
      ])
    }
    expect("document" in aPropos).toBe(false)

    const references = await reader.read({
      family: "rubrique",
      key: "references-et-partenaires",
    })
    expect(references.status).toBe("not-public")
    if (references.status === "not-public") {
      expect(blockerCodes(references.blockers)).toEqual([
        RUBRIQUE_BLOCKER_CODES.tierClosed,
      ])
    }

    const legal = await reader.read({
      family: "rubrique",
      key: "mentions-legales",
    })
    expect(legal).toEqual({
      status: "public",
      document: { key: "mentions-legales", blocks: [] },
    })

    // Domaines: production gate closes energies-renouvelables, missing doc
    // closes installations-electriques.
    const eclairage = await reader.read({
      family: "domaine",
      slug: "eclairage-public",
    })
    expect(eclairage).toEqual({
      status: "public",
      document: domainDocument("eclairage-public"),
    })
    const energies = await reader.read({
      family: "domaine",
      slug: "energies-renouvelables",
    })
    expect(energies.status).toBe("not-public")
    if (energies.status === "not-public") {
      expect(blockerCodes(energies.blockers)).toEqual([
        DOMAINE_BLOCKER_CODES.gateClosed,
      ])
    }
    const installations = await reader.read({
      family: "domaine",
      slug: "installations-electriques",
    })
    expect(installations.status).toBe("not-public")
    if (installations.status === "not-public") {
      expect(blockerCodes(installations.blockers)).toEqual([
        DOMAINE_BLOCKER_CODES.pageDocumentMissing,
      ])
    }

    // Réalisations: revision, document and family facts combine.
    const projetA = await reader.read({
      family: "realisation",
      slug: "projet-a",
    })
    expect(projetA).toEqual({
      status: "public",
      document: caseStudyDocument("projet-a"),
    })
    const projetB = await reader.read({
      family: "realisation",
      slug: "projet-b",
    })
    expect(projetB.status).toBe("not-public")
    if (projetB.status === "not-public") {
      expect(blockerCodes(projetB.blockers)).toEqual([
        REALISATION_BLOCKER_CODES.pageDocumentMissing,
      ])
    }
    const projetC = await reader.read({
      family: "realisation",
      slug: "projet-c",
    })
    expect(projetC.status).toBe("not-public")
    if (projetC.status === "not-public") {
      expect(blockerCodes(projetC.blockers)).toEqual([
        REALISATION_BLOCKER_CODES.publishedRevisionMissing,
      ])
    }

    // Actualités: the production family gate closes the family.
    const actualite = await reader.read({
      family: "actualite",
      slug: "actualite-a",
    })
    expect(actualite.status).toBe("not-public")
    if (actualite.status === "not-public") {
      expect(blockerCodes(actualite.blockers)).toEqual([
        ACTUALITE_BLOCKER_CODES.familyClosed,
      ])
    }

    // Offres d'emploi: revision, opening status, closing date and asOf.
    const offreA = await reader.read(
      { family: "offre-emploi", slug: "offre-a" },
      { asOf }
    )
    expect(offreA).toEqual({
      status: "public",
      document: jobOpening("offre-a", { closingAt: "2099-12-31" }),
    })
    const offreB = await reader.read(
      { family: "offre-emploi", slug: "offre-b" },
      { asOf }
    )
    expect(offreB.status).toBe("not-public")
    if (offreB.status === "not-public") {
      expect(blockerCodes(offreB.blockers)).toEqual([
        OFFRE_EMPLOI_BLOCKER_CODES.openingClosed,
      ])
    }
    const offreC = await reader.read(
      { family: "offre-emploi", slug: "offre-c" },
      { asOf }
    )
    expect(offreC.status).toBe("not-public")
    if (offreC.status === "not-public") {
      expect(blockerCodes(offreC.blockers)).toEqual([
        OFFRE_EMPLOI_BLOCKER_CODES.closingDatePassed,
      ])
    }
    const offreD = await reader.read(
      { family: "offre-emploi", slug: "offre-d" },
      { asOf }
    )
    expect(offreD.status).toBe("not-public")
    if (offreD.status === "not-public") {
      expect(blockerCodes(offreD.blockers)).toEqual([
        OFFRE_EMPLOI_BLOCKER_CODES.publishedRevisionMissing,
      ])
    }

    // The same family snapshot pass serves list() in canonical snapshot order,
    // keeps only public documents and never leaks snapshot state facts.
    expect(await reader.list("rubrique")).toEqual([
      pageDocument("accueil"),
      pageDocument("contact"),
      { key: "mentions-legales", blocks: [] },
    ])
    expect(await reader.list("domaine")).toEqual([
      domainDocument("eclairage-public"),
    ])
    expect(await reader.list("realisation")).toEqual([
      caseStudyDocument("projet-a"),
    ])
    expect(await reader.list("actualite")).toEqual([])
    expect(await reader.list("offre-emploi", { asOf })).toEqual([
      jobOpening("offre-a", { closingAt: "2099-12-31" }),
    ])

    const publicJob = (await reader.list("offre-emploi", { asOf }))[0]
    expect(publicJob).toBeDefined()
    expect(Object.keys(publicJob ?? {})).not.toContain("hasPublishedRevision")
    expect(Object.keys(publicJob ?? {})).not.toContain("openingStatus")
  })

  it("reads and lists all five families under scenario policies", async () => {
    const policies = scenarioPolicySet({
      rubriques: {
        accueil: { open: true },
        contact: { open: false, message: "Contact fermé." },
        "a-propos": { open: true },
      },
      domaines: {
        "eclairage-public": { open: false, message: "Domaine fermé." },
        "energies-renouvelables": { open: true },
        "installations-electriques": { open: true },
      },
      realisations: {
        "projet-a": { open: true },
        "projet-b": { open: false },
        "projet-c": { open: true },
      },
      actualite: { open: true },
      offres: {
        "offre-a": { open: true },
        "offre-b": { open: false },
        "offre-c": { open: true },
        "offre-d": { open: true },
      },
    })
    const source = sourceWith({
      readRubriqueSnapshots: async () => [
        rubriqueSnapshot("accueil"),
        rubriqueSnapshot("contact"),
        rubriqueSnapshot("a-propos"),
      ],
      readDomaineSnapshots: async () => [
        domaineSnapshot("eclairage-public"),
        domaineSnapshot("energies-renouvelables"),
        domaineSnapshot("installations-electriques"),
      ],
      readRealisationSnapshots: async () =>
        realisationFamily([
          realisationSnapshot("projet-a"),
          realisationSnapshot("projet-b"),
          realisationSnapshot("projet-c", { revision: false }),
        ]),
      readActualiteSnapshots: async () => [actualiteSnapshot("actualite-a")],
      readOffreEmploiSnapshots: async () => [
        offreSnapshot("offre-a"),
        offreSnapshot("offre-b"),
        offreSnapshot("offre-c", { closingAt: "2000-01-01" }),
        offreSnapshot("offre-d", { revision: false }),
      ],
    })
    const reader = createPublicationReader(source, policies)
    const asOf = new Date("2026-06-01T12:00:00Z")

    // Scenario gate closes contact even though its state facts are complete.
    const contact = await reader.read({ family: "rubrique", key: "contact" })
    expect(contact.status).toBe("not-public")
    if (contact.status === "not-public") {
      expect(blockerCodes(contact.blockers)).toEqual([
        RUBRIQUE_BLOCKER_CODES.scenarioClosed,
      ])
    }
    expect(await reader.list("rubrique")).toEqual([
      pageDocument("accueil"),
      pageDocument("a-propos"),
    ])

    // Scenario policy closes eclairage-public and opens the P2 domain.
    const eclairage = await reader.read({
      family: "domaine",
      slug: "eclairage-public",
    })
    expect(eclairage.status).toBe("not-public")
    if (eclairage.status === "not-public") {
      expect(blockerCodes(eclairage.blockers)).toEqual([
        DOMAINE_BLOCKER_CODES.scenarioClosed,
      ])
    }
    const energies = await reader.read({
      family: "domaine",
      slug: "energies-renouvelables",
    })
    expect(energies).toEqual({
      status: "public",
      document: domainDocument("energies-renouvelables"),
    })

    const projetA = await reader.read({
      family: "realisation",
      slug: "projet-a",
    })
    expect(projetA.status).toBe("public")
    const projetB = await reader.read({
      family: "realisation",
      slug: "projet-b",
    })
    expect(projetB.status).toBe("not-public")
    if (projetB.status === "not-public") {
      expect(blockerCodes(projetB.blockers)).toEqual([
        REALISATION_BLOCKER_CODES.scenarioClosed,
      ])
    }
    const projetC = await reader.read({
      family: "realisation",
      slug: "projet-c",
    })
    expect(projetC.status).toBe("not-public")
    if (projetC.status === "not-public") {
      expect(blockerCodes(projetC.blockers)).toEqual([
        REALISATION_BLOCKER_CODES.publishedRevisionMissing,
      ])
    }

    const actualite = await reader.read({
      family: "actualite",
      slug: "actualite-a",
    })
    expect(actualite).toEqual({
      status: "public",
      document: actualiteDocument("actualite-a"),
    })
    expect(await reader.list("actualite")).toEqual([
      actualiteDocument("actualite-a"),
    ])

    const offreA = await reader.read(
      { family: "offre-emploi", slug: "offre-a" },
      { asOf }
    )
    expect(offreA.status).toBe("public")
    const offreB = await reader.read(
      { family: "offre-emploi", slug: "offre-b" },
      { asOf }
    )
    expect(offreB.status).toBe("not-public")
    if (offreB.status === "not-public") {
      expect(blockerCodes(offreB.blockers)).toEqual([
        OFFRE_EMPLOI_BLOCKER_CODES.scenarioClosed,
      ])
    }
    expect(await reader.list("offre-emploi", { asOf })).toEqual([
      jobOpening("offre-a"),
    ])

    // A published candidate stays blocked when the family has no member.
    const closedFamilyReader = createPublicationReader(
      sourceWith({
        readRealisationSnapshots: async () =>
          realisationFamily([realisationSnapshot("projet-a")], false),
      }),
      policies
    )
    const closedFamily = await closedFamilyReader.read({
      family: "realisation",
      slug: "projet-a",
    })
    expect(closedFamily.status).toBe("not-public")
    if (closedFamily.status === "not-public") {
      expect(blockerCodes(closedFamily.blockers)).toEqual([
        REALISATION_BLOCKER_CODES.familyClosed,
      ])
    }
    expect(await closedFamilyReader.list("realisation")).toEqual([])
  })

  it("returns unknown for valid subjects absent from the source", async () => {
    const source = sourceWith({
      readRubriqueSnapshots: async () => [rubriqueSnapshot("accueil")],
      readDomaineSnapshots: async () => [domaineSnapshot("eclairage-public")],
      readRealisationSnapshots: async () =>
        realisationFamily([realisationSnapshot("projet-a")]),
      readActualiteSnapshots: async () => [actualiteSnapshot("actualite-a")],
      readOffreEmploiSnapshots: async () => [offreSnapshot("offre-a")],
    })
    const reader = createPublicationReader(source, PRODUCTION_PUBLICATION_POLICIES)

    const absent = [
      await reader.read({ family: "rubrique", key: "contact" }),
      await reader.read({ family: "domaine", slug: "installations-electriques" }),
      await reader.read({ family: "realisation", slug: "projet-inconnu" }),
      await reader.read({ family: "actualite", slug: "actualite-inconnue" }),
      await reader.read({ family: "offre-emploi", slug: "offre-inconnue" }),
    ]
    for (const outcome of absent) {
      expect(outcome).toEqual({ status: "unknown" })
      expect(Object.keys(outcome)).toEqual(["status"])
      expect("document" in outcome).toBe(false)
      expect("blockers" in outcome).toBe(false)
    }
  })

  it("validates unknown and malformed subjects before invoking the ContentSource", async () => {
    const readRubriqueSnapshots = vi.fn(async () => [] as readonly RubriqueSnapshot[])
    const readDomaineSnapshots = vi.fn(async () => [] as readonly DomaineSnapshot[])
    const readRealisationSnapshots = vi.fn(async (): Promise<RealisationFamilySnapshot> => ({
      candidates: [],
      hasPublishedCaseStudy: false,
    }))
    const readActualiteSnapshots = vi.fn(async () => [] as readonly ActualiteSnapshot[])
    const readOffreEmploiSnapshots = vi.fn(async () => [] as readonly OffreEmploiSnapshot[])
    const source = sourceWith({
      readRubriqueSnapshots,
      readDomaineSnapshots,
      readRealisationSnapshots,
      readActualiteSnapshots,
      readOffreEmploiSnapshots,
    })
    const reader = createPublicationReader(source, PRODUCTION_PUBLICATION_POLICIES)

    const malformed = [
      { family: "rubrique", key: "" },
      { family: "rubrique", key: " accueil " },
      { family: "rubrique", key: "/contact" },
      { family: "rubrique", key: "inconnue" },
      { family: "domaine", slug: "" },
      { family: "domaine", slug: " eclairage-public" },
      { family: "domaine", slug: "/domaines-activite/eclairage-public" },
      { family: "domaine", slug: "inconnu" },
      { family: "domaine", slug: "eclairage-public?x=1" },
      { family: "realisation", slug: "" },
      { family: "realisation", slug: " " },
      { family: "realisation", slug: " projet-a " },
      { family: "realisation", slug: "projet/a" },
      { family: "realisation", slug: "projet?a=1" },
      { family: "realisation", slug: "projet#ancre" },
      { family: "realisation", slug: "projet a" },
      { family: "actualite", slug: "" },
      { family: "actualite", slug: "actualite " },
      { family: "actualite", slug: "/actualites" },
      { family: "offre-emploi", slug: "" },
      { family: "offre-emploi", slug: "offre-a " },
      { family: "offre-emploi", slug: "offre/a" },
      { family: "offre-emploi", slug: "offre?x" },
      { family: "offre-emploi", slug: "offre#x" },
      { family: "inconnue", slug: "x" },
      {},
      null,
      undefined,
    ]

    for (const subject of malformed) {
      const outcome = await reader.read(subject as never)
      expect(outcome).toEqual({ status: "unknown" })
    }

    expect(readRubriqueSnapshots).not.toHaveBeenCalled()
    expect(readDomaineSnapshots).not.toHaveBeenCalled()
    expect(readRealisationSnapshots).not.toHaveBeenCalled()
    expect(readActualiteSnapshots).not.toHaveBeenCalled()
    expect(readOffreEmploiSnapshots).not.toHaveBeenCalled()
  })

  it("derives Actualité hasRequiredContent from the raw document inside the reader", async () => {
    const source = sourceWith({
      readActualiteSnapshots: async () => [
        actualiteSnapshot("valide"),
        actualiteSnapshot("titre-blanc", {
          document: actualiteDocument("titre-blanc", { title: "   " }),
        }),
        actualiteSnapshot("sans-blocs", {
          document: actualiteDocument("sans-blocs", { blocks: [] }),
        }),
        actualiteSnapshot("vide", {
          document: actualiteDocument("vide", { title: " ", blocks: [] }),
        }),
        actualiteSnapshot("non-publiee", {
          revision: false,
          document: actualiteDocument("non-publiee", { title: "  " }),
        }),
        actualiteSnapshot("sans-document", { document: null }),
      ],
    })
    const reader = createPublicationReader(
      source,
      scenarioPolicySet({ actualite: { open: true } })
    )

    expect(await reader.read({ family: "actualite", slug: "valide" })).toEqual({
      status: "public",
      document: actualiteDocument("valide"),
    })

    for (const slug of [
      "titre-blanc",
      "sans-blocs",
      "vide",
      "sans-document",
    ]) {
      const outcome = await reader.read({ family: "actualite", slug })
      expect(outcome.status).toBe("not-public")
      if (outcome.status === "not-public") {
        expect(blockerCodes(outcome.blockers), slug).toEqual([
          ACTUALITE_BLOCKER_CODES.requiredContentMissing,
        ])
      }
    }

    const unpublished = await reader.read({
      family: "actualite",
      slug: "non-publiee",
    })
    expect(unpublished.status).toBe("not-public")
    if (unpublished.status === "not-public") {
      expect(blockerCodes(unpublished.blockers)).toEqual([
        ACTUALITE_BLOCKER_CODES.publishedRevisionMissing,
        ACTUALITE_BLOCKER_CODES.requiredContentMissing,
      ])
    }

    expect(await reader.list("actualite")).toEqual([
      actualiteDocument("valide"),
    ])
  })

  it("evaluates offre d'emploi closing dates with explicit asOf boundaries and a fake-clock default", async () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date("2026-06-15T12:00:00Z"))
      const endOfClosingDay = new Date("2026-12-31T23:59:59Z")
      const nextDay = new Date("2027-01-01T00:00:00Z")
      const yesterday = "2026-06-14"
      const tomorrow = "2026-06-16"

      const source = sourceWith({
        readOffreEmploiSnapshots: async () => [
          offreSnapshot("offre-limite", { closingAt: "2026-12-31" }),
          offreSnapshot("offre-sans-date"),
          offreSnapshot("offre-date-invalide", { closingAt: "not-a-date" }),
          offreSnapshot("offre-demain", { closingAt: tomorrow }),
          offreSnapshot("offre-hier", { closingAt: yesterday }),
        ],
      })
      const reader = createPublicationReader(
        source,
        PRODUCTION_PUBLICATION_POLICIES
      )

      const atBoundary = await reader.read(
        { family: "offre-emploi", slug: "offre-limite" },
        { asOf: endOfClosingDay }
      )
      expect(atBoundary.status).toBe("public")

      const afterBoundary = await reader.read(
        { family: "offre-emploi", slug: "offre-limite" },
        { asOf: nextDay }
      )
      expect(afterBoundary.status).toBe("not-public")
      if (afterBoundary.status === "not-public") {
        expect(blockerCodes(afterBoundary.blockers)).toEqual([
          OFFRE_EMPLOI_BLOCKER_CODES.closingDatePassed,
        ])
      }

      expect(
        (
          await reader.read(
            { family: "offre-emploi", slug: "offre-sans-date" },
            { asOf: new Date("2500-01-01T00:00:00Z") }
          )
        ).status
      ).toBe("public")

      const invalidDate = await reader.read(
        { family: "offre-emploi", slug: "offre-date-invalide" },
        { asOf: endOfClosingDay }
      )
      expect(invalidDate.status).toBe("not-public")
      if (invalidDate.status === "not-public") {
        expect(blockerCodes(invalidDate.blockers)).toEqual([
          OFFRE_EMPLOI_BLOCKER_CODES.closingDatePassed,
        ])
      }

      // Omitted asOf evaluates the current call-time clock (fake clock).
      expect(
        (await reader.read({ family: "offre-emploi", slug: "offre-demain" }))
          .status
      ).toBe("public")
      const expiredByDefault = await reader.read({
        family: "offre-emploi",
        slug: "offre-hier",
      })
      expect(expiredByDefault.status).toBe("not-public")
      if (expiredByDefault.status === "not-public") {
        expect(blockerCodes(expiredByDefault.blockers)).toEqual([
          OFFRE_EMPLOI_BLOCKER_CODES.closingDatePassed,
        ])
      }

      // An explicit asOf always overrides the current clock.
      expect(
        (
          await reader.read(
            { family: "offre-emploi", slug: "offre-demain" },
            { asOf: new Date("2500-01-01T00:00:00Z") }
          )
        ).status
      ).toBe("not-public")
      expect(
        (
          await reader.read(
            { family: "offre-emploi", slug: "offre-hier" },
            { asOf: new Date("1999-12-31T23:59:59Z") }
          )
        ).status
      ).toBe("public")

      expect(
        await reader.list("offre-emploi", { asOf: endOfClosingDay })
      ).toEqual([
        jobOpening("offre-limite", { closingAt: "2026-12-31" }),
        jobOpening("offre-sans-date"),
      ])
    } finally {
      vi.useRealTimers()
    }
  })

  it("keeps non-public and unknown outcomes structurally free of documents", async () => {
    const source = sourceWith({
      readRubriqueSnapshots: async () => [
        rubriqueSnapshot("accueil"),
        rubriqueSnapshot("a-propos", { revision: false }),
      ],
    })
    const reader = createPublicationReader(source, PRODUCTION_PUBLICATION_POLICIES)

    const publicOutcome = await reader.read({
      family: "rubrique",
      key: "accueil",
    })
    expect(Object.keys(publicOutcome).sort()).toEqual(["document", "status"])
    expect("blockers" in publicOutcome).toBe(false)

    const notPublic = await reader.read({
      family: "rubrique",
      key: "a-propos",
    })
    expect(Object.keys(notPublic).sort()).toEqual(["blockers", "status"])
    expect("document" in notPublic).toBe(false)

    const unknown = await reader.read({
      family: "rubrique",
      key: "references-et-partenaires",
    })
    expect(unknown).toEqual({ status: "unknown" })
    expect(Object.keys(unknown)).toEqual(["status"])
    expect("document" in unknown).toBe(false)
    expect("blockers" in unknown).toBe(false)
  })

  it("list preserves canonical snapshot order and skips unknown snapshot entries", async () => {
    const source = sourceWith({
      readRubriqueSnapshots: async () => [
        rubriqueSnapshot("contact"),
        rubriqueSnapshot("accueil"),
        rubriqueSnapshot("cle-inconnue" as RubriqueKey),
        rubriqueSnapshot("references-et-partenaires"),
        rubriqueSnapshot("a-propos"),
      ],
      readRealisationSnapshots: async () =>
        realisationFamily([
          realisationSnapshot("projet-b"),
          realisationSnapshot("projet-a"),
        ]),
      readOffreEmploiSnapshots: async () => [
        offreSnapshot("offre-b"),
        offreSnapshot("offre-a"),
      ],
    })
    const reader = createPublicationReader(source, PRODUCTION_PUBLICATION_POLICIES)

    expect(await reader.list("rubrique")).toEqual([
      pageDocument("contact"),
      pageDocument("accueil"),
      pageDocument("a-propos"),
    ])
    expect(await reader.list("realisation")).toEqual([
      caseStudyDocument("projet-b"),
      caseStudyDocument("projet-a"),
    ])
    expect(
      await reader.list("offre-emploi", { asOf: new Date("2026-06-01T00:00:00Z") })
    ).toEqual([jobOpening("offre-b"), jobOpening("offre-a")])
  })
})

/* ------------------------------------------------------------------------- *
 * Hidden-link filtering
 * ------------------------------------------------------------------------- */

describe("PublicationReader — hidden-link filtering", () => {
  it("filters closed Rubrique links from every PageDocument link shape and preserves other links and fields", async () => {
    const rawHeroLinks = [
      { label: "Contact", href: "/contact" },
      { label: "Contact slash", href: "/contact/?utm=1#form" },
      { label: "Refs", href: "/references-et-partenaires" },
      { label: "Refs query", href: "/references-et-partenaires?x=1#y" },
      { label: "Refs trailing", href: "/references-et-partenaires/" },
      { label: "Actus", href: "/actualites" },
      { label: "Moyens", href: "/moyens-et-competences/" },
      { label: "Mail", href: "mailto:contact@hay2010.ma" },
      { label: "Http", href: "http://example.com/references-et-partenaires" },
      { label: "Https", href: "https://example.com/contact" },
      { label: "ProtoRel", href: "//cdn.example.com/contact" },
      {
        label: "Domaine",
        href: "/domaines-activite/eclairage-public",
      },
      { label: "Child", href: "/contact/equipe" },
      { label: "Anchor", href: "#section" },
      { label: "A propos", href: "/a-propos" },
    ]
    const rawPage: PageDocument = {
      key: "accueil",
      title: "Accueil",
      description: "Description",
      metadataTitle: "Meta",
      blocks: [
        {
          kind: "hero",
          headline: "H",
          tagline: "T",
          mediaId: "media-1",
          links: rawHeroLinks,
        },
        {
          kind: "intro",
          paragraphs: ["p"],
          link: { label: "Refs intro", href: "/references-et-partenaires" },
        },
        {
          kind: "credentials",
          title: "Références",
          statement: "s",
          body: "b",
          items: [{ label: "i", description: "d" }],
          link: { label: "Actus cred", href: "/actualites/" },
        },
        {
          kind: "contact-cta",
          title: "T",
          body: "B",
          link: {
            label: "Refs cta",
            href: "/references-et-partenaires#top",
          },
        },
        {
          kind: "contact-cta",
          title: "Open cta",
          link: { label: "Contact cta", href: "/contact/" },
        },
        {
          kind: "sections",
          title: "S",
          items: [{ title: "i", body: "b" }],
        },
      ],
    }
    const rawRubriques = [
      rubriqueSnapshot("accueil", { document: rawPage }),
      rubriqueSnapshot("a-propos"),
      rubriqueSnapshot("contact"),
      rubriqueSnapshot("references-et-partenaires"),
      rubriqueSnapshot("actualites"),
      rubriqueSnapshot("moyens-et-competences"),
    ]
    const reader = createPublicationReader(
      sourceWith({ readRubriqueSnapshots: async () => rawRubriques }),
      PRODUCTION_PUBLICATION_POLICIES
    )

    const outcome = await reader.read({ family: "rubrique", key: "accueil" })
    expect(outcome.status).toBe("public")
    if (outcome.status !== "public") throw new Error("expected public outcome")
    const filtered = outcome.document

    expect(filtered.key).toBe("accueil")
    expect(filtered.title).toBe("Accueil")
    expect(filtered.description).toBe("Description")
    expect(filtered.metadataTitle).toBe("Meta")
    expect(heroLinksIn(filtered)).toEqual([
      { label: "Contact", href: "/contact" },
      { label: "Contact slash", href: "/contact/?utm=1#form" },
      { label: "Mail", href: "mailto:contact@hay2010.ma" },
      { label: "Http", href: "http://example.com/references-et-partenaires" },
      { label: "Https", href: "https://example.com/contact" },
      { label: "ProtoRel", href: "//cdn.example.com/contact" },
      {
        label: "Domaine",
        href: "/domaines-activite/eclairage-public",
      },
      { label: "Child", href: "/contact/equipe" },
      { label: "Anchor", href: "#section" },
      { label: "A propos", href: "/a-propos" },
    ])
    const hero = filtered.blocks[0]
    expect(hero).toMatchObject({ headline: "H", tagline: "T", mediaId: "media-1" })

    expect(filtered.blocks[1]).toEqual({ kind: "intro", paragraphs: ["p"] })
    expect(filtered.blocks[2]).toEqual({
      kind: "credentials",
      title: "Références",
      statement: "s",
      body: "b",
      items: [{ label: "i", description: "d" }],
    })
    expect(filtered.blocks[3]).toEqual({
      kind: "contact-cta",
      title: "T",
      body: "B",
    })
    expect(filtered.blocks[4]).toEqual({
      kind: "contact-cta",
      title: "Open cta",
      link: { label: "Contact cta", href: "/contact/" },
    })
    expect(filtered.blocks[5]).toEqual({
      kind: "sections",
      title: "S",
      items: [{ title: "i", body: "b" }],
    })

    // The raw snapshot document is never mutated by filtering.
    expect(rawPage.blocks[0]).toMatchObject({ links: rawHeroLinks })
    expect(rawHeroLinks).toHaveLength(15)
    const rawIntro = rawPage.blocks[1]
    expect(rawIntro.kind === "intro" && rawIntro.link?.href).toBe(
      "/references-et-partenaires"
    )
  })

  it("filters DomainDocument blocks, ActualiteDocument blocks and CaseStudyDocument.relatedProjects", async () => {
    const rawDomain = domainDocument("eclairage-public", [
      {
        kind: "intro",
        paragraphs: ["p"],
        link: { label: "Refs", href: "/references-et-partenaires" },
      },
      {
        kind: "contact-cta",
        title: "T",
        link: { label: "Contact", href: "/contact/?utm=1#form" },
      },
      {
        kind: "contact-cta",
        title: "Closed cta",
        link: { label: "Actus", href: "/actualites/" },
      },
    ])
    const rawActualite = actualiteDocument("actualite-a", {
      title: "Actualité",
      blocks: [
        {
          kind: "hero",
          headline: "H",
          links: [
            { label: "Refs", href: "/references-et-partenaires/" },
            { label: "Contact", href: "/contact" },
            { label: "Mail", href: "mailto:contact@hay2010.ma" },
          ],
        },
        {
          kind: "intro",
          paragraphs: ["p"],
          link: { label: "Actus", href: "/actualites?x=1#y" },
        },
      ],
    })
    const rawProject = {
      ...caseStudyDocument("projet-a", [
        { label: "Refs", href: "/references-et-partenaires" },
        { label: "Contact", href: "/contact" },
        { label: "Mail", href: "mailto:contact@hay2010.ma" },
        { label: "Https", href: "https://example.com/actualites" },
        { label: "Domaine", href: "/domaines-activite/eclairage-public" },
        { label: "Actus", href: "/actualites/" },
      ]),
      clientName: "Client",
      body: { challenge: "c", solution: "s", results: "r" },
    }
    const rawProjectWithoutRelated = caseStudyDocument("projet-b")
    const rawDomainSnapshots = [domaineSnapshot("eclairage-public", { document: rawDomain })]
    const rawActualiteSnapshots = [
      actualiteSnapshot("actualite-a", { document: rawActualite }),
    ]
    const rawFamily = realisationFamily([
      realisationSnapshot("projet-a", { document: rawProject }),
      realisationSnapshot("projet-b", { document: rawProjectWithoutRelated }),
    ])
    const policies = scenarioPolicySet({
      rubriques: {
        accueil: { open: true },
        contact: { open: true },
        "references-et-partenaires": { open: false },
        actualites: { open: false },
      },
      domaines: {
        "eclairage-public": { open: true },
        "energies-renouvelables": { open: true },
        "installations-electriques": { open: true },
      },
      realisations: {
        "projet-a": { open: true },
        "projet-b": { open: true },
      },
      actualite: { open: true },
    })
    const reader = createPublicationReader(
      sourceWith({
        readRubriqueSnapshots: async () => [
          rubriqueSnapshot("accueil"),
          rubriqueSnapshot("contact"),
          rubriqueSnapshot("references-et-partenaires"),
          rubriqueSnapshot("actualites"),
        ],
        readDomaineSnapshots: async () => rawDomainSnapshots,
        readActualiteSnapshots: async () => rawActualiteSnapshots,
        readRealisationSnapshots: async () => rawFamily,
      }),
      policies
    )

    const domainOutcome = await reader.read({
      family: "domaine",
      slug: "eclairage-public",
    })
    expect(domainOutcome.status).toBe("public")
    if (domainOutcome.status !== "public") throw new Error("expected public")
    expect(domainOutcome.document.slug).toBe("eclairage-public")
    expect(domainOutcome.document.title).toBe("eclairage-public title")
    expect(domainOutcome.document.summary).toBe("eclairage-public summary")
    expect(domainOutcome.document.blocks).toEqual([
      { kind: "intro", paragraphs: ["p"] },
      {
        kind: "contact-cta",
        title: "T",
        link: { label: "Contact", href: "/contact/?utm=1#form" },
      },
      { kind: "contact-cta", title: "Closed cta" },
    ])
    expect(rawDomain.blocks[0]).toMatchObject({
      kind: "intro",
      link: { label: "Refs", href: "/references-et-partenaires" },
    })

    const actualiteOutcome = await reader.read({
      family: "actualite",
      slug: "actualite-a",
    })
    expect(actualiteOutcome.status).toBe("public")
    if (actualiteOutcome.status !== "public") throw new Error("expected public")
    expect(actualiteOutcome.document.slug).toBe("actualite-a")
    expect(actualiteOutcome.document.title).toBe("Actualité")
    expect(actualiteOutcome.document.blocks).toEqual([
      {
        kind: "hero",
        headline: "H",
        links: [
          { label: "Contact", href: "/contact" },
          { label: "Mail", href: "mailto:contact@hay2010.ma" },
        ],
      },
      { kind: "intro", paragraphs: ["p"] },
    ])
    expect(await reader.list("actualite")).toEqual([
      {
        ...rawActualite,
        blocks: [
          {
            kind: "hero",
            headline: "H",
            links: [
              { label: "Contact", href: "/contact" },
              { label: "Mail", href: "mailto:contact@hay2010.ma" },
            ],
          },
          { kind: "intro", paragraphs: ["p"] },
        ],
      },
    ])
    expect(rawActualite.blocks[0]).toMatchObject({
      links: expect.arrayContaining([
        { label: "Refs", href: "/references-et-partenaires/" },
      ]),
    })

    const projectOutcome = await reader.read({
      family: "realisation",
      slug: "projet-a",
    })
    expect(projectOutcome.status).toBe("public")
    if (projectOutcome.status !== "public") throw new Error("expected public")
    expect(projectOutcome.document).toEqual({
      ...rawProject,
      relatedProjects: [
        { label: "Contact", href: "/contact" },
        { label: "Mail", href: "mailto:contact@hay2010.ma" },
        { label: "Https", href: "https://example.com/actualites" },
        { label: "Domaine", href: "/domaines-activite/eclairage-public" },
      ],
    })
    expect(rawProject.relatedProjects).toHaveLength(6)
    const projectWithout = await reader.read({
      family: "realisation",
      slug: "projet-b",
    })
    expect(projectWithout).toEqual({
      status: "public",
      document: rawProjectWithoutRelated,
    })
  })

  it("uses the injected policy set and never recurses on self or mutual links", async () => {
    const readRubriqueSnapshots = vi.fn(async (): Promise<readonly RubriqueSnapshot[]> => [
      rubriqueSnapshot("accueil", {
        document: pageDocument("accueil", [
          {
            kind: "hero",
            headline: "Accueil",
            links: [
              { label: "Self", href: "/" },
              { label: "Self query", href: "/?x=1" },
              { label: "A propos", href: "/a-propos" },
              { label: "Contact", href: "/contact" },
              { label: "Contact slash", href: "/contact/?utm=1" },
              { label: "Refs", href: "/references-et-partenaires" },
            ],
          },
        ]),
      }),
      rubriqueSnapshot("a-propos", {
        document: pageDocument("a-propos", [
          {
            kind: "hero",
            headline: "A propos",
            links: [
              { label: "Self", href: "/a-propos" },
              { label: "Accueil", href: "/" },
              { label: "Refs", href: "/references-et-partenaires" },
            ],
          },
        ]),
      }),
      rubriqueSnapshot("contact", {
        document: pageDocument("contact", [
          {
            kind: "hero",
            headline: "Contact",
            links: [
              { label: "Self", href: "/contact/" },
              { label: "A propos", href: "/a-propos" },
              { label: "Actus", href: "/actualites" },
            ],
          },
        ]),
      }),
      rubriqueSnapshot("references-et-partenaires", {
        document: pageDocument("references-et-partenaires", [
          {
            kind: "hero",
            headline: "Refs",
            links: [
              { label: "Accueil", href: "/" },
              { label: "Contact", href: "/contact" },
            ],
          },
        ]),
      }),
      rubriqueSnapshot("actualites", {
        document: pageDocument("actualites", [
          {
            kind: "hero",
            headline: "Actus",
            links: [{ label: "Contact", href: "/contact" }],
          },
        ]),
      }),
    ])
    const source = sourceWith({ readRubriqueSnapshots })
    const openContact = scenarioPolicySet({
      rubriques: {
        accueil: { open: true },
        "a-propos": { open: true },
        contact: { open: true },
        "references-et-partenaires": { open: false },
        actualites: { open: false },
      },
    })
    const reader = createPublicationReader(source, openContact)

    const accueil = await reader.read({ family: "rubrique", key: "accueil" })
    expect(accueil.status).toBe("public")
    if (accueil.status !== "public") throw new Error("expected public")
    expect(heroLinksIn(accueil.document)).toEqual([
      { label: "Self", href: "/" },
      { label: "Self query", href: "/?x=1" },
      { label: "A propos", href: "/a-propos" },
      { label: "Contact", href: "/contact" },
      { label: "Contact slash", href: "/contact/?utm=1" },
    ])

    const aPropos = await reader.read({
      family: "rubrique",
      key: "a-propos",
    })
    expect(aPropos.status).toBe("public")
    if (aPropos.status !== "public") throw new Error("expected public")
    expect(heroLinksIn(aPropos.document)).toEqual([
      { label: "Self", href: "/a-propos" },
      { label: "Accueil", href: "/" },
    ])

    const contact = await reader.read({ family: "rubrique", key: "contact" })
    expect(contact.status).toBe("public")
    if (contact.status !== "public") throw new Error("expected public")
    expect(heroLinksIn(contact.document)).toEqual([
      { label: "Self", href: "/contact/" },
      { label: "A propos", href: "/a-propos" },
    ])

    const listed = await reader.list("rubrique")
    expect(listed.map((document) => document.key)).toEqual([
      "accueil",
      "a-propos",
      "contact",
    ])
    expect(heroLinksIn(listed[0])).toHaveLength(5)
    expect(heroLinksIn(listed[1])).toHaveLength(2)
    expect(heroLinksIn(listed[2])).toHaveLength(2)
    expect(readRubriqueSnapshots).toHaveBeenCalledTimes(1)

    // The same source read with a different injected policy set strips
    // /contact because that reader closes the Contact rubrique.
    const closeContact = scenarioPolicySet({
      rubriques: {
        accueil: { open: true },
        "a-propos": { open: true },
        contact: { open: false },
        "references-et-partenaires": { open: false },
        actualites: { open: false },
      },
    })
    const otherReader = createPublicationReader(source, closeContact)
    const otherAccueil = await otherReader.read({
      family: "rubrique",
      key: "accueil",
    })
    expect(otherAccueil.status).toBe("public")
    if (otherAccueil.status !== "public") throw new Error("expected public")
    expect(heroLinksIn(otherAccueil.document)).toEqual([
      { label: "Self", href: "/" },
      { label: "Self query", href: "/?x=1" },
      { label: "A propos", href: "/a-propos" },
    ])
  })

  it("computes the public Rubrique set lazily only when a document links to a Rubrique route", async () => {
    const readRubriqueSnapshots = vi.fn(async () => [] as readonly RubriqueSnapshot[])
    const readDomaineSnapshots = vi.fn(async () => [
      domaineSnapshot(
        "eclairage-public",
        {
          document: domainDocument("eclairage-public", [
            {
              kind: "hero",
              headline: "H",
              links: [
                { label: "Mail", href: "mailto:contact@hay2010.ma" },
                { label: "Https", href: "https://example.com/contact" },
                { label: "Http", href: "http://example.com/actualites" },
                {
                  label: "Domaine",
                  href: "/domaines-activite/eclairage-public",
                },
                { label: "Child", href: "/contact/equipe" },
                { label: "Anchor", href: "#section" },
                { label: "ProtoRel", href: "//cdn.example.com/contact" },
              ],
            },
          ]),
        }
      ),
    ])
    const readRealisationSnapshots = vi.fn(async () =>
      realisationFamily([
        realisationSnapshot("projet-a", {
          document: caseStudyDocument("projet-a", [
            { label: "Mail", href: "mailto:contact@hay2010.ma" },
            { label: "Domaine", href: "/domaines-activite/eclairage-public" },
            { label: "Child", href: "/realisations/projet-b" },
          ]),
        }),
      ])
    )
    const reader = createPublicationReader(
      sourceWith({
        readRubriqueSnapshots,
        readDomaineSnapshots,
        readRealisationSnapshots,
      }),
      PRODUCTION_PUBLICATION_POLICIES
    )

    const domaine = await reader.read({
      family: "domaine",
      slug: "eclairage-public",
    })
    expect(domaine.status).toBe("public")
    const projet = await reader.read({
      family: "realisation",
      slug: "projet-a",
    })
    expect(projet.status).toBe("public")
    expect(readRubriqueSnapshots).not.toHaveBeenCalled()
  })
})

/* ------------------------------------------------------------------------- *
 * Memoisation, error propagation and invariants
 * ------------------------------------------------------------------------- */

describe("PublicationReader — memoisation and errors", () => {
  it("coalesces one snapshot read per family across concurrent read/list calls and never shares between readers", async () => {
    const readRubriqueSnapshots = vi.fn(async () => [
      rubriqueSnapshot("accueil"),
      rubriqueSnapshot("contact"),
    ])
    const readDomaineSnapshots = vi.fn(async () => [
      domaineSnapshot("eclairage-public"),
    ])
    const readRealisationSnapshots = vi.fn(async () =>
      realisationFamily([realisationSnapshot("projet-a")])
    )
    const readActualiteSnapshots = vi.fn(async () => [
      actualiteSnapshot("actualite-a"),
    ])
    const readOffreEmploiSnapshots = vi.fn(async () => [offreSnapshot("offre-a")])
    const source = sourceWith({
      readRubriqueSnapshots,
      readDomaineSnapshots,
      readRealisationSnapshots,
      readActualiteSnapshots,
      readOffreEmploiSnapshots,
    })
    const reader = createPublicationReader(source, PRODUCTION_PUBLICATION_POLICIES)
    const asOf = new Date("2026-06-01T12:00:00Z")

    const [
      accueil,
      rubriques,
      contact,
      domaine,
      domaines,
      projet,
      realisations,
      actualite,
      actualites,
      offre,
      offres,
    ] = await Promise.all([
      reader.read({ family: "rubrique", key: "accueil" }),
      reader.list("rubrique"),
      reader.read({ family: "rubrique", key: "contact" }),
      reader.read({ family: "domaine", slug: "eclairage-public" }),
      reader.list("domaine"),
      reader.read({ family: "realisation", slug: "projet-a" }),
      reader.list("realisation"),
      reader.read({ family: "actualite", slug: "actualite-a" }),
      reader.list("actualite"),
      reader.read({ family: "offre-emploi", slug: "offre-a" }, { asOf }),
      reader.list("offre-emploi", { asOf }),
    ])

    expect(accueil.status).toBe("public")
    expect(contact.status).toBe("public")
    expect(rubriques).toHaveLength(2)
    expect(domaine.status).toBe("public")
    expect(domaines).toHaveLength(1)
    expect(projet.status).toBe("public")
    expect(realisations).toHaveLength(1)
    expect(actualite.status).toBe("not-public")
    expect(actualites).toEqual([])
    expect(offre.status).toBe("public")
    expect(offres).toHaveLength(1)

    expect(readRubriqueSnapshots).toHaveBeenCalledTimes(1)
    expect(readDomaineSnapshots).toHaveBeenCalledTimes(1)
    expect(readRealisationSnapshots).toHaveBeenCalledTimes(1)
    expect(readActualiteSnapshots).toHaveBeenCalledTimes(1)
    expect(readOffreEmploiSnapshots).toHaveBeenCalledTimes(1)

    // Repeated sequential reads reuse the same per-reader promises.
    await reader.read({ family: "rubrique", key: "accueil" })
    await reader.list("rubrique")
    await reader.read({ family: "domaine", slug: "eclairage-public" })
    expect(readRubriqueSnapshots).toHaveBeenCalledTimes(1)
    expect(readDomaineSnapshots).toHaveBeenCalledTimes(1)

    // A second reader over the same source gets its own snapshot pass.
    const secondReader = createPublicationReader(
      source,
      PRODUCTION_PUBLICATION_POLICIES
    )
    expect(
      (await secondReader.read({ family: "rubrique", key: "accueil" })).status
    ).toBe("public")
    expect(
      (await secondReader.read({ family: "domaine", slug: "eclairage-public" }))
        .status
    ).toBe("public")
    expect(readRubriqueSnapshots).toHaveBeenCalledTimes(2)
    expect(readDomaineSnapshots).toHaveBeenCalledTimes(2)
    expect(readRealisationSnapshots).toHaveBeenCalledTimes(1)
    expect(readActualiteSnapshots).toHaveBeenCalledTimes(1)
    expect(readOffreEmploiSnapshots).toHaveBeenCalledTimes(1)
  })

  it("shares the Rubrique snapshot pass between hidden-link filtering and later rubrique reads/lists", async () => {
    const readRubriqueSnapshots = vi.fn(async () => [
      rubriqueSnapshot("accueil"),
      rubriqueSnapshot("contact"),
      rubriqueSnapshot("references-et-partenaires"),
    ])
    const readDomaineSnapshots = vi.fn(async () => [
      domaineSnapshot("eclairage-public", {
        document: domainDocument("eclairage-public", [
          {
            kind: "contact-cta",
            title: "T",
            link: { label: "Refs", href: "/references-et-partenaires" },
          },
          {
            kind: "contact-cta",
            title: "Contact",
            link: { label: "Contact", href: "/contact" },
          },
        ]),
      }),
    ])
    const source = sourceWith({
      readRubriqueSnapshots,
      readDomaineSnapshots,
    })
    const reader = createPublicationReader(source, PRODUCTION_PUBLICATION_POLICIES)

    const domaine = await reader.read({
      family: "domaine",
      slug: "eclairage-public",
    })
    expect(domaine.status).toBe("public")
    if (domaine.status !== "public") throw new Error("expected public")
    expect(domaine.document.blocks).toEqual([
      { kind: "contact-cta", title: "T" },
      {
        kind: "contact-cta",
        title: "Contact",
        link: { label: "Contact", href: "/contact" },
      },
    ])
    expect(readRubriqueSnapshots).toHaveBeenCalledTimes(1)

    await reader.list("rubrique")
    await reader.read({ family: "rubrique", key: "accueil" })
    expect(readRubriqueSnapshots).toHaveBeenCalledTimes(1)
    expect(readDomaineSnapshots).toHaveBeenCalledTimes(1)
  })

  it("propagates every family's source error unchanged and retries after eviction", async () => {
    const failure = new Error("state storage unavailable")
    const openPolicies = scenarioPolicySet({
      rubriques: { accueil: { open: true } },
      domaines: { "eclairage-public": { open: true } },
      realisations: { "projet-a": { open: true } },
      actualite: { open: true },
      offres: { "offre-a": { open: true } },
    })

    const cases = [
      {
        family: "rubrique" as const,
        subject: { family: "rubrique" as const, key: "accueil" },
        snapshotName: "readRubriqueSnapshots",
        load: async () => [rubriqueSnapshot("accueil")],
      },
      {
        family: "domaine" as const,
        subject: { family: "domaine" as const, slug: "eclairage-public" },
        snapshotName: "readDomaineSnapshots",
        load: async () => [domaineSnapshot("eclairage-public")],
      },
      {
        family: "realisation" as const,
        subject: { family: "realisation" as const, slug: "projet-a" },
        snapshotName: "readRealisationSnapshots",
        load: async () => realisationFamily([realisationSnapshot("projet-a")]),
      },
      {
        family: "actualite" as const,
        subject: { family: "actualite" as const, slug: "actualite-a" },
        snapshotName: "readActualiteSnapshots",
        load: async () => [actualiteSnapshot("actualite-a")],
      },
      {
        family: "offre-emploi" as const,
        subject: { family: "offre-emploi" as const, slug: "offre-a" },
        snapshotName: "readOffreEmploiSnapshots",
        load: async () => [offreSnapshot("offre-a")],
      },
    ] as const

    for (const testCase of cases) {
      let failNext = true
      const method = vi.fn(async () => {
        if (failNext) {
          failNext = false
          throw failure
        }
        return testCase.load()
      })
      const reader = createPublicationReader(
        sourceWith({ [testCase.snapshotName]: method } as Partial<ContentSource>),
        openPolicies
      )

      let caught: unknown
      try {
        await reader.read(testCase.subject)
      } catch (error) {
        caught = error
      }
      expect(caught, `${testCase.family} error identity`).toBe(failure)
      expect(method).toHaveBeenCalledTimes(1)

      const retried = await reader.read(testCase.subject)
      expect(retried.status, `${testCase.family} retry`).toBe("public")
      expect(method).toHaveBeenCalledTimes(2)
    }
  })

  it("propagates a lazy source resolver error unchanged and retries after eviction", async () => {
    const failure = new Error("resolver failed")
    const source = sourceWith({
      readRubriqueSnapshots: async () => [rubriqueSnapshot("accueil")],
    })
    let attempts = 0
    const resolver = vi.fn(async () => {
      attempts += 1
      if (attempts === 1) throw failure
      return source
    })
    const reader = createPublicationReader(
      resolver,
      PRODUCTION_PUBLICATION_POLICIES
    )

    let caught: unknown
    try {
      await reader.read({ family: "rubrique", key: "accueil" })
    } catch (error) {
      caught = error
    }
    expect(caught).toBe(failure)
    expect(resolver).toHaveBeenCalledTimes(1)

    const retried = await reader.read({ family: "rubrique", key: "accueil" })
    expect(retried.status).toBe("public")
    expect(resolver).toHaveBeenCalledTimes(2)
  })

  it("evicts a rejected public Rubrique set so hidden-link filtering can retry", async () => {
    const failure = new Error("rubrique snapshot failed")
    let failNext = true
    const readRubriqueSnapshots = vi.fn(async () => {
      if (failNext) {
        failNext = false
        throw failure
      }
      return [rubriqueSnapshot("accueil"), rubriqueSnapshot("references-et-partenaires")]
    })
    const readDomaineSnapshots = vi.fn(async () => [
      domaineSnapshot("eclairage-public", {
        document: domainDocument("eclairage-public", [
          {
            kind: "contact-cta",
            title: "T",
            link: { label: "Refs", href: "/references-et-partenaires" },
          },
        ]),
      }),
    ])
    const reader = createPublicationReader(
      sourceWith({ readRubriqueSnapshots, readDomaineSnapshots }),
      PRODUCTION_PUBLICATION_POLICIES
    )

    let caught: unknown
    try {
      await reader.read({ family: "domaine", slug: "eclairage-public" })
    } catch (error) {
      caught = error
    }
    expect(caught).toBe(failure)
    expect(readRubriqueSnapshots).toHaveBeenCalledTimes(1)

    const retried = await reader.read({
      family: "domaine",
      slug: "eclairage-public",
    })
    expect(retried.status).toBe("public")
    if (retried.status !== "public") throw new Error("expected public")
    expect(retried.document.blocks).toEqual([
      { kind: "contact-cta", title: "T" },
    ])
    expect(readRubriqueSnapshots).toHaveBeenCalledTimes(2)
    expect(readDomaineSnapshots).toHaveBeenCalledTimes(1)
  })

  it("skips hidden-link filtering only when asked while default reads still filter and propagate Rubrique failures", async () => {
    const failure = new Error("rubrique snapshot failed")
    const readRubriqueSnapshots = vi.fn(async () => {
      throw failure
    })
    const linkedDomain = domainDocument("eclairage-public", [
      {
        kind: "contact-cta",
        title: "À propos",
        link: { label: "À propos", href: "/a-propos" },
      },
    ])
    const linkedProject = caseStudyDocument("projet-a", [
      { label: "À propos", href: "/a-propos" },
    ])
    const reader = createPublicationReader(
      sourceWith({
        readRubriqueSnapshots,
        readDomaineSnapshots: async () => [
          domaineSnapshot("eclairage-public", { document: linkedDomain }),
        ],
        readRealisationSnapshots: async () =>
          realisationFamily([
            realisationSnapshot("projet-a", { document: linkedProject }),
          ]),
      }),
      PRODUCTION_PUBLICATION_POLICIES
    )

    await expect(
      reader.read({ family: "domaine", slug: "eclairage-public" })
    ).rejects.toBe(failure)
    await expect(reader.list("domaine")).rejects.toBe(failure)
    await expect(
      reader.read({ family: "realisation", slug: "projet-a" })
    ).rejects.toBe(failure)
    await expect(reader.list("realisation")).rejects.toBe(failure)
    expect(readRubriqueSnapshots).toHaveBeenCalledTimes(4)

    await expect(
      reader.read(
        { family: "domaine", slug: "eclairage-public" },
        { filterHiddenLinks: false }
      )
    ).resolves.toEqual({ status: "public", document: linkedDomain })
    await expect(
      reader.list("domaine", { filterHiddenLinks: false })
    ).resolves.toEqual([linkedDomain])
    await expect(
      reader.list("realisation", { filterHiddenLinks: false })
    ).resolves.toEqual([linkedProject])
    expect(readRubriqueSnapshots).toHaveBeenCalledTimes(4)
  })

  it("throws a clear invariant error when a full read or list returns state-required", async () => {
    const unprovenPolicySet: PublicationPolicySet = {
      ...PRODUCTION_PUBLICATION_POLICIES,
      rubrique: {
        family: "rubrique",
        conditions: [
          ...PRODUCTION_PUBLICATION_POLICIES.rubrique.conditions,
          {
            code: "test.unproven",
            kind: "record",
            message: "unproven state fact",
            isMet: () => undefined,
          },
        ],
      },
    }
    const source = sourceWith({
      readRubriqueSnapshots: async () => [rubriqueSnapshot("accueil")],
      readDomaineSnapshots: async () => [
        domaineSnapshot("eclairage-public", {
          document: domainDocument("eclairage-public", [
            {
              kind: "hero",
              headline: "H",
              links: [{ label: "Accueil", href: "/" }],
            },
          ]),
        }),
      ],
    })
    const reader = createPublicationReader(source, unprovenPolicySet)

    await expect(
      reader.read({ family: "rubrique", key: "accueil" })
    ).rejects.toThrow(/invariant/i)
    await expect(reader.list("rubrique")).rejects.toThrow(/invariant/i)
    // The public-Rubrique-set evaluation used by hidden-link filtering has
    // the same invariant: it never guesses public or not-public.
    await expect(
      reader.read({ family: "domaine", slug: "eclairage-public" })
    ).rejects.toThrow(/invariant/i)
  })

  it("throws an invariant error when a public decision has no raw document", async () => {
    const openPolicySet: PublicationPolicySet = {
      ...PRODUCTION_PUBLICATION_POLICIES,
      rubrique: {
        family: "rubrique",
        conditions: [
          {
            code: "test.open",
            kind: "code",
            message: "open",
            isMet: () => true,
          },
        ],
      },
    }
    const source = sourceWith({
      readRubriqueSnapshots: async () => [
        rubriqueSnapshot("accueil", { document: null }),
      ],
    })
    const reader = createPublicationReader(source, openPolicySet)

    await expect(
      reader.read({ family: "rubrique", key: "accueil" })
    ).rejects.toThrow(/invariant/i)
    await expect(reader.list("rubrique")).rejects.toThrow(/invariant/i)
  })
})
