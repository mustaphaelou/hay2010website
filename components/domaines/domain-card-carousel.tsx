import { CardCarousel } from "@/components/site/card-carousel"
import { DomainVisual } from "@/components/site/domain-visual"
import { FeatureCard } from "@/components/site/feature-card"
import type { DomainDocument } from "@/lib/content/types"

/**
 * Published Domaines as the shared image-led card carousel.
 *
 * Accueil and the `/domaines-activite` index render this same component: each
 * card is one published Domaine, its original HAY2010 vector scene fills the
 * frame, the approved summary sits over the scrim and the two actions are the
 * Domaine page (primary) and Contact (light secondary). No gated Domaine is
 * passed in; an empty set renders nothing.
 */
const DOMAIN_CARD_LABELS = {
  eyebrow: "Domaine d’activité",
  discover: "Découvrir le domaine",
  contact: "Nous contacter",
} as const

export function DomainCardCarousel({
  domains,
  headingLevel = 3,
  ariaLabel = "Domaines d’activité",
  className,
}: {
  readonly domains: readonly DomainDocument[]
  /** h3 on Accueil under its band h2; h2 on the index under its h1. */
  readonly headingLevel?: 2 | 3
  readonly ariaLabel?: string
  readonly className?: string
}) {
  if (domains.length === 0) return null

  return (
    <CardCarousel
      ariaLabel={ariaLabel}
      items={domains.map((domain) => ({
        id: domain.slug,
        label: domain.title,
      }))}
      className={className}
    >
      {domains.map((domain, index) => (
        <FeatureCard
          key={domain.slug}
          eyebrow={`${DOMAIN_CARD_LABELS.eyebrow} · ${String(index + 1).padStart(2, "0")}`}
          title={domain.title}
          description={domain.summary}
          headingLevel={headingLevel}
          visual={<DomainVisual slug={domain.slug} />}
          actions={[
            {
              label: DOMAIN_CARD_LABELS.discover,
              href: `/domaines-activite/${domain.slug}`,
              emphasis: "primary",
              ariaLabel: `${DOMAIN_CARD_LABELS.discover} : ${domain.title}`,
            },
            {
              label: DOMAIN_CARD_LABELS.contact,
              href: "/contact",
              emphasis: "secondary",
              ariaLabel: `${DOMAIN_CARD_LABELS.contact} : ${domain.title}`,
            },
          ]}
        />
      ))}
    </CardCarousel>
  )
}
