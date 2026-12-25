/**
 * Card-ready Réalisations and Chantiers en cours — the single server module
 * that turns published case-study documents into serializable `CaseStudyCard`
 * records for every public card carousel (#215/#216).
 *
 * Sits above `lib/site/projects.ts` and `lib/site/domaines.ts` with no import
 * cycle and no UI-module dependency. Every default query delegates to a single
 * reader built from `createCaseStudyCardReader`, using the publication-backed
 * site getters and `getContentSource().getMedia`.
 *
 * No local `React.cache` (#203): request-scoped deduplication stays behind the
 * publication reading seam.
 */
import { getContentSource } from "@/lib/content"
import type {
  CaseStudyDocument,
  DomainDocument,
  MediaId,
  MediaRecord,
} from "@/lib/content/types"
import {
  getPublishedDomains,
  RELATED_REALISATIONS_LIMIT,
  selectRelatedCaseStudies,
} from "@/lib/site/domaines"
import {
  getProjectPath,
  getPublishedCaseStudies,
  isOngoingCaseStudy,
  selectCompletedCaseStudies,
  selectOngoingCaseStudies,
} from "@/lib/site/projects"

const CARD_LABELS = {
  ongoing: "En cours",
  viewOngoing: "Voir le chantier",
  viewCompleted: "Voir la réalisation",
  contact: "Nous contacter",
} as const

const CONTACT_HREF = "/contact"
const DEFAULT_COVER_WIDTH = 1600
const DEFAULT_COVER_HEIGHT = 900
const DEFAULT_DOMAIN_ILLUSTRATION_SLUG = "projet"

export type CaseStudyCardVisual =
  | {
      readonly kind: "photo"
      readonly src: string
      readonly alt: string
      readonly width: number
      readonly height: number
    }
  | {
      readonly kind: "domain-illustration"
      readonly domainSlug: string
    }

export interface CaseStudyCardAction {
  readonly label: string
  readonly href: string
  readonly emphasis: "primary" | "secondary"
  readonly ariaLabel: string
}

export interface CaseStudyCard {
  readonly slug: string
  readonly eyebrow: string
  readonly title: string
  readonly description: string
  readonly visual: CaseStudyCardVisual
  readonly actions: readonly [CaseStudyCardAction, CaseStudyCardAction]
}

export interface RealisationsIndexCards {
  readonly completed: readonly CaseStudyCard[]
  readonly ongoing: readonly CaseStudyCard[]
  readonly tabs: readonly DomainDocument[]
  readonly activeDomain: string | null
}

export interface CaseStudyCardReaderDeps {
  readonly getPublishedCaseStudies: () => Promise<readonly CaseStudyDocument[]>
  readonly getPublishedDomains: () => Promise<readonly DomainDocument[]>
  readonly getMedia: (id: MediaId) => Promise<MediaRecord | null>
}

export interface CaseStudyCardReader {
  getFeaturedCaseStudyCards(limit?: number): Promise<readonly CaseStudyCard[]>
  getOngoingCaseStudyCards(limit?: number): Promise<readonly CaseStudyCard[]>
  getRealisationsIndexCards(
    requestedDomain?: string | null
  ): Promise<RealisationsIndexCards>
  getRelatedCaseStudyCardsForDomain(
    slug: string,
    limit?: number
  ): Promise<readonly CaseStudyCard[]>
  getRelatedCaseStudyCardsForProject(
    project: CaseStudyDocument,
    limit?: number
  ): Promise<readonly CaseStudyCard[]>
}

async function resolveCoverMedia(
  projects: readonly CaseStudyDocument[],
  getMedia: CaseStudyCardReaderDeps["getMedia"]
): Promise<Map<MediaId, MediaRecord | null>> {
  const uniqueIds = new Set<MediaId>()
  for (const project of projects) {
    if (project.cover?.mediaId) uniqueIds.add(project.cover.mediaId)
  }

  const mediaById = new Map<MediaId, MediaRecord | null>()
  await Promise.all(
    [...uniqueIds].map(async (id) => {
      mediaById.set(id, await getMedia(id))
    })
  )
  return mediaById
}

function buildCard(
  project: CaseStudyDocument,
  domainTitles: ReadonlyMap<string, string>,
  mediaById: ReadonlyMap<MediaId, MediaRecord | null>
): CaseStudyCard {
  const ongoing = isOngoingCaseStudy(project)
  const domainLabel =
    (project.domains ?? [])
      .map((slug) => domainTitles.get(slug))
      .find((label): label is string => Boolean(label)) ?? project.service
  const eyebrow = [
    ongoing ? CARD_LABELS.ongoing : null,
    domainLabel,
    project.clientName,
    project.location,
    String(project.year),
  ]
    .filter(Boolean)
    .join(" · ")

  const media = project.cover?.mediaId
    ? (mediaById.get(project.cover.mediaId) ?? null)
    : null
  const visual: CaseStudyCardVisual =
    media && media.src?.trim()
      ? {
          kind: "photo",
          src: media.srcLarge?.trim() ? media.srcLarge : media.src,
          alt: project.cover?.alt.trim() || media.alt,
          width: media.width ?? DEFAULT_COVER_WIDTH,
          height: media.height ?? DEFAULT_COVER_HEIGHT,
        }
      : {
          kind: "domain-illustration",
          domainSlug: project.domains?.[0] ?? DEFAULT_DOMAIN_ILLUSTRATION_SLUG,
        }

  const ctaLabel = ongoing
    ? CARD_LABELS.viewOngoing
    : CARD_LABELS.viewCompleted

  return {
    slug: project.slug,
    eyebrow,
    title: project.title,
    description: project.scope,
    visual,
    actions: [
      {
        label: ctaLabel,
        href: getProjectPath(project.slug),
        emphasis: "primary",
        ariaLabel: `${ctaLabel} : ${project.title}`,
      },
      {
        label: CARD_LABELS.contact,
        href: CONTACT_HREF,
        emphasis: "secondary",
        ariaLabel: `${CARD_LABELS.contact} : ${project.title}`,
      },
    ],
  }
}

