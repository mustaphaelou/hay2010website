import { afterAll, beforeAll, describe, expect, it } from "vitest"

import {
  PRODUCTION_PUBLICATION_POLICIES,
  getActualitePublicationPolicy,
  getDomainePublicationPolicy,
  getFixturePublicationPolicySet,
  getOffreEmploiPublicationPolicy,
  getPublicationPolicySet,
  getRealisationPublicationPolicy,
  getRubriquePublicationPolicy,
} from "../lib/content"
import {
  PRODUCTION_ACTUALITE_PUBLICATION_POLICY,
  PRODUCTION_DOMAINE_PUBLICATION_POLICY,
  PRODUCTION_OFFRE_EMPLOI_PUBLICATION_POLICY,
  PRODUCTION_REALISATION_PUBLICATION_POLICY,
  PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
  actualiteSubject,
  evaluatePublication,
} from "../lib/content/publication-decision"

const ENV_KEYS = ["CONTENT_SOURCE", "CONTENT_SCENARIO", "DATABASE_URL", "PAYLOAD_SECRET", "BETTER_AUTH_SECRET", "NEXT_PUBLIC_SERVER_URL"] as const

let savedEnv: Record<string, string | undefined> = {}

beforeAll(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]))
})

afterAll(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key]
    else process.env[key] = savedEnv[key]
  }
})

describe("PublicationPolicySet", () => {
  it("exports the five production policies keyed by PublicationFamily", () => {
    expect(Object.keys(PRODUCTION_PUBLICATION_POLICIES).sort()).toEqual([
      "actualite",
      "domaine",
      "offre-emploi",
      "realisation",
      "rubrique",
    ])
    expect(PRODUCTION_PUBLICATION_POLICIES.rubrique).toBe(
      PRODUCTION_RUBRIQUE_PUBLICATION_POLICY
    )
    expect(PRODUCTION_PUBLICATION_POLICIES.domaine).toBe(
      PRODUCTION_DOMAINE_PUBLICATION_POLICY
    )
    expect(PRODUCTION_PUBLICATION_POLICIES.realisation).toBe(
      PRODUCTION_REALISATION_PUBLICATION_POLICY
    )
    expect(PRODUCTION_PUBLICATION_POLICIES.actualite).toBe(
      PRODUCTION_ACTUALITE_PUBLICATION_POLICY
    )
    expect(PRODUCTION_PUBLICATION_POLICIES["offre-emploi"]).toBe(
      PRODUCTION_OFFRE_EMPLOI_PUBLICATION_POLICY
    )
  })

  it("selects the one fixture scenario policy set in fixture mode while legacy getters stay compatible", () => {
    process.env.CONTENT_SOURCE = "fixture"
    process.env.CONTENT_SCENARIO = "p1"

    const set = getPublicationPolicySet()
    const fixtureSet = getFixturePublicationPolicySet()
    expect(Object.keys(set).sort()).toEqual([
      "actualite",
      "domaine",
      "offre-emploi",
      "realisation",
      "rubrique",
    ])
    const shape = (policy: {
      readonly family: string
      readonly conditions: readonly { readonly code: string }[]
    }) => ({
      family: policy.family,
      codes: policy.conditions.map((condition) => condition.code),
    })
    for (const family of Object.keys(set) as Array<keyof typeof set>) {
      expect(set[family].family).toBe(family)
      expect(shape(set[family])).toEqual(shape(fixtureSet[family]))
    }
    expect(shape(getRubriquePublicationPolicy())).toEqual(shape(set.rubrique))
    expect(shape(getDomainePublicationPolicy())).toEqual(shape(set.domaine))
    expect(shape(getRealisationPublicationPolicy())).toEqual(
      shape(set.realisation)
    )
    expect(shape(getActualitePublicationPolicy())).toEqual(shape(set.actualite))
    expect(shape(getOffreEmploiPublicationPolicy())).toEqual(
      shape(set["offre-emploi"])
    )

    // The fixture scenario gate is the active policy: production keeps its
    // own code-owned family gate instead.
    const scenarioDecision = evaluatePublication({
      subject: actualiteSubject("actualite-test"),
      policy: set.actualite,
    })
    expect(scenarioDecision).toMatchObject({ status: "not-public" })
    if (scenarioDecision.status === "not-public") {
      expect(scenarioDecision.blockers.map((blocker) => blocker.code)).toContain(
        "actualite.scenario-closed"
      )
    }
    const productionDecision = evaluatePublication({
      subject: actualiteSubject("actualite-test"),
      policy: PRODUCTION_PUBLICATION_POLICIES.actualite,
    })
    if (productionDecision.status === "not-public") {
      expect(productionDecision.blockers.map((blocker) => blocker.code)).toContain(
        "actualite.family-closed"
      )
    }
  })

  it("selects the production policy set in CMS mode without initialising Payload", () => {
    process.env.CONTENT_SOURCE = "cms"
    process.env.DATABASE_URL = "postgres://user:password@127.0.0.1:5432/hay2010"
    process.env.PAYLOAD_SECRET =
      "payload-secret-0123456789-abcdefghijklmnopqrstuvwxyz"
    process.env.BETTER_AUTH_SECRET =
      "better-auth-secret-9876543210-zyxwvutsrqponmlkjihgfedcba"
    process.env.NEXT_PUBLIC_SERVER_URL = "https://hay2010.ma"

    expect(getPublicationPolicySet()).toBe(PRODUCTION_PUBLICATION_POLICIES)
    expect(getRubriquePublicationPolicy()).toBe(
      PRODUCTION_RUBRIQUE_PUBLICATION_POLICY
    )
    expect(getDomainePublicationPolicy()).toBe(
      PRODUCTION_DOMAINE_PUBLICATION_POLICY
    )
    expect(getRealisationPublicationPolicy()).toBe(
      PRODUCTION_REALISATION_PUBLICATION_POLICY
    )
    expect(getActualitePublicationPolicy()).toBe(
      PRODUCTION_ACTUALITE_PUBLICATION_POLICY
    )
    expect(getOffreEmploiPublicationPolicy()).toBe(
      PRODUCTION_OFFRE_EMPLOI_PUBLICATION_POLICY
    )
  })
})
