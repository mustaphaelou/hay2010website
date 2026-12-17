import type { Metadata } from "next"

import { ProjectFiche } from "@/components/realisations/project-fiche"
import { PageJsonLd } from "@/components/seo/page-json-ld"
import { pageMetadata } from "@/lib/seo"
import { getPublishedDomains } from "@/lib/site/domaines"
import { requirePublishedCaseStudy } from "@/lib/site/gates"
import {
  getCompletedCaseStudies,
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
  const [{ cover, gallery }, domains, completedProjects] = await Promise.all([
    resolveCaseStudyMedia(project),
    getPublishedDomains(),
    getCompletedCaseStudies(),
  ])

  // Related fiches are content-computed: other published completed
  // Réalisations sharing a Domaine d'activité with this one, at most three
  // (#156 "Fiche Réalisation", #162 completed-only). An ongoing Chantier en
  // cours is never related proof, and an unpublished or unknown slug never
  // appears because the seam only returns the published set.
  const related = completedProjects
    .filter(
      (other) =>
        other.slug !== project.slug &&
        (other.domains ?? []).some((domain) =>
          project.domains?.includes(domain)
        )
    )
    .slice(0, 3)
  const relatedCovers = await Promise.all(
    related.map(
      async (other) => (await resolveCaseStudyMedia(other)).cover
    )
  )

  return (
    <>
      <PageJsonLd seo={projectPageSeo(project)} />
      <ProjectFiche
        project={project}
        cover={cover}
        gallery={gallery}
        domains={domains}
        related={related}
        relatedCovers={relatedCovers}
      />
    </>
  )
}
