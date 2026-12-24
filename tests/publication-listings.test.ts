/**
 * The public listings for offres d'emploi and Actualités (#169, #203/#207).
 *
 * Driven directly through the deepened Publication reader with an in-memory
 * `ContentSource`, explicit policy sets and explicit `asOf` dates. There is no
 * module mock on the content seam: the source supplies raw snapshot facts and
 * documents; the reader owns the Actualités family gate, Published revision,
 * required-content derivation, closing-date evaluation and hidden-link
 * filtering, and exposes public documents only.
 */
import { describe, expect, it, vi } from "vitest"

import {
  ACTUALITE_BLOCKER_CODES,
  OFFRE_EMPLOI_BLOCKER_CODES,
  scenarioActualitePublicationPolicy,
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
  ContentBlock,
  ContentLink,
  ContentSource,
  JobOpening,
  OffreEmploiSnapshot,
  PageDocument,
  RubriqueSnapshot,
} from "../lib/content/types"

/* ------------------------------------------------------------------------- *
 * In-memory ContentSource double and snapshot builders
 * ------------------------------------------------------------------------- */

const unusedLegacy = async (): Promise<never> => {
  throw new Error("the reader must never call a legacy ContentSource method")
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

function jobOpening(
  slug: string,
  overrides: Partial<JobOpening> = {}
): JobOpening {
  return {
    slug,
    title: `Poste ${slug}`,
    contractType: "CDI",
    location: "Rabat",
    summary: `Résumé ${slug}`,
    ...overrides,
  }
}

function offreSnapshot(
  slug: string,
  options: {
    revision?: boolean
    openingStatus?: "open" | "closed"
    closingAt?: string
    document?: JobOpening
  } = {}
): OffreEmploiSnapshot {
  const closingAt = options.closingAt ?? options.document?.closingAt
  return {
    slug,
    hasPublishedRevision: options.revision ?? true,
    document:
      options.document ??
      jobOpening(slug, closingAt !== undefined ? { closingAt } : {}),
    openingStatus: options.openingStatus ?? "open",
    ...(closingAt !== undefined ? { closingAt } : {}),
  }
}

function actualiteDocument(
  slug: string,
  options: {
    title?: string
    blocks?: readonly ContentBlock[]
    publishedAt?: string
  } = {}
): ActualiteDocument {
  return {
    slug,
    title: options.title ?? `Actualité ${slug}`,
    ...(options.publishedAt !== undefined
      ? { publishedAt: options.publishedAt }
      : {}),
    blocks: options.blocks ?? [
      { kind: "intro", paragraphs: ["Contenu de l’actualité."] },
    ],
  }
}

function actualiteSnapshot(
  slug: string,
  options: {
    revision?: boolean
    document?: ActualiteDocument | null
  } = {}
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

function rubriqueSnapshot(key: string, document: PageDocument | null): RubriqueSnapshot {
  return { key: key as RubriqueSnapshot["key"], hasPublishedRevision: true, document }
}

const OPENED_ACTUALITES_POLICIES: PublicationPolicySet = {
  ...PRODUCTION_PUBLICATION_POLICIES,
  actualite: scenarioActualitePublicationPolicy({ open: true }),
}

function blockerCodes(blockers: readonly PublicationBlocker[]): string[] {
  return blockers.map((blocker) => blocker.code)
}

function isoDay(offsetDays: number): string {
  return new Date(Date.now() + offsetDays * 86_400_000)
    .toISOString()
    .slice(0, 10)
}

/* ------------------------------------------------------------------------- *
 * Offres d'emploi
 * ------------------------------------------------------------------------- */

describe("public listing — offres d'emploi", () => {
  const asOf = new Date("2026-12-15T12:00:00.000Z")

  const jobSnapshots: readonly OffreEmploiSnapshot[] = [
    {
      slug: "offre-vedette",
      hasPublishedRevision: true,
      openingStatus: "open",
      document: {
        slug: "offre-vedette",
        title: "Offre vedette",
        contractType: "CDI",
        location: "Rabat",
        department: "Réseaux électriques",
        experience: "2 ans d’expérience",
        summary: "Une offre mise en avant.",
        postedAt: "2026-11-01",
      },
    },
    {
      slug: "offre-publique",
      hasPublishedRevision: true,
      openingStatus: "open",
      closingAt: "2026-12-31",
      document: {
        slug: "offre-publique",
        title: "Offre publique",
        contractType: "CDI",
        location: "Rabat",
        summary: "Une offre ouverte et publiée.",
        postedAt: "2026-12-01",
        closingAt: "2026-12-31",
      },
    },
    {
      slug: "offre-brouillon",
      hasPublishedRevision: false,
      openingStatus: "open",
      document: {
        slug: "offre-brouillon",
        title: "Offre brouillon",
        contractType: "CDI",
        location: "Rabat",
        summary: "Sans révision publiée.",
        postedAt: "2026-12-02",
      },
    },
    {
      slug: "offre-fermee",
      hasPublishedRevision: true,
      openingStatus: "closed",
      document: {
        slug: "offre-fermee",
        title: "Offre fermée",
        contractType: "CDI",
        location: "Rabat",
        summary: "Opening state closed.",
        postedAt: "2026-12-03",
      },
    },
    {
      slug: "offre-echue",
      hasPublishedRevision: true,
      openingStatus: "open",
      closingAt: "2026-12-14",
      document: {
        slug: "offre-echue",
        title: "Offre échue",
        contractType: "CDI",
        location: "Rabat",
        summary: "Date de clôture dépassée.",
        postedAt: "2026-12-04",
        closingAt: "2026-12-14",
      },
    },
    {
      slug: "offre-sans-date",
      hasPublishedRevision: true,
      openingStatus: "open",
      document: {
        slug: "offre-sans-date",
        title: "Offre sans date",
        contractType: "CDD",
        location: "Rabat",
        summary: "Aucune date de clôture.",
        postedAt: "2026-11-30",
      },
    },
  ]

  function jobsReader() {
    return createPublicationReader(
      sourceWith({ readOffreEmploiSnapshots: async () => jobSnapshots }),
      PRODUCTION_PUBLICATION_POLICIES
    )
  }

  it("lists only open, published, unexpired openings, preserving snapshot order and public fields", async () => {
    const openings = await jobsReader().list("offre-emploi", { asOf })

    expect(openings).toEqual([
      {
        slug: "offre-vedette",
        title: "Offre vedette",
        contractType: "CDI",
        location: "Rabat",
        department: "Réseaux électriques",
        experience: "2 ans d’expérience",
        summary: "Une offre mise en avant.",
        postedAt: "2026-11-01",
      },
      {
        slug: "offre-publique",
        title: "Offre publique",
        contractType: "CDI",
        location: "Rabat",
        summary: "Une offre ouverte et publiée.",
        postedAt: "2026-12-01",
        closingAt: "2026-12-31",
      },
      {
        slug: "offre-sans-date",
        title: "Offre sans date",
        contractType: "CDD",
        location: "Rabat",
        summary: "Aucune date de clôture.",
        postedAt: "2026-11-30",
      },
    ])
    for (const opening of openings) {
      expect("hasPublishedRevision" in opening).toBe(false)
      expect("openingStatus" in opening).toBe(false)
    }
  })

  it("evaluates the closing-date boundary with the caller's explicit date", async () => {
    const atEndOfDay = await jobsReader().list("offre-emploi", {
      asOf: new Date("2026-12-31T23:59:59.000Z"),
    })
    expect(atEndOfDay.map((opening) => opening.slug)).toContain("offre-publique")

    const afterClosing = await jobsReader().list("offre-emploi", {
      asOf: new Date("2027-01-01T00:00:00.000Z"),
    })
    expect(afterClosing.map((opening) => opening.slug)).not.toContain(
      "offre-publique"
    )
    expect(afterClosing.map((opening) => opening.slug)).toEqual([
      "offre-vedette",
      "offre-sans-date",
    ])
  })

  it("evaluates the call-time clock when asOf is omitted", async () => {
    const reader = createPublicationReader(
      sourceWith({
        readOffreEmploiSnapshots: async () => [
          offreSnapshot("offre-hier", { closingAt: isoDay(-1) }),
          offreSnapshot("offre-demain", { closingAt: isoDay(1) }),
          offreSnapshot("offre-sans-date"),
        ],
      }),
      PRODUCTION_PUBLICATION_POLICIES
    )

    expect(
      (await reader.list("offre-emploi")).map((opening) => opening.slug)
    ).toEqual(["offre-demain", "offre-sans-date"])
  })

  it("reads one opening outcome and returns unknown for absent or malformed slugs", async () => {
    const readOffreEmploiSnapshots = vi.fn(async () => jobSnapshots)
    const reader = createPublicationReader(
      sourceWith({ readOffreEmploiSnapshots }),
      PRODUCTION_PUBLICATION_POLICIES
    )

    const publicOutcome = await reader.read(
      { family: "offre-emploi", slug: "offre-publique" },
      { asOf }
    )
    expect(publicOutcome).toEqual({
      status: "public",
      document: {
        slug: "offre-publique",
        title: "Offre publique",
        contractType: "CDI",
        location: "Rabat",
        summary: "Une offre ouverte et publiée.",
        postedAt: "2026-12-01",
        closingAt: "2026-12-31",
      },
    })
    if (publicOutcome.status === "public") {
      expect("hasPublishedRevision" in publicOutcome.document).toBe(false)
      expect("openingStatus" in publicOutcome.document).toBe(false)
    }

    const draft = await reader.read(
      { family: "offre-emploi", slug: "offre-brouillon" },
      { asOf }
    )
    expect(draft.status).toBe("not-public")
    if (draft.status === "not-public") {
      expect(blockerCodes(draft.blockers)).toEqual([
        OFFRE_EMPLOI_BLOCKER_CODES.publishedRevisionMissing,
      ])
    }
    expect("document" in draft).toBe(false)

    const closed = await reader.read(
      { family: "offre-emploi", slug: "offre-fermee" },
      { asOf }
    )
    expect(closed.status).toBe("not-public")
    if (closed.status === "not-public") {
      expect(blockerCodes(closed.blockers)).toEqual([
        OFFRE_EMPLOI_BLOCKER_CODES.openingClosed,
      ])
    }

    const expired = await reader.read(
      { family: "offre-emploi", slug: "offre-echue" },
      { asOf }
    )
    expect(expired.status).toBe("not-public")
    if (expired.status === "not-public") {
      expect(blockerCodes(expired.blockers)).toEqual([
        OFFRE_EMPLOI_BLOCKER_CODES.closingDatePassed,
      ])
    }

    const beforeAnySnapshotRead = readOffreEmploiSnapshots.mock.calls.length
    for (const slug of ["", "offre/a", " offre-publique "]) {
      expect(
        await reader.read({ family: "offre-emploi", slug }, { asOf })
      ).toEqual({ status: "unknown" })
    }
    expect(readOffreEmploiSnapshots.mock.calls.length).toBe(
      beforeAnySnapshotRead
    )

    const absent = await reader.read(
      { family: "offre-emploi", slug: "offre-inexistante" },
      { asOf }
    )
    expect(absent).toEqual({ status: "unknown" })
    expect(Object.keys(absent)).toEqual(["status"])
    expect("document" in absent).toBe(false)
    expect("blockers" in absent).toBe(false)
  })

  it("propagates offre d'emploi snapshot read failures unchanged", async () => {
    const failure = new Error("jobs snapshot read failed")
    const reader = createPublicationReader(
      sourceWith({
        readOffreEmploiSnapshots: async () => {
          throw failure
        },
      }),
      PRODUCTION_PUBLICATION_POLICIES
    )

    await expect(reader.list("offre-emploi", { asOf })).rejects.toBe(failure)
    await expect(
      reader.read({ family: "offre-emploi", slug: "offre-publique" }, { asOf })
    ).rejects.toBe(failure)
  })
})

/* ------------------------------------------------------------------------- *
 * Actualités
 * ------------------------------------------------------------------------- */

describe("public listing — Actualités", () => {
  const actualiteSnapshots: readonly ActualiteSnapshot[] = [
    actualiteSnapshot("actualite-publique", {
      document: actualiteDocument("actualite-publique", {
        title: "Actualité publique",
        publishedAt: "2026-12-01",
      }),
    }),
    actualiteSnapshot("actualite-brouillon", {
      revision: false,
      document: actualiteDocument("actualite-brouillon", {
        title: "Actualité brouillon",
      }),
    }),
    actualiteSnapshot("actualite-titre-blanc", {
      document: actualiteDocument("actualite-titre-blanc", {
        title: "   ",
      }),
    }),
    actualiteSnapshot("actualite-sans-blocs", {
      document: actualiteDocument("actualite-sans-blocs", {
        title: "Actualité sans blocs",
        blocks: [],
      }),
    }),
    actualiteSnapshot("actualite-sans-document", { document: null }),
    actualiteSnapshot("actualite-seconde", {
      document: actualiteDocument("actualite-seconde", {
        title: "Seconde actualité",
        publishedAt: "2026-12-10",
      }),
    }),
  ]

  it("leaks no Actualité while the production family gate is closed", async () => {
    const reader = createPublicationReader(
      sourceWith({
        readActualiteSnapshots: async () => [
          actualiteSnapshot("actualite-publique", {
            document: actualiteDocument("actualite-publique", {
              title: "Actualité publique",
              blocks: [{ kind: "intro", paragraphs: ["Contenu publié."] }],
            }),
          }),
        ],
      }),
      PRODUCTION_PUBLICATION_POLICIES
    )

    expect(await reader.list("actualite")).toEqual([])

    const outcome = await reader.read({
      family: "actualite",
      slug: "actualite-publique",
    })
    expect(outcome.status).toBe("not-public")
    if (outcome.status === "not-public") {
      expect(blockerCodes(outcome.blockers)).toEqual([
        ACTUALITE_BLOCKER_CODES.familyClosed,
      ])
    }
    expect("document" in outcome).toBe(false)
  })

  it("lists only published Actualités with required content when a scenario opens the family", async () => {
    const reader = createPublicationReader(
      sourceWith({ readActualiteSnapshots: async () => actualiteSnapshots }),
      OPENED_ACTUALITES_POLICIES
    )

    const actualites = await reader.list("actualite")
    expect(actualites).toEqual([
      {
        slug: "actualite-publique",
        title: "Actualité publique",
        publishedAt: "2026-12-01",
        blocks: [{ kind: "intro", paragraphs: ["Contenu de l’actualité."] }],
      },
      {
        slug: "actualite-seconde",
        title: "Seconde actualité",
        publishedAt: "2026-12-10",
        blocks: [{ kind: "intro", paragraphs: ["Contenu de l’actualité."] }],
      },
    ])
    for (const actualite of actualites) {
      expect("hasPublishedRevision" in actualite).toBe(false)
      expect("hasRequiredContent" in actualite).toBe(false)
    }

    const draft = await reader.read({
      family: "actualite",
      slug: "actualite-brouillon",
    })
    expect(draft.status).toBe("not-public")
    if (draft.status === "not-public") {
      expect(blockerCodes(draft.blockers)).toEqual([
        ACTUALITE_BLOCKER_CODES.publishedRevisionMissing,
      ])
    }
    expect("document" in draft).toBe(false)

    for (const slug of [
      "actualite-titre-blanc",
      "actualite-sans-blocs",
      "actualite-sans-document",
    ]) {
      const outcome = await reader.read({ family: "actualite", slug })
      expect(outcome.status, slug).toBe("not-public")
      if (outcome.status === "not-public") {
        expect(blockerCodes(outcome.blockers), slug).toEqual([
          ACTUALITE_BLOCKER_CODES.requiredContentMissing,
        ])
      }
      expect("document" in outcome).toBe(false)
    }
  })

  it("filters closed Rubrique links out of public Actualité documents and keeps allowed links", async () => {
    const refsLink: ContentLink = {
      label: "Références",
      href: "/references-et-partenaires",
    }
    const contactLink: ContentLink = { label: "Contact", href: "/contact" }
    const heroLinks: readonly ContentLink[] = [
      refsLink,
      contactLink,
      { label: "E-mail", href: "mailto:contact@hay2010.ma" },
      { label: "Externe", href: "https://example.com/references-et-partenaires" },
      { label: "Domaine", href: "/domaines-activite/eclairage-public" },
    ]
    const rawIntroLink: ContentLink = {
      label: "Références intro",
      href: "/references-et-partenaires?x=1#top",
    }
    const rawDocument = actualiteDocument("actualite-avec-liens", {
      title: "Actualité avec liens",
      blocks: [
        { kind: "hero", headline: "Titre", links: heroLinks },
        {
          kind: "intro",
          paragraphs: ["Paragraphe."],
          link: rawIntroLink,
        },
      ],
    })
    const readRubriqueSnapshots = vi.fn(async (): Promise<
      readonly RubriqueSnapshot[]
    > => [
      rubriqueSnapshot("accueil", { key: "accueil", title: "Accueil", blocks: [] }),
      rubriqueSnapshot("contact", { key: "contact", title: "Contact", blocks: [] }),
      rubriqueSnapshot("references-et-partenaires", {
        key: "references-et-partenaires",
        title: "Références",
        blocks: [],
      }),
    ])
    const reader = createPublicationReader(
      sourceWith({
        readRubriqueSnapshots,
        readActualiteSnapshots: async () => [
          actualiteSnapshot("actualite-avec-liens", { document: rawDocument }),
        ],
      }),
      OPENED_ACTUALITES_POLICIES
    )

    const outcome = await reader.read({
      family: "actualite",
      slug: "actualite-avec-liens",
    })
    expect(outcome.status).toBe("public")
    if (outcome.status !== "public") throw new Error("expected public outcome")
    expect(outcome.document).toEqual({
      slug: "actualite-avec-liens",
      title: "Actualité avec liens",
      blocks: [
        {
          kind: "hero",
          headline: "Titre",
          links: [
            contactLink,
            { label: "E-mail", href: "mailto:contact@hay2010.ma" },
            {
              label: "Externe",
              href: "https://example.com/references-et-partenaires",
            },
            {
              label: "Domaine",
              href: "/domaines-activite/eclairage-public",
            },
          ],
        },
        { kind: "intro", paragraphs: ["Paragraphe."] },
      ],
    })
    expect(await reader.list("actualite")).toEqual([outcome.document])

    // The raw snapshot document is never mutated by filtering.
    expect(rawDocument.blocks[0]).toEqual({
      kind: "hero",
      headline: "Titre",
      links: heroLinks,
    })
    expect(rawDocument.blocks[1]).toEqual({
      kind: "intro",
      paragraphs: ["Paragraphe."],
      link: rawIntroLink,
    })
    expect(readRubriqueSnapshots).toHaveBeenCalledTimes(1)
  })

  it("returns unknown for absent or malformed Actualité slugs without reading malformed ones", async () => {
    const readActualiteSnapshots = vi.fn(
      async () => actualiteSnapshots
    )
    const reader = createPublicationReader(
      sourceWith({ readActualiteSnapshots }),
      OPENED_ACTUALITES_POLICIES
    )

    for (const slug of ["", "actualite ", "/actualites"]) {
      expect(
        await reader.read({ family: "actualite", slug })
      ).toEqual({ status: "unknown" })
    }
    expect(readActualiteSnapshots).not.toHaveBeenCalled()

    const absent = await reader.read({
      family: "actualite",
      slug: "actualite-inconnue",
    })
    expect(absent).toEqual({ status: "unknown" })
    expect(readActualiteSnapshots).toHaveBeenCalledTimes(1)
  })

  it("propagates Actualité snapshot read failures unchanged", async () => {
    const failure = new Error("actualites snapshot read failed")
    const reader = createPublicationReader(
      sourceWith({
        readActualiteSnapshots: async () => {
          throw failure
        },
      }),
      OPENED_ACTUALITES_POLICIES
    )

    await expect(reader.list("actualite")).rejects.toBe(failure)
    await expect(
      reader.read({ family: "actualite", slug: "actualite-publique" })
    ).rejects.toBe(failure)
  })
})
