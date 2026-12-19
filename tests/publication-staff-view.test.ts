/**
 * The admin dashboard's seam into the one Publication decision (#170).
 *
 * The staff view is derived, never written: every row is produced by the
 * production policy and the evaluator the public surfaces use. These tests
 * read the view through its public interface, then compare each row with
 * what `evaluatePublication` returns for the same subject — so the panel
 * cannot own a second gate reason, and code-owned and publication-state
 * conditions cannot be confused.
 */
import { describe, expect, it } from "vitest"

import {
  ACTUALITE_BLOCKER_CODES,
  CODE_OWNED_UTILITY_KEYS,
  DOMAINE_BLOCKER_CODES,
  evaluatePublication,
  OFFRE_EMPLOI_BLOCKER_CODES,
  PRODUCTION_ACTUALITE_PUBLICATION_POLICY,
  PRODUCTION_DOMAINE_PUBLICATION_POLICY,
  PRODUCTION_OFFRE_EMPLOI_PUBLICATION_POLICY,
  PRODUCTION_REALISATION_PUBLICATION_POLICY,
  PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
  publicationStaffRules,
  REALISATION_BLOCKER_CODES,
  RUBRIQUE_BLOCKER_CODES,
  type PublicationFamily,
  type PublicationPolicy,
  type PublicationStateSnapshot,
  type PublicationSubject,
} from "../lib/content/publication-decision"
import { DOMAINE_KEYS } from "../lib/site/domaine-registry"
import { RUBRIQUE_REGISTRY } from "../lib/site/rubrique-registry"

const AS_OF = new Date("2026-12-15T12:00:00.000Z")

const POLICIES: Readonly<Record<PublicationFamily, PublicationPolicy>> = {
  rubrique: PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
  domaine: PRODUCTION_DOMAINE_PUBLICATION_POLICY,
  realisation: PRODUCTION_REALISATION_PUBLICATION_POLICY,
  "offre-emploi": PRODUCTION_OFFRE_EMPLOI_PUBLICATION_POLICY,
  actualite: PRODUCTION_ACTUALITE_PUBLICATION_POLICY,
}

/**
 * Every state fact is false (or closed) so every applicable state condition is
 * unmet, and the date is explicit so the closing-date rule can be evaluated.
 */
const FAILING_STATE: PublicationStateSnapshot = {
  hasPublishedRevision: false,
  hasRequiredPageDocument: false,
  hasPublishedFamilyMember: false,
  hasRequiredContent: false,
  openingStatus: "closed",
  closingAt: "invalid",
}

const OPEN_STATE: PublicationStateSnapshot = {
  hasPublishedRevision: true,
  hasRequiredPageDocument: true,
  hasPublishedFamilyMember: true,
  hasRequiredContent: true,
  openingStatus: "open",
}

/** Subjects whose state conditions the static view renders. */
const STATE_SUBJECTS: Readonly<Record<PublicationFamily, readonly PublicationSubject[]>> = {
  rubrique: RUBRIQUE_REGISTRY.map((entry) => ({ family: "rubrique", key: entry.key })),
  domaine: DOMAINE_KEYS.map((entry) => ({ family: "domaine", slug: entry.slug })),
  realisation: [{ family: "realisation", slug: "exemple-realisation" }],
  "offre-emploi": [{ family: "offre-emploi", slug: "exemple-offre-emploi" }],
  actualite: [{ family: "actualite", slug: "exemple-actualite" }],
}

const FAMILY_ORDER: readonly PublicationFamily[] = [
  "rubrique",
  "domaine",
  "realisation",
  "offre-emploi",
  "actualite",
]

function groupOf(family: PublicationFamily) {
  const group = publicationStaffRules().find((candidate) => candidate.family === family)
  if (!group) throw new Error(`the staff view has no ${family} family`)
  return group
}

