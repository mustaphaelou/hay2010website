import type { DomainDocument, PageDocument } from "@/lib/content/types"

import { DomaineList } from "@/components/domaines/domaine-list"

/**
 * The `/domaines-activite` index body.
 *
 * Short presentation from the page document, then the published-domain list.
 * The index deliberately carries no card grid, no calls to action that the
 * content does not define, and no mention of a gated domain: the list is
 * whatever the seam publishes (docs/build/content-seam.md §5).
 *
 * The page uses the shared shell (`max-w-page` + `px-gutter` + `py-section`)
 * and the shared type roles, so moving between Accueil and this index never
 * shifts a margin or rescales a paragraph (#57).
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
  const showsDomainList = page.blocks.some((block) => block.kind === "domaines")

  return (
    <article className="mx-auto max-w-page px-gutter py-section">
      <div className="max-w-[46rem]">
        <h1 className="text-display text-balance">{page.title}</h1>

        {paragraphs.length > 0 ? (
          <div className="mbs-8 flex flex-col gap-5">
            {paragraphs.map((paragraph, index) => (
              <p
                key={paragraph}
                className={
                  index === 0 ? "text-lead text-ink" : "text-copy text-body"
                }
              >
                {paragraph}
              </p>
            ))}
          </div>
        ) : null}
      </div>

      {showsDomainList ? <DomaineList domains={domains} /> : null}
    </article>
  )
}
