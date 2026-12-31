import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"

import { DomainCardCarousel } from "@/components/domaines/domain-card-carousel"
import { EngagementCardCarousel } from "@/components/home/engagement-card-carousel"
import { PresenceMap } from "@/components/map/presence-map"
import { ProjectCardCarousel } from "@/components/realisations/project-card-carousel"
import { Band } from "@/components/site/band"
import { SectionBand } from "@/components/site/section-band"
import { SpecList, type SpecListItem } from "@/components/site/spec-list"
import { Button } from "@/components/ui/button"
import type {
  ContentLink,
  ContactCtaBlock,
  CredentialsBlock,
  DomainDocument,
  DomainesBlock,
  EngagementsBlock,
  FactItem,
  IntroBlock,
} from "@/lib/content/types"
import type {
  HeadquartersLocation,
  PresenceMapLocation,
} from "@/lib/site/presence-map"
import type { CaseStudyCard } from "@/lib/site/project-cards"

/**
 * The Accueil bands (ADR-0009), still assembled by `home-page.tsx` in its two
 * content-driven orders. Every band uses the shared `BandSurface`,
 * `SectionBand` grammar and one of the reusable content primitives.
 *
 * Section headers stay centred. The domaines, Réalisations and engagements
 * are image-led `FeatureCard` carousels on the approved card system; the proof
 * band is paper so its artwork carries the visual weight, and the closing band
 * stays near-black with the electric-blue primary button.
 *
 * Section labels stay code-owned interface copy; all claim and body text comes
 * from the content source. An absent block is omitted, never rendered empty.
 */

const LABELS = {
  intro: "Qui sommes-nous",
  introClaim: "Études et travaux",
  domaines: "Domaines d’activité",
  domainesClaim: "Nos domaines d’activité",
  reperes: "Repères",
  realisations: "Réalisations",
  realisationsClaim: "Réalisations choisies",
  allRealisations: "Toutes les réalisations",
  engagements: "Engagements",
  guarantee: "Ce que nous garantissons",
  presenceMap: "Carte de présence",
  contact: "Contact",
} as const

function Arrow() {
  return (
    <HugeiconsIcon
      icon={ArrowRight02Icon}
      strokeWidth={1.5}
      aria-hidden="true"
      data-icon="inline-end"
    />
  )
}

/** Intro: the page's short company statement and the gated À propos link. */
export function HomeIntro({
  block,
  link,
}: {
  readonly block: IntroBlock
  /** Code-owned link to À propos, absent while that gate is closed. */
  readonly link: ContentLink | null
}) {
  const [lead, ...body] = block.paragraphs
  if (!lead) return null

  return (
    <Band tone="surface" labelledBy="accueil-intro">
      <SectionBand
        id="accueil-intro"
        eyebrow={LABELS.intro}
        claim={LABELS.introClaim}
        action={
          link ? (
            <Button
              render={<Link href={link.href} />}
              nativeButton={false}
              variant="link"
            >
              {link.label}
              <Arrow />
            </Button>
          ) : undefined
        }
      />

      <div className="mx-auto mbs-8 flex max-w-[62ch] flex-col items-center gap-4 text-center">
        <p className="text-lead text-ink">{lead}</p>
        {body.length > 0
          ? body.map((paragraph) => (
              <p key={paragraph} className="text-copy text-body">
                {paragraph}
              </p>
            ))
          : null}
      </div>
    </Band>
  )
}

/**
 * Domaines d'activité — the shared image-led domain card carousel.
 *
 * Each published Domaine is one full-bleed `FeatureCard` inside a native
 * `CardCarousel` (the same `DomainCardCarousel` as the Domaine index):
 * original HAY2010 vector art fills the rounded frame, the domain title and
 * its one-line summary sit on the legibility scrim, and two real routes (the
 * Domaine page and Contact) give the card its primary and light secondary
 * actions. Nothing renders when the seam publishes no Domaine.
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
    <Band
      tone="surface"
      labelledBy="accueil-domaines"
      bleed={
        <DomainCardCarousel
          domains={domains}
          headingLevel={3}
          ariaLabel={LABELS.domaines}
          className="mbs-10"
        />
      }
    >
      <SectionBand
        id="accueil-domaines"
        eyebrow={LABELS.domaines}
        claim={block.title ?? LABELS.domainesClaim}
      />
    </Band>
  )
}

/**
 * The paper proof band: repères as a definition-list spec list and the
 * engagements as image-led cards. Every engagement card carries an original
 * decorative scene, its title and approved body, Contact as the solid primary
 * action and Réalisations as the light secondary action. An empty list or
 * empty card set is omitted, never placeholdered.
 */
