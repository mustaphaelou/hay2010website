import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Image from "next/image"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import type { HeroBlock, MediaRecord } from "@/lib/content/types"
import { COMPANY } from "@/lib/site/company"

/**
 * Accueil hero — full-viewport dark stage in the tea-sarl layout, built on
 * HAY2010's institutional navy palette (brand direction §2.2, §2.5, §2.7).
 *
 * Two content states, never a third:
 * - Cleared documentary photograph: full-bleed `<Image>` with explicit
 *   intrinsic dimensions (zero layout shift), 22 s single-pass Ken Burns
 *   (guarded by `prefers-reduced-motion: no-preference`), and a navy radial +
 *   vertical cinema veil that keeps the centered copy above WCAG AA contrast
 *   while melting into `--color-navy-deep` at the bottom edge.
 * - Approved navy fallback: when no cleared photograph is published yet, a pure
 *   CSS atmospheric lighting field (`--color-navy`, `--color-badge-blue`,
 *   `--color-orange`, `--color-navy-deep`) gives depth behind the centered
 *   typographic stage — no stock video, no generated imagery, no placeholder.
 *
 * Every layer shares one CSS grid cell (`col-start-1 row-start-1`), so no
 * `z-index` ladder is needed inside the hero; the copy is the `hero-copy` slot
 * and the stage carries the minimum block height on small screens.
 */

/** A media record good enough to render as the hero photograph. */
type RenderableHeroMedia = MediaRecord & {
  readonly src: string
  readonly width: number
  readonly height: number
}

function renderableMedia(
  media: MediaRecord | null
): RenderableHeroMedia | null {
  if (!media?.src || !media.width || !media.height) return null
  return media as RenderableHeroMedia
}

export function HomeHero({
  block,
  media,
  title,
}: {
  /** The hero block from the page document; absent blocks fall back to the title. */
  readonly block: HeroBlock | null
  /** The cleared media record resolved through the content seam, if any. */
  readonly media: MediaRecord | null
  /** Page title, used as the headline when the hero block is absent. */
  readonly title: string
}) {
  const headline = block?.headline ?? title
  const image = renderableMedia(media)
  const links = block?.links ?? []

  return (
    <section
      aria-labelledby="accueil-titre"
      className="relative overflow-clip bg-navy text-surface"
    >
      <div
        data-slot="hero-stage"
        className="grid [min-block-size:var(--spacing-hero)]"
      >
        {image ? (
          <>
            <div data-slot="hero-media" className="pointer-events-none col-start-1 row-start-1">
              {/*
                `unoptimized` is a rights control, not a performance choice
                (ADR-0004): the Next image optimizer keeps derived bytes in
                `.next/cache/images`, serves a stale copy while its upstream 404s
                and re-persists it, so a withdrawn photograph would stay
                reachable from this origin after `purgeOnRevoke`. Serving the
                stored 1920 px derivative directly keeps every copy of the bytes
                in the bucket, where revocation can delete it. The media host is
                also kept out of `images.remotePatterns` for the same reason.
              */}
              <Image
                src={image.srcLarge ?? image.src}
                alt={image.alt}
                width={image.width}
                height={image.height}
                loading="eager"
                fetchPriority="high"
                unoptimized
                className="size-full object-cover"
              />
            </div>
            <div
              aria-hidden="true"
              className="accueil-hero-veil pointer-events-none relative col-start-1 row-start-1"
            />
          </>
        ) : (
          <div
            aria-hidden="true"
            className="accueil-hero-atmosphere pointer-events-none col-start-1 row-start-1"
          />
        )}

        {/* The sticky header now sits above the hero in flow, so the copy's top
            padding no longer adds --header-height to clear an overlay. */}
        <div data-slot="hero-copy" className="relative col-start-1 row-start-1 mx-auto flex w-full max-w-page flex-col items-center justify-center px-gutter pbs-14 pbe-16 text-center lg:pbs-18 lg:pbe-24">
          <p className="inline-flex items-center gap-2.5 rounded-full border border-surface/15 bg-surface/6 px-4 py-1.5 text-label text-surface/85 uppercase backdrop-blur-xs">
            <span
              aria-hidden="true"
              className="size-1.5 shrink-0 rounded-full bg-orange"
            />
            <span>
              {COMPANY.brand} · {COMPANY.base}
            </span>
          </p>

          <h1
            id="accueil-titre"
            className="mbs-6 line-clamp-3 max-w-[18ch] text-display text-balance text-surface md:line-clamp-2"
          >
            {headline}
          </h1>

          {block?.tagline ? (
            <p className="mbs-5 max-w-[48ch] text-copy text-pretty text-surface/75">
              {block.tagline}
            </p>
          ) : null}

          {links.length > 0 ? (
            <div className="mbs-9 flex flex-wrap items-center justify-center gap-x-7 gap-y-4">
              {links.map((link, index) => (
                <Button
                  key={`${link.href}-${link.label}`}
                  render={<Link href={link.href} />}
                  nativeButton={false}
                  variant={index === 0 ? "primary" : "link"}
                  tone={index === 0 ? "hero" : "inverse"}
                >
                  {link.label}
                  <HugeiconsIcon
                    icon={ArrowRight02Icon}
                    strokeWidth={1.4}
                    data-icon="inline-end"
                  />
                </Button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  )
}
