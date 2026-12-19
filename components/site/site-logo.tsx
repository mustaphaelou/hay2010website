import Image from "next/image"

import { cn } from "@/lib/utils"

/**
 * The supplied HAY2010 badge (public/brand — the only logo).
 *
 * ADR-0009 keeps the owner-supplied badge as the brand mark while moving the
 * surrounding chrome to the Tesla-like system: the header shows it at 44 px on
 * the white bar, the compact footer shows it plain on white, and the optional
 * light-grey chip keeps `2010.Sarl` legible on a dark surface. The SVG is
 * served as a vector (`unoptimized`), so rasterising it cannot lose fine edges.
 */
const HEIGHT = {
  sm: "h-11",
  md: "h-[52px]",
} as const

export function SiteLogo({
  chip = false,
  priority = false,
  tone = "color",
  size = "md",
}: {
  chip?: boolean
  priority?: boolean
  /** `white` is the stencil for dark/photographic surfaces. */
  tone?: "color" | "white"
  /** `sm` = 44 px header/drawer mark, `md` = 52 px footer/identity mark. */
  size?: keyof typeof HEIGHT
}) {
  return (
    <span
      className={cn(
        "inline-flex w-fit",
        chip && "rounded-[var(--radius-control)] bg-paper p-2"
      )}
    >
      <Image
        src={
          tone === "white"
            ? "/brand/hay2010-logo-white.svg"
            : "/brand/hay2010-logo.svg"
        }
        alt="HAY2010"
        width={468}
        height={355}
        priority={priority}
        unoptimized
        className={cn("w-auto", HEIGHT[size])}
      />
    </span>
  )
}
