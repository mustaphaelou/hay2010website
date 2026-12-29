"use client"

import type { PresenceMapLocation } from "@/lib/map/types"
import { formatLocationMeta } from "@/lib/map/utils"

/**
 * Compact desktop fine-pointer hover preview for a Tracé d'intervention
 * (ADR-0014, Spec #224 / #228).
 *
 * Rendered ONLY when `matchMedia("(hover: hover) and (pointer: fine)")` is
 * true; touch devices never mount this component and never get sticky hover
 * tooltips. Styled inside `@media (hover: hover) and (pointer: fine)` too.
 */
export function PresenceMapPreview({
  location,
  position,
}: {
  readonly location: PresenceMapLocation
  readonly position: {
    readonly x: number
    readonly y: number
    readonly placement?: "above" | "below"
  }
}) {
  const firstPhoto = location.photos[0] ?? null
  const metaLine = formatLocationMeta({
    location: location.location,
    year: location.year,
  })
  const placement = position.placement ?? "above"

  return (
    <div
      data-slot="presence-map-preview"
      data-placement={placement}
      aria-hidden="true"
      className="presence-map__preview"
      style={{
        insetInlineStart: `${Math.round(position.x)}px`,
        insetBlockStart: `${Math.round(position.y)}px`,
      }}
    >
      {firstPhoto ? (
        <div className="presence-map__preview-thumb">
          {/* eslint-disable-next-line @next/next/no-img-element -- served directly as uploaded (ADR-0004) */}
          <img
            src={firstPhoto.src}
            alt=""
            width={firstPhoto.width}
            height={firstPhoto.height}
            decoding="async"
            className="h-full w-full object-cover"
          />
        </div>
      ) : null}
      <div className="presence-map__preview-copy">
        <p className="presence-map__preview-eyebrow">{location.domainLabel}</p>
        <p className="presence-map__preview-title">
          {location.traceLabel ? `${location.traceLabel} — ` : ""}
          {location.title}
        </p>
        <p className="presence-map__preview-meta">{metaLine}</p>
      </div>
    </div>
  )
}
