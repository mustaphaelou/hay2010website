"use client"

import { useCallback, useId, useRef, useState } from "react"
import Link from "next/link"
import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  ArrowUpRight01Icon,
  Cancel01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { DomainVisual } from "@/components/site/domain-visual"
import { SiteLogo } from "@/components/site/site-logo"
import { Button } from "@/components/ui/button"
import type {
  HeadquartersLocation,
  PresenceMapLocation,
  PresenceMapPhoto,
} from "@/lib/map/types"
import { formatLocationMeta, prefersReducedMotion } from "@/lib/map/utils"

export type PresenceMapSelection =
  | { readonly kind: "headquarters" }
  | { readonly kind: "location"; readonly location: PresenceMapLocation }

/**
 * Zero-autoplay mini photo carousel inside the Réalisation map card (Spec #224
 * / #228, ADR-0012).
 *
 * Uses a native horizontal scroll-snap track (`overflow-x: auto`) so swipe,
 * trackpad, and keyboard work natively without timers or custom touch hacks.
 */
function PhotoMiniCarousel({
  photos,
  title,
  domainSlug,
}: {
  readonly photos: readonly PresenceMapPhoto[]
  readonly title: string
  readonly domainSlug: string
}) {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const carouselId = useId()

  const scrollToIndex = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(photos.length - 1, index))
      setActiveIndex(clamped)
      const track = trackRef.current
      if (!track) return
      const width = track.clientWidth
      track.scrollTo({
        left: clamped * width,
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      })
    },
    [photos.length]
  )

  const handleScroll = useCallback(() => {
    const track = trackRef.current
    if (!track || track.clientWidth === 0) return
    const next = Math.round(track.scrollLeft / track.clientWidth)
    const clamped = Math.max(0, Math.min(photos.length - 1, next))
    if (clamped !== activeIndex) setActiveIndex(clamped)
  }, [activeIndex, photos.length])

  function handleTrackKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (photos.length <= 1) return
    if (event.key === "ArrowRight") {
      event.preventDefault()
      scrollToIndex(activeIndex + 1)
    } else if (event.key === "ArrowLeft") {
      event.preventDefault()
      scrollToIndex(activeIndex - 1)
    } else if (event.key === "Home") {
      event.preventDefault()
      scrollToIndex(0)
    } else if (event.key === "End") {
      event.preventDefault()
      scrollToIndex(photos.length - 1)
    }
  }

  if (photos.length === 0) {
    return (
      <div
        data-slot="presence-map-card-fallback-visual"
        className="presence-map__card-media"
      >
        <DomainVisual slug={domainSlug} />
        <div className="presence-map__card-media-scrim" aria-hidden="true" />
      </div>
    )
  }

  const currentPhoto = photos[activeIndex] ?? photos[0]
  const hasMultiple = photos.length > 1

  return (
    <div
      role="region"
      aria-roledescription="carrousel"
      aria-label={`Photos — ${title}`}
      data-slot="presence-map-photo-carousel"
      className="presence-map__card-media-shell"
    >
      <div className="presence-map__card-media">
        <div
          id={carouselId}
          ref={trackRef}
          tabIndex={hasMultiple ? 0 : undefined}
          onScroll={handleScroll}
          onKeyDown={handleTrackKeyDown}
          className="presence-map__carousel-track"
        >
          {photos.map((photo) => (
            <div key={photo.id} className="presence-map__carousel-slide">
              {/* eslint-disable-next-line @next/next/no-img-element -- served directly as uploaded (ADR-0004) */}
              <img
                src={photo.src}
                alt={photo.alt}
                width={photo.width}
                height={photo.height}
                decoding="async"
                className="h-full w-full object-cover"
              />
            </div>
          ))}
        </div>

        <div className="presence-map__card-media-scrim" aria-hidden="true" />

        {hasMultiple ? (
          <>
            <span className="presence-map__carousel-counter" aria-hidden="true">
              {activeIndex + 1} / {photos.length}
            </span>

            <div className="presence-map__carousel-bar">
              <button
                type="button"
                className="presence-map__carousel-arrow presence-map__carousel-arrow--prev"
                aria-label="Photo précédente"
                aria-controls={carouselId}
                disabled={activeIndex === 0}
                onClick={() => scrollToIndex(activeIndex - 1)}
              >
                <HugeiconsIcon
                  icon={ArrowLeft01Icon}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>

              <div
                className="presence-map__carousel-dots"
                role="group"
                aria-label="Choisir une photo"
              >
                {photos.map((photo, index) => (
                  <button
                    key={photo.id}
                    type="button"
                    className="presence-map__carousel-dot"
                    aria-label={`Photo ${index + 1} sur ${photos.length}`}
                    aria-current={index === activeIndex ? "true" : undefined}
                    onClick={() => scrollToIndex(index)}
                  >
                    <span aria-hidden="true" />
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="presence-map__carousel-arrow presence-map__carousel-arrow--next"
                aria-label="Photo suivante"
                aria-controls={carouselId}
                disabled={activeIndex === photos.length - 1}
                onClick={() => scrollToIndex(activeIndex + 1)}
              >
                <HugeiconsIcon
                  icon={ArrowRight01Icon}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>
            </div>
          </>
        ) : null}
      </div>

      {currentPhoto.caption || currentPhoto.credit ? (
        <p className="presence-map__carousel-caption">
          {currentPhoto.caption ? <span>{currentPhoto.caption}</span> : null}
          {currentPhoto.caption && currentPhoto.credit ? " — " : null}
          {currentPhoto.credit ? (
            <span className="text-subtle">{currentPhoto.credit}</span>
          ) : null}
        </p>
      ) : null}
    </div>
  )
}

/**
 * Locked floating overlay card (desktop left) or bottom sheet (mobile <48rem)
 * for either the Rabat Siège social or a selected mapped Réalisation.
 */
export function PresenceMapCard({
  id,
  titleId,
  surface,
  selection,
  headquarters,
  closeButtonRef,
  onClose,
}: {
  readonly id: string
  readonly titleId: string
  readonly surface: "accueil" | "contact"
  readonly selection: PresenceMapSelection
  readonly headquarters: HeadquartersLocation
  readonly closeButtonRef: React.RefObject<HTMLButtonElement | null>
  readonly onClose: () => void
}) {
  if (selection.kind === "headquarters") {
    return (
      <div
        id={id}
        role="dialog"
        aria-modal="false"
        aria-labelledby={titleId}
        data-slot="presence-map-card"
        data-kind="headquarters"
        className="presence-map__card presence-map__card--hq"
      >
        <div className="presence-map__card-header">
          <div className="presence-map__card-brand">
            <SiteLogo size="sm" />
            <span className="presence-map__card-kicker-badge">
              Siège social
            </span>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="presence-map__card-close"
            aria-label="Fermer la fiche"
            onClick={onClose}
          >
            <HugeiconsIcon
              icon={Cancel01Icon}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>
        </div>

        <div className="presence-map__card-body">
          <h3 id={titleId} className="presence-map__card-title">
            {headquarters.title}
          </h3>
          <div className="presence-map__hq-details">
            <p className="presence-map__hq-address">{headquarters.address}</p>
            <p className="presence-map__hq-email">{headquarters.email}</p>
          </div>
        </div>

        <div className="presence-map__card-actions">
          {surface === "accueil" ? (
            <Button
              render={<Link href="/contact" />}
              nativeButton={false}
              variant="primary"
              className="min-h-11 w-full"
            >
              Nous contacter
            </Button>
          ) : (
            <Button
              render={<a href={`mailto:${headquarters.email}`} />}
              nativeButton={false}
              variant="primary"
              className="min-h-11 w-full"
            >
              Nous contacter
            </Button>
          )}

          <Button
            render={
              <a
                href={headquarters.directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
              />
            }
            nativeButton={false}
            variant="secondary"
            className="min-h-11 w-full"
          >
            Itinéraire
            <HugeiconsIcon
              icon={ArrowUpRight01Icon}
              strokeWidth={1.6}
              aria-hidden="true"
              data-icon="inline-end"
            />
          </Button>
        </div>
      </div>
    )
  }

  const { location } = selection
  const metaLine = formatLocationMeta(location)

  return (
    <div
      id={id}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      data-slot="presence-map-card"
      data-kind="location"
      className="presence-map__card presence-map__card--realisation"
    >
      <div className="presence-map__card-media-wrap">
        <PhotoMiniCarousel
          key={location.id}
          photos={location.photos}
          title={location.traceLabel ?? location.title}
          domainSlug={location.domainSlug}
        />
        <button
          ref={closeButtonRef}
          type="button"
          className="presence-map__card-close presence-map__card-close--floating"
          aria-label="Fermer la fiche"
          onClick={onClose}
        >
          <HugeiconsIcon
            icon={Cancel01Icon}
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </button>
      </div>

      <div className="presence-map__card-scroll">
        <div className="presence-map__card-body">
          <div className="presence-map__card-kicker">
            <p className="presence-map__card-eyebrow">{location.domainLabel}</p>
            {location.traceLabel ? (
              <p className="presence-map__card-trace-label">
                {location.traceLabel}
              </p>
            ) : null}
          </div>
          <h3 id={titleId} className="presence-map__card-title">
            {location.title}
          </h3>
          <p className="presence-map__card-meta">{metaLine}</p>
          <p className="presence-map__card-scope">{location.scope}</p>
        </div>

        <div className="presence-map__card-actions">
          <Button
            render={<Link href={location.href} />}
            nativeButton={false}
            variant="primary"
            className="min-h-11 w-full"
          >
            Voir la réalisation
          </Button>
          {surface === "accueil" ? (
            <Button
              render={<Link href="/contact" />}
              nativeButton={false}
              variant="secondary"
              className="min-h-11 w-full"
            >
              Nous contacter
            </Button>
          ) : (
            <Button
              render={<a href={`mailto:${headquarters.email}`} />}
              nativeButton={false}
              variant="secondary"
              className="min-h-11 w-full"
            >
              Nous contacter
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
