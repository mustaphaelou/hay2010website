import Image from "next/image"

import { CardCarousel } from "@/components/site/card-carousel"
import { DomainVisual } from "@/components/site/domain-visual"
import { FeatureCard } from "@/components/site/feature-card"
import type {
  CaseStudyDocument,
  DomainDocument,
  MediaRecord,
} from "@/lib/content/types"
import { getProjectPath, isOngoingCaseStudy } from "@/lib/site/projects"

/**
 * Published Réalisations and Chantiers en cours as the shared image-led card
 * carousel (the approved Accueil card system, rolled out to every project
 * surface).
 *
 * A rights-cleared cover fills the card as an `<Image>`; without one the
 * project's Domaine scene is the full-bleed original illustration. The eyebrow
 * is the record's own facts (status, Domaine, buyer when publishable,
 * location, year) and the description is its approved scope. The primary
 * action opens the fiche (or the ongoing chantier), the light secondary goes
 * to Contact. Ongoing cards visibly say « En cours » and never show results,
 * progress, percentages or an unverified completion date.
 */
export const PROJECT_CARD_LABELS = {
  ongoing: "En cours",
  viewOngoing: "Voir le chantier",
  viewCompleted: "Voir la réalisation",
  contact: "Nous contacter",
} as const

export function ProjectCardCarousel({
  projects,
  covers,
  domains,
  ariaLabel,
  headingLevel = 3,
  className,
  priority = false,
}: {
  readonly projects: readonly CaseStudyDocument[]
  /** One resolved cover per project, in the same order (`null` → vector art). */
  readonly covers: readonly (MediaRecord | null)[]
  /** Published Domaines, used only to resolve the factual label. */
  readonly domains?: readonly DomainDocument[]
  /** Accessible name of the carousel region. */
  readonly ariaLabel: string
  readonly headingLevel?: 2 | 3
  readonly className?: string
  /** Mark the first cleared cover as the early-loaded image of a band. */
  readonly priority?: boolean
}) {
  if (projects.length === 0) return null
  const domainTitles = new Map(
    (domains ?? []).map((domain) => [domain.slug, domain.title])
  )

  return (
    <CardCarousel
      ariaLabel={ariaLabel}
      items={projects.map((project) => ({
        id: project.slug,
        label: project.title,
      }))}
      className={className}
    >
      {projects.map((project, index) => {
        const cover = covers[index] ?? null
        const ongoing = isOngoingCaseStudy(project)
        const domainLabels = (project.domains ?? [])
          .map((slug) => domainTitles.get(slug))
          .filter((label): label is string => Boolean(label))
        const domainLabel = domainLabels[0] ?? project.service
        const facts = [
          ongoing ? PROJECT_CARD_LABELS.ongoing : null,
          domainLabel,
          project.clientName,
          project.location,
          String(project.year),
        ]
          .filter(Boolean)
          .join(" · ")
        const ctaLabel = ongoing
          ? PROJECT_CARD_LABELS.viewOngoing
          : PROJECT_CARD_LABELS.viewCompleted
        const visualSlug = project.domains?.[0] ?? "projet"
        const visual = cover?.src ? (
          <Image
            src={cover.srcLarge ?? cover.src}
            alt={cover.alt}
            width={cover.width ?? 1600}
            height={cover.height ?? 900}
            sizes="(min-width: 1024px) 1060px, 100vw"
            priority={priority && index === 0}
            unoptimized
            className="size-full object-cover"
          />
        ) : (
          <DomainVisual slug={visualSlug} />
        )

        return (
          <FeatureCard
            key={project.slug}
            eyebrow={facts}
            title={project.title}
            description={project.scope}
            headingLevel={headingLevel}
            visual={visual}
            actions={[
              {
                label: ctaLabel,
                href: getProjectPath(project.slug),
                emphasis: "primary",
                ariaLabel: `${ctaLabel} : ${project.title}`,
              },
              {
                label: PROJECT_CARD_LABELS.contact,
                href: "/contact",
                emphasis: "secondary",
                ariaLabel: `${PROJECT_CARD_LABELS.contact} : ${project.title}`,
              },
            ]}
          />
        )
      })}
    </CardCarousel>
  )
}
