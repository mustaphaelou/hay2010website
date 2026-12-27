import { describe, expect, it } from "vitest"

import {
  buildMapClusterPointsGeoJSON,
  buildMapTraceLinesGeoJSON,
  buildPresenceMapStyle,
  DEFAULT_ACCUEIL_VIEW,
  DEFAULT_CONTACT_VIEW,
} from "../lib/map/style"
import {
  computeBounds,
  computeCentroid,
  isGeometryMatchingType,
  isValidCoordinates,
  validateMapGeometry,
} from "../lib/map/geometry"
import {
  MOROCCO_FALLBACK_GEOJSON,
  RABAT_FALLBACK_ROADS_GEOJSON,
} from "../lib/map/morocco-fallback"
import {
  computePortfolioBounds,
  filterPresenceMap,
  formatBoundsAttribute,
  getAvailableMapDomains,
  isPresenceMapSelectionVisible,
  resolveFitBoundsOptions,
  resolveInitialMapView,
  shouldShowViewRealisationsAction,
} from "../lib/map/filtering"
import {
  buildPresenceMapLocations,
  buildDirectionsUrl,
  getHeadquartersLocation,
  OPENSTREETMAP_COPYRIGHT_URL,
  type PresenceMapLocation,
} from "../lib/site/presence-map"
import type {
  CaseStudyDocument,
  DomainDocument,
  MediaRecord,
} from "../lib/content/types"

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

    const overridden = getHeadquartersLocation({ lng: -6.8719, lat: 33.9562 })
    expect(overridden.coordinates).toEqual({ lng: -6.8719, lat: 33.9562 })
    expect(overridden.directionsUrl).toBe(
      "https://www.openstreetmap.org/directions?to=33.9562%2C-6.8719#map=16/33.9562/-6.8719"
    )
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

describe("Carte de présence pure geometry module (#228)", () => {
  it("validates Point, LineString, and MultiLineString GeoJSON geometries with deterministic centroids and bounds", () => {
    const point = validateMapGeometry({
      type: "Point",
      coordinates: [-6.5890123, 34.2610123],
    })
    expect(point.valid).toBe(true)
    if (point.valid) {
      expect(point.geometry).toEqual({
        type: "Point",
        coordinates: [-6.5890123, 34.2610123],
      })
      expect(point.centroid).toEqual({ lng: -6.589012, lat: 34.261012 })
      expect(point.bounds).toEqual([
        [-6.5890123, 34.2610123],
        [-6.5890123, 34.2610123],
      ])
      expect(isGeometryMatchingType(point.geometry, "point")).toBe(true)
      expect(isGeometryMatchingType(point.geometry, "line")).toBe(false)
    }

    // Uneven vertex spacing along a straight line: length-weighted centroid
    // must still sit at the true geometric midpoint (-6.85, 34.0), NOT skewed
    // toward the cluster of vertices near -6.9.
    const line = validateMapGeometry({
      type: "LineString",
      coordinates: [
        [-6.9, 34.0],
        [-6.89, 34.0],
        [-6.88, 34.0],
        [-6.8, 34.0],
      ],
    })
    expect(line.valid).toBe(true)
    if (line.valid) {
      expect(line.centroid).toEqual({ lng: -6.85, lat: 34 })
      expect(line.bounds).toEqual([
        [-6.9, 34.0],
        [-6.8, 34.0],
      ])
      expect(isGeometryMatchingType(line.geometry, "line")).toBe(true)
      expect(isGeometryMatchingType(line.geometry, "point")).toBe(false)
    }

    const multi = validateMapGeometry({
      type: "MultiLineString",
      coordinates: [
        [
          [-6.9, 34.0],
          [-6.8, 34.0],
        ],
        [
          [-6.9, 34.1],
          [-6.8, 34.1],
        ],
      ],
    })
    expect(multi.valid).toBe(true)
    if (multi.valid) {
      expect(multi.centroid).toEqual({ lng: -6.85, lat: 34.05 })
      expect(multi.bounds).toEqual([
        [-6.9, 34.0],
        [-6.8, 34.1],
      ])
      expect(isGeometryMatchingType(multi.geometry, "line")).toBe(true)
    }
  })

  it("computes identical centroids for zero-length degenerate lines and supports combined bounds", () => {
    const degenerate = {
      type: "LineString" as const,
      coordinates: [
        [-6.87, 33.96] as const,
        [-6.87, 33.96] as const,
      ],
    }
    expect(computeCentroid(degenerate)).toEqual({ lng: -6.87, lat: 33.96 })

    expect(
      computeBounds([
        { type: "Point", coordinates: [-7.5898, 33.5731] },
        {
          type: "LineString",
          coordinates: [
            [-6.85, 33.95],
            [-6.58, 34.26],
          ],
        },
      ])
    ).toEqual([
      [-7.5898, 33.5731],
      [-6.58, 34.26],
    ])
    expect(computeBounds([])).toBeNull()
  })

  it("rejects unsupported geometry types, malformed coords, and out-of-range lat/lng", () => {
    expect(validateMapGeometry(null).valid).toBe(false)
    expect(validateMapGeometry({ type: "Polygon", coordinates: [] }).valid).toBe(
      false
    )
    expect(
      validateMapGeometry({ type: "Point", coordinates: [181, 34] }).valid
    ).toBe(false)
    expect(
      validateMapGeometry({ type: "Point", coordinates: [-6.8, -91] }).valid
    ).toBe(false)
    expect(
      validateMapGeometry({ type: "Point", coordinates: [Number.NaN, 34] }).valid
    ).toBe(false)
    expect(
      validateMapGeometry({ type: "LineString", coordinates: [[-6.8, 34]] })
        .valid
    ).toBe(false)
    expect(
      validateMapGeometry({ type: "MultiLineString", coordinates: [] }).valid
    ).toBe(false)
    expect(
      validateMapGeometry({
        type: "MultiLineString",
        coordinates: [[[-6.8, 34]]],
      }).valid
    ).toBe(false)

    expect(isValidCoordinates({ lng: -6.87, lat: 33.96 })).toBe(true)
    expect(isValidCoordinates({ lng: -181, lat: 33.96 })).toBe(false)
    expect(isValidCoordinates({ lng: -6.87, lat: Number.POSITIVE_INFINITY })).toBe(
      false
    )
    expect(isValidCoordinates(null)).toBe(false)
  })
})

