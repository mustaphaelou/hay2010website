import Link from "next/link"
import type { ReactNode } from "react"

import { Band } from "@/components/site/band"
import { DomainVisual } from "@/components/site/domain-visual"
import { SectionBand } from "@/components/site/section-band"
import { SpecList } from "@/components/site/spec-list"
import { Button } from "@/components/ui/button"
import type { EligibleConditionedElement } from "@/lib/content/conditioned"
import type {
  CaseStudyDocument,
  ContactCtaBlock,
  DomainDocument,
  MediaRecord,
  MethodsBlock,
  PresentationBlock,
  PrestationsBlock,
} from "@/lib/content/types"
import { DomaineRelated } from "@/components/domaines/domaine-related"

/**
 * A published domaine d'activité page body on the Bloc Trame (#156/#159).
 *
 * The fixed sequence is:
 *
 *   header band → presentation → prestations → methods
 *   → related Réalisations (conditional) → approved claims → orange CTA
 *
 * Every band is a shared `Band` surface opened by the shared `SectionBand`
 * grammar; the methods use the shared `SpecList`, the related Réalisations use
 * `Tile`/`TileGrid`, and the closing action is the shared Button. A block is
 * read from the content source in its render order; an absent block or an
 * empty related selection is omitted, never placeholdered (#156 "Fixed
 * sequences").
 *
 * `claims` is the route's selection of the conditioned elements eligible on
 * this page (`eligibleForPage`): the renderer never selects behind the gate.
 * The section is structural — it renders after the content blocks and before
 * the closing band, whether or not the document carries a `contact-cta` block,
 * so a content edit cannot silence a compliance section.
 */
const FALLBACK_LABELS = {
  presentation: "Présentation et besoins",
  prestations: "Prestations confirmées",
  methods: "Méthode, moyens et compétences",
} as const

const SECTION_EYEBROWS = {
  presentation: "Présentation",
  prestations: "Prestations",
  methods: "Méthode",
  contact: "Contact",
} as const

function DomaineSection({
  id,
  eyebrow,
  claim,
  tone = "surface",
  children,
}: {
  readonly id: string
  readonly eyebrow: string
  readonly claim: string
  readonly tone?: "surface" | "paper"
  readonly children: ReactNode
}) {
  return (
    <Band tone={tone} labelledBy={id}>
      <SectionBand id={id} eyebrow={eyebrow} claim={claim} size="title-sm" />
      <div className="mbs-8">{children}</div>
    </Band>
  )
}

function Presentation({ block }: { readonly block: PresentationBlock }) {
  return (
    <div className="mx-auto flex max-w-[62ch] flex-col gap-5 text-center">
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
    <ol className="grid grid-cols-1 gap-6 sm:grid-cols-2">
      {block.items.map((item, index) => (
        <li
          key={item.label}
          className="flex flex-col rounded-[var(--radius-control)] bg-surface p-6"
        >
          <p
            data-slot="prestation-step"
            aria-hidden="true"
            className="text-meta text-electric-deep tabular-nums"
          >
            {String(index + 1).padStart(2, "0")}
          </p>
          <h3 className="mbs-3 text-heading text-ink">{item.label}</h3>
          {item.description ? (
            <p className="mbs-2 max-w-[56ch] text-copy text-body">
              {item.description}
            </p>
          ) : null}
        </li>
      ))}
    </ol>
  )
}

/**
 * Methods, means and competences — the shared `specs` grammar: a label/value
 * definition list, the method title as the term and its description as the
 * definition. No hand-rolled heading grid.
 */
function Methods({ block }: { readonly block: MethodsBlock }) {
  return (
    <SpecList
      items={block.items.map((item) => ({
        label: item.title,
        value: item.body,
      }))}
    />
  )
}

/**
 * Conditioned qualification elements: none is eligible at Phase 1. The route
 * owns the selection; the renderer only prints the approved title and wording
 * after the content blocks.
 */
