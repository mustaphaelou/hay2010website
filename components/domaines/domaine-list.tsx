import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"

import type { DomainDocument } from "@/lib/content/types"
import { getDomainPath } from "@/lib/site/domaines"

/**
 * The published-domain list — the one list the domain index renders.
 *
 * Content-only rows separated by 1 px rules (brand direction §2.4: no cards,
 * no shadows). Each row is one link: the title carries it and its `::after`
 * overlay makes the whole row the target, so the accessible name is the domain
 * name itself and a keyboard user tabs once per row. The row-level ring, the
 * hover/press response and the arrow's 150 ms glide are declared in
 * `globals.css` on `data-slot="domaines-index-row"` — the same pattern as the
 * Accueil rows, keyed separately because this list sits on paper, not on ink.
 * The numeral and the arrow are decorative. Only domains returned by the seam
 * are passed in, so a gated domain can never reach this list.
 */
export function DomaineList({
  domains,
}: {
  readonly domains: readonly DomainDocument[]
}) {
  if (domains.length === 0) return null

  return (
    <ol className="mbs-14 border-bs border-line lg:mbs-20">
      {domains.map((domain, index) => (
        <li
          key={domain.slug}
          data-slot="domaines-index-row"
          className="relative border-be border-line"
        >
          <div className="flex items-baseline justify-between gap-6 py-6">
            <div className="flex min-w-0 items-baseline gap-5">
              <span
                data-slot="domaines-index-numeral"
                aria-hidden="true"
                className="shrink-0 text-meta text-copper tabular-nums"
              >
                {String(index + 1).padStart(2, "0")}
              </span>

              <div className="min-w-0">
                <h2 className="text-heading text-ink">
                  <Link
                    href={getDomainPath(domain.slug)}
                    className="focus-visible:outline-transparent"
                  >
                    {domain.title}
                  </Link>
                </h2>

                {domain.summary ? (
                  <p className="mbs-2 max-w-[56ch] text-copy text-body">
                    {domain.summary}
                  </p>
                ) : null}
              </div>
            </div>

            <HugeiconsIcon
              icon={ArrowRight02Icon}
              strokeWidth={1.4}
              aria-hidden="true"
              data-icon="inline-end"
              className="shrink-0 text-copper/50"
            />
          </div>
        </li>
      ))}
    </ol>
  )
}
