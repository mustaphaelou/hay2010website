/**
 * Pure normalisation and eligibility evaluation for a Payload `media` row
 * (spec #209, ticket #211).
 *
 * Kept free of `payload`, `@payloadcms/*`, `next`, `react`, `lib/site` and
 * `lib/content/providers` runtime imports so the back-office hooks, future CMS
 * reads (#212) and database-free unit tests share one mapping and one verdict
 * delegated directly to `mediaEligibility` (`lib/content/media-rights.ts`).
 */
import {
  mediaEligibility,
  type MediaEligibility,
  type MediaRequirementId,
} from "../content/media-rights"
import type { MediaRights } from "../content/types"

/** Raw rights fields of a Payload `media` row (or merged hook document). */
export interface PayloadMediaRightsRow {
  readonly rightsBasis?: unknown
  readonly rightsStatus?: unknown
  readonly rightsReference?: unknown
  readonly peoplePresent?: unknown
  readonly releaseStatus?: unknown
  readonly clientMarks?: unknown
  readonly clientPermission?: unknown
  readonly trademarkPermission?: unknown
}

/** A save-time validation problem, shaped for Payload's `ValidationError`. */
export interface MediaSaveProblem {
  readonly field: "rightsReference" | "releaseStatus" | "clientPermission"
  readonly message: string
}

/** The normalised seam rights, shared verdict and save-time field errors. */
export interface PayloadMediaEvaluation {
  readonly rights: MediaRights
  readonly eligibility: MediaEligibility
  readonly saveProblems: readonly MediaSaveProblem[]
}

/**
 * Projection of each unmet seam requirement onto its Payload field path and
 * verbatim French save-time message when `rights.status === "cleared"`.
 */
const SAVE_PROBLEM_BY_REQUIREMENT: Readonly<
  Record<MediaRequirementId, MediaSaveProblem | null>
> = {
  "media-rights-cleared": null,
  "media-rights-reference": {
    field: "rightsReference",
    message:
      "Référence des droits requise : une image « cleared » doit porter la licence, l’autorisation ou la preuve de propriété.",
  },
  "media-people-release": {
    field: "releaseStatus",
    message:
      "Personnes identifiables : l’autorisation de diffusion doit être enregistrée (« cleared ») avant de déclarer l’image utilisable.",
  },
  "media-client-marks": {
    field: "clientPermission",
    message:
      "Marques client : l’autorisation du client et celle du titulaire de la marque sont toutes deux requises.",
  },
}

/** Normalise a raw Payload `media` row into the seam `MediaRights` shape. */
function normaliseMediaRights(row: PayloadMediaRightsRow): MediaRights {
  const basis: MediaRights["basis"] =
    row.rightsBasis === "client-supplied"
      ? "authorised"
      : row.rightsBasis === "licensed"
        ? "licensed"
        : row.rightsBasis === "company-owned"
          ? "company-owned"
          : "unknown"

  const status: MediaRights["status"] =
    row.rightsStatus === "cleared"
      ? "cleared"
      : row.rightsStatus === "revoked"
        ? "revoked"
        : "pending"

  const permissionReference =
    typeof row.rightsReference === "string"
      ? row.rightsReference.trim() || undefined
      : undefined

  const releaseStatus: MediaRights["releaseStatus"] =
    row.releaseStatus === "cleared"
      ? "cleared"
      : row.releaseStatus === "pending"
        ? "pending"
        : "not-required"

  return {
    status,
    basis,
    permissionReference,
    peoplePresent: row.peoplePresent === true,
    releaseStatus,
    clientMarks: row.clientMarks === true,
    clientPermission: row.clientPermission === true,
    trademarkPermission: row.trademarkPermission === true,
  }
}

/**
 * Normalise a Payload `media` row, delegate visibility to `mediaEligibility`,
 * and project unmet requirements onto Payload save errors when `status` is
 * `"cleared"`.
 */
export function evaluatePayloadMediaRights(
  row: PayloadMediaRightsRow
): PayloadMediaEvaluation {
  const rights = normaliseMediaRights(row)
  const eligibility = mediaEligibility(rights)

  const saveProblems: MediaSaveProblem[] =
    rights.status !== "cleared" || eligibility.eligible
      ? []
      : eligibility.missing.flatMap((requirement) => {
          const problem = SAVE_PROBLEM_BY_REQUIREMENT[requirement.id]
          return problem ? [problem] : []
        })

  return { rights, eligibility, saveProblems }
}
