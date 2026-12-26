/**
 * Semantic subject validation shared by the Publication rules and reader seams.
 *
 * A subject reference is the runtime-checkable input callers hand to the seam:
 * a rubrique key, a Domaine slug or a content slug. Unknown or malformed values
 * are not semantic subjects: the rules return `{ status: "unknown" }` and the
 * reader returns the same outcome without invoking the content source.
 */
import { isDomaineSlug } from "../site/domaine-registry"
import { RUBRIQUE_REGISTRY } from "../site/rubrique-registry"
import {
  actualiteSubject,
  domaineSubject,
  offreEmploiSubject,
  realisationSubject,
  rubriqueSubject,
  type PublicationSubject,
} from "./publication-decision"
import type { RubriqueKey } from "./types"

/** The five-family subject reference accepted by the Publication seams. */
export type PublicationSubjectRef =
  | { readonly family: "rubrique"; readonly key: string }
  | { readonly family: "domaine"; readonly slug: string }
  | { readonly family: "realisation"; readonly slug: string }
  | { readonly family: "actualite"; readonly slug: string }
  | { readonly family: "offre-emploi"; readonly slug: string }

const REGISTERED_RUBRIQUE_KEYS: ReadonlySet<string> = new Set(
  RUBRIQUE_REGISTRY.map((entry) => entry.key)
)

/** A content slug is a semantic identity, never a URL or a padded value. */
export function isPublicationSlug(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value === value.trim() &&
    !/[/?#\s]/.test(value)
  )
}

/**
 * Validate a subject reference and build the pure semantic subject.
 * Returns `null` for an unknown or malformed reference (never throws).
 */
export function semanticSubjectFor(ref: unknown): PublicationSubject | null {
  if (!ref || typeof ref !== "object") return null
  const candidate = ref as {
    readonly family?: unknown
    readonly key?: unknown
    readonly slug?: unknown
  }
  switch (candidate.family) {
    case "rubrique":
      return typeof candidate.key === "string" &&
        REGISTERED_RUBRIQUE_KEYS.has(candidate.key)
        ? rubriqueSubject(candidate.key as RubriqueKey)
        : null
    case "domaine":
      return typeof candidate.slug === "string" && isDomaineSlug(candidate.slug)
        ? domaineSubject(candidate.slug)
        : null
    case "realisation":
      return isPublicationSlug(candidate.slug)
        ? realisationSubject(candidate.slug)
        : null
    case "actualite":
      return isPublicationSlug(candidate.slug)
        ? actualiteSubject(candidate.slug)
        : null
    case "offre-emploi":
      return isPublicationSlug(candidate.slug)
        ? offreEmploiSubject(candidate.slug)
        : null
    default:
      return null
  }
}