describe("publication staff view — every family, every condition", () => {
  it("returns one group per family in presentation order", () => {
    expect(publicationStaffRules().map((group) => group.family)).toEqual(FAMILY_ORDER)
  })

  it("covers every production code condition and every state condition", () => {
    for (const family of FAMILY_ORDER) {
      const group = groupOf(family)
      const policy = POLICIES[family]
      const codeCodes = new Set(group.codeRules.map((rule) => rule.code))
      const stateCodes = new Set(group.stateRules.map((rule) => rule.code))

      for (const condition of policy.conditions) {
        if (condition.kind === "code") {
          expect(codeCodes, `${family} code condition ${condition.code}`).toContain(condition.code)
        } else {
          expect(stateCodes, `${family} state condition ${condition.code}`).toContain(condition.code)
        }
      }

      expect(group.stateRules.length, `${family} has state rules`).toBeGreaterThan(0)
      for (const rule of [...group.codeRules, ...group.stateRules]) {
        expect(rule.family).toBe(family)
        expect(rule.message.trim().length).toBeGreaterThan(0)
      }
      for (const rule of group.codeRules) expect(rule.source).toBe("code")
      for (const rule of group.stateRules) expect(rule.source).toBe("state")
      // Production policies only: no scenario blocker code can appear here.
      for (const code of [...codeCodes, ...stateCodes]) {
        expect(code).not.toContain("scenario-closed")
      }
    }
  })

  it("matches the evaluator's canonical messages for every code gate", () => {
    for (const family of FAMILY_ORDER) {
      const group = groupOf(family)
      const policy = POLICIES[family]
      for (const rule of group.codeRules) {
        const decision = evaluatePublication({
          subject: rule.subject,
          policy,
        })
        expect(decision.status, `${family} ${rule.code}`).toBe("not-public")
        if (decision.status !== "not-public") continue
        expect(decision.blockers, `${family} ${rule.code}`).toContainEqual({
          code: rule.code,
          message: rule.message,
          source: "code",
        })
      }
    }
  })

  it("matches the evaluator's canonical messages for every state condition", () => {
    for (const family of FAMILY_ORDER) {
      const group = groupOf(family)
      const policy = POLICIES[family]
      for (const rule of group.stateRules) {
        const decision = evaluatePublication({
          subject: rule.subject,
          policy,
          state: FAILING_STATE,
          asOf: AS_OF,
        })
        expect(decision.status, `${family} ${rule.code}`).toBe("not-public")
        if (decision.status !== "not-public") continue
        expect(decision.blockers, `${family} ${rule.code}`).toContainEqual({
          code: rule.code,
          message: rule.message,
          source: "state",
        })
      }
    }
  })

  it("lists exactly the code-owned blockers the rules-only evaluation returns", () => {
    for (const family of ["rubrique", "domaine"] as const) {
      const group = groupOf(family)
      const policy = POLICIES[family]
      const expected = STATE_SUBJECTS[family].flatMap((subject) => {
        const decision = evaluatePublication({ subject, policy })
        if (decision.status !== "not-public") return []
        return decision.blockers
          .filter((blocker) => blocker.source === "code")
          .map((blocker) => ({
            subject,
            code: blocker.code,
            message: blocker.message,
            source: blocker.source,
          }))
      })
      expect(
        group.codeRules.map((rule) => ({
          subject: rule.subject,
          code: rule.code,
          message: rule.message,
          source: rule.source,
        }))
      ).toEqual(expected)
    }
  })
})

