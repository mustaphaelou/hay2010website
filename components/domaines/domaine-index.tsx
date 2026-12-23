import type { DomainDocument, PageDocument } from "@/lib/content/types"

import { DomaineList } from "@/components/domaines/domaine-list"
import { Band } from "@/components/site/band"
import { SectionBand } from "@/components/site/section-band"

/**
 * The `/domaines-activite` index body.
 *
 * One band, opened by the shared section header grammar — eyebrow, the page's
 * h1 claim, its approved proof line — followed by the shared
 * `DomainCardCarousel` of published Domaines. The cards carry the approved
 * summary and the two real actions (the Domaine page and Contact); the page
 * itself invents no extra call to action.
 *
 * The list is whatever the seam publishes (docs/build/content-seam.md §5): a
 * gated domain never reaches this component. A page with no published domain
 * renders no empty carousel and no placeholder.
 */
export function DomaineIndex({
  page,
  domains,
}: {
  readonly page: PageDocument
  readonly domains: readonly DomainDocument[]
}) {
  const paragraphs = page.blocks.flatMap((block) =>
    block.kind === "intro" ? block.paragraphs : []
  )
  const [lead, ...rest] = paragraphs
  const showsDomainList = page.blocks.some((block) => block.kind === "domaines")

  return (
    <Band
      tone="surface"
      labelledBy="domaines-activite-titre"
      bleed={
        showsDomainList && domains.length > 0 ? (
          <DomaineList domains={domains} />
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
  )
}
