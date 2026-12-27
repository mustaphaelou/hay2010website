/**
 * Pure filtering and cross-page camera framing logic for the Carte de présence
 * (ADR-0014, Spec #224 / #229).
 *
 * Strictly zero server, React, content-seam, or Payload imports so both
 * client components and pure unit tests share one authoritative definition.
 */
import { computeBounds, type MapBounds } from "./geometry"
import { DEFAULT_ACCUEIL_VIEW, DEFAULT_CONTACT_VIEW } from "./style"
import type { HeadquartersLocation, PresenceMapLocation } from "./types"

export type PresenceMapSurface = "accueil" | "contact"

export type PresenceMapFilterSegment = "all" | "headquarters" | "realisations"

export interface PresenceMapDomainOption {
  readonly slug: string
  readonly label: string
  readonly count: number
}

export interface PresenceMapFilterState {
  readonly segment: PresenceMapFilterSegment
  readonly domainSlug: string | null
}

export interface FilteredPresenceMapResult {
  readonly showHeadquarters: boolean
  readonly locations: readonly PresenceMapLocation[]
  readonly availableDomains: readonly PresenceMapDomainOption[]
  readonly showDomainFilters: boolean
  readonly activeDomainSlug: string | null
}

export type PresenceMapInitialView =
  | {
      readonly kind: "view"
      readonly center: readonly [number, number]
      readonly zoom: number
    }
  | {
      readonly kind: "bounds"
      readonly bounds: MapBounds
    }

const PORTFOLIO_FIT_PADDING = 72
const PORTFOLIO_FIT_MAX_ZOOM = 14
const PORTFOLIO_FIT_DURATION_MS = 500
const COORD_PRECISION = 1_000_000

function roundBound(value: number): number {
  const rounded = Math.round(value * COORD_PRECISION) / COORD_PRECISION
  return rounded === 0 ? 0 : rounded
}

/**
 * Collect distinct Domaines d'activité across mapped Réalisations in
 * deterministic first-seen order with per-domain trace counts.
 */
export function getAvailableMapDomains(
  locations: readonly PresenceMapLocation[]
): readonly PresenceMapDomainOption[] {
  const bySlug = new Map<string, { label: string; count: number }>()
  for (const location of locations) {
    const existing = bySlug.get(location.domainSlug)
    if (existing) {
      existing.count += 1
    } else {
      bySlug.set(location.domainSlug, {
        label: location.domainLabel,
        count: 1,
      })
    }
  }
  return Array.from(bySlug.entries(), ([slug, info]) => ({
    slug,
    label: info.label,
    count: info.count,
  }))
}

/**
 * Apply the segmented filter (`Tous · Siège social · Réalisations`) and the
 * optional Domaine d'activité filter consistently for both the MapLibre layers
 * and the accessible « Liste des implantations ».
 *
 * Domaine d'activité pills appear strictly when two or more distinct domains
 * have mapped Réalisations; stale or unknown domain slugs reset cleanly.
 */
export function filterPresenceMap(
  locations: readonly PresenceMapLocation[],
  state: PresenceMapFilterState
): FilteredPresenceMapResult {
  const availableDomains = getAvailableMapDomains(locations)
  const showDomainFilters = availableDomains.length >= 2

  const showHeadquarters = state.segment !== "realisations"

  if (state.segment === "headquarters") {
    return {
      showHeadquarters: true,
      locations: [],
      availableDomains,
      showDomainFilters,
      activeDomainSlug: null,
    }
  }

  const activeDomainSlug =
    showDomainFilters &&
    state.domainSlug !== null &&
    availableDomains.some((domain) => domain.slug === state.domainSlug)
      ? state.domainSlug
      : null

  const filteredLocations =
    activeDomainSlug === null
      ? locations
      : locations.filter((location) => location.domainSlug === activeDomainSlug)

  return {
    showHeadquarters,
    locations: filteredLocations,
    availableDomains,
    showDomainFilters,
    activeDomainSlug,
  }
}

/**
 * Return whether an active selection (`"headquarters"` or a mapped trace id)
 * remains visible under the current filter result.
 */
export function isPresenceMapSelectionVisible(
  selectionId: "headquarters" | string | null,
  filtered: FilteredPresenceMapResult
): boolean {
  if (selectionId === null) return false
  if (selectionId === "headquarters") return filtered.showHeadquarters
  return filtered.locations.some((location) => location.id === selectionId)
}

/**
 * Compute bounding box enclosing the Rabat Siège social and every mapped
 * Réalisation geometry, or `null` when zero Réalisations are mapped.
 */
export function computePortfolioBounds(
  headquarters: HeadquartersLocation,
  locations: readonly PresenceMapLocation[]
): MapBounds | null {
  if (locations.length === 0) return null
  return computeBounds([
    {
      type: "Point",
      coordinates: [
        headquarters.coordinates.lng,
        headquarters.coordinates.lat,
      ],
    },
    ...locations.map((location) => location.geometry),
  ])
}

/** Format a bounding box as a deterministic `minLng,minLat,maxLng,maxLat` string. */
export function formatBoundsAttribute(bounds: MapBounds | null): string | null {
  if (!bounds) return null
  return [
    roundBound(bounds[0][0]),
    roundBound(bounds[0][1]),
    roundBound(bounds[1][0]),
    roundBound(bounds[1][1]),
  ].join(",")
}

/**
 * Resolve the initial camera framing for Accueil and Contact.
 *
 * - Accueil auto-fits the Siège social + all mapped Réalisations, opening
 *   zoomed onto the Rabat Siège social when zero Réalisations are mapped.
 * - Contact always opens zoomed onto the Rabat Siège social.
 */
export function resolveInitialMapView(
  surface: PresenceMapSurface,
  headquarters: HeadquartersLocation,
  locations: readonly PresenceMapLocation[]
): PresenceMapInitialView {
  if (surface === "contact") {
    return {
      kind: "view",
      center: [headquarters.coordinates.lng, headquarters.coordinates.lat],
      zoom: DEFAULT_CONTACT_VIEW.zoom,
    }
  }

  const portfolioBounds = computePortfolioBounds(headquarters, locations)
  if (portfolioBounds) {
    return { kind: "bounds", bounds: portfolioBounds }
  }

  return {
    kind: "view",
    center: [headquarters.coordinates.lng, headquarters.coordinates.lat],
    zoom: DEFAULT_ACCUEIL_VIEW.zoom,
  }
}

/** Contact shows « Voir nos réalisations sur la carte » only when ≥ 1 trace is mapped. */
export function shouldShowViewRealisationsAction(
  surface: PresenceMapSurface,
  locations: readonly PresenceMapLocation[]
): boolean {
  return surface === "contact" && locations.length > 0
}

/** Shared camera fit options obeying `prefers-reduced-motion`. */
export function resolveFitBoundsOptions(reducedMotion: boolean): {
  readonly padding: number
  readonly maxZoom: number
  readonly duration: number
} {
  return {
    padding: PORTFOLIO_FIT_PADDING,
    maxZoom: PORTFOLIO_FIT_MAX_ZOOM,
    duration: reducedMotion ? 0 : PORTFOLIO_FIT_DURATION_MS,
  }
}
