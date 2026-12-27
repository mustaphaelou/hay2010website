import type {
  ClientLogo,
  ContactCtaBlock,
  ContentLink,
  CredentialsBlock,
  DomainDocument,
  DomainesBlock,
  EngagementsBlock,
  HeroBlock,
  IntroBlock,
  MediaRecord,
  PageDocument,
  ReperesBlock,
} from "@/lib/content/types"
import type {
  HeadquartersLocation,
  PresenceMapLocation,
} from "@/lib/site/presence-map"
import type { CaseStudyCard } from "@/lib/site/project-cards"

import { HomeClientLogos } from "@/components/home/home-client-logos"
import { HomeHero } from "@/components/home/home-hero"
import { ChantiersEnCours } from "@/components/realisations/chantiers-en-cours"
import {
  HomeContactCta,
  HomeDomaines,
  HomeIntro,
  HomePresenceMap,
  HomeProof,
  HomeRealisations,
} from "@/components/home/home-sections"

/**
 * The single Accueil renderer (#156/#157).
 *
 * Two content-driven orders, one component tree and the same non-logo band
 * count:
 *
 * - state A, zero published completed Réalisation:
 *   hero → logos → intro → domaines → proof → fallback → Chantiers en cours
 *   (only when ongoing records are published) → contact;
 * - state B, one or more published completed Réalisation:
 *   hero → logos → completed Réalisation cards → Chantiers en cours (only when
 *   ongoing records are published) → intro → domaines → proof → contact.
 *
 * The switch reads the published completed set only; a « Chantiers en cours »
 * band (spec #162) never promotes the page to the projects-first order. The
 * logo band and the Chantiers en cours band are the conditional additions and
 * are omitted when empty.
 */
export function HomePage({
  page,
  domains,
  heroMedia,
  aProposLink,
  clientLogos,
  completedCards,
  ongoingCards,
  headquarters,
  mapLocations = [],
  pmtilesUrl,
}: {
  readonly page: PageDocument
  readonly domains: readonly DomainDocument[]
  /** Cleared hero photograph resolved through the seam; `null` → navy hero. */
  readonly heroMedia: MediaRecord | null
  /** Published À propos link; `null` while that gate is closed. */
  readonly aProposLink: ContentLink | null
  /** Active Logos client in display order; `[]` omits the band (#68/#69). */
  readonly clientLogos: readonly ClientLogo[]
  /** Published completed Réalisation cards, at most three, in seam order. */
  readonly completedCards: readonly CaseStudyCard[]
  /** Published ongoing Chantiers en cours cards, newest first, at most two (#162). */
  readonly ongoingCards: readonly CaseStudyCard[]
  /** Code-owned Rabat Siège social descriptor (ADR-0014). */
  readonly headquarters: HeadquartersLocation
  /** Mapped completed Réalisations / Tracés d'intervention (#228). */
  readonly mapLocations?: readonly PresenceMapLocation[]
  /** Runtime PMTiles URL, or `null` when offline fallback only. */
  readonly pmtilesUrl: string | null
}) {
  const hero =
    page.blocks.find((block): block is HeroBlock => block.kind === "hero") ??
    null
  const intro =
    page.blocks.find((block): block is IntroBlock => block.kind === "intro") ??
    null
  const domaines =
    page.blocks.find(
      (block): block is DomainesBlock => block.kind === "domaines"
    ) ?? null
  const reperes =
    page.blocks.find(
      (block): block is ReperesBlock => block.kind === "reperes"
    ) ?? null
  const credentials =
    page.blocks.find(
      (block): block is CredentialsBlock => block.kind === "credentials"
    ) ?? null
  const engagements =
    page.blocks.find(
      (block): block is EngagementsBlock => block.kind === "engagements"
    ) ?? null
  const contactCta =
    page.blocks.find(
      (block): block is ContactCtaBlock => block.kind === "contact-cta"
    ) ?? null

  const hasProjects = completedCards.length > 0
  // Renders nothing when no ongoing record is published; one component, one
  // unique id per page, never a new content-block kind (#156/#162).
  const ongoingBand = (
    <ChantiersEnCours id="accueil-chantiers" cards={ongoingCards} />
  )
  const proof =
    reperes || engagements ? (
      <HomeProof
        reperes={reperes?.items ?? []}
        engagements={engagements?.items ?? []}
      />
    ) : null

  return (
    <>
      <HomeHero block={hero} media={heroMedia} title={page.title ?? ""} />

      <HomeClientLogos logos={clientLogos} />

      {hasProjects ? (
        <>
          <HomeRealisations cards={completedCards} fallback={credentials} />
          {ongoingBand}
        </>
      ) : null}

      {intro ? <HomeIntro block={intro} link={aProposLink} /> : null}

      {domaines ? <HomeDomaines block={domaines} domains={domains} /> : null}

      {proof}

      {!hasProjects ? (
        <>
          <HomeRealisations cards={[]} fallback={credentials} />
          {ongoingBand}
        </>
      ) : null}

      <HomePresenceMap
        headquarters={headquarters}
        locations={mapLocations}
        pmtilesUrl={pmtilesUrl}
      />

      {contactCta ? <HomeContactCta block={contactCta} /> : null}
    </>
  )
}