function buildDomainTitleMap(
  domains: readonly DomainDocument[]
): Map<string, string> {
  return new Map(domains.map((domain) => [domain.slug, domain.title]))
}

export function createCaseStudyCardReader(
  deps: CaseStudyCardReaderDeps
): CaseStudyCardReader {
  async function loadCards(
    projects: readonly CaseStudyDocument[],
    domains: readonly DomainDocument[]
  ): Promise<readonly CaseStudyCard[]> {
    if (projects.length === 0) return []
    const domainTitles = buildDomainTitleMap(domains)
    const mediaById = await resolveCoverMedia(projects, deps.getMedia)
    return projects.map((project) => buildCard(project, domainTitles, mediaById))
  }

  return {
    async getFeaturedCaseStudyCards(limit = 3) {
      if (limit <= 0) return []
      const [projects, domains] = await Promise.all([
        deps.getPublishedCaseStudies(),
        deps.getPublishedDomains(),
      ])
      return loadCards(
        selectCompletedCaseStudies(projects).slice(0, Math.max(0, limit)),
        domains
      )
    },

    async getOngoingCaseStudyCards(limit?: number) {
      if (limit !== undefined && limit <= 0) return []
      const [projects, domains] = await Promise.all([
        deps.getPublishedCaseStudies(),
        deps.getPublishedDomains(),
      ])
      return loadCards(selectOngoingCaseStudies(projects, limit), domains)
    },

    async getRealisationsIndexCards(requestedDomain?: string | null) {
      const [projects, domains] = await Promise.all([
        deps.getPublishedCaseStudies(),
        deps.getPublishedDomains(),
      ])
      const completedProjects = selectCompletedCaseStudies(projects)
      const filterableDomains = domains.filter((domain) =>
        completedProjects.some((project) =>
          project.domains?.includes(domain.slug)
        )
      )
      const tabs = filterableDomains.length >= 2 ? filterableDomains : []
      const normalized = requestedDomain?.trim() || null
      const activeDomain =
        normalized && tabs.some((tab) => tab.slug === normalized)
          ? normalized
          : null
      const selectedCompleted = activeDomain
        ? completedProjects.filter((project) =>
            project.domains?.includes(activeDomain)
          )
        : completedProjects
      const selectedOngoing = selectOngoingCaseStudies(projects)

      const domainTitles = buildDomainTitleMap(domains)
      const mediaById = await resolveCoverMedia(
        [...selectedCompleted, ...selectedOngoing],
        deps.getMedia
      )

      return {
        completed: selectedCompleted.map((project) =>
          buildCard(project, domainTitles, mediaById)
        ),
        ongoing: selectedOngoing.map((project) =>
          buildCard(project, domainTitles, mediaById)
        ),
        tabs,
        activeDomain,
      }
    },

    async getRelatedCaseStudyCardsForDomain(
      slug: string,
      limit: number = RELATED_REALISATIONS_LIMIT
    ) {
      if (limit <= 0) return []
      const [projects, domains] = await Promise.all([
        deps.getPublishedCaseStudies(),
        deps.getPublishedDomains(),
      ])
      if (!domains.some((domain) => domain.slug === slug)) return []
      return loadCards(selectRelatedCaseStudies(projects, slug, limit), domains)
    },

    async getRelatedCaseStudyCardsForProject(
      project: CaseStudyDocument,
      limit: number = RELATED_REALISATIONS_LIMIT
    ) {
      if (!project.domains?.length || limit <= 0) return []
      const [projects, domains] = await Promise.all([
        deps.getPublishedCaseStudies(),
        deps.getPublishedDomains(),
      ])
      const targetDomains = new Set(project.domains)
      const selected = selectCompletedCaseStudies(projects)
        .filter(
          (other) =>
            other.slug !== project.slug &&
            (other.domains?.some((slug) => targetDomains.has(slug)) ?? false)
        )
        .slice(0, Math.max(0, limit))
      return loadCards(selected, domains)
    },
  }
}

const defaultReader = createCaseStudyCardReader({
  getPublishedCaseStudies,
  getPublishedDomains,
  getMedia: async (id) => (await getContentSource()).getMedia(id),
})

export function getFeaturedCaseStudyCards(
  limit = 3
): Promise<readonly CaseStudyCard[]> {
  return defaultReader.getFeaturedCaseStudyCards(limit)
}

export function getOngoingCaseStudyCards(
  limit?: number
): Promise<readonly CaseStudyCard[]> {
  return defaultReader.getOngoingCaseStudyCards(limit)
}

export function getRealisationsIndexCards(
  requestedDomain?: string | null
): Promise<RealisationsIndexCards> {
  return defaultReader.getRealisationsIndexCards(requestedDomain)
}

export function getRelatedCaseStudyCardsForDomain(
  slug: string,
  limit: number = RELATED_REALISATIONS_LIMIT
): Promise<readonly CaseStudyCard[]> {
  return defaultReader.getRelatedCaseStudyCardsForDomain(slug, limit)
}

export function getRelatedCaseStudyCardsForProject(
  project: CaseStudyDocument,
  limit: number = RELATED_REALISATIONS_LIMIT
): Promise<readonly CaseStudyCard[]> {
  return defaultReader.getRelatedCaseStudyCardsForProject(project, limit)
}
