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
 * The admin also validates that a `cleared` record names its evidence
 * (`rightsReference`), which is a *save-time* validation concern; this
 * predicate is the visibility rule every provider and the publish hook share.
 */
import type { ConditionedRequirement, Eligibility } from "./conditioned"
import type { MediaRights } from "./types"

/** May a media record with these rights appear on the public site? */
export function mediaRightsCleared(rights: MediaRights): boolean {
  if (rights.status !== "cleared") return false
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
} satisfies Record<string, ConditionedRequirement>

/** One failed visibility branch: the requirement it closes and its French clause. */
interface MediaFailure {
  readonly requirement: ConditionedRequirement
  readonly clause: string
}

/**
 * Which visibility requirements the rights fail, and why, in predicate order.
 *
 * The three branches below intentionally mirror the three branches of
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
 * seam cannot disagree. The save-time coherence rules (`mediaRightsProblems`
 * in `lib/payload/media-rights.ts`, a cleared record must name its reference)
 * stay outside this seam decision: they judge the record, not its visibility.
 */
export function mediaEligibility(rights: MediaRights): Eligibility {
  if (mediaRightsCleared(rights)) return { eligible: true, expiresAt: null }

  const failures = mediaFailures(rights)
  return {
    eligible: false,
    missing: failures.map((failure) => failure.requirement),
    expired: [],
    reason: `Droits sur l’image non validés : ${failures
      .map((failure) => failure.clause)
      .join(" ; ")}.`,
  }
}
