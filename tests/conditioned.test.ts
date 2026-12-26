import { describe, expect, it } from "vitest"

import {
  CAREERS_CHANNEL_CLOSED,
  CONDITIONED_ELEMENTS,
  auditConditionedElements,
  careersChannelEligibility,
  cndpReceiptEligibility,
  eligibleCndpReceipt,
  eligibleForPage,
  evaluateEligibility,
  selectEligibleElements,
  type ConditionedElement,
  type Eligibility,
} from "../lib/content/conditioned"
import {
  mediaEligibility,
  mediaRightsCleared,
  type MediaEligibility,
  type MediaRequirement,
  type MediaRequirementId,
} from "../lib/content/media-rights"
import type { MediaRights } from "../lib/content/types"
import {
  EXPECTED_COMPLETION_YEAR_MAX,
  EXPECTED_COMPLETION_YEAR_MIN,
  PROJECT_REQUIREMENTS,
  PROJECT_REQUIREMENT_ERRORS,
  isValidExpectedCompletionYear,
  projectEligibility,
  toCaseStudyStatus,
} from "../lib/payload/project-eligibility"
import {
  renderApplicationNotice,
  resolveCareersApplicationState,
} from "../lib/site/careers"
import { COMPANY, RECRUITMENT_EMAIL } from "../lib/site/company"

/**
 * The conditioned-element decision, tested as a pure computation.
 *
 * Seam: `lib/content/conditioned.ts` for the eligibility computation (dates are
 * ISO `YYYY-MM-DD` strings and every eligibility test passes `asOf` explicitly,
 * so a change of wall clock can never move a result), plus the thin
 * `lib/site/careers.ts` state resolver that consumes the F-113 adapter. No
 * component is rendered and no HTTP document is fetched (the HTTP suite owns
 * served behaviour).
 */

/**
 * The approved ONEE agréments wording, verbatim from the Registre des faits
 * §3.2 (the title carries the register's "Agréments ONEE — " prefix, so the
 * heading plus this body reproduce the approved sentence exactly once).
 */
const ONEE_WORDING =
  "EE HTA-BT\u00a0: études des électrifications HTA-BT souterraines, BT aériennes et souterraines et bâtiment (02/10/2023 – 30/09/2028)\u00a0; HTA-BT3\u00a0: construction des réseaux HTA-BT (sans plafond) (25/03/2026 – 31/03/2029)"

/** The one entry increment 1 declares; `#98`/`#99` add their own. */
function oneeAgrements() {
  const element = CONDITIONED_ELEMENTS.find(
    (candidate) => candidate.id === "onee-agrements"
  )
  expect(element, "the ONEE agréments entry must be declared").toBeDefined()
  return element!
}

describe("conditioned-element eligibility", () => {
  it("is eligible when every declared requirement has a recorded Preuve", () => {
    const result = evaluateEligibility({
      asOf: "2026-12-11",
      requirements: [
        {
          id: "a",
          label: "Certificat A",
          registerReference: "Registre des faits §1",
        },
        {
          id: "b",
          label: "Certificat B",
          registerReference: "Registre des faits §2",
        },
      ],
      proofs: [
        {
          requirementId: "a",
          reference: "REF-A",
          recordedOn: "2026-01-10",
          recordedBy: "Administrateur",
          validUntil: "2027-01-10",
        },
        {
          requirementId: "b",
          reference: "REF-B",
          recordedOn: "2026-01-10",
          recordedBy: "Administrateur",
        },
      ],
    })

    expect(result.eligible).toBe(true)
    if (!result.eligible) throw new Error(result.reason)
    expect(result.expiresAt).toBe("2027-01-10")
  })

  it("is ineligible when a declared requirement has no recorded Preuve", () => {
    const result = evaluateEligibility({
      asOf: "2026-12-11",
      requirements: [
        {
          id: "a",
          label: "Certificat A",
          registerReference: "Registre des faits §1",
        },
        {
          id: "b",
          label: "Certificat B",
          registerReference: "Registre des faits §2",
        },
      ],
      proofs: [
        {
          requirementId: "a",
          reference: "REF-A",
          recordedOn: "2026-01-10",
          recordedBy: "Administrateur",
          validUntil: "2027-01-10",
        },
      ],
    })

    expect(result.eligible).toBe(false)
    if (result.eligible) throw new Error("the element must be closed")
    expect(result.missing.map((requirement) => requirement.id)).toEqual(["b"])
    expect(result.expired).toEqual([])
    expect(result.reason).toContain("Certificat B")
  })

  it("is ineligible when a recorded Preuve has a blank reference", () => {
    const result = evaluateEligibility({
      asOf: "2026-12-11",
      requirements: [
        {
          id: "a",
          label: "Certificat A",
          registerReference: "Registre des faits §1",
        },
      ],
      proofs: [
        {
          requirementId: "a",
          reference: "   ",
          recordedOn: "2026-01-10",
          recordedBy: "Administrateur",
        },
      ],
    })

    expect(result.eligible).toBe(false)
    if (result.eligible) throw new Error("a blank reference proves nothing")
    expect(result.missing.map((requirement) => requirement.id)).toEqual(["a"])
    expect(result.reason).toContain("Certificat A")
  })

  it("is ineligible when a recorded Preuve has expired before the evaluation day", () => {
    const proof = {
      requirementId: "a",
      reference: "REF-A",
      recordedOn: "2025-01-10",
      recordedBy: "Administrateur" as const,
      validUntil: "2026-12-10",
    }
    const requirements = [
      {
        id: "a",
        label: "Certificat A",
        registerReference: "Registre des faits §1",
      },
    ]

    // Valid on its last day: the Preuve expires the day after `validUntil`.
    const onLastDay = evaluateEligibility({
      asOf: "2026-12-10",
      requirements,
      proofs: [proof],
    })
    expect(onLastDay.eligible).toBe(true)

    const afterExpiry = evaluateEligibility({
      asOf: "2026-12-11",
      requirements,
      proofs: [proof],
    })
    expect(afterExpiry.eligible).toBe(false)
    if (afterExpiry.eligible) throw new Error("the Preuve has expired")
    expect(afterExpiry.missing).toEqual([])
    expect(afterExpiry.expired.map((requirement) => requirement.id)).toEqual([
      "a",
    ])
    expect(afterExpiry.reason).toContain("expirée")
    expect(afterExpiry.reason).toContain("Certificat A")
  })

  it("fails closed when an element declares no requirement", () => {
    const result = evaluateEligibility({
      asOf: "2026-12-11",
      requirements: [],
      proofs: [],
    })

    expect(
      result.eligible,
      "an element with no requirement would publish with no Preuve"
    ).toBe(false)
    if (result.eligible) throw new Error("no requirement, no eligibility")
    expect(result.missing).toEqual([])
    expect(result.expired).toEqual([])
    expect(result.reason).toMatch(/^Élément conditionné inéligible/)
    expect(result.reason).toContain("aucune exigence")
  })
})

