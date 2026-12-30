"use client"

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import {
  ArrowShrink02Icon,
  ArrowUpRight01Icon,
  Building03Icon,
  FullScreenIcon,
  MinusSignIcon,
  PlusSignIcon,
  Target02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import type {
  GeoJSONSource,
  Map as MapLibreMap,
  MapLayerMouseEvent,
  Marker as MapLibreMarker,
} from "maplibre-gl"

import {
  PresenceMapCard,
  type PresenceMapSelection,
} from "@/components/map/presence-map-card"
import { PresenceMapPreview } from "@/components/map/presence-map-preview"
import {
  computePortfolioBounds,
  filterPresenceMap,
  formatBoundsAttribute,
  isPresenceMapSelectionVisible,
  type PresenceMapFilterSegment,
  type PresenceMapFilterState,
  resolveFitBoundsOptions,
  resolveInitialMapView,
  shouldShowViewRealisationsAction,
} from "@/lib/map/filtering"
import {
  isIgnorableMapTileError,
  loadMapLibreRuntime,
} from "@/lib/map/maplibre-client"
import { MOROCCO_FALLBACK_GEOJSON } from "@/lib/map/morocco-fallback"
import {
  buildMapClusterPointsGeoJSON,
  buildMapTraceLinesGeoJSON,
  buildPresenceMapStyle,
  CLUSTER_MAX_ZOOM,
  CLUSTER_RADIUS,
  DEFAULT_ACCUEIL_VIEW,
  DEFAULT_CONTACT_VIEW,
  MAP_PALETTE,
  TRACE_CLUSTER_SOURCE_ID,
  TRACE_LINES_CORE_LAYER_ID,
  TRACE_LINES_GLOW_LAYER_ID,
  TRACE_LINES_HIT_LAYER_ID,
  TRACE_LINES_SOURCE_ID,
} from "@/lib/map/style"
import {
  type HeadquartersLocation,
  OPENSTREETMAP_COPYRIGHT_URL,
  type PresenceMapLocation,
} from "@/lib/map/types"
import {
  formatLocationMeta,
  prefersReducedMotion,
  supportsWebGL,
} from "@/lib/map/utils"
import { cn } from "@/lib/utils"

/**
 * First-party Carte de présence (ADR-0014, Spec #224 / #227 / #228).
 *
 * - Powered by MapLibre GL JS reading HAY2010's self-hosted OpenStreetMap
 *   PMTiles archive (`pmtilesUrl`) from the R2 media origin when configured,
 *   always layered over the bundled offline Morocco GeoJSON fallback.
 * - Siège social sits on its own unclustered dark ink layer so no project
 *   cluster can ever swallow it.
 * - Zoomed out, mapped completed Réalisations group into electric-blue
 *   numbered clusters rendered as accessible DOM markers (zero remote glyphs).
 * - Zoomed in, street corridors render as glowing electric-blue line traces
 *   alongside crisp electric-blue point markers for single-site works.
 * - Hover previews exist strictly behind `(hover: hover) and (pointer: fine)`
 *   in both JS and CSS; touch devices never see stuck hover tooltips.
 * - Strictly zero cookies, zero consent banners, zero geolocation API calls,
 *   zero third-party embeds, zero `<form>/<input>/<textarea>/<select>`.
 */

export type PresenceMapSurface = "accueil" | "contact"

export interface PresenceMapProps {
  readonly surface: PresenceMapSurface
  readonly headquarters: HeadquartersLocation
  readonly locations?: readonly PresenceMapLocation[]
  readonly pmtilesUrl: string | null
  readonly className?: string
}

interface HoveredState {
  readonly location: PresenceMapLocation
  readonly x: number
  readonly y: number
  readonly placement: "above" | "below"
}

function supportsFineHover(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false
  return window.matchMedia("(hover: hover) and (pointer: fine)").matches
}

const MOROCCO_BOUNDS = {
  minLng: -17.5,
  maxLng: -0.6,
  minLat: 20.4,
  maxLat: 36.2,
  width: 800,
  height: 520,
} as const

function projectMoroccoCoord(lng: number, lat: number): [number, number] {
  const x =
    ((lng - MOROCCO_BOUNDS.minLng) /
      (MOROCCO_BOUNDS.maxLng - MOROCCO_BOUNDS.minLng)) *
    MOROCCO_BOUNDS.width
  const y =
    ((MOROCCO_BOUNDS.maxLat - lat) /
      (MOROCCO_BOUNDS.maxLat - MOROCCO_BOUNDS.minLat)) *
    MOROCCO_BOUNDS.height
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10]
}

function projectMoroccoPercent(lng: number, lat: number): {
  readonly x: number
  readonly y: number
} {
  const [px, py] = projectMoroccoCoord(lng, lat)
  return {
    x: (px / MOROCCO_BOUNDS.width) * 100,
    y: (py / MOROCCO_BOUNDS.height) * 100,
  }
}

function formatStatusLabel(
  headquarters: HeadquartersLocation,
  locations: readonly PresenceMapLocation[],
  showHeadquarters: boolean
): string {
  if (locations.length === 0) {
    return showHeadquarters
      ? headquarters.shortLabel
      : "Aucune réalisation cartographiée"
  }
  const projectCount = new Set(locations.map((loc) => loc.slug)).size
  const projectLabel =
    projectCount > 1
      ? `${projectCount} réalisations`
      : `${projectCount} réalisation`
  if (!showHeadquarters) {
    if (locations.length === projectCount) return projectLabel
    const traceLabel =
      locations.length > 1
        ? `${locations.length} tracés`
        : `${locations.length} tracé`
    return `${projectLabel} · ${traceLabel}`
  }
  if (locations.length === projectCount) return `Siège social · ${projectLabel}`
  const traceLabel =
    locations.length > 1
      ? `${locations.length} tracés`
      : `${locations.length} tracé`
  return `Siège social · ${projectLabel} · ${traceLabel}`
}

const SEGMENT_FILTER_OPTIONS: readonly {
  readonly id: PresenceMapFilterSegment
  readonly label: string
}[] = [
  { id: "all", label: "Tous" },
  { id: "headquarters", label: "Siège social" },
  { id: "realisations", label: "Réalisations" },
]

/**
 * Compact static SVG projection of the bundled Morocco GeoJSON polygon plus
 * mapped traces/points for SSR and non-WebGL browsers (zero external requests).
 */
