import { ProjectCardCarousel } from "@/components/realisations/project-card-carousel"
import { Band } from "@/components/site/band"
import { SectionBand } from "@/components/site/section-band"
import type { CaseStudyCard } from "@/lib/site/project-cards"

/** The related band's code-owned claim, within the #156 copy budget. */
export const RELATED_REALISATIONS_CLAIM = "Réalisations dans ce domaine"

/**
 * The related Réalisations band of a Domaine d'activité (#156/#159).
 *
 * Up to three published Réalisations whose `domaines` relation names this
 * Domaine, rendered with the shared image-led `ProjectCardCarousel`. No
 * match → the whole band is omitted by the caller and by this guard: never an
 * empty carousel, never a placeholder. Card selection and cover resolution
 * happen in the route through `lib/site/project-cards.ts`.
 */
export function DomaineRelated({
  cards,
}: {
  readonly cards: readonly CaseStudyCard[]
}) {
  if (cards.length === 0) return null

  return (
    <Band
      tone="surface"
      labelledBy="domaine-realisations"
      bleed={
        <ProjectCardCarousel
          cards={cards}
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