describe("conditioned-element registry", () => {
  it("declares the ONEE agréments wording, title and two pages", () => {
    const onee = oneeAgrements()

    expect(onee.title).toBe("Agréments ONEE")
    expect(onee.wording).toBe(ONEE_WORDING)
    expect(onee.pages).toEqual([
      { kind: "rubrique", key: "realisations" },
      { kind: "domaine", slug: "infrastructures-reseaux-electriques" },
    ])
  })

  it("declares the two certificate requirements with their validity ends", () => {
    const onee = oneeAgrements()

    expect(onee.requirements.map((requirement) => requirement.id)).toEqual([
      "onee-ee-hta-bt",
      "onee-hta-bt3",
    ])
    for (const requirement of onee.requirements) {
      expect(requirement.registerReference).toContain("Registre des faits")
      expect(requirement.label.trim()).not.toBe("")
    }

    // The validity ends are the certificate periods written in the approved
    // wording, never a second copy that can drift: `(dd/mm/yyyy – dd/mm/yyyy)`.
    const ends = [
      ...ONEE_WORDING.matchAll(
        /\((\d{2})\/(\d{2})\/(\d{4}) – (\d{2})\/(\d{2})\/(\d{4})\)/g
      ),
    ].map((match) => `${match[6]}-${match[5]}-${match[4]}`)
    expect(ends).toEqual(["2028-09-30", "2029-03-31"])
    expect(
      onee.requirements.map((requirement) => requirement.validUntil)
    ).toEqual(ends)
  })

  it("declares at least one requirement per element", () => {
    // The evaluator fails closed on an empty declaration; this invariant keeps
    // a future entry from relying on that by accident instead of declaring the
    // Preuve its wording needs.
    expect(CONDITIONED_ELEMENTS.length).toBeGreaterThan(0)
    for (const element of CONDITIONED_ELEMENTS) {
      expect(
        element.requirements.length,
        `${element.id}: a conditioned element must declare at least one requirement`
      ).toBeGreaterThan(0)
    }
  })

  it("records no Preuve and is ineligible at Phase 1", () => {
    const onee = oneeAgrements()

    expect(onee.proofs).toEqual([])

    const eligibility = evaluateEligibility({
      asOf: "2026-12-11",
      requirements: onee.requirements,
      proofs: onee.proofs,
    })
    expect(eligibility.eligible).toBe(false)
    if (eligibility.eligible) throw new Error("Phase 1 must stay closed")
    expect(eligibility.missing.map((requirement) => requirement.label)).toEqual(
      ["Certificat ONEE EE HTA-BT", "Certificat ONEE HTA-BT3"]
    )
    expect(eligibility.expired).toEqual([])
    expect(eligibility.reason).toMatch(/^Élément conditionné inéligible/)
  })

  it("keeps every recorded Preuve tied to a declared requirement, dated and non-blank", () => {
    for (const element of CONDITIONED_ELEMENTS) {
      const requirementsById = new Map(
        element.requirements.map((requirement) => [requirement.id, requirement])
      )

      for (const requirement of element.requirements) {
        expect(
          requirement.id.trim(),
          `${element.id}: a requirement id is mandatory`
        ).not.toBe("")
        if (requirement.validUntil !== undefined) {
          expect(
            requirement.validUntil,
            `${element.id}/${requirement.id}: the declared validity end must be YYYY-MM-DD`
          ).toMatch(/^\d{4}-\d{2}-\d{2}$/)
        }
      }

      for (const proof of element.proofs) {
        const requirement = requirementsById.get(proof.requirementId)
        expect(
          requirement,
          `${element.id}: Preuve for undeclared requirement ${proof.requirementId}`
        ).toBeDefined()
        expect(
          proof.reference.trim(),
          `${element.id}/${proof.requirementId}: a blank reference proves nothing`
        ).not.toBe("")
        expect(
          proof.recordedOn,
          `${element.id}/${proof.requirementId}: recordedOn must be YYYY-MM-DD`
        ).toMatch(/^\d{4}-\d{2}-\d{2}$/)
        if (proof.validUntil !== undefined) {
          expect(
            proof.validUntil,
            `${element.id}/${proof.requirementId}: the Preuve's validity end must be YYYY-MM-DD`
          ).toMatch(/^\d{4}-\d{2}-\d{2}$/)
        }
        // Phase 2 fail-closed: a recorded Preuve may not outlive the
        // certificate period the Registre des faits declares for its
        // requirement. The evaluator reads only the Preuve's validity end, so
        // this invariant is what stops a future entry from silently extending
        // the element's life past the declared period.
        if (requirement?.validUntil !== undefined) {
          expect(
            proof.validUntil,
            `${element.id}/${proof.requirementId}: a recorded Preuve must not outlive the declared certificate period (${requirement.validUntil})`
          ).toBe(requirement.validUntil)
        }
      }
    }
  })
})

