import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * The band surface (ADR-0009 §3, keeping the Bloc vocabulary of #156).
 *
 * One band is one idea on one surface: the 1060 px page, the fluid gutter and
 * the 48–80 px section rhythm come from the same place so a page composes
 * surfaces, never paddings. The palette is Tesla-like: white, light grey and
 * near-black. There is no orange band and no navy band any more.
 */
export const BAND_SHELL = "mx-auto max-w-page px-gutter"

export type BandTone = "surface" | "paper" | "ink"

const TONES: Record<BandTone, string> = {
  surface: "bg-surface text-ink",
  paper: "bg-paper text-ink",
  ink: "bg-ink text-surface",
}

export function Band({
  tone = "surface",
  labelledBy,
  label,
  backdrop,
  bleed,
  children,
  className,
}: {
  readonly tone?: BandTone
  /** The id of the band's claim heading, when it has one. */
  readonly labelledBy?: string
  /** An accessible name for a band whose section has no claim heading. */
  readonly label?: string
  /** Optional decorative full-bleed backdrop layer behind the shell. */
  readonly backdrop?: ReactNode
  /** Optional full-bleed content rendered below the centered shell. */
  readonly bleed?: ReactNode
  readonly children: ReactNode
  readonly className?: string
}) {
  return (
    <section
      data-slot="band"
      data-tone={tone}
      aria-labelledby={labelledBy}
      aria-label={label}
      className={cn(
        TONES[tone],
        (backdrop || bleed) && "relative overflow-x-clip",
        backdrop && "overflow-clip",
        className
      )}
    >
      <div
        className={cn(BAND_SHELL, "py-section", backdrop && "relative z-10")}
      >
        {children}
      </div>
      {bleed ? (
        <div className="-mbs-section pbe-section">{bleed}</div>
      ) : null}
      {backdrop}
    </section>
  )
}
