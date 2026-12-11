import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import type { EligibleConditionedElement } from "@/lib/content/conditioned"
import type {
  ContactCtaBlock,
  ContentBlock,
  CredentialsBlock,
  DomainesBlock,
  DomainDocument,
  HeroBlock,
  IntroBlock,
  PageDocument,
  SectionsBlock,
  StepsBlock,
} from "@/lib/content/types"
import { getDomainPath } from "@/lib/site/domaines"
import { QUALIFICATIONS_POSITION } from "@/lib/site/realisations"
import { getRubrique } from "@/lib/site/rubriques"

/**
 * Réalisations — the credentials-led page body (ticket #24).
 *
 * Trame, in the decided order (docs/content/realisations-strategy.md §2.2):
 * hero with the `Références sur demande` statement → intro → the service rows
 * (published domains only) → the qualifications position → the references
 * block → how a project is documented once permissions exist → the method →
 * the contact CTA.
 *
 * Two rules drive the composition:
 * - **Absent over placeholder (DEV-006):** a block whose content is missing is
 *   omitted, never filled with an empty frame or "à venir" copy.
 * - **The gate is authoritative:** the service rows derive from the published
 *   domain set, the qualification block prints the ONEE wording only when
 *   `lib/site/claims.ts` says the claim is live, and no client name, logo,
 *   quote, amount or project photograph can render — the data does not exist
 *   and must not be invented.
 *
 * Layout and interaction are the site's, not this page's: every band shares the
 * one shell (`max-w-page` + `px-gutter` + `py-section`) and the one type scale
 * (`text-*` tokens) set in `globals.css`, and every call to action is the
 * shared `Button` primitive rendered as a semantic link (#64). Nothing here is
 * a hand-rolled pill, and no `<button>` element can reach this `<main>`.
 */

/** Section shell: the 1440 px page, the fluid gutter and the section rhythm. */
const SHELL = "mx-auto max-w-page px-gutter"

/** The 12-column band body shared by every editorial section. */
const BAND = `${SHELL} grid gap-10 py-section md:grid-cols-12 md:gap-8`

/** Section heading text used when the content does not carry a title. */
const FALLBACK_TITLES = {
  domains: "Ce que nous réalisons",
  qualifications: "Nos qualifications",
  references: "Références",
  method: "De l’étude à la réception",
} as const

type CtaVariant = NonNullable<React.ComponentProps<typeof Button>["variant"]>

/** The trailing vector arrow of every CTA (§2.6: 1.4 px stroke). */
function CtaArrow() {
  return (
    <HugeiconsIcon
      icon={ArrowRight02Icon}
      strokeWidth={1.4}
      data-icon="inline-end"
    />
  )
}

/**
 * One call to action, always the shared `Button` primitive.
 *
 * `mailto:` and external URLs leave the site, so they stay real anchors; the
 * site's own routes go through the Next router. `nativeButton={false}` keeps
 * the rendered element an `<a>` — the page is anchor-only by contract.
 */
function CtaLink({
  href,
  children,
  variant = "default",
  className,
}: {
  readonly href: string
  readonly children: React.ReactNode
  readonly variant?: CtaVariant
  readonly className?: string
}) {
  const leavesSite = href.startsWith("mailto:") || href.startsWith("http")
  const content = (
    <>
      {children}
      <CtaArrow />
    </>
  )

  if (leavesSite) {
    return (
      <Button
        render={<a href={href} />}
        nativeButton={false}
        variant={variant}
        className={className}
      >
        {content}
      </Button>
    )
  }

  return (
    <Button
      render={<Link href={href} />}
      nativeButton={false}
      variant={variant}
      className={className}
    >
      {content}
    </Button>
  )
}

/** A decorative section index (`01`…), tabular so the numbers align. */
function SectionIndex({
  value,
  tone,
}: {
  readonly value: string
  readonly tone: "copper" | "orange"
}) {
  return (
    <p
      aria-hidden="true"
      className={`text-label uppercase tabular-nums ${tone === "orange" ? "text-orange" : "text-copper"}`}
    >
      {value}
    </p>
  )
}

