/**
 * The conditioned element — one decision for the whole seam, derived from
 * recorded evidence. ADR-0002 makes every non-base fact an **Élément
 * conditionné** that may not appear publicly until the **Administrateur** has
 * recorded its **Preuve documentaire**. This module is that rule in code: it
 * holds the decision type, the evaluator, the code-owned registry of elements
 * and the one selector a page uses.
 *
 * Pure data module, sibling of `./media-rights.ts`. It imports `./types` with
 * `import type` only and has no runtime import of its own: no Payload, Next,
 * React or `lib/site`. `payload.config.ts` loads the collections and the admin
 * components graph through the Payload CLI, which must never evaluate
 * application code; every renderer and the dashboard may load this module.
 *
 * **Eligibility is derived, never set.** There is no `live`, `cleared` or
 * stored state to flip: an element is eligible only when every declared
 * requirement carries a recorded Preuve whose reference is non-blank and whose
 * optional validity end has not passed at the date being evaluated. A missing
 * Preuve, a blank reference or an expired Preuve closes the element, and the
 * missing requirements are the reason. An element that declares no requirement
 * is never eligible: it would otherwise publish wording with no Preuve.
 *
 * **Dates are ISO calendar dates (`YYYY-MM-DD`, UTC) compared as strings.**
 * Lexicographic order is chronological order for that format, so the evaluator
 * never builds a `Date` from content. `asOf` defaults to the current UTC date
 * at call time and is always explicit in tests. A Preuve is valid on its
 * `validUntil` day and expires the day after it.
 */
import type { CareersChannel, RubriqueKey } from "./types"

/** An ISO calendar date, `YYYY-MM-DD` (UTC), compared as a string. */
export type IsoDate = string

/**
 * One piece of evidence an element declares, tied to the **Registre des faits**
 * entry that justifies it. The label is French and is shown in the dashboard
 * and in validation errors.
 */
export interface ConditionedRequirement<Id extends string = string> {
  /** Stable id the recorded Preuves are keyed by. */
  readonly id: Id
  /** French label (dashboard, validation errors). */
  readonly label: string
  /** The **Registre des faits** reference that justifies the requirement. */
  readonly registerReference: string
  /**
   * End of the declared evidence's validity (`YYYY-MM-DD`), when the register
   * names one. It documents the expected certificate period in the dashboard;
   * the evaluator reads the validity end of the recorded Preuve.
   */
  readonly validUntil?: IsoDate
}

/** A Preuve documentaire recorded by the **Administrateur**. */
export interface ConditionedProof<Id extends string = string> {
  /** Id of the declared requirement this Preuve satisfies. */
  readonly requirementId: Id
  /** Reference of the recorded document; a blank one proves nothing. */
  readonly reference: string
  /** The day the Administrateur recorded it (`YYYY-MM-DD`). */
  readonly recordedOn: IsoDate
  /** The recording role, e.g. `Administrateur`. */
  readonly recordedBy: string
  /** Optional validity end (`YYYY-MM-DD`); absent means no expiry. */
  readonly validUntil?: IsoDate
}

/** One page a conditioned element may appear on. */
export type ConditionedPage =
  | { readonly kind: "rubrique"; readonly key: RubriqueKey }
  | { readonly kind: "domaine"; readonly slug: string }

/**
 * A code-owned conditioned-element declaration: the approved wording and title,
 * the pages it may appear on, its requirements and its recorded Preuves.
 *
 * The requirement-id type parameter is what makes the registry fail closed at
 * compile time: a Preuve keyed by an undeclared requirement id is a type error
 * at the declaration, while a requirement without a Preuve is legal and keeps
 * the element ineligible.
 */
export interface ConditionedElement<RequirementId extends string = string> {
  /** Stable id used by section anchors and the audit. */
  readonly id: string
  /** Code-owned section title (approved wording, never owner prose). */
  readonly title: string
  /** Approved wording, verbatim from the **Registre des faits**. */
  readonly wording: string
  /** Pages the element may appear on; a page not named here gets nothing. */
  readonly pages: readonly ConditionedPage[]
  readonly requirements: readonly ConditionedRequirement<RequirementId>[]
  readonly proofs: readonly ConditionedProof<RequirementId>[]
}

