/**
 * The read-failure seam of the Publication decision (ADR-0008, #166).
 *
 * A state adapter that throws is NOT "not public": the guard must propagate
 * the failure so the page render answers 5xx, never the `notFound()` interrupt
 * that would answer 404. The server instrumentation then writes one safe line
 * with route, status and error class only — whatever the failure message
 * carries (credentials, e-mail, token) never reaches the log.
 *
 * This test drives the real interface with a throwing content source: the
 * module under test is the same `getPublishedRubriquePage` the page routes
 * await, and the logger is the real `instrumentation.onRequestError` hook.
 */
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  PRODUCTION_ACTUALITE_PUBLICATION_POLICY,
  PRODUCTION_DOMAINE_PUBLICATION_POLICY,
  PRODUCTION_OFFRE_EMPLOI_PUBLICATION_POLICY,
  PRODUCTION_REALISATION_PUBLICATION_POLICY,
  PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
} from "../lib/content/publication-decision"

class StateReadFailure extends Error {
  override name = "StateReadFailure"
}

const SECRET = "s3cr3t-database-password"
const EMAIL = "victime@example.com"
const TOKEN = "Bearer eyJhbGciOiJIUzI1NiJ9.c2VjcmV0LXRva2Vu"

const failure = new StateReadFailure(
  `state read failed: password=${SECRET} email=${EMAIL} authorization=${TOKEN}`
)

const state: {
  fail: boolean
  published: boolean
  failJobs: boolean
  failActualites: boolean
  domainPublished: boolean
} = {
  fail: true,
  published: true,
  failJobs: true,
  failActualites: true,
  domainPublished: true,
}

const adapter = {
  async readRubriqueSnapshots() {
    if (state.fail) throw failure
    return [
      {
        key: "a-propos" as const,
        hasPublishedRevision: state.published,
        document: await adapter.getPage(),
      },
    ]
  },
  async readDomaineSnapshots() {
    if (state.fail) throw failure
    return [
      {
        slug: "eclairage-public" as const,
        hasPublishedRevision: state.domainPublished,
        document: await adapter.getDomain("eclairage-public"),
      },
    ]
  },
  async readRealisationSnapshots() {
    if (state.fail) throw failure
    return {
      candidates: [
        {
          slug: "eclairage-public-rabat-sale-2024",
          hasPublishedRevision: state.published,
          document: await adapter.getCaseStudy(),
        },
      ],
      hasPublishedCaseStudy: state.published,
    }
  },
  async getPublishState() {
    if (state.fail) throw failure
    return { published: state.published }
  },
  async getPage() {
    return {
      key: "a-propos" as const,
      title: "À propos",
      description: "Description factice du test de lecture en échec.",
      blocks: [],
    }
  },
  async listJobOpeningCandidates() {
    if (state.failJobs) throw failure
    return [
      {
        slug: "electricien-hta-bt",
        title: "Électricien HTA-BT",
        contractType: "CDI",
        location: "Rabat",
        summary: "Offre de test.",
        hasPublishedRevision: true,
        openingStatus: "open" as const,
      },
    ]
  },
  async readOffreEmploiSnapshots() {
    if (state.failJobs) throw failure
    return [
      {
        slug: "electricien-hta-bt",
        hasPublishedRevision: true,
        document: {
          slug: "electricien-hta-bt",
          title: "Électricien HTA-BT",
          contractType: "CDI",
          location: "Rabat",
          summary: "Offre de test.",
        },
        openingStatus: "open" as const,
      },
    ]
  },
  async listActualiteCandidates() {
    if (state.failActualites) throw failure
    return [
      {
        slug: "actualite-test",
        title: "Actualité de test",
        blocks: [],
        hasPublishedRevision: true,
        hasRequiredContent: true,
      },
    ]
  },
  async readActualiteSnapshots() {
    if (state.failActualites) throw failure
    return [
      {
        slug: "actualite-test",
        hasPublishedRevision: true,
        document: {
          slug: "actualite-test",
          title: "Actualité de test",
          blocks: [],
        },
      },
    ]
  },
  async getCaseStudy() {
    if (state.fail) throw failure
    return {
      slug: "eclairage-public-rabat-sale-2024",
      title: "Rénovation de l’éclairage public",
      service: "Éclairage public",
      location: "Rabat",
      year: 2025,
      scope: "Périmètre factice du test de lecture en échec.",
    }
  },
  async getCaseStudyPublishState() {
    if (state.fail) throw failure
    return { published: state.published }
  },
  async hasPublishedCaseStudy() {
    if (state.fail) throw failure
    return state.published
  },
  async getDomainPublishState() {
    if (state.fail) throw failure
    return { published: state.domainPublished }
  },
  async getDomain(slug: string) {
    return {
      slug,
      title: "Éclairage public",
      summary: "Description factice du domaine pour le test de lecture en échec.",
      description: "Description factice du domaine pour le test de lecture en échec.",
      blocks: [],
    }
  },
}

