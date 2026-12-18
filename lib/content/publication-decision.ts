/**
 * The Publication decision — one pure module owns "may this content appear
 * publicly now, and why not?" (ADR-0008, #164).
 *
 * Inputs are a semantic subject (a rubrique key, never a URL), the family
 * policy, an optional publication-state snapshot and an optional explicit date.
 * The module does no I/O: it imports neither Next.js, Payload, React, the
 * content seam nor a content adapter. Content adapters supply state facts and
 * documents; this module evaluates them against the policy declarations that
 * live here.
 *
 * A full evaluation (state supplied) returns `public`, or `not-public` with
 * every unmet condition as a blocker in the stable order code-owned gate →
 * Published revision → required page document → record-specific conditions.
 * A rules-only evaluation (no state) returns `not-public` when a code-owned
 * rule already closes the subject, `state-required` when no rule closes it but
 * a state condition still applies, and never guesses `public` or `not-public`
 * from missing state.
 *
 * The production policy is the fixed default for production consumers. Only the
 * fixture adapter supplies a test-only scenario policy (built below), so a
 * fixture scenario can simulate a later phase without weakening a production
 * gate: no production caller passes a policy to the seam.
 */
import type { RubriqueKey, Tier } from "./types"
import { RUBRIQUE_REGISTRY, type RubriqueEntry } from "../site/rubrique-registry"

/**
 * The content families the decision covers. Rubriques and Pages utilitaires
 * (#166) and Réalisations (#168) have their policy declarations below; the
 * later tickets add their own family declarations without changing this
 * evaluator.
 */
export type PublicationFamily =
  | "rubrique"
  | "domaine"
  | "realisation"
  | "actualite"
  | "offre-emploi"

/** A rubrique or Page utilitaire named by its semantic must resolve to its key. */
export interface RubriqueSubject {
  readonly family: "rubrique"
  readonly key: RubriqueKey
}

/** A Réalisation (case study) named by its semantic slug — never a URL. */
export interface RealisationSubject {
  readonly family: "realisation"
  readonly slug: string
}

/** The semantic identity handed to the decision. Never a URL or query string. */
export type PublicationSubject = RubriqueSubject | RealisationSubject

/**
 * The publication state a content adapter observed for one subject.
 *
 * - `hasPublishedRevision`: the CMS holds the stored **Published revision**
 *   (never a newer draft), or the content is code-owned;
 * - `hasRequiredPageDocument`: the required page document exists in the
 *   content source;
 * - `hasPublishedFamilyMember`: the Réalisation family has at least one
 *   published member (a completed Réalisation or an ongoing Chantier en
 *   cours). It is a family fact of the snapshot, so every Réalisation subject
 *   shares it. A supplied snapshot without it fails closed for the family rule.
 */
export interface PublicationStateSnapshot {
  readonly hasPublishedRevision: boolean
  readonly hasRequiredPageDocument: boolean
  readonly hasPublishedFamilyMember?: boolean
}

/** Whether a blocker comes from a code-owned rule or from publication state. */
export type BlockerSource = "code" | "state"

/** One unmet condition. `code` is the stable contract; `message` is staff-facing. */
export interface PublicationBlocker {
  readonly code: string
  readonly message: string
  readonly source: BlockerSource
}

/** The result of the Publication decision. */
export type PublicationDecision =
  | { readonly status: "public" }
  | { readonly status: "not-public"; readonly blockers: readonly PublicationBlocker[] }
  | { readonly status: "state-required" }

/**
 * The ordered bands of a full evaluation. The evaluator sorts conditions by
 * this band before reading them; within a band the declaration order applies.
 */
export type PublicationConditionKind = "code" | "revision" | "document" | "record"

const CONDITION_ORDER: Readonly<Record<PublicationConditionKind, number>> = {
  code: 0,
  revision: 1,
  document: 2,
  record: 3,
}

/**
 * One condition of a family policy: its stable blocker code, its kind (which
 * fixes its blocker position), its admin-facing message, and the predicate
 * the evaluator asks. A code-owned condition must answer without state; a
 * state condition reads the supplied snapshot.
 */
