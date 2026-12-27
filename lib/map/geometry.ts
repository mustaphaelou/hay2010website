/**
 * Pure GeoJSON geometry validation, centroid, and bounds helpers for the
 * Carte de présence (ADR-0014, Spec #224 / #228).
 *
 * Zero runtime imports — reusable across the frontend map, the content seam,
 * Payload CMS publish hooks (#230), and the back-office drawing editors (#231).
 */

/** Plain WGS84 coordinate pair `[lng, lat]`. */
export type LngLat = readonly [number, number]

/** Plain WGS84 coordinate object. */
export interface MapCoordinates {
  readonly lng: number
  readonly lat: number
}

export interface PointGeometry {
  readonly type: "Point"
  readonly coordinates: LngLat
}

export interface LineStringGeometry {
  readonly type: "LineString"
  readonly coordinates: readonly LngLat[]
}

export interface MultiLineStringGeometry {
  readonly type: "MultiLineString"
  readonly coordinates: readonly (readonly LngLat[])[]
}

export type MapTraceGeometry =
  | PointGeometry
  | LineStringGeometry
  | MultiLineStringGeometry

export type MapTraceKind = "line" | "point"

/** Bounding box `[[minLng, minLat], [maxLng, maxLat]]`. */
export type MapBounds = readonly [LngLat, LngLat]

export type MapGeometryValidationResult =
  | {
      readonly valid: true
      readonly geometry: MapTraceGeometry
      readonly centroid: MapCoordinates
      readonly bounds: MapBounds
    }
  | {
      readonly valid: false
      readonly reason: string
    }

const COORD_PRECISION = 1_000_000

function roundCoord(value: number): number {
  const rounded = Math.round(value * COORD_PRECISION) / COORD_PRECISION
  return rounded === 0 ? 0 : rounded
}

function isFiniteLng(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= -180 &&
    value <= 180
  )
}

function isFiniteLat(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= -90 &&
    value <= 90
  )
}

function parseLngLat(input: unknown): LngLat | null {
  if (!Array.isArray(input) || input.length < 2) return null
  const lng = input[0]
  const lat = input[1]
  if (!isFiniteLng(lng) || !isFiniteLat(lat)) return null
  return [lng, lat]
}

function parseLineCoords(input: unknown): readonly LngLat[] | null {
  if (!Array.isArray(input) || input.length < 2) return null
  const coords: LngLat[] = []
  for (const item of input) {
    const parsed = parseLngLat(item)
    if (!parsed) return null
    coords.push(parsed)
  }
  return coords
}

/** Validate a plain `{ lng, lat }` coordinate object. */
export function isValidCoordinates(value: unknown): value is MapCoordinates {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false
  const candidate = value as Record<string, unknown>
  return isFiniteLng(candidate.lng) && isFiniteLat(candidate.lat)
}

/** Return true when the GeoJSON geometry type matches the declared trace kind. */
export function isGeometryMatchingType(
  geometry: MapTraceGeometry,
  mapType: MapTraceKind
): boolean {
  if (mapType === "point") return geometry.type === "Point"
  return geometry.type === "LineString" || geometry.type === "MultiLineString"
}

function lineLengthAndWeightedSum(line: readonly LngLat[]): {
  readonly length: number
  readonly sumLng: number
  readonly sumLat: number
} {
  let length = 0
  let sumLng = 0
  let sumLat = 0

  for (let i = 0; i < line.length - 1; i += 1) {
    const [x1, y1] = line[i]
    const [x2, y2] = line[i + 1]
    const segLen = Math.hypot(x2 - x1, y2 - y1)
    if (segLen > 0) {
      length += segLen
      sumLng += ((x1 + x2) / 2) * segLen
      sumLat += ((y1 + y2) / 2) * segLen
    }
  }

  return { length, sumLng, sumLat }
}

function vertexMean(coords: readonly LngLat[]): MapCoordinates {
  let sumLng = 0
  let sumLat = 0
  for (const [lng, lat] of coords) {
    sumLng += lng
    sumLat += lat
  }
  return {
    lng: roundCoord(sumLng / coords.length),
    lat: roundCoord(sumLat / coords.length),
  }
}

/**
 * Compute a deterministic centroid (`lat`/`lng`, rounded to 6 decimals) for
 * a validated `Point`, `LineString`, or `MultiLineString`.
 *
 * Line geometries use length-weighted segment midpoints so closely spaced
 * road-curve vertices never skew the centroid away from the true corridor
 * middle. Zero-length lines fall back to the arithmetic mean of their vertices.
 */
