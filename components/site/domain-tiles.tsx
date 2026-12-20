import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"

import { DomainVisual } from "@/components/site/domain-visual"
import type { DomainDocument } from "@/lib/content/types"

/**
 * The published-domain catalogue tiles (ADR-0009 §4).
 *
 * Shared by the homepage and the `/domaines-activite` index so every Domaine
 * presents the same Tesla-like product card: an original vector scene on a
 * dark field, the title, a short summary and one whole-tile link. The heading
 * level is the caller's outline decision (h3 on the homepage under the band
 * h2, h2 on the index under the page h1).
 */
export function DomainTiles({
  domains,
  headingLevel = 3,
  label = "Domaines d’activité",
  className,
}: {
  readonly domains: readonly DomainDocument[]
  readonly headingLevel?: 2 | 3
  readonly label?: string
  readonly className?: string
}) {
  if (domains.length === 0) return null
  const Heading = headingLevel === 2 ? "h2" : "h3"

  return (
    <ul
      data-slot="domain-tile-grid"
      aria-label={label}
      className={`grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 ${className ?? ""}`}
    >
      {domains.map((domain, index) => (
        <li key={domain.slug} data-slot="domain-tile" className="flex">
          <article className="group/tile relative flex h-full w-full flex-col overflow-clip rounded-[var(--radius-control)] bg-paper text-ink has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-electric">
            <div
              data-slot="domain-tile-visual"
              className="relative aspect-[4/3] overflow-clip bg-ink text-surface"
            >
              <DomainVisual slug={domain.slug} />
              <span
                aria-hidden="true"
                data-slot="domain-tile-numeral"
                className="absolute inset-bs-4 start-4 rounded-[var(--radius-control)] bg-ink/55 px-2 py-0.5 text-meta tabular-nums text-surface/90"
              >
                {String(index + 1).padStart(2, "0")}
              </span>
            </div>
            <div className="flex flex-1 flex-col p-6">
              <Heading className="text-heading text-ink">
                <Link
                  href={`/domaines-activite/${domain.slug}`}
                  className="after:absolute after:inset-0 focus-visible:outline-transparent"
                >
                  {domain.title}
                </Link>
              </Heading>
              <p
                data-slot="domain-tile-summary"
                className="mbs-2.5 max-w-[48ch] text-copy text-body"
              >
                {domain.summary}
              </p>
              <span
                aria-hidden="true"
                className="mbs-auto inline-flex items-center gap-2 pbs-6 text-sm font-medium text-electric-deep"
              >
                Découvrir
                <HugeiconsIcon
                  icon={ArrowRight02Icon}
                  strokeWidth={1.5}
                  aria-hidden="true"
                  data-icon="inline-end"
                  className="size-4"
                />
              </span>
            </div>
          </article>
        </li>
      ))}
    </ul>
  )
}