export interface PublicationCondition {
  readonly code: string
  readonly kind: PublicationConditionKind
  /** Admin-facing wording; never rendered in a public response or header. */
  readonly message: string | ((subject: PublicationSubject) => string)
  /** The condition applies to this subject? Omitted = every subject. */
  readonly applies?: (subject: PublicationSubject) => boolean
  readonly isMet: (
    subject: PublicationSubject,
    state: PublicationStateSnapshot | undefined,
    asOf: Date | undefined
  ) => boolean
}

/** One family's complete publication policy declaration. */
export interface PublicationPolicy {
  readonly family: PublicationFamily
  readonly conditions: readonly PublicationCondition[]
}

/** Everything the pure evaluator takes. */
export interface PublicationInput {
  readonly subject: PublicationSubject
  readonly policy: PublicationPolicy
  /** Omitted = rules-only evaluation. */
  readonly state?: PublicationStateSnapshot
  /** Explicit evaluation date for time-based rules; production defaults to now. */
  readonly asOf?: Date
}

const RUBRIQUE_BY_KEY: ReadonlyMap<RubriqueKey, RubriqueEntry> = new Map(
  RUBRIQUE_REGISTRY.map((entry) => [entry.key, entry] as const)
)

/** The registry entry of a semantic subject; an unknown key is a caller error. */
function rubriqueEntry(key: RubriqueKey): RubriqueEntry {
  const entry = RUBRIQUE_BY_KEY.get(key)
  if (!entry) throw new Error(`Unknown rubrique key "${String(key)}" in publication decision.`)
  return entry
}

/** The rubrique key of a subject; another family reaching this helper is a caller error. */
function rubriqueKeyOf(subject: PublicationSubject): RubriqueKey {
  if (subject.family !== "rubrique") {
    throw new Error("A rubrique condition received a non-rubrique subject.")
  }
  return subject.key
}

/**
 * The code-owned utility rule: these two Pages utilitaires carry approved
 * code-owned content and have no CMS document to publish (content model §3).
 * Every other rubrique, Carrières included, is CMS-backed.
 */
export const CODE_OWNED_UTILITY_KEYS: readonly RubriqueKey[] = [
  "mentions-legales",
  "politique-de-confidentialite",
]

/** Build the semantic subject of a rubrique key — the only shape the decision accepts. */
export function rubriqueSubject(key: RubriqueKey): RubriqueSubject {
  return { family: "rubrique", key }
}

/**
 * Build the semantic subject of a Réalisation slug. A slug is a content
 * identity, not a URL: an empty value or one carrying a URL delimiter is a
 * caller error, never a subject.
 */
export function realisationSubject(slug: string): RealisationSubject {
  assertRealisationSlug(slug)
  return { family: "realisation", slug }
}

