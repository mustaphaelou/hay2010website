/**
 * The primary seam of ADR-0008: the pure Publication decision.
 *
 * Every case goes through the public interface with a semantic subject (a
 * rubrique key, a Domaine slug or a Réalisation slug), a policy, an optional
 * state snapshot and an explicit date. No database, no URL, no provider, no
 * private helper. The message text is read only to assert that a blocker
 * carries the policy's admin-facing wording; the stable code is the contract
 * callers match on.
 */
import { describe, expect, it } from "vitest"

import {
  DOMAINE_BLOCKER_CODES,
  evaluatePublication,
  PRODUCTION_DOMAINE_PUBLICATION_POLICY,
  PRODUCTION_REALISATION_PUBLICATION_POLICY,
  PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
  REALISATION_BLOCKER_CODES,
  realisationSubject,
  scenarioDomainePublicationPolicy,
  scenarioRealisationPublicationPolicy,
  scenarioRubriquePublicationPolicy,
  type PublicationBlocker,
  type PublicationDecision,
  type PublicationPolicy,
  type PublicationStateSnapshot,
  type RealisationSubject,
  type RubriqueSubject,
} from "../lib/content/publication-decision"
import { DOMAINE_KEYS } from "../lib/site/domaine-registry"
import { RUBRIQUE_REGISTRY } from "../lib/site/rubrique-registry"
import type { RubriqueKey } from "../lib/content/types"

/** Every test passes a date explicitly, even though rubriques have no time rule yet. */
const AS_OF = new Date("2026-12-15T12:00:00.000Z")

const subject = (key: RubriqueKey): RubriqueSubject => ({ family: "rubrique", key })

const WITH_REVISION: PublicationStateSnapshot = {
  hasPublishedRevision: true,
  hasRequiredPageDocument: true,
}

const WITHOUT_REVISION: PublicationStateSnapshot = {
  hasPublishedRevision: false,
  hasRequiredPageDocument: true,
}

const WITHOUT_DOCUMENT: PublicationStateSnapshot = {
  hasPublishedRevision: true,
  hasRequiredPageDocument: false,
}

const WITHOUT_BOTH: PublicationStateSnapshot = {
  hasPublishedRevision: false,
  hasRequiredPageDocument: false,
}

function decide(
  key: RubriqueKey,
  state?: PublicationStateSnapshot,
  policy: PublicationPolicy = PRODUCTION_RUBRIQUE_PUBLICATION_POLICY
): PublicationDecision {
  return evaluatePublication({
    subject: subject(key),
    policy,
    ...(state ? { state } : {}),
    asOf: AS_OF,
  })
}

function codes(decision: PublicationDecision): readonly string[] {
  return decision.status === "not-public"
    ? decision.blockers.map((blocker) => blocker.code)
    : []
}

function blockers(decision: PublicationDecision): readonly PublicationBlocker[] {
  if (decision.status !== "not-public") {
    throw new Error(`expected a not-public decision, got ${decision.status}`)
  }
  return decision.blockers
}

const P1_KEYS: readonly RubriqueKey[] = [
  "accueil",
  "a-propos",
  "domaines-activite",
  "realisations",
  "contact",
  "carrieres",
  "mentions-legales",
  "politique-de-confidentialite",
]

const TIER_CLOSED_KEYS: readonly RubriqueKey[] = [
  "moyens-et-competences",
  "references-et-partenaires",
  "actualites",
]

const LEGAL_UTILITY_KEYS: readonly RubriqueKey[] = [
  "mentions-legales",
  "politique-de-confidentialite",
]

const CMS_BACKED_KEYS: readonly RubriqueKey[] = [
  "accueil",
  "a-propos",
  "domaines-activite",
  "realisations",
  "contact",
  "carrieres",
]

