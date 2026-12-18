import type { MetadataRoute } from "next"

import { absoluteUrl } from "@/lib/seo"
import { getDomainPath, getPublishedDomains } from "@/lib/site/domaines"
import {
  getProjectPath,
  getPublishedCaseStudies,
} from "@/lib/site/projects"
import { getPublishedRubriques } from "@/lib/site/rubriques"

/**
 * Rendered per request from the active content source, like the pages it
 * lists (#80). A build must never query a content provider: the production
 * image is compiled without a database, and a baked sitemap would advertise a
 * fixture route set until an Administrateur triggered a revalidation.
 */
export const dynamic = "force-dynamic"

/**
 * Sitemap derived from the published set — never a hardcoded URL list, never a
 * gated URL (ticket #32, docs/seo/seo-metadata.md §6.2).
 *
 * A rubrique URL is listed only when the Publication decision returns it
 * public — the code-owned gate, the Published revision and the required page
 * document all met. A missing required page document means the rubrique is
 * not public, so no empty link enters the sitemap (`getPublishedRubriques`
 * already filters through that one decision). A Domaine enters only when the
 * same decision returns it public with its required page document
 * (`getPublishedDomains`); the Réalisation fiche set comes from the same
 * decision through `getPublishedCaseStudies()` (Published revision, required
 * page document, first-published family rule).
 *
 * Rule 2 is why the launch corpus ships skeletons for the P1 route pages: each
 * page ticket adds its document and the URL appears here on its own. A gated or
 * unbuilt route can never leak: a page is in the sitemap only if its canonical
 * route returns 200 and is indexable (§6.2). The gated named-case-study family
 * `/realisations/{slug}` has no record and therefore no entry.
 *
 * Rules:
 * - absolute apex URLs, no trailing slash, no query (built by `absoluteUrl`);
 * - no `lastModified` on static pages: the P1 corpus has no real `updatedAt`, and
 *   a build timestamp would look like churn and destroy lastmod trust (§6.2).
 *   #30 adds real `updatedAt`/`lastReviewed` values through the seam and
 *   revalidates `/sitemap.xml` after a publish;
 * - no `changeFrequency`/`priority` (ignored by search engines);
 * - no image/video sitemap, no alternates (French only).
 *
 * Rendered per request like the pages it lists; a CMS outage degrades to the
 * code-owned routes being absent, never to a 500 (§6.2).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = []

  try {
    for (const rubrique of await getPublishedRubriques()) {
      entries.push({ url: absoluteUrl(rubrique.href) })
    }
  } catch {
    // A deliberate sitemap choice: a failed state read omits the unavailable
    // rubrique entries rather than turning the sitemap into a 500. The page
    // render keeps the error (5xx) — only the sitemap degrades (ADR-0008).
  }

  try {
    for (const domain of await getPublishedDomains()) {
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
    for (const project of await getPublishedCaseStudies()) {
      entries.push({ url: absoluteUrl(getProjectPath(project.slug)) })
    }
  } catch {
    // Deliberate sitemap choice (ADR-0008): a failed Réalisation state read
    // omits the unavailable fiche entries instead of turning the sitemap into
    // a 500. The page render keeps the error (5xx).
  }

  return entries
}
