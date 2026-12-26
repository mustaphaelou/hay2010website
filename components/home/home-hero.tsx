import Image from "next/image"
import Link from "next/link"

import { HomeHeroVisual } from "@/components/home/home-hero-visual"
import { Button } from "@/components/ui/button"
import type { HeroBlock, MediaRecord } from "@/lib/content/types"
import { COMPANY } from "@/lib/site/company"

/**
 * Accueil hero — compact full-bleed visual stage with a grouped upper-center
 * claim and paired Tesla-like actions (ADR-0009 §5).
 *
 * Two content states, never a third:
 * - a rights-cleared documentary photograph: full-bleed `<Image>` with
 *   intrinsic dimensions and the dark legibility scrim;
 * - without a photograph: the approved HAY2010 original vector scene (a dusk
 *   avenue of public-lighting masts) on a near-black/electric field. It is an
 *   illustration, not a fake photograph and not evidence of real work.
 *
 * The hero stays single and static: no carousel, no image zoom, no entrance
 * animation. Its compact showcase height uses the single fluid `--spacing-hero`
 * token so the following band peeks below the fold on desktop, while uploaded
 * media layers sit `absolute inset-0` so they never stretch the stage. Copy and
 * paired actions sit together in an upper-center stack with the display
 * headline at Tesla's 48→64 px / weight 500 range. The primary action is the
 * contact/quote path (electric blue), the secondary is the white high-contrast
 * link to the proof pages.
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
  // Tesla pairs a primary conversion path with one secondary "learn" path.
  // The content seam supplies both; priority is a design decision here.
  const primaryIndex = links.findIndex((link) => link.href === "/contact")
  const orderedLinks =
    primaryIndex > 0
      ? [links[primaryIndex], ...links.filter((_, index) => index !== primaryIndex)]
      : links

  return (
    <section
      aria-labelledby="accueil-titre"
      className="relative overflow-clip bg-ink text-surface"
    >
      <div
        data-slot="hero-stage"
        className="relative grid [min-block-size:var(--spacing-hero)]"
      >
        {image ? (
          <>
            <div
              data-slot="hero-media"
              className="pointer-events-none absolute inset-0 overflow-clip"
            >
              {/*
                `unoptimized` is a rights control, not a performance choice
                (ADR-0004): a withdrawn photograph must not stay reachable from
                the Next image cache. The media host stays out of
                `images.remotePatterns` for the same reason.
              */}
              <Image
                src={image.srcLarge ?? image.src}
                alt={image.alt}
                width={image.width}
                height={image.height}
                loading="eager"
                fetchPriority="high"
                unoptimized
                className="block size-full object-cover object-center"
              />
            </div>
            <div
              aria-hidden="true"
              className="accueil-hero-veil pointer-events-none absolute inset-0"
            />
          </>
        ) : (
          <div
            data-slot="hero-visual"
            className="accueil-hero-fallback pointer-events-none absolute inset-0 overflow-clip"
          >
            <HomeHeroVisual />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-linear-to-b from-ink/65 via-ink/25 to-ink/45"
            />
          </div>
        )}

        <div
          data-slot="hero-copy"
          className="relative mx-auto flex w-full max-w-page flex-col items-center justify-start gap-7 px-gutter [padding-block-start:var(--spacing-hero-pad-start)] [padding-block-end:var(--spacing-hero-pad-end)] text-center"
        >
          <div className="flex w-full flex-col items-center gap-3.5">
            <p
              data-slot="hero-eyebrow"
              className="text-label text-surface/80"
            >
              {COMPANY.brand} · {COMPANY.base}
            </p>

            <h1
              id="accueil-titre"
              className="max-w-[18ch] text-display text-balance wrap-anywhere text-surface [text-shadow:0_2px_28px_oklch(0_0_none/0.45)]"
            >
              {headline}
            </h1>

            {block?.tagline ? (
              <p
                data-slot="hero-proof"
                className="max-w-[48ch] text-lead text-pretty text-surface/80 [text-shadow:0_1px_16px_oklch(0_0_none/0.35)]"
              >
                {block.tagline}
              </p>
            ) : null}
          </div>

          {orderedLinks.length > 0 ? (
            <div
              className={`grid w-full grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-3 ${
                orderedLinks.length > 1 ? "max-w-[33rem]" : "max-w-[16rem]"
              }`}
            >
              {orderedLinks.map((link, index) => {
                const isPrimary =
                  link.href === "/contact" || (primaryIndex < 0 && index === 0)
                return (
                  <Button
                    key={`${link.href}-${link.label}`}
                    render={<Link href={link.href} />}
                    nativeButton={false}
                    variant={isPrimary ? "primary" : "secondary"}
                    tone={isPrimary ? "hero" : "inverse"}
                    className="[min-block-size:3rem] w-full min-w-0 justify-center"
                  >
                    {link.label}
                  </Button>
                )
              })}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  )
}
