import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"

import { Band } from "@/components/site/band"
import { InfoCardGroup } from "@/components/site/info-card-group"
import { RowList } from "@/components/site/row-list"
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
 * The Accueil bands (#157), assembled by `home-page.tsx` in its two
 * content-driven orders. Every band uses the shared `BandSurface`,
 * `SectionBand` grammar and one of the reusable content primitives
 * (`RowList`, `SpecList`, `InfoCardGroup`, `Tile`/`TileGrid`).
 *
 * Section labels stay code-owned interface copy; all claim and body text
 * comes from the content source. An absent block is omitted, never rendered
 * empty (spec #156 "Fixed sequences").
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
} as const

function Arrow() {
  return (
    <HugeiconsIcon
      icon={ArrowRight02Icon}
      strokeWidth={1.4}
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

      <div className="mbs-8 grid gap-6 md:grid-cols-12">
        <p className="text-lead text-ink md:col-span-8 md:col-start-5">
          {lead}
        </p>
        {body.length > 0 ? (
          <div className="flex flex-col gap-5 text-copy text-body md:col-span-8 md:col-start-5">
            {body.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        ) : null}
      </div>
    </Band>
  )
}

/** Domaines d'activité: numbered whole-row links on paper. */
export function HomeDomaines({
  block,
  domains,
}: {
  readonly block: DomainesBlock
  readonly domains: readonly DomainDocument[]
}) {
  if (domains.length === 0) return null

  return (
    <Band tone="paper" labelledBy="accueil-domaines">
      <SectionBand
        id="accueil-domaines"
        eyebrow={LABELS.domaines}
        claim={block.title ?? LABELS.domainesClaim}
      />
      <RowList
        className="mbs-10"
        items={domains.map((domain) => ({
          href: `/domaines-activite/${domain.slug}`,
          title: domain.title,
          summary: domain.summary,
        }))}
      />
    </Band>
  )
}

/**
 * The one ink proof band: repères as a definition-list spec list and the
 * engagements as the info-card group. This replaces the separate repères and
 * engagements sections (#156 "one ink proof band").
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
  const proofIndex =
    baseIndex >= 0 && baseIndex !== claimIndex ? baseIndex : -1
  const claim =
    claimIndex >= 0 ? reperes[claimIndex].value : LABELS.guarantee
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
        <SpecList
          className="mbs-10"
          items={specItems}
          tone="ink"
        />
      ) : null}

      {engagements.length > 0 ? (
        <InfoCardGroup
          className="mbs-12"
          items={engagements}
          tone="ink"
        />
      ) : null}
    </Band>
  )
}

/**
 * Réalisations: the completed-project tile grid, or the approved
 * « Références sur demande » fallback when no completed project is published.
 * A tile with no rights-cleared cover takes the navy typographic state.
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
              className="w-fit"
            >
              {LABELS.allRealisations}
              <Arrow />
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
              <li key={project.slug} className="bg-surface">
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
                      <span className="text-label text-surface/60 uppercase">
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
            >
              {fallback.link.label}
              <Arrow />
            </Button>
          ) : undefined
        }
      />
    </Band>
  )
}

/** The closing orange contact band: ink text on orange. */
export function HomeContactCta({ block }: { readonly block: ContactCtaBlock }) {
  return (
    <Band tone="accent" labelledBy="accueil-contact">
      <SectionBand
        id="accueil-contact"
        eyebrow={LABELS.contact}
        tone="accent"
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
              <Arrow />
            </Button>
          ) : undefined
        }
      />
    </Band>
  )
}
