import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { SectionBand } from "@/components/site/section-band"
import type {
  ContactCtaBlock,
  ContentLink,
  CredentialsBlock,
  DomainDocument,
  DomainesBlock,
  EngagementsBlock,
  FactItem,
  IntroBlock,
} from "@/lib/content/types"

/**
 * The non-hero sections of the Accueil trame (ticket #23), in CDC order:
 *
 *   intro → domain blocks → repères → réalisations teaser → engagements
 *   → contact CTA
 *
 * Prose, domain facts and links come from the content source; the section
 * labels of the fixed CDC trame are code-owned interface copy (like the domain
 * page trame labels) and never CMS-editable. Absent blocks are simply not
 * rendered (DEV-006): there is no placeholder frame and no empty section.
 *
 * Every section shares one shell (`max-w-page` + `px-gutter` + `py-section`) and
 * one type scale (`text-label`, `text-title`, `text-copy`…), so the rhythm and
 * the sizes are set once in `globals.css` instead of per component.
 */
const LABELS = {
  intro: "Qui sommes-nous",
  domainesFallback: "Nos domaines d’activité",
  reperes: "Repères",
  realisations: "Réalisations",
  engagements: "Nos engagements",
} as const

/** Section shell: the 1440 px page, the fluid gutter and the section rhythm. */
const SHELL = "mx-auto max-w-page px-gutter"