describe("publication decision — rubriques and pages utilitaires", () => {
  it("is public for every P1 rubrique with a published revision and its page document", () => {
    for (const key of P1_KEYS) {
      expect(decide(key, WITH_REVISION), key).toEqual({ status: "public" })
    }
  })

  it("keeps the code-owned tier gate: P2 and P3 are not public even with every state fact met", () => {
    for (const key of TIER_CLOSED_KEYS) {
      const decision = decide(key, WITH_REVISION)
      expect(decision.status, key).toBe("not-public")
      expect(codes(decision), key).toEqual(["rubrique.tier-closed"])
      expect(blockers(decision)[0]?.source, key).toBe("code")
      expect(blockers(decision)[0]?.message.trim().length, key).toBeGreaterThan(0)
    }
  })

  it("names every unmet blocker in the stable order code gate → Published revision → required page document", () => {
    for (const key of TIER_CLOSED_KEYS) {
      expect(codes(decide(key, WITHOUT_BOTH)), key).toEqual([
        "rubrique.tier-closed",
        "rubrique.published-revision-missing",
        "rubrique.page-document-missing",
      ])
    }

    for (const key of CMS_BACKED_KEYS) {
      expect(codes(decide(key, WITHOUT_BOTH)), key).toEqual([
        "rubrique.published-revision-missing",
        "rubrique.page-document-missing",
      ])
      expect(codes(decide(key, WITHOUT_REVISION)), key).toEqual([
        "rubrique.published-revision-missing",
      ])
      expect(codes(decide(key, WITHOUT_DOCUMENT)), key).toEqual([
        "rubrique.page-document-missing",
      ])
    }
  })

  it("assigns the source of each blocker: code-owned rules first, publication state after", () => {
    const decision = decide("references-et-partenaires", WITHOUT_BOTH)
    expect(
      blockers(decision).map((blocker) => [blocker.code, blocker.source])
    ).toEqual([
      ["rubrique.tier-closed", "code"],
      ["rubrique.published-revision-missing", "state"],
      ["rubrique.page-document-missing", "state"],
    ])
  })

  it("treats the two legal pages as code-owned utilities: no CMS Published revision is required", () => {
    for (const key of LEGAL_UTILITY_KEYS) {
      // Code-owned prose and structure: there is no CMS document to publish.
      expect(decide(key, WITHOUT_REVISION), key).toEqual({ status: "public" })
      expect(codes(decide(key, WITHOUT_BOTH)), key).toEqual([
        "rubrique.page-document-missing",
      ])
    }
  })

  it("treats Carrières as a CMS-backed utility: it needs a Published revision and its document", () => {
    expect(decide("carrieres", WITH_REVISION)).toEqual({ status: "public" })
    expect(codes(decide("carrieres", WITHOUT_REVISION))).toEqual([
      "rubrique.published-revision-missing",
    ])
    expect(codes(decide("carrieres", WITHOUT_DOCUMENT))).toEqual([
      "rubrique.page-document-missing",
    ])
  })

  it("returns state required when a required rubrique fact is absent, and never fabricates a blocker", () => {
    const withoutRevisionFact: PublicationStateSnapshot = {
      hasRequiredPageDocument: true,
    }
    const withoutDocumentFact: PublicationStateSnapshot = {
      hasPublishedRevision: true,
    }

    expect(decide("a-propos", withoutRevisionFact)).toEqual({ status: "state-required" })
    expect(decide("a-propos", withoutDocumentFact)).toEqual({ status: "state-required" })

    // A fact the snapshot proves unmet still produces its own blocker; the
    // absent fact is not turned into a second, fabricated blocker.
    expect(decide("a-propos", { hasPublishedRevision: false })).toEqual({
      status: "not-public",
      blockers: [
        {
          code: "rubrique.published-revision-missing",
          message:
            "Page non publiée dans le CMS (À propos). Publiez-la depuis sa fiche pour la rendre visible ; la dépublication la retire sans la supprimer.",
          source: "state",
        },
      ],
    })

    // A proven code-owned blocker is still reported when state facts are absent.
    const tierClosed = decide("moyens-et-competences", withoutDocumentFact)
    expect(tierClosed.status).toBe("not-public")
    expect(codes(tierClosed)).toEqual(["rubrique.tier-closed"])
  })

  it("returns state required — never public or not public — when rules alone cannot decide", () => {
    for (const key of P1_KEYS) {
      expect(decide(key), key).toEqual({ status: "state-required" })
    }
  })

  it("returns not public from rules alone when the policy already closes the subject", () => {
    for (const key of TIER_CLOSED_KEYS) {
      const decision = decide(key)
      expect(decision.status, key).toBe("not-public")
      expect(codes(decision), key).toEqual(["rubrique.tier-closed"])
    }
  })

  it("carries the admin-facing message for every blocker and a stable unique code", () => {
    for (const key of [...P1_KEYS, ...TIER_CLOSED_KEYS]) {
      const decision = decide(key, WITHOUT_BOTH)
      if (decision.status !== "not-public") continue
      const seen = new Set<string>()
      for (const blocker of decision.blockers) {
        expect(blocker.code, key).toMatch(/^rubrique\.[a-z][a-z-]+$/)
        expect(blocker.code).not.toMatch(/URL|https?:\/\//)
        expect(seen.has(blocker.code), `${key} repeats ${blocker.code}`).toBe(false)
        seen.add(blocker.code)
        expect(blocker.message.trim().length, `${key} ${blocker.code}`).toBeGreaterThan(0)
      }
    }
  })

  it("names a rubrique by its semantic key, including Page utilitaire, never by a URL", () => {
    // Same key through the two entry points yields the same decision; the
    // evaluator never parses a href. A URL-shaped key is not a subject.
    expect(decide("a-propos", WITH_REVISION)).toEqual(
      decide("a-propos", WITH_REVISION, PRODUCTION_RUBRIQUE_PUBLICATION_POLICY)
    )
    expect(RUBRIQUE_REGISTRY.find((entry) => entry.key === "carrieres")?.kind).toBe(
      "utility"
    )
    expect(() =>
      evaluatePublication({
        subject: { family: "rubrique", key: "/a-propos" as RubriqueKey },
        policy: PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
        state: WITH_REVISION,
        asOf: AS_OF,
      })
    ).toThrow()
  })

  it("lets the fixture adapter pass a scenario policy that opens a later phase — production cannot", () => {
    // A test-only scenario policy: only the gates the scenario names are open.
    // Its state conditions and their messages come from the same family policy.
    const scenarioPolicy = scenarioRubriquePublicationPolicy({
      "moyens-et-competences": { open: true },
      "references-et-partenaires": { open: true },
      "a-propos": { open: false, message: "Scénario de test : rubrique fermée." },
      "actualites": { open: false, message: "Palier P3 — scénario de test." },
      contact: { open: true },
    })

    // The fixture can open P2 with the same state snapshot the production
    // policy answers with a code-owned tier blocker.
    expect(decide("moyens-et-competences", WITH_REVISION, scenarioPolicy)).toEqual({
      status: "public",
    })
    expect(codes(decide("moyens-et-competences", WITH_REVISION))).toEqual([
      "rubrique.tier-closed",
    ])

    // A closed scenario rubrique is not public from rules alone; the production
    // default stays closed even when the scenario opens it.
    expect(codes(decide("a-propos", undefined, scenarioPolicy))).toEqual([
      "rubrique.scenario-closed",
    ])
    expect(codes(decide("moyens-et-competences", undefined))).toEqual([
      "rubrique.tier-closed",
    ])

    // Rules-only still defers the state-dependent subjects.
    expect(decide("contact", undefined, scenarioPolicy)).toEqual({
      status: "state-required",
    })

    // The scenario's state conditions are the shared ones: a missing document
    // (or revision) closes an allowed P2 rubrique too.
    expect(codes(decide("moyens-et-competences", WITHOUT_DOCUMENT, scenarioPolicy))).toEqual([
      "rubrique.page-document-missing",
    ])
    expect(
      codes(decide("moyens-et-competences", WITHOUT_REVISION, scenarioPolicy))
    ).toEqual(["rubrique.published-revision-missing"])
  })

  it("accepts an explicit evaluation date and ignores it for a family with no time-based rule", () => {
    const early = evaluatePublication({
      subject: subject("a-propos"),
      policy: PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
      state: WITH_REVISION,
      asOf: new Date("2020-01-01T00:00:00.000Z"),
    })
    const late = evaluatePublication({
      subject: subject("a-propos"),
      policy: PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
      state: WITH_REVISION,
      asOf: new Date("2030-01-01T00:00:00.000Z"),
    })
    expect(early).toEqual(late)
  })

  it("guards the policy family: a rubrique subject is never evaluated by another family's policy", () => {
    const otherFamilyPolicy: PublicationPolicy = {
      ...PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
      family: "domaine",
    }
    expect(() => decide("a-propos", WITH_REVISION, otherFamilyPolicy)).toThrow()
  })
})

/** The four state facts of a Réalisation; a real adapter supplies all of them. */
const R_PUBLIC: PublicationStateSnapshot = {
  hasPublishedRevision: true,
  hasRequiredPageDocument: true,
  hasPublishedFamilyMember: true,
}

const R_NO_FAMILY: PublicationStateSnapshot = {
  ...R_PUBLIC,
  hasPublishedFamilyMember: false,
}

const R_NO_REVISION: PublicationStateSnapshot = {
  ...R_PUBLIC,
  hasPublishedRevision: false,
}

const R_NO_DOCUMENT: PublicationStateSnapshot = {
  ...R_PUBLIC,
  hasRequiredPageDocument: false,
}

const R_WITHOUT_BOTH_RECORD_FACTS: PublicationStateSnapshot = {
  hasPublishedRevision: false,
  hasRequiredPageDocument: false,
  hasPublishedFamilyMember: true,
}

const R_ALL_MISSING: PublicationStateSnapshot = {
  hasPublishedRevision: false,
  hasRequiredPageDocument: false,
  hasPublishedFamilyMember: false,
}

const real = (slug: string): RealisationSubject => realisationSubject(slug)

function decideRealisation(
  slug: string,
  state?: PublicationStateSnapshot,
  policy: PublicationPolicy = PRODUCTION_REALISATION_PUBLICATION_POLICY
): PublicationDecision {
  return evaluatePublication({
    subject: real(slug),
    policy,
    ...(state ? { state } : {}),
    asOf: AS_OF,
  })
}

describe("publication decision — réalisations and the first-published detail family", () => {
  const ONE = "eclairage-public-rabat-sale-2024"
  const TWO = "postes-transformation-kenitra-2023"
  const ONGOING = "renovation-eclairage-public-rabat-en-cours"

  it("keeps every fiche not public while the family has no published member", () => {
    for (const slug of [ONE, TWO, ONGOING]) {
      const decision = decideRealisation(slug, R_NO_FAMILY)
      expect(decision.status, slug).toBe("not-public")
      expect(codes(decision), slug).toEqual(["realisation.family-closed"])
      expect(blockers(decision)[0]?.source, slug).toBe("state")
    }
  })

  it("opens the detail family at exactly the FIRST published Réalisation — one member is enough", () => {
    // No count or three-project threshold exists: the family fact is a boolean
    // "a published member exists". One published member is public.
    expect(decideRealisation(ONE, R_PUBLIC)).toEqual({ status: "public" })
    expect(decideRealisation(ONE, { ...R_PUBLIC, hasPublishedFamilyMember: true })).toEqual(
      { status: "public" }
    )
    // The same rule applies to an ongoing Chantier en cours: it is a published
    // case-study member and opens the fiche family on its own.
    expect(decideRealisation(ONGOING, R_PUBLIC)).toEqual({ status: "public" })
    // The family rule never demands a second published member.
    expect(
      decideRealisation(TWO, R_PUBLIC)
    ).toEqual({ status: "public" })
    // And the family rule never opens a record whose own revision is missing.
    expect(codes(decideRealisation(TWO, R_NO_REVISION))).toEqual([
      "realisation.published-revision-missing",
    ])
  })

  it("keeps a same-family unpublished or draft record not public even though the family is open", () => {
    const decision = decideRealisation(TWO, R_NO_REVISION)
    expect(decision.status).toBe("not-public")
    expect(codes(decision)).toEqual(["realisation.published-revision-missing"])
    expect(blockers(decision)[0]?.source).toBe("state")
    expect(blockers(decision)[0]?.message).toContain("publiée")
  })

  it("names the missing Published revision and the missing required page document separately", () => {
    expect(codes(decideRealisation(ONE, R_NO_REVISION))).toEqual([
      REALISATION_BLOCKER_CODES.publishedRevisionMissing,
    ])
    expect(codes(decideRealisation(ONE, R_NO_DOCUMENT))).toEqual([
      REALISATION_BLOCKER_CODES.pageDocumentMissing,
    ])
  })

  it("returns EVERY unmet condition in the stable order code gate → Published revision → required page document → family rule", () => {
    expect(codes(decideRealisation(ONE, R_WITHOUT_BOTH_RECORD_FACTS))).toEqual([
      "realisation.published-revision-missing",
      "realisation.page-document-missing",
    ])
    expect(codes(decideRealisation(ONE, R_ALL_MISSING))).toEqual([
      "realisation.published-revision-missing",
      "realisation.page-document-missing",
      "realisation.family-closed",
    ])
    expect(
      blockers(decideRealisation(ONE, R_ALL_MISSING)).map((blocker) => blocker.source)
    ).toEqual(["state", "state", "state"])

    // A scenario-closed code gate precedes every state condition.
    const scenarioPolicy = scenarioRealisationPublicationPolicy({
      [ONE]: { open: false, message: "Scénario de test : réalisation fermée." },
    })
    const all = decideRealisation(ONE, R_ALL_MISSING, scenarioPolicy)
    expect(codes(all)).toEqual([
      REALISATION_BLOCKER_CODES.scenarioClosed,
      "realisation.published-revision-missing",
      "realisation.page-document-missing",
      "realisation.family-closed",
    ])
    expect(
      blockers(all).map((blocker) => [blocker.source, blocker.code])
    ).toEqual([
      ["code", "realisation.scenario-closed"],
      ["state", "realisation.published-revision-missing"],
      ["state", "realisation.page-document-missing"],
      ["state", "realisation.family-closed"],
    ])
  })

  it("returns state required — never public or not public — from rules alone", () => {
    for (const slug of [ONE, TWO, ONGOING]) {
      expect(decideRealisation(slug)).toEqual({ status: "state-required" })
    }
  })

  it("lets only the fixture adapter pass a scenario policy; its closed gates apply before state", () => {
    const scenarioPolicy = scenarioRealisationPublicationPolicy({
      [ONE]: { open: true },
      [TWO]: { open: false, message: "Scénario de test : autre réalisation fermée." },
      [ONGOING]: { open: true },
    })

    // The scenario opens one published member: that fiche defers to state, the
    // closed one is a code rule, and an unlisted slug is closed as well.
    expect(decideRealisation(ONE, R_PUBLIC, scenarioPolicy)).toEqual({ status: "public" })
    expect(decideRealisation(ONGOING, R_PUBLIC, scenarioPolicy)).toEqual({
      status: "public",
    })
    expect(decideRealisation(ONE, undefined, scenarioPolicy)).toEqual({
      status: "state-required",
    })
    expect(codes(decideRealisation(TWO, R_PUBLIC, scenarioPolicy))).toEqual([
      "realisation.scenario-closed",
    ])
    expect(codes(decideRealisation("slug-hors-scenario", R_PUBLIC, scenarioPolicy))).toEqual([
      "realisation.scenario-closed",
    ])
    expect(decideRealisation(TWO, undefined, scenarioPolicy).status).toBe("not-public")

    // An empty scenario gate map closes the whole detail family from rules.
    const closedFamily = scenarioRealisationPublicationPolicy({})
    for (const slug of [ONE, TWO, ONGOING]) {
      expect(codes(decideRealisation(slug, undefined, closedFamily))).toEqual([
        "realisation.scenario-closed",
      ])
    }

    // The production policy is still the fixed default: the scenario has
    // opened ONE, but production with an all-met state is the only authority.
    expect(decideRealisation(ONE, R_PUBLIC)).toEqual({ status: "public" })
    expect(codes(decideRealisation(ONE, R_NO_FAMILY))).toEqual([
      "realisation.family-closed",
    ])

    // The shared state conditions still apply to a scenario-open realisation.
    expect(codes(decideRealisation(ONE, R_NO_REVISION, scenarioPolicy))).toEqual([
      "realisation.published-revision-missing",
    ])
    expect(codes(decideRealisation(ONE, R_NO_DOCUMENT, scenarioPolicy))).toEqual([
      "realisation.page-document-missing",
    ])
  })

  it("returns state required when the family fact is absent from a supplied state snapshot", () => {
    const withoutFamilyFact: PublicationStateSnapshot = {
      hasPublishedRevision: true,
      hasRequiredPageDocument: true,
    }
    expect(decideRealisation(ONE, withoutFamilyFact)).toEqual({
      status: "state-required",
    })
  })

  it("returns state required for absent revision/document facts and names only proven blockers", () => {
    const withoutRevisionFact: PublicationStateSnapshot = {
      hasRequiredPageDocument: true,
      hasPublishedFamilyMember: true,
    }
    const withoutDocumentFact: PublicationStateSnapshot = {
      hasPublishedRevision: true,
      hasPublishedFamilyMember: true,
    }
    expect(decideRealisation(ONE, withoutRevisionFact)).toEqual({
      status: "state-required",
    })
    expect(decideRealisation(ONE, withoutDocumentFact)).toEqual({
      status: "state-required",
    })

    const revisionMissing: PublicationStateSnapshot = {
      hasPublishedRevision: false,
      hasPublishedFamilyMember: true,
    }
    const decision = decideRealisation(ONE, revisionMissing)
    expect(decision.status).toBe("not-public")
    expect(codes(decision)).toEqual(["realisation.published-revision-missing"])
  })

  it("names a réalisation by its semantic slug, never by a URL", () => {
    expect(real(ONE)).toEqual({ family: "realisation", slug: ONE })
    expect(decideRealisation(ONE, R_PUBLIC)).toEqual(
      decideRealisation(ONE, R_PUBLIC, PRODUCTION_REALISATION_PUBLICATION_POLICY)
    )
    for (const url of [
      "/realisations/eclairage-public-rabat-sale-2024",
      "https://hay2010.ma/realisations/eclairage-public-rabat-sale-2024",
      "eclairage-public-rabat-sale-2024?draft=true",
      "",
    ]) {
      expect(() => real(url), url).toThrow()
      expect(
        () =>
          evaluatePublication({
            subject: { family: "realisation", slug: url },
            policy: PRODUCTION_REALISATION_PUBLICATION_POLICY,
            state: R_PUBLIC,
            asOf: AS_OF,
          }),
        url
      ).toThrow()
    }
  })

  it("carries an admin-facing message and a stable unique code for every realisation blocker", () => {
    const seen = new Set<string>()
    for (const blocker of blockers(decideRealisation(ONE, R_ALL_MISSING))) {
      expect(blocker.code).toMatch(/^realisation\.[a-z][a-z-]+$/)
      expect(blocker.code).not.toMatch(/URL|https?:\/\//)
      expect(seen.has(blocker.code)).toBe(false)
      seen.add(blocker.code)
      expect(blocker.message.trim().length).toBeGreaterThan(0)
      expect(blocker.message).not.toMatch(/trois|three/i)
    }
    expect(blockers(decideRealisation(ONE, R_ALL_MISSING)).map((blocker) => blocker.code)).toEqual([
      REALISATION_BLOCKER_CODES.publishedRevisionMissing,
      REALISATION_BLOCKER_CODES.pageDocumentMissing,
      REALISATION_BLOCKER_CODES.familyClosed,
    ])
  })

  it("accepts an explicit evaluation date and ignores it for the date-free realisation family", () => {
    const early = evaluatePublication({
      subject: real(ONE),
      policy: PRODUCTION_REALISATION_PUBLICATION_POLICY,
      state: R_PUBLIC,
      asOf: new Date("2020-01-01T00:00:00.000Z"),
    })
    const late = evaluatePublication({
      subject: real(ONE),
      policy: PRODUCTION_REALISATION_PUBLICATION_POLICY,
      state: R_PUBLIC,
      asOf: new Date("2030-01-01T00:00:00.000Z"),
    })
    expect(early).toEqual(late)
  })

  it("guards the policy family: a réalisation subject is never evaluated by a rubrique policy", () => {
    expect(() =>
      evaluatePublication({
        subject: real(ONE),
        policy: PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
        state: R_PUBLIC,
        asOf: AS_OF,
      })
    ).toThrow()
  })
})

/**
 * The Domaine d'activité family (#167) has its own semantic subject: a
 * canonical Domaine slug, never a URL. The same evaluator, blocker ordering
 * and state snapshot shape apply.
 */
const OPEN_DOMAIN_SLUGS = [
  "eclairage-public",
  "installations-electriques",
  "infrastructures-reseaux-electriques",
] as const

const CODE_GATED_DOMAIN_SLUGS = [
  "energies-renouvelables",
  "fourniture-equipements",
] as const

function domaineSubject(slug: string) {
  return { family: "domaine" as const, slug }
}

function decideDomaine(
  slug: string,
  state?: PublicationStateSnapshot,
  policy: PublicationPolicy = PRODUCTION_DOMAINE_PUBLICATION_POLICY
): PublicationDecision {
  return evaluatePublication({
    subject: domaineSubject(slug),
    policy,
    ...(state ? { state } : {}),
    asOf: AS_OF,
  })
}

describe("publication decision — domaines d’activité", () => {
  it("is public for every allowed Domaine with a Published revision and its page document", () => {
    for (const slug of OPEN_DOMAIN_SLUGS) {
      expect(decideDomaine(slug, WITH_REVISION), slug).toEqual({ status: "public" })
    }
  })

  it("keeps the code-owned Domaine gate: the two closed domains stay closed with their admin-facing reason", () => {
    const expectedReasons: Readonly<Record<string, string>> = {
      "energies-renouvelables":
        "Périmètre réel à confirmer par écrit par l’owner (CDC §4.3). Barrière code-owned : le palier solaire ne s’ouvre pas depuis l’admin.",
      "fourniture-equipements":
        "Catalogue et autorisations de distribution et de marque manquants (CDC §4.5). Barrière code-owned : ne s’ouvre pas depuis l’admin.",
    }

    for (const slug of CODE_GATED_DOMAIN_SLUGS) {
      const decision = decideDomaine(slug, WITH_REVISION)
      expect(decision.status, slug).toBe("not-public")
      expect(codes(decision), slug).toEqual([DOMAINE_BLOCKER_CODES.gateClosed])
      expect(blockers(decision)[0]?.source, slug).toBe("code")
      expect(blockers(decision)[0]?.message, slug).toBe(expectedReasons[slug])
    }
  })

  it("names every unmet Domaine blocker in the stable order code gate → Published revision → required page document", () => {
    for (const slug of CODE_GATED_DOMAIN_SLUGS) {
      const decision = decideDomaine(slug, WITHOUT_BOTH)
      expect(codes(decision), slug).toEqual([
        DOMAINE_BLOCKER_CODES.gateClosed,
        DOMAINE_BLOCKER_CODES.publishedRevisionMissing,
        DOMAINE_BLOCKER_CODES.pageDocumentMissing,
      ])
      expect(
        blockers(decision).map((blocker) => [blocker.code, blocker.source]),
        slug
      ).toEqual([
        [DOMAINE_BLOCKER_CODES.gateClosed, "code"],
        [DOMAINE_BLOCKER_CODES.publishedRevisionMissing, "state"],
        [DOMAINE_BLOCKER_CODES.pageDocumentMissing, "state"],
      ])
    }

    for (const slug of OPEN_DOMAIN_SLUGS) {
      expect(codes(decideDomaine(slug, WITHOUT_BOTH)), slug).toEqual([
        DOMAINE_BLOCKER_CODES.publishedRevisionMissing,
        DOMAINE_BLOCKER_CODES.pageDocumentMissing,
      ])
      expect(codes(decideDomaine(slug, WITHOUT_REVISION)), slug).toEqual([
        DOMAINE_BLOCKER_CODES.publishedRevisionMissing,
      ])
      expect(codes(decideDomaine(slug, WITHOUT_DOCUMENT)), slug).toEqual([
        DOMAINE_BLOCKER_CODES.pageDocumentMissing,
      ])
    }
  })

  it("returns state required — never public or not public — when rules alone cannot decide", () => {
    for (const slug of OPEN_DOMAIN_SLUGS) {
      expect(decideDomaine(slug), slug).toEqual({ status: "state-required" })
    }
  })

  it("returns state required for absent Domaine facts and never fabricates a blocker", () => {
    expect(decideDomaine("eclairage-public", { hasRequiredPageDocument: true })).toEqual({
      status: "state-required",
    })
    expect(decideDomaine("eclairage-public", { hasPublishedRevision: true })).toEqual({
      status: "state-required",
    })

    // A code-owned gate is proven from rules: it stays not public with only
    // that proven blocker when the state facts are absent.
    const gated = decideDomaine("energies-renouvelables", {
      hasRequiredPageDocument: true,
    })
    expect(gated.status).toBe("not-public")
    expect(codes(gated)).toEqual([DOMAINE_BLOCKER_CODES.gateClosed])

    // A proven state blocker is returned alone when the other fact is absent.
    const proven = decideDomaine("eclairage-public", { hasPublishedRevision: false })
    expect(proven.status).toBe("not-public")
    expect(codes(proven)).toEqual([DOMAINE_BLOCKER_CODES.publishedRevisionMissing])
  })

  it("returns not public from rules alone when the code-owned Domaine gate closes the slug", () => {
    for (const slug of CODE_GATED_DOMAIN_SLUGS) {
      const decision = decideDomaine(slug)
      expect(decision.status, slug).toBe("not-public")
      expect(codes(decision), slug).toEqual([DOMAINE_BLOCKER_CODES.gateClosed])
    }
  })

  it("carries the admin-facing message for every blocker and a stable unique Domaine code", () => {
    for (const slug of [...OPEN_DOMAIN_SLUGS, ...CODE_GATED_DOMAIN_SLUGS]) {
      const decision = decideDomaine(slug, WITHOUT_BOTH)
      expect(decision.status, slug).toBe("not-public")
      const seen = new Set<string>()
      for (const blocker of blockers(decision)) {
        expect(blocker.code, slug).toMatch(/^domaine\.[a-z][a-z-]+$/)
        expect(blocker.code).not.toMatch(/URL|https?:\/\//)
        expect(seen.has(blocker.code), `${slug} repeats ${blocker.code}`).toBe(false)
        seen.add(blocker.code)
        expect(blocker.message.trim().length, `${slug} ${blocker.code}`).toBeGreaterThan(0)
      }
    }
  })

  it("names a Domaine by its semantic slug, never by a URL, and an unknown slug is not a subject", () => {
    expect(DOMAINE_KEYS.map((domain) => domain.slug).sort()).toEqual(
      [...OPEN_DOMAIN_SLUGS, ...CODE_GATED_DOMAIN_SLUGS].sort()
    )
    for (const slug of DOMAINE_KEYS.map((domain) => domain.slug)) {
      expect(slug, "the subject is a slug, not a route").not.toContain("/")
    }

    expect(() =>
      evaluatePublication({
        subject: domaineSubject("/domaines-activite/eclairage-public"),
        policy: PRODUCTION_DOMAINE_PUBLICATION_POLICY,
        state: WITH_REVISION,
        asOf: AS_OF,
      })
    ).toThrow()
    expect(() =>
      evaluatePublication({
        subject: domaineSubject("domaine-inexistant"),
        policy: PRODUCTION_DOMAINE_PUBLICATION_POLICY,
        state: WITH_REVISION,
        asOf: AS_OF,
      })
    ).toThrow()
  })

  it("lets the fixture adapter pass a scenario policy that opens a later phase — production cannot", () => {
    // p2/p3 simulate a later phase: the scenario uses its gate map as policy and
    // opens all five Domaine slugs, including the two code-gated ones.
    const scenarioPolicy = scenarioDomainePublicationPolicy({
      "eclairage-public": { open: true },
      "installations-electriques": { open: true },
      "infrastructures-reseaux-electriques": { open: true },
      "energies-renouvelables": { open: true },
      "fourniture-equipements": { open: true },
    })

    for (const slug of [...OPEN_DOMAIN_SLUGS, ...CODE_GATED_DOMAIN_SLUGS]) {
      expect(decideDomaine(slug, WITH_REVISION, scenarioPolicy), slug).toEqual({
        status: "public",
      })
      expect(decideDomaine(slug, undefined, scenarioPolicy), slug).toEqual({
        status: "state-required",
      })
    }

    // The scenario opens the gated domains for the fixture; the production
    // policy remains the fixed default and still closes them.
    expect(codes(decideDomaine("energies-renouvelables", WITH_REVISION))).toEqual([
      DOMAINE_BLOCKER_CODES.gateClosed,
    ])

    // A scenario can also close an otherwise allowed Domaine with its own
    // test-only reason; that rule lives in the scenario policy, never in state.
    const closedScenarioPolicy = scenarioDomainePublicationPolicy({
      "eclairage-public": {
        open: false,
        message: "Scénario de test : domaine fermé.",
      },
      "installations-electriques": { open: true },
      "infrastructures-reseaux-electriques": { open: true },
      "energies-renouvelables": { open: true },
      "fourniture-equipements": { open: true },
    })
    const closed = decideDomaine("eclairage-public", WITH_REVISION, closedScenarioPolicy)
    expect(codes(closed)).toEqual([DOMAINE_BLOCKER_CODES.scenarioClosed])
    expect(blockers(closed)[0]?.source).toBe("code")
    expect(blockers(closed)[0]?.message).toBe("Scénario de test : domaine fermé.")
    expect(codes(decideDomaine("eclairage-public", undefined, closedScenarioPolicy))).toEqual([
      DOMAINE_BLOCKER_CODES.scenarioClosed,
    ])

    // The scenario policy keeps the shared state conditions: a missing
    // revision or document still closes a scenario-open Domaine.
    expect(
      codes(decideDomaine("energies-renouvelables", WITHOUT_DOCUMENT, scenarioPolicy))
    ).toEqual([DOMAINE_BLOCKER_CODES.pageDocumentMissing])
    expect(
      codes(decideDomaine("energies-renouvelables", WITHOUT_REVISION, scenarioPolicy))
    ).toEqual([DOMAINE_BLOCKER_CODES.publishedRevisionMissing])
  })

  it("ignores an explicit date for the Domaine family (no time-based rule yet)", () => {
    const early = evaluatePublication({
      subject: domaineSubject("eclairage-public"),
      policy: PRODUCTION_DOMAINE_PUBLICATION_POLICY,
      state: WITH_REVISION,
      asOf: new Date("2020-01-01T00:00:00.000Z"),
    })
    const late = evaluatePublication({
      subject: domaineSubject("eclairage-public"),
      policy: PRODUCTION_DOMAINE_PUBLICATION_POLICY,
      state: WITH_REVISION,
      asOf: new Date("2030-01-01T00:00:00.000Z"),
    })
    expect(early).toEqual(late)
  })

  it("guards the policy family in both directions", () => {
    expect(() =>
      evaluatePublication({
        subject: domaineSubject("eclairage-public"),
        policy: PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
        state: WITH_REVISION,
        asOf: AS_OF,
      })
    ).toThrow()
    expect(() =>
      evaluatePublication({
        subject: subject("a-propos"),
        policy: PRODUCTION_DOMAINE_PUBLICATION_POLICY,
        state: WITH_REVISION,
        asOf: AS_OF,
      })
    ).toThrow()
  })
})
