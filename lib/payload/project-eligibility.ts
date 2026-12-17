/**
 * The publish permissions of a Réalisation (`projects`), expressed through the
 * conditioned-element decision type (ticket #99, content model §5.5/§8.3).
 *
 * The requirement chain lives here, pure, so its matrix is tested without a
 * database or a server: a services relationship, the written client
 * authorisation and its reference for a named card, the evidence reference for
 * an anonymised card, the engagement evidence of an `en-cours` Chantier en
 * cours (bon de commande, ordre de service or contrat — never a procès-verbal
 * de réception), its optional `expectedCompletion` year, and the testimonial
 * permission plus its reference. There
 * is no second decision shape — `projectEligibility` returns the shared
 * `Eligibility` union defined by `lib/content/conditioned.ts`, and the field
 * paths and French messages the Payload hook needs are exported beside it.
 *
 * **The media-derived `peopleRelease` check is deliberately absent.** It needs
 * `resolveMediaValue` and therefore a Payload request, so it stays in
 * `validateProjectPublish`; this module only decides the synchronous fields of
 * the record. That keeps the import graph pure: no Payload, Next or React
 * runtime import, only the type-only seam import below.
 */
import type {
  ConditionedRequirement,
  Eligibility,
  IsoDate,
} from "../content/conditioned"

/** Stable ids of the synchronous publish requirements (#99, #156/#162). */
export type ProjectRequirementId =
  | "services"
  | "clientPermission"
  | "clientPermissionRef"
  | "engagementEvidence"
  | "evidenceReference"
  | "expectedCompletionEvidence"
  | "testimonialPermission"

/** The Payload field path and French message of one unmet requirement. */
export interface ProjectRequirementError {
  readonly path: string
  readonly message: string
}

/**
 * One declared requirement: the shared shape the decision reports, plus the
 * `ValidationError` target the publish hook maps it onto.
 */
export interface ProjectRequirement
  extends
    ConditionedRequirement<ProjectRequirementId>,
    ProjectRequirementError {}

/**
 * The project decision: the shared `Eligibility` shape, narrowed so an
 * ineligible result carries its own requirements — the Payload field path and
 * French message included — instead of the erased ids of the shared union. It
 * stays assignable to `Eligibility`, which is what lets the audit and the
 * channel adapters speak one shape.
 */
export type ProjectEligibility =
  | {
      readonly eligible: true
      readonly expiresAt: IsoDate | null
    }
  | {
      readonly eligible: false
      readonly missing: readonly ProjectRequirement[]
      readonly expired: readonly ProjectRequirement[]
      readonly reason: string
    }

/**
 * The exact errors the publish hook throws, keyed by requirement id.
 *
 * They are the French messages the existing project publish validation already
 * shows; moving the list must not rewrite them. The path is the Payload field
 * the admin highlights.
 */
export const PROJECT_REQUIREMENT_ERRORS: Readonly<
  Record<ProjectRequirementId, ProjectRequirementError>
> = {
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
}

/**
 * The declared requirements, in the order the publish hook reports them. The
 * label is the dashboard vocabulary; the register reference records why the
 * requirement exists. There is no `validUntil`: a record permission is a
 * recorded fact that does not lapse on a date the way a certificate does.
 */
const DECLARED_REQUIREMENTS = {
  services: {
    id: "services",
    label: "Rattachement à au moins un domaine d’activité",
    registerReference: "Modèle de contenu §5.5",
    ...PROJECT_REQUIREMENT_ERRORS.services,
  },
  clientPermission: {
    id: "clientPermission",
    label: "Autorisation écrite du client",
    registerReference: "Modèle de contenu §8.3",
    ...PROJECT_REQUIREMENT_ERRORS.clientPermission,
  },
  clientPermissionRef: {
    id: "clientPermissionRef",
    label: "Référence de l’autorisation écrite du client",
    registerReference: "Modèle de contenu §8.3",
    ...PROJECT_REQUIREMENT_ERRORS.clientPermissionRef,
  },
  engagementEvidence: {
    id: "engagementEvidence",
    label: "Preuve d’engagement du chantier en cours",
    registerReference: "Modèle de contenu §5.5",
    ...PROJECT_REQUIREMENT_ERRORS.engagementEvidence,
  },
  evidenceReference: {
    id: "evidenceReference",
    label: "Référence de preuve de la carte anonymisée",
    registerReference: "Modèle de contenu §5.5",
    ...PROJECT_REQUIREMENT_ERRORS.evidenceReference,
  },
  expectedCompletionEvidence: {
    id: "expectedCompletionEvidence",
    label: "Livraison prévue attestée par une preuve d’engagement",
    registerReference: "Modèle de contenu §5.5",
    ...PROJECT_REQUIREMENT_ERRORS.expectedCompletionEvidence,
  },
  testimonialPermission: {
    id: "testimonialPermission",
    label: "Accord écrit de l’auteur du témoignage et sa référence",
    registerReference: "Modèle de contenu §8.3",
    ...PROJECT_REQUIREMENT_ERRORS.testimonialPermission,
  },
} satisfies Record<ProjectRequirementId, ProjectRequirement>

/** The requirement list, in the order the publish hook reports it. */
export const PROJECT_REQUIREMENTS: readonly ProjectRequirement[] =
  Object.values(DECLARED_REQUIREMENTS)