/** The page opener: title, the approved reference statement and the intro. */
function RealisationsHero({
  title,
  hero,
  intro,
}: {
  readonly title: string
  readonly hero?: HeroBlock
  readonly intro?: IntroBlock
}) {
  return (
    <section
      aria-labelledby="realisations-titre"
      className="border-be border-line bg-surface"
    >
      <div className={BAND}>
        <div className="md:col-span-4">
          <div className="h-px w-12 bg-ink" aria-hidden="true" />
          <h1
            id="realisations-titre"
            className="mbs-6 max-w-[18ch] text-title text-balance text-ink"
          >
            {title}
          </h1>
        </div>

        <div className="md:col-span-7 md:col-start-6">
          {hero?.headline ? (
            <p className="text-lead text-ink">{hero.headline}</p>
          ) : null}

          {/* Hero CTAs first, then the intro prose and its text link
              (strategy §2.2: hero carries the two CTAs, the intro follows). */}
          {hero && hero.links.length > 0 ? (
            <ul className="mbs-8 flex flex-wrap items-center gap-x-4 gap-y-3">
              {hero.links.map((link, index) => (
                <li key={`${link.label}-${link.href}`}>
                  <CtaLink
                    href={link.href}
                    variant={index === 0 ? "default" : "outline"}
                  >
                    {link.label}
                  </CtaLink>
                </li>
              ))}
            </ul>
          ) : null}

          {intro && intro.paragraphs.length > 0 ? (
            <div className="mbs-10 flex flex-col gap-5">
              {intro.paragraphs.map((paragraph) => (
                <p key={paragraph} className="text-copy text-body">
                  {paragraph}
                </p>
              ))}
            </div>
          ) : null}

          {intro?.link ? (
            <CtaLink href={intro.link.href} variant="link" className="mbs-8">
              {intro.link.label}
            </CtaLink>
          ) : null}
        </div>
      </div>
    </section>
  )
}

/**
 * The service rows: exactly the published domains, in CDC order.
 *
 * The set comes from the seam, not from the page document, so a gated domain
 * can never appear here and a newly published domain joins the rows without a
 * code change. Each row is a text row, not a project card: the page is
 * credentials-led, and no project is published (DEV-001).
 */
