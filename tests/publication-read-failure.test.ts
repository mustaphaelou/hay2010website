/**
 * The read-failure seam of the Publication reader (ADR-0008, #166/#208).
 *
 * A state source that throws is NOT "not public": the reader must propagate
 * the failure unchanged for every family's `read` and `list` so the page
 * render answers 5xx, never the `notFound()` interrupt that would answer 404.
 * The server instrumentation then writes one safe line with route, status and
 * error class only — whatever the failure message carries (credentials,
 * e-mail, token) never reaches the log.
 *
 * No module mock: `createPublicationReader` is driven directly with an
 * in-memory throwing `ContentSource` and the real `instrumentation.onRequestError`
 * hook is the logger under test.
 */
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  RUBRIQUE_BLOCKER_CODES,
  scenarioActualitePublicationPolicy,
  type PublicationFamily,
} from "../lib/content/publication-decision"
import {
  PRODUCTION_PUBLICATION_POLICIES,
  type PublicationPolicySet,
} from "../lib/content/publication-policies"
import {
  createPublicationReader,
  type PublicationReader,
} from "../lib/content/publication-reading"
import type { PublicationSubjectRef } from "../lib/content/publication-subject"
import type {
  ActualiteDocument,
  CaseStudyDocument,
  ContentSource,
  DomainDocument,
  JobOpening,
  PageDocument,
} from "../lib/content/types"
import { onRequestError } from "../instrumentation"

class StateReadFailure extends Error {
  override name = "StateReadFailure"
}

const SECRET = "s3cr3t-database-password"
const EMAIL = "victime@example.com"
const TOKEN = "Bearer eyJhbGciOiJIUzI1NiJ9.c2VjcmV0LXRva2Vu"

const failure = new StateReadFailure(
  `state read failed: password=${SECRET} email=${EMAIL} authorization=${TOKEN}`
)

const AS_OF = new Date("2026-06-01T12:00:00.000Z")

// Scenario-open Actualités keeps the family gate out of the way of the
// retirement/retry assertions; the other four families use production policies.
const POLICY_SET: PublicationPolicySet = {
  ...PRODUCTION_PUBLICATION_POLICIES,
  actualite: scenarioActualitePublicationPolicy({ open: true }),
}

const FAMILIES: readonly PublicationFamily[] = [
  "rubrique",
  "domaine",
  "realisation",
  "actualite",
  "offre-emploi",
]

const SUBJECTS: Readonly<Record<PublicationFamily, PublicationSubjectRef>> = {
  rubrique: { family: "rubrique", key: "a-propos" },
  domaine: { family: "domaine", slug: "eclairage-public" },
  realisation: { family: "realisation", slug: "projet-a" },
  actualite: { family: "actualite", slug: "actualite-a" },
  "offre-emploi": { family: "offre-emploi", slug: "offre-a" },
}

const ROUTES: Readonly<Record<PublicationFamily, string>> = {
  rubrique: "/a-propos",
  domaine: "/domaines-activite/eclairage-public",
  realisation: "/realisations/projet-a",
  actualite: "/actualites",
  "offre-emploi": "/carrieres",
}

const PAGE: PageDocument = {
  key: "a-propos",
  title: "À propos",
  description: "Description factice du test de lecture en échec.",
  blocks: [],
}
const DOMAIN: DomainDocument = {
  slug: "eclairage-public",
  title: "Éclairage public",
  summary: "Description factice du domaine pour le test de lecture en échec.",
  blocks: [],
}
const PROJECT: CaseStudyDocument = {
  slug: "projet-a",
  title: "Projet A",
  service: "Éclairage public",
  location: "Rabat",
  year: 2026,
  scope: "Périmètre factice du test de lecture en échec.",
}
const ACTUALITE: ActualiteDocument = {
  slug: "actualite-a",
  title: "Actualité de test",
  blocks: [{ kind: "intro", paragraphs: ["Paragraphe de test."] }],
}
const JOB: JobOpening = {
  slug: "offre-a",
  title: "Poste de test",
  contractType: "CDI",
  location: "Rabat",
  summary: "Offre de test.",
}

interface SourceOptions {
  readonly fail?: readonly PublicationFamily[]
  readonly failOnce?: readonly PublicationFamily[]
  readonly domainDocument?: DomainDocument
}

