/**
 * The primary seam of ADR-0008 for the two remaining content families (#169):
 * offres d'emploi and Actualités.
 *
 * Every case goes through the public interface with a semantic subject, a
 * policy, an optional state snapshot and an explicit date. The module reads no
 * clock: the closing-date boundary is proved with explicit `asOf` values. The
 * message text is read only to assert that a blocker carries admin-facing
 * wording; the stable code is the contract callers match on.
 */
import { describe, expect, it } from "vitest"

import {
  ACTUALITES_LIVE,
  ACTUALITE_BLOCKER_CODES,
  OFFRE_EMPLOI_BLOCKER_CODES,
  PRODUCTION_ACTUALITE_PUBLICATION_POLICY,
  PRODUCTION_OFFRE_EMPLOI_PUBLICATION_POLICY,
  actualiteSubject,
  evaluatePublication,
  offreEmploiSubject,
  scenarioActualitePublicationPolicy,
  scenarioOffreEmploiPublicationPolicy,
  type PublicationBlocker,
  type PublicationDecision,
  type PublicationPolicy,
  type PublicationStateSnapshot,
  type PublicationSubject,
} from "../lib/content/publication-decision"

const AS_OF = new Date("2026-12-15T12:00:00.000Z")

const jobSubject = (slug: string): PublicationSubject => offreEmploiSubject(slug)
const actualiteSubjectOf = (slug: string): PublicationSubject => actualiteSubject(slug)

const PUBLISHED_OPEN_JOB: PublicationStateSnapshot = {
  hasPublishedRevision: true,
  openingStatus: "open",
  closingAt: "2026-12-31",
}

const UNPUBLISHED_OPEN_JOB: PublicationStateSnapshot = {
  ...PUBLISHED_OPEN_JOB,
  hasPublishedRevision: false,
}

const CLOSED_JOB: PublicationStateSnapshot = {
  ...PUBLISHED_OPEN_JOB,
  openingStatus: "closed",
}

const EXPIRED_JOB: PublicationStateSnapshot = {
  ...PUBLISHED_OPEN_JOB,
  closingAt: "2026-02-28",
}

const PUBLISHED_ACTUALITE: PublicationStateSnapshot = {
  hasPublishedRevision: true,
  hasRequiredContent: true,
}

const UNPUBLISHED_ACTUALITE: PublicationStateSnapshot = {
  ...PUBLISHED_ACTUALITE,
  hasPublishedRevision: false,
}

const EMPTY_ACTUALITE: PublicationStateSnapshot = {
  ...PUBLISHED_ACTUALITE,
  hasRequiredContent: false,
}

function decideJob(
  state?: PublicationStateSnapshot,
  asOf: Date = AS_OF,
  policy: PublicationPolicy = PRODUCTION_OFFRE_EMPLOI_PUBLICATION_POLICY
): PublicationDecision {
  return evaluatePublication({
    subject: jobSubject("electricien-hta-bt"),
    policy,
    ...(state ? { state } : {}),
    asOf,
  })
}