function RealisationsServices({
  block,
  domains,
}: {
  readonly block: DomainesBlock
  readonly domains: readonly DomainDocument[]
}) {
  if (domains.length === 0) return null

  return (
    <section
      aria-labelledby="realisations-domaines"
      className="border-be border-line bg-background"
    >
      <div className={BAND}>
        <div className="md:col-span-4">
          <SectionIndex value="01" tone="copper" />
          <h2
            id="realisations-domaines"
            className="mbs-4 max-w-[18ch] text-title text-balance text-ink"
          >
            {block.title ?? FALLBACK_TITLES.domains}
          </h2>
        </div>

        <ul className="border-bs border-line md:col-span-7 md:col-start-6">
          {domains.map((domain, index) => (
            <li
              key={domain.slug}
              className="grid gap-4 border-be border-line py-6 sm:grid-cols-[3rem_1fr_auto] sm:items-baseline sm:gap-6"
            >
              <span
                aria-hidden="true"
                className="text-meta text-copper tabular-nums"
              >
                {String(index + 1).padStart(2, "0")}
              </span>
              <div>
                <h3 className="text-heading text-ink">{domain.title}</h3>
                {domain.summary ? (
                  <p className="mbs-2 max-w-[52ch] text-copy text-body">
                    {domain.summary}
                  </p>
                ) : null}
              </div>
              <CtaLink
                href={getDomainPath(domain.slug)}
                variant="link"
                className="w-fit"
              >
                En savoir plus
              </CtaLink>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/**
 * One qualifications band.
 *
 * The values come from the route's selection (`eligibleForPage`): the renderer
 * never selects behind the gate and the content block's title is never read.
 * An eligible element prints its code-owned approved title and wording; the
 * closed state prints the code-owned fallback title and the approved honest
 * position — no agrément, certification or "entreprise agréée" wording, no
 * placeholder.
 */
function QualificationsSection({
  id,
  title,
  claim,
}: {
  readonly id: string
  readonly title: string
  readonly claim: EligibleConditionedElement | null
}) {
  return (
    <section
      aria-labelledby={id}
      className="border-be border-line bg-ink text-surface"
    >
      <div className={BAND}>
        <div className="md:col-span-4">
          <SectionIndex value="02" tone="orange" />
          <h2
            id={id}
            className="mbs-4 max-w-[18ch] text-title text-balance text-surface"
          >
            {title}
          </h2>
        </div>

        <div className="md:col-span-7 md:col-start-6">
          {claim ? (
            <>
              <p className="max-w-[58ch] text-lead text-surface">
                {claim.wording}
              </p>
              <CtaLink
                href={getRubrique("a-propos").href}
                variant="link-inverse"
                className="mbs-8"
              >
                En savoir plus sur l’entreprise
              </CtaLink>
            </>
          ) : (
            <div className="flex max-w-[58ch] flex-col gap-5">
              {QUALIFICATIONS_POSITION.map((paragraph) => (
                <p key={paragraph} className="text-copy text-surface/75">
                  {paragraph}
                </p>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

/**
 * The qualifications section(s) of the fixed Trame position.
 *
 * One section per eligible claim, or the approved fallback once. Shared by the
 * institutional page and the portfolio index on purpose: the prototype cannot
 * silently drop the honest position. The title is code-owned in both states.
 */
export function RealisationsQualifications({
  claims,
}: {
  readonly claims: readonly EligibleConditionedElement[]
}) {
  if (claims.length === 0) {
    return (
      <QualificationsSection
        id="realisations-qualifications"
        title={FALLBACK_TITLES.qualifications}
        claim={null}
      />
    )
  }

  return (
    <>
      {claims.map((claim) => (
        <QualificationsSection
          key={claim.id}
          id={`realisations-qualifications-${claim.id}`}
          title={claim.title}
          claim={claim}
        />
      ))}
    </>
  )
}

/**
 * The references block: the approved fallback wording, what a reference
 * request covers, and the mailto CTA. No card, no client name, no logo.
 */
function RealisationsReferences({
  block,
}: {
  readonly block: CredentialsBlock
}) {
  return (
    <section
      aria-labelledby="realisations-references"
      className="border-be border-line bg-surface"
    >
      <div className={BAND}>
        <div className="md:col-span-4">
          <SectionIndex value="03" tone="copper" />
          <h2
            id="realisations-references"
            className="mbs-4 max-w-[18ch] text-title text-balance text-ink"
          >
            {block.title ?? FALLBACK_TITLES.references}
          </h2>
        </div>

        <div className="md:col-span-7 md:col-start-6">
          <p className="text-lead text-ink">{block.statement}</p>
          {block.body ? (
            <p className="mbs-4 max-w-[58ch] text-copy text-body">
              {block.body}
            </p>
          ) : null}

          {block.items.length > 0 ? (
            <dl className="mbs-10 border-bs border-line">
              {block.items.map((item) => (
                <div
                  key={item.label}
                  className="grid gap-2 border-be border-line py-5 sm:grid-cols-[minmax(0,14rem)_1fr] sm:gap-8"
                >
                  <dt className="text-copy font-medium text-ink">
                    {item.label}
                  </dt>
                  {item.description ? (
                    <dd className="max-w-[56ch] text-copy text-body">
                      {item.description}
                    </dd>
                  ) : null}
                </div>
              ))}
            </dl>
          ) : null}

          {block.link ? (
            <CtaLink
              href={block.link.href}
              variant="default"
              className="mbs-10"
            >
              {block.link.label}
            </CtaLink>
          ) : null}
        </div>
      </div>
    </section>
  )
}

/**
 * How a project would be documented once permissions exist.
 *
 * Plain prose about the permission rules (facts register §6, strategy §7) —
 * the page explains the process instead of pretending the cleared projects
 * exist. Absent content is omitted (DEV-006).
 */
function RealisationsDocumentation({
  block,
}: {
  readonly block: SectionsBlock
}) {
  if (!block.title || block.items.length === 0) return null

  return (
    <section
      aria-labelledby="realisations-documentation"
      className="border-be border-line bg-background"
    >
      <div className={BAND}>
        <div className="md:col-span-4">
          <SectionIndex value="04" tone="copper" />
          <h2
            id="realisations-documentation"
            className="mbs-4 max-w-[18ch] text-title text-balance text-ink"
          >
            {block.title}
          </h2>
        </div>

        <ul className="border-bs border-line md:col-span-7 md:col-start-6">
          {block.items.map((item) => (
            <li key={item.title} className="border-be border-line py-6">
              <h3 className="text-heading text-ink">{item.title}</h3>
              {item.body ? (
                <p className="mbs-3 max-w-[56ch] text-copy text-body">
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

/** The method block: four delivery steps, rendered as an ordered list. */
function RealisationsMethod({ block }: { readonly block: StepsBlock }) {
  if (!block.title || block.items.length === 0) return null

  return (
    <section
      aria-labelledby="realisations-methode"
      className="border-be border-line bg-ink text-surface"
    >
      <div className={BAND}>
        <div className="md:col-span-4">
          <SectionIndex value="05" tone="orange" />
          <h2
            id="realisations-methode"
            className="mbs-4 max-w-[18ch] text-title text-balance text-surface"
          >
            {block.title}
          </h2>
        </div>

        <ol className="border-bs border-surface/15 md:col-span-7 md:col-start-6">
          {block.items.map((item, index) => (
            <li
              key={item.title}
              className="grid gap-3 border-be border-surface/15 py-6 sm:grid-cols-[3rem_1fr] sm:gap-6"
            >
              <span
                aria-hidden="true"
                className="text-meta text-orange tabular-nums"
              >
                {String(index + 1).padStart(2, "0")}
              </span>
              <div>
                <h3 className="text-heading text-surface">{item.title}</h3>
                {item.body ? (
                  <p className="mbs-2 max-w-[52ch] text-copy text-surface/65">
                    {item.body}
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

/** Closing band: the contact CTA to the cleared contact page. */
function RealisationsContactCta({
  block,
}: {
  readonly block: ContactCtaBlock
}) {
  return (
    <section
      aria-labelledby="realisations-contact"
      className="bg-orange text-ink"
    >
      <div
        className={`${SHELL} flex flex-col gap-8 py-section md:flex-row md:items-end md:justify-between`}
      >
        <div>
          <h2
            id="realisations-contact"
            className="max-w-[24ch] text-title-sm text-balance"
          >
            {block.title}
          </h2>
          {block.body ? (
            <p className="mbs-4 max-w-[48ch] text-copy text-ink">
              {block.body}
            </p>
          ) : null}
        </div>

        {block.link ? (
          <CtaLink href={block.link.href} variant="on-accent" className="w-fit">
            {block.link.label}
          </CtaLink>
        ) : null}
      </div>
    </section>
  )
}

/**
 * Kinds that sit after the qualifications section in the fixed Trame order
 * (strategy §2.2). The section is inserted before the first of them, so it
 * keeps its position whether or not the document carries the blocks around it.
 */
const AFTER_QUALIFICATIONS: ReadonlySet<ContentBlock["kind"]> = new Set([
  "credentials",
  "sections",
  "steps",
  "contact-cta",
])

/** Render one content block of the Réalisations trame; unknown kinds vanish. */
function renderContentBlock(
  block: ContentBlock,
  index: number,
  domains: readonly DomainDocument[]
) {
  switch (block.kind) {
    case "domaines":
      return (
        <RealisationsServices
          key={`domaines-${index}`}
          block={block}
          domains={domains}
        />
      )
    case "credentials":
      return (
        <RealisationsReferences key={`references-${index}`} block={block} />
      )
    case "sections":
      return (
        <RealisationsDocumentation
          key={`documentation-${index}`}
          block={block}
        />
      )
    case "steps":
      return <RealisationsMethod key={`methode-${index}`} block={block} />
    case "contact-cta":
      return <RealisationsContactCta key={`contact-${index}`} block={block} />
    default:
      // A block this trame does not know is omitted, never replaced by a
      // placeholder (DEV-006). The content model keeps the union and the
      // renderer in sync.
      return null
  }
}

/** The whole page body, from the page document plus the published domain set. */
export function RealisationsPage({
  page,
  domains,
  qualifications,
}: {
  readonly page: PageDocument & { readonly title: string }
  readonly domains: readonly DomainDocument[]
  readonly qualifications: readonly EligibleConditionedElement[]
}) {
  const hero = page.blocks.find(
    (block): block is HeroBlock => block.kind === "hero"
  )
  const intro = page.blocks.find(
    (block): block is IntroBlock => block.kind === "intro"
  )
  // Hero and intro render together as the opener; the remaining blocks keep
  // their content order (strategy §2.2).
  const contentBlocks = page.blocks.filter(
    (block) => block !== hero && block !== intro
  )
  // Fixed Trame position: after the service rows, before the references. The
  // section is structural, so no missing content block can drop it.
  const insertionIndex = contentBlocks.findIndex((block) =>
    AFTER_QUALIFICATIONS.has(block.kind)
  )
  const blocksBefore =
    insertionIndex === -1
      ? contentBlocks
      : contentBlocks.slice(0, insertionIndex)
  const blocksAfter =
    insertionIndex === -1 ? [] : contentBlocks.slice(insertionIndex)

  return (
    <article>
      <RealisationsHero title={page.title} hero={hero} intro={intro} />

      {blocksBefore.map((block, index) =>
        renderContentBlock(block, index, domains)
      )}

      <RealisationsQualifications claims={qualifications} />

      {blocksAfter.map((block, index) =>
        renderContentBlock(block, index + blocksBefore.length, domains)
      )}
    </article>
  )
}
