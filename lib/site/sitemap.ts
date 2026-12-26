/**
 * The sitemap builder — an injectable projection of the Publication reader
 * (#32, ADR-0008, #208).
 *
 * It derives its entries from the public documents the reader returns over a
 * raw `ContentSource`: Rubriques in canonical registry order, Domaines in CDC
 * order and Réalisations in the reader's featured-then-newest order. Each
 * family is read independently with hidden-link filtering disabled — the
 * sitemap only needs URLs, so an unrelated Rubrique snapshot failure cannot
 * drop a healthy Domaine or Réalisation family. Each family's own state-read
 * failure omits only that family's entries: unlike a page render (which keeps
 * the error as 5xx), the sitemap still answers 200
 * (docs/build/content-seam.md §7).
 *
 * Rules preserved from the route:
 * - absolute apex URLs, no trailing slash, no query (built by `absoluteUrl`);
 * - no `lastModified` on static pages: the P1 corpus has no real `updatedAt`,
 *   and a build timestamp would look like churn and destroy lastmod trust
 *   (§6.2). #30 adds real `updatedAt`/`lastReviewed` values through the seam and
 *   revalidates `/sitemap.xml` after a publish;
 * - no `changeFrequency`/`priority` (ignored by search engines);
 * - no image/video sitemap, no alternates (French only).
 */
import type { MetadataRoute } from "next"

import type { PublicationReader } from "@/lib/content/publication-reading"
import { absoluteUrl } from "@/lib/seo"
import { getDomainPath } from "@/lib/site/domaines"
import { getProjectPath } from "@/lib/site/projects"
import { RUBRIQUE_REGISTRY } from "@/lib/site/rubrique-registry"
import type { RubriqueKey } from "@/lib/content/types"

const RUBRIQUE_HREF_BY_KEY: ReadonlyMap<RubriqueKey, string> = new Map(
  RUBRIQUE_REGISTRY.map((entry) => [entry.key, entry.href] as const)
)

/**
 * Build the sitemap entries for one reader. The route passes the per-render
 * `getPublicationReader()`; tests inject `createPublicationReader(source,
 * policySet)` directly.
 */
export async function buildSiteSitemap(
  reader: PublicationReader
): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = []
  // URL-only projection: skip hidden-link filtering so this read never depends
  // on Rubrique snapshots. Normal page reads keep the default filter.
  const urlOptions = { filterHiddenLinks: false } as const

  try {
    for (const page of await reader.list("rubrique", urlOptions)) {
      const href = RUBRIQUE_HREF_BY_KEY.get(page.key)
      if (href) entries.push({ url: absoluteUrl(href) })
    }
  } catch {
    // A deliberate sitemap choice: a failed state read omits the unavailable
    // rubrique entries rather than turning the sitemap into a 500. The page
    // render keeps the error (5xx) — only the sitemap degrades (ADR-0008).
  }

  try {
    for (const domain of await reader.list("domaine", urlOptions)) {
      entries.push({ url: absoluteUrl(getDomainPath(domain.slug)) })
    }
  } catch {
    // Same deliberate sitemap choice as for rubriques: a failed Domaine state
    // read omits the unavailable Domaine entries instead of turning the
    // sitemap into a 500. The page render keeps the error (5xx) — only the
    // sitemap degrades (ADR-0008).
  }

  try {
    // Published fiches: a project enters the sitemap only when the one
    // Publication decision returns it public, so a draft, an unpublished or
    // an unknown record can never be advertised.
    for (const project of await reader.list("realisation", urlOptions)) {
      entries.push({ url: absoluteUrl(getProjectPath(project.slug)) })
    }
  } catch {
    // Deliberate sitemap choice (ADR-0008): a failed Réalisation state read
    // omits the unavailable fiche entries instead of turning the sitemap into
    // a 500. The page render keeps the error (5xx).
  }

  return entries
}