describe("conditioned-element page selection", () => {
  it("returns nothing for a page the declaration does not name", () => {
    expect(
      eligibleForPage(
        { kind: "domaine", slug: "infrastructures-reseaux-electriques" },
        "2026-12-11"
      ),
      "the ONEE element has no recorded Preuve at Phase 1"
    ).toEqual([])
    expect(
      eligibleForPage({ kind: "rubrique", key: "realisations" }, "2026-12-11"),
      "the ONEE element has no recorded Preuve at Phase 1"
    ).toEqual([])
    expect(
      eligibleForPage(
        { kind: "domaine", slug: "eclairage-public" },
        "2026-12-11"
      ),
      "an unnamed domain page gets no element"
    ).toEqual([])
    expect(
      eligibleForPage({ kind: "rubrique", key: "a-propos" }, "2026-12-11"),
      "an unnamed rubrique gets no element"
    ).toEqual([])
  })

  it("selects the eligible values of the named page, and only those", () => {
    const synthetic: ConditionedElement<"cert"> = {
      id: "synthetic-cleared",
      title: "Élément synthétique",
      wording: "Libellé approuvé synthétique.",
      pages: [{ kind: "rubrique", key: "realisations" }],
      requirements: [
        {
          id: "cert",
          label: "Certificat synthétique",
          registerReference: "Registre des faits §9",
        },
      ],
      proofs: [
        {
          requirementId: "cert",
          reference: "REF-SYNTHETIQUE",
          recordedOn: "2026-01-01",
          recordedBy: "Administrateur",
        },
      ],
    }

    expect(
      selectEligibleElements(
        [synthetic],
        { kind: "rubrique", key: "realisations" },
        "2026-12-11"
      )
    ).toEqual([
      {
        id: "synthetic-cleared",
        title: "Élément synthétique",
        wording: "Libellé approuvé synthétique.",
      },
    ])

    expect(
      selectEligibleElements(
        [synthetic],
        { kind: "domaine", slug: "realisations" },
        "2026-12-11"
      ),
      "a page of a different kind never matches"
    ).toEqual([])
    expect(
      selectEligibleElements(
        [synthetic],
        { kind: "rubrique", key: "contact" },
        "2026-12-11"
      ),
      "a page the declaration does not name gets nothing"
    ).toEqual([])
  })

  it("closes a synthetic element when a declared requirement has no Preuve", () => {
    const synthetic: ConditionedElement<"cert" | "extra"> = {
      id: "synthetic-closed",
      title: "Élément synthétique",
      wording: "Libellé approuvé synthétique.",
      pages: [{ kind: "rubrique", key: "realisations" }],
      requirements: [
        {
          id: "cert",
          label: "Certificat synthétique",
          registerReference: "Registre des faits §9",
        },
        {
          id: "extra",
          label: "Preuve supplémentaire",
          registerReference: "Registre des faits §10",
        },
      ],
      proofs: [
        {
          requirementId: "cert",
          reference: "REF-SYNTHETIQUE",
          recordedOn: "2026-01-01",
          recordedBy: "Administrateur",
        },
      ],
    }

    expect(
      selectEligibleElements(
        [synthetic],
        { kind: "rubrique", key: "realisations" },
        "2026-12-11"
      ),
      "adding a requirement without its Preuve closes the element"
    ).toEqual([])
  })
})

describe("conditioned-element audit", () => {
  it("lists the element, its derived state, missing labels and recorded Preuves", () => {
    const audit = auditConditionedElements("2026-12-11")
    const onee = audit.find((entry) => entry.id === "onee-agrements")
    expect(onee, "the audit covers the ONEE agréments").toBeDefined()
    if (!onee) return

    expect(onee.title).toBe("Agréments ONEE")
    expect(onee.proofs).toEqual([])
    expect(
      onee.requirements.map((requirement) => requirement.validUntil)
    ).toEqual(["2028-09-30", "2029-03-31"])

    expect(onee.eligibility.eligible).toBe(false)
    if (onee.eligibility.eligible) throw new Error("Phase 1 must stay closed")
    expect(
      onee.eligibility.missing.map((requirement) => requirement.label)
    ).toEqual(["Certificat ONEE EE HTA-BT", "Certificat ONEE HTA-BT3"])
    expect(onee.eligibility.reason).toContain("Certificat ONEE EE HTA-BT")
  })

  it("derives the same state as the public selector on every declared page", () => {
    const asOf = "2026-12-11"
    for (const entry of auditConditionedElements(asOf)) {
      for (const page of entry.pages) {
        const selected = eligibleForPage(page, asOf).some(
          (value) => value.id === entry.id
        )
        expect(
          selected,
          `${entry.id} on ${page.kind}: audit and selector must agree`
        ).toBe(entry.eligibility.eligible)
      }
    }
  })
})

/**
 * F-113 — the careers mailbox (#98).
 *
 * The channel is already data (`CareersChannel`), but its effective state was
 * recomputed in `lib/site/careers.ts` and "closed" was written twice in the
 * providers. The adapter is the one computation; these cases pin its matrix,
 * including the branch the HTTP suite deliberately does not cover (a live
 * mailbox without an authorization).
 */
