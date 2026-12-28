import Link from "next/link"
import type { ReactNode } from "react"

import { ProjectCardCarousel } from "@/components/realisations/project-card-carousel"
import { Band } from "@/components/site/band"
import { SectionBand } from "@/components/site/section-band"
import { SpecList } from "@/components/site/spec-list"
import { Button } from "@/components/ui/button"
import type { EligibleConditionedElement } from "@/lib/content/conditioned"
import type {
  ContactCtaBlock,
  DomainDocument,
  MethodsBlock,
  PresentationBlock,
  PrestationsBlock,
} from "@/lib/content/types"
import type { CaseStudyCard } from "@/lib/site/project-cards"
import { DomaineHero } from "@/components/domaines/domaine-hero"

/** The related band's code-owned claim, within the #156 copy budget. */
const RELATED_REALISATIONS_CLAIM = "Réalisations dans ce domaine"

/**
 * The related Réalisations band of a Domaine d'activité (#156/#159).
 *
 * Up to three published Réalisations whose `domaines` relation names this
 * Domaine, rendered with the shared image-led `ProjectCardCarousel`. No
 * match → the whole band is omitted by the caller and by this guard: never an
 * empty carousel, never a placeholder. Card selection and cover resolution
 * happen in the route through `lib/site/project-cards.ts`.
 */
function DomaineRelated({
  cards,
}: {
  readonly cards: readonly CaseStudyCard[]
}) {
  if (cards.length === 0) return null

  return (
    <Band
      tone="surface"
      labelledBy="domaine-realisations"
      bleed={
        <ProjectCardCarousel
          cards={cards}
          ariaLabel={RELATED_REALISATIONS_CLAIM}
          headingLevel={3}
          className="mbs-10"
        />
      }
    >
      <SectionBand
        id="domaine-realisations"
        eyebrow="Réalisations"
        claim={RELATED_REALISATIONS_CLAIM}
        size="title-sm"
      />
    </Band>
  )
}

/**
 * A published domaine d'activité page body on the Bloc Trame (#156/#159).
 *
 * The fixed sequence is:
 *
 *   DomaineHero stage → presentation → prestations → methods
 *   → related Réalisations (conditional) → approved claims → closing CTA
 *
 * The opening `DomaineHero` is the ink full-bleed product stage (ADR-0009
 * amended 2026-12-20). Every content band is a shared `Band` surface opened
 * by the shared `SectionBand` grammar; the methods use the shared `SpecList`,
 * the related Réalisations use the shared `ProjectCardCarousel`, and the
 * closing action is the shared Button. A block is read from the content source in its render
 * order; an absent block or an empty related selection is omitted, never
 * placeholdered (#156 "Fixed sequences").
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
 * The closing near-black `ink` call-to-action band: the shared band grammar
 * with the electric-blue inverse primary Button. Its label is a real link,
 * never a page button.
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
  relatedCards,
}: {
  readonly domain: DomainDocument
  readonly claims: readonly EligibleConditionedElement[]
  /** Published completed Réalisation cards of this Domaine, at most three. */
  readonly relatedCards: readonly CaseStudyCard[]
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

  const contactLink = contactCta?.link ?? null
  const relatedHref = relatedCards.length > 0 ? "#domaine-realisations" : null

  return (
    <>
      <DomaineHero
        domain={domain}
        contactLink={contactLink}
        relatedHref={relatedHref}
      />

      {blocks}

      <DomaineRelated cards={relatedCards} />

      <ApprovedClaims claims={claims} />

      {contactCta ? <ContactCta block={contactCta} /> : null}
    </>
  )
}
