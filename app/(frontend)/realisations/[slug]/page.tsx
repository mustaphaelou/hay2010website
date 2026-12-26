import type { Metadata } from "next"

import { ProjectFiche } from "@/components/realisations/project-fiche"
import { PageJsonLd } from "@/components/seo/page-json-ld"
import { pageMetadata } from "@/lib/seo"
import { getPublishedDomains } from "@/lib/site/domaines"
import { requirePublishedCaseStudy } from "@/lib/site/gates"
import { getRelatedCaseStudyCardsForProject } from "@/lib/site/project-cards"
import {
  getPublishedCaseStudy,
  projectPageSeo,
  resolveCaseStudyMedia,
} from "@/lib/site/projects"

type Params = { readonly slug: string }

/**
 * /realisations/{slug} — one published Réalisation (portfolio prototype).
 *
 * The gate is the seam read (`requirePublishedCaseStudy`), not a code constant:
 * the family opens on the first published project and every record keeps its
 * client permission and media rights. The page calls the guard in the render
 * path so a missing record renders the server-side branded 404; metadata only
 * reads the record and returns a noindex fallback, never `notFound()` — the
 * metadata pass cannot render the not-found boundary (see the live 404 finding
 * in docs/analysis/frontend-analysis-2026-12-05.md).
 */
export async function generateMetadata({
  params,
}: {
  readonly params: Promise<Params>
}): Promise<Metadata> {
  const { slug } = await params
  const project = await getPublishedCaseStudy(slug)
  if (!project) {
    return {
      title: "Réalisation introuvable",
      robots: { index: false, follow: false },
    }
  }
  return pageMetadata(projectPageSeo(project))
}

export default async function Page({
  params,
}: {
  readonly params: Promise<Params>
}) {
  const { slug } = await params
  const project = await requirePublishedCaseStudy(slug)
  const [{ cover, gallery }, domains, relatedCards] = await Promise.all([
    resolveCaseStudyMedia(project),
    getPublishedDomains(),
    getRelatedCaseStudyCardsForProject(project),
  ])

  return (
    <>
      <PageJsonLd seo={projectPageSeo(project)} />
      <ProjectFiche
        project={project}
        cover={cover}
        gallery={gallery}
        domains={domains}
        relatedCards={relatedCards}
      />
    </>
  )
}
