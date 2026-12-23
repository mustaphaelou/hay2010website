import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"

import { Band } from "@/components/site/band"
import { CardCarousel } from "@/components/site/card-carousel"
import { DomainVisual } from "@/components/site/domain-visual"
import { FeatureCard } from "@/components/site/feature-card"
import { InfoCardGroup } from "@/components/site/info-card-group"
import { SectionBand } from "@/components/site/section-band"
import { SpecList, type SpecListItem } from "@/components/site/spec-list"
import { Tile, TileGrid } from "@/components/site/tile"
import { Button } from "@/components/ui/button"
import type {
  CaseStudyDocument,
  ContentLink,
  ContactCtaBlock,
  CredentialsBlock,
  DomainDocument,
  DomainesBlock,
  EngagementsBlock,
  FactItem,
  IntroBlock,
  MediaRecord,
} from "@/lib/content/types"
import { getProjectPath } from "@/lib/site/projects"

/**
 * The Accueil bands (ADR-0009), still assembled by `home-page.tsx` in its two
 * content-driven orders. Every band uses the shared `BandSurface`,
 * `SectionBand` grammar and one of the reusable content primitives.
 *
 * Changes from the old trame: section headers are centred, the domaines are a
 * Tesla-like visual tile catalogue instead of numbered rows, the proof band is
 * near-black with filled info cards, and the closing band is near-black with
 * the electric-blue primary button instead of a full orange field.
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
  contact: "Contact",
  discoverDomain: "Découvrir le domaine",
  contactAboutDomain: "Nous contacter",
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
 * Domaines d'activité — the first image-led card section.
 *
 * Each published Domaine is one full-bleed `FeatureCard` inside a native
 * `CardCarousel`: original HAY2010 vector art fills the rounded frame, the
 * domain title and its one-line summary sit on the legibility scrim, and two
 * real routes (the Domaine page and Contact) give the card its primary and
 * light secondary actions. Nothing renders when the seam publishes no Domaine.
 *
 * The carousel is the first sample of the card system; it is intentionally the
 * only consumer until that sample is approved.
 */
export function HomeDomaines({
  block,
  domains,
}: {
  readonly block: DomainesBlock
  readonly domains: readonly DomainDocument[]
}) {
  if (domains.length === 0) return null

  const items = domains.map((domain) => ({
    id: domain.slug,
    label: domain.title,
  }))

  return (
    <Band tone="surface" labelledBy="accueil-domaines">
      <SectionBand
        id="accueil-domaines"
        eyebrow={LABELS.domaines}
        claim={block.title ?? LABELS.domainesClaim}
      />

      <CardCarousel
        ariaLabel={LABELS.domaines}
        items={items}
        className="mbs-10"
      >
        {domains.map((domain, index) => (
          <FeatureCard
            key={domain.slug}
            eyebrow={`Domaine d’activité · ${String(index + 1).padStart(2, "0")}`}
            title={domain.title}
            description={domain.summary}
            headingLevel={3}
            visual={<DomainVisual slug={domain.slug} />}
            actions={[
              {
                label: LABELS.discoverDomain,
                href: `/domaines-activite/${domain.slug}`,
                emphasis: "primary",
                ariaLabel: `${LABELS.discoverDomain} : ${domain.title}`,
              },
              {
                label: LABELS.contactAboutDomain,
                href: "/contact",
                emphasis: "secondary",
                ariaLabel: `${LABELS.contactAboutDomain} : ${domain.title}`,
              },
            ]}
          />
        ))}
      </CardCarousel>
    </Band>
  )
}

/**
 * The one near-black proof band: repères as a definition-list spec list and
 * the engagements as filled info cards.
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
    <Band tone="ink" labelledBy="accueil-preuve">
      <SectionBand
        id="accueil-preuve"
        eyebrow={reperes.length > 0 ? LABELS.reperes : LABELS.engagements}
        claim={claim}
        proof={proof}
        tone="dark"
      />

      {specItems.length > 0 ? (
        <SpecList className="mbs-10" items={specItems} tone="ink" />
      ) : null}

      {engagements.length > 0 ? (
        <InfoCardGroup className="mbs-12" items={engagements} tone="ink" />
      ) : null}
    </Band>
  )
}

/**
 * Réalisations: the completed-project tile grid, or the approved
 * « Références sur demande » fallback when no completed project is published.
 */
export function HomeRealisations({
  projects,
  covers,
  fallback,
}: {
  readonly projects: readonly CaseStudyDocument[]
  /** One resolved cover per project, in the same order. */
  readonly covers: readonly (MediaRecord | null)[]
  readonly fallback: CredentialsBlock | null
}) {
  if (projects.length > 0) {
    return (
      <Band tone="surface" labelledBy="accueil-realisations">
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

        <TileGrid className="mbs-10">
          {projects.map((project, index) => {
            const cover = covers[index] ?? null
            const meta = [
              project.clientName,
              project.location,
              String(project.year),
            ]
              .filter(Boolean)
              .join(" · ")

            return (
              <li key={project.slug} className="flex">
                <Tile
                  href={getProjectPath(project.slug)}
                  title={project.title}
                  meta={meta}
                  description={project.scope}
                  cover={
                    cover?.src
                      ? {
                          src: cover.src,
                          srcLarge: cover.srcLarge,
                          alt: cover.alt,
                          width: cover.width,
                          height: cover.height,
                        }
                      : null
                  }
                  fallback={
                    <>
                      <span className="text-label text-surface/70">
                        {project.service}
                      </span>
                      <span className="text-title-sm text-surface/90">
                        {project.year}
                      </span>
                    </>
                  }
                  priority={index === 0}
                />
              </li>
            )
          })}
        </TileGrid>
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
