import type { Metadata } from "next"

import { ProjectIndex } from "@/components/realisations/project-index"
import { PageJsonLd } from "@/components/seo/page-json-ld"
import { pageMetadata } from "@/lib/seo"
import { getPublishedDomains } from "@/lib/site/domaines"
import {
  getPublishedCaseStudies,
  resolveCaseStudyMedia,
  selectCompletedCaseStudies,
  selectOngoingCaseStudies,
} from "@/lib/site/projects"
import { getPublishedRubriquePage } from "@/lib/site/rubrique-page"

/**
 * /realisations — the single Réalisations index on the Bloc Trame (#156/#158).
 *
 * One renderer serves every publication state from the seam: zero published
 * Réalisation renders the approved « Références sur demande. » fallback; from
 * the first published fiche the tile grid appears; the domain tab switch is
 * generated only once two Domaines d'activité carry a published Réalisation.
 * `?domaine=` is the server-side filter — a link, never client state — and is
 * ignored while the tab switch does not exist.
 *
 * The publication gate, copy guarantee and metadata resolution belong to the
 * rubrique-page module (docs/build/content-seam.md §5): the gate runs before
 * the document is read. Media covers go through the rights gate
 * (`resolveCaseStudyMedia`), never straight from the record.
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
  readonly searchParams: Promise<
    Readonly<Record<string, string | string[] | undefined>>
  >
}) {
  const [{ page, seo }, domains, allProjects, query] = await Promise.all([
    getPublishedRubriquePage(KEY),
    getPublishedDomains(),
    getPublishedCaseStudies(),
    searchParams,
  ])

  // #156/#162: completed Réalisations and ongoing Chantiers en cours are two
  // distinct bands. Tabs, the `?domaine=` filter and the fallback key on the
  // completed set only; the ongoing band is shown above them, unfiltered.
  const completedProjects = selectCompletedCaseStudies(allProjects)
  const ongoingProjects = selectOngoingCaseStudies(allProjects)

  // Tabs exist only at two Domaines d'activité with published completed
  // Réalisations (#156 "Réalisations index"). The set is computed from the full
  // completed corpus, never from the filtered slice, so an active filter cannot
  // remove the tab switch itself.
  const filterableDomains = domains.filter((domain) =>
    completedProjects.some((project) => project.domains?.includes(domain.slug))
  )
  const requested =
    typeof query.domaine === "string" ? query.domaine.trim() : null
  const activeDomain =
    filterableDomains.length >= 2 &&
    requested &&
    filterableDomains.some((domain) => domain.slug === requested)
      ? requested
      : null

  const projects = activeDomain
    ? completedProjects.filter((project) =>
        project.domains?.includes(activeDomain)
      )
    : completedProjects

  // Only cleared media leaves the seam: a project without a rights-cleared
  // cover gets `null` and renders the navy typographic tile field.
  const [covers, ongoingCovers] = await Promise.all([
    Promise.all(
      projects.map(async (project) => (await resolveCaseStudyMedia(project)).cover)
    ),
    Promise.all(
      ongoingProjects.map(
        async (project) => (await resolveCaseStudyMedia(project)).cover
      )
    ),
  ])

  return (
    <>
      <PageJsonLd seo={seo} />
      <ProjectIndex
        page={page}
        projects={projects}
        covers={covers}
        ongoingProjects={ongoingProjects}
        ongoingCovers={ongoingCovers}
        domains={domains}
        tabs={filterableDomains}
        activeDomain={activeDomain}
      />
    </>
  )
}
