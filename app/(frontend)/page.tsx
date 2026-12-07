import type { Metadata } from "next"

import { PageJsonLd } from "@/components/seo/page-json-ld"
import { HomePage } from "@/components/home/home-page"
import { PortfolioHomePage } from "@/components/home/portfolio-home-page"
import { getContentSource } from "@/lib/content"
import type {
  CaseStudyDocument,
  ContentLink,
  HeroBlock,
} from "@/lib/content/types"
import { getClientLogos } from "@/lib/site/client-logos"
import { getPublishedDomains } from "@/lib/site/domaines"
import { isPortfolioHomepageEnabled } from "@/lib/site/homepage-variant"
import {
  getFeaturedCaseStudies,
  resolveCaseStudyMedia,
} from "@/lib/site/projects"
import { getPublishedRubriquePage } from "@/lib/site/rubrique-page"
import { getPublishedRubriques } from "@/lib/site/rubriques"
import { pageMetadata } from "@/lib/seo"

/**
 * Accueil — the homepage (ticket #23).
 *
 * Composition per the cahier des charges, decided as variant A
 * (docs/homepage/README.md): hero (licensed documentary image when the content
 * carries one, typographic ink fallback otherwise) → intro → domain blocks →
 * repères → réalisations teaser → text-only engagements → contact CTA. No
 * careers teaser, no news teaser, no video, no selected-project cards.
 *
 * Everything content-like comes through the one content seam: the page document
 * (copy and blocks), the published domain set (domain blocks), the media
 * record (hero photograph, only when rights-cleared) and the active Logo client
 * set of the trust strip (#68/#69; empty at launch, so the band is omitted). The
 * published set also decides whether the intro links À propos, so a closed gate
 * can never leak from the homepage.
 */

const KEY = "accueil" as const

/**
 * The rubrique-page module owns the gate, the copy guarantee and the metadata
 * resolution (SEO §3.2/§3.3). The homepage title stays the absolute brand-first
 * string `HAY2010 — <phrase>`; only the trame decisions remain in this file.
 */
export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getPublishedRubriquePage(KEY)
  return pageMetadata(seo)
}

export default async function Page() {
  const { page: homepage, seo } = await getPublishedRubriquePage(KEY)

  const source = await getContentSource()
  const portfolio = isPortfolioHomepageEnabled()
  const [domains, rubriques, clientLogos, projects] = await Promise.all([
    getPublishedDomains(),
    getPublishedRubriques(),
    getClientLogos(),
    portfolio
      ? getFeaturedCaseStudies(3)
      : Promise.resolve<readonly CaseStudyDocument[]>([]),
  ])

  const heroBlock =
    homepage.blocks.find(
      (block): block is HeroBlock => block.kind === "hero"
    ) ?? null

  // Only a rights-cleared record leaves the seam; otherwise the hero falls back
  // to type on ink — never to a stock, generated or placeholder image.
  const heroMedia = heroBlock?.mediaId
    ? await source.getMedia(heroBlock.mediaId)
    : null

  // The intro link is code-owned and gated by the published set: while À propos
  // is closed the homepage renders no link to it (docs/build/content-seam.md §5).
  const aPropos = rubriques.find((rubrique) => rubrique.key === "a-propos")
  const aProposLink: ContentLink | null = aPropos
    ? { label: aPropos.navLabel, href: aPropos.href }
    : null

  if (portfolio) {
    // Only cleared covers leave the seam; a project without one renders the
    // typographic card panel instead of a placeholder image.
    const covers = await Promise.all(
      projects.map(async (project) => (await resolveCaseStudyMedia(project)).cover)
    )
    return (
      <>
        <PageJsonLd seo={seo} />
        <PortfolioHomePage
          page={homepage}
          domains={domains}
          heroMedia={heroMedia}
          aProposLink={aProposLink}
          clientLogos={clientLogos}
          projects={projects}
          covers={covers}
        />
      </>
    )
  }

  return (
    <>
      <PageJsonLd seo={seo} />
      <HomePage
        page={homepage}
        domains={domains}
        heroMedia={heroMedia}
        aProposLink={aProposLink}
        clientLogos={clientLogos}
      />
    </>
  )
}