function OfflineMoroccoSilhouette({
  headquarters,
  locations,
  showHeadquarters,
  hqFocus,
}: {
  readonly headquarters: HeadquartersLocation
  readonly locations: readonly PresenceMapLocation[]
  readonly showHeadquarters: boolean
  readonly hqFocus: boolean
}) {
  const { pathD, pinX, pinY, tracePaths, pointCoords } = useMemo(() => {
    const first = MOROCCO_FALLBACK_GEOJSON.features[0]
    const ring =
      first && first.geometry.type === "Polygon"
        ? first.geometry.coordinates[0]
        : []
    const d = ring
      .map(([lng, lat], idx) => {
        const [x, y] = projectMoroccoCoord(lng, lat)
        return `${idx === 0 ? "M" : "L"}${x} ${y}`
      })
      .join(" ")
    const [px, py] = projectMoroccoCoord(
      headquarters.coordinates.lng,
      headquarters.coordinates.lat
    )

    const paths: string[] = []
    const points: [number, number][] = []

    for (const loc of locations) {
      if (loc.geometry.type === "Point") {
        points.push(
          projectMoroccoCoord(
            loc.geometry.coordinates[0],
            loc.geometry.coordinates[1]
          )
        )
      } else if (loc.geometry.type === "LineString") {
        const lineD = loc.geometry.coordinates
          .map(([lng, lat], idx) => {
            const [x, y] = projectMoroccoCoord(lng, lat)
            return `${idx === 0 ? "M" : "L"}${x} ${y}`
          })
          .join(" ")
        if (lineD) paths.push(lineD)
      } else {
        for (const seg of loc.geometry.coordinates) {
          const lineD = seg
            .map(([lng, lat], idx) => {
              const [x, y] = projectMoroccoCoord(lng, lat)
              return `${idx === 0 ? "M" : "L"}${x} ${y}`
            })
            .join(" ")
          if (lineD) paths.push(lineD)
        }
      }
    }

    return {
      pathD: d ? `${d} Z` : "",
      pinX: (px / MOROCCO_BOUNDS.width) * 100,
      pinY: (py / MOROCCO_BOUNDS.height) * 100,
      tracePaths: paths,
      pointCoords: points,
    }
  }, [headquarters.coordinates.lat, headquarters.coordinates.lng, locations])

  if (hqFocus) {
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
          {tracePaths.map((d, index) => (
            <path
              key={`contact-trace-${index}`}
              d={d}
              stroke="var(--color-electric)"
              strokeWidth="4"
              strokeLinecap="round"
              fill="none"
            />
          ))}
          {pointCoords.map(([cx, cy], index) => (
            <circle
              key={`contact-pt-${index}`}
              cx={cx}
              cy={cy}
              r="6"
              fill="var(--color-electric)"
              stroke="var(--color-surface)"
              strokeWidth="2"
            />
          ))}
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
        {tracePaths.map((d, index) => (
          <path
            key={`trace-${index}`}
            d={d}
            stroke="var(--color-electric)"
            strokeWidth="4"
            strokeLinecap="round"
            fill="none"
          />
        ))}
        {pointCoords.map(([cx, cy], index) => (
          <circle
            key={`pt-${index}`}
            cx={cx}
            cy={cy}
            r="6"
            fill="var(--color-electric)"
            stroke="var(--color-surface)"
            strokeWidth="2"
          />
        ))}
        {showHeadquarters ? (
          <circle
            cx={(pinX / 100) * 800}
            cy={(pinY / 100) * 520}
            r="5"
            fill="var(--color-ink)"
            fillOpacity="0.18"
          />
        ) : null}
      </svg>
    </div>
  )
}

const HQ_TEARDROP_PATH =
  "M28 2C14.745 2 4 12.745 4 26c0 15.86 19.34 35.12 22.74 38.34a1.85 1.85 0 0 0 2.52 0C32.66 61.12 52 41.86 52 26 52 12.745 41.255 2 28 2Z"

const BUILDING_ICON_PATHS = [
  "M4 21V5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v16",
  "M14 9h5a1 1 0 0 1 1 1v11",
  "M2 21h20",
  "M7.5 8h1.5",
  "M7.5 12h1.5",
  "M10.5 8h1.5",
  "M10.5 12h1.5",
  "M8 21v-4h3v4",
  "M16.5 13h1",
  "M16.5 16.5h1",
] as const

function createSvgElement(
  tag: string,
  attrs: Readonly<Record<string, string>>
): SVGElement {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag)
  for (const [key, value] of Object.entries(attrs)) {
    el.setAttribute(key, value)
  }
  return el
}

function HeadquartersTeardropSvg() {
  return (
    <svg
      viewBox="0 0 56 68"
      aria-hidden="true"
      className="presence-map__hq-teardrop"
    >
      <path
        d={HQ_TEARDROP_PATH}
        fill="var(--color-map-hq)"
        stroke="var(--color-surface)"
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function HeadquartersPinIconSvg() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 10.5 12 4l9 6.5" />
      <path d="M5 10v9h14v-9" />
      <path d="M2 19h20" />
      <path d="M9.5 19v-5h5v5" />
    </svg>
  )
}

function createHeadquartersMarkerElement(
  ariaLabel: string,
  shortLabel: string,
  onActivate: (button: HTMLButtonElement) => void
): { wrapper: HTMLDivElement; button: HTMLButtonElement } {
  const wrapper = document.createElement("div")
  wrapper.className = "presence-map__hq-pin-wrap"
  wrapper.setAttribute("data-slot", "presence-map-hq-pin")

  const teardrop = createSvgElement("svg", {
    viewBox: "0 0 56 68",
    "aria-hidden": "true",
    class: "presence-map__hq-teardrop",
  })
  const teardropPath = createSvgElement("path", {
    d: HQ_TEARDROP_PATH,
    fill: "var(--color-map-hq)",
    stroke: "var(--color-surface)",
    "stroke-width": "3",
    "stroke-linejoin": "round",
  })
  teardrop.appendChild(teardropPath)
  wrapper.appendChild(teardrop)

  const button = document.createElement("button")
  button.type = "button"
  button.className = "presence-map__hq-marker"
  button.setAttribute("aria-label", ariaLabel)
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
  wrapper.appendChild(button)

  const callout = document.createElement("span")
  callout.className = "presence-map__hq-callout"
  callout.setAttribute("aria-hidden", "true")
  callout.textContent = shortLabel
  wrapper.appendChild(callout)

  return { wrapper, button }
}

function createClusterMarkerElement(
  count: number,
  onActivate: () => void
): HTMLButtonElement {
  const button = document.createElement("button")
  button.type = "button"
  button.className = "presence-map__cluster-marker"
  button.setAttribute("data-slot", "presence-map-cluster")
  button.setAttribute(
    "aria-label",
    `Groupe de ${count} réalisations — zoomer pour afficher`
  )
  const span = document.createElement("span")
  span.className = "presence-map__cluster-count"
  span.textContent = String(count)
  button.appendChild(span)
  button.addEventListener("click", (event) => {
    event.stopPropagation()
    onActivate()
  })
  return button
}

function createPointMarkerElement(
  location: PresenceMapLocation,
  isSelected: boolean,
  onActivate: (button: HTMLButtonElement) => void,
  onHoverChange: (
    hovering: boolean,
    button: HTMLButtonElement | null
  ) => void
): HTMLButtonElement {
  const button = document.createElement("button")
  button.type = "button"
  button.className = cn(
    "presence-map__project-marker",
    isSelected && "presence-map__project-marker--active"
  )
  button.setAttribute("data-slot", "presence-map-project-marker")
  button.setAttribute("data-location-id", location.id)
  button.setAttribute(
    "aria-label",
    `Ouvrir la fiche : ${location.traceLabel ? `${location.traceLabel} — ` : ""}${location.title}`
  )
  button.setAttribute("aria-expanded", isSelected ? "true" : "false")

  const dot = document.createElement("span")
  dot.className = "presence-map__project-marker-dot"
  dot.setAttribute("aria-hidden", "true")

  const icon = createSvgElement("svg", {
    viewBox: "0 0 24 24",
    width: "15",
    height: "15",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1.9",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
    class: "presence-map__project-marker-icon",
  })
  for (const d of BUILDING_ICON_PATHS) {
    icon.appendChild(createSvgElement("path", { d }))
  }
  dot.appendChild(icon)
  button.appendChild(dot)

  button.addEventListener("click", (event) => {
    event.stopPropagation()
    onActivate(button)
  })
  button.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse") onHoverChange(true, button)
  })
  button.addEventListener("pointerleave", () => {
    onHoverChange(false, null)
  })
  return button
}

