import type { StyleSpecification } from "maplibre-gl"

import type { MapCoordinates, MapTraceGeometry, MapTraceKind } from "./geometry"
import { HQ_COORDINATES } from "@/lib/site/company"

import {
  MOROCCO_FALLBACK_GEOJSON,
  RABAT_FALLBACK_ROADS_GEOJSON,
} from "./morocco-fallback"

/** Minimal shape needed to convert projected traces into MapLibre GeoJSON. */
export interface MapGeoJSONInput {
  readonly id: string
  readonly slug: string
  readonly type: MapTraceKind
  readonly domainSlug: string
  readonly geometry: MapTraceGeometry
  readonly centroid: MapCoordinates
}

export const TRACE_CLUSTER_SOURCE_ID = "presence-clusters" as const
export const TRACE_LINES_SOURCE_ID = "presence-trace-lines" as const
export const TRACE_LINES_GLOW_LAYER_ID = "presence-trace-lines-glow" as const
export const TRACE_LINES_CORE_LAYER_ID = "presence-trace-lines-core" as const
export const TRACE_LINES_HIT_LAYER_ID = "presence-trace-lines-hit" as const
export const CLUSTER_MAX_ZOOM = 11
export const CLUSTER_RADIUS = 48

/**
 * Monochrome MapLibre GL JS styling tokens aligned strictly with ADR-0009.
 * No third-party brand colour, no remote glyphs, no remote sprites.
 */
export const MAP_PALETTE = {
  surface: "#ffffff",
  land: "#f4f4f4",
  water: "#dcdfe2",
  landuse: "#e8e9eb",
  buildings: "#dfe1e3",
  line: "#e2e3e3",
  lineStrong: "#c8cacd",
  ink: "#171a20",
  electric: "#3e6ae1",
} as const

/**
 * Build the `Point` FeatureCollection used by MapLibre's clustered source
 * (grouping both street corridors and single-site works via their centroid).
 * Note: Siège social stays on its own unclustered DOM layer and never enters
 * this collection.
 */
export function buildMapClusterPointsGeoJSON(
  locations: readonly MapGeoJSONInput[]
): GeoJSON.FeatureCollection<
  GeoJSON.Point,
  {
    readonly locationId: string
    readonly slug: string
    readonly traceType: MapTraceKind
    readonly domainSlug: string
  }
> {
  return {
    type: "FeatureCollection",
    features: locations.map((loc) => ({
      type: "Feature",
      properties: {
        locationId: loc.id,
        slug: loc.slug,
        traceType: loc.type,
        domainSlug: loc.domainSlug,
      },
      geometry: {
        type: "Point",
        coordinates: [loc.centroid.lng, loc.centroid.lat],
      },
    })),
  }
}

/**
 * Build the `LineString` / `MultiLineString` FeatureCollection for glowing
 * electric-blue street corridors (Tracés d'intervention) shown zoomed in.
 * Stable numeric feature ids let MapLibre `setFeatureState` thicken and
 * brighten the hovered or selected corridor cleanly without React re-renders.
 */
export function buildMapTraceLinesGeoJSON(
  locations: readonly MapGeoJSONInput[],
  idByLocationId?: ReadonlyMap<string, number>
): GeoJSON.FeatureCollection<
  GeoJSON.LineString | GeoJSON.MultiLineString,
  {
    readonly locationId: string
    readonly slug: string
    readonly domainSlug: string
  }
> {
  const features: GeoJSON.Feature<
    GeoJSON.LineString | GeoJSON.MultiLineString,
    {
      readonly locationId: string
      readonly slug: string
      readonly domainSlug: string
    }
  >[] = []

  locations.forEach((loc, index) => {
    if (loc.geometry.type === "Point") return
    const geometry: GeoJSON.LineString | GeoJSON.MultiLineString =
      loc.geometry.type === "LineString"
        ? {
            type: "LineString",
            coordinates: loc.geometry.coordinates.map(([lng, lat]) => [
              lng,
              lat,
            ]),
          }
        : {
            type: "MultiLineString",
            coordinates: loc.geometry.coordinates.map((segment) =>
              segment.map(([lng, lat]) => [lng, lat])
            ),
          }

    features.push({
      type: "Feature",
      id: idByLocationId?.get(loc.id) ?? index + 1,
      properties: {
        locationId: loc.id,
        slug: loc.slug,
        domainSlug: loc.domainSlug,
      },
      geometry,
    })
  })

  return { type: "FeatureCollection", features }
}

/** Initial camera framing for Accueil when zero Réalisations are mapped (zoomed onto the Siège social). */
export const DEFAULT_ACCUEIL_VIEW = {
  center: [HQ_COORDINATES.lng, HQ_COORDINATES.lat] as [number, number],
  zoom: 15,
} as const

/** Initial camera framing for Contact: zoomed onto the Rabat Siège social. */
export const DEFAULT_CONTACT_VIEW = {
  center: [HQ_COORDINATES.lng, HQ_COORDINATES.lat] as [number, number],
  zoom: 16,
} as const

