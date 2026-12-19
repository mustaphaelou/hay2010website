import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

/**
 * The numbered row list (a supporting primitive, not a Bloc, #156).
 *
 * One row is one whole-row link: the title anchor carries an `::after`
 * overlay, the focus ring is drawn on the row, and the arrow nudges only on a
 * fine pointer and under the reduced-motion preference.
 *
 * A row without a destination (a Carrières opening has no detail route) keeps
 * the same numbering and hairlines and carries its context lines and one
 * action instead of the title link. The gate and the destination stay with the
 * caller.
 */
export interface RowListItem {
  /** The row's destination; omit when the record has no route of its own. */
  readonly href?: string
  readonly title: string
  readonly summary?: string
  /** A short context line under the title (contract, place…). */
  readonly meta?: ReactNode
  /** A detail line under the summary (dates…). */
  readonly detail?: ReactNode
  /** One action for a row without a destination (e.g. the gated mailto CTA). */
  readonly action?: ReactNode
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
      {items.map((item, index) => {
        const linked = Boolean(item.href)

        return (
          <li
            key={`${item.title}-${index}`}
            data-slot={linked ? "domain-row" : "opening-row"}
            className="relative border-be border-line has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-ink"
          >
            <div className="flex items-baseline justify-between gap-6 py-6">
              <div className="flex items-baseline gap-5">
                <span
                  aria-hidden="true"
                  data-slot={linked ? "domain-row-numeral" : "row-index"}
                  className="shrink-0 whitespace-nowrap text-meta text-subtle tabular-nums"
                >
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0">
                  <Heading className="text-heading text-ink">
                    {linked ? (
                      <Link
                        href={item.href as string}
                        className="after:absolute after:inset-0 focus-visible:outline-transparent"
                      >
                        {item.title}
                      </Link>
                    ) : (
                      item.title
                    )}
                  </Heading>
                  {item.meta ? (
                    <p className="mbs-2 text-copy font-medium text-electric-deep">
                      {item.meta}
                    </p>
                  ) : null}
                  {item.summary ? (
                    <p className="mbs-2 max-w-[56ch] text-copy text-body">
                      {item.summary}
                    </p>
                  ) : null}
                  {item.detail ? (
                    <p className="mbs-4 text-copy text-body">{item.detail}</p>
                  ) : null}
                  {item.action ? (
                    <div className="mbs-6">{item.action}</div>
                  ) : null}
                </div>
              </div>
              {linked ? (
                <HugeiconsIcon
                  icon={ArrowRight02Icon}
                  strokeWidth={1.4}
                  aria-hidden="true"
                  data-icon="inline-end"
                  className="shrink-0 text-ink/40"
                />
              ) : null}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