function createSource(options: SourceOptions = {}) {
  const calls: PublicationFamily[] = []
  const alwaysFailing = new Set(options.fail ?? [])
  const failingOnce = new Set(options.failOnce ?? [])

  const guard = (family: PublicationFamily): void => {
    calls.push(family)
    if (alwaysFailing.has(family)) throw failure
    if (failingOnce.delete(family)) throw failure
  }

  const source: ContentSource = {
    async readRubriqueSnapshots() {
      guard("rubrique")
      return [
        { key: "a-propos", hasPublishedRevision: true, document: PAGE },
      ]
    },
    async readDomaineSnapshots() {
      guard("domaine")
      return [
        {
          slug: "eclairage-public",
          hasPublishedRevision: true,
          document: options.domainDocument ?? DOMAIN,
        },
      ]
    },
    async readRealisationSnapshots() {
      guard("realisation")
      return {
        candidates: [
          {
            slug: "projet-a",
            hasPublishedRevision: true,
            document: PROJECT,
          },
        ],
        hasPublishedCaseStudy: true,
      }
    },
    async readActualiteSnapshots() {
      guard("actualite")
      return [
        {
          slug: "actualite-a",
          hasPublishedRevision: true,
          document: ACTUALITE,
        },
      ]
    },
    async readOffreEmploiSnapshots() {
      guard("offre-emploi")
      return [
        {
          slug: "offre-a",
          hasPublishedRevision: true,
          document: JOB,
          openingStatus: "open",
        },
      ]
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

  return { source, calls }
}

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

function expectSafeFailureLog(written: readonly string[], route: string): void {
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
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe("publication state read failure through the injectable reader", () => {
  it.each(FAMILIES)(
    "propagates the exact %s read and list error and logs one safe line",
    async (family) => {
      const { source, calls } = createSource({ fail: [family] })
      const reader: PublicationReader = createPublicationReader(
        source,
        POLICY_SET
      )

      for (const perform of [
        () => reader.read(SUBJECTS[family], { asOf: AS_OF }),
        () => reader.list(family, { asOf: AS_OF }),
      ]) {
        let caught: unknown
        try {
          await perform()
        } catch (error) {
          caught = error
        }
        expect(caught).toBe(failure)
        expect((caught as { digest?: string }).digest ?? "").not.toContain(
          "NEXT_HTTP_ERROR_FALLBACK"
        )
      }

      // The rejected family promise was evicted and retried for the second call.
      expect(calls.filter((entry) => entry === family)).toHaveLength(2)

      const written = captureStderr()
      onRequestError(failure, {} as never, {
        routePath: ROUTES[family],
      } as never)
      expectSafeFailureLog(written, ROUTES[family])
    }
  )

  it.each(FAMILIES)(
    "evicts the rejected %s snapshot promise so a retry succeeds",
    async (family) => {
      const { source, calls } = createSource({ failOnce: [family] })
      const reader = createPublicationReader(source, POLICY_SET)

      await expect(
        reader.read(SUBJECTS[family], { asOf: AS_OF })
      ).rejects.toBe(failure)

      const outcome = await reader.read(SUBJECTS[family], { asOf: AS_OF })
      expect(outcome.status).toBe("public")
      if (outcome.status !== "public") throw new Error("expected public")
      expect(await reader.list(family, { asOf: AS_OF })).toHaveLength(1)
      expect(calls.filter((entry) => entry === family)).toHaveLength(2)
    }
  )

  it("propagates a rubrique snapshot failure raised while filtering a public domain link", async () => {
    const domainWithClosedLink: DomainDocument = {
      slug: "eclairage-public",
      title: "Éclairage public",
      blocks: [
        {
          kind: "intro",
          paragraphs: ["Lien brut vers une rubrique non publique."],
          link: {
            label: "Références et partenaires",
            href: "/references-et-partenaires",
          },
        },
      ],
    }
    const { source, calls } = createSource({
      fail: ["rubrique"],
      domainDocument: domainWithClosedLink,
    })
    const reader = createPublicationReader(source, POLICY_SET)

    let caught: unknown
    try {
      await reader.read(
        { family: "domaine", slug: "eclairage-public" },
        { asOf: AS_OF }
      )
    } catch (error) {
      caught = error
    }

    expect(caught).toBe(failure)
    expect((caught as { digest?: string }).digest ?? "").not.toContain(
      "NEXT_HTTP_ERROR_FALLBACK"
    )
    expect(calls).toEqual(["domaine", "rubrique"])

    const written = captureStderr()
    onRequestError(failure, {} as never, {
      routePath: ROUTES.domaine,
    } as never)
    expectSafeFailureLog(written, ROUTES.domaine)
  })

  it("returns a not-public outcome without throwing or writing an error log", async () => {
    const { source } = createSource()
    const notPublic: ContentSource = {
      ...source,
      async readRubriqueSnapshots() {
        return [
          { key: "a-propos", hasPublishedRevision: false, document: PAGE },
        ]
      },
    }
    const written = captureStderr()

    const outcome = await createPublicationReader(notPublic, POLICY_SET).read(
      { family: "rubrique", key: "a-propos" },
      { asOf: AS_OF }
    )

    expect(outcome.status).toBe("not-public")
    expect("document" in outcome).toBe(false)
    if (outcome.status === "not-public") {
      expect(outcome.blockers.map((blocker) => blocker.code)).toContain(
        RUBRIQUE_BLOCKER_CODES.publishedRevisionMissing
      )
    }
    expect(written).toEqual([])
  })
})