export function computeCentroid(geometry: MapTraceGeometry): MapCoordinates {
  if (geometry.type === "Point") {
    return {
      lng: roundCoord(geometry.coordinates[0]),
      lat: roundCoord(geometry.coordinates[1]),
    }
  }

  if (geometry.type === "LineString") {
    const { length, sumLng, sumLat } = lineLengthAndWeightedSum(
      geometry.coordinates
    )
    if (length === 0) return vertexMean(geometry.coordinates)
    return {
      lng: roundCoord(sumLng / length),
      lat: roundCoord(sumLat / length),
    }
  }

  let totalLength = 0
  let totalLng = 0
  let totalLat = 0
  const allCoords: LngLat[] = []

  for (const line of geometry.coordinates) {
    allCoords.push(...line)
    const stats = lineLengthAndWeightedSum(line)
    totalLength += stats.length
    totalLng += stats.sumLng
    totalLat += stats.sumLat
  }

  if (totalLength === 0) return vertexMean(allCoords)
  return {
    lng: roundCoord(totalLng / totalLength),
    lat: roundCoord(totalLat / totalLength),
  }
}

function collectCoords(geometry: MapTraceGeometry): readonly LngLat[] {
  if (geometry.type === "Point") return [geometry.coordinates]
  if (geometry.type === "LineString") return geometry.coordinates
  const coords: LngLat[] = []
  for (const line of geometry.coordinates) coords.push(...line)
  return coords
}

/** Compute the combined axis-aligned bounding box across geometries. */
export function computeBounds(
  geometries: readonly MapTraceGeometry[]
): MapBounds | null {
  if (geometries.length === 0) return null

  let minLng = Number.POSITIVE_INFINITY
  let maxLng = Number.NEGATIVE_INFINITY
  let minLat = Number.POSITIVE_INFINITY
  let maxLat = Number.NEGATIVE_INFINITY
  let seen = false

  for (const geometry of geometries) {
    for (const [lng, lat] of collectCoords(geometry)) {
      seen = true
      if (lng < minLng) minLng = lng
      if (lng > maxLng) maxLng = lng
      if (lat < minLat) minLat = lat
      if (lat > maxLat) maxLat = lat
    }
  }

  if (!seen) return null
  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ]
}

/**
 * Validate an unknown GeoJSON geometry object against the three supported
 * Tracé d'intervention geometry types (`Point`, `LineString`,
 * `MultiLineString`) and derive its deterministic centroid and bounding box.
 */
export function validateMapGeometry(
  input: unknown
): MapGeometryValidationResult {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { valid: false, reason: "Géométrie GeoJSON manquante ou invalide." }
  }

  const candidate = input as Record<string, unknown>
  const { type, coordinates } = candidate

  if (type === "Point") {
    const point = parseLngLat(coordinates)
    if (!point) {
      return {
        valid: false,
        reason: "Point invalide : coordonnées [lng, lat] hors bornes.",
      }
    }
    const geometry: PointGeometry = { type: "Point", coordinates: point }
    return {
      valid: true,
      geometry,
      centroid: computeCentroid(geometry),
      bounds: [point, point],
    }
  }

  if (type === "LineString") {
    const line = parseLineCoords(coordinates)
    if (!line) {
      return {
        valid: false,
        reason:
          "LineString invalide : au moins deux coordonnées [lng, lat] valides sont requises.",
      }
    }
    const geometry: LineStringGeometry = {
      type: "LineString",
      coordinates: line,
    }
    const bounds = computeBounds([geometry])!
    return {
      valid: true,
      geometry,
      centroid: computeCentroid(geometry),
      bounds,
    }
  }

  if (type === "MultiLineString") {
    if (!Array.isArray(coordinates) || coordinates.length === 0) {
      return {
        valid: false,
        reason:
          "MultiLineString invalide : au moins un segment LineString valide est requis.",
      }
    }
    const lines: (readonly LngLat[])[] = []
    for (const rawLine of coordinates) {
      const parsed = parseLineCoords(rawLine)
      if (!parsed) {
        return {
          valid: false,
          reason:
            "MultiLineString invalide : chaque segment doit contenir au moins deux coordonnées valides.",
        }
      }
      lines.push(parsed)
    }
    const geometry: MultiLineStringGeometry = {
      type: "MultiLineString",
      coordinates: lines,
    }
    const bounds = computeBounds([geometry])!
    return {
      valid: true,
      geometry,
      centroid: computeCentroid(geometry),
      bounds,
    }
  }

  return {
    valid: false,
    reason: `Type de géométrie non pris en charge : ${String(type)}.`,
  }
}