describe("F-113 careers channel eligibility (#98)", () => {
  it("freezes the one closed channel constant", () => {
    expect(CAREERS_CHANNEL_CLOSED).toEqual({ recruitmentMailboxLive: false })
    expect(Object.isFrozen(CAREERS_CHANNEL_CLOSED)).toBe(true)
  })

  it("is ineligible for the closed channel, with both requirements missing", () => {
    const result = careersChannelEligibility(CAREERS_CHANNEL_CLOSED)

    expect(result.eligible).toBe(false)
    if (result.eligible) throw new Error("the closed channel must stay closed")
    expect(result.missing.map((requirement) => requirement.id)).toEqual([
      "f113-mailbox-live",
      "f113-cndp-authorization",
    ])
    expect(result.expired).toEqual([])
    expect(result.reason).toMatch(/^Élément conditionné inéligible/)
    expect(result.reason).toContain("Boîte recrutement@hay2010.ma")
    expect(result.reason).toContain("Autorisation CNDP F-113")
    for (const requirement of result.missing) {
      expect(requirement.registerReference).toContain("Registre des faits")
    }
  })

  it("is ineligible when the mailbox is live without a CNDP authorization", () => {
    const result = careersChannelEligibility({
      recruitmentMailboxLive: true,
    })

    expect(result.eligible).toBe(false)
    if (result.eligible) throw new Error("a live mailbox needs F-113")
    expect(result.missing.map((requirement) => requirement.id)).toEqual([
      "f113-cndp-authorization",
    ])
    expect(result.reason).toContain("Autorisation CNDP F-113")
  })

  it("is ineligible when the live authorization has a blank number", () => {
    const result = careersChannelEligibility({
      recruitmentMailboxLive: true,
      authorization: { number: "   ", date: "01/01/2027" },
    })

    expect(result.eligible).toBe(false)
    if (result.eligible) throw new Error("a blank number proves nothing")
    expect(result.missing.map((requirement) => requirement.id)).toEqual([
      "f113-cndp-authorization",
    ])
  })

  it("is ineligible when the live authorization has a blank date", () => {
    const result = careersChannelEligibility({
      recruitmentMailboxLive: true,
      authorization: { number: "F113-SIMULATION", date: "  " },
    })

    expect(result.eligible).toBe(false)
    if (result.eligible) throw new Error("a blank date proves nothing")
    expect(result.missing.map((requirement) => requirement.id)).toEqual([
      "f113-cndp-authorization",
    ])
  })

  it("is eligible when the mailbox is live and the authorization is complete", () => {
    expect(
      careersChannelEligibility({
        recruitmentMailboxLive: true,
        authorization: { number: "F113-SIMULATION", date: "01/01/2027" },
      })
    ).toEqual({ eligible: true, expiresAt: null })
  })
})

/**
 * The site-layer state (#98).
 *
 * `resolveCareersApplicationState` is the only place the careers page reads the
 * gate. The adapter matrix above proves the decision; this block proves the
 * state the page consumes — including the live-without-authorization branch the
 * HTTP suite deliberately does not model.
 */
describe("careers application state (#98)", () => {
  it("falls back to contact@ when a live mailbox lacks its CNDP reference", () => {
    const states = [
      resolveCareersApplicationState({ recruitmentMailboxLive: true }),
      resolveCareersApplicationState({
        recruitmentMailboxLive: true,
        authorization: { number: "   ", date: "01/01/2027" },
      }),
      resolveCareersApplicationState({
        recruitmentMailboxLive: true,
        authorization: { number: "F113-SIMULATION", date: "  " },
      }),
    ]

    for (const state of states) {
      expect(state.mailboxLive).toBe(false)
      expect(state.email).toBe(COMPANY.email)
      expect(state.mailto).toBe(`mailto:${COMPANY.email}`)
      expect(state.authorization).toBeUndefined()
      expect(renderApplicationNotice(state)).toBeNull()
    }
  })

  it("keeps the gated mailbox and its real reference only when eligible", () => {
    const state = resolveCareersApplicationState({
      recruitmentMailboxLive: true,
      authorization: { number: "F113-SIMULATION", date: "01/01/2027" },
    })

    expect(state.mailboxLive).toBe(true)
    expect(state.email).toBe(RECRUITMENT_EMAIL)
    expect(state.mailto).toBe(`mailto:${RECRUITMENT_EMAIL}`)
    expect(state.authorization).toEqual({
      number: "F113-SIMULATION",
      date: "01/01/2027",
    })
    expect(renderApplicationNotice(state)).toContain("F113-SIMULATION")
  })

  it("keeps the closed channel on contact@ with no notice", () => {
    const state = resolveCareersApplicationState(CAREERS_CHANNEL_CLOSED)

    expect(state.mailboxLive).toBe(false)
    expect(state.email).toBe(COMPANY.email)
    expect(renderApplicationNotice(state)).toBeNull()
  })
})

/**
 * F-211 — the CNDP receipt on the contact notice (#98).
 *
 * The page used to test the receipt object's truthiness, so an empty object
 * printed "sous le n° du .". The adapter requires both fields after trim.
 */
describe("F-211 CNDP receipt eligibility (#98)", () => {
  it("is ineligible for a null receipt", () => {
    const result = cndpReceiptEligibility(null)

    expect(result.eligible).toBe(false)
    if (result.eligible) throw new Error("no receipt, no sentence")
    expect(result.missing.map((requirement) => requirement.id)).toEqual([
      "f211-cndp-receipt",
    ])
    expect(result.reason).toMatch(/^Élément conditionné inéligible/)
    expect(result.reason).toContain("Reçu CNDP F-211")
  })

  it("is ineligible for an empty receipt object (the blank n° path)", () => {
    const result = cndpReceiptEligibility({ number: "", date: "" })

    expect(result.eligible).toBe(false)
    if (result.eligible) throw new Error("an empty receipt proves nothing")
    expect(result.missing.map((requirement) => requirement.id)).toEqual([
      "f211-cndp-receipt",
    ])
    expect(result.reason).toContain("Reçu CNDP F-211")
  })

  it("is ineligible when one field is blank after trim", () => {
    expect(
      cndpReceiptEligibility({ number: "  ", date: "12/01/2026" }).eligible
    ).toBe(false)
    expect(
      cndpReceiptEligibility({ number: "F211-2026-001", date: " " }).eligible
    ).toBe(false)
  })

  it("is eligible for a complete receipt", () => {
    expect(
      cndpReceiptEligibility({
        number: "F211-2026-001",
        date: "12/01/2026",
      })
    ).toEqual({ eligible: true, expiresAt: null })
  })

  it("returns only the eligible receipt, never the raw object", () => {
    // The render adapter is what the contact page consumes: it converts the
    // decision back into the value the sentence prints, so the page cannot
    // test `CONTACT_CNDP_REFERENCE` for truthiness through an alias.
    expect(eligibleCndpReceipt(null)).toBeNull()
    expect(eligibleCndpReceipt({ number: "", date: "" })).toBeNull()
    expect(eligibleCndpReceipt({ number: "  ", date: "12/01/2026" })).toBeNull()
    expect(
      eligibleCndpReceipt({ number: "F211-2026-001", date: " " })
    ).toBeNull()

    const receipt = { number: "F211-2026-001", date: "12/01/2026" }
    expect(eligibleCndpReceipt(receipt)).toBe(receipt)
  })
})

