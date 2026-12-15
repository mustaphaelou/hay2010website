import type { Metadata } from "next"

import { RealisationsPage } from "@/components/realisations/realisations-page"
import { PageJsonLd } from "@/components/seo/page-json-ld"
import { eligibleForPage } from "@/lib/content/conditioned"
import { pageMetadata } from "@/lib/seo"
import { getPublishedDomains } from "@/lib/site/domaines"
import { getPublishedRubriquePage } from "@/lib/site/rubrique-page"

/**
 * /realisations — the credentials-led references page (ticket #24).
 *
 * Ticket #157 retired the portfolio prototype switch and its project-index
 * branch: this file keeps the institutional renderer for now. Ticket #158
 * restyles it on the Trame with the tile grid and the content-driven index.
 *
 * The publication gate, the copy guarantee and the metadata resolution belong
 * to the rubrique-page module (docs/build/content-seam.md §5): the gate runs
 * before the document is read. The service rows come from the published-domain
 * set through the seam, so a gated domain is absent from the page by
 * construction.
 */

const KEY = "realisations" as const

/**
 * Docs/seo/seo-metadata.md §3.3 fixes the title and the closed-claim
 * description variant ships until both ONEE certificates are recorded as
 * Preuves; the description stays the page model's decided copy.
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
  // The route owns the selection; both renderers receive the values. The
  // conditioned-element module decides element eligibility, never route
  // reachability (ADR-0005).
  const qualifications = eligibleForPage({ kind: "rubrique", key: KEY })

  return (
    <>
      <PageJsonLd seo={seo} />
      <RealisationsPage
        page={page}
        domains={domains}
        qualifications={qualifications}
      />
    </>
  )
}
