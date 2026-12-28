/**
 * The sitemap's graceful-degradation seam (ADR-0008, #208).
 *
 * The sitemap derives its entries from the Publication reader over raw
 * `ContentSource` snapshots. Unlike a page render — which keeps a state-read
 * failure as a 5xx — the sitemap must still answer 200: a failed rubrique,
 * Domaine or Réalisation state read omits only that family's entries and
 * leaves the healthy families listed. A gated or unpublished candidate never
 * enters the result.
 *
 * No module mock: the builder is driven directly with an in-memory
 * `ContentSource` through `createPublicationReader(source, policySet)` and the
 * actual production publication policy set.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { PRODUCTION_PUBLICATION_POLICIES } from "../lib/content/publication-decision"
import { createPublicationReader } from "../lib/content/publication-reading"
import type {
  CaseStudyDocument,
  ContentSource,
  DomainDocument,
  DomainSlug,
  PageDocument,
  RubriqueKey,
} from "../lib/content/types"
import { buildSiteSitemap } from "../lib/site/sitemap"

interface Failures {
  readonly rubrique: boolean
  readonly domaine: boolean
  readonly realisation: boolean
}

function failures(overrides: Partial<Failures> = {}): Failures {
  return { rubrique: false, domaine: false, realisation: false, ...overrides }
}

const RUBRIQUES: ReadonlyArray<{
  readonly key: RubriqueKey
  readonly published: boolean
  readonly document: PageDocument
}> = [
  {
    key: "a-propos",
    published: true,
    document: { key: "a-propos", title: "À propos", blocks: [] },
  },
  {
    key: "contact",
    published: true,
    document: { key: "contact", title: "Contact", blocks: [] },
  },
  // Gated P2/P3 rubriques with a published revision and a document: the
  // code-owned tier gate, not the state, keeps them out of the sitemap.
  {
    key: "moyens-et-competences",
    published: true,
    document: {
      key: "moyens-et-competences",
      title: "Moyens et compétences",
      blocks: [],
    },
  },
  {
    key: "actualites",
    published: true,
    document: { key: "actualites", title: "Actualités", blocks: [] },
  },
]

const DOMAINES: ReadonlyArray<{
  readonly slug: DomainSlug
  readonly published: boolean
  readonly document: DomainDocument
}> = [
  {
    slug: "eclairage",
    published: true,
    document: {
      slug: "eclairage",
      title: "Éclairage public",
      blocks: [
        {
          kind: "contact-cta",
          title: "À propos",
          link: { label: "À propos", href: "/a-propos" },
        },
      ],
    },
  },
  // Published with its document: now public (no code-owned Domaine gate).
  {
    slug: "energies-renouvelables",
    published: true,
    document: {
      slug: "energies-renouvelables",
      title: "Énergies renouvelables et solaire",
      blocks: [],
    },
  },
  // Published revision missing: a candidate with a document is not public.
  {
    slug: "electricite-reseaux",
    published: false,
    document: {
      slug: "electricite-reseaux",
      title: "Installations électriques",
      blocks: [],
    },
  },
]

const CASE_STUDIES: ReadonlyArray<{
  readonly slug: string
  readonly published: boolean
  readonly document: CaseStudyDocument
}> = [
  {
    slug: "r1",
    published: true,
    document: {
      slug: "r1",
      title: "Réalisation publique",
      service: "Éclairage public",
      location: "Rabat",
      year: 2024,
      scope: "Périmètre factice du test du sitemap.",
      relatedProjects: [{ label: "À propos", href: "/a-propos" }],
    },
  },
  {
    slug: "r1-brouillon",
    published: false,
    document: {
      slug: "r1-brouillon",
      title: "Réalisation brouillon",
      service: "Éclairage public",
      location: "Rabat",
      year: 2025,
      scope: "Périmètre factice du test du sitemap.",
    },
  },
]

function createFakeSource(mode: Failures): ContentSource {
  return {
    async readRubriqueSnapshots(key?: RubriqueKey) {
      if (mode.rubrique) throw new Error("rubrique state read failed")
      return RUBRIQUES.filter(
        (entry) => key === undefined || entry.key === key
      ).map((entry) => ({
        key: entry.key,
        hasPublishedRevision: entry.published,
        document: entry.document,
      }))
    },
    async readDomaineSnapshots(slug?: DomainSlug) {
      if (mode.domaine) throw new Error("domaine state read failed")
      return DOMAINES.filter(
        (entry) => slug === undefined || entry.slug === slug
      ).map((entry) => ({
        slug: entry.slug,
        hasPublishedRevision: entry.published,
        document: entry.document,
      }))
    },
    async readRealisationSnapshots(slug?: string) {
      if (mode.realisation) throw new Error("realisation state read failed")
      return {
        candidates: CASE_STUDIES.filter(
          (entry) => slug === undefined || entry.slug === slug
        ).map((entry) => ({
          slug: entry.slug,
          hasPublishedRevision: entry.published,
          document: entry.document,
        })),
        hasPublishedCaseStudy: CASE_STUDIES.some(
          ({ published }) => published
        ),
      }
    },
    async readActualiteSnapshots() {
      return []
    },
    async readOffreEmploiSnapshots() {
      return []
    },
    async getCareersChannel() {
      return { recruitmentMailboxLive: false }
    },
    async getMedia() {
      return null
    },
    async getClientLogos() {
      return []
    },
  }
}

function sitemapWith(mode: Failures) {
  return buildSiteSitemap(
    createPublicationReader(
      createFakeSource(mode),
      PRODUCTION_PUBLICATION_POLICIES
    )
  )
}

const ORIGIN = "https://hay2010.ma"
const HEALTHY_URLS = [
  `${ORIGIN}/a-propos`,
  `${ORIGIN}/contact`,
  `${ORIGIN}/domaines-activite/eclairage`,
  `${ORIGIN}/domaines-activite/energies-renouvelables`,
  `${ORIGIN}/realisations/r1`,
]
const GATED_OR_UNKNOWN_URLS = [
  `${ORIGIN}/moyens-et-competences`,
  `${ORIGIN}/actualites`,
  `${ORIGIN}/domaines-activite/electricite-reseaux`,
  `${ORIGIN}/realisations/r1-brouillon`,
]

beforeEach(() => {
  // `absoluteUrl` reads the validated runtime configuration at call time.
  vi.stubEnv("NEXT_PUBLIC_SERVER_URL", ORIGIN)
  vi.stubEnv("CONTENT_SOURCE", "fixture")
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe("publication sitemap — graceful degradation", () => {
  it("lists the public rubriques, Domaines and Réalisations in canonical family order", async () => {
    const entries = await sitemapWith(failures())
    const urls = entries.map((entry) => entry.url)

    expect(urls).toEqual(HEALTHY_URLS)
    // No lastmod, changeFrequency or priority: the P1 corpus has no update date.
    for (const entry of entries) {
      expect(Object.keys(entry)).toEqual(["url"])
    }
    // A gated or unpublished candidate is never advertised.
    for (const leaked of GATED_OR_UNKNOWN_URLS) {
      expect(urls, `the sitemap omits ${leaked}`).not.toContain(leaked)
    }
  })

  const PARTIAL_FAILURES: ReadonlyArray<{
    readonly family: string
    readonly flags: Partial<Failures>
    readonly expected: readonly string[]
  }> = [
    {
      family: "rubrique",
      flags: { rubrique: true },
      expected: [
        `${ORIGIN}/domaines-activite/eclairage`,
        `${ORIGIN}/domaines-activite/energies-renouvelables`,
        `${ORIGIN}/realisations/r1`,
      ],
    },
    {
      family: "domaine",
      flags: { domaine: true },
      expected: [
        `${ORIGIN}/a-propos`,
        `${ORIGIN}/contact`,
        `${ORIGIN}/realisations/r1`,
      ],
    },
    {
      family: "realisation",
      flags: { realisation: true },
      expected: [
        `${ORIGIN}/a-propos`,
        `${ORIGIN}/contact`,
        `${ORIGIN}/domaines-activite/eclairage`,
        `${ORIGIN}/domaines-activite/energies-renouvelables`,
      ],
    },
  ]

  for (const { family, flags, expected } of PARTIAL_FAILURES) {
    it(`resolves and omits only the ${family} entries when that family's state read throws`, async () => {
      const entries = await sitemapWith(failures(flags))

      expect(entries.map((entry) => entry.url)).toEqual(expected)
    })
  }

  it("resolves to an empty sitemap when every family state read throws", async () => {
    await expect(
      sitemapWith(failures({ rubrique: true, domaine: true, realisation: true }))
    ).resolves.toEqual([])
  })
})
