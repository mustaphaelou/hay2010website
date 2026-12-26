import { ProjectCardCarousel } from "@/components/realisations/project-card-carousel"
import { Band } from "@/components/site/band"
import { SectionBand } from "@/components/site/section-band"
import type { CaseStudyCard } from "@/lib/site/project-cards"

/** Public band label (#156/#162) — code-owned interface copy. */
export const CHANTIERS_EN_COURS_LABEL = "Chantiers en cours"

/**
 * The conditional « Chantiers en cours » band (#156/#162), shared by the
 * homepage and the `/realisations` index.
 *
 * It composes the existing Blocs — `Band`, `SectionBand` and the shared
 * `ProjectCardCarousel` — over ongoing records only; it is not a new block
 * kind and it creates no route. The caller picks the position (after the
 * completed cards in homepage state B, after the fallback in state A, above
 * the completed carousel on the index) and passes the card-ready records. With
 * no ongoing record the band renders nothing — never an empty carousel.
 */
export function ChantiersEnCours({
  id,
  cards,
  priority = false,
}: {
  /** Unique claim-heading id, referenced by the band's aria-labelledby. */
  readonly id: string
  /** Ongoing Chantiers en cours cards, newest first (the caller caps the homepage at 2). */
  readonly cards: readonly CaseStudyCard[]
  readonly priority?: boolean
}) {
  if (cards.length === 0) return null

  return (
    <Band
      tone="surface"
      labelledBy={id}
      bleed={
        <ProjectCardCarousel
          cards={cards}
          ariaLabel={CHANTIERS_EN_COURS_LABEL}
          headingLevel={3}
          className="mbs-10"
          priority={priority}
        />
      }
    >
      <SectionBand
        id={id}
        eyebrow="Réalisations"
        claim={CHANTIERS_EN_COURS_LABEL}
      />
    </Band>
  )
}
