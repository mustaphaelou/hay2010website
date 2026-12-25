import type { Metadata } from "next"

import { ProjectIndex } from "@/components/realisations/project-index"
import { PageJsonLd } from "@/components/seo/page-json-ld"
import { pageMetadata } from "@/lib/seo"
import { getRealisationsIndexCards } from "@/lib/site/project-cards"
import { getPublishedRubriquePage } from "@/lib/site/rubrique-page"

/**
 * /realisations — the single Réalisations index on the Bloc Trame (#156/#158).
 *
 * One renderer serves every publication state from the seam: zero published
 * Réalisation renders the approved « Références sur demande. » fallback; from
 * the first published fiche the image-led card carousel appears; the tab switch is
 * generated only once two Domaines d'activité carry a published Réalisation.
 * `?domaine=` is the server-side filter — a link, never client state — and is
 * ignored while the tab switch does not exist.
 *
 * The publication gate, copy guarantee and metadata resolution belong to the
 * rubrique-page module (docs/build/content-seam.md §5): the gate runs before
 * the document is read. Card selection, tab assembly and rights-cleared cover
 * resolution belong to `lib/site/project-cards.ts`.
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
  const query = await searchParams
  const requested =
    typeof query.domaine === "string" ? query.domaine : null
  const [{ page, seo }, indexCards] = await Promise.all([
    getPublishedRubriquePage(KEY),
    getRealisationsIndexCards(requested),
  ])

  return (
    <>
      <PageJsonLd seo={seo} />
      <ProjectIndex
        page={page}
        completedCards={indexCards.completed}
        ongoingCards={indexCards.ongoing}
        tabs={indexCards.tabs}
        activeDomain={indexCards.activeDomain}
      />
    </>
  )
}
