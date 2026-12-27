import type { Metadata } from "next"

import { PageJsonLd } from "@/components/seo/page-json-ld"
import { ContactPage } from "@/components/site/contact-page"
import { pageMetadata } from "@/lib/seo"
import { readRuntimeConfig } from "@/lib/runtime-config"
import {
  getHeadquartersLocation,
  getPresenceMapLocations,
} from "@/lib/site/presence-map"
import { getPublishedRubriquePage } from "@/lib/site/rubrique-page"

/**
 * /contact — the email-first contact page (ticket #26).
 *
 * No form: the primary action is a `mailto:` to the cleared public mailbox, the
 * registered address renders from the code-owned identity block, and the
 * gated channels (phone, hours, map, social) are absent from the content model,
 * so the page renders nothing for them. The page links the privacy policy and
 * carries the code-owned short law 09-08 notice.
 *
 * The publication gate, the copy guarantee and the metadata resolution belong
 * to the rubrique-page module (docs/build/content-seam.md §"Gate semantics"):
 * the gate runs before the document is read.
 */

export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getPublishedRubriquePage("contact")
  return pageMetadata(seo)
}

export default async function Page() {
  const [{ page, seo }, mapLocations] = await Promise.all([
    getPublishedRubriquePage("contact"),
    getPresenceMapLocations(),
  ])
  const runtime = readRuntimeConfig()
  const headquarters = getHeadquartersLocation(page.hqCoordinates ?? null)

  return (
    <>
      <PageJsonLd seo={seo} />
      <ContactPage
        page={page}
        headquarters={headquarters}
        mapLocations={mapLocations}
        pmtilesUrl={runtime.map.pmtilesUrl}
      />
    </>
  )
}