function assertRealisationSlug(slug: string): void {
  if (slug.trim() === "" || slug !== slug.trim() || /[/?#\s]/.test(slug)) {
    throw new Error(
      `"${slug}" is not a Réalisation slug: the subject is a semantic identity, not a URL.`
    )
  }
}

/** True when the rubrique is one of the code-owned legal utility pages. */
export function isCodeOwnedUtility(key: RubriqueKey): boolean {
  return CODE_OWNED_UTILITY_KEYS.includes(key)
}

/**
 * Stable blocker codes for the rubrique family. They are the contract; the
 * admin-facing wording may change without changing a code.
 */
export const RUBRIQUE_BLOCKER_CODES = {
  tierClosed: "rubrique.tier-closed",
  scenarioClosed: "rubrique.scenario-closed",
  publishedRevisionMissing: "rubrique.published-revision-missing",
  pageDocumentMissing: "rubrique.page-document-missing",
} as const

/** The code-owned reasons the admin sees for a tier-closed rubrique. */
const TIER_CLOSED_MESSAGES: Readonly<Partial<Record<RubriqueKey, string>>> = {
  "moyens-et-competences":
    "Palier P2 — inventaire matériel, photographique et RH de l’owner requis (CDC §11).",
  "references-et-partenaires":
    "Palier P2 — autorisations clients, partenaires et certifications requises (CDC §11).",
  actualites:
    "Palier P3 — au moins une actualité approuvée requise ; `actualitesLive` est false (code-owned).",
}

const TIER_CLOSED_FALLBACK =
  "Palier fermé (barrière code-owned) : l’admin ne peut pas ouvrir cette page."

function tierClosedMessage(subject: PublicationSubject): string {
  return TIER_CLOSED_MESSAGES[rubriqueKeyOf(subject)] ?? TIER_CLOSED_FALLBACK
}

function revisionMissingMessage(subject: PublicationSubject): string {
  const label = rubriqueEntry(rubriqueKeyOf(subject)).adminLabel
  return (
    `Page non publiée dans le CMS (${label}). Publiez-la depuis sa fiche pour la ` +
    "rendre visible ; la dépublication la retire sans la supprimer."
  )
}

function pageDocumentMissingMessage(subject: PublicationSubject): string {
  const label = rubriqueEntry(rubriqueKeyOf(subject)).adminLabel
  return `Le document de page requis pour « ${label} » est absent : cette page ne peut pas être publique.`
}

const TIER_CONDITION: PublicationCondition = {
  code: RUBRIQUE_BLOCKER_CODES.tierClosed,
  kind: "code",
  message: tierClosedMessage,
  isMet: (subject) => rubriqueEntry(rubriqueKeyOf(subject)).tier === ("P1" satisfies Tier),
}

const PUBLISHED_REVISION_CONDITION: PublicationCondition = {
  code: RUBRIQUE_BLOCKER_CODES.publishedRevisionMissing,
  kind: "revision",
  message: revisionMissingMessage,
  // The utility rule: legal pages are code-owned and have no CMS revision to
  // publish. Carrières and the CMS-backed rubriques need a Published revision.
  applies: (subject) => !isCodeOwnedUtility(rubriqueKeyOf(subject)),
  isMet: (_subject, state) => state?.hasPublishedRevision === true,
}

const PAGE_DOCUMENT_CONDITION: PublicationCondition = {
  code: RUBRIQUE_BLOCKER_CODES.pageDocumentMissing,
  kind: "document",
  message: pageDocumentMissingMessage,
  isMet: (_subject, state) => state?.hasRequiredPageDocument === true,
}

/**
 * The state-owned conditions every rubrique policy shares: the stored
 * Published revision (except the code-owned legal utilities) and the required
 * page document. Record conditions for later families follow these in kind.
 */
const RUBRIQUE_STATE_CONDITIONS: readonly PublicationCondition[] = [
  PUBLISHED_REVISION_CONDITION,
  PAGE_DOCUMENT_CONDITION,
]

/**
 * The production rubrique policy — the fixed default. It is the only policy
 * production consumers ever see (through the content seam's active-policy
 * helper); a caller cannot pass another one.
 */
export const PRODUCTION_RUBRIQUE_PUBLICATION_POLICY: PublicationPolicy = {
  family: "rubrique",
  conditions: [TIER_CONDITION, ...RUBRIQUE_STATE_CONDITIONS],
}

/** A scenario's gate for one rubrique: may the test corpus show it at all? */
export interface ScenarioRubriqueGate {
  readonly open: boolean
  /** Test-only admin wording; defaults to a generic phrase when omitted. */
  readonly message?: string
}

function scenarioClosedMessage(
  subject: PublicationSubject,
  gates: Readonly<Partial<Record<RubriqueKey, ScenarioRubriqueGate>>>
): string {
  const key = rubriqueKeyOf(subject)
  const message = gates[key]?.message?.trim()
  if (message) return message
  return `La politique du scénario de test ferme la rubrique « ${rubriqueEntry(key).adminLabel} ».`
}

/**
 * Test-only scenario policy, supplied by the fixture adapter and nobody else.
 *
 * The fixture scenario is a gate map: it is the scenario's *policy* input, not
 * a production rule. A closed scenario entry becomes one code rule with the
 * stable `rubrique.scenario-closed` code (the scenario's test-only reason is
 * its message); the shared state conditions stay unchanged, so a rubrique the
 * scenario allows still needs its Published revision and page document from
 * the state snapshot. No production consumer can build or pass this policy.
 */
export function scenarioRubriquePublicationPolicy(
  gates: Readonly<Partial<Record<RubriqueKey, ScenarioRubriqueGate>>>
): PublicationPolicy {
  return {
    family: "rubrique",
    conditions: [
      {
        code: RUBRIQUE_BLOCKER_CODES.scenarioClosed,
        kind: "code",
        message: (subject) => scenarioClosedMessage(subject, gates),
        isMet: (subject) => gates[rubriqueKeyOf(subject)]?.open === true,
      },
      ...RUBRIQUE_STATE_CONDITIONS,
    ],
  }
}

/**
 * Stable blocker codes for the Réalisation family. They are the contract; the
 * admin-facing wording may change without changing a code.
 */
export const REALISATION_BLOCKER_CODES = {
  scenarioClosed: "realisation.scenario-closed",
  publishedRevisionMissing: "realisation.published-revision-missing",
  pageDocumentMissing: "realisation.page-document-missing",
  familyClosed: "realisation.family-closed",
} as const

function realisationSlugOf(subject: PublicationSubject): string {
  if (subject.family !== "realisation") {
    throw new Error("A Réalisation condition received a non-Réalisation subject.")
  }
  return subject.slug
}

function realisationRevisionMissingMessage(subject: PublicationSubject): string {
  return (
    `Réalisation non publiée dans le CMS (« ${realisationSlugOf(subject)} ») : elle n’a pas de ` +
    "révision publiée. Publiez-la pour la rendre visible ; une version brouillon ne la remplace jamais."
  )
}

function realisationPageDocumentMissingMessage(
  subject: PublicationSubject
): string {
  return (
    `Le document de la réalisation « ${realisationSlugOf(subject)} » est absent : ` +
    "cette fiche ne peut pas être publique."
  )
}

const REALISATION_FAMILY_CLOSED_MESSAGE =
  "La famille des fiches Réalisation est fermée : aucune Réalisation publiée n’existe encore. " +
  "La première Réalisation publiée ouvre la famille des fiches."

const REALISATION_REVISION_CONDITION: PublicationCondition = {
  code: REALISATION_BLOCKER_CODES.publishedRevisionMissing,
  kind: "revision",
  message: realisationRevisionMissingMessage,
  isMet: (_subject, state) => state?.hasPublishedRevision === true,
}

const REALISATION_PAGE_DOCUMENT_CONDITION: PublicationCondition = {
  code: REALISATION_BLOCKER_CODES.pageDocumentMissing,
  kind: "document",
  message: realisationPageDocumentMissingMessage,
  isMet: (_subject, state) => state?.hasRequiredPageDocument === true,
}

/**
 * The family rule: the detail family is open when at least one published
 * Réalisation (completed, or an ongoing Chantier en cours) exists. It is a
 * boolean record condition — there is no project-count threshold, and one
 * published member is enough. It sorts after the Published revision and the
 * required page document (ADR-0008 blocker order).
 */
const REALISATION_FAMILY_CONDITION: PublicationCondition = {
  code: REALISATION_BLOCKER_CODES.familyClosed,
  kind: "record",
  message: REALISATION_FAMILY_CLOSED_MESSAGE,
  isMet: (_subject, state) => state?.hasPublishedFamilyMember === true,
}

const REALISATION_STATE_CONDITIONS: readonly PublicationCondition[] = [
  REALISATION_REVISION_CONDITION,
  REALISATION_PAGE_DOCUMENT_CONDITION,
  REALISATION_FAMILY_CONDITION,
]

/**
 * The production Réalisation policy — the fixed default. It has no code-owned
 * gate: the stored Published revision, the required page document and the
 * first-published-Réalisation family rule are the whole decision.
 */
export const PRODUCTION_REALISATION_PUBLICATION_POLICY: PublicationPolicy = {
  family: "realisation",
  conditions: REALISATION_STATE_CONDITIONS,
}

/** A scenario's gate for one Réalisation slug: may the test corpus show it? */
export interface ScenarioRealisationGate {
  readonly open: boolean
  /** Test-only admin wording; defaults to a generic phrase when omitted. */
  readonly message?: string
}

/**
 * Test-only scenario policy for Réalisations, supplied by the fixture adapter
 * and nobody else. The scenario gate map is policy, not production state: an
 * unpublished scenario slug becomes one code rule with the stable
 * `realisation.scenario-closed` code. An empty gate map closes the whole detail
 * family from rules alone, so the database-free proxy can still serve the
 * branded 404 while no scenario member is published. The shared state
 * conditions stay unchanged: a scenario-open Réalisation still needs its
 * Published revision, its required page document and a published family member.
 */
export function scenarioRealisationPublicationPolicy(
  gates: Readonly<Partial<Record<string, ScenarioRealisationGate>>>
): PublicationPolicy {
  return {
    family: "realisation",
    conditions: [
      {
        code: REALISATION_BLOCKER_CODES.scenarioClosed,
        kind: "code",
        message: (subject) => {
          const message = gates[realisationSlugOf(subject)]?.message?.trim()
          if (message) return message
          return `La politique du scénario de test ferme la réalisation « ${realisationSlugOf(subject)} ».`
        },
        isMet: (subject) => gates[realisationSlugOf(subject)]?.open === true,
      },
      ...REALISATION_STATE_CONDITIONS,
    ],
  }
}

function messageOf(
  condition: PublicationCondition,
  subject: PublicationSubject
): string {
  return typeof condition.message === "function"
    ? condition.message(subject)
    : condition.message
}

/**
 * Evaluate the Publication decision. With a state snapshot this is the full
 * evaluation (public, or not public with every unmet blocker); without one it
 * is the rules-only evaluation (not public when a code rule closes, otherwise
 * state required). The evaluator never reads a clock: time-based conditions
 * receive the explicit `asOf` (or undefined, in which case they default to
 * now) and only those conditions may use it.
 */
export function evaluatePublication(input: PublicationInput): PublicationDecision {
  const { subject, policy, state, asOf } = input

  if (policy.family !== subject.family) {
    throw new Error(
      `The ${policy.family} publication policy cannot evaluate a ${subject.family} subject.`
    )
  }
  // An unknown key is not a decision: the route layer only maps registry keys
  // to a subject. Failing loudly keeps an invalid caller from being "closed".
  if (subject.family === "rubrique") rubriqueEntry(subject.key)
  if (subject.family === "realisation") assertRealisationSlug(subject.slug)

  const ordered = policy.conditions
    .map((condition, index) => ({ condition, index }))
    .sort(
      (left, right) =>
        CONDITION_ORDER[left.condition.kind] - CONDITION_ORDER[right.condition.kind] ||
        left.index - right.index
    )

  const blockers: PublicationBlocker[] = []
  let stateRequired = false

  for (const { condition } of ordered) {
    if (condition.applies && !condition.applies(subject)) continue

    if (condition.kind === "code") {
      if (!condition.isMet(subject, state, asOf)) {
        blockers.push({
          code: condition.code,
          message: messageOf(condition, subject),
          source: "code",
        })
      }
      continue
    }

    if (state === undefined) {
      // A state condition exists and the rules did not close the subject yet:
      // only the state-aware evaluation may answer public or not public.
      stateRequired = true
      continue
    }

    if (!condition.isMet(subject, state, asOf)) {
      blockers.push({
        code: condition.code,
        message: messageOf(condition, subject),
        source: "state",
      })
    }
  }

  if (blockers.length > 0) return { status: "not-public", blockers }
  if (stateRequired) return { status: "state-required" }
  return { status: "public" }
}