vi.mock("@/lib/content", () => ({
  getContentSource: async () => adapter,
  getPublicationPolicySet: () => ({
    rubrique: PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
    domaine: PRODUCTION_DOMAINE_PUBLICATION_POLICY,
    realisation: PRODUCTION_REALISATION_PUBLICATION_POLICY,
    actualite: PRODUCTION_ACTUALITE_PUBLICATION_POLICY,
    "offre-emploi": PRODUCTION_OFFRE_EMPLOI_PUBLICATION_POLICY,
  }),
  getRubriquePublicationPolicy: () => PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
  getRealisationPublicationPolicy: () => PRODUCTION_REALISATION_PUBLICATION_POLICY,
  getDomainePublicationPolicy: () => PRODUCTION_DOMAINE_PUBLICATION_POLICY,
  getOffreEmploiPublicationPolicy: () =>
    PRODUCTION_OFFRE_EMPLOI_PUBLICATION_POLICY,
  getActualitePublicationPolicy: () => PRODUCTION_ACTUALITE_PUBLICATION_POLICY,
}))

import { getPublishedRubriquePage } from "../lib/site/rubrique-page"
import {
  requirePublishedCaseStudy,
  requirePublishedDomain,
} from "../lib/site/gates"
import { getOpenJobs } from "../lib/site/careers"
import { getPublishedActualites } from "../lib/site/actualites"
import { onRequestError } from "../instrumentation"