/** The effective project fields the pure requirement set reads. */
export interface ProjectEligibilityInput {
  readonly services?: unknown
  readonly clientName?: unknown
  readonly clientPermission?: unknown
  readonly clientPermissionRef?: unknown
  readonly evidenceReference?: unknown
  /** CMS `projectStatus`: `livre` (default) or `en-cours`. */
  readonly projectStatus?: unknown
  /** Optional completion year, only for an evidenced `en-cours` record. */
  readonly expectedCompletion?: unknown
  /** Optional result body of a completed Réalisation; never a requirement. */
  readonly results?: unknown
  readonly testimonial?: unknown
  readonly testimonialPermission?: unknown
  readonly testimonialPermissionRef?: unknown
}

/** The two CMS values of `projectStatus` (#156 `projectStatus`). */
export type ProjectStatus = "livre" | "en-cours"

/** The public seam status: absent means `completed`. */
export type CaseStudyStatus = "completed" | "ongoing"

/** The realistic bounds of an `expectedCompletion` year. */
export const EXPECTED_COMPLETION_YEAR_MIN = 2000
export const EXPECTED_COMPLETION_YEAR_MAX = 2100

/**
 * A completion year is a whole four-digit year in a realistic range — never a
 * month, a day, a string or a percentage. Shared by the Payload field
 * validation and the eligibility matrix tests.
 */
export function isValidExpectedCompletionYear(value: unknown): boolean {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= EXPECTED_COMPLETION_YEAR_MIN &&
    value <= EXPECTED_COMPLETION_YEAR_MAX
  )
}

/**
 * Map the CMS `projectStatus` onto the public seam status. Only an explicit
 * `en-cours` becomes `ongoing`; `livre` and an absent value mean `completed`
 * (#156 "Public shape").
 */
export function toCaseStudyStatus(value: unknown): CaseStudyStatus {
  return value === "en-cours" ? "ongoing" : "completed"
}

/** Does this publishable field carry a non-blank string? */
function nonEmpty(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0
}

/** Is the card attached to at least one Domaine d'activité? */
function hasServices(value: unknown): boolean {
  return Array.isArray(value) && value.length > 0
}

/** Is an optional completion year recorded on the record? */
function hasExpectedCompletion(value: unknown): boolean {
  return value !== undefined && value !== null && value !== ""
}

/** The French refusal sentence the dashboard would show. */
function refusalReason(missing: readonly ProjectRequirement[]): string {
  return `Étude de cas inéligible à la publication : ${missing
    .map((requirement) => requirement.label)
    .join(" ; ")}.`
}

/**
 * Derive the publish eligibility of a project from its effective (merged)
 * record, exactly as the publish hook must judge it.
 *
 * A missing `projectStatus` means `livre` (a completed Réalisation). A named
 * client takes the authorisation branch — the anonymised-card evidence
 * reference is not required — while an anonymous card is the reverse. An
 * `en-cours` record (a Chantier en cours) always requires its engagement
 * evidence, named or anonymous: a bon de commande, ordre de service or
 * contrat, never a procès-verbal de réception. Its optional `expectedCompletion`
 * is refused without that engagement evidence and on a `livre` record. A
 * testimonial is an independent requirement; `results` is optional. The
 * `peopleRelease` rule is the hook's asynchronous media read and is not decided
 * here.
 */
export function projectEligibility(
  project: ProjectEligibilityInput
): ProjectEligibility {
  const namedClient = nonEmpty(project.clientName)
  const hasTestimonial = nonEmpty(project.testimonial)
  const ongoing = project.projectStatus === "en-cours"
  const hasEngagementEvidence = nonEmpty(project.evidenceReference)
  const unmet: ProjectRequirement[] = []

  if (!hasServices(project.services)) {
    unmet.push(DECLARED_REQUIREMENTS.services)
  }

  if (namedClient) {
    if (project.clientPermission !== true) {
      unmet.push(DECLARED_REQUIREMENTS.clientPermission)
    }
    if (!nonEmpty(project.clientPermissionRef)) {
      unmet.push(DECLARED_REQUIREMENTS.clientPermissionRef)
    }
  }

  if (ongoing) {
    // Every en-cours record — named or anonymous — rests on its engagement
    // document; a PV de réception cannot exist before delivery.
    if (!hasEngagementEvidence) {
      unmet.push(DECLARED_REQUIREMENTS.engagementEvidence)
    }
  } else if (!namedClient && !hasEngagementEvidence) {
    unmet.push(DECLARED_REQUIREMENTS.evidenceReference)
  }

  if (
    hasExpectedCompletion(project.expectedCompletion) &&
    (!ongoing ||
      !hasEngagementEvidence ||
      !isValidExpectedCompletionYear(project.expectedCompletion))
  ) {
    unmet.push(DECLARED_REQUIREMENTS.expectedCompletionEvidence)
  }

  if (
    hasTestimonial &&
    (project.testimonialPermission !== true ||
      !nonEmpty(project.testimonialPermissionRef))
  ) {
    unmet.push(DECLARED_REQUIREMENTS.testimonialPermission)
  }

  if (unmet.length === 0) {
    return { eligible: true, expiresAt: null } satisfies Eligibility
  }

  return {
    eligible: false,
    missing: unmet,
    expired: [],
    reason: refusalReason(unmet),
  } satisfies Eligibility
}
