import type { MetadataRoute } from "next"

import { getPublicationReader } from "@/lib/content/publication-reading"
import { buildSiteSitemap } from "@/lib/site/sitemap"

/**
 * Rendered per request from the active content source, like the pages it
 * lists (#80). A build must never query a content provider: the production
 * image is compiled without a database, and a baked sitemap would advertise a
 * fixture route set until an Administrateur triggered a revalidation.
 */
export const dynamic = "force-dynamic"

/**
 * Sitemap derived from the published set — never a hardcoded URL list, never a
 * gated URL (ticket #32, docs/seo/seo-metadata.md §6.2). The injectable
 * builder in `lib/site/sitemap.ts` owns the per-family graceful degradation;
 * the route passes the per-render Publication reader (#208).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return buildSiteSitemap(getPublicationReader())
}
