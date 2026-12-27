/**
 * Shared client-side lazy loader for MapLibre GL JS and optional PMTiles
 * protocol registration (ADR-0014, Spec #224).
 *
 * Next.js Turbopack does not preserve `import.meta.url` inside the bundled
 * MapLibre chunk, so MapLibre v6 would otherwise compute an empty worker URL
 * (`new Worker("")` -> fetches the HTML page itself). Calling `setWorkerUrl`
 * from this shared module keeps both the public map and the back-office
 * editors working reliably under Turbopack without top-level runtime imports.
 */

let pmtilesProtocolRegistered = false

export type MapLibreModule = typeof import("maplibre-gl")

/**
 * Dynamically import `maplibre-gl` (and `pmtiles` when `pmtilesUrl` is set),
 * configure the bundled worker URL for Turbopack, and register the `pmtiles://`
 * protocol once per browser context.
 */
export async function loadMapLibreRuntime(
  pmtilesUrl: string | null
): Promise<MapLibreModule> {
  const [maplibre, pmtiles] = await Promise.all([
    import("maplibre-gl"),
    pmtilesUrl ? import("pmtiles") : Promise.resolve(null),
  ])

  maplibre.setWorkerUrl(
    new URL(
      "maplibre-gl/dist/maplibre-gl-worker.mjs",
      import.meta.url
    ).toString()
  )

  if (pmtiles && !pmtilesProtocolRegistered) {
    const protocol = new pmtiles.Protocol()
    maplibre.addProtocol("pmtiles", protocol.tile)
    pmtilesProtocolRegistered = true
  }

  return maplibre
}

/**
 * Distinguish expected offline/aborted tile fetch errors (which silently fall
 * back to bundled GeoJSON) from unexpected style, worker, or WebGL errors.
 */
export function isIgnorableMapTileError(event: unknown): boolean {
  if (!event || typeof event !== "object") return false
  const candidate = event as {
    readonly error?: unknown
    readonly sourceId?: unknown
  }
  const sourceId =
    typeof candidate.sourceId === "string" ? candidate.sourceId : ""
  if (sourceId === "hay2010-pmtiles") return true

  const message =
    candidate.error instanceof Error
      ? candidate.error.message
      : typeof candidate.error === "string"
        ? candidate.error
        : ""

  if (!message) return false
  return /pmtiles|failed to fetch|networkerror|abort|tile|range request/i.test(
    message
  )
}
