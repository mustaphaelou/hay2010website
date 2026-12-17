import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"

import { Band } from "@/components/site/band"
import { BasicSection } from "@/components/site/basic-section"
import { SectionBand } from "@/components/site/section-band"
import { SpecList } from "@/components/site/spec-list"
import { TextWithMedia } from "@/components/site/text-with-media"
import { Button } from "@/components/ui/button"
import { COMPANY } from "@/lib/site/company"
import { REPERES } from "@/lib/site/facts"
import type {
  ContactCtaBlock,
  ContentLink,
  IntroBlock,
  TitledItem,
} from "@/lib/content/types"

/**
 * À propos — the institutional trame on the Bloc grammar (#156, #160).
 *
 * The page opens on one shared section header band and walks its chapters
 * through the shared `basic_section` / `text_with_media` compositions; the
 * cleared proof facts are the shared `specs` definition list. Rendering is
 * trame-oriented: prose comes from the content source, the cleared claims
 * around it (experience line, base, gérant line) are code-owned. No section is
 * ever rendered empty: a block without copy is omitted rather than filled with
 * a placeholder (spec rule DEV-006).
 *
 * The ink/paper chapter alternation is the one page-level exception of the
 * trame's dark-band budget (#156 "Other templates"): the tone is design-owned
 * and passed by the page, never stored in the content source.
 */

/** Stable section heading ids, used by `aria-labelledby` on each landmark. */
function chapterId(index: number): string {
  return `a-propos-chapitre-${index + 1}`
}

/**
 * One chapter item: the cleared title and its short body, on the band's own
 * tone. Shared by the text_with_media copy column and the basic_section list.
 */
function ChapterItemContent({
  item,
  ink,
}: {
  readonly item: TitledItem
  readonly ink: boolean
}) {
  return (
    <>
      <h3 className={`text-heading ${ink ? "text-surface" : "text-ink"}`}>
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
    </>
  )
}

/** The numbered list of a chapter's titled items, hairline separated. */
function ChapterItems({
  items,
  ink,
}: {
  readonly items: readonly TitledItem[]
  readonly ink: boolean
}) {
  return (
    <ul className="flex flex-col gap-8">
      {items.map((item) => (
        <li
          key={item.title}
          data-slot="chapter-item"
          className={`border-bs pbs-5 ${
            ink ? "border-surface/15" : "border-line"
          }`}
        >
          <ChapterItemContent item={item} ink={ink} />
        </li>
      ))}
    </ul>
  )
}

/**
 * Identity and positioning block — the page opener (section_header_group).
 *
 * The prose is content-owned (fixture today, CMS from #29/#30); the approved
 * claims around it are code-owned: the experience line, the base and the
 * gérant line come from `lib/site/company.ts` / `lib/site/facts.ts` so the
 * owner can never edit or extend them. The gérant line is name-and-title only
 * — no portrait, no quote, no biography, no dedicated page (facts register
 * §2.1). The decorative 40 px rule tick is gone: the shared band header is the
 * opener (#156; redesign plan §3.1).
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
    <Band tone="surface" labelledBy="a-propos-titre">
      <SectionBand
        id="a-propos-titre"
        level={1}
        size="display"
        eyebrow="À propos"
        claim={title}
        proof={lead}
      />

      {body.length > 0 ? (
        <div className="mbs-12 grid gap-8 md:grid-cols-12">
          <div className="flex flex-col gap-5 text-copy text-body md:col-span-7 md:col-start-6">
            {body.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </div>
      ) : null}

      {/*
       * Direction line, exactly as cleared. It stays a plain sentence, never
       * a card: no photo, quote, biography or "mot du gérant" page exists.
       */}
      <p className="mbs-10 max-w-[62ch] text-copy text-body">
        {COMPANY.gerantLine}
      </p>
    </Band>
  )
}

/**
 * One trame chapter: activity/perimeter, mission/vision/values, or the
 * qualité/sécurité/conformité block.
 *
 * Chaque chapitre is one band on the shared grammar. « Activité et périmètre »
 * carries a lead paragraph plus four service items, so it takes the asymmetric
 * `text_with_media` split (copy 7/12, the list in the optional other column).
 * The two list-only chapters take the shared `basic_section`. The chapter
 * number is the band eyebrow — the label token — so the long page keeps its
 * scanning index without a decorative tick (redesign plan §3.1).
 */
export function AProposChapter({
  title,
  items,
  index,
  tone,
  certifications,
}: {
  title: string
  items: readonly TitledItem[]
  index: number
  tone: "paper" | "ink"
  /**
   * Extension point owned by the page: the canonical certifications link,
   * supplied only when the Références et partenaires rubrique is published and
   * has a page document. Absent at P1, so nothing renders here.
   */
  certifications?: ContentLink
}) {
  const ink = tone === "ink"
  const id = chapterId(index)
  const number = String(index + 1).padStart(2, "0")
  const [leadItem, ...restItems] = items

  if (index === 0 && leadItem && restItems.length > 0) {
    return (
      <TextWithMedia
        id={id}
        eyebrow={number}
        claim={title}
        tone={tone}
        media={<ChapterItems items={restItems} ink={ink} />}
      >
        <ChapterItemContent item={leadItem} ink={ink} />
      </TextWithMedia>
    )
  }

  return (
    <BasicSection id={id} eyebrow={number} claim={title} tone={tone}>
      <ChapterItems items={items} ink={ink} />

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
    </BasicSection>
  )
}

/**
 * The proof spec list — the cleared repères as the shared `specs` Bloc.
 *
 * Same anatomy as the Accueil proof band: the approved experience line is the
 * claim, the base the proof line, and the four approved service words are the
 * definition list. All six values come from code-owned cleared facts
 * (`lib/site/facts.ts`); no claim is invented and no value is editable.
 */
export function AProposProof() {
  const services = REPERES.filter((fact) => fact.label === "Métier")

  return (
    <Band tone="surface" labelledBy="a-propos-reperes">
      <SectionBand
        id="a-propos-reperes"
        eyebrow="Repères"
        claim={COMPANY.experienceLine}
        proof={COMPANY.base}
      />
      <SpecList className="mbs-10" items={services} />
    </Band>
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
    <Band tone="accent" labelledBy={id}>
      <div className="flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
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
    </Band>
  )
}
