import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * The band surface (trame §4, #156).
 *
 * One band is one idea on one surface: the 1440 px page, the fluid gutter and
 * the section rhythm come from the same place so a page composes surfaces,
 * never paddings. A band carries one tone; hairlines mark the change between
 * tones, and no band is ever wrapped in a card or given a shadow.
 */
export const BAND_SHELL = "mx-auto max-w-page px-gutter"

export type BandTone = "surface" | "paper" | "ink" | "accent"

const TONES: Record<BandTone, string> = {
  surface: "bg-surface text-ink",
  paper: "bg-paper text-ink",
  ink: "bg-ink text-surface",
  accent: "bg-orange text-ink",
}

export function Band({
  tone = "surface",
  labelledBy,
  label,
  children,
  className,
}: {
  readonly tone?: BandTone
  /** The id of the band's claim heading, when it has one. */
  readonly labelledBy?: string
  /** An accessible name for a band whose section has no claim heading. */
  readonly label?: string
  readonly children: ReactNode
  readonly className?: string
}) {
  return (
    <section
      data-slot="band"
      data-tone={tone}
      aria-labelledby={labelledBy}
      aria-label={label}
      className={cn(TONES[tone], className)}
    >
      <div className={cn(BAND_SHELL, "py-section")}>{children}</div>
    </section>
  )
}