/**
 * Réalisation publish permissions (#99) at the pure seam.
 *
 * The five synchronous publish requirements of `collections/Projects.ts` moved
 * into `lib/payload/project-eligibility.ts`. The media-derived `peopleRelease`
 * read needs the Payload request and stays in the hook, where the CMS suite
 * exercises it; this suite owns the pure requirement matrix, the exact French
 * messages and the field paths the hook maps onto its `ValidationError`.
 */
describe("Réalisation publish eligibility (projects)", () => {
  /** An anonymous card that satisfies every synchronous requirement. */
  const anonymousCard = {
    services: [17],
    clientName: "",
    clientPermission: false,
    clientPermissionRef: "",
    evidenceReference: "CONTRAT-2026-01",
    testimonial: "",
    testimonialPermission: false,
    testimonialPermissionRef: "",
  }

  /** The unmet requirement ids of a record, in declaration order. */
  function missingIds(
    project: Parameters<typeof projectEligibility>[0]
  ): string[] {
    const eligibility = projectEligibility(project)
    expect(eligibility.eligible, "the record must be refused").toBe(false)
    if (eligibility.eligible) return []
    expect(
      eligibility.expired,
      "a record permission never expires: there is no expiry branch"
    ).toEqual([])
    return eligibility.missing.map((requirement) => requirement.id)
  }

  it("is eligible when an anonymous card records its evidence reference", () => {
    expect(projectEligibility(anonymousCard)).toEqual({
      eligible: true,
      expiresAt: null,
    })
  })

  it("is eligible when a named client records the authorisation and its reference", () => {
    expect(
      projectEligibility({
        ...anonymousCard,
        clientName: "Client de contrôle",
        clientPermission: true,
        clientPermissionRef: "AUT-CLIENT-2026",
        evidenceReference: "",
      })
    ).toEqual({ eligible: true, expiresAt: null })
  })

  it("is eligible when a testimonial records its permission and reference", () => {
    expect(
      projectEligibility({
        ...anonymousCard,
        testimonial: "Témoignage de contrôle.",
        testimonialPermission: true,
        testimonialPermissionRef: "TEMOIN-2026",
      })
    ).toEqual({ eligible: true, expiresAt: null })
  })

  it("requires at least one domaine d’activité", () => {
    expect(missingIds({ ...anonymousCard, services: [] })).toEqual(["services"])
    expect(missingIds({ ...anonymousCard, services: undefined })).toEqual([
      "services",
    ])
  })

  it("requires the client authorisation for a named client, not for an anonymous card", () => {
    expect(
      missingIds({
        ...anonymousCard,
        clientName: "Client de contrôle",
        clientPermissionRef: "AUT-CLIENT-2026",
      })
    ).toEqual(["clientPermission"])

    // The anonymised-card evidence is not required once the card is named.
    expect(
      missingIds({
        ...anonymousCard,
        evidenceReference: "",
        clientName: "Client de contrôle",
      })
    ).toEqual(["clientPermission", "clientPermissionRef"])
  })

  it("requires the written-authorisation reference for a named client", () => {
    expect(
      missingIds({
        ...anonymousCard,
        clientName: "Client de contrôle",
        clientPermission: true,
      })
    ).toEqual(["clientPermissionRef"])
  })

  it("requires the evidence reference for an anonymised card", () => {
    expect(missingIds({ ...anonymousCard, evidenceReference: "   " })).toEqual([
      "evidenceReference",
    ])
  })

  it("requires the testimonial permission and its reference together", () => {
    expect(
      missingIds({
        ...anonymousCard,
        testimonial: "Témoignage de contrôle.",
      })
    ).toEqual(["testimonialPermission"])
    expect(
      missingIds({
        ...anonymousCard,
        testimonial: "Témoignage de contrôle.",
        testimonialPermission: true,
      })
    ).toEqual(["testimonialPermission"])
    expect(
      missingIds({
        ...anonymousCard,
        testimonial: "Témoignage de contrôle.",
        testimonialPermissionRef: "TEMOIN-2026",
      })
    ).toEqual(["testimonialPermission"])
  })

  it("reports every unmet requirement in declaration order", () => {
    expect(
      missingIds({
        services: [],
        clientName: "Client de contrôle",
        testimonial: "Témoignage de contrôle.",
      })
    ).toEqual([
      "services",
      "clientPermission",
      "clientPermissionRef",
      "testimonialPermission",
    ])
  })

  it("exports the exact French message and field path of every requirement", () => {
    // The hook maps these onto `ValidationError`; the strings are the ones the
    // existing CMS suite and the admin already show, byte for byte. #156/#162
    // adds the engagement-evidence requirement for an `en-cours` record: the
    // proof is a bon de commande, ordre de service or contract — never the
    // procès-verbal de réception, which cannot exist before delivery.
    expect(PROJECT_REQUIREMENT_ERRORS).toEqual({
      services: {
        path: "services",
        message:
          "Une étude de cas doit être rattachée à au moins un domaine d’activité.",
      },
      clientPermission: {
        path: "clientPermission",
        message:
          "Nom du client : l’autorisation écrite du client est requise avant publication.",
      },
      clientPermissionRef: {
        path: "clientPermissionRef",
        message:
          "Nom du client : la référence de l’autorisation écrite est requise.",
      },
      engagementEvidence: {
        path: "evidenceReference",
        message:
          "Chantier en cours : la référence de la preuve d’engagement (bon de commande, ordre de service ou contrat) est requise.",
      },
      evidenceReference: {
        path: "evidenceReference",
        message:
          "Carte anonymisée : la référence de preuve (contrat ou procès-verbal de réception) est requise.",
      },
      expectedCompletionEvidence: {
        path: "expectedCompletion",
        message:
          "Livraison prévue : année entière à quatre chiffres (2000–2100) réservée à un chantier en cours attesté par sa preuve d’engagement (bon de commande, ordre de service ou contrat).",
      },
      testimonialPermission: {
        path: "testimonialPermission",
        message:
          "Témoignage : l’accord écrit de son auteur et sa référence sont requis avant publication.",
      },
    })
  })

  it("declares one requirement per exported field error", () => {
    expect(PROJECT_REQUIREMENTS.map((requirement) => requirement.id)).toEqual(
      Object.keys(PROJECT_REQUIREMENT_ERRORS)
    )

    for (const requirement of PROJECT_REQUIREMENTS) {
      expect(requirement.label.trim()).not.toBe("")
      expect(requirement.registerReference).toContain("Modèle de contenu")
    }
  })

  it("states a French reason naming every unmet requirement", () => {
    const eligibility = projectEligibility({ services: [] })
    expect(eligibility.eligible).toBe(false)
    if (eligibility.eligible) return
    expect(eligibility.reason).toContain("Étude de cas inéligible")
    expect(eligibility.reason).toContain(
      "Rattachement à au moins un domaine d’activité"
    )
  })

  it("narrows the missing requirements to their Payload field errors", () => {
    // The hook reads `message` and `path` off each missing requirement: they
    // must be on the declared project requirement, not an erased shared id
    // looked up through a cast.
    const eligibility = projectEligibility({
      services: [],
      clientName: "Client de contrôle",
      testimonial: "Témoignage de contrôle.",
    })
    expect(eligibility.eligible).toBe(false)
    if (eligibility.eligible) return

    expect(eligibility.missing.map((requirement) => requirement.path)).toEqual([
      "services",
      "clientPermission",
      "clientPermissionRef",
      "testimonialPermission",
    ])
    expect(
      eligibility.missing.map((requirement) => requirement.message)
    ).toEqual([
      PROJECT_REQUIREMENT_ERRORS.services.message,
      PROJECT_REQUIREMENT_ERRORS.clientPermission.message,
      PROJECT_REQUIREMENT_ERRORS.clientPermissionRef.message,
      PROJECT_REQUIREMENT_ERRORS.testimonialPermission.message,
    ])
  })

  /*
   * `projectStatus` — the one schema change of #156/#162. Absent means the
   * record is `livre` (a completed Réalisation), so every existing recipe above
   * stays valid. An `en-cours` record is a Chantier en cours: it requires its
   * engagement evidence in every Mode, its optional completion year is refused
   * without that evidence or on a `livre` record, and `results` is optional.
   */
  it("treats a missing projectStatus as a completed Réalisation", () => {
    expect(projectEligibility(anonymousCard)).toEqual({
      eligible: true,
      expiresAt: null,
    })
    expect(
      projectEligibility({ ...anonymousCard, projectStatus: "livre" })
    ).toEqual({ eligible: true, expiresAt: null })
  })

  it("publishes an en-cours record only with its engagement evidence, even when it is named", () => {
    expect(
      projectEligibility({
        ...anonymousCard,
        projectStatus: "en-cours",
        evidenceReference: "BON-DE-COMMANDE-2026-07",
      })
    ).toEqual({ eligible: true, expiresAt: null })

    expect(
      missingIds({
        ...anonymousCard,
        projectStatus: "en-cours",
        evidenceReference: "",
      })
    ).toEqual(["engagementEvidence"])

    // The named-client branch never waives the engagement evidence an ongoing
    // record needs; the written client authorisation is a separate requirement.
    expect(
      missingIds({
        ...anonymousCard,
        projectStatus: "en-cours",
        clientName: "Client de contrôle",
        clientPermission: true,
        clientPermissionRef: "AUT-CLIENT-2026",
        evidenceReference: "",
      })
    ).toEqual(["engagementEvidence"])
    expect(
      projectEligibility({
        ...anonymousCard,
        projectStatus: "en-cours",
        clientName: "Client de contrôle",
        clientPermission: true,
        clientPermissionRef: "AUT-CLIENT-2026",
        evidenceReference: "ORDRE-DE-SERVICE-2026-08",
      })
    ).toEqual({ eligible: true, expiresAt: null })
  })

  it("names bon de commande, ordre de service or contrat in the en-cours refusal, never a PV", () => {
    const message = PROJECT_REQUIREMENT_ERRORS.engagementEvidence.message
    expect(message).toMatch(/bon de commande/i)
    expect(message).toMatch(/ordre de service/i)
    expect(message).toMatch(/contrat/i)
    expect(message).not.toMatch(/procès-verbal|réception/i)
    expect(PROJECT_REQUIREMENT_ERRORS.engagementEvidence.path).toBe(
      "evidenceReference"
    )
  })

  it("keeps the completed anonymous-card evidence requirement separate", () => {
    expect(
      missingIds({
        ...anonymousCard,
        projectStatus: "livre",
        evidenceReference: "",
      })
    ).toEqual(["evidenceReference"])
  })

  it("refuses expectedCompletion on a livre record, even with an evidence reference", () => {
    expect(
      missingIds({ ...anonymousCard, expectedCompletion: 2027 })
    ).toEqual(["expectedCompletionEvidence"])
    expect(
      missingIds({
        ...anonymousCard,
        clientName: "Client de contrôle",
        clientPermission: true,
        clientPermissionRef: "AUT-CLIENT-2026",
        expectedCompletion: 2027,
      })
    ).toEqual(["expectedCompletionEvidence"])
  })

  it("refuses expectedCompletion on an en-cours record without its engagement evidence", () => {
    expect(
      missingIds({
        ...anonymousCard,
        projectStatus: "en-cours",
        evidenceReference: "",
        expectedCompletion: 2027,
      })
    ).toEqual(["engagementEvidence", "expectedCompletionEvidence"])

    expect(
      projectEligibility({
        ...anonymousCard,
        projectStatus: "en-cours",
        evidenceReference: "CONTRAT-2026-09",
        expectedCompletion: 2027,
      })
    ).toEqual({ eligible: true, expiresAt: null })
  })

  it("refuses an expectedCompletion that is not a whole four-digit year", () => {
    for (const expectedCompletion of [2026.5, 1999, 2101, "2027", 0]) {
      expect(
        missingIds({
          ...anonymousCard,
          projectStatus: "en-cours",
          evidenceReference: "CONTRAT-2026-09",
          expectedCompletion,
        }),
        `${String(expectedCompletion)} is not a valid completion year`
      ).toEqual(["expectedCompletionEvidence"])
    }
  })

  it("keeps the services, named-client and testimonial rules for an en-cours record", () => {
    expect(
      missingIds({
        ...anonymousCard,
        projectStatus: "en-cours",
        services: [],
        evidenceReference: "BON-DE-COMMANDE-2026-07",
      })
    ).toEqual(["services"])
    expect(
      missingIds({
        ...anonymousCard,
        projectStatus: "en-cours",
        clientName: "Client de contrôle",
        evidenceReference: "ORDRE-DE-SERVICE-2026-08",
      })
    ).toEqual(["clientPermission", "clientPermissionRef"])
    expect(
      missingIds({
        ...anonymousCard,
        projectStatus: "en-cours",
        evidenceReference: "ORDRE-DE-SERVICE-2026-08",
        testimonial: "Témoignage de contrôle.",
      })
    ).toEqual(["testimonialPermission"])
  })

  it("keeps results optional for an en-cours record", () => {
    // The pure matrix never reads `results`; an ongoing record without any
    // result is publishable, and a result text is never a requirement.
    const withoutResults = {
      ...anonymousCard,
      projectStatus: "en-cours",
      evidenceReference: "CONTRAT-2026-10",
    }
    expect(projectEligibility(withoutResults)).toEqual({
      eligible: true,
      expiresAt: null,
    })
    expect(
      projectEligibility({ ...withoutResults, results: "Résultat de contrôle." })
    ).toEqual({ eligible: true, expiresAt: null })
    expect(
      PROJECT_REQUIREMENTS.map((requirement) => requirement.id)
    ).not.toContain("results")
  })

  it("accepts only a whole four-digit year in a realistic range for expectedCompletion", () => {
    expect(EXPECTED_COMPLETION_YEAR_MIN).toBe(2000)
    expect(EXPECTED_COMPLETION_YEAR_MAX).toBe(2100)
    for (const year of [2000, 2027, 2100]) {
      expect(isValidExpectedCompletionYear(year), `${year} is a year`).toBe(
        true
      )
    }
    for (const value of [
      2026.5,
      1999,
      2101,
      "2027",
      null,
      undefined,
      Number.NaN,
    ]) {
      expect(
        isValidExpectedCompletionYear(value),
        `${String(value)} is not a valid year`
      ).toBe(false)
    }
  })

  it("maps the CMS projectStatus onto the public completed/ongoing status", () => {
    expect(toCaseStudyStatus("en-cours")).toBe("ongoing")
    expect(toCaseStudyStatus("livre")).toBe("completed")
    expect(toCaseStudyStatus(undefined)).toBe("completed")
  })
})

