import type { Metadata } from "next"

import {
  AProposChapter,
  AProposContactCta,
  AProposIdentity,
  AProposProof,
} from "./sections"
import { PageJsonLd } from "@/components/seo/page-json-ld"
import type {
  ContactCtaBlock,
  ContentLink,
  IntroBlock,
  PageDocument,
  SectionsBlock,
} from "@/lib/content/types"
import { pageMetadata } from "@/lib/seo"
import { getPublishedRubriquePage } from "@/lib/site/rubrique-page"
import { getRubrique, getRubriqueDecision } from "@/lib/site/rubriques"

/**
 * À propos — the institutional page (ticket #25), on the Bloc Trame (#156, #160).
 *
 * The Trame order is code-owned: one section header band (identity and
 * positioning) → the three chapters, ink/paper alternating → the cleared proof
 * spec list → the closing contact band. Copy is content-owned
 * (`content/fixtures/site.ts` today, CMS from #29/#30); the cleared claims
 * (experience line, base, gérant line) stay code-owned in
 * `lib/site/company.ts` / `lib/site/facts.ts`. No history claim, no team block,
 * no photograph and no certification claim is rendered while the facts register
 * gates them.
 */

const KEY = "a-propos" as const

/**
 * Extension point — the canonical certifications link (documented for the P2
 * « Références et partenaires » ticket).
 *
 * IA §Références et partenaires: certifications and agréments live canonically
 * in that P2 rubrique, and À propos carries a short link to it. At P1 the
 * rubrique is closed and has no page document, so this returns `null` and the
 * qualité/sécurité/conformité block renders no link at all — never a link to an
 * unpublished or unbuilt route.
 *
 * When the rubrique ships, publishing it in the content source AND giving it a
 * page document is enough for the link to appear: no code change is needed, and
 * the gate stays authoritative. The link is code-owned (registry label and
 * href), not a CMS field, so the owner can never point it somewhere else.
 */
async function getCertificationsLink(): Promise<ContentLink | null> {
  // One Publication decision, including the required page document: a closed
  // rubrique, a missing Published revision or a missing document all mean no
  // link. While the gate is closed this returns null and renders no link.
  const decision = await getRubriqueDecision("references-et-partenaires")
  if (decision.status !== "public") return null

  const rubrique = getRubrique("references-et-partenaires")
  return { label: rubrique.title, href: rubrique.href }
}

/**
 * The rubrique-page module owns the gate, the copy guarantee and the metadata
 * resolution (SEO §3.2/§3.3). The keyword-led title phrase stays the code-owned
 * launch default (SEO §3.3 adapted to `/a-propos`); the description stays the
 * page model's decided copy.
 */
export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getPublishedRubriquePage(KEY)
  return pageMetadata(seo)
}

/** A chapter block that can actually render (DEV-006: never a placeholder). */
type RenderableChapter = SectionsBlock & { readonly title: string }

function isRenderableChapter(
  block: PageDocument["blocks"][number]
): block is RenderableChapter {
  return (
    block.kind === "sections" &&
    typeof block.title === "string" &&
    block.title.length > 0 &&
    block.items.length > 0
  )
}

function isIntro(block: PageDocument["blocks"][number]): block is IntroBlock {
  return block.kind === "intro"
}

function isContactCta(
  block: PageDocument["blocks"][number]
): block is ContactCtaBlock {
  return block.kind === "contact-cta"
}

export default async function Page() {
  const [{ page, seo }, certificationsLink] = await Promise.all([
    getPublishedRubriquePage(KEY),
    getCertificationsLink(),
  ])
  const intro = page.blocks.find(isIntro)
  const chapters = page.blocks.filter(isRenderableChapter)
  const contactCta = page.blocks.find(isContactCta)

  return (
    <>
      <PageJsonLd seo={seo} />
      {intro ? <AProposIdentity title={page.title} block={intro} /> : null}

      {chapters.map((block, chapterIndex) => {
        // Trame order (spec §"Static rubriques"): activity/perimeter first,
        // then mission/vision/values, then qualité/sécurité/conformité.
        // Design-owned trame rhythm: ink activity band, paper values, ink
        // compliance band. The content source never carries design decisions.
        const tone = chapterIndex % 2 === 0 ? "ink" : "paper"

        return (
          <AProposChapter
            key={`sections-${chapterIndex}`}
            title={block.title}
            items={block.items}
            index={chapterIndex}
            tone={tone}
            // The trame's third chapter is the qualité/sécurité/conformité
            // block, where IA §Références places the canonical certifications
            // link once that P2 page is live.
            certifications={
              chapterIndex === 2 ? (certificationsLink ?? undefined) : undefined
            }
          />
        )
      })}

      <AProposProof />

      {contactCta ? <AProposContactCta block={contactCta} /> : null}
    </>
  )
}
