/**
 * Pure Payload validation and centroid-normalisation helpers for the
 * Carte de présence fields on `projects` and `contact` (ADR-0014, #230).
 *
 * Reuses `lib/map/geometry.ts` so the CMS hooks, the content seam, and the
 * frontend map share one definition of valid coordinates, GeoJSON traces,
 * geometry-type matching, and derived centroids.
 */
import {
  isGeometryMatchingType,
  isValidCoordinates,
  validateMapGeometry,
  type MapCoordinates,
  type MapTraceKind,
} from "../map/geometry"

export interface MapFieldError {
  readonly path: string
  readonly message: string
}

function isUnsetNumber(value: unknown): boolean {
  return value === undefined || value === null || value === ""
}

function isMapTraceKind(value: unknown): value is MapTraceKind {
  return value === "line" || value === "point"
}

/**
 * Normalise `mapItems[]` in place (returns a new array): validates every
 * item's `geometryType` and GeoJSON `geometry`, recomputes the derived
 * `centroid` `{ lat, lng }` deterministically so callers cannot drift, and
 * reports any validation error with its exact Payload array field path.
 */
export function normalizeAndValidateMapItems(rawItems: readonly unknown[]): {
  readonly items: Record<string, unknown>[]
  readonly errors: readonly MapFieldError[]
} {
  const items: Record<string, unknown>[] = []
  const errors: MapFieldError[] = []

  for (let index = 0; index < rawItems.length; index += 1) {
    const raw = rawItems[index]
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      errors.push({
        path: `mapItems.${index}.geometry`,
        message: "Tracé invalide : objet attendu.",
      })
      continue
    }

    const item = { ...(raw as Record<string, unknown>) }
    const kind = item.geometryType

    if (!isMapTraceKind(kind)) {
      errors.push({
        path: `mapItems.${index}.geometryType`,
        message:
          "Type de géométrie requis : choisissez « line » ou « point ».",
      })
      items.push(item)
      continue
    }

    const result = validateMapGeometry(item.geometry)
    if (!result.valid) {
      errors.push({
        path: `mapItems.${index}.geometry`,
        message: result.reason,
      })
      items.push(item)
      continue
    }

    if (!isGeometryMatchingType(result.geometry, kind)) {
      errors.push({
        path: `mapItems.${index}.geometry`,
        message:
          kind === "point"
            ? "Le type « point » exige une géométrie GeoJSON Point."
            : "Le type « line » exige une géométrie GeoJSON LineString ou MultiLineString.",
      })
      items.push(item)
      continue
    }

    item.geometry = result.geometry
    item.centroid = {
      lat: result.centroid.lat,
      lng: result.centroid.lng,
    }
    items.push(item)
  }

  return { items, errors }
}

/**
 * Validate the optional `hqCoordinates` group on the `contact` global.
 * Both `lat` and `lng` must be omitted together (fallback to code-seeded
 * Hay Er-Riad, Rabat coordinates) or both supplied as valid WGS84 numbers.
 */
export function validateHqCoordinatesInput(input: unknown): {
  readonly coordinates: MapCoordinates | null
  readonly errors: readonly MapFieldError[]
} {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { coordinates: null, errors: [] }
  }

  const record = input as Record<string, unknown>
  const latUnset = isUnsetNumber(record.lat)
  const lngUnset = isUnsetNumber(record.lng)

  if (latUnset && lngUnset) {
    return { coordinates: null, errors: [] }
  }

  if (latUnset || lngUnset) {
    return {
      coordinates: null,
      errors: [
        {
          path: latUnset ? "hqCoordinates.lat" : "hqCoordinates.lng",
          message:
            "Renseigner à la fois la latitude et la longitude, ou laisser les deux vides pour utiliser les coordonnées par défaut de Hay Er-Riad, Rabat.",
        },
      ],
    }
  }

  if (!isValidCoordinates({ lat: record.lat, lng: record.lng })) {
    return {
      coordinates: null,
      errors: [
        {
          path: "hqCoordinates",
          message:
            "Coordonnées GPS invalides : latitude entre -90 et 90, longitude entre -180 et 180.",
        },
      ],
    }
  }

  return {
    coordinates: { lat: record.lat as number, lng: record.lng as number },
    errors: [],
  }
}
