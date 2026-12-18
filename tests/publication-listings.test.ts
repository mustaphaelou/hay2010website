/**
 * The public listings for offres d'emploi and Actualités (#169) through the
 * interface: the content source supplies candidate records and state facts,
 * the site listing asks the one Publication decision. The adapters never
 * pre-filter, and the closed Actualités family leaks no candidate.
 */
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  PRODUCTION_ACTUALITE_PUBLICATION_POLICY,
  PRODUCTION_OFFRE_EMPLOI_PUBLICATION_POLICY,
  scenarioActualitePublicationPolicy,
  type PublicationPolicy,
} from "../lib/content/publication-decision"
import type { ActualiteCandidate, JobOpeningCandidate } from "../lib/content/types"

const OPENED_ACTUALITES = scenarioActualitePublicationPolicy({ open: true })

const jobCandidates: readonly JobOpeningCandidate[] = [
  {
    slug: "offre-publique",
    title: "Offre publique",
    contractType: "CDI",
    location: "Rabat",
    summary: "Une offre ouverte et publiée.",
    postedAt: "2026-12-01",
    hasPublishedRevision: true,
    openingStatus: "open",
    closingAt: "2026-12-31",
  },
  {
    slug: "offre-brouillon",
    title: "Offre brouillon",
    contractType: "CDI",
    location: "Rabat",
    summary: "Sans révision publiée.",
    postedAt: "2026-12-02",
    hasPublishedRevision: false,
    openingStatus: "open",
  },
  {
    slug: "offre-fermee",
    title: "Offre fermée",
    contractType: "CDI",
    location: "Rabat",
    summary: "Opening state closed.",
    postedAt: "2026-12-03",
    hasPublishedRevision: true,
    openingStatus: "closed",
  },
  {
    slug: "offre-echue",
    title: "Offre échue",
    contractType: "CDI",
    location: "Rabat",
    summary: "Date de clôture dépassée.",
    postedAt: "2026-12-04",
    hasPublishedRevision: true,
    openingStatus: "open",
    closingAt: "2026-12-14",
  },
  {
    slug: "offre-sans-date",
    title: "Offre sans date",
    contractType: "CDD",
    location: "Rabat",
    summary: "Aucune date de clôture.",
    postedAt: "2026-11-30",
    hasPublishedRevision: true,
    openingStatus: "open",
  },
]

const actualiteCandidates: readonly ActualiteCandidate[] = [
  {
    slug: "actualite-publique",
    title: "Actualité publique",
    publishedAt: "2026-12-01",
    blocks: [],
    hasPublishedRevision: true,
    hasRequiredContent: true,
  },
  {
    slug: "actualite-brouillon",
    title: "Actualité brouillon",
    blocks: [],
    hasPublishedRevision: false,
    hasRequiredContent: true,
  },
  {
    slug: "actualite-vide",
    title: "Actualité sans contenu",
    blocks: [],
    hasPublishedRevision: true,
    hasRequiredContent: false,
  },
]

const source = {
  async listJobOpeningCandidates() {
    return jobCandidates
  },
  async listActualiteCandidates() {
    return actualiteCandidates
  },
}

let jobPolicy: PublicationPolicy = PRODUCTION_OFFRE_EMPLOI_PUBLICATION_POLICY
let actualitePolicy: PublicationPolicy = PRODUCTION_ACTUALITE_PUBLICATION_POLICY

vi.mock("@/lib/content", () => ({
  getContentSource: async () => source,
  getOffreEmploiPublicationPolicy: () => jobPolicy,
  getActualitePublicationPolicy: () => actualitePolicy,
}))

import { getOpenJobs } from "../lib/site/careers"
import { getPublishedActualites } from "../lib/site/actualites"

afterEach(() => {
  jobPolicy = PRODUCTION_OFFRE_EMPLOI_PUBLICATION_POLICY
  actualitePolicy = PRODUCTION_ACTUALITE_PUBLICATION_POLICY
})

describe("public listing — offres d'emploi", () => {
  it("lists only open, published, unexpired openings, preserving candidate order and public fields", async () => {
    const openings = await getOpenJobs(new Date("2026-12-15T12:00:00.000Z"))

    expect(openings.map((opening) => opening.slug)).toEqual([
      "offre-publique",
      "offre-sans-date",
    ])
    expect(openings).toEqual([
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
    const atEndOfDay = await getOpenJobs(new Date("2026-12-31T23:59:59.000Z"))
    expect(atEndOfDay.map((opening) => opening.slug)).toContain("offre-publique")

    const afterClosing = await getOpenJobs(new Date("2027-01-01T00:00:00.000Z"))
    expect(afterClosing.map((opening) => opening.slug)).not.toContain(
      "offre-publique"
    )
  })
})

describe("public listing — Actualités", () => {
  it("leaks no Actualité while the production family gate is closed", async () => {
    expect(await getPublishedActualites()).toEqual([])
  })

  it("lists only published Actualités with required content when a test scenario opens the family", async () => {
    actualitePolicy = OPENED_ACTUALITES
    const actualites = await getPublishedActualites()

    expect(actualites.map((actualite) => actualite.slug)).toEqual([
      "actualite-publique",
    ])
    expect(actualites[0]).toEqual({
      slug: "actualite-publique",
      title: "Actualité publique",
      publishedAt: "2026-12-01",
      blocks: [],
    })
    for (const actualite of actualites) {
      expect("hasPublishedRevision" in actualite).toBe(false)
      expect("hasRequiredContent" in actualite).toBe(false)
    }
  })
})
