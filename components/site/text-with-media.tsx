import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

/**
 * The text-with-media split (the `text_with_media` Bloc, #156).
 *
 * Prose on one side (7/12 at `md` and above, so never narrower than 4/12)
 * and an optional media slot on the other. The mirrored variant alternates
 * the sides. A section without media is complete: the slot is simply absent,
 * never an empty frame.
 */
export function TextWithMedia({
  id,
  label,
  children,
  media,
  mirrored = false,
  className,
}: {
  /** Id of the section heading; the fiche band points its aria-labelledby here. */
  readonly id: string
  readonly label: ReactNode
  readonly children: ReactNode
  /** Optional media slot; omitted when the content carries no cleared image. */
  readonly media?: ReactNode
  readonly mirrored?: boolean
  readonly className?: string
}) {
  const proseColumn = mirrored
    ? "md:col-span-7 md:col-start-6 md:row-start-1"
    : "md:col-span-7 md:col-start-1 md:row-start-1"
  const mediaColumn = mirrored
    ? "md:col-span-5 md:col-start-1 md:row-start-1"
    : "md:col-span-5 md:col-start-8 md:row-start-1"

  return (
    <div
      data-slot="text-with-media"
      data-mirrored={mirrored ? "true" : undefined}
      className={cn("grid gap-8 md:grid-cols-12", className)}
    >
      <div className={cn("flex flex-col gap-4", proseColumn)}>
        <h2 id={id} className="text-title-sm text-ink">
          {label}
        </h2>
        <div className="flex max-w-[62ch] flex-col gap-5 text-copy text-body">
          {children}
        </div>
      </div>

      {media ? (
        <div data-slot="text-with-media-media" className={mediaColumn}>
          {media}
        </div>
      ) : null}
    </div>
  )
}
