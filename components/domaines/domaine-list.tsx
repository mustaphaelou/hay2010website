import type { DomainDocument } from "@/lib/content/types"
import { getDomainPath } from "@/lib/site/domaines"

import { RowList } from "@/components/site/row-list"

/**
 * The published-domain list — the one list the domain index renders.
 *
 * #156 "Domaine d’activité index": the same numbered, whole-row link list as
 * the homepage's Domaines d’activité band, on the index's paper band. The
 * shared `RowList` owns the numeral, the hairline separators, the one link per
 * row, the whole-row target and the focus ring. The index asks for h2 row
 * titles because its page claim is the only heading above them.
 *
 * Only domains returned by the seam are passed in, so a gated domain can
 * never reach this list.
 */
export function DomaineList({
  domains,
}: {
  readonly domains: readonly DomainDocument[]
}) {
  if (domains.length === 0) return null

  return (
    <RowList
      label="Domaines d’activité"
      headingLevel={2}
      className="mbs-10"
      items={domains.map((domain) => ({
        href: getDomainPath(domain.slug),
        title: domain.title,
        summary: domain.summary,
      }))}
    />
  )
}
