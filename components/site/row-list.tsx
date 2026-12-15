import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"

import { cn } from "@/lib/utils"

/**
 * The numbered domain row list (a supporting primitive, not a Bloc, #156).
 *
 * One row is one whole-row link: the title anchor carries an `::after`
 * overlay, the focus ring is drawn on the row, and the arrow nudges only on a
 * fine pointer and under the reduced-motion preference.
 */
export interface RowListItem {
  readonly href: string
  readonly title: string
  readonly summary?: string
}

export function RowList({
  items,
  label,
  headingLevel = 3,
  className,
}: {
  readonly items: readonly RowListItem[]
  readonly label?: string
  /**
   * Heading level of a row title. The homepage rows sit under a band h2 and
   * use h3; the domain index has no intermediate band heading and asks for
   * h2 so the outline stays h1 → h2.
   */
  readonly headingLevel?: 2 | 3
  readonly className?: string
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3"

  return (
    <ol
      data-slot="row-list"
      aria-label={label}
      className={cn("border-bs border-line", className)}
    >
      {items.map((item, index) => (
        <li
          key={item.href}
          data-slot="domain-row"
          className="relative border-be border-line has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-ink"
        >
          <div className="flex items-baseline justify-between gap-6 py-6">
            <div className="flex items-baseline gap-5">
              <span
                aria-hidden="true"
                data-slot="domain-row-numeral"
                className="text-meta text-copper tabular-nums"
              >
                {String(index + 1).padStart(2, "0")}
              </span>
              <div>
                <Heading className="text-heading text-ink">
                  <Link
                    href={item.href}
                    className="after:absolute after:inset-0 focus-visible:outline-transparent"
                  >
                    {item.title}
                  </Link>
                </Heading>
                {item.summary ? (
                  <p className="mbs-2 max-w-[56ch] text-copy text-body">
                    {item.summary}
                  </p>
                ) : null}
              </div>
            </div>
            <HugeiconsIcon
              icon={ArrowRight02Icon}
              strokeWidth={1.4}
              aria-hidden="true"
              data-icon="inline-end"
              className="shrink-0 text-ink/40"
            />
          </div>
        </li>
      ))}
    </ol>
  )
}
