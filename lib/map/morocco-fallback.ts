/**
 * Lightweight bundled Morocco GeoJSON fallback for offline development,
 * hermetic CI gates, and non-WebGL/degraded tile delivery (ADR-0014).
 *
 * Includes the full national territory from Tangier/Oujda down to Lagouira
 * (southern provinces included) as a compact simplified polygon, plus major
 * schematic arterial axes around Rabat / Hay Er-Riad so zoomed-in offline
 * views stay legible with zero external HTTP(S) requests.
 */

export interface GeoJsonPolygonCollection {
  readonly type: "FeatureCollection"
  readonly features: readonly {
    readonly type: "Feature"
    readonly properties: Readonly<Record<string, string>>
    readonly geometry:
      | {
          readonly type: "Polygon"
          readonly coordinates: readonly (readonly (readonly [number, number])[])[]
        }
      | {
          readonly type: "MultiPolygon"
          readonly coordinates: readonly (readonly (readonly (readonly [
            number,
            number,
          ])[])[])[]
        }
  }[]
}

export interface GeoJsonLineCollection {
  readonly type: "FeatureCollection"
  readonly features: readonly {
    readonly type: "Feature"
    readonly properties: Readonly<Record<string, string>>
    readonly geometry: {
      readonly type: "LineString"
      readonly coordinates: readonly (readonly [number, number])[]
    }
  }[]
}

/** Simplified outline of Morocco (counter-clockwise outer ring). */
export const MOROCCO_FALLBACK_GEOJSON: GeoJsonPolygonCollection = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: { name: "Maroc" },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [-17.06, 20.77],
            [-16.97, 21.18],
            [-16.86, 21.48],
            [-16.51, 21.75],
            [-16.3, 22.15],
            [-16.19, 22.74],
            [-15.94, 23.22],
            [-15.96, 23.7],
            [-15.63, 24.16],
            [-15.14, 24.53],
            [-14.84, 24.87],
            [-14.66, 25.32],
            [-14.51, 26.13],
            [-13.89, 26.64],
            [-13.43, 27.14],
            [-13.18, 27.67],
            [-12.88, 27.94],
            [-12.15, 28.09],
            [-11.49, 28.27],
            [-10.97, 28.69],
            [-10.42, 29.06],
            [-9.96, 29.44],
            [-9.76, 29.93],
            [-9.62, 30.42],
            [-9.82, 30.78],
            [-9.85, 31.12],
            [-9.79, 31.5],
            [-9.52, 31.94],
            [-9.29, 32.3],
            [-8.87, 32.73],
            [-8.5, 33.24],
            [-8.06, 33.42],
            [-7.62, 33.6],
            [-7.39, 33.7],
            [-7.08, 33.86],
            [-6.86, 34.03],
            [-6.58, 34.27],
            [-6.32, 34.86],
            [-6.16, 35.19],
            [-5.93, 35.78],
            [-5.39, 35.9],
            [-4.88, 35.42],
            [-4.4, 35.18],
            [-3.92, 35.24],
            [-3.01, 35.42],
            [-2.42, 35.1],
            [-2.21, 35.08],
            [-1.75, 34.72],
            [-1.66, 34.3],
            [-1.72, 33.82],
            [-1.12, 32.65],
            [-1.08, 32.2],
            [-2.62, 31.72],
            [-3.81, 30.92],
            [-4.85, 30.4],
            [-5.55, 29.85],
            [-6.65, 29.45],
            [-7.65, 28.9],
            [-8.67, 28.7],
            [-8.67, 27.67],
            [-8.67, 26.0],
            [-10.45, 25.95],
            [-11.98, 25.8],
            [-12.01, 23.45],
            [-12.82, 23.28],
            [-13.12, 22.7],
            [-13.15, 21.34],
            [-15.72, 21.34],
            [-16.84, 21.15],
            [-17.06, 20.77],
          ],
        ],
      },
    },
  ],
}

/**
 * Minimalist schematic road network around Rabat / Hay Er-Riad used strictly
 * when rendering the bundled offline fallback. Not an authoritative street map
 * (the live Protomaps PMTiles vector archive supplies full street corridors).
 */
export const RABAT_FALLBACK_ROADS_GEOJSON: GeoJsonLineCollection = {
  type: "FeatureCollection",
  features: [
    // Atlantic corridor (Casablanca — Témara — Hay Er-Riad — Rabat — Salé)
    {
      type: "Feature",
      properties: { kind: "primary" },
      geometry: {
        type: "LineString",
        coordinates: [
          [-7.62, 33.58],
          [-7.39, 33.69],
          [-7.12, 33.83],
          [-6.93, 33.91],
          [-6.885, 33.946],
          [-6.8726, 33.956],
          [-6.858, 33.978],
          [-6.842, 34.018],
          [-6.81, 34.04],
          [-6.6, 34.26],
        ],
      },
    },
    // Rabat — Meknès — Fès axis
    {
      type: "Feature",
      properties: { kind: "primary" },
      geometry: {
        type: "LineString",
        coordinates: [
          [-6.842, 34.018],
          [-6.78, 34.005],
          [-6.65, 33.98],
          [-6.1, 33.92],
          [-5.55, 33.89],
          [-5.0, 34.03],
        ],
      },
    },
    // Local Hay Er-Riad arterial grid (schematic)
    {
      type: "Feature",
      properties: { kind: "secondary" },
      geometry: {
        type: "LineString",
        coordinates: [
          [-6.892, 33.952],
          [-6.881, 33.954],
          [-6.8726, 33.956],
          [-6.863, 33.959],
          [-6.851, 33.963],
        ],
      },
    },
    {
      type: "Feature",
      properties: { kind: "secondary" },
      geometry: {
        type: "LineString",
        coordinates: [
          [-6.878, 33.969],
          [-6.875, 33.962],
          [-6.8726, 33.956],
          [-6.87, 33.949],
          [-6.866, 33.942],
        ],
      },
    },
    {
      type: "Feature",
      properties: { kind: "local" },
      geometry: {
        type: "LineString",
        coordinates: [
          [-6.884, 33.962],
          [-6.875, 33.962],
          [-6.865, 33.963],
          [-6.856, 33.964],
        ],
      },
    },
    {
      type: "Feature",
      properties: { kind: "local" },
      geometry: {
        type: "LineString",
        coordinates: [
          [-6.882, 33.949],
          [-6.87, 33.949],
          [-6.86, 33.95],
        ],
      },
    },
    // Schematic axes around HAY2010 Siège social (33.9729, -6.8954)
    {
      type: "Feature",
      properties: { kind: "secondary" },
      geometry: {
        type: "LineString",
        coordinates: [
          [-6.912, 33.971],
          [-6.902, 33.972],
          [-6.8954, 33.9729],
          [-6.886, 33.974],
          [-6.876, 33.975],
        ],
      },
    },
    {
      type: "Feature",
      properties: { kind: "local" },
      geometry: {
        type: "LineString",
        coordinates: [
          [-6.898, 33.984],
          [-6.896, 33.978],
          [-6.8954, 33.9729],
          [-6.894, 33.966],
          [-6.891, 33.96],
        ],
      },
    },
  ],
}