export function HomeProof({
  reperes,
  engagements,
}: {
  readonly reperes: readonly FactItem[]
  readonly engagements: EngagementsBlock["items"]
}) {
  if (reperes.length === 0 && engagements.length === 0) return null

  const experienceIndex = reperes.findIndex(
    (item) => item.label === "Expérience"
  )
  const claimIndex = experienceIndex >= 0 ? experienceIndex : -1
  const baseIndex = reperes.findIndex((item) => item.label === "Base")
  const proofIndex = baseIndex >= 0 && baseIndex !== claimIndex ? baseIndex : -1
  const claim = claimIndex >= 0 ? reperes[claimIndex].value : LABELS.guarantee
  const proof = proofIndex >= 0 ? reperes[proofIndex].value : undefined
  const rest = reperes.filter(
    (_, index) => index !== claimIndex && index !== proofIndex
  )

  const specItems: readonly SpecListItem[] = rest.map((item) => ({
    label: item.label,
    value: item.value,
  }))

  return (
    <Band
      tone="paper"
      labelledBy="accueil-preuve"
      bleed={
        engagements.length > 0 ? (
          <EngagementCardCarousel
            className="mbs-12"
            items={engagements}
            headingLevel={3}
          />
        ) : undefined
      }
    >
      <SectionBand
        id="accueil-preuve"
        eyebrow={reperes.length > 0 ? LABELS.reperes : LABELS.engagements}
        claim={claim}
        proof={proof}
      />

      {specItems.length > 0 ? (
        <SpecList className="mbs-10" items={specItems} />
      ) : null}
    </Band>
  )
}

/**
 * Réalisations: the image-led completed-project carousel, or the approved
 * « Références sur demande » fallback when no completed project is published.
 * Every card keeps its factual eyebrow (Domaine, buyer when publishable,
 * location, year) and the approved scope.
 */
export function HomeRealisations({
  cards,
  fallback,
}: {
  readonly cards: readonly CaseStudyCard[]
  readonly fallback: CredentialsBlock | null
}) {
  if (cards.length > 0) {
    return (
      <Band
        tone="surface"
        labelledBy="accueil-realisations"
        bleed={
          <ProjectCardCarousel
            cards={cards}
            ariaLabel={LABELS.realisationsClaim}
            headingLevel={3}
            className="mbs-10"
            priority
          />
        }
      >
        <SectionBand
          id="accueil-realisations"
          eyebrow={LABELS.realisations}
          claim={LABELS.realisationsClaim}
          action={
            <Button
              render={<Link href="/realisations" />}
              nativeButton={false}
              variant="secondary"
              className="w-full sm:w-auto sm:min-w-52"
            >
              {LABELS.allRealisations}
            </Button>
          }
        />
      </Band>
    )
  }

  if (!fallback) return null

  return (
    <Band tone="surface" labelledBy="accueil-realisations">
      <SectionBand
        id="accueil-realisations"
        eyebrow={LABELS.realisations}
        claim={fallback.statement}
        proof={fallback.body}
        action={
          fallback.link ? (
            <Button
              render={<Link href={fallback.link.href} />}
              nativeButton={false}
              variant="secondary"
              className="w-full sm:w-auto sm:min-w-52"
            >
              {fallback.link.label}
            </Button>
          ) : undefined
        }
      />
    </Band>
  )
}

/**
 * Full-bleed Carte de présence band directly before Contact CTA
 * (ADR-0014, Spec #224 / #227). Shows the Rabat Siège social with calm
 * wording and zero fabricated pins when no Réalisations are mapped.
 */
export function HomePresenceMap({
  headquarters,
  locations = [],
  pmtilesUrl,
}: {
  readonly headquarters: HeadquartersLocation
  readonly locations?: readonly PresenceMapLocation[]
  readonly pmtilesUrl: string | null
}) {
  const claim =
    locations.length > 0
      ? "Siège social et réalisations"
      : "Notre présence à Rabat"

  return (
    <Band
      tone="surface"
      labelledBy="accueil-carte-presence"
      bleed={
        <div className="mbs-10">
          <PresenceMap
            surface="accueil"
            headquarters={headquarters}
            locations={locations}
            pmtilesUrl={pmtilesUrl}
          />
        </div>
      }
    >
      <SectionBand
        id="accueil-carte-presence"
        eyebrow={LABELS.presenceMap}
        claim={claim}
      />
    </Band>
  )
}

/** The closing near-black contact band with the electric-blue primary action. */
export function HomeContactCta({ block }: { readonly block: ContactCtaBlock }) {
  return (
    <Band tone="ink" labelledBy="accueil-contact">
      <SectionBand
        id="accueil-contact"
        eyebrow={LABELS.contact}
        tone="dark"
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
