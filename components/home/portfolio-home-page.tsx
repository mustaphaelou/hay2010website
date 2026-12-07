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
import { HomeCredibility } from "@/components/home/home-credibility"
import { HomeHero } from "@/components/home/home-hero"
import { HomeSelectedProjects } from "@/components/home/home-selected-projects"
import { HomeContactCta, HomeDomaines } from "@/components/home/home-sections"

/**
 * The portfolio Accueil (prototype, `PORTFOLIO_HOMEPAGE=1`).
 *
 * Order decided in docs/analysis/portfolio-homepage-spec.md §2:
 * hero → client logos (when any) → Réalisations choisies → domains →
 * credibility band → contact CTA.
 *
 * The institutional blocks the portfolio drops are not lost: the intro's
 * one-line statement and the À propos link move into the credibility band, and
 * the repères/engagements values are the same approved facts. Every block
 * remains content-seam driven, so a closed gate still disappears everywhere.
 */
export function PortfolioHomePage({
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
  /** Active Logos client in display order; `[]` omits the band. */
  readonly clientLogos: readonly ClientLogo[]
  /** The three featured projects (already ordered by the seam). */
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

  return (
    <>
      <HomeHero block={hero} media={heroMedia} title={page.title ?? ""} />

      <HomeClientLogos logos={clientLogos} />

      <HomeSelectedProjects
        projects={projects}
        covers={covers}
        fallback={credentials}
      />

      {domaines ? <HomeDomaines block={domaines} domains={domains} /> : null}

      <HomeCredibility
        intro={intro}
        reperes={reperes?.items ?? []}
        engagements={engagements?.items ?? []}
        link={aProposLink}
      />

      {contactCta ? <HomeContactCta block={contactCta} /> : null}
    </>
  )
}
