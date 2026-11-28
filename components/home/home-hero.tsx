import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Image from "next/image"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import type { HeroBlock, MediaRecord } from "@/lib/content/types"
import { COMPANY } from "@/lib/site/company"

/**
 * Accueil hero — the one section that carries the page h1 (ticket #23).
 *
 * Two content states, never a third: a licensed documentary photograph when the
 * content source carries a cleared media record with intrinsic dimensions, and
 * otherwise the typographic ink fallback. Stock, generated and placeholder
 * images are forbidden (docs/brand/brand-direction.md §2.5, §4), so an absent
 * image is rendered as type on ink — not as a grey frame or a drawn scene.
 *
 * No layout shift: the image, the veil and the copy share one grid cell
 * (`layout.md` "Stack layers with grid"), so the copy's minimum height sizes the
 * hero and the photograph fills it without absolute positioning or a z-index.
 * The image keeps `width`/`height` so the aspect ratio is reserved before the
 * bytes arrive. Motion (Ken Burns + copy rise) is declared only under
 * `prefers-reduced-motion: no-preference` in `globals.css`.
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
      className="overflow-clip bg-ink text-surface"
    >
      <div className="grid min-h-hero">
        {image ? (
          <>
            <div className="accueil-hero-media col-start-1 row-start-1">
              <Image
                src={image.src}
                alt={image.alt}
                width={image.width}
                height={image.height}
                sizes="100vw"
                loading="eager"
                className="size-full object-cover"
              />
            </div>
            {/* One veil, not two washes: the copy side keeps its contrast and
                the photograph keeps its light (brand direction §2.5).
                `relative` matters: a replaced element (<img>) paints after the
                backgrounds of the blocks that follow it, so a static veil would
                stay under the photograph however late it sits in the DOM. */}
            <div
              aria-hidden="true"
              className="accueil-hero-veil relative col-start-1 row-start-1"
            />
          </>
        ) : null}

        <div className="accueil-hero-copy relative col-start-1 row-start-1 mx-auto flex w-full max-w-page flex-col justify-end px-gutter pbs-24 pbe-section">
          <p className="text-label text-orange uppercase">
            {COMPANY.brand} · {COMPANY.base}
          </p>

          <h1
            id="accueil-titre"
            className="mbs-6 max-w-[18ch] text-display text-balance"
          >
            {headline}
          </h1>

          {block?.tagline ? (
            <p className="mbs-6 max-w-[46ch] text-copy text-surface/75">
              {block.tagline}
            </p>
          ) : null}

          {links.length > 0 ? (
            <div className="mbs-9 flex flex-wrap items-center gap-x-7 gap-y-4">
              {links.map((link, index) => (
                <Button
                  key={`${link.href}-${link.label}`}
                  render={<Link href={link.href} />}
                  nativeButton={false}
                  variant={index === 0 ? "inverse" : "link-inverse"}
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
