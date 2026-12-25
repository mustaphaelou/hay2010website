/**
 * The one definition of "this image may appear on the public site" — the
 * media-rights rule of the content model (§7, tickets #29/#30).
 *
 * It lives at the seam level (pure data, no Payload import) because three
 * places must apply exactly the same rule and must never disagree:
 *
 * 1. the fixture provider, when it decides whether a fixture media record may
 *    leave the seam;
 * 2. the CMS provider, when it maps a Payload media row to a seam record;
 * 3. the Payload admin hook (`lib/payload/media-rights.ts`), which rejects
 *    publishing a document whose upload is not cleared.
 *
 * A cleared record must also carry a non-blank **Preuve documentaire**
 * (`permissionReference`): it is part of this visibility predicate so public
 * reads and back-office checks share one verdict.
 */
import type {
  ConditionedRequirement,
  Eligibility,
  IsoDate,
} from "./conditioned"
import type { MediaRights } from "./types"

/** Stable ids of the four Droits sur l’image visibility requirements. */
export type MediaRequirementId =
  | "media-rights-cleared"
  | "media-rights-reference"
  | "media-people-release"
  | "media-client-marks"

/** One visibility requirement of the Droits sur l’image decision. */
export type MediaRequirement = ConditionedRequirement<MediaRequirementId>

/**
 * The media visibility decision: the shared `Eligibility` shape, narrowed so
 * an ineligible result carries `MediaRequirement` entries instead of erased
 * string ids. It stays assignable to `Eligibility`.
 */
export type MediaEligibility =
  | {
      readonly eligible: true
      readonly expiresAt: IsoDate | null
    }
  | {
      readonly eligible: false
      readonly missing: readonly MediaRequirement[]
      readonly expired: readonly MediaRequirement[]
      readonly reason: string
    }

/** Does the record carry a non-blank **Preuve documentaire** reference? */
function hasPermissionReference(rights: MediaRights): boolean {
  return (
    typeof rights.permissionReference === "string" &&
    rights.permissionReference.trim().length > 0
  )
}

/** May a media record with these rights appear on the public site? */
export function mediaRightsCleared(rights: MediaRights): boolean {
  if (rights.status !== "cleared") return false
  // A cleared record must name its Preuve documentaire.
  if (!hasPermissionReference(rights)) return false
  // Identifiable people need their own release on file.
  if (rights.peoplePresent && rights.releaseStatus !== "cleared") return false
  // Visible client marks need both the client's and the trademark holder's
  // permission.
  if (
    rights.clientMarks &&
    !(rights.clientPermission && rights.trademarkPermission)
  ) {
    return false
  }
  return true
}

/**
 * The requirements the visible decision reports, one per visibility branch of
 * the predicate above. They carry the dashboard vocabulary, not new rules: the
 * verdict is always `mediaRightsCleared(rights)`.
 */
const MEDIA_REQUIREMENTS = {
  rightsCleared: {
    id: "media-rights-cleared",
    label: "Statut des droits « cleared »",
    registerReference: "Modèle de contenu §5.8",
  },
  permissionReference: {
    id: "media-rights-reference",
    label: "Preuve documentaire des droits sur l’image",
    registerReference: "Modèle de contenu §5.8",
  },
  peopleRelease: {
    id: "media-people-release",
    label: "Autorisation de diffusion des personnes identifiables",
    registerReference: "Modèle de contenu §5.8",
  },
  clientMarks: {
    id: "media-client-marks",
    label: "Autorisation du client et du titulaire de la marque",
    registerReference: "Modèle de contenu §5.8",
  },
} satisfies Record<string, MediaRequirement>

/** One failed visibility branch: the requirement it closes and its French clause. */
interface MediaFailure {
  readonly requirement: MediaRequirement
  readonly clause: string
}

/**
 * Which visibility requirements the rights fail, and why, in predicate order.
 *
 * The four branches below intentionally mirror the four branches of
 * `mediaRightsCleared`, which stays the one visibility verdict: this list only
 * maps a failed branch to the French clause the dashboard shows, so it must be
 * changed whenever the predicate is. The pure matrix asserts
 * `mediaEligibility(rights).eligible === mediaRightsCleared(rights)` on every
 * branch to keep the two from drifting.
 */
function mediaFailures(rights: MediaRights): MediaFailure[] {
  const failures: MediaFailure[] = []

  if (rights.status !== "cleared") {
    failures.push({
      requirement: MEDIA_REQUIREMENTS.rightsCleared,
      clause: "le statut des droits n’est pas « cleared »",
    })
  }
  if (!hasPermissionReference(rights)) {
    failures.push({
      requirement: MEDIA_REQUIREMENTS.permissionReference,
      clause:
        "aucune référence de preuve documentaire des droits n’est enregistrée",
    })
  }
  if (rights.peoplePresent && rights.releaseStatus !== "cleared") {
    failures.push({
      requirement: MEDIA_REQUIREMENTS.peopleRelease,
      clause:
        "les personnes identifiables n’ont pas d’autorisation de diffusion (« cleared »)",
    })
  }
  if (
    rights.clientMarks &&
    !(rights.clientPermission && rights.trademarkPermission)
  ) {
    failures.push({
      requirement: MEDIA_REQUIREMENTS.clientMarks,
      clause:
        "les marques client n’ont pas leurs deux autorisations (client et titulaire de la marque)",
    })
  }

  return failures
}

/**
 * The image's visibility as the shared conditioned decision.
 *
 * It delegates to `mediaRightsCleared` — the only visibility predicate — and
 * only adds the decision shape and its French reasons, so the admin and the
 * seam cannot disagree.
 */
export function mediaEligibility(rights: MediaRights): MediaEligibility {
  if (mediaRightsCleared(rights)) {
    return { eligible: true, expiresAt: null } satisfies Eligibility
  }

  const failures = mediaFailures(rights)
  return {
    eligible: false,
    missing: failures.map((failure) => failure.requirement),
    expired: [],
    reason: `Droits sur l’image non validés : ${failures
      .map((failure) => failure.clause)
      .join(" ; ")}.`,
  } satisfies Eligibility
}
