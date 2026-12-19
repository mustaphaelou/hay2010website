import type { DomainDocument } from "@/lib/content/types"

import { DomainTiles } from "@/components/site/domain-tiles"

/**
 * The published-domain catalogue — the one list the domain index renders
 * (ADR-0009 §4). The homepage and the index share `DomainTiles`; the index
 * asks for h2 card titles because its page claim is the only heading above
 * them. Only domains returned by the seam are passed in, so a gated domain can
 * never reach this list.
 */
export function DomaineList({
  domains,
}: {
  readonly domains: readonly DomainDocument[]
}) {
  if (domains.length === 0) return null

  return (
    <DomainTiles
      label="Domaines d’activité"
      headingLevel={2}
      className="mbs-10"
      domains={domains}
    />
  )
}