function captureStderr(): string[] {
  const written: string[] = []
  vi.spyOn(process.stderr, "write").mockImplementation(((
    chunk: string | Uint8Array
  ) => {
    written.push(
      typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8")
    )
    return true
  }) as typeof process.stderr.write)
  return written
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe("publication state read failure", () => {
  it("propagates the state error (Next answers 500), never the 404 interrupt", async () => {
    state.fail = true
    state.published = true
    const written = captureStderr()

    let caught: unknown
    try {
      await getPublishedRubriquePage("a-propos")
    } catch (error) {
      caught = error
    }

    // The adapter's error itself comes out: it is not converted to null/false,
    // not turned into a not-public decision, and not the notFound() interrupt
    // (whose digest is NEXT_HTTP_ERROR_FALLBACK;404 and which Next maps to 404).
    expect(caught).toBe(failure)
    expect((caught as { digest?: string }).digest ?? "").not.toContain(
      "NEXT_HTTP_ERROR_FALLBACK"
    )

    // Next's server error handling reports the failure through the real
    // instrumentation hook. That is the only path that writes the log line.
    onRequestError(failure, {} as never, { routePath: "/a-propos" } as never)

    expect(written, "one handled server failure writes exactly one line").toHaveLength(1)
    const line = written[0]
    expect(line.endsWith("\n")).toBe(true)
    expect(JSON.parse(line)).toEqual({
      route: "/a-propos",
      status: 500,
      errorClass: "StateReadFailure",
    })
    for (const sensitive of [SECRET, EMAIL, TOKEN, "state read failed", "at "]) {
      expect(line, `the log must not contain ${sensitive}`).not.toContain(sensitive)
    }
  })

  it("still answers the 404 interrupt when the state read succeeds and says not public", async () => {
    state.fail = false
    state.published = false

    let caught: unknown
    try {
      await getPublishedRubriquePage("a-propos")
    } catch (error) {
      caught = error
    }

    // A real not-public decision is the Next 404 interrupt; it is a different
    // outcome from the propagated read failure above.
    expect(caught).toBeDefined()
    expect(String((caught as { digest?: string }).digest ?? caught)).toContain(
      "NEXT_HTTP_ERROR_FALLBACK;404"
    )
  })

  it("propagates a Domaine state read failure (Next answers 500), never a false 404", async () => {
    state.fail = true
    state.domainPublished = true
    const written = captureStderr()

    let caught: unknown
    try {
      await requirePublishedDomain("eclairage-public")
    } catch (error) {
      caught = error
    }

    // The Domaine adapter's error comes out unchanged: not null/false, not a
    // not-public decision, and not the notFound() interrupt that Next maps to
    // a 404. The page render therefore answers 5xx.
    expect(caught).toBe(failure)
    expect((caught as { digest?: string }).digest ?? "").not.toContain(
      "NEXT_HTTP_ERROR_FALLBACK"
    )

    onRequestError(failure, {} as never, {
      routePath: "/domaines-activite/eclairage-public",
    } as never)

    expect(written, "one handled server failure writes exactly one line").toHaveLength(1)
    const line = written[0]
    expect(line.endsWith("\n")).toBe(true)
    expect(JSON.parse(line)).toEqual({
      route: "/domaines-activite/eclairage-public",
      status: 500,
      errorClass: "StateReadFailure",
    })
    for (const sensitive of [SECRET, EMAIL, TOKEN, "state read failed", "at "]) {
      expect(line, `the log must not contain ${sensitive}`).not.toContain(sensitive)
    }
  })

  it("still answers the Domaine 404 interrupt when the state read succeeds and says not public", async () => {
    state.fail = false
    state.domainPublished = false

    let caught: unknown
    try {
      await requirePublishedDomain("eclairage-public")
    } catch (error) {
      caught = error
    }

    expect(caught).toBeDefined()
    expect(String((caught as { digest?: string }).digest ?? caught)).toContain(
      "NEXT_HTTP_ERROR_FALLBACK;404"
    )
  })

  it("propagates an offre d'emploi candidate read failure — never an empty listing", async () => {
    state.failJobs = true
    const written = captureStderr()

    let caught: unknown
    try {
      await getOpenJobs(new Date("2026-12-15T12:00:00.000Z"))
    } catch (error) {
      caught = error
    }

    expect(caught).toBe(failure)
    expect((caught as { digest?: string }).digest ?? "").not.toContain(
      "NEXT_HTTP_ERROR_FALLBACK"
    )

    onRequestError(failure, {} as never, { routePath: "/carrieres" } as never)

    expect(written, "one handled server failure writes exactly one line").toHaveLength(1)
    const line = written[0]
    expect(JSON.parse(line)).toEqual({
      route: "/carrieres",
      status: 500,
      errorClass: "StateReadFailure",
    })
    for (const sensitive of [SECRET, EMAIL, TOKEN, "state read failed", "at "]) {
      expect(line, `the log must not contain ${sensitive}`).not.toContain(sensitive)
    }
  })

  it("propagates an Actualités candidate read failure — never a closed/empty decision", async () => {
    state.failActualites = true
    const written = captureStderr()

    let caught: unknown
    try {
      await getPublishedActualites()
    } catch (error) {
      caught = error
    }

    expect(caught).toBe(failure)
    expect((caught as { digest?: string }).digest ?? "").not.toContain(
      "NEXT_HTTP_ERROR_FALLBACK"
    )

    onRequestError(failure, {} as never, { routePath: "/actualites" } as never)

    expect(written, "one handled server failure writes exactly one line").toHaveLength(1)
    const line = written[0]
    expect(JSON.parse(line)).toEqual({
      route: "/actualites",
      status: 500,
      errorClass: "StateReadFailure",
    })
    for (const sensitive of [SECRET, EMAIL, TOKEN, "state read failed", "at "]) {
      expect(line, `the log must not contain ${sensitive}`).not.toContain(sensitive)
    }
  })

  it("propagates a Réalisation state read failure through the fiche guard (500), never 404", async () => {
    state.fail = true
    state.published = true
    const written = captureStderr()
    const route = "/realisations/eclairage-public-rabat-sale-2024"

    let caught: unknown
    try {
      await requirePublishedCaseStudy("eclairage-public-rabat-sale-2024")
    } catch (error) {
      caught = error
    }

    // The Réalisation state read failure is the adapter's error itself: not
    // null, not a not-public decision and not the notFound() interrupt.
    expect(caught).toBe(failure)
    expect((caught as { digest?: string }).digest ?? "").not.toContain(
      "NEXT_HTTP_ERROR_FALLBACK"
    )

    onRequestError(failure, {} as never, { routePath: route } as never)
    expect(written, "one handled server failure writes exactly one line").toHaveLength(1)
    const line = written[0]
    expect(line.endsWith("\n")).toBe(true)
    expect(JSON.parse(line)).toEqual({
      route,
      status: 500,
      errorClass: "StateReadFailure",
    })
    for (const sensitive of [SECRET, EMAIL, TOKEN, "state read failed", "at "]) {
      expect(line, `the log must not contain ${sensitive}`).not.toContain(sensitive)
    }
  })
})