/**
 * Droits sur l’image (#99) at the pure seam.
 *
 * `mediaRightsCleared` stays the only visibility predicate; `mediaEligibility`
 * expresses the same verdict in the shared decision vocabulary so the admin and
 * the seam speak once. This matrix pins both against each other on every
 * branch, including the four that block publication.
 */
describe("Droits sur l’image eligibility (media)", () => {
  /** A cleared company-owned image with nothing to release or license. */
  const cleared: MediaRights = {
    status: "cleared",
    basis: "company-owned",
    permissionReference: "PROP-HAY2010-2026-01",
    peoplePresent: false,
    releaseStatus: "not-required",
    clientMarks: false,
  }

  /** Every branch of the visibility predicate, with its expected verdict. */
  const matrix: ReadonlyArray<[string, MediaRights, boolean]> = [
    ["cleared with no people and no marks", cleared, true],
    ["rights pending", { ...cleared, status: "pending" }, false],
    ["rights revoked", { ...cleared, status: "revoked" }, false],
    [
      "missing permission reference",
      { ...cleared, permissionReference: undefined },
      false,
    ],
    [
      "empty permission reference",
      { ...cleared, permissionReference: "" },
      false,
    ],
    [
      "whitespace-only permission reference",
      { ...cleared, permissionReference: "   " },
      false,
    ],
    [
      "identifiable people without a release",
      { ...cleared, peoplePresent: true, releaseStatus: "pending" },
      false,
    ],
    [
      "identifiable people with a cleared release",
      { ...cleared, peoplePresent: true, releaseStatus: "cleared" },
      true,
    ],
    [
      "client marks with only the client permission",
      { ...cleared, clientMarks: true, clientPermission: true },
      false,
    ],
    [
      "client marks with only the trademark permission",
      { ...cleared, clientMarks: true, trademarkPermission: true },
      false,
    ],
    [
      "client marks with both permissions",
      {
        ...cleared,
        clientMarks: true,
        clientPermission: true,
        trademarkPermission: true,
      },
      true,
    ],
    [
      "people and marks with every permission",
      {
        ...cleared,
        peoplePresent: true,
        releaseStatus: "cleared",
        clientMarks: true,
        clientPermission: true,
        trademarkPermission: true,
      },
      true,
    ],
  ]

  it("agrees with mediaRightsCleared on every rights branch", () => {
    for (const [label, rights, eligible] of matrix) {
      const decision = mediaEligibility(rights)
      expect(
        mediaRightsCleared(rights),
        `${label}: the predicate's verdict`
      ).toBe(eligible)
      expect(
        decision.eligible,
        `${label}: the shared decision must equal the predicate, branch by branch`
      ).toBe(mediaRightsCleared(rights))
      expect(
        decision.eligible,
        `${label}: the shared decision must delegate to the predicate`
      ).toBe(eligible)
    }
  })

  it("returns the eligible decision with no expiry for a cleared image", () => {
    expect(mediaEligibility(cleared)).toEqual({
      eligible: true,
      expiresAt: null,
    })
  })

  it("refuses an image whose rights status is not cleared", () => {
    const result = mediaEligibility({ ...cleared, status: "pending" })
    expect(result.eligible).toBe(false)
    if (result.eligible) return

    expect(result.missing.map((requirement) => requirement.id)).toEqual([
      "media-rights-cleared",
    ])
    expect(result.expired).toEqual([])
    expect(result.reason).toMatch(/Droits sur l’image non validés/)
    expect(result.reason).toContain("cleared")
  })

  it("refuses a cleared image with a missing, empty, or whitespace-only permission reference", () => {
    for (const [label, permissionReference] of [
      ["missing", undefined],
      ["empty", ""],
      ["whitespace-only", "   "],
    ] as const) {
      const result: MediaEligibility = mediaEligibility({
        ...cleared,
        permissionReference,
      })
      const shared: Eligibility = result
      expect(shared.eligible, `${label} reference must be refused`).toBe(false)
      if (result.eligible) continue

      const missing: readonly MediaRequirement[] = result.missing
      const ids: readonly MediaRequirementId[] = missing.map(
        (requirement) => requirement.id
      )
      expect(ids, `${label} reference requirement id`).toEqual([
        "media-rights-reference",
      ])
      expect(missing[0], `${label} reference metadata`).toEqual({
        id: "media-rights-reference",
        label: "Preuve documentaire des droits sur l’image",
        registerReference: "Modèle de contenu §5.8",
      })
      expect(result.expired).toEqual([])
      expect(result.reason).toBe(
        "Droits sur l’image non validés : aucune référence de preuve documentaire des droits n’est enregistrée."
      )
    }
  })

  it("names the people release when identifiable people are not released", () => {
    const result = mediaEligibility({
      ...cleared,
      peoplePresent: true,
      releaseStatus: "pending",
    })
    expect(result.eligible).toBe(false)
    if (result.eligible) return

    expect(result.missing.map((requirement) => requirement.id)).toEqual([
      "media-people-release",
    ])
    expect(result.reason).toContain("personnes identifiables")
    expect(result.reason).toContain("autorisation de diffusion")
  })

  it("names both mark permissions when one is missing", () => {
    const result = mediaEligibility({
      ...cleared,
      clientMarks: true,
      clientPermission: true,
    })
    expect(result.eligible).toBe(false)
    if (result.eligible) return

    expect(result.missing.map((requirement) => requirement.id)).toEqual([
      "media-client-marks",
    ])
    expect(result.reason).toContain("marques client")
    expect(result.reason).toContain("titulaire de la marque")
  })

  it("reports every cause when people and marks are both ungated", () => {
    const result = mediaEligibility({
      ...cleared,
      peoplePresent: true,
      releaseStatus: "pending",
      clientMarks: true,
    })
    expect(result.eligible).toBe(false)
    if (result.eligible) return

    expect(result.missing.map((requirement) => requirement.id)).toEqual([
      "media-people-release",
      "media-client-marks",
    ])
    expect(result.reason).toContain("personnes identifiables")
    expect(result.reason).toContain("marques client")
  })

  it("reports every cause in predicate order across all four branches", () => {
    const result: MediaEligibility = mediaEligibility({
      ...cleared,
      status: "pending",
      permissionReference: "   ",
      peoplePresent: true,
      releaseStatus: "pending",
      clientMarks: true,
    })
    const shared: Eligibility = result
    expect(shared.eligible).toBe(false)
    if (result.eligible) return

    const ids: readonly MediaRequirementId[] = result.missing.map(
      (requirement) => requirement.id
    )
    expect(ids).toEqual([
      "media-rights-cleared",
      "media-rights-reference",
      "media-people-release",
      "media-client-marks",
    ])
    expect(result.expired).toEqual([])
    expect(result.reason).toBe(
      "Droits sur l’image non validés : le statut des droits n’est pas « cleared » ; aucune référence de preuve documentaire des droits n’est enregistrée ; les personnes identifiables n’ont pas d’autorisation de diffusion (« cleared ») ; les marques client n’ont pas leurs deux autorisations (client et titulaire de la marque)."
    )
  })

  it("carries the four exact French reason labels", () => {
    // The labels are the dashboard wording for the four branches of the one
    // predicate; pin them literally so a reworded clause cannot drift.
    const cases: ReadonlyArray<[string, MediaRights]> = [
      [
        "le statut des droits n’est pas « cleared »",
        { ...cleared, status: "pending" },
      ],
      [
        "aucune référence de preuve documentaire des droits n’est enregistrée",
        { ...cleared, permissionReference: undefined },
      ],
      [
        "les personnes identifiables n’ont pas d’autorisation de diffusion (« cleared »)",
        { ...cleared, peoplePresent: true, releaseStatus: "pending" },
      ],
      [
        "les marques client n’ont pas leurs deux autorisations (client et titulaire de la marque)",
        { ...cleared, clientMarks: true, clientPermission: true },
      ],
    ]

    for (const [label, rights] of cases) {
      const result = mediaEligibility(rights)
      expect(result.eligible).toBe(false)
      if (result.eligible) return
      expect(result.reason, `${label}: exact French label`).toBe(
        `Droits sur l’image non validés : ${label}.`
      )
    }
  })
})
