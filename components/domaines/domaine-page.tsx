import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"
import type { ReactNode } from "react"

import { Button } from "@/components/ui/button"
import type { EligibleConditionedElement } from "@/lib/content/conditioned"
import type {
  ContactCtaBlock,
  DomainDocument,
  MethodsBlock,
  PresentationBlock,
  PrestationsBlock,
} from "@/lib/content/types"

/**
 * A published domaine d'activité page body, built on the fixed CDC trame
 * (docs/spec/p1-website-build.md §"Domaines d'activité and prestations"):
 *
 *   presentation and needs → confirmed prestations → methods/means/competences
 *   → contact CTA
 *
 * The optional photo and associated-réalisations blocks of the CDC trame are
 * not modelled by the current content model (Phase 2 would re-add them
 * deliberately, union and inventory included): this renderer has nothing to
 * render for them — no placeholder, no empty frame. Blocks come from the
 * content source in their render order; a block whose content is absent is
 * omitted, never filled.
 *
 * Section headings come from the page content (`title`), with the CDC trame
 * wording as a code-owned fallback for interface labels.
 *
 * The page and every trame section use the shared fluid shell and type roles
 * (`max-w-page`, `px-gutter`, `py-section`, `text-*`); the closing contact CTA
 * is the shared orange band with the shared accent-surface Button, exactly like
 * Accueil, so the two pages never drift apart (#57).
 */
const FALLBACK_LABELS = {
  presentation: "Présentation et besoins",
  prestations: "Prestations confirmées",
  methods: "Méthode, moyens et compétences",
} as const

function TrameSection({
  id,
  label,
  children,
}: {
  readonly id: string
  readonly label: string
  readonly children: ReactNode
}) {
  return (
    <section
      aria-labelledby={id}
      className="border-bs border-line pbs-8 lg:grid lg:grid-cols-12 lg:gap-6 lg:pbs-10"
    >
      <h2 id={id} className="text-label text-copper uppercase lg:col-span-3">
        {label}
      </h2>
      <div className="mbs-5 lg:col-span-9 lg:mbs-0">{children}</div>
    </section>
  )
}

function Presentation({ block }: { readonly block: PresentationBlock }) {
  return (
    <div className="flex max-w-[62ch] flex-col gap-5">
      {block.paragraphs.map((paragraph, index) => (
        <p
          key={paragraph}
          className={index === 0 ? "text-lead text-ink" : "text-copy text-body"}
        >
          {paragraph}
        </p>
      ))}
    </div>
  )
}

function Prestations({ block }: { readonly block: PrestationsBlock }) {
  return (
    <ol className="border-bs border-line/70">
      {block.items.map((item, index) => (
        <li
          key={item.label}
          className="grid gap-2 border-be border-line/70 pbs-6 pbe-6 sm:grid-cols-[2.5rem_1fr] sm:gap-4"
        >
          <p
            data-slot="prestation-step"
            aria-hidden="true"
            className="text-meta text-copper uppercase tabular-nums sm:pbs-1"
          >
            {String(index + 1).padStart(2, "0")}
          </p>
          <div>
            <h3 className="text-heading text-ink">{item.label}</h3>
            {item.description ? (
              <p className="mbs-2 max-w-[56ch] text-copy text-body">
                {item.description}
              </p>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  )
}

function Methods({ block }: { readonly block: MethodsBlock }) {
  return (
    <ul className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
      {block.items.map((item) => (
        <li key={item.title} className="border-bs border-line/70 pbs-4">
          <h3 className="text-heading text-ink">{item.title}</h3>
          {item.body ? (
            <p className="mbs-2 max-w-[48ch] text-copy text-body">
              {item.body}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  )
}

function ApprovedClaims({
  claims,
}: {
  readonly claims: readonly EligibleConditionedElement[]
}) {
  return (
    <>
      {claims.map((claim) => (
        <TrameSection
          key={claim.id}
          id={`domaine-${claim.id}`}
          label={claim.title}
        >
          <p className="max-w-[62ch] text-copy text-body">{claim.wording}</p>
        </TrameSection>
      ))}
    </>
  )
}

/**
 * The closing orange band. Full-bleed like the Accueil and Réalisations bands,
 * with the shared accent-surface pill: an ink field at rest, a white field with
 * ink label on a fine pointer, 44 px minimum height and a vector arrow. Its
 * label is a real link, never a page button.
 */
function ContactCta({ block }: { readonly block: ContactCtaBlock }) {
  return (
    <section aria-labelledby="domaine-contact" className="bg-orange text-ink">
      <div className="mx-auto flex max-w-page flex-col gap-8 px-gutter py-section md:flex-row md:items-center md:justify-between">
        <div>
          <h2
            id="domaine-contact"
            className="max-w-[24ch] text-title-sm text-balance"
          >
            {block.title}
          </h2>

          {block.body ? (
            <p className="mbs-4 max-w-[52ch] text-copy text-ink">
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
              aria-hidden="true"
              data-icon="inline-end"
            />
          </Button>
        ) : null}
      </div>
    </section>
  )
}

/**
 * The published domain page body.
 *
 * `claims` is the route's selection of the conditioned elements eligible on
 * this page (`eligibleForPage`): the renderer never selects behind the gate.
 * The section is structural — it renders after the content blocks and before
 * the closing band, whether or not the document carries a `contact-cta` block,
 * so a content edit cannot silence a compliance section.
 */
export function DomainePage({
  domain,
  claims,
}: {
  readonly domain: DomainDocument
  readonly claims: readonly EligibleConditionedElement[]
}) {
  const blocks: ReactNode[] = []
  let contactCta: ContactCtaBlock | null = null

  for (const block of domain.blocks) {
    switch (block.kind) {
      case "presentation":
        blocks.push(
          <TrameSection
            key="presentation"
            id="domaine-presentation"
            label={block.title ?? FALLBACK_LABELS.presentation}
          >
            <Presentation block={block} />
          </TrameSection>
        )
        break
      case "prestations":
        blocks.push(
          <TrameSection
            key="prestations"
            id="domaine-prestations"
            label={block.title ?? FALLBACK_LABELS.prestations}
          >
            <Prestations block={block} />
          </TrameSection>
        )
        break
      case "methods":
        blocks.push(
          <TrameSection
            key="methods"
            id="domaine-methode"
            label={block.title ?? FALLBACK_LABELS.methods}
          >
            <Methods block={block} />
          </TrameSection>
        )
        break
      case "contact-cta":
        // The band itself closes the page full-bleed, outside the article
        // shell; it never decides whether a conditioned section exists.
        contactCta = block
        break
      default:
        // The CDC photo and associated-réalisations blocks are not modelled at
        // P1; an unknown/absent block is skipped, never filled (DEV-006).
        break
    }
  }

  return (
    <>
      <article className="mx-auto max-w-page px-gutter py-section">
        <h1 className="max-w-[20ch] text-display text-balance">
          {domain.title}
        </h1>

        <div className="mbs-14 flex flex-col gap-14 lg:mbs-20 lg:gap-20">
          {blocks}
          <ApprovedClaims claims={claims} />
        </div>
      </article>

      {contactCta ? <ContactCta block={contactCta} /> : null}
    </>
  )
}