describe("publication staff view — canonical code-owned gates", () => {
  it("renders every closed tier rubrique's own policy message", () => {
    const group = groupOf("rubrique")
    for (const entry of RUBRIQUE_REGISTRY.filter((candidate) => candidate.tier !== "P1")) {
      const rule = group.codeRules.find(
        (candidate) =>
          candidate.subject.family === "rubrique" && candidate.subject.key === entry.key
      )
      expect(rule, `${entry.key} tier gate`).toBeDefined()
      expect(rule?.code).toBe(RUBRIQUE_BLOCKER_CODES.tierClosed)
      const decision = evaluatePublication({
        subject: { family: "rubrique", key: entry.key },
        policy: PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
        state: OPEN_STATE,
      })
      expect(decision.status).toBe("not-public")
      if (decision.status === "not-public") {
        expect(rule?.message).toBe(decision.blockers[0]?.message)
      }
    }
  })

  it("renders both code-gated Domaines with the policy's reasons", () => {
    const group = groupOf("domaine")
    const gated = DOMAINE_KEYS.flatMap((entry) => {
      const decision = evaluatePublication({
        subject: { family: "domaine", slug: entry.slug },
        policy: PRODUCTION_DOMAINE_PUBLICATION_POLICY,
        state: OPEN_STATE,
      })
      if (decision.status !== "not-public") return []
      return decision.blockers
        .filter((blocker) => blocker.code === DOMAINE_BLOCKER_CODES.gateClosed)
        .map((blocker) => ({ slug: entry.slug, message: blocker.message }))
    })
    expect(gated).toHaveLength(2)
    for (const gate of gated) {
      expect(
        group.codeRules.find(
          (rule) => rule.subject.family === "domaine" && rule.subject.slug === gate.slug
        )?.message
      ).toBe(gate.message)
    }
  })

  it("renders the Actualités family gate and the first-Réalisation state rule canonically", () => {
    const actualitesGate = groupOf("actualite").codeRules.find(
      (rule) => rule.code === ACTUALITE_BLOCKER_CODES.familyClosed
    )
    expect(actualitesGate).toBeDefined()
    const actualiteDecision = evaluatePublication({
      subject: actualitesGate!.subject,
      policy: PRODUCTION_ACTUALITE_PUBLICATION_POLICY,
      state: OPEN_STATE,
    })
    expect(actualiteDecision.status).toBe("not-public")
    if (actualiteDecision.status === "not-public") {
      expect(actualitesGate?.message).toBe(actualiteDecision.blockers[0]?.message)
    }

    const familyRule = groupOf("realisation").stateRules.find(
      (rule) => rule.code === REALISATION_BLOCKER_CODES.familyClosed
    )
    expect(familyRule).toBeDefined()
    const realisationDecision = evaluatePublication({
      subject: familyRule!.subject,
      policy: PRODUCTION_REALISATION_PUBLICATION_POLICY,
      state: {
        hasPublishedRevision: true,
        hasRequiredPageDocument: true,
        hasPublishedFamilyMember: false,
      },
    })
    expect(realisationDecision.status).toBe("not-public")
    if (realisationDecision.status === "not-public") {
      expect(familyRule?.message).toBe(realisationDecision.blockers[0]?.message)
    }
    expect(familyRule?.message).toContain("première Réalisation publiée")
    expect(familyRule?.message).toMatch(/ouvre la famille des fiches/)

    // No retired three-project copy survives anywhere in the derived view.
    const allMessages = publicationStaffRules()
      .flatMap((group) => [...group.codeRules, ...group.stateRules])
      .map((rule) => rule.message)
      .join("\n")
    expect(allMessages).not.toMatch(/trois études|trois projets|three approved|caseStudiesLive/i)
  })
})

describe("publication staff view — Pages utilitaires and other state conditions", () => {
  it("shows only the page-document state condition for the code-owned utility pages", () => {
    const group = groupOf("rubrique")
    for (const key of CODE_OWNED_UTILITY_KEYS) {
      const rows = group.stateRules.filter(
        (rule) => rule.subject.family === "rubrique" && rule.subject.key === key
      )
      expect(rows.map((rule) => rule.code), key).toEqual([
        RUBRIQUE_BLOCKER_CODES.pageDocumentMissing,
      ])
      const decision = evaluatePublication({
        subject: { family: "rubrique", key },
        policy: PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
        state: FAILING_STATE,
        asOf: AS_OF,
      })
      expect(decision.status).toBe("not-public")
      if (decision.status === "not-public") {
        expect(rows[0]?.message).toBe(decision.blockers[0]?.message)
      }
    }
  })

  it("covers the record conditions of offres d'emploi and required Actualité content", () => {
    const jobCodes = new Set(groupOf("offre-emploi").stateRules.map((rule) => rule.code))
    for (const code of [
      OFFRE_EMPLOI_BLOCKER_CODES.publishedRevisionMissing,
      OFFRE_EMPLOI_BLOCKER_CODES.openingClosed,
      OFFRE_EMPLOI_BLOCKER_CODES.closingDatePassed,
    ]) {
      expect(jobCodes).toContain(code)
    }

    const actualiteCodes = new Set(groupOf("actualite").stateRules.map((rule) => rule.code))
    for (const code of [
      ACTUALITE_BLOCKER_CODES.publishedRevisionMissing,
      ACTUALITE_BLOCKER_CODES.requiredContentMissing,
    ]) {
      expect(actualiteCodes).toContain(code)
    }
  })
})