export function PresenceMap({
  surface,
  headquarters,
  locations = [],
  pmtilesUrl,
  className,
}: PresenceMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const frameRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const markerCtorRef = useRef<typeof MapLibreMarker | null>(null)
  const hqPinWrapRef = useRef<HTMLDivElement | null>(null)
  const hqMarkerButtonRef = useRef<HTMLButtonElement | null>(null)
  const fallbackMarkerButtonRef = useRef<HTMLButtonElement | null>(null)
  const recenterButtonRef = useRef<HTMLButtonElement | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)
  const lastTriggerRef = useRef<HTMLElement | null>(null)
  const dynamicMarkersRef = useRef<Map<string, MapLibreMarker>>(new Map())
  const hoveredLineFeatureIdRef = useRef<string | number | null>(null)
  const selectedLineFeatureIdRef = useRef<string | number | null>(null)
  const selectedRef = useRef<PresenceMapSelection | null>(null)

  const [mapReady, setMapReady] = useState(false)
  const [webglUnavailable, setWebglUnavailable] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [selection, setSelection] = useState<PresenceMapSelection | null>(null)
  const [hovered, setHovered] = useState<HoveredState | null>(null)
  const [canHover, setCanHover] = useState(false)
  const [filterState, setFilterState] = useState<PresenceMapFilterState>({
    segment: "all",
    domainSlug: null,
  })

  const cardId = useId()
  const cardTitleId = useId()
  const listTitleId = useId()

  const filtered = useMemo(
    () => filterPresenceMap(locations, filterState),
    [filterState, locations]
  )

  const visibleLocations = filtered.locations
  const visibleLocationsRef = useRef<readonly PresenceMapLocation[]>(visibleLocations)
  const showHeadquartersRef = useRef<boolean>(filtered.showHeadquarters)

  const locationsById = useMemo(
    () => new Map(visibleLocations.map((loc) => [loc.id, loc])),
    [visibleLocations]
  )
  const locationsByIdRef = useRef(locationsById)

  // Stable numeric feature IDs across the full corpus so MapLibre feature-state
  // never drifts when filters add or remove street corridors.
  const lineFeatureIdByLocationId = useMemo(() => {
    const map = new Map<string, number>()
    locations.forEach((loc, index) => {
      if (loc.geometry.type !== "Point") map.set(loc.id, index + 1)
    })
    return map
  }, [locations])

  const clusterGeoJSON = useMemo(
    () => buildMapClusterPointsGeoJSON(visibleLocations),
    [visibleLocations]
  )
  const clusterGeoJSONRef = useRef(clusterGeoJSON)

  const traceLinesGeoJSON = useMemo(
    () => buildMapTraceLinesGeoJSON(visibleLocations, lineFeatureIdByLocationId),
    [lineFeatureIdByLocationId, visibleLocations]
  )
  const traceLinesGeoJSONRef = useRef(traceLinesGeoJSON)

  const portfolioBounds = useMemo(
    () => computePortfolioBounds(headquarters, locations),
    [headquarters, locations]
  )
  const portfolioBoundsRef = useRef(portfolioBounds)

  const initialCamera = useMemo(
    () => resolveInitialMapView(surface, headquarters, locations),
    [headquarters, locations, surface]
  )

  const initialView = useMemo(
    () => ({
      center: [
        headquarters.coordinates.lng,
        headquarters.coordinates.lat,
      ] as [number, number],
      zoom:
        surface === "contact"
          ? DEFAULT_CONTACT_VIEW.zoom
          : DEFAULT_ACCUEIL_VIEW.zoom,
    }),
    [headquarters.coordinates.lat, headquarters.coordinates.lng, surface]
  )

  const showViewRealisations = shouldShowViewRealisationsAction(
    surface,
    locations
  )
  const framingMode =
    surface === "contact" || !portfolioBounds ? "hq-focus" : "auto-fit"
  const framingBoundsAttr = formatBoundsAttribute(portfolioBounds)

  useEffect(() => {
    selectedRef.current = selection
  }, [selection])

  useEffect(() => {
    visibleLocationsRef.current = visibleLocations
    showHeadquartersRef.current = filtered.showHeadquarters
    locationsByIdRef.current = locationsById
    clusterGeoJSONRef.current = clusterGeoJSON
    traceLinesGeoJSONRef.current = traceLinesGeoJSON
    portfolioBoundsRef.current = portfolioBounds
  }, [
    clusterGeoJSON,
    filtered.showHeadquarters,
    locationsById,
    portfolioBounds,
    traceLinesGeoJSON,
    visibleLocations,
  ])

  // Track fine-pointer hover capability dynamically (never hover on touch).
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)")
    const sync = () => {
      const fine = mq.matches
      setCanHover(fine)
      if (!fine) setHovered(null)
    }
    sync()
    mq.addEventListener("change", sync)
    return () => mq.removeEventListener("change", sync)
  }, [])

  const getSelectionCameraPadding = useCallback(() => {
    const rect = frameRef.current?.getBoundingClientRect()
    const width = rect?.width ?? 1024
    const height = rect?.height ?? 560
    if (width >= 768) {
      return {
        top: 72,
        right: 88,
        bottom: 56,
        left: Math.min(420, Math.round(width * 0.42)),
      }
    }
    return {
      top: 40,
      right: 40,
      bottom: Math.min(340, Math.round(height * 0.58)),
      left: 40,
    }
  }, [])

  const computePreviewPosition = useCallback((rawX: number, rawY: number) => {
    const frameWidth = frameRef.current?.clientWidth ?? 600
    const x =
      frameWidth < 320
        ? frameWidth / 2
        : Math.max(160, Math.min(frameWidth - 160, rawX))
    return {
      x,
      y: rawY,
      placement: (rawY < 116 ? "below" : "above") as "above" | "below",
    }
  }, [])

  const frameHeadquarters = useCallback(() => {
    const map = mapRef.current
    if (!map) return
    map.easeTo({
      center: [headquarters.coordinates.lng, headquarters.coordinates.lat],
      zoom: Math.max(map.getZoom(), DEFAULT_CONTACT_VIEW.zoom),
      padding: getSelectionCameraPadding(),
      duration: prefersReducedMotion() ? 0 : 450,
    })
  }, [
    getSelectionCameraPadding,
    headquarters.coordinates.lat,
    headquarters.coordinates.lng,
  ])

  const frameLocation = useCallback(
    (location: PresenceMapLocation) => {
      const map = mapRef.current
      if (!map) return
      const duration = prefersReducedMotion() ? 0 : 500
      const padding = getSelectionCameraPadding()
      if (location.geometry.type === "Point") {
        map.easeTo({
          center: [location.centroid.lng, location.centroid.lat],
          zoom: Math.max(map.getZoom(), 14),
          padding,
          duration,
        })
        return
      }
      map.fitBounds(
        [
          [location.bounds[0][0], location.bounds[0][1]],
          [location.bounds[1][0], location.bounds[1][1]],
        ],
        {
          padding,
          maxZoom: 15.5,
          duration,
        }
      )
    },
    [getSelectionCameraPadding]
  )

  const framePortfolio = useCallback(() => {
    const map = mapRef.current
    const bounds = portfolioBoundsRef.current
    if (!map || !bounds) return
    map.fitBounds(
      [
        [bounds[0][0], bounds[0][1]],
        [bounds[1][0], bounds[1][1]],
      ],
      resolveFitBoundsOptions(prefersReducedMotion())
    )
  }, [])

  const hqFallbackPos = useMemo(
    () =>
      projectMoroccoPercent(
        headquarters.coordinates.lng,
        headquarters.coordinates.lat
      ),
    [headquarters.coordinates.lat, headquarters.coordinates.lng]
  )

  const openHeadquartersCard = useCallback(
    (trigger: HTMLElement | null) => {
      lastTriggerRef.current = trigger
      setHovered(null)
      setSelection({ kind: "headquarters" })
      frameHeadquarters()
    },
    [frameHeadquarters]
  )

  const openLocationCard = useCallback(
    (location: PresenceMapLocation, trigger: HTMLElement | null) => {
      lastTriggerRef.current = trigger
      setHovered(null)
      setSelection({ kind: "location", location })
      frameLocation(location)
    },
    [frameLocation]
  )

  const closeCard = useCallback(() => {
    setSelection(null)
    const trigger = lastTriggerRef.current
    lastTriggerRef.current = null
    requestAnimationFrame(() => {
      if (trigger && trigger.isConnected && typeof trigger.focus === "function") {
        trigger.focus()
        return
      }
      const recenter = recenterButtonRef.current
      if (recenter && !recenter.disabled) {
        recenter.focus()
        return
      }
      frameRef.current?.focus()
    })
  }, [])

  const recenterMap = useCallback(() => {
    const map = mapRef.current
    if (!map) return
    const duration = prefersReducedMotion() ? 0 : 450
    if (filterState.segment !== "headquarters" && initialCamera.kind === "bounds") {
      map.fitBounds(
        [
          [initialCamera.bounds[0][0], initialCamera.bounds[0][1]],
          [initialCamera.bounds[1][0], initialCamera.bounds[1][1]],
        ],
        resolveFitBoundsOptions(prefersReducedMotion())
      )
      return
    }
    map.easeTo({
      center: [headquarters.coordinates.lng, headquarters.coordinates.lat],
      zoom:
        surface === "contact" || filterState.segment === "headquarters"
          ? DEFAULT_CONTACT_VIEW.zoom
          : DEFAULT_ACCUEIL_VIEW.zoom,
      padding: { top: 56, right: 56, bottom: 56, left: 56 },
      duration,
    })
  }, [
    filterState.segment,
    headquarters.coordinates.lat,
    headquarters.coordinates.lng,
    initialCamera,
    surface,
  ])

  const applyNextFilter = useCallback(
    (next: PresenceMapFilterState) => {
      const nextFiltered = filterPresenceMap(locations, next)
      setFilterState(next)
      setHovered((current) =>
        current &&
        nextFiltered.locations.some((loc) => loc.id === current.location.id)
          ? current
          : null
      )
      setSelection((current) => {
        if (!current) return null
        const id =
          current.kind === "headquarters"
            ? "headquarters"
            : current.location.id
        return isPresenceMapSelectionVisible(id, nextFiltered) ? current : null
      })
    },
    [locations]
  )

  const handleSegmentChange = useCallback(
    (segment: PresenceMapFilterSegment) => {
      applyNextFilter({
        segment,
        domainSlug: segment === "headquarters" ? null : filterState.domainSlug,
      })
    },
    [applyNextFilter, filterState.domainSlug]
  )

  const handleDomainChange = useCallback(
    (domainSlug: string | null) => {
      const nextDomain =
        domainSlug !== null && filtered.activeDomainSlug === domainSlug
          ? null
          : domainSlug
      const nextSegment: PresenceMapFilterSegment =
        nextDomain !== null && filterState.segment === "headquarters"
          ? "realisations"
          : filterState.segment
      applyNextFilter({
        segment: nextSegment,
        domainSlug: nextDomain,
      })
    },
    [applyNextFilter, filterState.segment, filtered.activeDomainSlug]
  )

  const handleViewRealisations = useCallback(() => {
    applyNextFilter({ segment: "all", domainSlug: null })
    framePortfolio()
  }, [applyNextFilter, framePortfolio])

  // Keep selected feature-state in sync on MapLibre street line corridors.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || !map.getSource(TRACE_LINES_SOURCE_ID)) return
    const prev = selectedLineFeatureIdRef.current
    if (prev !== null) {
      map.setFeatureState(
        { source: TRACE_LINES_SOURCE_ID, id: prev },
        { selected: false }
      )
    }
    const nextId =
      selection?.kind === "location" &&
      locationsById.has(selection.location.id)
        ? (lineFeatureIdByLocationId.get(selection.location.id) ?? null)
        : null
    if (nextId !== null) {
      map.setFeatureState(
        { source: TRACE_LINES_SOURCE_ID, id: nextId },
        { selected: true }
      )
    }
    selectedLineFeatureIdRef.current = nextId
  }, [lineFeatureIdByLocationId, locationsById, mapReady, selection])

  // Keep aria-expanded and aria-controls synchronised on the imperative HQ marker button.
  useEffect(() => {
    if (hqMarkerButtonRef.current) {
      const open = selection?.kind === "headquarters"
      hqMarkerButtonRef.current.setAttribute(
        "aria-expanded",
        open ? "true" : "false"
      )
      if (open) {
        hqMarkerButtonRef.current.setAttribute("aria-controls", cardId)
      } else {
        hqMarkerButtonRef.current.removeAttribute("aria-controls")
      }
    }
  }, [cardId, selection])

  // Sync fullscreen state with native Fullscreen API and resize MapLibre cleanly.
  useEffect(() => {
    if (typeof document === "undefined") return
    const handleFullscreenChange = () => {
      const active = document.fullscreenElement === stageRef.current
      setIsFullscreen(active)
      requestAnimationFrame(() => mapRef.current?.resize())
    }
    document.addEventListener("fullscreenchange", handleFullscreenChange)
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange)
    }
  }, [])

  // Resize MapLibre when CSS fallback fullscreen toggles.
  useEffect(() => {
    const timer = requestAnimationFrame(() => mapRef.current?.resize())
    return () => cancelAnimationFrame(timer)
  }, [isFullscreen])

  // Move focus into the opened card and handle Escape dismissal (card first,
  // then CSS fullscreen fallback if active).
  useEffect(() => {
    if (!selection && !isFullscreen) return
    const focusTimer = selection
      ? requestAnimationFrame(() => {
          closeButtonRef.current?.focus()
        })
      : null
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return
      if (selection) {
        event.preventDefault()
        closeCard()
        return
      }
      if (isFullscreen && document.fullscreenElement !== stageRef.current) {
        event.preventDefault()
        setIsFullscreen(false)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => {
      if (focusTimer !== null) cancelAnimationFrame(focusTimer)
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [closeCard, isFullscreen, selection])

  // Keep DOM cluster/point markers in sync with MapLibre's clustered source.
  const syncDynamicMarkers = useCallback(
    (
      mapInstance: MapLibreMap,
      MarkerCtor: typeof MapLibreMarker
    ) => {
      if (!mapInstance.getSource(TRACE_CLUSTER_SOURCE_ID)) return
      const source = mapInstance.getSource(
        TRACE_CLUSTER_SOURCE_ID
      ) as GeoJSONSource
      const zoom = mapInstance.getZoom()
      const currentMarkers = dynamicMarkersRef.current
      const seenKeys = new Set<string>()
      const features = mapInstance.querySourceFeatures(TRACE_CLUSTER_SOURCE_ID)
      const activeSelectionId =
        selectedRef.current?.kind === "location"
          ? selectedRef.current.location.id
          : null

      for (const feature of features) {
        if (feature.geometry.type !== "Point") continue
        const coords = feature.geometry.coordinates as [number, number]
        const props = feature.properties ?? {}
        const isCluster = Boolean(props.cluster)

        if (isCluster) {
          const clusterId = Number(props.cluster_id)
          const count = Number(props.point_count)
          if (!Number.isFinite(clusterId) || !Number.isFinite(count)) continue
          const key = `cluster:${clusterId}`
          if (seenKeys.has(key)) continue
          seenKeys.add(key)

          if (!currentMarkers.has(key)) {
            const el = createClusterMarkerElement(count, () => {
              void source
                .getClusterExpansionZoom(clusterId)
                .then((expansionZoom) => {
                  mapInstance.easeTo({
                    center: coords,
                    zoom: Math.min(expansionZoom + 0.5, 16),
                    duration: prefersReducedMotion() ? 0 : 450,
                  })
                })
                .catch(() => {
                  mapInstance.easeTo({
                    center: coords,
                    zoom: Math.min(mapInstance.getZoom() + 2, 16),
                    duration: prefersReducedMotion() ? 0 : 450,
                  })
                })
            })
            const marker = new MarkerCtor({ element: el, anchor: "center" })
              .setLngLat(coords)
              .addTo(mapInstance)
            currentMarkers.set(key, marker)
          }
          continue
        }

        const locationId = String(props.locationId ?? "")
        const location = locationsByIdRef.current.get(locationId)
        if (!location) continue

        // Zoomed in past cluster threshold, line corridors render as glowing
        // MapLibre vector lines — omit duplicate centroid pin so the street
        // trace shines cleanly along the road.
        if (location.type === "line" && zoom >= CLUSTER_MAX_ZOOM) {
          continue
        }

        const key = `loc:${locationId}`
        if (seenKeys.has(key)) continue
        seenKeys.add(key)

        const isSelected = activeSelectionId === locationId
        const existing = currentMarkers.get(key)
        if (existing) {
          const el = existing.getElement()
          el.classList.toggle(
            "presence-map__project-marker--active",
            isSelected
          )
          el.setAttribute("aria-expanded", isSelected ? "true" : "false")
          continue
        }

        const el = createPointMarkerElement(
          location,
          isSelected,
          (button) => openLocationCard(location, button),
          (hovering, button) => {
            if (!supportsFineHover()) return
            if (!hovering || !button || !frameRef.current) {
              setHovered(null)
              return
            }
            if (selectedRef.current?.kind === "location" && selectedRef.current.location.id === location.id) {
              setHovered(null)
              return
            }
            const frameRect = frameRef.current.getBoundingClientRect()
            const btnRect = button.getBoundingClientRect()
            const pos = computePreviewPosition(
              btnRect.left - frameRect.left + btnRect.width / 2,
              btnRect.top - frameRect.top
            )
            setHovered({
              location,
              ...pos,
            })
          }
        )
        const marker = new MarkerCtor({ element: el, anchor: "center" })
          .setLngLat(coords)
          .addTo(mapInstance)
        currentMarkers.set(key, marker)
      }

      for (const [key, marker] of currentMarkers.entries()) {
        if (!seenKeys.has(key)) {
          marker.remove()
          currentMarkers.delete(key)
        }
      }
    },
    [computePreviewPosition, openLocationCard]
  )

  // Synchronise active filters into the live MapLibre instance without tearing
  // down or re-mounting the map.
  useEffect(() => {
    const hqPinWrap = hqPinWrapRef.current
    if (hqPinWrap) {
      hqPinWrap.hidden = !filtered.showHeadquarters
      hqPinWrap.classList.toggle(
        "presence-map__hq-marker--hidden",
        !filtered.showHeadquarters
      )
    }
    const hqButton = hqMarkerButtonRef.current
    if (hqButton) {
      hqButton.hidden = !filtered.showHeadquarters
      hqButton.classList.toggle(
        "presence-map__hq-marker--hidden",
        !filtered.showHeadquarters
      )
    }

    const map = mapRef.current
    if (!map || !mapReady) return

    const clusterSource = map.getSource(TRACE_CLUSTER_SOURCE_ID) as
      | GeoJSONSource
      | undefined
    if (clusterSource) {
      clusterSource.setData(clusterGeoJSON as unknown as GeoJSON.GeoJSON)
    }

    const linesSource = map.getSource(TRACE_LINES_SOURCE_ID) as
      | GeoJSONSource
      | undefined
    if (linesSource) {
      if (hoveredLineFeatureIdRef.current !== null) {
        map.setFeatureState(
          {
            source: TRACE_LINES_SOURCE_ID,
            id: hoveredLineFeatureIdRef.current,
          },
          { hover: false }
        )
        hoveredLineFeatureIdRef.current = null
      }
      linesSource.setData(traceLinesGeoJSON as unknown as GeoJSON.GeoJSON)
    }

    if (markerCtorRef.current) {
      syncDynamicMarkers(map, markerCtorRef.current)
    }
  }, [
    clusterGeoJSON,
    filtered.showHeadquarters,
    mapReady,
    syncDynamicMarkers,
    traceLinesGeoJSON,
  ])

  // Lazy-mount MapLibre GL JS strictly on the client.
  useEffect(() => {
    const container = mapContainerRef.current
    if (!container) return

    let cancelled = false
    let mapInstance: MapLibreMap | null = null
    let hqMarkerInstance: MapLibreMarker | null = null
    const markersMap = dynamicMarkersRef.current

    async function mount() {
      if (!supportsWebGL()) {
        if (!cancelled) setWebglUnavailable(true)
        return
      }

      try {
        const maplibre = await loadMapLibreRuntime(pmtilesUrl)
        if (cancelled || !mapContainerRef.current) return

        const style = buildPresenceMapStyle(pmtilesUrl)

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

        mapRef.current = mapInstance
        markerCtorRef.current = maplibre.Marker
      } catch (error) {
        console.error("[presence-map] Failed to initialise MapLibre:", error)
        if (!cancelled) setWebglUnavailable(true)
        return
      }

      const activeMap = mapInstance
      const activeMarkerCtor = markerCtorRef.current

      // Keep the bundled GeoJSON fallback cleanly visible if R2 tiles fail,
      // while surfacing unexpected style, worker, or WebGL errors.
      activeMap.on("error", (event) => {
        if (!isIgnorableMapTileError(event)) {
          console.error("[presence-map] MapLibre error:", event)
        }
      })

      const { wrapper: hqPinWrap, button: hqButton } =
        createHeadquartersMarkerElement(
          `Ouvrir la fiche du ${headquarters.title}`,
          headquarters.shortLabel,
          (button) => openHeadquartersCard(button)
        )
      hqPinWrap.hidden = !showHeadquartersRef.current
      hqPinWrap.classList.toggle(
        "presence-map__hq-marker--hidden",
        !showHeadquartersRef.current
      )
      hqButton.hidden = !showHeadquartersRef.current
      hqButton.classList.toggle(
        "presence-map__hq-marker--hidden",
        !showHeadquartersRef.current
      )
      hqPinWrapRef.current = hqPinWrap
      hqMarkerButtonRef.current = hqButton

      activeMap.on("load", () => {
        if (cancelled || !activeMap) return

        hqMarkerInstance = new activeMarkerCtor({
          element: hqPinWrap,
          anchor: "bottom",
        })
          .setLngLat([
            headquarters.coordinates.lng,
            headquarters.coordinates.lat,
          ])
          .addTo(activeMap)

        if (locations.length > 0) {
          activeMap.addSource(TRACE_CLUSTER_SOURCE_ID, {
            type: "geojson",
            data: clusterGeoJSONRef.current as unknown as GeoJSON.GeoJSON,
            cluster: true,
            clusterMaxZoom: CLUSTER_MAX_ZOOM,
            clusterRadius: CLUSTER_RADIUS,
          })

          // MapLibre GL JS only tiles/clusters a source and exposes it to
          // `querySourceFeatures()` when at least one style layer references
          // it. This invisible driver layer lets our accessible DOM markers
          // render the live cluster counts and project pins with zero remote
          // font glyphs.
          activeMap.addLayer({
            id: `${TRACE_CLUSTER_SOURCE_ID}-driver`,
            type: "circle",
            source: TRACE_CLUSTER_SOURCE_ID,
            paint: {
              "circle-radius": 1,
              "circle-opacity": 0,
            },
          })

          activeMap.addSource(TRACE_LINES_SOURCE_ID, {
            type: "geojson",
            data: traceLinesGeoJSONRef.current as unknown as GeoJSON.GeoJSON,
          })

          // Glowing outer halo behind electric-blue street corridors.
          activeMap.addLayer({
            id: TRACE_LINES_GLOW_LAYER_ID,
            type: "line",
            source: TRACE_LINES_SOURCE_ID,
            minzoom: CLUSTER_MAX_ZOOM - 1,
            layout: {
              "line-join": "round",
              "line-cap": "round",
            },
            paint: {
              "line-color": MAP_PALETTE.electric,
              "line-opacity": [
                "case",
                [
                  "any",
                  ["boolean", ["feature-state", "hover"], false],
                  ["boolean", ["feature-state", "selected"], false],
                ],
                0.42,
                0.22,
              ],
              "line-width": [
                "interpolate",
                ["linear"],
                ["zoom"],
                10,
                [
                  "case",
                  [
                    "any",
                    ["boolean", ["feature-state", "hover"], false],
                    ["boolean", ["feature-state", "selected"], false],
                  ],
                  14,
                  8,
                ],
                16,
                [
                  "case",
                  [
                    "any",
                    ["boolean", ["feature-state", "hover"], false],
                    ["boolean", ["feature-state", "selected"], false],
                  ],
                  24,
                  15,
                ],
              ],
            },
          })

          // Crisp glowing electric-blue core along lit streets / corridors.
          activeMap.addLayer({
            id: TRACE_LINES_CORE_LAYER_ID,
            type: "line",
            source: TRACE_LINES_SOURCE_ID,
            minzoom: CLUSTER_MAX_ZOOM - 1,
            layout: {
              "line-join": "round",
              "line-cap": "round",
            },
            paint: {
              "line-color": MAP_PALETTE.electric,
              "line-width": [
                "interpolate",
                ["linear"],
                ["zoom"],
                10,
                [
                  "case",
                  [
                    "any",
                    ["boolean", ["feature-state", "hover"], false],
                    ["boolean", ["feature-state", "selected"], false],
                  ],
                  5.5,
                  3.5,
                ],
                16,
                [
                  "case",
                  [
                    "any",
                    ["boolean", ["feature-state", "hover"], false],
                    ["boolean", ["feature-state", "selected"], false],
                  ],
                  9,
                  6,
                ],
              ],
            },
          })

          // Invisible wide hit-target layer for effortless hover & tap.
          activeMap.addLayer({
            id: TRACE_LINES_HIT_LAYER_ID,
            type: "line",
            source: TRACE_LINES_SOURCE_ID,
            minzoom: CLUSTER_MAX_ZOOM - 1,
            layout: {
              "line-join": "round",
              "line-cap": "round",
            },
            paint: {
              "line-color": MAP_PALETTE.electric,
              "line-opacity": 0,
              "line-width": 24,
            },
          })

          const clearLineHover = () => {
            if (hoveredLineFeatureIdRef.current !== null) {
              activeMap.setFeatureState(
                {
                  source: TRACE_LINES_SOURCE_ID,
                  id: hoveredLineFeatureIdRef.current,
                },
                { hover: false }
              )
              hoveredLineFeatureIdRef.current = null
            }
            activeMap.getCanvas().style.cursor = ""
            setHovered(null)
          }

          activeMap.on(
            "mousemove",
            TRACE_LINES_HIT_LAYER_ID,
            (event: MapLayerMouseEvent) => {
              if (!supportsFineHover()) return
              const feature = event.features?.[0]
              if (!feature || feature.id === undefined) return
              const locationId = String(feature.properties?.locationId ?? "")
              const location = locationsByIdRef.current.get(locationId)
              if (!location) return

              if (
                hoveredLineFeatureIdRef.current !== null &&
                hoveredLineFeatureIdRef.current !== feature.id
              ) {
                activeMap.setFeatureState(
                  {
                    source: TRACE_LINES_SOURCE_ID,
                    id: hoveredLineFeatureIdRef.current,
                  },
                  { hover: false }
                )
              }
              hoveredLineFeatureIdRef.current = feature.id
              activeMap.setFeatureState(
                { source: TRACE_LINES_SOURCE_ID, id: feature.id },
                { hover: true }
              )
              activeMap.getCanvas().style.cursor = "pointer"

              if (
                selectedRef.current?.kind === "location" &&
                selectedRef.current.location.id === location.id
              ) {
                setHovered(null)
                return
              }
              const pos = computePreviewPosition(event.point.x, event.point.y)
              setHovered({
                location,
                ...pos,
              })
            }
          )

          activeMap.on("mouseleave", TRACE_LINES_HIT_LAYER_ID, clearLineHover)

          activeMap.on(
            "click",
            TRACE_LINES_HIT_LAYER_ID,
            (event: MapLayerMouseEvent) => {
              const feature = event.features?.[0]
              if (!feature) return
              const locationId = String(feature.properties?.locationId ?? "")
              const location = locationsByIdRef.current.get(locationId)
              if (!location) return
              openLocationCard(location, null)
            }
          )

          activeMap.on("click", (event) => {
            if (selectedRef.current === null) return
            if (
              activeMap.getLayer(TRACE_LINES_HIT_LAYER_ID) &&
              activeMap.queryRenderedFeatures(event.point, {
                layers: [TRACE_LINES_HIT_LAYER_ID],
              }).length > 0
            ) {
              return
            }
            closeCard()
          })

          const onMapUpdate = () => {
            if (!cancelled && activeMap) {
              syncDynamicMarkers(activeMap, activeMarkerCtor)
            }
          }

          activeMap.on("sourcedata", onMapUpdate)
          activeMap.on("moveend", onMapUpdate)
          activeMap.on("zoomend", onMapUpdate)
          activeMap.on("idle", onMapUpdate)
          onMapUpdate()

          if (surface === "accueil" && portfolioBoundsRef.current) {
            const bounds = portfolioBoundsRef.current
            activeMap.fitBounds(
              [
                [bounds[0][0], bounds[0][1]],
                [bounds[1][0], bounds[1][1]],
              ],
              resolveFitBoundsOptions(true)
            )
          }
        }

        setMapReady(true)
      })
    }

    void mount()

    return () => {
      cancelled = true
      for (const marker of markersMap.values()) marker.remove()
      markersMap.clear()
      hqMarkerInstance?.remove()
      hqPinWrapRef.current = null
      hqMarkerButtonRef.current = null
      markerCtorRef.current = null
      hoveredLineFeatureIdRef.current = null
      selectedLineFeatureIdRef.current = null
      mapInstance?.remove()
      mapRef.current = null
      setMapReady(false)
      setHovered(null)
    }
  }, [
    cardId,
    closeCard,
    computePreviewPosition,
    headquarters.coordinates.lat,
    headquarters.coordinates.lng,
    headquarters.shortLabel,
    headquarters.title,
    initialView.center,
    initialView.zoom,
    locations.length,
    openHeadquartersCard,
    openLocationCard,
    pmtilesUrl,
    surface,
    syncDynamicMarkers,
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

  const handleToggleFullscreen = useCallback(() => {
    const stage = stageRef.current
    if (!stage) return
    if (document.fullscreenElement === stage) {
      void document.exitFullscreen?.().catch(() => {
        setIsFullscreen(false)
      })
      return
    }
    if (isFullscreen) {
      setIsFullscreen(false)
      return
    }
    if (typeof stage.requestFullscreen === "function") {
      void stage
        .requestFullscreen()
        .then(() => setIsFullscreen(true))
        .catch(() => setIsFullscreen(true))
      return
    }
    setIsFullscreen(true)
  }, [isFullscreen])

  const showFallback = webglUnavailable || !mapReady
  const statusLabel = formatStatusLabel(
    headquarters,
    visibleLocations,
    filtered.showHeadquarters
  )
  const hasVisibleListEntries =
    filtered.showHeadquarters || visibleLocations.length > 0
  const projectCount = useMemo(
    () => new Set(locations.map((loc) => loc.slug)).size,
    [locations]
  )
  const summarySubtitle =
    locations.length > 0
      ? "Consultez l’emplacement de notre siège social et nos réalisations cartographiées."
      : "Consultez l’emplacement de notre siège social à Hay Er-Riad, Rabat."

  return (
    <div
      data-slot="presence-map"
      data-surface={surface}
      data-framing-mode={framingMode}
      data-framing-bounds={framingBoundsAttr ?? undefined}
      data-mapped-count={String(locations.length)}
      data-domain-count={String(filtered.availableDomains.length)}
      data-active-segment={filterState.segment}
      data-active-domain={filtered.activeDomainSlug ?? undefined}
      className={cn("presence-map", className)}
    >
      {/* Screen-reader live status announcement */}
      <div className="presence-map__badge" aria-live="polite">
        <span className="presence-map__badge-dot" aria-hidden="true" />
        <span>{statusLabel}</span>
      </div>

      {/* Stage wrapper: floating top-left filters + rounded map frame */}
      <div
        ref={stageRef}
        data-fullscreen={isFullscreen ? "true" : undefined}
        className="presence-map__stage"
      >
        <div className="presence-map__stage-inner">
          {/* Compact filter bar (floats top-left on desktop, stacks above frame on mobile) */}
          <div className="presence-map__toolbar">
            <div
              className="presence-map__segment-group"
              role="group"
              aria-label="Filtrer la carte"
              data-slot="presence-map-segment-filter"
            >
              {SEGMENT_FILTER_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={filterState.segment === option.id}
                  data-segment={option.id}
                  onClick={() => handleSegmentChange(option.id)}
                  className="presence-map__segment-btn"
                >
                  {option.label}
                </button>
              ))}
            </div>

            {filtered.showDomainFilters ? (
              <div
                className="presence-map__domain-group"
                role="group"
                aria-label="Filtrer par domaine"
                data-slot="presence-map-domain-filters"
              >
                <button
                  type="button"
                  aria-pressed={filtered.activeDomainSlug === null}
                  data-domain="all"
                  onClick={() => handleDomainChange(null)}
                  className="presence-map__domain-btn"
                >
                  Tous les domaines
                </button>
                {filtered.availableDomains.map((domain) => (
                  <button
                    key={domain.slug}
                    type="button"
                    aria-pressed={filtered.activeDomainSlug === domain.slug}
                    data-domain={domain.slug}
                    onClick={() => handleDomainChange(domain.slug)}
                    className="presence-map__domain-btn"
                  >
                    {domain.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div
            ref={frameRef}
            tabIndex={-1}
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
                  locations={visibleLocations}
                  showHeadquarters={filtered.showHeadquarters}
                  hqFocus={framingMode === "hq-focus"}
                />
                {!mapReady && filtered.showHeadquarters ? (
                  <div
                    style={
                      framingMode === "hq-focus"
                        ? undefined
                        : {
                            insetInlineStart: `${hqFallbackPos.x}%`,
                            insetBlockStart: `${hqFallbackPos.y}%`,
                          }
                    }
                    className={cn(
                      "presence-map__hq-pin-wrap presence-map__hq-pin-wrap--fallback",
                      framingMode === "hq-focus"
                        ? "presence-map__hq-marker--center"
                        : "presence-map__hq-marker--morocco"
                    )}
                  >
                    <HeadquartersTeardropSvg />
                    <button
                      ref={fallbackMarkerButtonRef}
                      type="button"
                      data-slot="presence-map-hq-marker-fallback"
                      aria-label={`Ouvrir la fiche du ${headquarters.title}`}
                      aria-expanded={selection?.kind === "headquarters"}
                      aria-controls={
                        selection?.kind === "headquarters" ? cardId : undefined
                      }
                      onClick={() =>
                        openHeadquartersCard(fallbackMarkerButtonRef.current)
                      }
                      className="presence-map__hq-marker"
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
                    <span className="presence-map__hq-callout" aria-hidden="true">
                      {headquarters.shortLabel}
                    </span>
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Top-right Zoom + / − controls (44 px minimum touch targets) */}
            <div
              className="presence-map__controls"
              role="group"
              aria-label="Contrôles de zoom"
            >
              <div className="presence-map__zoom-group">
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
              </div>
            </div>

            {/* Bottom-left Recentrer control */}
            <div className="presence-map__recenter-wrap">
              <button
                ref={recenterButtonRef}
                type="button"
                className="presence-map__control-btn presence-map__control-btn--recenter"
                aria-label="Recentrer la carte"
                disabled={!mapReady}
                onClick={recenterMap}
              >
                <HugeiconsIcon
                  icon={Target02Icon}
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
                <span className="presence-map__control-label">Recentrer</span>
              </button>
            </div>

            {/* Bottom-right Fullscreen control */}
            <div className="presence-map__fullscreen-wrap">
              <button
                type="button"
                className="presence-map__control-btn presence-map__control-btn--fullscreen"
                aria-label={
                  isFullscreen ? "Quitter le plein écran" : "Agrandir la carte"
                }
                aria-pressed={isFullscreen}
                onClick={handleToggleFullscreen}
              >
                <HugeiconsIcon
                  icon={isFullscreen ? ArrowShrink02Icon : FullScreenIcon}
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
              </button>
            </div>

            {/* Desktop fine-pointer hover preview (never rendered on touch) */}
            {canHover && hovered ? (
              <PresenceMapPreview
                location={hovered.location}
                position={{
                  x: hovered.x,
                  y: hovered.y,
                  placement: hovered.placement,
                }}
              />
            ) : null}

            {/* Locked detail card (left overlay desktop, bottom sheet mobile) */}
            {selection ? (
              <PresenceMapCard
                key={
                  selection.kind === "headquarters"
                    ? "headquarters"
                    : selection.location.id
                }
                id={cardId}
                titleId={cardTitleId}
                surface={surface}
                selection={selection}
                headquarters={headquarters}
                closeButtonRef={closeButtonRef}
                onClose={closeCard}
              />
            ) : null}
          </div>
        </div>
      </div>

      {/* Reference-style editorial summary footer with real KPI stats */}
      <div className="presence-map__summary">
        <div className="presence-map__summary-main">
          <h3 className="presence-map__summary-title">
            {headquarters.shortLabel}
          </h3>
          <p className="presence-map__summary-subtitle">{summarySubtitle}</p>
          <div className="presence-map__summary-actions">
            {surface === "accueil" ? (
              <>
                {locations.length > 0 ? (
                  <Link
                    href="/realisations"
                    className="presence-map__summary-btn presence-map__summary-btn--primary"
                  >
                    Voir les réalisations
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={(event) =>
                      openHeadquartersCard(event.currentTarget)
                    }
                    className="presence-map__summary-btn presence-map__summary-btn--primary"
                  >
                    Voir le siège social
                  </button>
                )}
                <Link
                  href="/contact"
                  className="presence-map__summary-btn presence-map__summary-btn--secondary"
                >
                  Nous contacter
                </Link>
              </>
            ) : (
              <>
                {showViewRealisations ? (
                  <button
                    type="button"
                    data-slot="presence-map-view-realisations"
                    disabled={!mapReady}
                    onClick={handleViewRealisations}
                    className="presence-map__summary-btn presence-map__summary-btn--primary"
                  >
                    Voir nos réalisations sur la carte
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={(event) =>
                      openHeadquartersCard(event.currentTarget)
                    }
                    className="presence-map__summary-btn presence-map__summary-btn--primary"
                  >
                    Voir le siège social
                  </button>
                )}
                <a
                  href={headquarters.directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="presence-map__summary-btn presence-map__summary-btn--secondary"
                >
                  Itinéraire
                </a>
              </>
            )}
          </div>
        </div>

        <div className="presence-map__summary-aside">
          <dl className="presence-map__stats">
            <div className="presence-map__stat">
              <dt className="presence-map__stat-label">Siège social</dt>
              <dd className="presence-map__stat-value">
                <span>1</span>
                <span
                  className="presence-map__stat-icon presence-map__stat-icon--hq"
                  aria-hidden="true"
                >
                  <HeadquartersPinIconSvg />
                </span>
              </dd>
            </div>
            {projectCount > 0 ? (
              <div className="presence-map__stat">
                <dt className="presence-map__stat-label">
                  {projectCount > 1 ? "Réalisations" : "Réalisation"}
                </dt>
                <dd className="presence-map__stat-value">
                  <span>{projectCount}</span>
                  <span
                    className="presence-map__stat-icon presence-map__stat-icon--realisations"
                    aria-hidden="true"
                  >
                    <HugeiconsIcon
                      icon={Building03Icon}
                      strokeWidth={1.8}
                      size={18}
                      aria-hidden="true"
                    />
                  </span>
                </dd>
              </div>
            ) : null}
          </dl>

          {/* Required OpenStreetMap attribution link */}
          <a
            href={OPENSTREETMAP_COPYRIGHT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="presence-map__attribution"
          >
            © OpenStreetMap
          </a>
        </div>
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
        {hasVisibleListEntries ? (
          <ul className="presence-map__list">
            {filtered.showHeadquarters ? (
              <li
                data-location-kind="headquarters"
                data-active={
                  selection?.kind === "headquarters" ? "true" : undefined
                }
                className="presence-map__list-item"
              >
                <div className="presence-map__list-copy">
                  <p className="text-heading text-ink">{headquarters.title}</p>
                  <p className="text-copy text-body">{headquarters.address}</p>
                  <p className="text-meta text-subtle">{headquarters.email}</p>
                </div>
                <div className="presence-map__list-actions">
                  <button
                    type="button"
                    className="presence-map__list-btn"
                    aria-controls={
                      selection?.kind === "headquarters" ? cardId : undefined
                    }
                    aria-expanded={selection?.kind === "headquarters"}
                    onClick={(event) =>
                      openHeadquartersCard(event.currentTarget)
                    }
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
            ) : null}

            {visibleLocations.map((location) => {
              const isActive =
                selection?.kind === "location" &&
                selection.location.id === location.id
              const metaLine = formatLocationMeta(location)

              return (
                <li
                  key={location.id}
                  data-location-id={location.id}
                  data-domain-slug={location.domainSlug}
                  data-active={isActive ? "true" : undefined}
                  className="presence-map__list-item"
                >
                  <div className="presence-map__list-copy">
                    <p className="text-meta font-medium text-electric-deep">
                      {location.domainLabel}
                      {location.traceLabel ? ` · ${location.traceLabel}` : ""}
                    </p>
                    <p className="text-heading text-ink">{location.title}</p>
                    <p className="text-meta text-subtle">{metaLine}</p>
                  </div>
                  <div className="presence-map__list-actions">
                    <button
                      type="button"
                      className="presence-map__list-btn"
                      aria-controls={isActive ? cardId : undefined}
                      aria-expanded={isActive}
                      onClick={(event) =>
                        openLocationCard(location, event.currentTarget)
                      }
                    >
                      Voir sur la carte
                    </button>
                    <Link
                      href={location.href}
                      className="presence-map__list-link"
                    >
                      Voir la réalisation
                      <HugeiconsIcon
                        icon={ArrowUpRight01Icon}
                        strokeWidth={1.6}
                        aria-hidden="true"
                      />
                    </Link>
                  </div>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="presence-map__list-empty text-copy text-subtle">
            Aucune réalisation cartographiée pour ce filtre.
          </p>
        )}
      </div>
    </div>
  )
}