describe("Carte de présence projection layer (#228)", () => {
  const domains: readonly DomainDocument[] = [
    {
      slug: "eclairage-public",
      title: "Éclairage public",
      description: "Éclairage public LED.",
      blocks: [],
    },
    {
      slug: "infrastructures-reseaux-electriques",
      title: "Infrastructures et réseaux électriques",
      description: "Réseaux HTA/MT.",
      blocks: [],
    },
  ]

  const mediaRecords: Readonly<Record<string, MediaRecord>> = {
    "street-cleared": {
      id: "street-cleared",
      src: "/media/street-cleared.jpg",
      alt: "Avenue Mohammed VI éclairée.",
      caption: "Avenue Mohammed VI — LED.",
      credit: "Photo HAY2010",
      width: 1200,
      height: 800,
      rights: {
        status: "cleared",
        basis: "company-owned",
        permissionReference: "TEST-REF-STREET-CLEARED",
        peoplePresent: false,
        releaseStatus: "not-required",
        clientMarks: false,
      },
    },
    "street-pending": {
      id: "street-pending",
      src: "/media/street-pending.jpg",
      alt: "Photo en attente de droits.",
      width: 1200,
      height: 800,
      rights: {
        status: "pending",
        basis: "company-owned",
        peoplePresent: false,
        releaseStatus: "not-required",
        clientMarks: false,
      },
    },
    "project-cover": {
      id: "project-cover",
      src: "/media/project-cover.jpg",
      alt: "Couverture du projet.",
      caption: "Vue générale.",
      width: 1600,
      height: 1067,
      rights: {
        status: "cleared",
        basis: "licensed",
        permissionReference: "TEST-REF-LICENSED",
        peoplePresent: false,
        releaseStatus: "not-required",
        clientMarks: false,
      },
    },
    "project-gallery-1": {
      id: "project-gallery-1",
      src: "/media/project-gallery-1.jpg",
      alt: "Galerie 1.",
      caption: "Armoires de commande.",
      width: 1600,
      height: 1067,
      rights: {
        status: "cleared",
        basis: "licensed",
        permissionReference: "TEST-REF-LICENSED",
        peoplePresent: false,
        releaseStatus: "not-required",
        clientMarks: false,
      },
    },
    "people-unreleased": {
      id: "people-unreleased",
      src: "/media/people-unreleased.jpg",
      alt: "Personne identifiable sans autorisation.",
      width: 1200,
      height: 800,
      rights: {
        status: "cleared",
        basis: "company-owned",
        peoplePresent: true,
        releaseStatus: "pending",
        clientMarks: false,
      },
    },
  }

  // Intentionally return raw records (including pending/unreleased) to verify
  // that buildPresenceMapLocations also enforces mediaRightsCleared itself.
  const rawGetMedia = async (id: string) => mediaRecords[id] ?? null

  it("excludes Chantiers en cours, un-opted-in Réalisations, and invalid geometries", async () => {
    const projects: readonly CaseStudyDocument[] = [
      {
        slug: "ongoing-opted-in",
        title: "Chantier en cours",
        status: "ongoing",
        service: "Éclairage public",
        domains: ["eclairage-public"],
        location: "Rabat",
        year: 2026,
        scope: "Travaux en cours.",
        showOnMap: true,
        mapItems: [
          {
            id: "t-ongoing",
            type: "point",
            geometry: { type: "Point", coordinates: [-6.84, 34.02] },
          },
        ],
      },
      {
        slug: "completed-not-opted-in",
        title: "Réalisation non affichée",
        status: "completed",
        service: "Éclairage public",
        domains: ["eclairage-public"],
        location: "Témara",
        year: 2022,
        scope: "Travaux livrés.",
        showOnMap: false,
        mapItems: [
          {
            id: "t-hidden",
            type: "point",
            geometry: { type: "Point", coordinates: [-6.91, 33.92] },
          },
        ],
      },
      {
        slug: "completed-valid-and-invalid",
        title: "Rénovation éclairage public",
        service: "Éclairage public",
        domains: ["eclairage-public"],
        location: "Rabat",
        year: 2024,
        clientName: "Maître d’ouvrage public",
        scope: "320 luminaires LED.",
        showOnMap: true,
        mapItems: [
          {
            id: "mismatch",
            type: "line",
            geometry: { type: "Point", coordinates: [-6.84, 34.0] },
          },
          {
            id: "valid-point",
            label: "Place des Nations",
            type: "point",
            precision: "exact",
            geometry: { type: "Point", coordinates: [-6.835, 34.015] },
          },
        ],
      },
    ]

    const locations = await buildPresenceMapLocations(
      projects,
      domains,
      rawGetMedia
    )
    expect(locations).toHaveLength(1)
    expect(locations[0]).toMatchObject({
      id: "completed-valid-and-invalid:valid-point",
      slug: "completed-valid-and-invalid",
      href: "/realisations/completed-valid-and-invalid",
      traceLabel: "Place des Nations",
      domainSlug: "eclairage-public",
      domainLabel: "Éclairage public",
      clientName: "Maître d’ouvrage public",
      type: "point",
      precision: "exact",
      centroid: { lng: -6.835, lat: 34.015 },
      photos: [],
    })
  })

  it("prioritises cleared street photos, falls back to cleared project cover/gallery, and strips pending/unreleased media", async () => {
    const projects: readonly CaseStudyDocument[] = [
      {
        slug: "rabat-corridors",
        title: "Avenues éclairées à Rabat",
        service: "Éclairage public",
        domains: ["eclairage-public"],
        location: "Rabat",
        year: 2024,
        scope: "Remplacement LED.",
        showOnMap: true,
        cover: { mediaId: "project-cover", alt: "Couverture du projet." },
        gallery: [
          { mediaId: "project-cover", alt: "Couverture en doublon." },
          { mediaId: "project-gallery-1", alt: "Galerie 1." },
          { mediaId: "people-unreleased", alt: "Non autorisé." },
        ],
        mapItems: [
          {
            id: "ave-mohammed-vi",
            label: "Avenue Mohammed VI",
            type: "line",
            geometry: {
              type: "LineString",
              coordinates: [
                [-6.86, 33.97],
                [-6.82, 34.01],
              ],
            },
            photos: [
              { mediaId: "street-pending", alt: "En attente." },
              { mediaId: "street-cleared", alt: "Avenue Mohammed VI éclairée." },
              { mediaId: "people-unreleased", alt: "Non autorisé." },
            ],
          },
          {
            id: "ave-hassan-ii",
            label: "Avenue Hassan II",
            type: "line",
            geometry: {
              type: "LineString",
              coordinates: [
                [-6.85, 34.01],
                [-6.81, 34.03],
              ],
            },
            // Only pending street photo -> must fall back to project cover + gallery.
            photos: [{ mediaId: "street-pending", alt: "En attente." }],
          },
        ],
      },
      {
        slug: "kenitra-anonymise",
        title: "Postes à Kénitra",
        service: "Postes de transformation",
        domains: ["infrastructures-reseaux-electriques"],
        location: "Kénitra",
        year: 2023,
        scope: "Deux postes MT/BT.",
        showOnMap: true,
        cover: { mediaId: "street-pending", alt: "Droits en attente." },
        mapItems: [
          {
            id: "poste-1",
            type: "point",
            precision: "zone",
            geometry: { type: "Point", coordinates: [-6.589, 34.261] },
          },
        ],
      },
    ]

    const locations = await buildPresenceMapLocations(
      projects,
      domains,
      rawGetMedia
    )
    expect(locations).toHaveLength(3)

    // Street 1: keeps only cleared street photo (never pending or unreleased).
    expect(locations[0].photos.map((p) => p.id)).toEqual(["street-cleared"])
    expect(locations[0].photos[0].caption).toBe("Avenue Mohammed VI — LED.")

    // Street 2: zero cleared street photos -> falls back to deduplicated cleared project cover + gallery.
    expect(locations[1].photos.map((p) => p.id)).toEqual([
      "project-cover",
      "project-gallery-1",
    ])

    // Anonymised site with only pending cover -> zero photos (UI renders DomainVisual) and no clientName.
    expect(locations[2].photos).toEqual([])
    expect(locations[2].clientName).toBeUndefined()
    expect(locations[2].precision).toBe("zone")

    // GeoJSON builders feed MapLibre clustering (all centroids) and line corridors (lines only).
    const clusterFC = buildMapClusterPointsGeoJSON(locations)
    expect(clusterFC.type).toBe("FeatureCollection")
    expect(clusterFC.features).toHaveLength(3)
    expect(clusterFC.features[0].geometry).toEqual({
      type: "Point",
      coordinates: [locations[0].centroid.lng, locations[0].centroid.lat],
    })
    expect(clusterFC.features[0].properties.locationId).toBe(locations[0].id)

    const linesFC = buildMapTraceLinesGeoJSON(locations)
    expect(linesFC.type).toBe("FeatureCollection")
    expect(linesFC.features).toHaveLength(2)
    expect(linesFC.features.every((f) => f.geometry.type === "LineString")).toBe(
      true
    )

    // Stable numeric feature IDs survive filtering when idByLocationId is supplied.
    const stableIds = new Map<string, number>([
      [locations[0].id, 10],
      [locations[1].id, 20],
    ])
    const filteredLinesFC = buildMapTraceLinesGeoJSON(
      [locations[1]],
      stableIds
    )
    expect(filteredLinesFC.features).toHaveLength(1)
    expect(filteredLinesFC.features[0].id).toBe(20)
  })
})

