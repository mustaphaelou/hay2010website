/**
 * The state-aware interface seam of the Réalisation Publication decision
 * (#168, ADR-0008).
 *
 * A content source is stubbed with the state facts a real adapter supplies —
 * the candidate documents, whether this record has its Published revision and
 * whether the family has at least one published member. Everything under test
 * is the real site-layer interface: the fiche guard, the published fiche and
 * the public case-study list. No database, no HTTP server, no private helper.
 */
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  PRODUCTION_REALISATION_PUBLICATION_POLICY,
  PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
} from "../lib/content/publication-decision"
import type { CaseStudyDocument } from "../lib/content/types"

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

const ONE = "eclairage-public-rabat-sale-2024"
const TWO = "postes-transformation-kenitra-2023"
const ONGOING = "renovation-eclairage-public-rabat-en-cours"

/** The adapter's mutable state: declared before the hoisted module mock. */
const state: {
  documents: readonly CaseStudyDocument[]
  publishedSlugs: ReadonlySet<string>
  hasPublishedFamilyMember: boolean
} = {
  documents: [],
  publishedSlugs: new Set<string>(),
  hasPublishedFamilyMember: false,
}

const adapter = {
  async listCaseStudies(): Promise<readonly CaseStudyDocument[]> {
    return state.documents
  },
  async getCaseStudy(slug: string): Promise<CaseStudyDocument | null> {
    return state.documents.find((document) => document.slug === slug) ?? null
  },
  async getCaseStudyPublishState(slug: string) {
    return { published: state.publishedSlugs.has(slug) }
  },
  async hasPublishedCaseStudy(): Promise<boolean> {
    return state.hasPublishedFamilyMember
  },
}

vi.mock("@/lib/content", () => ({
  getContentSource: async () => adapter,
  getRubriquePublicationPolicy: () => PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
  getRealisationPublicationPolicy: () => PRODUCTION_REALISATION_PUBLICATION_POLICY,
}))

import { requirePublishedCaseStudy } from "../lib/site/gates"
import {
  getPublishedCaseStudies,
  getPublishedCaseStudy,
  getRealisationPublicationView,
} from "../lib/site/projects"

/** The Next `notFound()` interrupt digest, or the caught error itself. */
async function caughtError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise
    return null
  } catch (error) {
    return error
  }
}

function blockedCodes(
  view: Awaited<ReturnType<typeof getRealisationPublicationView>>
): readonly string[] {
  return view?.decision.status === "not-public"
    ? view.decision.blockers.map((blocker) => blocker.code)
    : []
}

beforeEach(() => {
  state.documents = []
  state.publishedSlugs = new Set<string>()
  state.hasPublishedFamilyMember = false
})

describe("Réalisation publication interface", () => {
  it("keeps every fiche not public and answers 404 while no published member exists", async () => {
    state.documents = [project(ONE)]
    state.publishedSlugs = new Set([ONE])
    state.hasPublishedFamilyMember = false

    const view = await getRealisationPublicationView(ONE)
    expect(view?.decision.status).toBe("not-public")
    expect(blockedCodes(view)).toEqual(["realisation.family-closed"])

    expect(await getPublishedCaseStudy(ONE)).toBeNull()
    expect(await getPublishedCaseStudies()).toEqual([])

    const error = await caughtError(requirePublishedCaseStudy(ONE))
    expect(String((error as { digest?: string }).digest ?? "")).toContain(
      "NEXT_HTTP_ERROR_FALLBACK;404"
    )
  })

  it("opens the detail family at exactly the first published member and returns that fiche", async () => {
    state.documents = [project(ONE), project(TWO)]
    state.publishedSlugs = new Set([ONE])
    state.hasPublishedFamilyMember = true

    const view = await getRealisationPublicationView(ONE)
    expect(view?.decision).toEqual({ status: "public" })
    expect(view?.project?.slug).toBe(ONE)

    expect((await getPublishedCaseStudy(ONE))?.slug).toBe(ONE)
    expect((await getPublishedCaseStudies()).map((item) => item.slug)).toEqual([ONE])
    expect((await requirePublishedCaseStudy(ONE)).slug).toBe(ONE)
  })

  it("keeps a same-family unpublished or draft record not public even when the family is open", async () => {
    state.documents = [project(ONE), project(TWO)]
    state.publishedSlugs = new Set([ONE])
    state.hasPublishedFamilyMember = true

    const draft = await getRealisationPublicationView(TWO)
    expect(draft?.decision.status).toBe("not-public")
    expect(blockedCodes(draft)).toEqual(["realisation.published-revision-missing"])

    expect(await getPublishedCaseStudy(TWO)).toBeNull()
    expect((await getPublishedCaseStudies()).map((item) => item.slug)).toEqual([ONE])

    const error = await caughtError(requirePublishedCaseStudy(TWO))
    expect(String((error as { digest?: string }).digest ?? "")).toContain(
      "NEXT_HTTP_ERROR_FALLBACK;404"
    )
  })

  it("names the missing required page document when a published record has no content", async () => {
    state.documents = []
    state.publishedSlugs = new Set([ONE])
    state.hasPublishedFamilyMember = true

    const view = await getRealisationPublicationView(ONE)
    expect(view?.decision.status).toBe("not-public")
    expect(blockedCodes(view)).toEqual(["realisation.page-document-missing"])
    expect(view?.project).toBeNull()
  })

  it("returns every blocker it can name in the stable order when the family is closed too", async () => {
    state.documents = []
    state.publishedSlugs = new Set([ONE])
    state.hasPublishedFamilyMember = false

    const view = await getRealisationPublicationView(ONE)
    expect(blockedCodes(view)).toEqual([
      "realisation.page-document-missing",
      "realisation.family-closed",
    ])
  })

  it("treats an unknown slug as no record, never as a publication decision", async () => {
    state.documents = [project(ONE)]
    state.publishedSlugs = new Set([ONE])
    state.hasPublishedFamilyMember = true

    expect(await getRealisationPublicationView("slug-inconnu")).toBeNull()
    expect(await getPublishedCaseStudy("slug-inconnu")).toBeNull()

    const error = await caughtError(requirePublishedCaseStudy("slug-inconnu"))
    expect(String((error as { digest?: string }).digest ?? "")).toContain(
      "NEXT_HTTP_ERROR_FALLBACK;404"
    )
  })

  it("counts an ongoing Chantier en cours as a published member and opens its fiche", async () => {
    state.documents = [project(ONGOING, { status: "ongoing", publishedAt: "2026-11-01" })]
    state.publishedSlugs = new Set([ONGOING])
    state.hasPublishedFamilyMember = true

    expect((await getRealisationPublicationView(ONGOING))?.decision).toEqual({
      status: "public",
    })
    expect((await getPublishedCaseStudies()).map((item) => item.slug)).toEqual([ONGOING])
    expect((await requirePublishedCaseStudy(ONGOING)).status).toBe("ongoing")
  })

  it("keeps the seam order of the public set and drops the records the decision closes", async () => {
    state.documents = [
      project("a", { featured: true }),
      project("b"),
      project("c"),
      project("d"),
    ]
    state.publishedSlugs = new Set(["a", "c", "d"])
    state.hasPublishedFamilyMember = true

    expect((await getPublishedCaseStudies()).map((item) => item.slug)).toEqual([
      "a",
      "c",
      "d",
    ])
  })
})
