/**
 * The Actualités public listing — the seam half of the Actualité Publication
 * decision (#169, ADR-0008).
 *
 * The content source supplies raw snapshots (revision fact and document); the
 * deepened Publication reader (#203/#207) owns the family gate (the fixed
 * production policy, or the fixture adapter's test-only scenario family gate),
 * the Published-revision check, the required-content derivation from the
 * document, and hidden-link filtering. No provider owns a gate or a reason
 * message, and no surface may read candidates directly: a closed Actualités
 * family leaks no entry.
 *
 * There is no `/actualites` page route at P1: this listing is the decision
 * seam the future route, sitemap and metadata inputs must ask. The reader's
 * per-render-pass binding coalesces those calls; this module keeps no cache of
 * its own.
 */
import { getPublicationReader } from "@/lib/content/publication-reading"
import type { ActualiteDocument } from "@/lib/content/types"

/**
 * The Actualités the Publication decision returns public, in the content
 * source's candidate order (empty while the production family gate is closed).
 * The reader supplies the family gate, required-content check and hidden-link
 * filtering, and a state read error propagates unchanged.
 */
export async function getPublishedActualites(): Promise<
  readonly ActualiteDocument[]
> {
  return getPublicationReader().list("actualite")
}
