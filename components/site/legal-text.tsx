import Link from "next/link"
import type { ReactNode } from "react"

import type { LegalInline, LegalParagraph } from "@/lib/legal/types"

/**
 * French typography for the code-owned legal copy (project rule: typographic
 * apostrophes, non-breaking space before `: ; ? !` and inside « »).
 *
 * The approved copy in the decision documents is plain text. Rather than hide
 * invisible non-breaking spaces in forty paragraphs of source data, the
 * renderer normalises visible text at the boundary — links, mailboxes and
 * URLs are never transformed.
 */
export function frenchTypography(text: string): string {
  return text
    .replace(/ ([:;?!])/g, "\u00a0$1")
    .replace(/« /g, "«\u00a0")
    .replace(/ »/g, "\u00a0»")
}

/**
 * The one link style on a legal page (copper on paper, brand direction §2.2).
 *
 * Shared by the inline links, the identity mailboxes and the site link on both
 * legal pages. The colour and the rule ease over the 150 ms brand budget on a
 * fine pointer, the press drops the opacity, and a phone tap never flashes the
 * browser's tap highlight (#67). Only the two properties the link changes are
 * named — never `all`.
 */
export const legalLinkClassName =
  "font-medium text-electric-deep underline decoration-electric/40 underline-offset-4 transition-[color,text-decoration-color] duration-150 ease-out hover:decoration-electric active:opacity-70 [-webkit-tap-highlight-color:transparent]"

/** Render one inline segment: a text run, a bold lead-in or a link. */
function InlineSegment({ segment }: { segment: LegalInline }): ReactNode {
  if (typeof segment === "string") {
    return <>{frenchTypography(segment)}</>
  }
  if ("bold" in segment) {
    return (
      <strong className="font-semibold text-ink">
        {frenchTypography(segment.bold)}
      </strong>
    )
  }
  const label = frenchTypography(segment.link.label)
  if (segment.link.href.startsWith("/")) {
    return (
      <Link href={segment.link.href} className={legalLinkClassName}>
        {label}
      </Link>
    )
  }
  return (
    <a href={segment.link.href} className={legalLinkClassName}>
      {label}
    </a>
  )
}

/** A whole approved paragraph, inline segments in order. */
export function LegalParagraphText({
  paragraph,
}: {
  readonly paragraph: LegalParagraph
}) {
  return (
    <>
      {paragraph.map((segment, index) => (
        <InlineSegment key={index} segment={segment} />
      ))}
    </>
  )
}
