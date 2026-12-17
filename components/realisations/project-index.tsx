import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"

import { HomeContactCta } from "@/components/home/home-sections"
import { ChantiersEnCours } from "@/components/realisations/chantiers-en-cours"
import { ProjectTile } from "@/components/realisations/project-tile"
import { Band } from "@/components/site/band"
import { SectionBand } from "@/components/site/section-band"
import { SpecList } from "@/components/site/spec-list"
import { TabSwitch } from "@/components/site/tab-switch"
import { TileGrid } from "@/components/site/tile"
import { Button } from "@/components/ui/button"
import type {
  CaseStudyDocument,
  ContentLink,
  ContactCtaBlock,
  CredentialsBlock,
  DomainDocument,
  HeroBlock,
  IntroBlock,
  MediaRecord,
  PageDocument,
} from "@/lib/content/types"

/**
 * `/realisations` — the single Réalisations index on the Bloc Trame (#156/#158).
 *
 * The fixed code-owned order is: header band → the conditional « Chantiers en
 * cours » band when an ongoing record is published (#162) → the completed grid
 * with its domain tab switch (or the approved fallback when no completed
 * Réalisation is published) → closing call to action. No institutional block
 * from the retired credentials-led renderer survives: the page document
 * supplies copy and content, never the sequence.
 *
 * The tab switch exists only once two Domaines d'activité carry a published
 * completed Réalisation; it is the route's call from the completed set, never
 * from the filtered one. Filtering itself is server-side through `?domaine=`
 * and never filters the ongoing band.
 */

const LABELS = {
  eyebrow: "Réalisations",
  completed: "Réalisations livrées",
  references: "Références",
  filter: "Filtrer par domaine",
  all: "Tous",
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

/** One header-band action: the shared pill, a real anchor outside the router. */
function HeaderAction({ link }: { readonly link: ContentLink }) {
  const leavesSite = link.href.startsWith("mailto:") || link.href.startsWith("http")
  return (
    <Button
      render={leavesSite ? <a href={link.href} /> : <Link href={link.href} />}
      nativeButton={false}
      variant="primary"
      className="w-fit"
    >
      {link.label}
      <Arrow />
    </Button>
  )
}

export function ProjectIndex({
  page,
  projects,
  covers,
  ongoingProjects,
  ongoingCovers,
  domains,
  tabs,
  activeDomain,
}: {
  readonly page: PageDocument & { readonly title: string }
  /** Completed Réalisations after the optional `?domaine=` filter. */
  readonly projects: readonly CaseStudyDocument[]
  /** One resolved cover per completed project, in the same order. */
  readonly covers: readonly (MediaRecord | null)[]
  /** Every published ongoing Chantier en cours, newest first, never filtered. */
  readonly ongoingProjects: readonly CaseStudyDocument[]
  /** One resolved cover per ongoing record, in the same order. */
  readonly ongoingCovers: readonly (MediaRecord | null)[]
  /** The published Domaines d'activité, for the tab labels and tile metadata. */
  readonly domains: readonly DomainDocument[]
  /**
   * The Domaines that carry a published Réalisation, computed by the route
   * from the full published set so a filter never removes the tab switch.
   */
  readonly tabs: readonly DomainDocument[]
  /** Selected domain slug from `?domaine=`, or `null` for the full set. */
  readonly activeDomain: string | null
}) {
  const hero = page.blocks.find(
    (block): block is HeroBlock => block.kind === "hero"
  )
  const intro = page.blocks.find(
    (block): block is IntroBlock => block.kind === "intro"
  )
  const fallback =
    page.blocks.find(
      (block): block is CredentialsBlock => block.kind === "credentials"
    ) ?? null
  const contactCta =
    page.blocks.find(
      (block): block is ContactCtaBlock => block.kind === "contact-cta"
    ) ?? null

  const domainTitles = new Map(
    domains.map((domain) => [domain.slug, domain.title])
  )
  const showTabs = tabs.length >= 2 && projects.length > 0
  const hasProjects = projects.length > 0

  const tabItems = [
    {
      href: "/realisations",
      label: LABELS.all,
      current: activeDomain === null,
    },
    ...tabs.map((domain) => ({
      href: `/realisations?domaine=${domain.slug}`,
      label: domain.title,
      current: activeDomain === domain.slug,
    })),
  ]

  return (
    <>
      <Band tone="surface" labelledBy="realisations-titre">
        <SectionBand
          id="realisations-titre"
          level={1}
          size="display"
          eyebrow={LABELS.eyebrow}
          claim={page.title}
          proof={intro?.paragraphs[0]}
          action={
            hero?.links[0] ? <HeaderAction link={hero.links[0]} /> : undefined
          }
        />
      </Band>

      <ChantiersEnCours
        id="realisations-chantiers"
        projects={ongoingProjects}
        covers={ongoingCovers}
        domains={domains}
        priority
      />

      {hasProjects ? (
        <Band tone="surface" labelledBy="realisations-liste">
          <SectionBand
            id="realisations-liste"
            eyebrow={LABELS.eyebrow}
            claim={LABELS.completed}
          />

          {showTabs ? (
            <TabSwitch label={LABELS.filter} items={tabItems} className="mbs-8" />
          ) : null}

          <TileGrid className="mbs-10">
            {projects.map((project, index) => {
              return (
                <li key={project.slug} className="flex bg-surface">
                  <ProjectTile
                    project={project}
                    cover={covers[index] ?? null}
                    domainTitles={domainTitles}
                    priority={index === 0}
                  />
                </li>
              )
            })}
          </TileGrid>
        </Band>
      ) : fallback?.statement ? (
        <Band tone="surface" labelledBy="realisations-references">
          <SectionBand
            id="realisations-references"
            eyebrow={LABELS.references}
            claim={fallback.statement}
            proof={fallback.body}
            action={
              fallback.link ? <HeaderAction link={fallback.link} /> : undefined
            }
          />
          {fallback.items.length > 0 ? (
            <SpecList
              className="mbs-10"
              items={fallback.items.map((item) => ({
                label: item.label,
                value: item.description ?? "",
              }))}
            />
          ) : null}
        </Band>
      ) : null}

      {contactCta ? <HomeContactCta block={contactCta} /> : null}
    </>
  )
}
