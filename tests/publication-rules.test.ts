import { afterAll, beforeEach, describe, expect, it } from "vitest"

import {
  DOMAINE_BLOCKER_CODES,
  ACTUALITE_BLOCKER_CODES,
  OFFRE_EMPLOI_BLOCKER_CODES,
  REALISATION_BLOCKER_CODES,
  RUBRIQUE_BLOCKER_CODES,
  scenarioActualitePublicationPolicy,
  scenarioDomainePublicationPolicy,
  scenarioOffreEmploiPublicationPolicy,
  scenarioRealisationPublicationPolicy,
  scenarioRubriquePublicationPolicy,
} from "../lib/content/publication-decision"
import { PRODUCTION_PUBLICATION_POLICIES } from "../lib/content/publication-policies"
import {
  createPublicationRules,
  getPublicationRules,
} from "../lib/content/publication-rules"
import { RuntimeConfigError } from "../lib/runtime-config"

const ENV_KEYS = [
  "CONTENT_SOURCE",
  "CONTENT_SCENARIO",
  "DATABASE_URL",
  "PAYLOAD_SECRET",
  "BETTER_AUTH_SECRET",
  "NEXT_PUBLIC_SERVER_URL",
] as const

let savedEnv: Record<string, string | undefined> = {}

function snapshotEnv(): void {
  savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]))
}

function restoreEnv(): void {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key]
    else process.env[key] = savedEnv[key]
  }
}

beforeEach(() => {
  if (Object.keys(savedEnv).length === 0) snapshotEnv()
  restoreEnv()
})

afterAll(() => {
  restoreEnv()
})

const SCENARIO_POLICIES = {
  rubrique: scenarioRubriquePublicationPolicy({
    accueil: { open: true },
    contact: { open: false, message: "Contact fermé pour le scénario." },
  }),
  domaine: scenarioDomainePublicationPolicy({
    "eclairage": { open: false, message: "Domaine fermé pour le scénario." },
    "energies-renouvelables": { open: true },
  }),
  realisation: scenarioRealisationPublicationPolicy({
    "projet-a": { open: true },
    "projet-b": { open: false },
  }),
  actualite: scenarioActualitePublicationPolicy({ open: true }),
  "offre-emploi": scenarioOffreEmploiPublicationPolicy({
    "offre-a": { open: true },
    "offre-b": { open: false },
  }),
} as const

function codesOf(result: { status: string; blockers?: readonly { code: string }[] }) {
  return result.blockers?.map((blocker) => blocker.code) ?? []
}

