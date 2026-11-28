import type { Metadata } from "next"

import { CareersPage } from "@/components/careers/careers-page"
import { PageJsonLd } from "@/components/seo/page-json-ld"
import {
  getCareersApplicationState,
  getCareersMetadataDescription,
  getOpenJobs,
  isPrivacyPolicyPublished,
} from "@/lib/site/careers"
import { pageMetadata } from "@/lib/seo"
import { getPublishedRubriquePage } from "@/lib/site/rubrique-page"

/**
 * Carrières — the footer-only utility page (IA §Navigation). It is never in the
 * primary navigation; the footer and the drawer's utility list derive the link
 * from the published utility set, so the gate and the link cannot disagree.
 *
 * The page explains the company and how to apply by email, lists the current
 * openings inline from the content source (no detail route, no `JobPosting`
 * structured data), and renders the application section according to the F-113
 * gate: questions to `contact@` (no CV invitation) until the CNDP authorization
 * covers `recrutement@`, then the careers mailbox with the approved notice
 * (forms doc §4.4/§4.9). No form, no upload: the mailbox is the record (§4.3).
 *
 * Metadata is the approved unique title/description (SEO doc §3.3); the
 * description that invites a spontaneous application only renders once the gate
 * is open, so the head never carries a gated claim.
 */

/**
 * The F-113 state decides the approved description, so it is resolved first.
 * The rubrique-page module owns the gate, the copy guarantee and the SEO
 * resolution; its explicit description override wins over the page document, so
 * no owner-editable wording can reach the head.
 */
export async function generateMetadata(): Promise<Metadata> {
  const application = await getCareersApplicationState()
  const { seo } = await getPublishedRubriquePage("carrieres", {
    description: getCareersMetadataDescription(application),
  })
  return pageMetadata(seo)
}

export default async function Page() {
  const application = await getCareersApplicationState()
  const { page, seo } = await getPublishedRubriquePage("carrieres", {
    description: getCareersMetadataDescription(application),
  })

  const [jobs, privacyPublished] = await Promise.all([
    getOpenJobs(),
    isPrivacyPolicyPublished(),
  ])

  return (
    <>
      <PageJsonLd seo={seo} />
      <CareersPage
        document={page}
        jobs={jobs}
        application={application}
        privacyPublished={privacyPublished}
      />
    </>
  )
}
