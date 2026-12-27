"use client"

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import {
  ArrowUpRight01Icon,
  Cancel01Icon,
  MinusSignIcon,
  PlusSignIcon,
  Target02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import type { Map as MapLibreMap, Marker as MapLibreMarker } from "maplibre-gl"

import { SiteLogo } from "@/components/site/site-logo"
import { Button } from "@/components/ui/button"
import { MOROCCO_FALLBACK_GEOJSON } from "@/lib/map/morocco-fallback"
import {
  buildPresenceMapStyle,
  DEFAULT_ACCUEIL_VIEW,
  DEFAULT_CONTACT_VIEW,
} from "@/lib/map/style"
import {
  type HeadquartersLocation,
  OPENSTREETMAP_COPYRIGHT_URL,
} from "@/lib/site/presence-map"
import { cn } from "@/lib/utils"

/**
 * First-party Carte de présence (ADR-0014, Spec #224 / #227).
 *
 * - Powered by MapLibre GL JS reading HAY2010's self-hosted OpenStreetMap
 *   PMTiles archive (`pmtilesUrl`) from the R2 media origin when configured,
 *   always layered over the bundled offline Morocco GeoJSON fallback.
 * - Strictly zero cookies, zero consent banners, zero geolocation API calls,
 *   zero third-party embeds, zero external glyphs/sprites/tiles.
 * - Renders a clean monochrome non-WebGL / SSR fallback and the semantic
 *   « Liste des implantations » directly in the HTML so keyboard, screen-reader
 *   and no-JS visitors can reach the Siège social details and outbound
 *   « Itinéraire » link without the canvas.
 */

export type PresenceMapSurface = "accueil" | "contact"

export interface PresenceMapProps {
  readonly surface: PresenceMapSurface
  readonly headquarters: HeadquartersLocation
  readonly pmtilesUrl: string | null
  readonly className?: string
}

let pmtilesProtocolRegistered = false

function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas")
    return Boolean(
      canvas.getContext("webgl2") ??
        canvas.getContext("webgl") ??
        canvas.getContext("experimental-webgl")
    )
  } catch {
    return false
  }
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

/**
 * Compact static SVG projection of the bundled Morocco GeoJSON polygon for
 * SSR and non-WebGL browsers (zero external requests, zero fake shapes).
 */
function OfflineMoroccoSilhouette({
  headquarters,
  surface,
}: {
  readonly headquarters: HeadquartersLocation
  readonly surface: PresenceMapSurface
}) {
  const { pathD, pinX, pinY } = useMemo(() => {
    const minLng = -17.5
    const maxLng = -0.6
    const minLat = 20.4
    const maxLat = 36.2
    const width = 800
    const height = 520

    const project = (lng: number, lat: number): [number, number] => {
      const x = ((lng - minLng) / (maxLng - minLng)) * width
      const y = ((maxLat - lat) / (maxLat - minLat)) * height
      return [Math.round(x * 10) / 10, Math.round(y * 10) / 10]
    }

    const first = MOROCCO_FALLBACK_GEOJSON.features[0]
    const ring =
      first && first.geometry.type === "Polygon"
        ? first.geometry.coordinates[0]
        : []
    const d = ring
      .map(([lng, lat], idx) => {
        const [x, y] = project(lng, lat)
        return `${idx === 0 ? "M" : "L"}${x} ${y}`
      })
      .join(" ")
    const [px, py] = project(
      headquarters.coordinates.lng,
      headquarters.coordinates.lat
    )
    return {
      pathD: d ? `${d} Z` : "",
      pinX: (px / width) * 100,
      pinY: (py / height) * 100,
    }
  }, [headquarters.coordinates.lat, headquarters.coordinates.lng])

  if (surface === "contact") {
    return (
      <div
        aria-hidden="true"
        className="presence-map__fallback presence-map__fallback--rabat"
      >
        <svg
          viewBox="0 0 800 520"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
        >
          <rect width="800" height="520" fill="var(--color-paper)" />
          <path
            d="M0 320 L800 200 M160 0 L520 520 M0 160 L800 410 M380 0 L410 520 M240 0 L210 520 M560 0 L610 520"
            stroke="var(--color-line)"
            strokeWidth="12"
            fill="none"
          />
          <path
            d="M0 280 Q280 265 400 260 T800 235"
            stroke="var(--color-line-strong)"
            strokeWidth="22"
            fill="none"
          />
          <path
            d="M420 0 Q412 160 400 260 T372 520"
            stroke="var(--color-line-strong)"
            strokeWidth="18"
            fill="none"
          />
          <path
            d="M0 280 Q280 265 400 260 T800 235"
            stroke="var(--color-ink)"
            strokeOpacity="0.22"
            strokeWidth="3"
            fill="none"
          />
        </svg>
      </div>
    )
  }

  return (
    <div aria-hidden="true" className="presence-map__fallback">
      <svg
        viewBox="0 0 800 520"
        preserveAspectRatio="xMidYMid meet"
        className="h-full w-full"
      >
        {pathD ? (
          <path
            d={pathD}
            fill="var(--color-paper)"
            stroke="var(--color-line-strong)"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        ) : null}
        <circle
          cx={(pinX / 100) * 800}
          cy={(pinY / 100) * 520}
          r="5"
          fill="var(--color-ink)"
          fillOpacity="0.18"
        />
      </svg>
    </div>
  )
}

