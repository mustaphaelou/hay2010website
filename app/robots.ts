import type { MetadataRoute } from "next"

import { inspectRuntimeConfig } from "@/lib/runtime-config"
import { getSite } from "@/lib/seo/site"

/**
 * Rendered per request (#80): the staging/production split and the sitemap
 * origin both follow runtime `SITE_ENV` and `NEXT_PUBLIC_SERVER_URL`. A build
 * never reads the environment beyond Payload's configuration descriptor, so one
 * identical image serves staging and production.
 */
export const dynamic = "force-dynamic"

/**
 * `robots.txt` — production rules (ticket #32, docs/seo/seo-metadata.md §6.1).
 *
 * Production:
 * - allow the whole public site;
 * - disallow the developer surfaces `/admin`, `/api/` and `/preview/` (defence
 *   in depth: those also carry `X-Robots-Tag`/`noindex`);
 * - advertise the absolute apex `/sitemap.xml`;
 * - never disallow `/_next/`, `/og/`, CSS/JS/images (crawlers need them to
 *   render and preview) nor the dead WordPress paths: a `Disallow` would stop
 *   crawlers from seeing the 404/410 status codes, which are what retires them.
 *
 * Staging keeps #31's noindex posture: a disallow-all file with no sitemap line.
 * This route is the single owner of the staging/production rules: it renders
 * per request (#80), so the environment is read through the non-throwing
 * Runtime Config reader (`SITE_ENV`) at request time, never inferred from
 * `NODE_ENV` — a staging deployment runs a production build — and the proxy
 * only adds the `X-Robots-Tag` header.
 *
 * No `Crawl-delay`, `Host`, `Request-Rate` or `Clean-param`; AI crawlers are
 * allowed at launch (one decision, not a hidden block list).
 */
export default function robots(): MetadataRoute.Robots {
  // The staging check is non-throwing on purpose: an unrelated misconfiguration
  // cannot drop the disallow-all rule. The production branch requires a valid
  // origin for its absolute sitemap URL and fails closed without one.
  if (inspectRuntimeConfig().isStaging) {
    return { rules: { userAgent: "*", disallow: "/" } }
  }

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api/", "/preview/", "/espace-client"],
    },
    sitemap: `${getSite().url}/sitemap.xml`,
  }
}
