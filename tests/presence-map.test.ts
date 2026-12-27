import { describe, expect, it } from "vitest"

import {
  buildPresenceMapStyle,
  DEFAULT_ACCUEIL_VIEW,
  DEFAULT_CONTACT_VIEW,
} from "../lib/map/style"
import {
  MOROCCO_FALLBACK_GEOJSON,
  RABAT_FALLBACK_ROADS_GEOJSON,
} from "../lib/map/morocco-fallback"
import {
  getHeadquartersLocation,
  OPENSTREETMAP_COPYRIGHT_URL,
} from "../lib/site/presence-map"

describe("Carte de présence seam & offline style (#227, ADR-0014)", () => {
  it("exposes the code-seeded Hay Er-Riad, Rabat Siège social with verified details only", () => {
    const hq = getHeadquartersLocation()

    expect(hq).toEqual({
      id: "siege-social",
      kind: "headquarters",
      title: "Siège social — HAY2010",
      shortLabel: "Siège social à Rabat",
      address: "Local N° 21, Hay El Manzeh, Hay Er-Riad, Rabat — Maroc",
      email: "contact@hay2010.ma",
      coordinates: { lng: -6.87263, lat: 33.955946 },
      directionsUrl:
        "https://www.openstreetmap.org/directions?to=33.955946%2C-6.87263#map=16/33.955946/-6.87263",
    })
    expect(OPENSTREETMAP_COPYRIGHT_URL).toBe(
      "https://www.openstreetmap.org/copyright"
    )
    expect(JSON.stringify(hq)).not.toMatch(/tel:|\+212|horaires?|ouvert/i)
  })

  it("provides valid framing presets for Accueil and Contact", () => {
    expect(DEFAULT_ACCUEIL_VIEW.zoom).toBeLessThan(DEFAULT_CONTACT_VIEW.zoom)
    expect(DEFAULT_CONTACT_VIEW.center).toEqual([-6.87263, 33.955946])
    expect(DEFAULT_CONTACT_VIEW.zoom).toBeGreaterThanOrEqual(13)
  })

  it("bundles a lightweight offline Morocco GeoJSON covering north to southern provinces", () => {
    expect(MOROCCO_FALLBACK_GEOJSON.type).toBe("FeatureCollection")
    expect(MOROCCO_FALLBACK_GEOJSON.features.length).toBeGreaterThanOrEqual(1)

    const allCoords: (readonly [number, number])[] = []
    for (const feature of MOROCCO_FALLBACK_GEOJSON.features) {
      if (feature.geometry.type === "Polygon") {
        for (const ring of feature.geometry.coordinates) {
          allCoords.push(...ring)
        }
      } else if (feature.geometry.type === "MultiPolygon") {
        for (const poly of feature.geometry.coordinates) {
          for (const ring of poly) allCoords.push(...ring)
        }
      }
    }
    const lats = allCoords.map((c) => c[1])
    const lngs = allCoords.map((c) => c[0])
    expect(Math.min(...lats)).toBeLessThan(22)
    expect(Math.max(...lats)).toBeGreaterThan(35)
    expect(Math.min(...lngs)).toBeLessThan(-16)
    expect(Math.max(...lngs)).toBeGreaterThan(-2)

    expect(RABAT_FALLBACK_ROADS_GEOJSON.type).toBe("FeatureCollection")
    expect(RABAT_FALLBACK_ROADS_GEOJSON.features.length).toBeGreaterThan(0)
  })

  it("builds a strictly offline monochrome MapLibre style when pmtilesUrl is null", () => {
    const style = buildPresenceMapStyle(null)

    expect(style.version).toBe(8)
    expect(style.glyphs).toBeUndefined()
    expect(style.sprite).toBeUndefined()
    expect(Object.keys(style.sources)).toEqual([
      "morocco-fallback",
      "rabat-roads-fallback",
    ])

    const serialised = JSON.stringify(style)
    expect(serialised).not.toMatch(/https?:\/\//i)
    expect(serialised).not.toContain("pmtiles://")
    expect(serialised).not.toContain("text-field")
    expect(serialised).toContain("#ffffff")
    expect(serialised).toContain("#f4f4f4")
    expect(serialised).toContain("#171a20")
  })

  it("adds the first-party PMTiles vector source above the fallback when configured", () => {
    const url = "https://media.hay2010.eguidar.com/maps/morocco.pmtiles"
    const style = buildPresenceMapStyle(url)

    expect(style.glyphs).toBeUndefined()
    expect(style.sprite).toBeUndefined()
    expect(style.sources["hay2010-pmtiles"]).toEqual({
      type: "vector",
      url: `pmtiles://${url}`,
    })
    const layerSources = style.layers
      .filter((layer) => "source" in layer)
      .map((layer) => layer.source)
    expect(layerSources.indexOf("morocco-fallback")).toBeLessThan(
      layerSources.indexOf("hay2010-pmtiles")
    )
    expect(JSON.stringify(style)).not.toMatch(
      /google|mapbox|openfreemap|carto|maptiler/i
    )
  })
})