describe("PublicationRules — synchronous, database-free rules seam", () => {
  it("evaluates the production policies rules-only for all five families", () => {
    const rules = createPublicationRules(PRODUCTION_PUBLICATION_POLICIES)

    const accueil = rules.checkRules({ family: "rubrique", key: "accueil" })
    expect(accueil).toEqual({ status: "state-required" })
    expect(accueil).not.toBeInstanceOf(Promise)

    const references = rules.checkRules({
      family: "rubrique",
      key: "references-et-partenaires",
    })
    expect(references.status).toBe("not-public")
    expect(codesOf(references)).toEqual([RUBRIQUE_BLOCKER_CODES.tierClosed])

    const utility = rules.checkRules({
      family: "rubrique",
      key: "mentions-legales",
    })
    expect(utility).toEqual({ status: "state-required" })

    expect(
      rules.checkRules({ family: "domaine", slug: "electricite-reseaux" })
    ).toEqual({ status: "state-required" })
    expect(
      rules.checkRules({
        family: "domaine",
        slug: "energies-renouvelables",
      })
    ).toEqual({ status: "state-required" })
    expect(
      rules.checkRules({
        family: "domaine",
        slug: "froid-climatisation",
      })
    ).toEqual({ status: "state-required" })

    expect(
      rules.checkRules({ family: "realisation", slug: "projet-a" })
    ).toEqual({ status: "state-required" })

    const actualite = rules.checkRules({ family: "actualite", slug: "actualite-a" })
    expect(actualite.status).toBe("not-public")
    expect(codesOf(actualite)).toEqual([ACTUALITE_BLOCKER_CODES.familyClosed])

    expect(
      rules.checkRules({ family: "offre-emploi", slug: "offre-a" })
    ).toEqual({ status: "state-required" })
  })

  it("evaluates injected scenario policies rules-only for all five families", () => {
    const rules = createPublicationRules(SCENARIO_POLICIES)

    expect(
      rules.checkRules({ family: "rubrique", key: "accueil" })
    ).toEqual({ status: "state-required" })
    const closedRubrique = rules.checkRules({
      family: "rubrique",
      key: "contact",
    })
    expect(closedRubrique.status).toBe("not-public")
    expect(codesOf(closedRubrique)).toEqual([
      RUBRIQUE_BLOCKER_CODES.scenarioClosed,
    ])

    const closedDomaine = rules.checkRules({
      family: "domaine",
      slug: "eclairage",
    })
    expect(closedDomaine.status).toBe("not-public")
    expect(codesOf(closedDomaine)).toEqual([DOMAINE_BLOCKER_CODES.scenarioClosed])
    expect(
      rules.checkRules({
        family: "domaine",
        slug: "energies-renouvelables",
      })
    ).toEqual({ status: "state-required" })

    expect(
      rules.checkRules({ family: "realisation", slug: "projet-a" })
    ).toEqual({ status: "state-required" })
    const closedRealisation = rules.checkRules({
      family: "realisation",
      slug: "projet-b",
    })
    expect(closedRealisation.status).toBe("not-public")
    expect(codesOf(closedRealisation)).toEqual([
      REALISATION_BLOCKER_CODES.scenarioClosed,
    ])

    expect(
      rules.checkRules({ family: "actualite", slug: "actualite-a" })
    ).toEqual({ status: "state-required" })
    expect(
      rules.checkRules({ family: "offre-emploi", slug: "offre-a" })
    ).toEqual({ status: "state-required" })
    const closedOffre = rules.checkRules({
      family: "offre-emploi",
      slug: "offre-b",
    })
    expect(closedOffre.status).toBe("not-public")
    expect(codesOf(closedOffre)).toEqual([
      OFFRE_EMPLOI_BLOCKER_CODES.scenarioClosed,
    ])
  })

  it("returns a uniform unknown outcome for unknown or malformed subjects across every family", () => {
    const rules = createPublicationRules(PRODUCTION_PUBLICATION_POLICIES)
    const malformedSubjects: unknown[] = [
      { family: "rubrique", key: "" },
      { family: "rubrique", key: " contact " },
      { family: "rubrique", key: "/contact" },
      { family: "rubrique", key: "inconnue" },
      { family: "rubrique", key: 42 },
      { family: "domaine", slug: "" },
      { family: "domaine", slug: "eclairage " },
      { family: "domaine", slug: "/domaines-activite/eclairage" },
      { family: "domaine", slug: "inconnu" },
      { family: "domaine", slug: "eclairage?x=1" },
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

    for (const subject of malformedSubjects) {
      expect(
        rules.checkRules(subject as never),
        `subject ${JSON.stringify(subject)} must be unknown`
      ).toEqual({ status: "unknown" })
    }
  })

  it("resolves the active policy set synchronously through the content seam", () => {
    process.env.CONTENT_SOURCE = "fixture"
    process.env.CONTENT_SCENARIO = "p1"

    const fixtureRules = getPublicationRules()
    expect(
      fixtureRules.checkRules({ family: "rubrique", key: "accueil" })
    ).toEqual({ status: "state-required" })
    const closed = fixtureRules.checkRules({
      family: "rubrique",
      key: "references-et-partenaires",
    })
    expect(closed.status).toBe("not-public")
    expect(codesOf(closed)).toEqual([RUBRIQUE_BLOCKER_CODES.scenarioClosed])

    process.env.CONTENT_SOURCE = "cms"
    process.env.DATABASE_URL = "postgres://user:password@127.0.0.1:5432/hay2010"
    process.env.PAYLOAD_SECRET =
      "payload-secret-0123456789-abcdefghijklmnopqrstuvwxyz"
    process.env.BETTER_AUTH_SECRET =
      "better-auth-secret-9876543210-zyxwvutsrqponmlkjihgfedcba"
    process.env.NEXT_PUBLIC_SERVER_URL = "https://hay2010.ma"

    const cmsRules = getPublicationRules()
    const references = cmsRules.checkRules({
      family: "rubrique",
      key: "references-et-partenaires",
    })
    expect(references.status).toBe("not-public")
    expect(codesOf(references)).toEqual([RUBRIQUE_BLOCKER_CODES.tierClosed])
    const actualite = cmsRules.checkRules({
      family: "actualite",
      slug: "actualite-a",
    })
    expect(actualite.status).toBe("not-public")
    expect(codesOf(actualite)).toEqual([ACTUALITE_BLOCKER_CODES.familyClosed])
  })

  it("propagates RuntimeConfigError synchronously from the active policy resolution", () => {
    process.env.CONTENT_SOURCE = "inconnu"

    expect(() => getPublicationRules()).toThrow(RuntimeConfigError)

    // An explicitly injected policy set never reads the runtime environment.
    const explicit = createPublicationRules(SCENARIO_POLICIES)
    expect(
      explicit.checkRules({ family: "rubrique", key: "accueil" })
    ).toEqual({ status: "state-required" })
  })
})
