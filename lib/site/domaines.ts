/**
 * Domaine d'activité helpers — the domain children of `/domaines-activite`.
 *
 * Domains are content documents, not navigation entries (the flat row has no
 * dropdowns). Their five canonical slugs and CDC titles live in the content
 * source (`content/fixtures/site.ts` today, the CMS from #30), while the
 * route pattern is code-owned here.
 *
 * `listPublishedDomains` / `getDomain` already apply the gate inside the
 * content source: a closed domain is absent from listings and returns `null`,
 * so the domain index and the `[slug]` route cannot leak a gated page.
 */
import { getContentSource } from "@/lib/content"
import type {
  CaseStudyDocument,
  DomainDocument,
  DomainSlug,
} from "@/lib/content/types"
import { resolvePageSeo, type PageSeo } from "@/lib/seo"
import {
  getPublishedCaseStudies,
  isOngoingCaseStudy,
} from "@/lib/site/projects"

/** Route prefix of the domain child pages (code-owned). */
export const DOMAINES_ROUTE = "/domaines-activite"

/** Canonical route of a domain page. */
export function getDomainPath(slug: DomainSlug): string {
  return `${DOMAINES_ROUTE}/${slug}`
}

/** Published domains, in the content source's CDC order. */
export async function getPublishedDomains(): Promise<
  readonly DomainDocument[]
> {
  const source = await getContentSource()
  return source.listPublishedDomains()
}

/** A published domain by slug, or `null` when the gate is closed/unknown. */
export async function getPublishedDomain(
  slug: DomainSlug
): Promise<DomainDocument | null> {
  const source = await getContentSource()
  return source.getDomain(slug)
}

/** Resolve a published domain document's metadata (no extra seam read). */
export function domainPageSeo(domain: DomainDocument): PageSeo {
  return resolvePageSeo({
    path: getDomainPath(domain.slug),
    phrase: domain.title,
    description: domain.description,
  })
}

/** Maximum number of related Réalisations a Domaine detail page shows. */
export const RELATED_REALISATIONS_LIMIT = 3

/**
 * The pure related-Réalisations selection (#156/#159).
 *
 * A related match is a published case study whose `domains` relation names
 * this Domaine. The seam's list order is the display order (featured first,
 * then newest); the band is capped at three. No match yields `[]`, and the
 * caller then omits the band — never an empty grid or a placeholder.
 *
 * The source is the public case-study set from the one Publication decision
 * (`getPublishedCaseStudies()`), completed Réalisations and ongoing Chantiers
 * en cours alike. Since #162 the related band selects completed Réalisations
 * only: an en-cours record is never proof of a Réalisation and never displaces
 * one. This selection is not a gate: it filters the already-public set.
 */
export function selectRelatedCaseStudies(
  projects: readonly CaseStudyDocument[],
  slug: DomainSlug,
  limit: number = RELATED_REALISATIONS_LIMIT
): readonly CaseStudyDocument[] {
  return projects
    .filter(
      (project) =>
        !isOngoingCaseStudy(project) &&
        (project.domains?.includes(slug) ?? false)
    )
    .slice(0, Math.max(0, limit))
}

/**
 * Published completed Réalisations of one Domaine, at most three, in seam
 * order. Reads the content seam only — the route and sitemap gates stay the
 * page selector's (`getPublishedDomain`) and the seam's published list.
 */
export async function getRelatedCaseStudies(
  slug: DomainSlug,
  limit: number = RELATED_REALISATIONS_LIMIT
): Promise<readonly CaseStudyDocument[]> {
  return selectRelatedCaseStudies(await getPublishedCaseStudies(), slug, limit)
}
