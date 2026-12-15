import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Image from "next/image"
import Link from "next/link"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

/**
 * The product-card tile (the `tile_grid` Bloc, #156).
 *
 * Two media states, never a third: a rights-cleared cover in a 3:2 field, or
 * the navy typographic field when no photograph is cleared. One whole-tile
 * link named by the title; the arrow is the only hover feedback and it moves
 * only on a fine pointer under `prefers-reduced-motion: no-preference`.
 * No border, no shadow, no lift, no image zoom.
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
  /** Content of the navy 3:2 field when no cleared cover exists. */
  readonly fallback?: ReactNode
  readonly ctaLabel?: string
  readonly priority?: boolean
}) {
  return (
    <article
      data-slot="tile"
      className="group/tile relative flex h-full flex-col bg-surface text-ink has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-ink"
    >
      <div
        data-slot="tile-media"
        className="relative aspect-[3/2] overflow-clip bg-navy text-surface"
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
            className="flex size-full flex-col justify-between bg-linear-to-br from-navy to-navy-deep p-5"
          >
            {fallback ?? <span className="text-label uppercase">{meta}</span>}
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5 sm:p-6">
        {meta ? (
          <p data-slot="tile-meta" className="text-meta text-body uppercase">
            {meta}
          </p>
        ) : null}
        <h3 className="mbs-3 text-heading text-ink">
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
            className="mbs-2 line-clamp-3 max-w-[44ch] text-copy text-body"
          >
            {description}
          </p>
        ) : null}
        <span
          aria-hidden="true"
          data-slot="tile-cta"
          className="mbs-6 mt-auto inline-flex items-center gap-2 pt-2 text-sm font-medium text-ink"
        >
          {ctaLabel}
          <HugeiconsIcon
            icon={ArrowRight02Icon}
            strokeWidth={1.4}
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
 * hairline gaps (a 1 px `--color-line` grid seen through the gaps).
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
        "grid grid-cols-1 gap-px bg-line sm:grid-cols-2 lg:grid-cols-3",
        className
      )}
    >
      {children}
    </ul>
  )
}
