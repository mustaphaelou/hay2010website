import { COMPANY, HQ_COORDINATES } from "@/lib/site/company"

/** Plain WGS84 coordinate pair for the Carte de présence. */
export interface MapCoordinates {
  readonly lng: number
  readonly lat: number
}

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

/** Required attribution link for OpenStreetMap data (ADR-0014). */
export const OPENSTREETMAP_COPYRIGHT_URL =
  "https://www.openstreetmap.org/copyright" as const

/**
 * Build a plain outbound OpenStreetMap directions link — never an embed,
 * never Google Maps, Mapbox or Waze.
 */
export function buildDirectionsUrl(coordinates: MapCoordinates): string {
  const { lat, lng } = coordinates
  return `https://www.openstreetmap.org/directions?to=${lat}%2C${lng}#map=16/${lat}/${lng}`
}

/**
 * Code-owned Rabat Siège social location fed to the Carte de présence on
 * Accueil and Contact. Future CMS tickets (#230) may pass an Administrateur
 * override through the same seam.
 */
export function getHeadquartersLocation(
  override: MapCoordinates | null = null
): HeadquartersLocation {
  const coordinates = override ?? HQ_COORDINATES
  return {
    id: "siege-social",
    kind: "headquarters",
    title: "Siège social — HAY2010",
    shortLabel: "Siège social à Rabat",
    address: COMPANY.registeredAddress,
    email: COMPANY.email,
    coordinates: { lng: coordinates.lng, lat: coordinates.lat },
    directionsUrl: buildDirectionsUrl(coordinates),
  }
}
