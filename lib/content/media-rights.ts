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

/**
 * The requirements the visible decision reports, one per visibility branch in
 * `mediaFailures` below. They carry the dashboard vocabulary, not new rules:
 * `mediaRightsCleared` and `mediaEligibility` both derive their verdict from
 * that single branch list.
 */
const MEDIA_REQUIREMENTS = {
  "media-rights-cleared": {
    id: "media-rights-cleared",
    label: "Statut des droits « cleared »",
    registerReference: "Modèle de contenu §5.8",
  },
  "media-rights-reference": {
    id: "media-rights-reference",
    label: "Preuve documentaire des droits sur l’image",
    registerReference: "Modèle de contenu §5.8",
  },
  "media-people-release": {
    id: "media-people-release",
    label: "Autorisation de diffusion des personnes identifiables",
    registerReference: "Modèle de contenu §5.8",
  },
  "media-client-marks": {
    id: "media-client-marks",
    label: "Autorisation du client et du titulaire de la marque",
    registerReference: "Modèle de contenu §5.8",
  },
} satisfies Record<MediaRequirementId, MediaRequirement>

/** One failed visibility branch: the requirement it closes and its French clause. */
interface MediaFailure {
  readonly requirement: MediaRequirement
  readonly clause: string
}

/**
 * The single four-branch visibility check: returns every unmet requirement and
 * its French clause in predicate order. Both `mediaRightsCleared` and
 * `mediaEligibility` read this list so the boolean predicate and the reported
 * reasons cannot drift.
 */
function mediaFailures(rights: MediaRights): MediaFailure[] {
  const failures: MediaFailure[] = []

  if (rights.status !== "cleared") {
    failures.push({
      requirement: MEDIA_REQUIREMENTS["media-rights-cleared"],
      clause: "le statut des droits n’est pas « cleared »",
    })
  }
  // A cleared record must name its Preuve documentaire.
  if (!hasPermissionReference(rights)) {
    failures.push({
      requirement: MEDIA_REQUIREMENTS["media-rights-reference"],
      clause:
        "aucune référence de preuve documentaire des droits n’est enregistrée",
    })
  }
  // Identifiable people need their own release on file.
  if (rights.peoplePresent && rights.releaseStatus !== "cleared") {
    failures.push({
      requirement: MEDIA_REQUIREMENTS["media-people-release"],
      clause:
        "les personnes identifiables n’ont pas d’autorisation de diffusion (« cleared »)",
    })
  }
  // Visible client marks need both the client's and the trademark holder's
  // permission.
  if (
    rights.clientMarks &&
    !(rights.clientPermission && rights.trademarkPermission)
  ) {
    failures.push({
      requirement: MEDIA_REQUIREMENTS["media-client-marks"],
      clause:
        "les marques client n’ont pas leurs deux autorisations (client et titulaire de la marque)",
    })
  }

  return failures
}

/** May a media record with these rights appear on the public site? */
export function mediaRightsCleared(rights: MediaRights): boolean {
  return mediaFailures(rights).length === 0
}

/**
 * The image's visibility as the shared conditioned decision.
 *
 * It delegates to `mediaRightsCleared` — backed by `mediaFailures`, the single
 * branch list — and adds the decision shape and its French reasons, so the
 * admin and the seam cannot disagree.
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
