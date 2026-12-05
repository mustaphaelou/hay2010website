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
 *   vertical cinema veil that keeps both the overlay glass header and the
 *   centered copy above WCAG AA contrast while melting into `--color-navy-deep`
 *   at the bottom edge.
 * - Approved navy fallback: when no cleared photograph is published yet, a pure
 *   CSS atmospheric lighting field (`--color-navy`, `--color-badge-blue`,
 *   `--color-orange`, `--color-navy-deep`) gives depth behind the centered
 *   typographic stage — no stock video, no generated imagery, no placeholder.
 *
 * Every layer shares one CSS grid cell (`col-start-1 row-start-1`), so no
 * `z-index` ladder is needed inside the hero and `.accueil-hero-copy` sizes the
 * minimum block height cleanly on small screens.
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
      <div className="grid min-h-svh">
        {image ? (
          <>
            <div className="accueil-hero-media pointer-events-none col-start-1 row-start-1">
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

        <div className="accueil-hero-copy relative col-start-1 row-start-1 mx-auto flex w-full max-w-page flex-col items-center justify-center px-gutter pbs-[calc(var(--header-height)+3.5rem)] pbe-16 text-center lg:pbs-[calc(var(--header-height)+4.5rem)] lg:pbe-24">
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
            className="mbs-6 max-w-[18ch] text-[clamp(2.25rem,1.2rem+4.5vw,5rem)] leading-[1.04] font-medium tracking-[-0.03em] text-balance text-surface"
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
                  size={index === 0 ? "lg" : "default"}
                  variant={index === 0 ? "inverse" : "link-inverse"}
                  className={
                    index === 0
                      ? "bg-surface font-semibold text-navy shadow-[0_20px_50px_rgb(0_0_0/0.35)] hover:bg-orange hover:text-navy"
                      : undefined
                  }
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