describe("Carte de présence filtering and cross-page framing (#229)", () => {
  const hq = getHeadquartersLocation()

  const eclairageLine: PresenceMapLocation = {
    id: "rabat-led:ave-m6",
    slug: "rabat-led",
    href: "/realisations/rabat-led",
    title: "Éclairage avenue Mohammed VI",
    traceLabel: "Avenue Mohammed VI",
    domainSlug: "eclairage-public",
    domainLabel: "Éclairage public",
    location: "Rabat",
    year: 2024,
    scope: "Remplacement LED.",
    type: "line",
    geometry: {
      type: "LineString",
      coordinates: [
        [-6.86, 33.97],
        [-6.83, 34.0],
      ],
    },
    centroid: { lng: -6.845, lat: 33.985 },
    bounds: [
      [-6.86, 33.97],
      [-6.83, 34.0],
    ],
    photos: [],
  }

  const eclairageTemara: PresenceMapLocation = {
    id: "temara-led:zone-1",
    slug: "temara-led",
    href: "/realisations/temara-led",
    title: "Éclairage Témara",
    domainSlug: "eclairage-public",
    domainLabel: "Éclairage public",
    location: "Témara",
    year: 2022,
    scope: "180 luminaires LED.",
    type: "point",
    geometry: { type: "Point", coordinates: [-6.912, 33.926] },
    centroid: { lng: -6.912, lat: 33.926 },
    bounds: [
      [-6.912, 33.926],
      [-6.912, 33.926],
    ],
    photos: [],
  }

  const reseauxKenitra: PresenceMapLocation = {
    id: "kenitra-postes:poste-1",
    slug: "kenitra-postes",
    href: "/realisations/kenitra-postes",
    title: "Postes MT/BT à Kénitra",
    domainSlug: "infrastructures-reseaux-electriques",
    domainLabel: "Infrastructures et réseaux électriques",
    location: "Kénitra",
    year: 2023,
    scope: "Deux postes MT/BT.",
    type: "point",
    geometry: { type: "Point", coordinates: [-6.589, 34.261] },
    centroid: { lng: -6.589, lat: 34.261 },
    bounds: [
      [-6.589, 34.261],
      [-6.589, 34.261],
    ],
    photos: [],
  }

  const installationsCasa: PresenceMapLocation = {
    id: "casa-cfo:site-1",
    slug: "casa-cfo",
    href: "/realisations/casa-cfo",
    title: "CFO/CFA Casablanca",
    domainSlug: "installations-electriques",
    domainLabel: "Installations électriques",
    location: "Casablanca",
    year: 2024,
    scope: "Distribution CFO/CFA.",
    type: "point",
    geometry: { type: "Point", coordinates: [-7.619, 33.588] },
    centroid: { lng: -7.619, lat: 33.588 },
    bounds: [
      [-7.619, 33.588],
      [-7.619, 33.588],
    ],
    photos: [],
  }

  it("handles 0 mapped Réalisations (0 domains): hides domain pills and Contact CTA, defaults Accueil to Morocco", () => {
    expect(getAvailableMapDomains([])).toEqual([])

    const all = filterPresenceMap([], { segment: "all", domainSlug: null })
    expect(all.showHeadquarters).toBe(true)
    expect(all.locations).toEqual([])
    expect(all.showDomainFilters).toBe(false)
    expect(all.availableDomains).toEqual([])
    expect(all.activeDomainSlug).toBeNull()

    const realisationsOnly = filterPresenceMap([], {
      segment: "realisations",
      domainSlug: null,
    })
    expect(realisationsOnly.showHeadquarters).toBe(false)
    expect(realisationsOnly.locations).toEqual([])
    expect(
      isPresenceMapSelectionVisible("headquarters", realisationsOnly)
    ).toBe(false)
    expect(isPresenceMapSelectionVisible("headquarters", all)).toBe(true)

    expect(computePortfolioBounds(hq, [])).toBeNull()
    expect(resolveInitialMapView("accueil", hq, [])).toEqual({
      kind: "view",
      center: DEFAULT_ACCUEIL_VIEW.center,
      zoom: DEFAULT_ACCUEIL_VIEW.zoom,
    })
    expect(resolveInitialMapView("contact", hq, [])).toEqual({
      kind: "view",
      center: [hq.coordinates.lng, hq.coordinates.lat],
      zoom: DEFAULT_CONTACT_VIEW.zoom,
    })
    expect(shouldShowViewRealisationsAction("contact", [])).toBe(false)
    expect(shouldShowViewRealisationsAction("accueil", [])).toBe(false)
  })

  it("handles multiple traces in 1 domain: keeps domain pills hidden, auto-fits Accueil, enables Contact CTA", () => {
    const singleDomain = [eclairageLine, eclairageTemara]

    expect(getAvailableMapDomains(singleDomain)).toEqual([
      { slug: "eclairage-public", label: "Éclairage public", count: 2 },
    ])

    // Even a stale domainSlug must be ignored when fewer than 2 domains exist.
    const filtered = filterPresenceMap(singleDomain, {
      segment: "all",
      domainSlug: "installations-electriques",
    })
    expect(filtered.showDomainFilters).toBe(false)
    expect(filtered.activeDomainSlug).toBeNull()
    expect(filtered.showHeadquarters).toBe(true)
    expect(filtered.locations).toHaveLength(2)

    const hqOnly = filterPresenceMap(singleDomain, {
      segment: "headquarters",
      domainSlug: "eclairage-public",
    })
    expect(hqOnly.showHeadquarters).toBe(true)
    expect(hqOnly.locations).toEqual([])
    expect(hqOnly.activeDomainSlug).toBeNull()
    expect(
      isPresenceMapSelectionVisible(eclairageLine.id, hqOnly)
    ).toBe(false)

    const bounds = computePortfolioBounds(hq, singleDomain)
    expect(bounds).toEqual([
      [-6.912, 33.926],
      [-6.83, 34.0],
    ])
    expect(formatBoundsAttribute(bounds)).toBe(
      "-6.912,33.926,-6.83,34"
    )
    expect(resolveInitialMapView("accueil", hq, singleDomain)).toEqual({
      kind: "bounds",
      bounds,
    })
    expect(resolveInitialMapView("contact", hq, singleDomain)).toEqual({
      kind: "view",
      center: [hq.coordinates.lng, hq.coordinates.lat],
      zoom: DEFAULT_CONTACT_VIEW.zoom,
    })
    expect(shouldShowViewRealisationsAction("contact", singleDomain)).toBe(true)
    expect(shouldShowViewRealisationsAction("accueil", singleDomain)).toBe(
      false
    )
  })

  it("handles >= 2 domains: shows domain pills, filters map & list in sync, dismisses filtered-out selections", () => {
    const multiDomain = [
      eclairageLine,
      eclairageTemara,
      reseauxKenitra,
      installationsCasa,
    ]

    expect(getAvailableMapDomains(multiDomain)).toEqual([
      { slug: "eclairage-public", label: "Éclairage public", count: 2 },
      {
        slug: "infrastructures-reseaux-electriques",
        label: "Infrastructures et réseaux électriques",
        count: 1,
      },
      {
        slug: "installations-electriques",
        label: "Installations électriques",
        count: 1,
      },
    ])

    const byDomainWithAll = filterPresenceMap(multiDomain, {
      segment: "all",
      domainSlug: "infrastructures-reseaux-electriques",
    })
    expect(byDomainWithAll.showDomainFilters).toBe(true)
    expect(byDomainWithAll.showHeadquarters).toBe(true)
    expect(byDomainWithAll.activeDomainSlug).toBe(
      "infrastructures-reseaux-electriques"
    )
    expect(byDomainWithAll.locations.map((loc) => loc.id)).toEqual([
      reseauxKenitra.id,
    ])
    expect(
      isPresenceMapSelectionVisible(reseauxKenitra.id, byDomainWithAll)
    ).toBe(true)
    expect(
      isPresenceMapSelectionVisible(eclairageLine.id, byDomainWithAll)
    ).toBe(false)

    const byDomainRealisationsOnly = filterPresenceMap(multiDomain, {
      segment: "realisations",
      domainSlug: "eclairage-public",
    })
    expect(byDomainRealisationsOnly.showHeadquarters).toBe(false)
    expect(byDomainRealisationsOnly.locations.map((loc) => loc.id)).toEqual([
      eclairageLine.id,
      eclairageTemara.id,
    ])
    expect(
      isPresenceMapSelectionVisible("headquarters", byDomainRealisationsOnly)
    ).toBe(false)

    const unknownDomain = filterPresenceMap(multiDomain, {
      segment: "all",
      domainSlug: "inconnu",
    })
    expect(unknownDomain.activeDomainSlug).toBeNull()
    expect(unknownDomain.locations).toHaveLength(4)

    // Combined bounds include HQ + all mapped Réalisations across Morocco.
    const portfolioBounds = computePortfolioBounds(hq, multiDomain)
    expect(portfolioBounds).toEqual([
      [-7.619, 33.588],
      [-6.589, 34.261],
    ])
    expect(resolveFitBoundsOptions(true).duration).toBe(0)
    expect(resolveFitBoundsOptions(false).duration).toBeGreaterThan(0)
    expect(resolveFitBoundsOptions(false).maxZoom).toBeLessThanOrEqual(14)
  })
})

