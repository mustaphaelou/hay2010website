import type { Metadata } from "next"

import { DomainePage } from "@/components/domaines/domaine-page"
import { PageJsonLd } from "@/components/seo/page-json-ld"
import { eligibleForPage } from "@/lib/content/conditioned"
import { pageMetadata } from "@/lib/seo"
import {
  domainPageSeo,
  getPublishedDomain,
  getRelatedCaseStudies,
} from "@/lib/site/domaines"
import { requirePublishedDomain } from "@/lib/site/gates"
import { resolveCaseStudyCovers } from "@/lib/site/projects"

/**
 * A published domaine d'activité page (ticket #22).
 *
 * The route already existed as a gate-guarded stub from #21; this ticket adds
 * the CDC trame from content. `requirePublishedDomain` is the render guard and
 * asks the one Publication decision (code-owned Domaine gate, Published
 * revision, required page document) through its state snapshot: a closed gate
 * and an unknown slug both answer not public, so the route cannot leak a
 * gated page. The proxy layer rewrites both to the branded 404 document before
 * rendering
 * (docs/build/content-seam.md §5).
 *
 * Published domain pages are rendered per request from the runtime content
 * source (#80): there is deliberately no `generateStaticParams`, because
 * enumerating the slugs at build would query the content provider (and fail, or
 * bake a corpus) in the database-free image build. A request for a gated domain
 * is rewritten to the 404 by `proxy.ts` before rendering.
 */
/**
 * Unique title, description and canonical URL per domain page (#32).
 * The metadata input is the same Publication decision as the guard
 * (`getPublishedDomain`, via the shared render-pass view): only a public
 * Domaine yields a document. The domain document owns the phrase and the
 * decided description; a document without a description falls back to the
 * generated metadata default.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const domain = await getPublishedDomain(slug)
  return domain ? pageMetadata(domainPageSeo(domain)) : {}
}

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const domain = await requirePublishedDomain(slug)
  const seo = domainPageSeo(domain)
  // The page owns the selection; the renderer only renders the values. The
  // conditioned-element module decides element eligibility, never route
  // reachability (ADR-0005).
  const claims = eligibleForPage({ kind: "domaine", slug })

  // #156/#159: the related band is content-computed, not a content block.
  // Only the published completed Réalisations of this Domaine leave the seam;
  // an empty selection is passed through and the band is omitted.
  const related = await getRelatedCaseStudies(domain.slug)
  const relatedCovers = await resolveCaseStudyCovers(related)

  return (
    <>
      <PageJsonLd seo={seo} />
      <DomainePage
        domain={domain}
        claims={claims}
        related={related}
        relatedCovers={relatedCovers}
      />
    </>
  )
}
