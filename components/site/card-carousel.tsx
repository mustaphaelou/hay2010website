"use client"

import {
  Children,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react"

import { cn } from "@/lib/utils"

/**
 * Horizontal card carousel on a native scroll container.
 *
 * Swipe, trackpad, momentum and keyboard scrolling work without JavaScript;
 * the arrows and dots only call `scrollTo` on that native container. No slide
 * is moved with a transform and no autoplay exists. The arrows are desktop
 * controls (hidden by CSS below 48rem); the dots remain available on phones as
 * a quiet position indicator beside native swipe.
 *
 * `children` are the server-rendered cards, one per entry in `items`; `items`
 * supplies stable ids and the names used by the dot controls.
 */
export interface CardCarouselItem {
  readonly id: string
  readonly label: string
}

export function CardCarousel({
  items,
  ariaLabel,
  className,
  children,
}: {
  readonly items: readonly CardCarouselItem[]
  /** Accessible name of the carousel region, e.g. « Domaines d’activité ». */
  readonly ariaLabel: string
  readonly className?: string
  readonly children: ReactNode
}) {
  const slides = Children.toArray(children)
  const count = slides.length
  const multi = count > 1
  const itemSignature = items.map((item) => item.id).join("\u001f")
  const trackId = useId()
  const trackRef = useRef<HTMLUListElement>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const [canPrev, setCanPrev] = useState(false)
  const [canNext, setCanNext] = useState(multi)

  /** Scroll a slide's leading edge to the track's scroll-padding edge. */
  const moveTo = useCallback(
    (index: number) => {
      const track = trackRef.current
      if (!track) return
      const slide = track.children.item(index)
      if (!(slide instanceof HTMLElement)) return

      const styles = getComputedStyle(track)
      const startPad = Number.parseFloat(styles.paddingInlineStart) || 0
      const trackRect = track.getBoundingClientRect()
      const slideRect = slide.getBoundingClientRect()
      const max = Math.max(0, track.scrollWidth - track.clientWidth)
      const target = Math.min(
        max,
        Math.max(
          0,
          track.scrollLeft + slideRect.left - trackRect.left - startPad
        )
      )
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches

      track.scrollTo({
        left: target,
        behavior: multi && !reduced ? "smooth" : "auto",
      })
    },
    [multi]
  )

  const sync = useCallback(() => {
    const track = trackRef.current
    if (!track) return

    const max = Math.max(0, track.scrollWidth - track.clientWidth)
    const scroll = track.scrollLeft
    setCanPrev(scroll > 1)
    setCanNext(max > 1 && scroll < max - 1)

    if (!multi) {
      setActiveIndex(0)
      return
    }

    const styles = getComputedStyle(track)
    const startPad = Number.parseFloat(styles.paddingInlineStart) || 0
    const trackRect = track.getBoundingClientRect()
    let nearest = 0
    let best = Number.POSITIVE_INFINITY

    for (let index = 0; index < track.children.length; index += 1) {
      const slide = track.children.item(index)
      if (!(slide instanceof HTMLElement)) continue
      const slideRect = slide.getBoundingClientRect()
      const target = Math.min(
        max,
        Math.max(0, scroll + slideRect.left - trackRect.left - startPad)
      )
      const distance = Math.abs(scroll - target)
      if (distance < best) {
        best = distance
        nearest = index
      }
    }

    setActiveIndex(nearest)
  }, [multi])

  /**
   * Keyboard use of the scroll region steps whole cards instead of the
   * browser's few-pixel overflow nudge. Only events aimed at the track itself
   * are handled, so a focused action button keeps its normal key behaviour.
   */
  const handleTrackKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    if (!multi || event.target !== event.currentTarget) return
    const key = event.key
    if (
      key !== "ArrowLeft" &&
      key !== "ArrowRight" &&
      key !== "Home" &&
      key !== "End"
    ) {
      return
    }
    event.preventDefault()
    if (key === "Home") return moveTo(0)
    if (key === "End") return moveTo(count - 1)
    moveTo(
      key === "ArrowRight"
        ? Math.min(count - 1, activeIndex + 1)
        : Math.max(0, activeIndex - 1)
    )
  }

  useEffect(() => {
    const track = trackRef.current
    if (!track) return

    let cancelled = false
    let frame = 0
    const schedule = () => {
      if (cancelled) return
      window.cancelAnimationFrame(frame)
      frame = window.requestAnimationFrame(sync)
    }

    // New slides (for example after a server-side `?domaine=` filter) start
    // from the first card rather than inheriting the previous rail offset.
    track.scrollTo({ left: 0, behavior: "auto" })
    setActiveIndex(0)
    sync()
    track.addEventListener("scroll", schedule, { passive: true })

    const observer = new ResizeObserver(schedule)
    observer.observe(track)
    window.addEventListener("resize", schedule, { passive: true })

    // Fonts can settle after hydration and change card heights, not widths;
    // syncing once more keeps the dot state honest after layout settles.
    void document.fonts?.ready
      .then(() => {
        if (!cancelled) schedule()
      })
      .catch(() => undefined)

    return () => {
      cancelled = true
      window.cancelAnimationFrame(frame)
      track.removeEventListener("scroll", schedule)
      window.removeEventListener("resize", schedule)
      observer.disconnect()
    }
  }, [itemSignature, sync])

  return (
    <div
      data-slot="card-carousel"
      data-count={count}
      role="region"
      aria-roledescription="carrousel"
      aria-label={`${ariaLabel} — cartes`}
      className={cn("feature-carousel", className)}
    >
      <div
        data-slot="card-carousel-viewport"
        className="feature-carousel__viewport"
      >
        <ul
          id={trackId}
          ref={trackRef}
          data-slot="card-carousel-track"
          aria-label={`${ariaLabel} — diapositives`}
          tabIndex={multi ? 0 : undefined}
          className="feature-carousel__track"
          onKeyDown={handleTrackKeyDown}
        >
          {slides.map((slide, index) => (
            <li
              key={items[index]?.id ?? index}
              data-slot="card-carousel-slide"
              className="feature-carousel__slide"
            >
              {slide}
            </li>
          ))}
        </ul>

        {multi ? (
          <>
            <button
              type="button"
              data-slot="card-carousel-prev"
              className="feature-carousel__arrow feature-carousel__arrow--prev"
              aria-label={`Élément précédent : ${ariaLabel}`}
              aria-controls={trackId}
              disabled={!canPrev}
              onClick={() => moveTo(Math.max(0, activeIndex - 1))}
            >
              <Chevron direction="prev" />
            </button>
            <button
              type="button"
              data-slot="card-carousel-next"
              className="feature-carousel__arrow feature-carousel__arrow--next"
              aria-label={`Élément suivant : ${ariaLabel}`}
              aria-controls={trackId}
              disabled={!canNext}
              onClick={() => moveTo(Math.min(count - 1, activeIndex + 1))}
            >
              <Chevron direction="next" />
            </button>
          </>
        ) : null}
      </div>

      {multi ? (
        <div data-slot="card-carousel-dots" className="feature-carousel__dots">
          {items.map((item, index) => (
            <button
              key={item.id}
              type="button"
              data-slot="card-carousel-dot"
              className="feature-carousel__dot"
              aria-label={`Afficher ${item.label}`}
              aria-controls={trackId}
              aria-current={activeIndex === index ? "true" : undefined}
              onClick={() => moveTo(index)}
            >
              <span aria-hidden="true" />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function Chevron({ direction }: { readonly direction: "prev" | "next" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-5"
    >
      <path
        d={
          direction === "prev"
            ? "M14.5 5.5 8 12l6.5 6.5"
            : "M9.5 5.5 16 12l-6.5 6.5"
        }
      />
    </svg>
  )
}
