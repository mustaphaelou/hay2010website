import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Image from "next/image"
import Link from "next/link"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

/**
 * The product-card tile (ADR-0009 §4, keeping the `tile_grid` Bloc of #156).
 *
 * Tesla-like anatomy: a flat light-grey 4 px card, a media field on top and a
 * quiet content block underneath. Never a border, shadow, lift or image zoom.
 * Two media states remain:
 * - a rights-cleared cover in the 16:9/3:2 field;
 * - the dark typographic field with the project's service and year when no
 *   rights-cleared photograph exists (never a stock or generated "project").
 *
 * One whole-tile link, named by the title; the trailing arrow is decorative
 * and nudges 2 px on a fine pointer under `prefers-reduced-motion:
 * no-preference` (see globals.css).
 */
export interface TileCover {
  readonly src: string
  readonly srcLarge?: string
  readonly alt: string
  readonly width?: number
  readonly height?: number
}

export function Tile({
  href,
  title,
  meta,
  description,
  cover = null,
  fallback,
  ctaLabel = "Voir la réalisation",
  priority = false,
}: {
  readonly href: string
  readonly title: string
  readonly meta?: ReactNode
  readonly description?: ReactNode
  readonly cover?: TileCover | null
  /** Content of the dark field when no cleared cover exists. */
  readonly fallback?: ReactNode
  readonly ctaLabel?: string
  readonly priority?: boolean
}) {
  return (
    <article
      data-slot="tile"
      className="group/tile relative flex h-full w-full flex-col overflow-clip rounded-[var(--radius-control)] bg-paper text-ink has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-electric"
    >
      <div
        data-slot="tile-media"
        className="relative aspect-[3/2] overflow-clip bg-ink text-surface"
      >
        {cover?.src ? (
          <Image
            src={cover.srcLarge ?? cover.src}
            alt={cover.alt}
            width={cover.width ?? 1200}
            height={cover.height ?? 800}
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            priority={priority}
            unoptimized
            className="size-full object-cover"
          />
        ) : (
          <div
            data-slot="tile-fallback"
            className="relative flex size-full flex-col justify-between overflow-clip bg-linear-to-br from-ink via-ink to-electric-deep p-5"
          >
            <svg
              aria-hidden="true"
              focusable="false"
              viewBox="0 0 600 400"
              preserveAspectRatio="xMidYMid slice"
              className="pointer-events-none absolute inset-0 size-full opacity-55"
            >
              <g stroke="var(--color-surface)" strokeOpacity=".13" strokeWidth="1">
                <path d="M120 0 L-80 400 M240 0 L40 400 M360 0 L160 400 M480 0 L280 400 M600 0 L400 400 M720 0 L520 400" />
                <path d="M0 90 H600 M0 190 H600 M0 290 H600" />
              </g>
              <circle cx="474" cy="88" r="132" fill="var(--color-electric)" fillOpacity=".16" />
              <circle cx="474" cy="88" r="126" fill="none" stroke="var(--color-surface)" strokeOpacity=".16" />
              <circle cx="474" cy="88" r="74" fill="none" stroke="var(--color-electric)" strokeOpacity=".45" />
              <path d="M48 334 L184 236 L300 300 L424 174 L552 222" fill="none" stroke="var(--color-electric)" strokeWidth="2" strokeOpacity=".75" />
              <g fill="var(--color-surface)">
                <circle cx="48" cy="334" r="4" />
                <circle cx="184" cy="236" r="4" />
                <circle cx="300" cy="300" r="4" />
                <circle cx="424" cy="174" r="4" />
                <circle cx="552" cy="222" r="4" />
              </g>
            </svg>
            <div
              data-slot="tile-fallback-content"
              className="relative flex size-full flex-col justify-between"
            >
              {fallback ?? <span className="text-label text-surface/70">{meta}</span>}
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5 sm:p-6">
        {meta ? (
          <p data-slot="tile-meta" className="text-meta text-subtle">
            {meta}
          </p>
        ) : null}
        <h3 className="mbs-2 text-heading text-ink">
          <Link
            href={href}
            className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-transparent"
          >
            {title}
          </Link>
        </h3>
        {description ? (
          <p
            data-slot="tile-description"
            className="mbs-2 line-clamp-3 max-w-[46ch] text-copy text-body"
          >
            {description}
          </p>
        ) : null}
        <span
          aria-hidden="true"
          data-slot="tile-cta"
          className="mbs-6 mt-auto inline-flex items-center gap-2 pt-2 text-sm font-medium text-electric-deep"
        >
          {ctaLabel}
          <HugeiconsIcon
            icon={ArrowRight02Icon}
            strokeWidth={1.5}
            aria-hidden="true"
            data-icon="inline-end"
          />
        </span>
      </div>
    </article>
  )
}

/**
 * The tile grid: three columns at ≥1024 px, two at ≥640 px, one below, with
 * Tesla's 24 px gap (not a hairline grid — each card is a flat grey surface).
 */
export function TileGrid({
  children,
  className,
}: {
  readonly children: ReactNode
  readonly className?: string
}) {
  return (
    <ul
      data-slot="tile-grid"
      className={cn(
        "grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3",
        className
      )}
    >
      {children}
    </ul>
  )
}