/**
 * Declare one conditioned element and tie its Preuve ids to its requirement
 * ids. Exported so a future entry can join the registry with the same
 * compile-time guarantee; the registry below is the only consumer today.
 */
export function defineConditionedElement<
  const Requirements extends readonly ConditionedRequirement[],
>(element: {
  readonly id: string
  readonly title: string
  readonly wording: string
  readonly pages: readonly ConditionedPage[]
  readonly requirements: Requirements
  readonly proofs: readonly (ConditionedProof & {
    readonly requirementId: Requirements[number]["id"]
  })[]
}): ConditionedElement<Requirements[number]["id"]> {
  return element
}

/**
 * The code-owned registry of conditioned elements.
 *
 * The approved wording is the Registre des faits §3.2 sentence. The register
 * writes it as "Agréments ONEE — EE HTA-BT : …", so the `title` carries that
 * prefix and the `wording` starts at "EE HTA-BT" — the heading plus the body
 * reproduce the approved sentence exactly once, with no duplicated authority.
 * The wording keeps the register's French typography (non-breaking spaces
 * before `:` and `;`), and the two Preuves are recorded only once the
 * Administrateur files both certificates; at Phase 1 the entry has none and
 * the element is ineligible by construction.
 */
export const CONDITIONED_ELEMENTS: readonly ConditionedElement[] = [
  defineConditionedElement({
    id: "onee-agrements",
    title: "Agréments ONEE",
    wording:
      "EE HTA-BT\u00a0: études des électrifications HTA-BT souterraines, BT aériennes et souterraines et bâtiment (02/10/2023 – 30/09/2028)\u00a0; HTA-BT3\u00a0: construction des réseaux HTA-BT (sans plafond) (25/03/2026 – 31/03/2029)",
    pages: [
      { kind: "rubrique", key: "realisations" },
      { kind: "domaine", slug: "infrastructures-reseaux-electriques" },
    ],
    requirements: [
      {
        id: "onee-ee-hta-bt",
        label: "Certificat ONEE EE HTA-BT",
        registerReference: "Registre des faits §3.2",
        validUntil: "2028-09-30",
      },
      {
        id: "onee-hta-bt3",
        label: "Certificat ONEE HTA-BT3",
        registerReference: "Registre des faits §3.2",
        validUntil: "2029-03-31",
      },
    ],
    proofs: [],
  }),
]

/** The evaluator input: declared requirements, recorded Preuves, a date. */
export interface EligibilityInput {
  readonly requirements: readonly ConditionedRequirement[]
  readonly proofs: readonly ConditionedProof[]
  /** Evaluation day; defaults to the current UTC date. */
  readonly asOf?: IsoDate
}

/**
 * The one decision shape: eligible with its earliest expiry, or ineligible
 * with the unmet requirements and a French reason. There is no third state.
 */
export type Eligibility =
  | {
      readonly eligible: true
      /** Earliest `validUntil` among the Preuves, or `null` when none expires. */
      readonly expiresAt: IsoDate | null
    }
  | {
      readonly eligible: false
      /** Declared requirements with no usable recorded Preuve. */
      readonly missing: readonly ConditionedRequirement[]
      /** Declared requirements whose recorded Preuve has expired. */
      readonly expired: readonly ConditionedRequirement[]
      /** French reason shown by the dashboard. */
      readonly reason: string
    }

/** The current UTC calendar day, the evaluator's default `asOf`. */
function currentIsoDate(): IsoDate {
  return new Date().toISOString().slice(0, 10)
}

/** The French refusal sentence the dashboard shows for an ineligible element. */
function refusalReason(
  missing: readonly ConditionedRequirement[],
  expired: readonly ConditionedRequirement[]
): string {
  const parts: string[] = []
  if (missing.length > 0) {
    parts.push(
      `preuve documentaire absente ou incomplète pour ${missing
        .map((requirement) => requirement.label)
        .join(", ")}`
    )
  }
  if (expired.length > 0) {
    parts.push(
      `preuve documentaire expirée pour ${expired
        .map((requirement) => requirement.label)
        .join(", ")}`
    )
  }
  return `Élément conditionné inéligible : ${parts.join(" ; ")}.`
}

/**
 * Derive one element's eligibility from its declared requirements and the
 * Preuves recorded for it. See the module header for the date contract.
 */
