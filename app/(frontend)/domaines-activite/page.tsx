import type { Metadata } from "next"

import { DomaineIndex } from "@/components/domaines/domaine-index"
import { PageJsonLd } from "@/components/seo/page-json-ld"
import { pageMetadata } from "@/lib/seo"
import { getPublishedDomains } from "@/lib/site/domaines"
import { getPublishedRubriquePage } from "@/lib/site/rubrique-page"

/**
 * Unique title, description and canonical URL for the index (#22, #32). The
 * rubrique-page module owns the gate, the copy guarantee and the metadata
 * resolution; this route only composes the index with the published domains.
 */
export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getPublishedRubriquePage("domaines-activite")
  return pageMetadata(seo)
}

/**
 * Nos domaines d'activité — index (ticket #22).
 *
 * The gate is enforced by the rubrique-page module before the document is read.
 * The presentation and the list are content: the page document supplies the copy
 * and the ordering block, the one Publication decision supplies exactly the
 * public domains (`getPublishedDomains`), so a gated domain is absent from the
 * index by construction.
 */
export default async function Page() {
  const [{ page, seo }, domains] = await Promise.all([
    getPublishedRubriquePage("domaines-activite"),
    getPublishedDomains(),
  ])

  return (
    <>
      <PageJsonLd seo={seo} />
      <DomaineIndex page={page} domains={domains} />
    </>
  )
}
