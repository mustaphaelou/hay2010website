import type { Metadata } from "next"

import { RealisationsPage } from "@/components/realisations/realisations-page"
import { ProjectIndex } from "@/components/realisations/project-index"
import { PageJsonLd } from "@/components/seo/page-json-ld"
import { eligibleForPage } from "@/lib/content/conditioned"
import type {
  ContactCtaBlock,
  CredentialsBlock,
} from "@/lib/content/types"
import { pageMetadata } from "@/lib/seo"
import { getPublishedDomains } from "@/lib/site/domaines"
import { isPortfolioHomepageEnabled } from "@/lib/site/homepage-variant"
import {
  getPublishedCaseStudies,
  resolveCaseStudyMedia,
} from "@/lib/site/projects"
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
 * Docs/seo/seo-metadata.md §3.3 fixes the title and the closed-claim
 * description variant ships until both ONEE certificates are recorded as
 * Preuves; the description stays the page model's decided copy.
 */
export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getPublishedRubriquePage(KEY)
  return pageMetadata(seo)
}

export default async function Page({
  searchParams,
}: {
  readonly searchParams: Promise<{ readonly domaine?: string }>
}) {
  const [{ page, seo }, domains] = await Promise.all([
    getPublishedRubriquePage(KEY),
    getPublishedDomains(),
  ])
  // The route owns the selection; both renderers receive the values. The
  // conditioned-element module decides element eligibility, never route
  // reachability (ADR-0005).
  const qualifications = eligibleForPage({ kind: "rubrique", key: KEY })

  if (isPortfolioHomepageEnabled()) {
    const { domaine } = await searchParams
    const allProjects = await getPublishedCaseStudies()
    const activeDomain =
      domaine && allProjects.some((project) => project.domains?.includes(domaine))
        ? domaine
        : null
    const projects = activeDomain
      ? allProjects.filter((project) =>
          project.domains?.includes(activeDomain)
        )
      : allProjects
    const covers = await Promise.all(
      projects.map(async (project) => (await resolveCaseStudyMedia(project)).cover)
    )
    const contactCta =
      page.blocks.find(
        (block): block is ContactCtaBlock => block.kind === "contact-cta"
      ) ?? null
    const fallback =
      page.blocks.find(
        (block): block is CredentialsBlock => block.kind === "credentials"
      ) ?? null

    return (
      <>
        <PageJsonLd seo={seo} />
        <ProjectIndex
          page={page}
          projects={projects}
          covers={covers}
          domains={domains}
          activeDomain={activeDomain}
          contactCta={contactCta}
          fallback={fallback}
          qualifications={qualifications}
        />
      </>
    )
  }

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
