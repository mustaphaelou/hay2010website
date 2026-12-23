import type {
  CaseStudyDocument,
  DomainDocument,
  MediaRecord,
} from "@/lib/content/types"

import { ProjectCardCarousel } from "@/components/realisations/project-card-carousel"
import { Band } from "@/components/site/band"
import { SectionBand } from "@/components/site/section-band"

/** The related band's code-owned claim, within the #156 copy budget. */
export const RELATED_REALISATIONS_CLAIM = "Réalisations dans ce domaine"

/**
 * The related Réalisations band of a Domaine d'activité (#156/#159).
 *
 * Up to three published Réalisations whose `domaines` relation names this
 * Domaine, rendered with the shared image-led `ProjectCardCarousel`. No
 * match → the whole band is omitted by the caller and by this guard: never an
 * empty carousel, never a placeholder. The selection and cover resolution
 * happen in the route through the content seam (`getRelatedCaseStudies`).
 */
export function DomaineRelated({
  domains,
  projects,
  covers,
}: {
  /** The current published Domaine, used to resolve the factual card label. */
  readonly domains: readonly DomainDocument[]
  readonly projects: readonly CaseStudyDocument[]
  /** One resolved cover per project, in the same order (`null` → typographic). */
  readonly covers: readonly (MediaRecord | null)[]
}) {
  if (projects.length === 0) return null

  return (
    <Band
      tone="surface"
      labelledBy="domaine-realisations"
      bleed={
        <ProjectCardCarousel
          projects={projects}
          covers={covers}
          domains={domains}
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