function decideActualite(
  state?: PublicationStateSnapshot,
  policy: PublicationPolicy = PRODUCTION_ACTUALITE_PUBLICATION_POLICY
): PublicationDecision {
  return evaluatePublication({
    subject: actualiteSubjectOf("chantier-rabat-sale"),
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

describe("publication decision — offres d'emploi", () => {
  it("is public for an open, published opening before its closing date", () => {
    expect(decideJob(PUBLISHED_OPEN_JOB)).toEqual({ status: "public" })
  })

  it("is public when an open, published opening has no closing date", () => {
    expect(
      decideJob({ hasPublishedRevision: true, openingStatus: "open" })
    ).toEqual({ status: "public" })
  })

  it("returns state required when the opening state or revision fact is absent, and never fabricates a blocker", () => {
    expect(decideJob({ openingStatus: "open" })).toEqual({ status: "state-required" })
    expect(
      decideJob({ hasPublishedRevision: true, closingAt: "2026-12-31" })
    ).toEqual({ status: "state-required" })

    // A proven closing-date blocker is returned; the absent opening state does
    // not become a fabricated opening-closed blocker.
    const proven = decideJob({
      hasPublishedRevision: true,
      closingAt: "2026-02-28",
    }, new Date("2026-03-01T00:00:00.000Z"))
    expect(proven.status).toBe("not-public")
    expect(codes(proven)).toEqual([
      OFFRE_EMPLOI_BLOCKER_CODES.closingDatePassed,
    ])
  })

  it("is not public for a draft (no Published revision) with the revision blocker", () => {
    const decision = decideJob(UNPUBLISHED_OPEN_JOB)
    expect(codes(decision)).toEqual([
      OFFRE_EMPLOI_BLOCKER_CODES.publishedRevisionMissing,
    ])
    expect(blockers(decision)[0]?.source).toBe("state")
    expect(blockers(decision)[0]?.message.trim().length).toBeGreaterThan(0)
  })

  it("is not public when the opening state is closed", () => {
    const decision = decideJob(CLOSED_JOB)
    expect(codes(decision)).toEqual([OFFRE_EMPLOI_BLOCKER_CODES.openingClosed])
    expect(blockers(decision)[0]?.source).toBe("state")
  })

  it("is not public once the closing date has passed", () => {
    const decision = decideJob(EXPIRED_JOB, new Date("2026-03-01T00:00:00.000Z"))
    expect(codes(decision)).toEqual([
      OFFRE_EMPLOI_BLOCKER_CODES.closingDatePassed,
    ])
    expect(blockers(decision)[0]?.source).toBe("state")
  })

  it("keeps the closing day valid through 23:59:59Z, then closes", () => {
    const closingAt = "2026-02-28"

    expect(decideJob({ ...PUBLISHED_OPEN_JOB, closingAt }, new Date("2026-02-01T00:00:00.000Z"))).toEqual({
      status: "public",
    })
    expect(decideJob({ ...PUBLISHED_OPEN_JOB, closingAt }, new Date("2026-02-28T00:00:00.000Z"))).toEqual({
      status: "public",
    })
    expect(decideJob({ ...PUBLISHED_OPEN_JOB, closingAt }, new Date("2026-02-28T23:59:59.000Z"))).toEqual({
      status: "public",
    })
    expect(codes(decideJob({ ...PUBLISHED_OPEN_JOB, closingAt }, new Date("2026-02-28T23:59:59.999Z")))).toEqual([
      OFFRE_EMPLOI_BLOCKER_CODES.closingDatePassed,
    ])
    expect(codes(decideJob({ ...PUBLISHED_OPEN_JOB, closingAt }, new Date("2026-03-01T00:00:00.000Z")))).toEqual([
      OFFRE_EMPLOI_BLOCKER_CODES.closingDatePassed,
    ])
  })

  it("depends on the explicit date: the same state is public before closing and not public after", () => {
    const state = { ...PUBLISHED_OPEN_JOB, closingAt: "2026-12-15" }
    expect(decideJob(state, new Date("2026-12-14T23:59:59.000Z"))).toEqual({
      status: "public",
    })
    expect(codes(decideJob(state, new Date("2026-12-16T00:00:00.000Z")))).toEqual([
      OFFRE_EMPLOI_BLOCKER_CODES.closingDatePassed,
    ])
  })

  it("returns every unmet record blocker in stable order: gate → revision → opening → closing date", () => {
    const allUnmet: PublicationStateSnapshot = {
      hasPublishedRevision: false,
      openingStatus: "closed",
      closingAt: "2026-02-28",
    }
    const decision = decideJob(allUnmet, new Date("2026-03-01T00:00:00.000Z"))

    expect(codes(decision)).toEqual([
      OFFRE_EMPLOI_BLOCKER_CODES.publishedRevisionMissing,
      OFFRE_EMPLOI_BLOCKER_CODES.openingClosed,
      OFFRE_EMPLOI_BLOCKER_CODES.closingDatePassed,
    ])
    expect(blockers(decision).map((blocker) => blocker.source)).toEqual([
      "state",
      "state",
      "state",
    ])
    for (const blocker of blockers(decision)) {
      expect(blocker.message.trim().length).toBeGreaterThan(0)
    }
  })

  it("returns state required — never public or not public — from rules alone", () => {
    expect(decideJob()).toEqual({ status: "state-required" })
  })

  it("lets the fixture scenario policy close individual openings as a code rule while sharing the state conditions", () => {
    const policy = scenarioOffreEmploiPublicationPolicy({
      "electricien-hta-bt": { open: true },
      "chef-de-chantier-eclairage-public": {
        open: false,
        message: "Scénario de test : offre retirée.",
      },
    })

    expect(decideJob(PUBLISHED_OPEN_JOB, AS_OF, policy)).toEqual({
      status: "public",
    })

    const scenarioClosed = evaluatePublication({
      subject: jobSubject("chef-de-chantier-eclairage-public"),
      policy,
      state: PUBLISHED_OPEN_JOB,
      asOf: AS_OF,
    })
    expect(codes(scenarioClosed)).toEqual([
      OFFRE_EMPLOI_BLOCKER_CODES.scenarioClosed,
    ])
    expect(blockers(scenarioClosed)[0]?.source).toBe("code")

    // Rules-only: a scenario-closed opening is already not public; a scenario
    // open one still waits for its state facts.
    expect(
      codes(
        evaluatePublication({
          subject: jobSubject("chef-de-chantier-eclairage-public"),
          policy,
          asOf: AS_OF,
        })
      )
    ).toEqual([OFFRE_EMPLOI_BLOCKER_CODES.scenarioClosed])
    expect(decideJob(undefined, AS_OF, policy)).toEqual({
      status: "state-required",
    })

    // The scenario gate never waives the Published-revision or record rules.
    expect(codes(decideJob(UNPUBLISHED_OPEN_JOB, AS_OF, policy))).toEqual([
      OFFRE_EMPLOI_BLOCKER_CODES.publishedRevisionMissing,
    ])
    expect(codes(decideJob(CLOSED_JOB, AS_OF, policy))).toEqual([
      OFFRE_EMPLOI_BLOCKER_CODES.openingClosed,
    ])

    // A closed scenario gate and missing state name both blockers in order.
    const both = evaluatePublication({
      subject: jobSubject("chef-de-chantier-eclairage-public"),
      policy,
      state: UNPUBLISHED_OPEN_JOB,
      asOf: AS_OF,
    })
    expect(codes(both)).toEqual([
      OFFRE_EMPLOI_BLOCKER_CODES.scenarioClosed,
      OFFRE_EMPLOI_BLOCKER_CODES.publishedRevisionMissing,
    ])
  })

  it("keeps the production policy closed to scenario-only openings and refuses another family's policy", () => {
    // The production policy has no scenario gate: a scenario gate never becomes
    // a production fact.
    expect(codes(decideJob(UNPUBLISHED_OPEN_JOB))).toEqual([
      OFFRE_EMPLOI_BLOCKER_CODES.publishedRevisionMissing,
    ])

    expect(() =>
      evaluatePublication({
        subject: jobSubject("electricien-hta-bt"),
        policy: PRODUCTION_ACTUALITE_PUBLICATION_POLICY,
        state: PUBLISHED_OPEN_JOB,
        asOf: AS_OF,
      })
    ).toThrow()

    expect(() =>
      evaluatePublication({
        subject: jobSubject("   "),
        policy: PRODUCTION_OFFRE_EMPLOI_PUBLICATION_POLICY,
        state: PUBLISHED_OPEN_JOB,
        asOf: AS_OF,
      })
    ).toThrow()
  })

  it("carries a stable, unique, public-safe code and admin-facing message for each blocker", () => {
    const decision = decideJob(
      {
        hasPublishedRevision: false,
        openingStatus: "closed",
        closingAt: "2026-02-28",
      },
      new Date("2026-03-01T00:00:00.000Z")
    )
    const seen = new Set<string>()
    for (const blocker of blockers(decision)) {
      expect(blocker.code).toMatch(/^offre-emploi\.[a-z][a-z-]+$/)
      expect(blocker.code).not.toMatch(/URL|https?:\/\//)
      expect(seen.has(blocker.code)).toBe(false)
      seen.add(blocker.code)
    }
  })
})

describe("publication decision — Actualités", () => {
  it("keeps the code-owned family gate closed at launch, whatever the publication state", () => {
    expect(ACTUALITES_LIVE).toBe(false)

    const publicIfOpened = decideActualite(PUBLISHED_ACTUALITE)
    expect(codes(publicIfOpened)).toEqual([
      ACTUALITE_BLOCKER_CODES.familyClosed,
    ])
    expect(blockers(publicIfOpened)[0]?.source).toBe("code")
    expect(blockers(publicIfOpened)[0]?.message.trim().length).toBeGreaterThan(0)
  })

  it("returns every unmet condition in stable order: family gate → Published revision → required content", () => {
    const decision = decideActualite({
      hasPublishedRevision: false,
      hasRequiredContent: false,
    })
    expect(codes(decision)).toEqual([
      ACTUALITE_BLOCKER_CODES.familyClosed,
      ACTUALITE_BLOCKER_CODES.publishedRevisionMissing,
      ACTUALITE_BLOCKER_CODES.requiredContentMissing,
    ])
    expect(blockers(decision).map((blocker) => blocker.source)).toEqual([
      "code",
      "state",
      "state",
    ])
    for (const blocker of blockers(decision)) {
      expect(blocker.message.trim().length).toBeGreaterThan(0)
      expect(blocker.code).toMatch(/^actualite\.[a-z][a-z-]+$/)
    }
  })

  it("returns not public from rules alone while the family gate is closed", () => {
    const decision = decideActualite()
    expect(codes(decision)).toEqual([ACTUALITE_BLOCKER_CODES.familyClosed])
    expect(blockers(decision)[0]?.source).toBe("code")
  })

  it("follows the same Published-revision and required-content decision when a test scenario opens the family", () => {
    const opened = scenarioActualitePublicationPolicy({ open: true })

    expect(decideActualite(PUBLISHED_ACTUALITE, opened)).toEqual({
      status: "public",
    })
    expect(codes(decideActualite(UNPUBLISHED_ACTUALITE, opened))).toEqual([
      ACTUALITE_BLOCKER_CODES.publishedRevisionMissing,
    ])
    expect(codes(decideActualite(EMPTY_ACTUALITE, opened))).toEqual([
      ACTUALITE_BLOCKER_CODES.requiredContentMissing,
    ])
    expect(
      codes(
        decideActualite(
          { hasPublishedRevision: false, hasRequiredContent: false },
          opened
        )
      )
    ).toEqual([
      ACTUALITE_BLOCKER_CODES.publishedRevisionMissing,
      ACTUALITE_BLOCKER_CODES.requiredContentMissing,
    ])
  })

  it("returns state required when an opened Actualité lacks a required fact, and never fabricates a blocker", () => {
    const opened = scenarioActualitePublicationPolicy({ open: true })

    expect(
      decideActualite({ hasRequiredContent: true }, opened)
    ).toEqual({ status: "state-required" })
    expect(
      decideActualite({ hasPublishedRevision: true }, opened)
    ).toEqual({ status: "state-required" })

    // A proven unmet condition is reported alone; the absent fact adds nothing.
    const proven = decideActualite({ hasRequiredContent: false }, opened)
    expect(proven.status).toBe("not-public")
    expect(codes(proven)).toEqual([
      ACTUALITE_BLOCKER_CODES.requiredContentMissing,
    ])
  })

  it("returns state required from rules alone when the open scenario policy leaves state to decide", () => {
    const opened = scenarioActualitePublicationPolicy({ open: true })
    expect(decideActualite(undefined, opened)).toEqual({
      status: "state-required",
    })
  })

  it("lets the fixture scenario close the family as a code rule, and never lets it weaken production", () => {
    const closed = scenarioActualitePublicationPolicy({
      open: false,
      message: "Scénario de test : famille Actualités fermée.",
    })
    expect(codes(decideActualite(PUBLISHED_ACTUALITE, closed))).toEqual([
      ACTUALITE_BLOCKER_CODES.scenarioClosed,
    ])
    expect(codes(decideActualite(undefined, closed))).toEqual([
      ACTUALITE_BLOCKER_CODES.scenarioClosed,
    ])

    // The production policy remains the fixed default: the same fully published
    // state is closed by the code-owned family gate.
    expect(codes(decideActualite(PUBLISHED_ACTUALITE))).toEqual([
      ACTUALITE_BLOCKER_CODES.familyClosed,
    ])
    expect(PRODUCTION_ACTUALITE_PUBLICATION_POLICY.family).toBe("actualite")
  })

  it("guards the policy family for Actualités subjects", () => {
    expect(() =>
      evaluatePublication({
        subject: actualiteSubjectOf("chantier-rabat-sale"),
        policy: PRODUCTION_OFFRE_EMPLOI_PUBLICATION_POLICY,
        state: PUBLISHED_ACTUALITE,
        asOf: AS_OF,
      })
    ).toThrow()
  })
})
