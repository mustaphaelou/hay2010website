/**
 * Client-safe types and pure constants for the Carte de présence
 * (ADR-0014, Spec #224 / #227 / #228).
 *
 * Strictly zero server, content-seam, or Payload imports so client components
 * under `components/map/` never pull server modules into the browser bundle.
 */
import type {
  MapBounds,
  MapCoordinates,
  MapTraceGeometry,
  MapTraceKind,
} from "./geometry"

export type { MapBounds, MapCoordinates, MapTraceGeometry, MapTraceKind }

/** Required attribution link for OpenStreetMap data (ADR-0014). */
export const OPENSTREETMAP_COPYRIGHT_URL =
  "https://www.openstreetmap.org/copyright" as const

/**
 * Plain serializable descriptor for the Rabat Siège social marker and card.
 * No Payload or content-provider types leak past this boundary.
 */
export interface HeadquartersLocation {
  readonly id: "siege-social"
  readonly kind: "headquarters"
  readonly title: string
  readonly shortLabel: string
  readonly address: string
  readonly email: string
  readonly coordinates: MapCoordinates
  readonly directionsUrl: string
}

/** One rights-cleared photograph prepared for the map preview / mini-carousel. */
export interface PresenceMapPhoto {
  readonly id: string
  readonly src: string
  readonly alt: string
  readonly caption?: string
  readonly credit?: string
  readonly width: number
  readonly height: number
}

/**
 * One mapped Tracé d'intervention projected from a published, opted-in,
 * completed Réalisation (ADR-0014, Spec #224 / #228).
 */
export interface PresenceMapLocation {
  /** Stable unique identifier: `${slug}:${traceIdOrIndex}`. */
  readonly id: string
  /** Parent Réalisation slug. */
  readonly slug: string
  /** Link to the Fiche Réalisation (`/realisations/${slug}`). */
  readonly href: string
  /** Réalisation title. */
  readonly title: string
  /** Optional street, avenue, or site label (e.g. "Avenue Mohammed VI"). */
  readonly traceLabel?: string
  /** Primary Domaine d'activité slug (for DomainVisual fallback). */
  readonly domainSlug: string
  /** Primary Domaine d'activité display label. */
  readonly domainLabel: string
  /** City or region. */
  readonly location: string
  /** Completion year. */
  readonly year: number
  /** Authorised client name (present ONLY in Mode nominatif). */
  readonly clientName?: string
  /** One-line scope of works. */
  readonly scope: string
  /** Trace kind (`line` | `point`). */
  readonly type: MapTraceKind
  /** Optional precision indicator (`exact` | `zone`). */
  readonly precision?: "exact" | "zone"
  /** Validated GeoJSON geometry (`Point`, `LineString`, or `MultiLineString`). */
  readonly geometry: MapTraceGeometry
  /** Deterministic derived centroid for bounds fitting and clustering. */
  readonly centroid: MapCoordinates
  /** Bounding box for framing the trace cleanly on click/tap. */
  readonly bounds: MapBounds
  /**
   * Rights-cleared photos for the mini carousel (zero autoplay):
   * street-specific cleared photos first; otherwise the Réalisation's cleared
   * cover and gallery; empty array when zero cleared photos exist.
   */
  readonly photos: readonly PresenceMapPhoto[]
}

/**
 * Build a plain outbound OpenStreetMap directions link — never an embed,
 * never Google Maps, Mapbox or Waze.
 */
export function buildDirectionsUrl(coordinates: MapCoordinates): string {
  const { lat, lng } = coordinates
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    throw new RangeError(
      "Invalid WGS84 coordinates for OpenStreetMap directions URL."
    )
  }
  return `https://www.openstreetmap.org/directions?to=${lat}%2C${lng}#map=16/${lat}/${lng}`
}
