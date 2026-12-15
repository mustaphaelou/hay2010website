import type {
  CaseStudyDocument,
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

import { HomeClientLogos } from "@/components/home/home-client-logos"
import { HomeHero } from "@/components/home/home-hero"
import {
  HomeContactCta,
  HomeDomaines,
  HomeIntro,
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
 *   hero → logos → intro → domaines → proof → fallback → contact;
 * - state B, one or more published completed Réalisation:
 *   hero → logos → tiles → intro → domaines → proof → contact.
 *
 * The switch reads the published completed set only; a `Chantier en cours`
 * band (spec #162) never promotes the page to the projects-first order. The
 * logo band is the only conditional band and is omitted when it is empty.
 */
export function HomePage({
  page,
  domains,
  heroMedia,
  aProposLink,
  clientLogos,
  projects,
  covers,
}: {
  readonly page: PageDocument
  readonly domains: readonly DomainDocument[]
  /** Cleared hero photograph resolved through the seam; `null` → navy hero. */
  readonly heroMedia: MediaRecord | null
  /** Published À propos link; `null` while that gate is closed. */
  readonly aProposLink: ContentLink | null
  /** Active Logos client in display order; `[]` omits the band (#68/#69). */
  readonly clientLogos: readonly ClientLogo[]
  /** Published completed Réalisations, at most three, in seam order. */
  readonly projects: readonly CaseStudyDocument[]
  /** One resolved cover per project, in the same order. */
  readonly covers: readonly (MediaRecord | null)[]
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

  const hasProjects = projects.length > 0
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
        <HomeRealisations
          projects={projects}
          covers={covers}
          fallback={credentials}
        />
      ) : null}

      {intro ? <HomeIntro block={intro} link={aProposLink} /> : null}

      {domaines ? <HomeDomaines block={domaines} domains={domains} /> : null}

      {proof}

      {!hasProjects ? (
        <HomeRealisations
          projects={[]}
          covers={[]}
          fallback={credentials}
        />
      ) : null}

      {contactCta ? <HomeContactCta block={contactCta} /> : null}
    </>
  )
}
