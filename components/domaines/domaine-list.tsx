import type { DomainDocument } from "@/lib/content/types"

import { DomainCardCarousel } from "@/components/domaines/domain-card-carousel"

/**
 * The published-domain catalogue on the approved image-led card system: the
 * shared `DomainCardCarousel` also used on Accueil. The index asks for h2 card
 * titles because its page claim is the only heading above them. Only domains
 * returned by the seam are passed in, so a gated domain can never reach this
 * list.
 */
export function DomaineList({
  domains,
}: {
  readonly domains: readonly DomainDocument[]
}) {
  if (domains.length === 0) return null

  return (
    <DomainCardCarousel
      ariaLabel="Domaines d’activité"
      headingLevel={2}
      className="mbs-10"
      domains={domains}
    />
  )
}
