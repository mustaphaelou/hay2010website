/**
 * The sitemap's graceful-degradation seam (ADR-0008).
 *
 * The sitemap derives its entries from the Publication decision. Unlike a page
 * render — which keeps a state-read failure as a 5xx — the sitemap must still
 * answer 200: a failed rubrique, Domaine or Réalisation state read omits only
 * that family's entries and leaves the healthy families listed. A gated or
 * unpublished candidate never enters the result.
 *
 * This test drives the real default export with a fake ContentSource and the
 * actual production publication policies; it asserts no private helper.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const fake = vi.hoisted(() => {
  const failures = {
    rubrique: false,
    domaine: false,
    realisation: false,
  }

  const rubriques: Record<
    string,
    {
      published: boolean
      page: { key: string; title: string; blocks: readonly never[] } | null
    }
  > = {
    "a-propos": {
      published: true,
      page: { key: "a-propos", title: "À propos", blocks: [] },
    },
    contact: {
      published: true,
      page: { key: "contact", title: "Contact", blocks: [] },
    },
    // Gated P2/P3 rubriques with a published revision and a document: the
    // code-owned tier gate, not the state, keeps them out of the sitemap.
    "moyens-et-competences": {
      published: true,
      page: {
        key: "moyens-et-competences",
        title: "Moyens et compétences",
        blocks: [],
      },
    },
    actualites: {
      published: true,
      page: { key: "actualites", title: "Actualités", blocks: [] },
    },
  }

  const domaines: Record<
    string,
    {
      published: boolean
      doc: { slug: string; title: string; blocks: readonly never[] } | null
    }
  > = {
    "eclairage-public": {
      published: true,
      doc: {
        slug: "eclairage-public",
        title: "Éclairage public",
        blocks: [],
      },
    },
    // The code-owned Domaine gate keeps this one closed even when published.
    "energies-renouvelables": {
      published: true,
      doc: {
        slug: "energies-renouvelables",
        title: "Énergies renouvelables et solaire",
        blocks: [],
      },
    },
    // Published revision missing: a candidate with a document is not public.
    "installations-electriques": {
      published: false,
      doc: {
        slug: "installations-electriques",
        title: "Installations électriques",
        blocks: [],
      },
    },
  }

  const caseStudies: Record<
    string,
    {
      published: boolean
      doc: {
        slug: string
        title: string
        service: string
        location: string
        year: number
        scope: string
        blocks: readonly never[]
      }
    }
  > = {
    r1: {
      published: true,
      doc: {
        slug: "r1",
        title: "Réalisation publique",
        service: "Éclairage public",
        location: "Rabat",
        year: 2024,
        scope: "Périmètre factice du test du sitemap.",
        blocks: [],
      },
    },
    "r1-brouillon": {
      published: false,
      doc: {
        slug: "r1-brouillon",
        title: "Réalisation brouillon",
        service: "Éclairage public",
        location: "Rabat",
        year: 2025,
        scope: "Périmètre factice du test du sitemap.",
        blocks: [],
      },
    },
  }

  const source = {
    async readRubriqueSnapshots(key?: string) {
      if (failures.rubrique) throw new Error("rubrique state read failed")
      return Object.entries(rubriques)
        .filter(([entryKey]) => key === undefined || entryKey === key)
        .map(([entryKey, entry]) => ({
          key: entryKey,
          hasPublishedRevision: entry.published,
          document: entry.page,
        }))
    },
    async readDomaineSnapshots(slug?: string) {
      if (failures.domaine) throw new Error("domaine state read failed")
      return Object.entries(domaines)
        .filter(([entrySlug]) => slug === undefined || entrySlug === slug)
        .map(([entrySlug, entry]) => ({
          slug: entrySlug,
          hasPublishedRevision: entry.published,
          document: entry.doc,
        }))
    },
    async readRealisationSnapshots(slug?: string) {
      if (failures.realisation) {
        throw new Error("realisation state read failed")
      }
      return {
        candidates: Object.entries(caseStudies)
          .filter(([entrySlug]) => slug === undefined || entrySlug === slug)
          .map(([entrySlug, entry]) => ({
            slug: entrySlug,
            hasPublishedRevision: entry.published,
            document: entry.doc,
          })),
        hasPublishedCaseStudy: Object.values(caseStudies).some(
          ({ published }) => published
        ),
      }
    },
    async getPublishState(key: string) {
      if (failures.rubrique) throw new Error("rubrique state read failed")
      return { published: rubriques[key]?.published === true }
    },
    async getPage(key: string) {
      if (failures.rubrique) throw new Error("rubrique page read failed")
      return rubriques[key]?.page ?? null
    },
    async listPublishedDomains() {
      return Object.values(domaines).flatMap(({ doc }) => (doc ? [doc] : []))
    },
    async getDomainPublishState(slug: string) {
      if (failures.domaine) throw new Error("domaine state read failed")
      return { published: domaines[slug]?.published === true }
    },
    async getDomain(slug: string) {
      if (failures.domaine) throw new Error("domaine page read failed")
      return domaines[slug]?.doc ?? null
    },
    async listCaseStudies() {
      return Object.values(caseStudies).map(({ doc }) => doc)
    },
    async getCaseStudy(slug: string) {
      if (failures.realisation) throw new Error("realisation state read failed")
      return caseStudies[slug]?.doc ?? null
    },
    async getCaseStudyPublishState(slug: string) {
      if (failures.realisation) throw new Error("realisation state read failed")
      return { published: caseStudies[slug]?.published === true }
    },
    async hasPublishedCaseStudy() {
      if (failures.realisation) throw new Error("realisation state read failed")
      return Object.values(caseStudies).some(({ published }) => published)
    },
  }

  return { failures, source }
})

vi.mock("@/lib/content", async () => {
  const actualContent = await vi.importActual<typeof import("../lib/content")>(
    "../lib/content"
  )
  const actualPolicies = await vi.importActual<
    typeof import("../lib/content/publication-decision")
  >("../lib/content/publication-decision")
  return {
    ...actualContent,
    getContentSource: async () => fake.source,
    getPublicationPolicySet: () => ({
      rubrique: actualPolicies.PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
      domaine: actualPolicies.PRODUCTION_DOMAINE_PUBLICATION_POLICY,
      realisation: actualPolicies.PRODUCTION_REALISATION_PUBLICATION_POLICY,
      actualite: actualPolicies.PRODUCTION_ACTUALITE_PUBLICATION_POLICY,
      "offre-emploi": actualPolicies.PRODUCTION_OFFRE_EMPLOI_PUBLICATION_POLICY,
    }),
    getRubriquePublicationPolicy: () =>
      actualPolicies.PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
    getRealisationPublicationPolicy: () =>
      actualPolicies.PRODUCTION_REALISATION_PUBLICATION_POLICY,
    getDomainePublicationPolicy: () =>
      actualPolicies.PRODUCTION_DOMAINE_PUBLICATION_POLICY,
    getOffreEmploiPublicationPolicy: () =>
      actualPolicies.PRODUCTION_OFFRE_EMPLOI_PUBLICATION_POLICY,
    getActualitePublicationPolicy: () =>
      actualPolicies.PRODUCTION_ACTUALITE_PUBLICATION_POLICY,
  }
})

import sitemap from "../app/(frontend)/sitemap"

const ORIGIN = "https://hay2010.ma"
const HEALTHY_URLS = [
  `${ORIGIN}/a-propos`,
  `${ORIGIN}/contact`,
  `${ORIGIN}/domaines-activite/eclairage-public`,
  `${ORIGIN}/realisations/r1`,
]
const GATED_OR_UNKNOWN_URLS = [
  `${ORIGIN}/moyens-et-competences`,
  `${ORIGIN}/actualites`,
  `${ORIGIN}/domaines-activite/energies-renouvelables`,
  `${ORIGIN}/domaines-activite/installations-electriques`,
  `${ORIGIN}/realisations/r1-brouillon`,
]

beforeEach(() => {
  // `absoluteUrl` reads the validated runtime configuration at call time.
  vi.stubEnv("NEXT_PUBLIC_SERVER_URL", ORIGIN)
  vi.stubEnv("CONTENT_SOURCE", "fixture")
  fake.failures.rubrique = false
  fake.failures.domaine = false
  fake.failures.realisation = false
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe("publication sitemap — graceful degradation", () => {
  it("lists the public rubriques, Domaines and Réalisations from the real sitemap", async () => {
    const entries = await sitemap()
    const urls = entries.map((entry) => entry.url)

    expect(urls).toEqual(HEALTHY_URLS)
    // A gated or unpublished candidate is never advertised.
    for (const leaked of GATED_OR_UNKNOWN_URLS) {
      expect(urls, `the sitemap omits ${leaked}`).not.toContain(leaked)
    }
  })

  it.each([
    ["rubrique", [`${ORIGIN}/domaines-activite/eclairage-public`, `${ORIGIN}/realisations/r1`]],
    [
      "domaine",
      [`${ORIGIN}/a-propos`, `${ORIGIN}/contact`, `${ORIGIN}/realisations/r1`],
    ],
    [
      "realisation",
      [
        `${ORIGIN}/a-propos`,
        `${ORIGIN}/contact`,
        `${ORIGIN}/domaines-activite/eclairage-public`,
      ],
    ],
  ] as const)(
    "resolves and omits only the %s entries when that family's state read throws",
    async (family, expected) => {
      fake.failures[family] = true

      const entries = await sitemap()

      expect(entries.map((entry) => entry.url)).toEqual(expected)
    }
  )

  it("resolves to an empty sitemap when every family state read throws", async () => {
    fake.failures.rubrique = true
    fake.failures.domaine = true
    fake.failures.realisation = true

    await expect(sitemap()).resolves.toEqual([])
  })
})
