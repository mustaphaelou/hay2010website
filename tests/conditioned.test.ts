import { describe, expect, it } from "vitest"

import {
  CONDITIONED_ELEMENTS,
  auditConditionedElements,
  eligibleForPage,
  evaluateEligibility,
  selectEligibleElements,
  type ConditionedElement,
} from "../lib/content/conditioned"
import {
  mediaEligibility,
  mediaRightsCleared,
} from "../lib/content/media-rights"
import type { MediaRights } from "../lib/content/types"
import {
  PROJECT_REQUIREMENTS,
  PROJECT_REQUIREMENT_ERRORS,
  projectEligibility,
} from "../lib/payload/project-eligibility"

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
    // existing CMS suite and the admin already show, byte for byte.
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
      evidenceReference: {
        path: "evidenceReference",
        message:
          "Carte anonymisée : la référence de preuve (contrat ou procès-verbal de réception) est requise.",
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
})

/**
 * Droits sur l’image (#99) at the pure seam.
 *
 * `mediaRightsCleared` stays the only visibility predicate; `mediaEligibility`
 * expresses the same verdict in the shared decision vocabulary so the admin and
 * the seam speak once. This matrix pins both against each other on every
 * branch, including the three that block publication.
 */
describe("Droits sur l’image eligibility (media)", () => {
  /** A cleared company-owned image with nothing to release or license. */
  const cleared: MediaRights = {
    status: "cleared",
    basis: "company-owned",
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
      expect(
        mediaRightsCleared(rights),
        `${label}: the predicate's verdict`
      ).toBe(eligible)
      expect(
        mediaEligibility(rights).eligible,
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
})
