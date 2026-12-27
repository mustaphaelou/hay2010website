import { describe, expect, it } from "vitest"

import {
  parseGeoJsonImport,
  parseKmlImport,
  parseMapImport,
} from "../lib/map/import"

describe("GeoJSON and KML map import parser (#231)", () => {
  describe("GeoJSON import", () => {
    it("parses a Point geometry and derives its centroid and bounds", () => {
      const input = JSON.stringify({
        type: "Point",
        coordinates: [-6.87263, 33.955946],
      })

      const result = parseGeoJsonImport(input)

      expect(result.ok).toBe(true)
      if (!result.ok) return
      expect(result.format).toBe("geojson")
      expect(result.warnings).toEqual([])
      expect(result.items).toEqual([
        {
          geometryType: "point",
          geometry: { type: "Point", coordinates: [-6.87263, 33.955946] },
          centroid: { lng: -6.87263, lat: 33.955946 },
          bounds: [
            [-6.87263, 33.955946],
            [-6.87263, 33.955946],
          ],
        },
      ])
    })

    it("parses a LineString Feature and preserves its street label from properties", () => {
      const input = JSON.stringify({
        type: "Feature",
        properties: { name: "Avenue Mohammed VI" },
        geometry: {
          type: "LineString",
          coordinates: [
            [-6.87, 33.95],
            [-6.85, 33.95],
          ],
        },
      })

      const result = parseGeoJsonImport(input)

      expect(result.ok).toBe(true)
      if (!result.ok) return
      expect(result.items).toEqual([
        {
          label: "Avenue Mohammed VI",
          geometryType: "line",
          geometry: {
            type: "LineString",
            coordinates: [
              [-6.87, 33.95],
              [-6.85, 33.95],
            ],
          },
          centroid: { lng: -6.86, lat: 33.95 },
          bounds: [
            [-6.87, 33.95],
            [-6.85, 33.95],
          ],
        },
      ])
    })

    it("parses a MultiLineString and strips altitude values while rounding centroids", () => {
      const input = JSON.stringify({
        type: "Feature",
        properties: { label: "Boulevard Annakhil" },
        geometry: {
          type: "MultiLineString",
          coordinates: [
            [
              [-6.88, 33.95, 45],
              [-6.87, 33.95, 46],
            ],
            [
              [-6.87, 33.96, 47],
              [-6.86, 33.96, 48],
            ],
          ],
        },
      })

      const result = parseGeoJsonImport(input)

      expect(result.ok).toBe(true)
      if (!result.ok) return
      expect(result.items).toHaveLength(1)
      expect(result.items[0]).toMatchObject({
        label: "Boulevard Annakhil",
        geometryType: "line",
        geometry: {
          type: "MultiLineString",
          coordinates: [
            [
              [-6.88, 33.95],
              [-6.87, 33.95],
            ],
            [
              [-6.87, 33.96],
              [-6.86, 33.96],
            ],
          ],
        },
        centroid: { lng: -6.87, lat: 33.955 },
      })
    })

    it("parses a FeatureCollection with mixed supported and unsupported features and warns in French", () => {
      const input = JSON.stringify({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: { title: "Poste Hay Er-Riad" },
            geometry: { type: "Point", coordinates: [-6.872, 33.956] },
          },
          {
            type: "Feature",
            properties: { name: "Zone exclue" },
            geometry: {
              type: "Polygon",
              coordinates: [
                [
                  [-6.88, 33.95],
                  [-6.87, 33.95],
                  [-6.87, 33.96],
                  [-6.88, 33.95],
                ],
              ],
            },
          },
          {
            type: "Feature",
            properties: { name: "Axe Salé" },
            geometry: {
              type: "LineString",
              coordinates: [
                [-6.82, 34.03],
                [-6.8, 34.04],
              ],
            },
          },
        ],
      })

      const result = parseGeoJsonImport(input)

      expect(result.ok).toBe(true)
      if (!result.ok) return
      expect(result.items.map((item) => item.label)).toEqual([
        "Poste Hay Er-Riad",
        "Axe Salé",
      ])
      expect(result.warnings).toHaveLength(1)
      expect(result.warnings[0]).toMatch(/Polygon/i)
      expect(result.warnings[0]).toMatch(/ignor/i)
    })

    it("rejects malformed JSON, empty input, out-of-range coordinates, and unsupported-only geometries with French errors", () => {
      const empty = parseGeoJsonImport("   ")
      expect(empty.ok).toBe(false)
      if (!empty.ok) expect(empty.error).toMatch(/vide/i)

      const badJson = parseGeoJsonImport("{not json")
      expect(badJson.ok).toBe(false)
      if (!badJson.ok) expect(badJson.error).toMatch(/JSON/i)

      const unsupported = parseGeoJsonImport(
        JSON.stringify({
          type: "Polygon",
          coordinates: [
            [
              [-6.88, 33.95],
              [-6.87, 33.95],
              [-6.87, 33.96],
              [-6.88, 33.95],
            ],
          ],
        })
      )
      expect(unsupported.ok).toBe(false)
      if (!unsupported.ok) expect(unsupported.error).toMatch(/Polygon/i)

      const badCoords = parseGeoJsonImport(
        JSON.stringify({ type: "Point", coordinates: [200, 33.95] })
      )
      expect(badCoords.ok).toBe(false)
      if (!badCoords.ok) expect(badCoords.error).toMatch(/Point|coordonnées/i)

      const shortLine = parseGeoJsonImport(
        JSON.stringify({ type: "LineString", coordinates: [[-6.87, 33.95]] })
      )
      expect(shortLine.ok).toBe(false)
      if (!shortLine.ok) expect(shortLine.error).toMatch(/LineString/i)

      const emptyCollection = parseGeoJsonImport(
        JSON.stringify({ type: "FeatureCollection", features: [] })
      )
      expect(emptyCollection.ok).toBe(false)
      if (!emptyCollection.ok) expect(emptyCollection.error).toMatch(/aucune/i)
    })
  })

  describe("KML import", () => {
    it("parses KML Placemarks containing Point, LineString, and MultiGeometry of LineStrings", () => {
      const kml = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <Placemark>
      <name><![CDATA[Poste &amp; Transformateur]]></name>
      <Point>
        <coordinates>-6.87263,33.955946,12.5</coordinates>
      </Point>
    </Placemark>
    <Placemark>
      <name>Avenue d&apos;Alger</name>
      <LineString>
        <tessellate>1</tessellate>
        <coordinates>
          -6.85,34.01,0
          -6.83,34.01,0
        </coordinates>
      </LineString>
    </Placemark>
    <Placemark>
      <name>Boucle Hay Er-Riad</name>
      <MultiGeometry>
        <LineString>
          <coordinates>-6.88,33.95 -6.87,33.95</coordinates>
        </LineString>
        <LineString>
          <coordinates>-6.87,33.96 -6.86,33.96</coordinates>
        </LineString>
      </MultiGeometry>
    </Placemark>
  </Document>
</kml>`

      const result = parseKmlImport(kml)

      expect(result.ok).toBe(true)
      if (!result.ok) return
      expect(result.format).toBe("kml")
      expect(result.warnings).toEqual([])
      expect(result.items).toHaveLength(3)

      expect(result.items[0]).toMatchObject({
        label: "Poste &amp; Transformateur",
        geometryType: "point",
        geometry: { type: "Point", coordinates: [-6.87263, 33.955946] },
        centroid: { lng: -6.87263, lat: 33.955946 },
      })

      expect(result.items[1]).toMatchObject({
        label: "Avenue d'Alger",
        geometryType: "line",
        geometry: {
          type: "LineString",
          coordinates: [
            [-6.85, 34.01],
            [-6.83, 34.01],
          ],
        },
        centroid: { lng: -6.84, lat: 34.01 },
      })

      expect(result.items[2]).toMatchObject({
        label: "Boucle Hay Er-Riad",
        geometryType: "line",
        geometry: {
          type: "MultiLineString",
          coordinates: [
            [
              [-6.88, 33.95],
              [-6.87, 33.95],
            ],
            [
              [-6.87, 33.96],
              [-6.86, 33.96],
            ],
          ],
        },
        centroid: { lng: -6.87, lat: 33.955 },
      })
    })

    it("supports namespace-prefixed KML tags and mixed MultiGeometry with points and lines", () => {
      const kml = `<kml:kml xmlns:kml="http://www.opengis.net/kml/2.2">
        <kml:Placemark>
          <kml:name>Corridor &amp; Poste</kml:name>
          <kml:MultiGeometry>
            <kml:Point><kml:coordinates>-6.875,33.955</kml:coordinates></kml:Point>
            <kml:LineString><kml:coordinates>-6.88,33.95 -6.87,33.95</kml:coordinates></kml:LineString>
          </kml:MultiGeometry>
        </kml:Placemark>
      </kml:kml>`

      const result = parseKmlImport(kml)

      expect(result.ok).toBe(true)
      if (!result.ok) return
      expect(result.items).toHaveLength(2)
      expect(result.items[0]).toMatchObject({
        label: "Corridor & Poste",
        geometryType: "point",
        geometry: { type: "Point", coordinates: [-6.875, 33.955] },
      })
      expect(result.items[1]).toMatchObject({
        label: "Corridor & Poste",
        geometryType: "line",
        geometry: {
          type: "LineString",
          coordinates: [
            [-6.88, 33.95],
            [-6.87, 33.95],
          ],
        },
      })
    })

    it("handles bare KML geometries outside Placemark and warns when Polygon is skipped", () => {
      const kml = `<kml>
        <Document>
          <Placemark>
            <name>Zone</name>
            <Polygon><outerBoundaryIs><LinearRing><coordinates>-6.88,33.95 -6.87,33.95 -6.87,33.96 -6.88,33.95</coordinates></LinearRing></outerBoundaryIs></Polygon>
          </Placemark>
          <LineString>
            <coordinates>-6.88,33.95 -6.86,33.95</coordinates>
          </LineString>
        </Document>
      </kml>`

      const result = parseKmlImport(kml)

      expect(result.ok).toBe(true)
      if (!result.ok) return
      expect(result.items).toHaveLength(1)
      expect(result.items[0].geometryType).toBe("line")
      expect(result.warnings).toHaveLength(1)
      expect(result.warnings[0]).toMatch(/Polygon/i)
    })

    it("rejects DTD/ENTITY declarations, malformed coordinates, non-KML XML, and Polygon-only KML", () => {
      const xxe = `<?xml version="1.0"?><!DOCTYPE kml [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><kml><Placemark><Point><coordinates>&xxe;</coordinates></Point></Placemark></kml>`
      const xxeResult = parseKmlImport(xxe)
      expect(xxeResult.ok).toBe(false)
      if (!xxeResult.ok) expect(xxeResult.error).toMatch(/DTD|entit|sécurité/i)

      const notKml = `<html><body>Hello</body></html>`
      const notKmlResult = parseKmlImport(notKml)
      expect(notKmlResult.ok).toBe(false)
      if (!notKmlResult.ok) expect(notKmlResult.error).toMatch(/KML/i)

      const badCoords = `<kml><Placemark><Point><coordinates>abc,def</coordinates></Point></Placemark></kml>`
      const badCoordsResult = parseKmlImport(badCoords)
      expect(badCoordsResult.ok).toBe(false)
      if (!badCoordsResult.ok) expect(badCoordsResult.error).toMatch(/coordonnées/i)

      const singlePointLine = `<kml><Placemark><LineString><coordinates>-6.87,33.95</coordinates></LineString></Placemark></kml>`
      const singlePointLineResult = parseKmlImport(singlePointLine)
      expect(singlePointLineResult.ok).toBe(false)
      if (!singlePointLineResult.ok)
        expect(singlePointLineResult.error).toMatch(/LineString/i)

      const polygonOnly = `<kml><Placemark><Polygon><outerBoundaryIs><LinearRing><coordinates>-6.88,33.95 -6.87,33.95 -6.87,33.96 -6.88,33.95</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></kml>`
      const polygonOnlyResult = parseKmlImport(polygonOnly)
      expect(polygonOnlyResult.ok).toBe(false)
      if (!polygonOnlyResult.ok) expect(polygonOnlyResult.error).toMatch(/Polygon/i)
    })

    it("strips KML comments completely, including reconstructed or unclosed markers", () => {
      const commented = `<kml>
        <!-- <Placemark><name>Hidden</name><Point><coordinates>-6.87,33.95</coordinates></Point></Placemark> -->
        <Placemark><name>Visible</name><Point><coordinates>-6.87,33.95</coordinates></Point></Placemark>
      </kml>`
      const commentedResult = parseKmlImport(commented)
      expect(commentedResult.ok).toBe(true)
      if (!commentedResult.ok) return
      expect(commentedResult.items).toHaveLength(1)
      expect(commentedResult.items[0].label).toBe("Visible")

      // Removing the inner comment splices "<!-" and "-" into "<!--"; the
      // stripped document must not leave a partial comment marker behind.
      const spliced = `<kml>
        <Placemark><name>Visible</name><Point><coordinates>-6.87,33.95</coordinates></Point></Placemark>
        <!-<!---->-<Placemark><name>Caché</name><Point><coordinates>-6.88,33.95</coordinates></Point></Placemark>
      </kml>`
      const splicedResult = parseKmlImport(spliced)
      expect(splicedResult.ok).toBe(true)
      if (!splicedResult.ok) return
      expect(splicedResult.items).toHaveLength(1)
      expect(splicedResult.items[0].label).toBe("Visible")

      // An unclosed comment consumes the remaining document instead of
      // exposing hidden geometry.
      const unclosed = `<kml><!-- <Placemark><name>Caché</name><Point><coordinates>-6.87,33.95</coordinates></Point></Placemark>`
      const unclosedResult = parseKmlImport(unclosed)
      expect(unclosedResult.ok).toBe(false)
    })
  })

  describe("auto-detection via parseMapImport", () => {
    it("detects format from filename extension or content prefix", () => {
      const geojson = JSON.stringify({
        type: "Point",
        coordinates: [-6.87, 33.95],
      })
      const byContent = parseMapImport(geojson)
      expect(byContent.ok).toBe(true)
      if (byContent.ok) expect(byContent.format).toBe("geojson")

      const kml = `<kml><Placemark><Point><coordinates>-6.87,33.95</coordinates></Point></Placemark></kml>`
      const byExt = parseMapImport(kml, { fileName: "chantier.KML" })
      expect(byExt.ok).toBe(true)
      if (byExt.ok) expect(byExt.format).toBe("kml")

      const badExt = parseMapImport("hello world", { fileName: "notes.txt" })
      expect(badExt.ok).toBe(false)
      if (!badExt.ok) expect(badExt.error).toMatch(/GeoJSON|KML/i)
    })
  })

  describe("review fixes: entity bounds, siblings, nested stripping, and size/feature caps", () => {
    it("leaves out-of-range numeric XML entities intact instead of throwing RangeError", () => {
      const kml = `<kml><Placemark><name>Test &#x110000; &#999999999; &#x41; &#65;</name><Point><coordinates>-6.87,33.95</coordinates></Point></Placemark></kml>`
      const result = parseKmlImport(kml)
      expect(result.ok).toBe(true)
      if (!result.ok) return
      expect(result.items[0].label).toBe("Test &#x110000; &#999999999; A A")
    })

    it("processes direct Point and LineString siblings alongside MultiGeometry", () => {
      const kml = `<kml>
        <Placemark>
          <name>Mixte</name>
          <Point><coordinates>-6.87,33.95</coordinates></Point>
          <MultiGeometry>
            <LineString><coordinates>-6.88,33.95 -6.87,33.95</coordinates></LineString>
            <LineString><coordinates>-6.87,33.96 -6.86,33.96</coordinates></LineString>
          </MultiGeometry>
          <LineString><coordinates>-6.85,33.94 -6.84,33.94</coordinates></LineString>
        </Placemark>
      </kml>`
      const result = parseKmlImport(kml)
      expect(result.ok).toBe(true)
      if (!result.ok) return
      expect(result.items.map((item) => item.geometry.type)).toEqual([
        "MultiLineString",
        "Point",
        "LineString",
      ])
    })

    it("strips nested Placemark elements with depth tracking without duplicating outer siblings", () => {
      const kml = `<kml>
        <Document>
          <Placemark>
            <name>Outer</name>
            <Placemark>
              <name>Inner</name>
              <Point><coordinates>-6.87,33.95</coordinates></Point>
            </Placemark>
            <LineString><coordinates>-6.85,33.96 -6.84,33.96</coordinates></LineString>
          </Placemark>
        </Document>
      </kml>`
      const result = parseKmlImport(kml)
      expect(result.ok).toBe(true)
      if (!result.ok) return
      expect(result.items).toHaveLength(2)
      expect(result.items.map((item) => item.geometry.type)).toEqual([
        "Point",
        "LineString",
      ])
    })

    it("rejects oversized inputs (> 5 MB) with a clear French error", () => {
      const oversized = " ".repeat(5 * 1024 * 1024 + 10)
      const geoRes = parseGeoJsonImport(oversized)
      expect(geoRes.ok).toBe(false)
      if (!geoRes.ok) expect(geoRes.error).toMatch(/volumineux|Mo/i)

      const kmlRes = parseKmlImport(oversized)
      expect(kmlRes.ok).toBe(false)
      if (!kmlRes.ok) expect(kmlRes.error).toMatch(/volumineux|Mo/i)

      const autoRes = parseMapImport(oversized)
      expect(autoRes.ok).toBe(false)
      if (!autoRes.ok) expect(autoRes.error).toMatch(/volumineux|Mo/i)
    })

    it("rejects GeoJSON FeatureCollections and KML files exceeding the max feature cap (500)", () => {
      const features = Array.from({ length: 501 }, (_, i) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [-6.87 + i * 0.0001, 33.95] },
        properties: { name: `P${i}` },
      }))
      const tooManyGeo = parseGeoJsonImport(
        JSON.stringify({ type: "FeatureCollection", features })
      )
      expect(tooManyGeo.ok).toBe(false)
      if (!tooManyGeo.ok) expect(tooManyGeo.error).toMatch(/500/)

      const placemarks = Array.from(
        { length: 501 },
        (_, i) =>
          `<Placemark><name>P${i}</name><Point><coordinates>-6.87,33.95</coordinates></Point></Placemark>`
      ).join("")
      const tooManyKml = parseKmlImport(`<kml>${placemarks}</kml>`)
      expect(tooManyKml.ok).toBe(false)
      if (!tooManyKml.ok) expect(tooManyKml.error).toMatch(/500/)
    })
  })
})
