/**
 * The Actualités public listing — the seam half of the Actualité Publication
 * decision (#169, ADR-0008).
 *
 * The content source supplies candidate documents and their state facts
 * (`hasPublishedRevision`, `hasRequiredContent`); this module asks the one
 * pure Publication decision with the active policy (the fixed production
 * policy, or the fixture adapter's test-only scenario family gate). No
 * provider owns a gate or a reason message, and no surface may read candidates
 * directly: a closed Actualités family leaks no entry.
 *
 * There is no `/actualites` page route at P1: this listing is the decision
 * seam the future route, sitemap and metadata inputs must ask.
 */
import { cache } from "react"

import { getActualitePublicationPolicy, getContentSource } from "@/lib/content"
import {
  actualiteSubject,
  evaluatePublication,
  type PublicationDecision,
} from "@/lib/content/publication-decision"
import type { ActualiteCandidate, ActualiteDocument } from "@/lib/content/types"

/** The decision for one candidate and the public document it would expose. */
export interface ActualitePublicationView {
  readonly decision: PublicationDecision
  readonly actualite: ActualiteDocument
}

/** Strip the candidate's internal state facts before it leaves the seam. */
export function toActualiteDocument(
  candidate: ActualiteCandidate
): ActualiteDocument {
  return {
    slug: candidate.slug,
    title: candidate.title,
    publishedAt: candidate.publishedAt,
    blocks: candidate.blocks,
  }
}

/**
 * The state-aware Publication decision for one candidate Actualité. The
 * pure module owns the family gate, the Published revision and required
 * content plus their blocker texts; this function only supplies the state
 * facts. The date is explicit (there is no time rule for Actualités today).
 */
export function decideActualite(
  candidate: ActualiteCandidate,
  asOf: Date = new Date()
): ActualitePublicationView {
  return {
    decision: evaluatePublication({
      subject: actualiteSubject(candidate.slug),
      policy: getActualitePublicationPolicy(),
      state: {
        hasPublishedRevision: candidate.hasPublishedRevision,
        hasRequiredContent: candidate.hasRequiredContent,
      },
      asOf,
    }),
    actualite: toActualiteDocument(candidate),
  }
}

/**
 * The Actualités the Publication decision returns public, in the content
 * source's candidate order (empty while the production family gate is closed).
 * Cached for one React render pass only; a state read error propagates.
 */
export const getPublishedActualites = cache(
  async function getPublishedActualites(): Promise<
    readonly ActualiteDocument[]
  > {
    const source = await getContentSource()
    const candidates = await source.listActualiteCandidates()
    return candidates
      .filter(
        (candidate) => decideActualite(candidate).decision.status === "public"
      )
      .map(toActualiteDocument)
  }
)
