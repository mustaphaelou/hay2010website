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
import type { DomainSlug, RubriqueKey, Tier } from "./types"
import { DOMAINE_KEYS, type DomaineEntry } from "../site/domaine-registry"
import { RUBRIQUE_REGISTRY, type RubriqueEntry } from "../site/rubrique-registry"

/**
 * The content families the decision covers. Rubriques and Pages utilitaires
 * (#166), Domaines d'activité (#167), Réalisations (#168) and offres d'emploi
 * / Actualités (#169) have their policy declarations below. Adding a family is
 * a new policy declaration; it does not change this evaluator.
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

/** An Actualité named by its slug — never a URL or query string. */
export interface ActualiteSubject {
  readonly family: "actualite"
  readonly slug: string
}

/** An offre d'emploi named by its slug — never a URL or query string. */
export interface OffreEmploiSubject {
  readonly family: "offre-emploi"
  readonly slug: string
}

/** A Domaine d'activité named by its semantic slug, never by a URL. */
export interface DomaineSubject {
  readonly family: "domaine"
  readonly slug: DomainSlug
}

/** The semantic identity handed to the decision. Never a URL or query string. */
export type PublicationSubject =
  | RubriqueSubject
  | RealisationSubject
  | DomaineSubject
  | ActualiteSubject
  | OffreEmploiSubject

/**
 * The publication state a content adapter observed for one subject.
 *
 * - `hasPublishedRevision`: the CMS holds the stored **Published revision**
 *   (never a newer draft), or the content is code-owned;
 * - `hasRequiredPageDocument`: the required page document exists in the
 *   content source (rubriques and Pages utilitaires);
 * - `hasPublishedFamilyMember`: the Réalisation family has at least one
 *   published member (a completed Réalisation or an ongoing Chantier en
 *   cours). It is a family fact of the snapshot, so every Réalisation subject
 *   shares it. A supplied snapshot without it cannot prove the family rule and
 *   yields state-required (see below);
 * - `hasRequiredContent`: the Actualité carries its required content;
 * - `openingStatus` / `closingAt`: the offre d'emploi record conditions. The
 *   closing date is an ISO day (`YYYY-MM-DD`), valid through 23:59:59Z of that
 *   day, exactly as the former provider check read it. An absent `closingAt`
 *   means there is no closing date (the condition is met).
 *
 * Every fact is optional: a partial snapshot may omit a fact. When an
 * applicable state condition needs a fact the snapshot does not carry, that
 * condition is unproven — never an unmet blocker. The evaluation returns
 * state-required unless another supplied input proves a blocker.
 */
export interface PublicationStateSnapshot {
  readonly hasPublishedRevision?: boolean
  readonly hasRequiredPageDocument?: boolean
  readonly hasPublishedFamilyMember?: boolean
  readonly hasRequiredContent?: boolean
  readonly openingStatus?: "open" | "closed"
  readonly closingAt?: string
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
  ) => boolean | undefined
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

const DOMAINE_BY_SLUG: ReadonlyMap<string, DomaineEntry> = new Map(
  DOMAINE_KEYS.map((entry) => [entry.slug, entry] as const)
)

/** The registry entry of a semantic subject; an unknown key is a caller error. */
function rubriqueEntry(key: RubriqueKey): RubriqueEntry {
  const entry = RUBRIQUE_BY_KEY.get(key)
  if (!entry) throw new Error(`Unknown rubrique key "${String(key)}" in publication decision.`)
  return entry
}

/** The semantic key of a rubrique subject; a rubrique-only rule never sees another family. */
function rubriqueKeyOf(subject: PublicationSubject): RubriqueKey {
  if (subject.family !== "rubrique") {
    throw new Error(
      `A rubrique publication condition cannot evaluate a ${subject.family} subject.`
    )
  }
  return subject.key
}