export function evaluateEligibility(input: EligibilityInput): Eligibility {
  const asOf = input.asOf ?? currentIsoDate()

  // Fail closed: an element with no requirement would publish with no Preuve.
  // There is nothing to report as missing, so the decision carries its own
  // French reason instead of an empty refusal sentence.
  if (input.requirements.length === 0) {
    return {
      eligible: false,
      missing: [],
      expired: [],
      reason: "Élément conditionné inéligible : aucune exigence déclarée.",
    }
  }

  const missing: ConditionedRequirement[] = []
  const expired: ConditionedRequirement[] = []
  let expiresAt: IsoDate | null = null

  for (const requirement of input.requirements) {
    const proof = input.proofs.find(
      (candidate) => candidate.requirementId === requirement.id
    )
    if (!proof) {
      missing.push(requirement)
      continue
    }

    if (proof.reference.trim() === "") {
      missing.push(requirement)
      continue
    }

    if (proof.validUntil !== undefined) {
      if (proof.validUntil < asOf) {
        expired.push(requirement)
        continue
      }
      if (expiresAt === null || proof.validUntil < expiresAt) {
        expiresAt = proof.validUntil
      }
    }
  }

  if (missing.length > 0 || expired.length > 0) {
    return {
      eligible: false,
      missing,
      expired,
      reason: refusalReason(missing, expired),
    }
  }

  return { eligible: true, expiresAt }
}

/**
 * The view a renderer receives: the approved wording and title of an eligible
 * element. No requirements, no Preuves and no stored state reach the renderer.
 */
export interface EligibleConditionedElement {
  readonly id: string
  /** Code-owned section title (approved wording). */
  readonly title: string
  /** Approved wording, verbatim from the **Registre des faits**. */
  readonly wording: string
}

/** Is this declaration attached to the page being rendered? */
function declaresPage(
  declared: ConditionedPage,
  page: ConditionedPage
): boolean {
  if (declared.kind === "rubrique" && page.kind === "rubrique") {
    return declared.key === page.key
  }
  if (declared.kind === "domaine" && page.kind === "domaine") {
    return declared.slug === page.slug
  }
  return false
}

/**
 * The selection rule itself: keep the declarations attached to `page` whose
 * evidence is eligible at `asOf`, and project only the renderable values.
 * Exported so the pure suite can prove the positive path with a synthetic
 * cleared element; pages use `eligibleForPage` below, never this directly.
 */
export function selectEligibleElements(
  elements: readonly ConditionedElement[],
  page: ConditionedPage,
  asOf: IsoDate = currentIsoDate()
): readonly EligibleConditionedElement[] {
  const selected: EligibleConditionedElement[] = []

  for (const element of elements) {
    if (!element.pages.some((declared) => declaresPage(declared, page))) {
      continue
    }
    const eligibility = evaluateEligibility({
      requirements: element.requirements,
      proofs: element.proofs,
      asOf,
    })
    if (!eligibility.eligible) continue
    selected.push({
      id: element.id,
      title: element.title,
      wording: element.wording,
    })
  }

  return selected
}

/**
 * The one reader a page uses: what is eligible on this page, at this date.
 * An unnamed page returns nothing — there is no "all pages" default.
 */
export function eligibleForPage(
  page: ConditionedPage,
  asOf: IsoDate = currentIsoDate()
): readonly EligibleConditionedElement[] {
  return selectEligibleElements(CONDITIONED_ELEMENTS, page, asOf)
}

/**
 * One registry entry as the dashboard reads it: the declaration plus its
 * derived state at the evaluated date. The admin never computes its own
 * verdict; it renders this entry, so the dashboard and the public filter
 * cannot disagree.
 */
export interface ConditionedAuditEntry {
  readonly id: string
  readonly title: string
  readonly pages: readonly ConditionedPage[]
  readonly requirements: readonly ConditionedRequirement[]
  readonly proofs: readonly ConditionedProof[]
  readonly eligibility: Eligibility
}

/** The audit of every code-owned conditioned element at `asOf`. */
export function auditConditionedElements(
  asOf: IsoDate = currentIsoDate()
): readonly ConditionedAuditEntry[] {
  return CONDITIONED_ELEMENTS.map((element) => ({
    id: element.id,
    title: element.title,
    pages: element.pages,
    requirements: element.requirements,
    proofs: element.proofs,
    eligibility: evaluateEligibility({
      requirements: element.requirements,
      proofs: element.proofs,
      asOf,
    }),
  }))
}

