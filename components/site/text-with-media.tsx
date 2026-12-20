import type { ReactNode } from "react"

import { Band, type BandTone } from "@/components/site/band"
import {
  SectionBand,
  type SectionBandClaimSize,
  type SectionBandTone,
} from "@/components/site/section-band"

/**
 * Text with media — the asymmetric split (the `text_with_media` Bloc, #156).
 *
 * Prose on one side, an optional media slot on the other; the mirrored variant
 * puts the media first. The copy column takes seven of the twelve tracks and
 * never narrows below four, as the Bloc anatomy requires. Media is optional and
 * the composition never invents one: a caller supplies cleared content or the
 * slot stays absent.
 */
const SECTION_BAND_TONE: Record<BandTone, SectionBandTone> = {
  surface: "light",
  paper: "light",
  ink: "dark",
}

export interface TextWithMediaProps {
  /** The claim heading id; the band's `aria-labelledby` points at it. */
  readonly id: string
  /** The code-owned section label. */
  readonly eyebrow: string
  /** The one claim of the band. */
  readonly claim: ReactNode
  /** The one proof line under the claim, when there is one. */
  readonly proof?: ReactNode
  /** At most one call to action. */
  readonly action?: ReactNode
  /** Band surface tone; the header tone follows it. */
  readonly tone?: BandTone
  readonly level?: 1 | 2 | 3
  readonly size?: SectionBandClaimSize
  /** The optional other column: a cleared photograph, a figure, a list… */
  readonly media?: ReactNode
  /** Mirror the split so the copy sits on the inline-end side. */
  readonly mediaFirst?: boolean
  readonly className?: string
  /** The prose column under the claim. */
  readonly children?: ReactNode
}

export function TextWithMedia({
  id,
  eyebrow,
  claim,
  proof,
  action,
  tone = "surface",
  level = 2,
  size = "title",
  media,
  mediaFirst = false,
  className,
  children,
}: TextWithMediaProps) {
  const hasMedia = media !== undefined && media !== null
  const mirrored = hasMedia && mediaFirst

  const copy = (
    <div
      data-slot="text-with-media-copy"
      className={
        hasMedia
          ? `flex flex-col md:col-span-7 ${
              mirrored ? "md:col-start-6" : "md:col-start-1"
            }`
          : "flex flex-col items-center text-center md:col-span-8 md:col-start-3"
      }
    >
      <SectionBand
        id={id}
        eyebrow={eyebrow}
        claim={claim}
        proof={proof}
        action={action}
        tone={SECTION_BAND_TONE[tone]}
        level={level}
        size={size}
        align={hasMedia ? "start" : "center"}
      />

      {children ? (
        <div
          data-slot="text-with-media-body"
          className={
            hasMedia
              ? "mbs-8"
              : "mbs-8 max-w-[62ch] text-copy text-body"
          }
        >
          {children}
        </div>
      ) : null}
    </div>
  )

  const mediaColumn = hasMedia ? (
    <div
      data-slot="text-with-media-media"
      className={`md:col-span-4 ${
        mirrored ? "md:col-start-1" : "md:col-start-9"
      }`}
    >
      {media}
    </div>
  ) : null

  return (
    <Band tone={tone} labelledBy={id} className={className}>
      <div
        data-slot="text-with-media"
        data-media-side={hasMedia ? (mirrored ? "start" : "end") : "none"}
        className="grid gap-10 md:grid-cols-12 md:gap-8"
      >
        {mirrored ? mediaColumn : null}
        {copy}
        {hasMedia && !mirrored ? mediaColumn : null}
      </div>
    </Band>
  )
}
