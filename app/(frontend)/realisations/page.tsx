import type { Metadata } from "next"

import { RealisationsPage } from "@/components/realisations/realisations-page"
import { PageJsonLd } from "@/components/seo/page-json-ld"
import { pageMetadata } from "@/lib/seo"
import { getPublishedDomains } from "@/lib/site/domaines"
import { getPublishedRubriquePage } from "@/lib/site/rubrique-page"

/**
 * /realisations — the credentials-led references page (ticket #24).
 *
 * Trame and copy: docs/content/realisations-strategy.md §2. The page states
 * what is verifiable (`Références sur demande`, the qualification position,
 * what a reference request covers, the permission rules, the method) instead
 * of a portfolio the company cannot evidence; no catalogue, grid, filter,
 * pagination, client name/logo/quote, project photograph or detail link
 * renders (DEV-001). The named-case-study family is gated by a code-owned
 * constant (`lib/site/realisations.ts`) and served as a 404 by `proxy.ts`.
 *
 * The publication gate, the copy guarantee and the metadata resolution belong
 * to the rubrique-page module (docs/build/content-seam.md §5): the gate runs
 * before the document is read. The service rows come from the published-domain
 * set through the seam, so a gated domain is absent from the page by
 * construction.
 */

const KEY = "realisations" as const

/**
 * Docs/seo/seo-metadata.md §3.3 fixes the title and the `agrementLive: false`
 * description variant ships until both ONEE certificates are filed; the
 * description stays the page model's decided copy.
 */
export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getPublishedRubriquePage(KEY)
  return pageMetadata(seo)
}

export default async function Page() {
  const [{ page, seo }, domains] = await Promise.all([
    getPublishedRubriquePage(KEY),
    getPublishedDomains(),
  ])

  return (
    <>
      <PageJsonLd seo={seo} />
      <RealisationsPage page={page} domains={domains} />
    </>
  )
}