/** The registry entry of a Domaine slug; an unknown slug is a caller error. */
function domaineEntry(slug: DomainSlug): DomaineEntry {
  const entry = DOMAINE_BY_SLUG.get(slug)
  if (!entry) throw new Error(`Unknown domaine slug "${String(slug)}" in publication decision.`)
  return entry
}

/** Narrow a shared evaluator subject to the Domaine family. */
function domaineSlugOf(subject: PublicationSubject): DomainSlug {
  if (subject.family !== "domaine") {
    throw new Error("A domaine condition received a non-domaine subject.")
  }
  return subject.slug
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

/** Build the semantic subject of a Domaine slug — never a URL. */
export function domaineSubject(slug: DomainSlug): DomaineSubject {
  return { family: "domaine", slug }
}

/** Build the semantic subject of an Actualité (by slug, never a URL). */
export function actualiteSubject(slug: string): ActualiteSubject {
  return { family: "actualite", slug }
}

/** Build the semantic subject of an offre d'emploi (by slug, never a URL). */
export function offreEmploiSubject(slug: string): OffreEmploiSubject {
  return { family: "offre-emploi", slug }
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
    "Palier P3 — au moins une actualité approuvée requise ; barrière code-owned des Actualités (fermée au lancement).",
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
  isMet: (subject) =>
    rubriqueEntry(rubriqueKeyOf(subject)).tier === ("P1" satisfies Tier),
}

const PUBLISHED_REVISION_CONDITION: PublicationCondition = {
  code: RUBRIQUE_BLOCKER_CODES.publishedRevisionMissing,
  kind: "revision",
  message: revisionMissingMessage,
  // The utility rule: legal pages are code-owned and have no CMS revision to
  // publish. Carrières and the CMS-backed rubriques need a Published revision.
  applies: (subject) => !isCodeOwnedUtility(rubriqueKeyOf(subject)),
  isMet: (_subject, state) => state?.hasPublishedRevision,
}

const PAGE_DOCUMENT_CONDITION: PublicationCondition = {
  code: RUBRIQUE_BLOCKER_CODES.pageDocumentMissing,
  kind: "document",
  message: pageDocumentMissingMessage,
  isMet: (_subject, state) => state?.hasRequiredPageDocument,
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

/** A scenario's gate for one subject or family: may the test corpus show it at all? */
export interface ScenarioGate {
  readonly open: boolean
  /** Test-only admin wording; defaults to a generic phrase when omitted. */
  readonly message?: string
}

/** A scenario's gate for one rubrique. */
export type ScenarioRubriqueGate = ScenarioGate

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
  isMet: (_subject, state) => state?.hasPublishedRevision,
}

const REALISATION_PAGE_DOCUMENT_CONDITION: PublicationCondition = {
  code: REALISATION_BLOCKER_CODES.pageDocumentMissing,
  kind: "document",
  message: realisationPageDocumentMissingMessage,
  isMet: (_subject, state) => state?.hasRequiredPageDocument,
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
  isMet: (_subject, state) => state?.hasPublishedFamilyMember,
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
export type ScenarioRealisationGate = ScenarioGate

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

/* ------------------------------------------------------------------------- *
 * Offres d'emploi (#169)
 * ------------------------------------------------------------------------- */

/** Stable blocker codes for the offre d'emploi family. */
export const OFFRE_EMPLOI_BLOCKER_CODES = {
  scenarioClosed: "offre-emploi.scenario-closed",
  publishedRevisionMissing: "offre-emploi.published-revision-missing",
  openingClosed: "offre-emploi.opening-closed",
  closingDatePassed: "offre-emploi.closing-date-passed",
} as const

/** The semantic slug of an offre d'emploi subject; job rules never see another family. */
function offreEmploiSlugOf(subject: PublicationSubject): string {
  if (subject.family !== "offre-emploi") {
    throw new Error(
      `An offre d'emploi publication condition cannot evaluate a ${subject.family} subject.`
    )
  }
  return subject.slug
}

/**
 * Whether the closing date still admits the opening.
 *
 * A record without `closingAt` has no closing condition. A closing day
 * (`YYYY-MM-DD`) stays valid through 23:59:59Z of that day — the behavior the
 * former provider check encoded (`closingAt + "T23:59:59Z"` with `>=`). The
 * explicit date comes from the caller: this module never reads a clock. An
 * invalid date fails closed, exactly like the former check.
 */
function closingDateMet(
  state: PublicationStateSnapshot | undefined,
  asOf: Date | undefined
): boolean {
  if (!state?.closingAt) return true
  if (!asOf) {
    throw new Error(
      "The offre d'emploi closing-date condition requires an explicit asOf date."
    )
  }
  const closing = Date.parse(`${state.closingAt.slice(0, 10)}T23:59:59Z`)
  return Number.isFinite(closing) && closing >= asOf.getTime()
}

const OFFRE_EMPLOI_PUBLISHED_REVISION_CONDITION: PublicationCondition = {
  code: OFFRE_EMPLOI_BLOCKER_CODES.publishedRevisionMissing,
  kind: "revision",
  message:
    "Offre d’emploi non publiée dans le CMS : publiez sa fiche pour la rendre visible sur Carrières.",
  isMet: (_subject, state) => state?.hasPublishedRevision,
}

const OFFRE_EMPLOI_OPENING_CONDITION: PublicationCondition = {
  code: OFFRE_EMPLOI_BLOCKER_CODES.openingClosed,
  kind: "record",
  message:
    "L’offre d’emploi est fermée (openingStatus n’est pas « open ») : elle n’apparaît plus sur Carrières.",
  isMet: (_subject, state) =>
    state?.openingStatus === undefined ? undefined : state.openingStatus === "open",
}

const OFFRE_EMPLOI_CLOSING_DATE_CONDITION: PublicationCondition = {
  code: OFFRE_EMPLOI_BLOCKER_CODES.closingDatePassed,
  kind: "record",
  message:
    "La date de clôture de l’offre d’emploi est dépassée (ou invalide) : elle n’apparaît plus sur Carrières.",
  isMet: (_subject, state, asOf) => closingDateMet(state, asOf),
}

/**
 * The state-owned offre d'emploi conditions, in stable order: the stored
 * Published revision, the opening state, then the closing date. There is no
 * page-document condition: an offre is rendered inline on Carrières and has no
 * detail route (forms doc §4.8).
 */
const OFFRE_EMPLOI_STATE_CONDITIONS: readonly PublicationCondition[] = [
  OFFRE_EMPLOI_PUBLISHED_REVISION_CONDITION,
  OFFRE_EMPLOI_OPENING_CONDITION,
  OFFRE_EMPLOI_CLOSING_DATE_CONDITION,
]

/**
 * The production offre d'emploi policy — the fixed default. Only the fixture
 * adapter supplies a scenario policy on top of the same state conditions.
 */
export const PRODUCTION_OFFRE_EMPLOI_PUBLICATION_POLICY: PublicationPolicy = {
  family: "offre-emploi",
  conditions: [...OFFRE_EMPLOI_STATE_CONDITIONS],
}

/**
 * Test-only scenario policy for offres d'emploi, supplied by the fixture
 * adapter and nobody else. A scenario gate is a code-owned test rule: a closed
 * entry is not public from rules alone, while an open entry still needs its
 * Published revision, opening state and closing date from the state snapshot.
 */
export function scenarioOffreEmploiPublicationPolicy(
  gates: Readonly<Record<string, ScenarioGate>>
): PublicationPolicy {
  return {
    family: "offre-emploi",
    conditions: [
      {
        code: OFFRE_EMPLOI_BLOCKER_CODES.scenarioClosed,
        kind: "code",
        message: (subject) => {
          const slug = offreEmploiSlugOf(subject)
          return (
            gates[slug]?.message?.trim() ||
            `La politique du scénario de test ferme l’offre d’emploi « ${slug} ».`
          )
        },
        isMet: (subject) => gates[offreEmploiSlugOf(subject)]?.open === true,
      },
      ...OFFRE_EMPLOI_STATE_CONDITIONS,
    ],
  }
}

/* ------------------------------------------------------------------------- *
 * Actualités (#169)
 * ------------------------------------------------------------------------- */

/**
 * The code-owned Actualités family gate. It is false at launch (Phase 3):
 * no admin action can open it, and only a fixture scenario policy may
 * simulate the later phase.
 */
export const ACTUALITES_LIVE = false

/** Stable blocker codes for the Actualité family. */
export const ACTUALITE_BLOCKER_CODES = {
  scenarioClosed: "actualite.scenario-closed",
  familyClosed: "actualite.family-closed",
  publishedRevisionMissing: "actualite.published-revision-missing",
  requiredContentMissing: "actualite.content-missing",
} as const

const ACTUALITE_FAMILY_CLOSED_MESSAGE =
  "Palier P3 — barrière code-owned des Actualités (fermée au lancement) : l’admin ne peut pas ouvrir cette famille."

/** The semantic slug of an Actualité subject; Actualité rules never see another family. */
function actualiteSlugOf(subject: PublicationSubject): string {
  if (subject.family !== "actualite") {
    throw new Error(
      `An Actualité publication condition cannot evaluate a ${subject.family} subject.`
    )
  }
  return subject.slug
}

const ACTUALITE_FAMILY_CONDITION: PublicationCondition = {
  code: ACTUALITE_BLOCKER_CODES.familyClosed,
  kind: "code",
  message: ACTUALITE_FAMILY_CLOSED_MESSAGE,
  isMet: () => ACTUALITES_LIVE,
}

const ACTUALITE_PUBLISHED_REVISION_CONDITION: PublicationCondition = {
  code: ACTUALITE_BLOCKER_CODES.publishedRevisionMissing,
  kind: "revision",
  message: (subject) =>
    `Actualité « ${actualiteSlugOf(subject)} » non publiée dans le CMS : publiez sa fiche pour la rendre visible.`,
  isMet: (_subject, state) => state?.hasPublishedRevision,
}

const ACTUALITE_REQUIRED_CONTENT_CONDITION: PublicationCondition = {
  code: ACTUALITE_BLOCKER_CODES.requiredContentMissing,
  kind: "document",
  message: (subject) =>
    `L’actualité « ${actualiteSlugOf(subject)} » est dépourvue du contenu requis : elle ne peut pas être publique.`,
  isMet: (_subject, state) => state?.hasRequiredContent,
}

/** The state-owned Actualité conditions: Published revision, then required content. */
const ACTUALITE_STATE_CONDITIONS: readonly PublicationCondition[] = [
  ACTUALITE_PUBLISHED_REVISION_CONDITION,
  ACTUALITE_REQUIRED_CONTENT_CONDITION,
]

/**
 * The production Actualité policy — the fixed default. The family gate is
 * code-owned and false at launch, so no publication state or admin action can
 * open an Actualité; only the fixture adapter's scenario policy can simulate
 * the later phase.
 */
export const PRODUCTION_ACTUALITE_PUBLICATION_POLICY: PublicationPolicy = {
  family: "actualite",
  conditions: [ACTUALITE_FAMILY_CONDITION, ...ACTUALITE_STATE_CONDITIONS],
}

/**
 * Test-only Actualités family policy, supplied by the fixture adapter and
 * nobody else. The scenario gate replaces the code-owned family rule: it can
 * close the family as a test rule or open it for a later-phase simulation,
 * while the Published-revision and required-content conditions stay shared.
 */
export function scenarioActualitePublicationPolicy(
  gate: ScenarioGate
): PublicationPolicy {
  return {
    family: "actualite",
    conditions: [
      {
        code: ACTUALITE_BLOCKER_CODES.scenarioClosed,
        kind: "code",
        message:
          gate.message?.trim() ||
          "La politique du scénario de test ferme la famille Actualités.",
        isMet: () => gate.open === true,
      },
      ...ACTUALITE_STATE_CONDITIONS,
    ],
  }
}

/* ------------------------------------------------------------------------- *
 * Domaine d'activité policy (#167)
 * ------------------------------------------------------------------------- */

/**
 * Stable blocker codes for the Domaine family. They are the contract; the
 * admin-facing wording may change without changing a code.
 */
export const DOMAINE_BLOCKER_CODES = {
  gateClosed: "domaine.gate-closed",
  scenarioClosed: "domaine.scenario-closed",
  publishedRevisionMissing: "domaine.published-revision-missing",
  pageDocumentMissing: "domaine.page-document-missing",
} as const

/**
 * The code-owned Domaine gate: the two domains whose real scope, catalogue or
 * authorisations are not confirmed stay closed whatever the CMS publishes.
 * The value is the admin-facing reason; it is never rendered publicly. The
 * admin staff view derives its rows from the policy below; there is no second
 * gate map or compatibility view to keep in sync.
 */
export const DOMAINE_GATE_REASONS: Readonly<Record<string, string>> = {
  "energies-renouvelables":
    "Périmètre réel à confirmer par écrit par l’owner (CDC §4.3). Barrière code-owned : le palier solaire ne s’ouvre pas depuis l’admin.",
  "fourniture-equipements":
    "Catalogue et autorisations de distribution et de marque manquants (CDC §4.5). Barrière code-owned : ne s’ouvre pas depuis l’admin.",
}

const DOMAINE_GATE_FALLBACK =
  "Domaine fermé (barrière code-owned) : l’admin ne peut pas ouvrir cette page."

function domaineGateClosedMessage(subject: PublicationSubject): string {
  return DOMAINE_GATE_REASONS[domaineSlugOf(subject)] ?? DOMAINE_GATE_FALLBACK
}

function domaineRevisionMissingMessage(subject: PublicationSubject): string {
  const label = domaineEntry(domaineSlugOf(subject)).label
  return (
    `Domaine non publié dans le CMS (${label}). Publiez-le depuis sa fiche pour le ` +
    "rendre visible ; la dépublication le retire sans le supprimer."
  )
}

function domaineDocumentMissingMessage(subject: PublicationSubject): string {
  const label = domaineEntry(domaineSlugOf(subject)).label
  return `Le document de page requis pour le domaine « ${label} » est absent : cette page ne peut pas être publique.`
}

const DOMAINE_GATE_CONDITION: PublicationCondition = {
  code: DOMAINE_BLOCKER_CODES.gateClosed,
  kind: "code",
  message: domaineGateClosedMessage,
  isMet: (subject) => DOMAINE_GATE_REASONS[domaineSlugOf(subject)] === undefined,
}

const DOMAINE_PUBLISHED_REVISION_CONDITION: PublicationCondition = {
  code: DOMAINE_BLOCKER_CODES.publishedRevisionMissing,
  kind: "revision",
  message: domaineRevisionMissingMessage,
  isMet: (_subject, state) => state?.hasPublishedRevision,
}

const DOMAINE_PAGE_DOCUMENT_CONDITION: PublicationCondition = {
  code: DOMAINE_BLOCKER_CODES.pageDocumentMissing,
  kind: "document",
  message: domaineDocumentMissingMessage,
  isMet: (_subject, state) => state?.hasRequiredPageDocument,
}

/** State-owned Domaine conditions: the stored Published revision, then the page document. */
const DOMAINE_STATE_CONDITIONS: readonly PublicationCondition[] = [
  DOMAINE_PUBLISHED_REVISION_CONDITION,
  DOMAINE_PAGE_DOCUMENT_CONDITION,
]

/**
 * The production Domaine policy — the fixed default. The code-owned gate is
 * evaluated first, then the Published revision and the required page document.
 * No production consumer can pass another policy.
 */
export const PRODUCTION_DOMAINE_PUBLICATION_POLICY: PublicationPolicy = {
  family: "domaine",
  conditions: [DOMAINE_GATE_CONDITION, ...DOMAINE_STATE_CONDITIONS],
}

/** A scenario's gate for one Domaine: may the test corpus show it at all? */
export interface ScenarioDomaineGate {
  readonly open: boolean
  /** Test-only admin wording; defaults to a generic phrase when omitted. */
  readonly message?: string
}

function scenarioDomaineClosedMessage(
  subject: PublicationSubject,
  gates: Readonly<Partial<Record<DomainSlug, ScenarioDomaineGate>>>
): string {
  const slug = domaineSlugOf(subject)
  const message = gates[slug]?.message?.trim()
  if (message) return message
  return `La politique du scénario de test ferme le domaine « ${domaineEntry(slug).label} ».`
}

/**
 * Test-only Domaine scenario policy, supplied by the fixture adapter and
 * nobody else. A scenario's gate map is policy input: it can simulate a later
 * phase (all five Domaine slugs open, including the two code-gated ones) or
 * close a scenario domain. The shared state conditions stay unchanged, so a
 * scenario-open Domaine still needs its Published revision and page document
 * from the state snapshot. No production consumer can build or pass this
 * policy.
 */
export function scenarioDomainePublicationPolicy(
  gates: Readonly<Partial<Record<DomainSlug, ScenarioDomaineGate>>>
): PublicationPolicy {
  return {
    family: "domaine",
    conditions: [
      {
        code: DOMAINE_BLOCKER_CODES.scenarioClosed,
        kind: "code",
        message: (subject) => scenarioDomaineClosedMessage(subject, gates),
        isMet: (subject) => gates[domaineSlugOf(subject)]?.open === true,
      },
      ...DOMAINE_STATE_CONDITIONS,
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
 * state required). The evaluator never reads a clock: a time-based condition
 * receives the caller's explicit `asOf` and throws when it needs the date and
 * none was supplied. The production caller passes the current date; tests
 * always pass one.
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
  else if (subject.family === "domaine") domaineEntry(subject.slug)
  else if (subject.family === "realisation") assertRealisationSlug(subject.slug)
  else if (subject.slug.trim().length === 0) {
    throw new Error(
      `A ${subject.family} publication subject needs a non-empty semantic slug.`
    )
  }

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

    const met = condition.isMet(subject, state, asOf)
    if (met === undefined) {
      // The snapshot omits a fact this condition needs: the condition is not
      // proven unmet, so it may not fabricate a blocker. Another proven input
      // (a code rule or another state fact) may still make the subject not public.
      stateRequired = true
      continue
    }

    if (!met) {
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

/* ------------------------------------------------------------------------- *
 * Staff view of the production policies (#170)
 * ------------------------------------------------------------------------- */

/**
 * One canonical rule row for the read-only staff publication panel. It is
 * derived — never written by the panel — from a production policy condition
 * and the same evaluator/message helper the public decision uses.
 */
export interface PublicationStaffRule {
  readonly family: PublicationFamily
  /** The semantic subject the canonical message was evaluated for. */
  readonly subject: PublicationSubject
  /** The subject's registry label (rubrique/admin, Domaine) or its slug. */
  readonly subjectLabel: string
  /** Stable blocker code the evaluator returns when this condition is unmet. */
  readonly code: string
  readonly source: BlockerSource
  /** Canonical admin-facing wording, copied from the production policy. */
  readonly message: string
}

/**
 * One family's rules split the way the owner must read them: the code-owned
 * blockers a developer has to open, and the publication-state conditions the
 * Administrateur's publish action affects.
 */
export interface PublicationStaffFamilyRules {
  readonly family: PublicationFamily
  readonly codeRules: readonly PublicationStaffRule[]
  readonly stateRules: readonly PublicationStaffRule[]
}

/**
 * The fixed production policies, in the order the staff panel presents them.
 * The dashboard is a static server component: it reads the production policy
 * directly (never the content seam, a provider or a fixture scenario policy).
 */
const STAFF_FAMILY_ORDER: readonly PublicationFamily[] = [
  "rubrique",
  "domaine",
  "realisation",
  "offre-emploi",
  "actualite",
]

const PRODUCTION_POLICIES: Readonly<Record<PublicationFamily, PublicationPolicy>> = {
  rubrique: PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
  domaine: PRODUCTION_DOMAINE_PUBLICATION_POLICY,
  realisation: PRODUCTION_REALISATION_PUBLICATION_POLICY,
  "offre-emploi": PRODUCTION_OFFRE_EMPLOI_PUBLICATION_POLICY,
  actualite: PRODUCTION_ACTUALITE_PUBLICATION_POLICY,
}

function staffSubjectLabel(subject: PublicationSubject): string {
  if (subject.family === "rubrique") return rubriqueEntry(subject.key).adminLabel
  if (subject.family === "domaine") return domaineEntry(subject.slug).label
  return subject.slug
}

/**
 * A representative subject per family for state-condition wording. Rubriques
 * and Domaines use every registry entry; the three slug families have no
 * code-owned registry, so one representative slug renders the policy's own
 * message template. Only the wording is illustrative — the stable codes and
 * message functions are the policy's.
 */
function staffStateSubjects(family: PublicationFamily): readonly PublicationSubject[] {
  switch (family) {
    case "rubrique":
      return RUBRIQUE_REGISTRY.map((entry) => rubriqueSubject(entry.key))
    case "domaine":
      return DOMAINE_KEYS.map((entry) => domaineSubject(entry.slug))
    case "realisation":
      return [realisationSubject("exemple-realisation")]
    case "offre-emploi":
      return [offreEmploiSubject("exemple-offre-emploi")]
    case "actualite":
      return [actualiteSubject("exemple-actualite")]
  }
}

/**
 * The staff view of the production publication policies.
 *
 * - `codeRules` are exactly the blockers a rules-only `evaluatePublication`
 *   reports for the family's representative subjects: the gates a developer
 *   must open, with the evaluator's canonical messages.
 * - `stateRules` are every applicable non-code condition, worded by its own
 *   policy message: the blockers the Administrateur's publication state can
 *   resolve (Published revision, required page document, record conditions).
 *
 * The admin panel renders these rows verbatim. It owns no gate wording, no
 * separate gate table and no fixture override; every public surface asks the
 * same production policy. The module remains pure: no clock, no I/O.
 */
export function publicationStaffRules(): readonly PublicationStaffFamilyRules[] {
  return STAFF_FAMILY_ORDER.map((family) => {
    const policy = PRODUCTION_POLICIES[family]
    const subjects = staffStateSubjects(family)
    const codeRules: PublicationStaffRule[] = []
    const stateRules: PublicationStaffRule[] = []

    for (const subject of subjects) {
      const decision = evaluatePublication({ subject, policy })
      if (decision.status !== "not-public") continue
      for (const blocker of decision.blockers) {
        if (blocker.source !== "code") continue
        codeRules.push({
          family,
          subject,
          subjectLabel: staffSubjectLabel(subject),
          code: blocker.code,
          source: blocker.source,
          message: blocker.message,
        })
      }
    }

    for (const condition of policy.conditions) {
      if (condition.kind === "code") continue
      for (const subject of subjects) {
        if (condition.applies && !condition.applies(subject)) continue
        stateRules.push({
          family,
          subject,
          subjectLabel: staffSubjectLabel(subject),
          code: condition.code,
          source: "state",
          message: messageOf(condition, subject),
        })
      }
    }

    return { family, codeRules, stateRules }
  })
}
