import { LegalIdentityBlock } from "@/components/site/legal-identity"
import { LegalParagraphText } from "@/components/site/legal-text"
import { SectionBand } from "@/components/site/section-band"
import { LAST_REVIEWED_LABEL } from "@/lib/legal/identity"
import { frenchTypography } from "@/lib/legal/typography"
import type {
  LegalBlock,
  LegalDocument,
  LegalTableBlock,
} from "@/lib/legal/types"

/**
 * The legal-notice renderer (ticket #28): one narrow printed-document column in
 * the site shell, sections numbered in code so the approved copy carries no
 * fragile section numbers, and no component of its own outside the brand
 * palette (ink / paper / body / line / orange / copper). Since ticket #161 the
 * page opens with the shared SectionBand header band (trame §4, ADR-0007,
 * #156): eyebrow, the approved title as the claim, the existing review date as
 * its one proof line; the numbered prose and the focusable table region follow
 * untouched inside the 62 ch trame measure.
 *
 * It renders `LegalDocument` data only. The data is code-owned (`lib/legal/`),
 * never fetched from the content source, which is what makes the identity
 * block and the approved prose impossible to edit from the admin (#30).
 *
 * Typography follows the shared scale (#67, audit F6/F7): the page takes the
 * fluid `max-w-page` / `px-gutter` / `py-section` shell, body copy reads at the
 * 15–17 px `text-copy` role instead of 13/14 px, and the section numbers are
 * tabular so they stay on one grid. Spacing and borders are logical
 * (`mbs-*`, `ps-*`, `border-s-*`, `border-be`) so the page mirrors correctly in
 * a right-to-left reading direction.
 */

const bodyClassName = "text-copy text-body"
const sectionHeadingClassName = "text-lead text-ink tabular-nums"
const subsectionHeadingClassName = "text-heading text-ink tabular-nums"

function LegalTable({ block }: { readonly block: LegalTableBlock }) {
  const caption = frenchTypography(block.caption)
  return (
    /*
     * The wrapper scrolls horizontally below 34 rem; a scrollable region must
     * be reachable by keyboard (WCAG 2.1.1, axe `scrollable-region-focusable`),
     * so it is a named, focusable region. The screen-reader caption names it.
     *
     * The region carries its own padding: the focus ring is drawn 2 px outside
     * the region (globals.css, 2 px / 2 px), so without the padding it would
     * hug the first and last letters. Padding sits inside the scroll box, so it
     * travels with the content instead of clipping it.
     */
    <div
      role="region"
      aria-label={caption}
      tabIndex={0}
      className="mbs-6 overflow-x-auto rounded-[var(--radius-control)] bg-paper p-3"
    >
      <table className="w-full min-w-[34rem] border-collapse text-start text-copy text-body">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-be border-line-strong">
            {block.head.map((cell) => (
              <th
                key={cell}
                scope="col"
                className="py-3 pe-4 text-start align-bottom font-medium text-ink last:pe-0"
              >
                {frenchTypography(cell)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.rows.map((row, rowIndex) => (
            <tr
              key={`row-${rowIndex}`}
              className="border-be border-line last:border-be-0"
            >
              {row.map((cell, cellIndex) => (
                <td
                  key={`cell-${cellIndex}`}
                  className="py-3.5 pe-4 align-top tabular-nums last:pe-0"
                >
                  {frenchTypography(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/**
 * Render the blocks of one section. Subsection numbers are derived here
 * (`2.1`, `2.2`, …) instead of being typed into the approved copy, so the
 * headings stay stable if a section is ever added.
 */
function SectionBlocks({
  blocks,
  sectionNumber,
}: {
  readonly blocks: readonly LegalBlock[]
  readonly sectionNumber: number
}) {
  return (
    <>
      {blocks.map((block, index) => {
        switch (block.kind) {
          case "paragraphs":
            return (
              <div key={index} className="mbs-5 flex flex-col gap-4">
                {block.items.map((paragraph, paragraphIndex) => (
                  <p key={paragraphIndex} className={bodyClassName}>
                    <LegalParagraphText paragraph={paragraph} />
                  </p>
                ))}
              </div>
            )
          case "list":
            return (
              <ul
                key={index}
                className={`mbs-5 list-disc space-y-2 ps-5 ${bodyClassName}`}
              >
                {block.items.map((paragraph, paragraphIndex) => (
                  <li key={paragraphIndex}>
                    <LegalParagraphText paragraph={paragraph} />
                  </li>
                ))}
              </ul>
            )
          case "last-reviewed":
            return (
              <p key={index} className={`mbs-5 ${bodyClassName}`}>
                {frenchTypography("Dernière mise à jour :")}{" "}
                {LAST_REVIEWED_LABEL}.
              </p>
            )
          case "identity":
            return <LegalIdentityBlock key={index} variant={block.variant} />
          case "table":
            return <LegalTable key={index} block={block} />
          case "subsection": {
            // Pure derivation (no render-time mutation): the n-th subsection
            // of this section is `2.1`, `2.2`, …
            const subsectionNumber =
              blocks
                .slice(0, index)
                .filter((candidate) => candidate.kind === "subsection").length +
              1
            return (
              <div key={index} className="mbs-8">
                <h3 className={subsectionHeadingClassName}>
                  {`${sectionNumber}.${subsectionNumber} `}
                  {frenchTypography(block.heading)}
                </h3>
                <SectionBlocks
                  blocks={block.blocks}
                  sectionNumber={sectionNumber}
                />
              </div>
            )
          }
        }
      })}
    </>
  )
}

/** A complete legal page: title, review date, intro and numbered sections. */
export function LegalPage({ document }: { readonly document: LegalDocument }) {
  return (
    <article className="mx-auto w-full max-w-page px-gutter py-section">
      <div className="mx-auto max-w-[62ch]">
        {/* Trame §4 / ADR-0007 / #156: one header band — eyebrow, the approved
            title as the claim, the existing review date as the one proof line
            — then the numbered prose the page already had. No CTA, no tile. */}
        <section aria-labelledby="legal-document-title">
          <SectionBand
            id="legal-document-title"
            level={1}
            size="display"
            eyebrow="Informations légales"
            claim={frenchTypography(document.title)}
            proof={
              <>
                {frenchTypography("Dernière mise à jour :")}{" "}
                {LAST_REVIEWED_LABEL}
              </>
            }
          />
        </section>

        {document.intro ? (
          <div className="mbs-8 flex flex-col gap-4">
            {document.intro.map((paragraph, index) => (
              <p key={index} className={bodyClassName}>
                <LegalParagraphText paragraph={paragraph} />
              </p>
            ))}
          </div>
        ) : null}

        <hr className="mbs-10 border-line" />

        <div className="mbs-10 flex flex-col gap-12">
          {document.sections.map((section, index) => (
            <section
              key={section.id ?? section.heading}
              id={section.id}
              className="scroll-mbs-28"
            >
              <h2 className={sectionHeadingClassName}>
                {index + 1}. {frenchTypography(section.heading)}
              </h2>
              <SectionBlocks
                blocks={section.blocks}
                sectionNumber={index + 1}
              />
            </section>
          ))}
        </div>
      </div>
    </article>
  )
}