describe("Carte de présence review fixes (#224)", () => {
  it("preserves per-street and per-gallery image.caption before falling back to media.caption", async () => {
    const domains: DomainDocument[] = [
      {
        slug: "eclairage-public",
        title: "Éclairage public",
        description: "Desc",
        blocks: [],
      },
    ]
    const clearedRights = {
      status: "cleared" as const,
      basis: "company-owned" as const,
      permissionReference: "TEST-REF-OWNED",
      peoplePresent: false,
      releaseStatus: "not-required" as const,
      clientMarks: false,
    }
    const mediaMap: Record<string, MediaRecord> = {
      m1: {
        id: "m1",
        src: "/media/street-1.jpg",
        alt: "Alt média 1",
        caption: "Légende média par défaut 1",
        credit: "Crédit HAY2010",
        width: 1200,
        height: 800,
        rights: clearedRights,
      },
      m2: {
        id: "m2",
        src: "/media/street-2.jpg",
        alt: "Alt média 2",
        caption: "Légende média par défaut 2",
        width: 1200,
        height: 800,
        rights: clearedRights,
      },
      m3: {
        id: "m3",
        src: "/media/gallery-1.jpg",
        alt: "Alt galerie",
        caption: "Légende galerie média",
        width: 1200,
        height: 800,
        rights: clearedRights,
      },
    }
    const projects: CaseStudyDocument[] = [
      {
        slug: "rabat-street",
        title: "Éclairage Avenue Mohammed VI",
        service: "Éclairage public",
        domains: ["eclairage-public"],
        featured: true,
        location: "Rabat",
        year: 2024,
        scope: "Travaux LED",
        showOnMap: true,
        mapItems: [
          {
            id: "ave-m6",
            label: "Avenue Mohammed VI",
            type: "point",
            geometry: { type: "Point", coordinates: [-6.85, 33.99] },
            photos: [
              {
                mediaId: "m1",
                alt: "Candélabres LED",
                caption: "Légende spécifique de la rue",
              },
              {
                mediaId: "m2",
                alt: "Vue nocturne",
                caption: "   ",
              },
            ],
          },
          {
            id: "gallery-fallback",
            label: "Secteur sud",
            type: "point",
            geometry: { type: "Point", coordinates: [-6.86, 33.98] },
          },
        ],
        gallery: [
          {
            mediaId: "m3",
            alt: "Poste",
            caption: "Légende spécifique galerie",
          },
        ],
      },
    ]

    const locations = await buildPresenceMapLocations(
      projects,
      domains,
      async (id) => mediaMap[id] ?? null
    )
    expect(locations).toHaveLength(2)
    expect(locations[0].photos[0].caption).toBe("Légende spécifique de la rue")
    expect(locations[0].photos[1].caption).toBe("Légende média par défaut 2")
    expect(locations[1].photos[0].caption).toBe("Légende spécifique galerie")
  })

  it("validates finite WGS84 bounds in buildDirectionsUrl", () => {
    expect(() => buildDirectionsUrl({ lat: Number.NaN, lng: -6.87 })).toThrow(
      RangeError
    )
    expect(() => buildDirectionsUrl({ lat: 91, lng: -6.87 })).toThrow(RangeError)
    expect(() => buildDirectionsUrl({ lat: -91, lng: -6.87 })).toThrow(RangeError)
    expect(() => buildDirectionsUrl({ lat: 33.95, lng: 181 })).toThrow(RangeError)
    expect(() => buildDirectionsUrl({ lat: 33.95, lng: -181 })).toThrow(RangeError)
    expect(() =>
      buildDirectionsUrl({ lat: 33.95, lng: Number.POSITIVE_INFINITY })
    ).toThrow(RangeError)
    expect(buildDirectionsUrl({ lat: 33.955946, lng: -6.87263 })).toBe(
      "https://www.openstreetmap.org/directions?to=33.955946%2C-6.87263#map=16/33.955946/-6.87263"
    )
  })
})
