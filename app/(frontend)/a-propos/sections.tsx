import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import { COMPANY } from "@/lib/site/company"
import type {
  ContactCtaBlock,
  ContentLink,
  IntroBlock,
  TitledItem,
} from "@/lib/content/types"

/**
 * À propos — the institutional trame.
 *
 * Rendering is trame-oriented: prose comes from the content source, the
 * cleared claims around it (experience line, gérant line) are code-owned. No
 * section is ever rendered empty: a block without copy is omitted rather than
 * filled with a placeholder (spec rule DEV-006).
 *
 * Ticket #63 puts every band on the same system as Accueil: one shell
 * (`max-w-page` + `px-gutter` + `py-section`), one type scale (`text-display`,
 * `text-title`, `text-lead`, `text-copy`…), and the shared `Button` for the
 * closing CTA and the future certifications link. The sizes and the rhythm are
 * therefore set once in `globals.css`, never re-derived per section.
 */

/** Stable section heading ids, used by `aria-labelledby` on each landmark. */
function chapterId(index: number): string {
  return `a-propos-chapitre-${index + 1}`
}

/**
 * Identity and positioning block — the page opener.
 *
 * The prose is content-owned (fixture today, CMS from #29/#30); the approved
 * claims around it are code-owned: the experience line and the gérant line come
 * from `lib/site/company.ts` so the owner can never edit or extend them. The
 * gérant line is rendered name-and-title only — no portrait, no quote, no
 * biography, no dedicated page (facts register §2.1).
 */
export function AProposIdentity({
  title,
  block,
}: {
  title: string
  block: IntroBlock
}) {
  const [lead, ...body] = block.paragraphs

  return (
    <section aria-labelledby="a-propos-titre" className="bg-surface">
      <div className="mx-auto grid max-w-page gap-12 px-gutter py-section md:grid-cols-12 md:gap-8">
        <div className="md:col-span-4">
          <div className="h-px w-12 bg-ink" aria-hidden="true" />
          <h1 id="a-propos-titre" className="mbs-6 text-display text-ink">
            {title}
          </h1>
        </div>

        <div className="md:col-span-7 md:col-start-6">
          {lead ? <p className="text-lead text-ink">{lead}</p> : null}

          {body.length > 0 ? (
            <div className="mbs-6 flex flex-col gap-5 text-copy text-body">
              {body.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
          ) : null}

          {/*
           * Cleared facts rail: both strings are code-owned and approved
           * (facts register §2.1/§2.2), so they can never drift with copy edits.
           */}
          <p className="mbs-10 border-bs border-line pbs-6 text-copy font-medium text-ink">
            {COMPANY.experienceLine} · {COMPANY.base}
          </p>

          {/*
           * Direction line, exactly as cleared. It stays a plain sentence, never
           * a card: no photo, quote, biography or "mot du gérant" page exists.
           */}
          <p className="mbs-2 text-copy text-body">{COMPANY.gerantLine}</p>
        </div>
      </div>
    </section>
  )
}

/**
 * One trame chapter: activity/perimeter, mission/vision/values, or the
 * qualité/sécurité/conformité block.
 *
 * Tones alternate across the trame (ink / paper / ink) to reuse the site's
 * section rhythm; the tone and the column count are design-owned and passed by
 * the page, never stored in the content source. The chapter index is tabular so
 * it does not shift between values, and the chapter heading opts into
 * `text-balance` because it is short interface copy rather than prose.
 */
export function AProposChapter({
  title,
  items,
  index,
  tone,
  columns = 1,
  certifications,
}: {
  title: string
  items: readonly TitledItem[]
  index: number
  tone: "paper" | "ink"
  columns?: 1 | 2
  /**
   * Extension point owned by the page: the canonical certifications link,
   * supplied only when the Références et partenaires rubrique is published and
   * has a page document. Absent at P1, so nothing renders here.
   */
  certifications?: ContentLink
}) {
  const ink = tone === "ink"
  const id = chapterId(index)
  const twoColumns = columns === 2

  return (
    <section
      aria-labelledby={id}
      className={ink ? "bg-ink text-surface" : "bg-background text-ink"}
    >
      <div className="mx-auto max-w-page px-gutter py-section">
        <div className="grid gap-10 md:grid-cols-12 md:gap-8">
          <div className="md:col-span-4">
            <p
              aria-hidden="true"
              className={`text-meta tabular-nums ${ink ? "text-orange" : "text-copper"}`}
            >
              {String(index + 1).padStart(2, "0")}
            </p>
            <h2 id={id} className="mbs-4 max-w-[18ch] text-title text-balance">
              {title}
            </h2>
          </div>

          <div className="md:col-span-7 md:col-start-6">
            <ul
              className={
                twoColumns
                  ? "grid gap-x-10 gap-y-8 sm:grid-cols-2"
                  : "flex flex-col gap-8"
              }
            >
              {items.map((item, itemIndex) => (
                <li
                  key={item.title}
                  className={`border-bs pbs-5 ${ink ? "border-surface/15" : "border-line"}${
                    twoColumns && itemIndex === 0 ? " sm:col-span-2" : ""
                  }`}
                >
                  <h3
                    className={`text-heading ${ink ? "text-surface" : "text-ink"}`}
                  >
                    {item.title}
                  </h3>
                  {item.body ? (
                    <p
                      className={`mbs-3 max-w-[52ch] text-copy ${
                        ink ? "text-surface/65" : "text-body"
                      }`}
                    >
                      {item.body}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>

            {certifications ? (
              <Button
                render={<Link href={certifications.href} />}
                nativeButton={false}
                variant="link"
                tone={ink ? "inverse" : "default"}
                className="mbs-10"
              >
                {certifications.label}
                <HugeiconsIcon
                  icon={ArrowRight02Icon}
                  strokeWidth={1.4}
                  data-icon="inline-end"
                />
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  )
}

/**
 * Closing call to the cleared contact channel (Contact is published at P1).
 *
 * The orange band is the one large accent surface, so its CTA is the shared
 * accent-surface pill: an ink field with a white label at rest, flipping to a
 * white field with an ink label on a fine pointer, inside the 150 ms press
 * budget. Rendering it as a link keeps it a real navigation.
 */
export function AProposContactCta({ block }: { block: ContactCtaBlock }) {
  const id = "a-propos-contact"

  return (
    <section aria-labelledby={id} className="bg-orange text-ink">
      <div className="mx-auto flex max-w-page flex-col gap-8 px-gutter py-section md:flex-row md:items-center md:justify-between">
        <div>
          <h2 id={id} className="max-w-[24ch] text-title-sm text-balance">
            {block.title}
          </h2>
          {block.body ? (
            <p className="mbs-4 max-w-[48ch] text-copy text-ink">
              {block.body}
            </p>
          ) : null}
        </div>

        {block.link ? (
          <Button
            render={<Link href={block.link.href} />}
            nativeButton={false}
            variant="primary"
            tone="on-accent"
            className="w-fit"
          >
            {block.link.label}
            <HugeiconsIcon
              icon={ArrowRight02Icon}
              strokeWidth={1.4}
              data-icon="inline-end"
            />
          </Button>
        ) : null}
      </div>
    </section>
  )
}
