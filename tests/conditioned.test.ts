import { describe, expect, it } from "vitest"

import {
  CONDITIONED_ELEMENTS,
  auditConditionedElements,
  eligibleForPage,
  evaluateEligibility,
  selectEligibleElements,
  type ConditionedElement,
} from "../lib/content/conditioned"

/**
 * The conditioned-element decision, tested as a pure computation.
 *
 * Seam: `lib/content/conditioned.ts` only — no component is rendered and no
 * HTTP document is fetched (the HTTP suite owns served behaviour). Dates are
 * ISO `YYYY-MM-DD` strings and every test passes `asOf` explicitly, so a
 * change of wall clock can never move a result.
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