/**
 * Build a MapLibre GL JS style specification in HAY2010's monochrome palette.
 *
 * - Always includes the bundled Morocco GeoJSON fallback underneath so offline
 *   development, hermetic CI, and temporary R2 outages degrade cleanly with
 *   zero blank screens and zero external requests.
 * - Never specifies `glyphs` or `sprite`, and never defines `text-field` symbol
 *   layers, so MapLibre never attempts external font/sprite downloads.
 * - When `pmtilesUrl` is non-null, layers the self-hosted Protomaps PMTiles
 *   vector archive (`pmtiles://<url>`) cleanly on top of the fallback.
 */
export function buildPresenceMapStyle(
  pmtilesUrl: string | null
): StyleSpecification {
  const sources: StyleSpecification["sources"] = {
    "morocco-fallback": {
      type: "geojson",
      data: MOROCCO_FALLBACK_GEOJSON as unknown as GeoJSON.GeoJSON,
    },
    "rabat-roads-fallback": {
      type: "geojson",
      data: RABAT_FALLBACK_ROADS_GEOJSON as unknown as GeoJSON.GeoJSON,
    },
  }

  const layers: StyleSpecification["layers"] = [
    {
      id: "background",
      type: "background",
      paint: {
        "background-color": MAP_PALETTE.water,
      },
    },
    {
      id: "fallback-land",
      type: "fill",
      source: "morocco-fallback",
      paint: {
        "fill-color": MAP_PALETTE.land,
      },
    },
    {
      id: "fallback-border",
      type: "line",
      source: "morocco-fallback",
      paint: {
        "line-color": MAP_PALETTE.lineStrong,
        "line-width": 1.25,
      },
    },
    {
      id: "fallback-roads-local",
      type: "line",
      source: "rabat-roads-fallback",
      filter: ["==", ["get", "kind"], "local"],
      paint: {
        "line-color": MAP_PALETTE.surface,
        "line-width": ["interpolate", ["linear"], ["zoom"], 10, 1, 16, 2.5],
      },
    },
    {
      id: "fallback-roads-secondary",
      type: "line",
      source: "rabat-roads-fallback",
      filter: ["==", ["get", "kind"], "secondary"],
      paint: {
        "line-color": MAP_PALETTE.lineStrong,
        "line-width": ["interpolate", ["linear"], ["zoom"], 10, 1, 16, 3],
      },
    },
    {
      id: "fallback-roads-primary",
      type: "line",
      source: "rabat-roads-fallback",
      filter: ["==", ["get", "kind"], "primary"],
      paint: {
        "line-color": MAP_PALETTE.ink,
        "line-opacity": 0.36,
        "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.75, 15, 3.5],
      },
    },
  ]

  if (pmtilesUrl) {
    sources["hay2010-pmtiles"] = {
      type: "vector",
      url: `pmtiles://${pmtilesUrl}`,
    }

    layers.push(
      {
        id: "pmtiles-earth",
        type: "fill",
        source: "hay2010-pmtiles",
        "source-layer": "earth",
        paint: {
          "fill-color": MAP_PALETTE.land,
        },
      },
      {
        id: "pmtiles-water",
        type: "fill",
        source: "hay2010-pmtiles",
        "source-layer": "water",
        paint: {
          "fill-color": MAP_PALETTE.water,
        },
      },
      {
        id: "pmtiles-landuse",
        type: "fill",
        source: "hay2010-pmtiles",
        "source-layer": "landuse",
        minzoom: 11,
        paint: {
          "fill-color": MAP_PALETTE.landuse,
          "fill-opacity": 0.5,
        },
      },
      {
        id: "pmtiles-buildings",
        type: "fill",
        source: "hay2010-pmtiles",
        "source-layer": "buildings",
        minzoom: 13,
        paint: {
          "fill-color": MAP_PALETTE.buildings,
          "fill-opacity": 0.65,
        },
      },
      {
        id: "pmtiles-roads-minor",
        type: "line",
        source: "hay2010-pmtiles",
        "source-layer": "roads",
        minzoom: 12,
        filter: ["in", ["get", "kind"], ["literal", ["minor_road", "other"]]],
        paint: {
          "line-color": MAP_PALETTE.surface,
          "line-width": ["interpolate", ["linear"], ["zoom"], 12, 0.75, 16, 2.5],
        },
      },
      {
        id: "pmtiles-roads-major",
        type: "line",
        source: "hay2010-pmtiles",
        "source-layer": "roads",
        filter: [
          "in",
          ["get", "kind"],
          ["literal", ["major_road", "highway"]],
        ],
        paint: {
          "line-color": MAP_PALETTE.ink,
          "line-opacity": 0.36,
          "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.6, 15, 3],
        },
      },
      {
        id: "pmtiles-boundaries",
        type: "line",
        source: "hay2010-pmtiles",
        "source-layer": "boundaries",
        paint: {
          "line-color": MAP_PALETTE.lineStrong,
          "line-width": 1.25,
        },
      }
    )
  }

  return {
    version: 8,
    sources,
    layers,
  }
}
