import Image from "next/image"

import { CardCarousel } from "@/components/site/card-carousel"
import { DomainVisual } from "@/components/site/domain-visual"
import { FeatureCard } from "@/components/site/feature-card"
import type { CaseStudyCard } from "@/lib/site/project-cards"

/**
 * Published Réalisations and Chantiers en cours as the shared image-led card
 * carousel (the approved Accueil card system, rolled out to every project
 * surface).
 *
 * Renders pre-assembled `CaseStudyCard` records produced by
 * `lib/site/project-cards.ts`. A rights-cleared photo fills the card as an
 * `<Image>`; otherwise the card's Domaine scene is the full-bleed original
 * illustration.
 */
export function ProjectCardCarousel({
  cards,
  ariaLabel,
  headingLevel = 3,
  className,
  priority = false,
}: {
  readonly cards: readonly CaseStudyCard[]
  /** Accessible name of the carousel region. */
  readonly ariaLabel: string
  readonly headingLevel?: 2 | 3
  readonly className?: string
  /** Mark the first cleared cover as the early-loaded image of a band. */
  readonly priority?: boolean
}) {
  if (cards.length === 0) return null

  return (
    <CardCarousel
      ariaLabel={ariaLabel}
      items={cards.map((card) => ({
        id: card.slug,
        label: card.title,
      }))}
      className={className}
    >
      {cards.map((card, index) => {
        const visual =
          card.visual.kind === "photo" ? (
            <Image
              src={card.visual.src}
              alt={card.visual.alt}
              width={card.visual.width}
              height={card.visual.height}
              sizes="(min-width: 1024px) 1060px, 100vw"
              priority={priority && index === 0}
              unoptimized
              className="size-full object-cover"
            />
          ) : (
            <DomainVisual slug={card.visual.domainSlug} />
          )

        return (
          <FeatureCard
            key={card.slug}
            eyebrow={card.eyebrow}
            title={card.title}
            description={card.description}
            headingLevel={headingLevel}
            visual={visual}
            actions={card.actions}
          />
        )
      })}
    </CardCarousel>
  )
}