/* ------------------------------------------------------------------------- *
 * Channel gates — F-113 careers mailbox and F-211 CNDP receipt
 * ------------------------------------------------------------------------- */

/**
 * The closed F-113 channel: the one "closed" value in the code. The CMS
 * provider and the fixture fallback import it instead of writing their own
 * copy, so opening the mailbox is a single declaration. Frozen so a consumer
 * cannot open it by mutation.
 */
export const CAREERS_CHANNEL_CLOSED: CareersChannel = Object.freeze({
  recruitmentMailboxLive: false,
})

/**
 * F-113 requirements (forms doc §4.4, registre des faits §2.3/§3).
 *
 * The channel is not a registry element: its evidence is the seam's
 * `CareersChannel` record, not a Preuve list, so the adapter derives the same
 * `Eligibility` from the record's fields. The labels are the ones the dashboard
 * shows as missing, and every requirement names its register entry.
 */
const CAREERS_MAILBOX_REQUIREMENT: ConditionedRequirement = {
  id: "f113-mailbox-live",
  label: "Boîte recrutement@hay2010.ma ouverte (F-113)",
  registerReference: "Registre des faits §2.3",
}

const CAREERS_AUTHORIZATION_REQUIREMENT: ConditionedRequirement = {
  id: "f113-cndp-authorization",
  label: "Autorisation CNDP F-113 (numéro et date)",
  registerReference: "Registre des faits §3",
}

/** F-211 receipt requirement (forms doc §3.11, registre des faits §3). */
const CNDP_RECEIPT_REQUIREMENT: ConditionedRequirement = {
  id: "f211-cndp-receipt",
  label: "Reçu CNDP F-211 (numéro et date)",
  registerReference: "Registre des faits §3",
}

/**
 * Build the ineligible decision for an adapter that reads its requirements
 * from record fields rather than from a Preuve list. The French refusal
 * sentence comes from the module's one vocabulary, so every gate reads the
 * same and the dashboard can render any of them unchanged.
 */
function ineligible(missing: readonly ConditionedRequirement[]): Eligibility {
  return {
    eligible: false,
    missing,
    expired: [],
    reason: refusalReason(missing, []),
  }
}

/**
 * F-113 adapter: the careers mailbox is eligible only when the channel is live
 * **and** the CNDP authorization carries a non-blank number and date. A live
 * mailbox without its reference fails closed (forms doc §4.9), and the closed
 * channel reports both requirements missing.
 */
export function careersChannelEligibility(
  channel: CareersChannel
): Eligibility {
  const missing: ConditionedRequirement[] = []

  if (!channel.recruitmentMailboxLive) {
    missing.push(CAREERS_MAILBOX_REQUIREMENT)
  }

  const authorization = channel.authorization
  if (
    !authorization ||
    authorization.number.trim() === "" ||
    authorization.date.trim() === ""
  ) {
    missing.push(CAREERS_AUTHORIZATION_REQUIREMENT)
  }

  if (missing.length > 0) return ineligible(missing)
  return { eligible: true, expiresAt: null }
}

/**
 * F-211 adapter: the contact notice may publish a CNDP reference only when the
 * receipt carries both a non-blank number and a non-blank date after trim.
 * `null` and `{ number: "", date: "" }` are ineligible, so the « n° du . »
 * path can never render.
 */
export function cndpReceiptEligibility(
  receipt: { readonly number: string; readonly date: string } | null
): Eligibility {
  if (receipt && receipt.number.trim() !== "" && receipt.date.trim() !== "") {
    return { eligible: true, expiresAt: null }
  }
  return ineligible([CNDP_RECEIPT_REQUIREMENT])
}

/**
 * F-211 render adapter: the receipt the contact notice may print, or `null`.
 *
 * The page renders from this value and never from `CONTACT_CNDP_REFERENCE`
 * itself, so the old truthiness test cannot return through an alias: an
 * ineligible receipt (`null`, an empty object, a blank field) yields `null`,
 * and only a complete receipt yields the number and date to print.
 */
export function eligibleCndpReceipt(
  receipt: { readonly number: string; readonly date: string } | null
): { number: string; date: string } | null {
  if (receipt === null) return null
  return cndpReceiptEligibility(receipt).eligible ? receipt : null
}