function createHeadquartersMarkerElement(
  label: string,
  onActivate: (button: HTMLButtonElement) => void
): HTMLButtonElement {
  const button = document.createElement("button")
  button.type = "button"
  button.className = "presence-map__hq-marker"
  button.setAttribute("aria-label", label)
  button.setAttribute("aria-expanded", "false")
  button.setAttribute("data-slot", "presence-map-hq-marker")

  const img = document.createElement("img")
  img.src = "/brand/hay2010-logo-white.svg"
  img.alt = ""
  img.width = 24
  img.height = 18
  img.decoding = "async"
  img.className = "presence-map__hq-marker-mark"
  button.appendChild(img)

  button.addEventListener("click", (event) => {
    event.stopPropagation()
    onActivate(button)
  })
  return button
}

export function PresenceMap({
  surface,
  headquarters,
  pmtilesUrl,
  className,
}: PresenceMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const markerButtonRef = useRef<HTMLButtonElement | null>(null)
  const fallbackMarkerButtonRef = useRef<HTMLButtonElement | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)
  const lastTriggerRef = useRef<HTMLElement | null>(null)

  const [mapReady, setMapReady] = useState(false)
  const [webglUnavailable, setWebglUnavailable] = useState(false)
  const [isCardOpen, setIsCardOpen] = useState(false)

  const cardId = useId()
  const cardTitleId = useId()
  const listTitleId = useId()

  const initialView = useMemo(
    () =>
      surface === "contact"
        ? {
            center: [
              headquarters.coordinates.lng,
              headquarters.coordinates.lat,
            ] as [number, number],
            zoom: DEFAULT_CONTACT_VIEW.zoom,
          }
        : DEFAULT_ACCUEIL_VIEW,
    [headquarters.coordinates.lat, headquarters.coordinates.lng, surface]
  )

  const focusHeadquarters = useCallback(() => {
    const map = mapRef.current
    if (!map) return
    map.easeTo({
      center: [headquarters.coordinates.lng, headquarters.coordinates.lat],
      zoom: Math.max(map.getZoom(), 14),
      duration: prefersReducedMotion() ? 0 : 450,
    })
  }, [headquarters.coordinates.lat, headquarters.coordinates.lng])

  const openHeadquartersCard = useCallback(
    (trigger: HTMLElement | null) => {
      if (trigger) lastTriggerRef.current = trigger
      setIsCardOpen(true)
      focusHeadquarters()
    },
    [focusHeadquarters]
  )

  const closeCard = useCallback(() => {
    setIsCardOpen(false)
    const trigger = lastTriggerRef.current
    if (trigger && typeof trigger.focus === "function") {
      requestAnimationFrame(() => trigger.focus())
    }
  }, [])

  // Keep aria-expanded synchronised on the imperative MapLibre marker button.
  useEffect(() => {
    if (markerButtonRef.current) {
      markerButtonRef.current.setAttribute(
        "aria-expanded",
        isCardOpen ? "true" : "false"
      )
      markerButtonRef.current.setAttribute("aria-controls", cardId)
    }
  }, [cardId, isCardOpen])

  // Move focus into the opened card and handle Escape dismissal.
  useEffect(() => {
    if (!isCardOpen) return
    const focusTimer = requestAnimationFrame(() => {
      closeButtonRef.current?.focus()
    })
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault()
        closeCard()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => {
      cancelAnimationFrame(focusTimer)
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [closeCard, isCardOpen])

  // Lazy-mount MapLibre GL JS strictly on the client.
  useEffect(() => {
    const container = mapContainerRef.current
    if (!container) return

    let cancelled = false
    let mapInstance: MapLibreMap | null = null
    let markerInstance: MapLibreMarker | null = null

    async function mount() {
      if (!supportsWebGL()) {
        if (!cancelled) setWebglUnavailable(true)
        return
      }

      const [maplibre, pmtiles] = await Promise.all([
        import("maplibre-gl"),
        pmtilesUrl ? import("pmtiles") : Promise.resolve(null),
      ])
      if (cancelled || !mapContainerRef.current) return

      if (pmtiles && !pmtilesProtocolRegistered) {
        const protocol = new pmtiles.Protocol()
        maplibre.addProtocol("pmtiles", protocol.tile)
        pmtilesProtocolRegistered = true
      }

      const style = buildPresenceMapStyle(pmtilesUrl)

      try {
        mapInstance = new maplibre.Map({
          container: mapContainerRef.current,
          style,
          center: initialView.center,
          zoom: initialView.zoom,
          minZoom: 4,
          maxZoom: 18,
          attributionControl: false,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          cooperativeGestures: false,
          renderWorldCopies: false,
        })
      } catch {
        setWebglUnavailable(true)
        return
      }

      mapRef.current = mapInstance

      // Keep the bundled GeoJSON fallback cleanly visible if R2 is unreachable.
      mapInstance.on("error", () => {
        // Intentional silent degradation to bundled offline GeoJSON layers.
      })

      const markerButton = createHeadquartersMarkerElement(
        `Ouvrir la fiche du ${headquarters.title}`,
        (button) => openHeadquartersCard(button)
      )
      markerButton.setAttribute("aria-controls", cardId)
      markerButtonRef.current = markerButton

      markerInstance = new maplibre.Marker({
        element: markerButton,
        anchor: "center",
      })
        .setLngLat([headquarters.coordinates.lng, headquarters.coordinates.lat])
        .addTo(mapInstance)

      mapInstance.on("load", () => {
        if (!cancelled) setMapReady(true)
      })
    }

    void mount()

    return () => {
      cancelled = true
      markerInstance?.remove()
      markerButtonRef.current = null
      mapInstance?.remove()
      mapRef.current = null
      setMapReady(false)
    }
  }, [
    cardId,
    headquarters.coordinates.lat,
    headquarters.coordinates.lng,
    headquarters.title,
    initialView.center,
    initialView.zoom,
    openHeadquartersCard,
    pmtilesUrl,
  ])

  function handleZoomIn() {
    const map = mapRef.current
    if (!map) return
    map.zoomIn({ duration: prefersReducedMotion() ? 0 : 250 })
  }

  function handleZoomOut() {
    const map = mapRef.current
    if (!map) return
    map.zoomOut({ duration: prefersReducedMotion() ? 0 : 250 })
  }

  function handleRecenter() {
    const map = mapRef.current
    if (!map) return
    map.easeTo({
      center: initialView.center,
      zoom: initialView.zoom,
      duration: prefersReducedMotion() ? 0 : 450,
    })
  }

  const showFallback = webglUnavailable || !mapReady

  return (
    <div
      data-slot="presence-map"
      data-surface={surface}
      className={cn("presence-map", className)}
    >
      <div
        className="presence-map__frame"
        role="region"
        aria-label="Carte de présence HAY2010"
      >
        {/* MapLibre mounts into this container when WebGL is available. */}
        <div
          ref={mapContainerRef}
          className={cn(
            "presence-map__canvas",
            webglUnavailable && "hidden"
          )}
        />

        {/* Bundled offline / non-WebGL / SSR monochrome fallback */}
        {showFallback ? (
          <div className="presence-map__fallback-layer">
            <OfflineMoroccoSilhouette
              headquarters={headquarters}
              surface={surface}
            />
            {!mapReady ? (
              <button
                ref={fallbackMarkerButtonRef}
                type="button"
                data-slot="presence-map-hq-marker-fallback"
                aria-label={`Ouvrir la fiche du ${headquarters.title}`}
                aria-expanded={isCardOpen}
                aria-controls={cardId}
                onClick={() =>
                  openHeadquartersCard(fallbackMarkerButtonRef.current)
                }
                className={cn(
                  "presence-map__hq-marker presence-map__hq-marker--fallback",
                  surface === "contact"
                    ? "presence-map__hq-marker--center"
                    : "presence-map__hq-marker--morocco"
                )}
              >
                <Image
                  src="/brand/hay2010-logo-white.svg"
                  alt=""
                  width={24}
                  height={18}
                  unoptimized
                  className="presence-map__hq-marker-mark"
                />
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Zoom + / − and Recentrer controls (44 px minimum touch targets) */}
        <div
          className="presence-map__controls"
          role="group"
          aria-label="Contrôles de la carte"
        >
          <button
            type="button"
            className="presence-map__control-btn"
            aria-label="Zoomer"
            disabled={!mapReady}
            onClick={handleZoomIn}
          >
            <HugeiconsIcon
              icon={PlusSignIcon}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            className="presence-map__control-btn"
            aria-label="Dézoomer"
            disabled={!mapReady}
            onClick={handleZoomOut}
          >
            <HugeiconsIcon
              icon={MinusSignIcon}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            className="presence-map__control-btn presence-map__control-btn--recenter"
            aria-label="Recentrer la carte"
            disabled={!mapReady}
            onClick={handleRecenter}
          >
            <HugeiconsIcon
              icon={Target02Icon}
              strokeWidth={1.6}
              aria-hidden="true"
            />
            <span className="presence-map__control-label">Recentrer</span>
          </button>
        </div>

        {/* Calm status badge when zero Réalisations are mapped */}
        <div className="presence-map__badge" aria-live="polite">
          <span className="presence-map__badge-dot" aria-hidden="true" />
          <span>{headquarters.shortLabel}</span>
        </div>

        {/* Required OpenStreetMap attribution link */}
        <a
          href={OPENSTREETMAP_COPYRIGHT_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="presence-map__attribution"
        >
          © OpenStreetMap
        </a>

        {/* Siège social detail card (left overlay desktop, bottom sheet mobile) */}
        {isCardOpen ? (
          <div
            id={cardId}
            role="dialog"
            aria-modal="false"
            aria-labelledby={cardTitleId}
            data-slot="presence-map-card"
            className="presence-map__card"
          >
            <div className="presence-map__card-header">
              <SiteLogo size="sm" />
              <button
                ref={closeButtonRef}
                type="button"
                className="presence-map__card-close"
                aria-label="Fermer la fiche"
                onClick={closeCard}
              >
                <HugeiconsIcon
                  icon={Cancel01Icon}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>
            </div>

            <div className="presence-map__card-body">
              <h3 id={cardTitleId} className="text-heading text-ink">
                {headquarters.title}
              </h3>
              <p className="text-copy text-body">{headquarters.address}</p>
              <p className="text-meta font-medium text-ink">
                {headquarters.email}
              </p>
            </div>

            <div className="presence-map__card-actions">
              {surface === "accueil" ? (
                <Button
                  render={<Link href="/contact" />}
                  nativeButton={false}
                  variant="primary"
                  className="min-h-11"
                >
                  Nous contacter
                </Button>
              ) : (
                <Button
                  render={<a href={`mailto:${headquarters.email}`} />}
                  nativeButton={false}
                  variant="primary"
                  className="min-h-11"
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
                className="min-h-11"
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
        ) : null}
      </div>

      {/* Accessible keyboard / screen-reader / no-JS « Liste des implantations » */}
      <div
        className="presence-map__list-shell"
        aria-labelledby={listTitleId}
      >
        <div className="presence-map__list-header">
          <h3 id={listTitleId} className="text-meta font-medium text-subtle">
            Liste des implantations
          </h3>
        </div>
        <ul className="presence-map__list">
          <li className="presence-map__list-item">
            <div className="presence-map__list-copy">
              <p className="text-heading text-ink">{headquarters.title}</p>
              <p className="text-copy text-body">{headquarters.address}</p>
              <p className="text-meta text-subtle">{headquarters.email}</p>
            </div>
            <div className="presence-map__list-actions">
              <button
                type="button"
                className="presence-map__list-btn"
                aria-controls={cardId}
                aria-expanded={isCardOpen}
                onClick={(event) => openHeadquartersCard(event.currentTarget)}
              >
                Voir sur la carte
              </button>
              <a
                href={headquarters.directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="presence-map__list-link"
              >
                Itinéraire
                <HugeiconsIcon
                  icon={ArrowUpRight01Icon}
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
              </a>
            </div>
          </li>
        </ul>
      </div>
    </div>
  )
}