/** Short company introduction with the link to the published À propos page. */
export function HomeIntro({
  block,
  link,
}: {
  readonly block: IntroBlock
  /** Code-owned link to À propos, absent while that gate is closed. */
  readonly link: ContentLink | null
}) {
  const [lead, ...body] = block.paragraphs

  return (
    <section aria-labelledby="accueil-intro" className="bg-surface">
      <div
        className={`${SHELL} grid gap-10 py-section md:grid-cols-12 md:gap-8`}
      >
        <div className="md:col-span-3">
          <h2 id="accueil-intro" className="text-label text-copper uppercase">
            {LABELS.intro}
          </h2>
          {/* The rule is a fixed 40 px tick, not a column-wide divider: the
              separator fills whatever box it is given. */}
          <div className="mbs-4 w-10">
            <Separator aria-hidden="true" variant="ink" />
          </div>
        </div>

        <div className="md:col-span-8 md:col-start-5">
          {lead ? <p className="text-lead text-ink">{lead}</p> : null}

          {body.length > 0 ? (
            <div className="mbs-6 flex flex-col gap-5 text-copy text-body">
              {body.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
          ) : null}

          {link ? (
            <Button
              render={<Link href={link.href} />}
              nativeButton={false}
              variant="link"
              className="mbs-8"
            >
              {link.label}
              <HugeiconsIcon
                icon={ArrowRight02Icon}
                strokeWidth={1.4}
                data-icon="inline-end"
              />
            </Button>
          ) : null}
        </div>
      </div>
    </section>
  )
}

/**
 * The published domain blocks. The list is whatever the seam publishes, so a
 * gated domain is absent by construction — the homepage links no gated route.
 *
 * Each row is one link: the heading carries it and an overlay extends the target
 * to the whole row (`interaction.md` "Whole card clickable from one link"), so a
 * screen reader announces the domain name instead of the name followed by its
 * summary, and the focus ring is drawn on the row rather than inside it.
 */
export function HomeDomaines({
  block,
  domains,
}: {
  readonly block: DomainesBlock
  readonly domains: readonly DomainDocument[]
}) {
  if (domains.length === 0) return null

  return (
    <section aria-labelledby="accueil-domaines" className="bg-ink text-surface">
      <div className={`${SHELL} py-section`}>
        <h2
          id="accueil-domaines"
          className="max-w-[18ch] text-title text-balance"
        >
          {block.title ?? LABELS.domainesFallback}
        </h2>

        <ul className="mbs-10 border-bs border-surface/15">
          {domains.map((domain, index) => (
            <li
              key={domain.slug}
              data-slot="domain-row"
              className="relative border-be border-surface/15 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-surface"
            >
              <div className="flex items-baseline justify-between gap-6 py-6">
                <div className="flex items-baseline gap-5">
                  <span
                    aria-hidden="true"
                    className="text-meta text-orange tabular-nums"
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <h3 className="text-heading text-surface">
                      <Link
                        href={`/domaines-activite/${domain.slug}`}
                        className="after:absolute after:inset-0 focus-visible:outline-transparent"
                      >
                        {domain.title}
                      </Link>
                    </h3>
                    {domain.summary ? (
                      <p className="mbs-2 max-w-[56ch] text-copy text-surface/60">
                        {domain.summary}
                      </p>
                    ) : null}
                  </div>
                </div>
                {/* The row's hover/press response (arrow brightens and nudges,
                    row tints) is declared in globals.css on
                    `[data-slot="domain-row"]`, so the transform stays behind
                    the fine-pointer and reduced-motion queries. */}
                <HugeiconsIcon
                  icon={ArrowRight02Icon}
                  strokeWidth={1.4}
                  aria-hidden="true"
                  data-icon="inline-end"
                  className="shrink-0 text-surface/40"
                />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/**
 * Repères band — only the facts the facts register clears. The band renders
 * what the content supplies and nothing else: no counter, no invented figure.
 */
export function HomeReperes({
  items,
}: {
  readonly items: readonly FactItem[]
}) {
  if (items.length === 0) return null

  // The band header uses two of the cleared facts themselves: the experience
  // line is the claim, the base is the proof line, and the remaining (Métier)
  // facts stay the spec list. No word is invented; the content is reused.
  const experienceIndex = items.findIndex((item) => item.label === "Expérience")
  const baseIndex = items.findIndex((item) => item.label === "Base")
  const claimIndex = experienceIndex >= 0 ? experienceIndex : 0
  const proofIndex = baseIndex >= 0 && baseIndex !== claimIndex ? baseIndex : -1
  const rest = items.filter(
    (_, index) => index !== claimIndex && index !== proofIndex
  )

  return (
    <section
      aria-labelledby="accueil-reperes"
      className="border-y border-line bg-surface"
    >
      <div className={`${SHELL} py-12`}>
        <SectionBand
          id="accueil-reperes"
          eyebrow={LABELS.reperes}
          claim={items[claimIndex].value}
          proof={proofIndex >= 0 ? items[proofIndex].value : undefined}
        />

        {rest.length > 0 ? (
          <dl className="mbs-8 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
            {rest.map((item, index) => (
              <div
                key={`${item.label}-${index}`}
                className="border-bs border-line pbs-3"
              >
                <dt className="text-meta text-body uppercase">{item.label}</dt>
                <dd className="mbs-2 text-copy font-medium text-ink tabular-nums">
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
    </section>
  )
}

/**
 * Réalisations teaser — credentials-led, not a portfolio. Until three approved
 * case studies exist, the block is the `Références sur demande` fallback with a
 * link to the published /realisations page: no cards, no project photography,
 * no detail route (docs/content/realisations-strategy.md §3).
 */
export function HomeRealisations({
  block,
}: {
  readonly block: CredentialsBlock
}) {
  return (
    <section aria-labelledby="accueil-realisations" className="bg-background">
      <div className={`${SHELL} py-section`}>
        <SectionBand
          id="accueil-realisations"
          eyebrow={LABELS.realisations}
          claim={block.statement}
          proof={block.body}
          action={
            block.link ? (
              <Button
                render={<Link href={block.link.href} />}
                nativeButton={false}
                variant="secondary"
              >
                {block.link.label}
                <HugeiconsIcon
                  icon={ArrowRight02Icon}
                  strokeWidth={1.4}
                  data-icon="inline-end"
                />
              </Button>
            ) : undefined
          }
        />
      </div>
    </section>
  )
}

/**
 * Text-only engagements: qualité, sécurité, délais. No equipment, fleet or
 * certification claim — the facts register clears none of them.
 */
export function HomeEngagements({
  items,
}: {
  readonly items: EngagementsBlock["items"]
}) {
  if (items.length === 0) return null

  return (
    <section
      aria-labelledby="accueil-engagements"
      className="bg-ink text-surface"
    >
      <div className={`${SHELL} py-section`}>
        <h2
          id="accueil-engagements"
          className="max-w-[18ch] text-title text-balance"
        >
          {LABELS.engagements}
        </h2>

        <ul className="mbs-10 grid gap-x-10 gap-y-8 md:grid-cols-3">
          {items.map((item, index) => (
            <li key={item.title} className="border-bs border-surface/20 pbs-5">
              <p
                aria-hidden="true"
                className="text-meta text-orange tabular-nums"
              >
                {String(index + 1).padStart(2, "0")}
              </p>
              <h3 className="mbs-3 text-heading text-surface">{item.title}</h3>
              {item.body ? (
                <p className="mbs-3 max-w-[40ch] text-copy text-surface/70">
                  {item.body}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/** The orange closing band: ink text on orange, the only large accent surface. */
export function HomeContactCta({ block }: { readonly block: ContactCtaBlock }) {
  return (
    <section aria-labelledby="accueil-contact" className="bg-orange text-ink">
      <div className={`${SHELL} py-section`}>
        <SectionBand
          id="accueil-contact"
          eyebrow="Contact"
          tone="accent"
          size="title-sm"
          claim={block.title}
          proof={block.body}
          action={
            block.link ? (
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
            ) : undefined
          }
        />
      </div>
    </section>
  )
}