function ApprovedClaims({
  claims,
}: {
  readonly claims: readonly EligibleConditionedElement[]
}) {
  return (
    <>
      {claims.map((claim) => (
        <section
          key={claim.id}
          aria-labelledby={`domaine-${claim.id}`}
          className="border-bs border-line pbs-8 lg:grid lg:grid-cols-12 lg:gap-6 lg:pbs-10"
        >
          <h2
            id={`domaine-${claim.id}`}
            className="text-label text-electric-deep lg:col-span-3"
          >
            {claim.title}
          </h2>
          <p className="max-w-[62ch] text-copy text-body lg:col-span-9">
            {claim.wording}
          </p>
        </section>
      ))}
    </>
  )
}

/**
 * The closing orange call-to-action band: the shared band grammar on the
 * accent tone, with the shared accent-surface Button. Its label is a real
 * link, never a page button.
 */
function ContactCta({ block }: { readonly block: ContactCtaBlock }) {
  return (
    <Band tone="ink" labelledBy="domaine-contact">
      <SectionBand
        id="domaine-contact"
        eyebrow={SECTION_EYEBROWS.contact}
        tone="dark"
        size="title-sm"
        claim={block.title}
        proof={block.body}
        action={
          block.link ? (
              <Button
                render={<Link href={block.link.href} />}
                nativeButton={false}
                variant="primary"
                tone="inverse"
                className="w-full sm:w-auto sm:min-w-56"
              >
                {block.link.label}
              </Button>
          ) : undefined
        }
      />
    </Band>
  )
}

export function DomainePage({
  domain,
  claims,
  related,
  relatedCovers,
}: {
  readonly domain: DomainDocument
  readonly claims: readonly EligibleConditionedElement[]
  /** Published completed Réalisations of this Domaine, at most three. */
  readonly related: readonly CaseStudyDocument[]
  /** One resolved cover per related project, in the same order. */
  readonly relatedCovers: readonly (MediaRecord | null)[]
}) {
  const blocks: ReactNode[] = []
  let contactCta: ContactCtaBlock | null = null

  for (const block of domain.blocks) {
    switch (block.kind) {
      case "presentation":
        blocks.push(
          <DomaineSection
            key="presentation"
            id="domaine-presentation"
            eyebrow={SECTION_EYEBROWS.presentation}
            claim={block.title ?? FALLBACK_LABELS.presentation}
            tone="surface"
          >
            <Presentation block={block} />
          </DomaineSection>
        )
        break
      case "prestations":
        blocks.push(
          <DomaineSection
            key="prestations"
            id="domaine-prestations"
            eyebrow={SECTION_EYEBROWS.prestations}
            claim={block.title ?? FALLBACK_LABELS.prestations}
            tone="paper"
          >
            <Prestations block={block} />
          </DomaineSection>
        )
        break
      case "methods":
        blocks.push(
          <DomaineSection
            key="methods"
            id="domaine-methode"
            eyebrow={SECTION_EYEBROWS.methods}
            claim={block.title ?? FALLBACK_LABELS.methods}
          >
            <Methods block={block} />
          </DomaineSection>
        )
        break
      case "contact-cta":
        // The band itself closes the page full-bleed, outside the content
        // sections; it never decides whether a conditioned section exists.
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
      <Band
        tone="ink"
        labelledBy="domaine-titre"
        backdrop={
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 opacity-50"
          >
            <DomainVisual slug={domain.slug} />
            <div className="absolute inset-0 bg-linear-to-b from-ink/70 via-ink/55 to-ink/90" />
          </div>
        }
      >
        <SectionBand
          id="domaine-titre"
          eyebrow="Domaine d’activité"
          claim={domain.title}
          proof={domain.summary}
          tone="dark"
          level={1}
          size="display"
        />
      </Band>

      {blocks}

      <DomaineRelated projects={related} covers={relatedCovers} />

      <ApprovedClaims claims={claims} />

      {contactCta ? <ContactCta block={contactCta} /> : null}
    </>
  )
}
