/**
 * The primary seam of ADR-0008: the pure Publication decision.
 *
 * Every case goes through the public interface with a semantic rubrique
 * subject, a policy, an optional state snapshot and an explicit date. No
 * database, no URL, no provider, no private helper. The message text is read
 * only to assert that a blocker carries the policy's admin-facing wording; the
 * stable code is the contract callers match on.
 */
import { describe, expect, it } from "vitest"

import {
  evaluatePublication,
  PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
  scenarioRubriquePublicationPolicy,
  type PublicationBlocker,
  type PublicationDecision,
  type PublicationPolicy,
  type PublicationStateSnapshot,
  type RubriqueSubject,
} from "../lib/content/publication-decision"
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
