import type { Metadata } from "next"

import { PageJsonLd } from "@/components/seo/page-json-ld"
import { HomePage } from "@/components/home/home-page"
import { getContentSource } from "@/lib/content"
import type { ContentLink, HeroBlock } from "@/lib/content/types"
import { getClientLogos } from "@/lib/site/client-logos"
import { getPublishedDomains } from "@/lib/site/domaines"
import { getPublishedRubriquePage } from "@/lib/site/rubrique-page"
import { getPublishedRubriques } from "@/lib/site/rubriques"
import {
  getFeaturedCaseStudies,
  getOngoingCaseStudies,
  resolveCaseStudyMedia,
} from "@/lib/site/projects"
import { pageMetadata } from "@/lib/seo"

/**
 * Accueil — the single homepage renderer (#156/#157).
 *
 * The homepage's two orders are content-driven: the hero, the optional logo
 * band, the intro, Domaines d'activité and the one ink proof band are fixed;
 * the completed Réalisation tile grid moves ahead of the intro from the first
 * published completed project, replacing the « Références sur demande »
 * fallback in place. From #162 the conditional « Chantiers en cours » band
 * renders ongoing records after the completed tiles (state B) or after the
 * fallback (state A); an ongoing record alone never flips the state. Everything
 * content-like comes through the content seam.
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
  const [domains, rubriques, clientLogos, projects, ongoingProjects] =
    await Promise.all([
      getPublishedDomains(),
      getPublishedRubriques(),
      getClientLogos(),
      getFeaturedCaseStudies(3),
      getOngoingCaseStudies(2),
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

  // Only cleared covers leave the seam; a project without one renders the navy
  // typographic tile field instead of a placeholder image. Completed tiles and
  // ongoing Chantiers en cours are separate bands with their own cover lists.
  const [covers, ongoingCovers] = await Promise.all([
    Promise.all(
      projects.map(
        async (project) => (await resolveCaseStudyMedia(project)).cover
      )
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
      <HomePage
        page={homepage}
        domains={domains}
        heroMedia={heroMedia}
        aProposLink={aProposLink}
        clientLogos={clientLogos}
        projects={projects}
        covers={covers}
        ongoingProjects={ongoingProjects}
        ongoingCovers={ongoingCovers}
      />
    </>
  )
}
