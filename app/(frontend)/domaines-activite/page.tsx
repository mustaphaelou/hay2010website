import type { Metadata } from "next"

import { DomainCardCarousel } from "@/components/domaines/domain-card-carousel"
import { PageJsonLd } from "@/components/seo/page-json-ld"
import { Band } from "@/components/site/band"
import { SectionBand } from "@/components/site/section-band"
import { pageMetadata } from "@/lib/seo"
import { getPublishedDomains } from "@/lib/site/domaines"
import { getPublishedRubriquePage } from "@/lib/site/rubrique-page"

/**
 * Unique title, description and canonical URL for the index (#22, #32). The
 * rubrique-page module owns the gate, the copy guarantee and the metadata
 * resolution; this route only composes the index with the published domains.
 */
export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getPublishedRubriquePage("domaines-activite")
  return pageMetadata(seo)
}

/**
 * Nos domaines d'activité — index (ticket #22).
 *
 * The gate is enforced by the rubrique-page module before the document is read.
 * The presentation and the list are content: the page document supplies the copy
 * and the ordering block, the one Publication decision supplies exactly the
 * public domains (`getPublishedDomains`), so a gated domain is absent from the
 * index by construction. A page with no published domain renders no empty
 * carousel and no placeholder.
 */
export default async function Page() {
  const [{ page, seo }, domains] = await Promise.all([
    getPublishedRubriquePage("domaines-activite"),
    getPublishedDomains(),
  ])

  const paragraphs = page.blocks.flatMap((block) =>
    block.kind === "intro" ? block.paragraphs : []
  )
  const [lead, ...rest] = paragraphs
  const showsDomainList = page.blocks.some((block) => block.kind === "domaines")

  return (
    <>
      <PageJsonLd seo={seo} />
      <Band
        tone="surface"
        labelledBy="domaines-activite-titre"
        bleed={
          showsDomainList && domains.length > 0 ? (
            <DomainCardCarousel
              ariaLabel="Domaines d’activité"
              headingLevel={2}
              className="mbs-10"
              domains={domains}
            />
          ) : undefined
        }
      >
        <SectionBand
          id="domaines-activite-titre"
          eyebrow="Domaines d’activité"
          claim={page.title}
          proof={lead}
          level={1}
          size="display"
        />

        {rest.length > 0 ? (
          <div className="mx-auto mbs-8 flex max-w-[62ch] flex-col items-center gap-5 text-center">
            {rest.map((paragraph) => (
              <p key={paragraph} className="text-copy text-body">
                {paragraph}
              </p>
            ))}
          </div>
        ) : null}
      </Band>
    </>
  )
}
