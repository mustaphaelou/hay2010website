/**
 * Pure GeoJSON and KML import parser for the Carte de présence back-office
 * authoring tools (ADR-0014, Spec #224 / #231).
 *
 * Zero runtime dependencies and zero DOMParser dependency: works identically
 * in Node unit tests and browser admin components, with explicit DTD/ENTITY
 * rejection to eliminate XXE risk. Reuses `lib/map/geometry.ts` so imported
 * traces share the exact same validation, rounding, centroid, and bounds rules
 * as the CMS publish hooks and public map.
 */
import {
  validateMapGeometry,
  type LngLat,
  type MapBounds,
  type MapCoordinates,
  type MapTraceGeometry,
  type MapTraceKind,
} from "./geometry"

export interface ImportedMapTrace {
  readonly label?: string
  readonly geometryType: MapTraceKind
  readonly geometry: MapTraceGeometry
  readonly centroid: MapCoordinates
  readonly bounds: MapBounds
}

export type MapImportFormat = "geojson" | "kml"

export type MapImportResult =
  | {
      readonly ok: true
      readonly format: MapImportFormat
      readonly items: readonly ImportedMapTrace[]
      readonly warnings: readonly string[]
    }
  | {
      readonly ok: false
      readonly error: string
    }

export const MAX_MAP_IMPORT_BYTES = 5 * 1024 * 1024
export const MAX_MAP_IMPORT_FEATURES = 500

const SUPPORTED_GEOMETRY_TYPES = new Set([
  "Point",
  "LineString",
  "MultiLineString",
])

function isInputTooLarge(input: string): boolean {
  if (input.length > MAX_MAP_IMPORT_BYTES) return true
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(input).byteLength > MAX_MAP_IMPORT_BYTES
  }
  return Buffer.byteLength(input, "utf8") > MAX_MAP_IMPORT_BYTES
}

const INPUT_TOO_LARGE_ERROR =
  "Fichier trop volumineux : la taille maximale autorisée est de 5 Mo."

function tooManyFeaturesError(): string {
  return `Trop d’entités : la limite maximale est de ${MAX_MAP_IMPORT_FEATURES} entités par import.`
}

function extractLabel(properties: unknown): string | undefined {
  if (!properties || typeof properties !== "object" || Array.isArray(properties)) {
    return undefined
  }
  const record = properties as Record<string, unknown>
  for (const key of ["name", "label", "title", "Name", "LABEL", "TITLE"]) {
    const candidate = record[key]
    if (typeof candidate === "string") {
      const trimmed = candidate.trim()
      if (trimmed.length > 0) return trimmed
    }
  }
  return undefined
}

function toImportedTrace(
  rawGeometry: unknown,
  label?: string
): { readonly ok: true; readonly trace: ImportedMapTrace } | { readonly ok: false; readonly reason: string } {
  const result = validateMapGeometry(rawGeometry)
  if (!result.valid) {
    return { ok: false, reason: result.reason }
  }
  const geometryType: MapTraceKind =
    result.geometry.type === "Point" ? "point" : "line"
  const trace: ImportedMapTrace = {
    ...(label ? { label } : {}),
    geometryType,
    geometry: result.geometry,
    centroid: result.centroid,
    bounds: result.bounds,
  }
  return { ok: true, trace }
}

/**
 * Parse and normalise a GeoJSON document (`FeatureCollection`, `Feature`, or
 * bare `Point` / `LineString` / `MultiLineString` geometry).
 */
export function parseGeoJsonImport(input: string): MapImportResult {
  if (isInputTooLarge(input)) {
    return { ok: false, error: INPUT_TOO_LARGE_ERROR }
  }
  const trimmed = input.trim()
  if (!trimmed) {
    return { ok: false, error: "Le contenu GeoJSON est vide." }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch {
    return {
      ok: false,
      error: "JSON invalide : vérifiez la syntaxe du fichier GeoJSON.",
    }
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      ok: false,
      error: "Format GeoJSON invalide : un objet GeoJSON est attendu.",
    }
  }

  const root = parsed as Record<string, unknown>
  const rootType = root.type
  const items: ImportedMapTrace[] = []
  const warnings: string[] = []
  const errors: string[] = []

  const processFeatureOrGeometry = (
    node: unknown,
    contextLabel: string
  ): void => {
    if (!node || typeof node !== "object" || Array.isArray(node)) {
      errors.push(`${contextLabel} : objet GeoJSON invalide.`)
      return
    }
    const obj = node as Record<string, unknown>
    if (obj.type === "Feature") {
      const label = extractLabel(obj.properties)
      if (obj.geometry === null || obj.geometry === undefined) {
        warnings.push(`${contextLabel} ignoré : géométrie absente.`)
        return
      }
      const geom = obj.geometry as Record<string, unknown>
      if (
        typeof geom === "object" &&
        geom !== null &&
        typeof geom.type === "string" &&
        !SUPPORTED_GEOMETRY_TYPES.has(geom.type)
      ) {
        warnings.push(
          `${contextLabel} ignoré : type de géométrie « ${geom.type} » non pris en charge (seuls Point, LineString et MultiLineString sont acceptés).`
        )
        return
      }
      const validated = toImportedTrace(obj.geometry, label)
      if (!validated.ok) {
        errors.push(`${contextLabel} : ${validated.reason}`)
        return
      }
      items.push(validated.trace)
      return
    }

    if (typeof obj.type === "string" && !SUPPORTED_GEOMETRY_TYPES.has(obj.type)) {
      warnings.push(
        `${contextLabel} ignoré : type de géométrie « ${obj.type} » non pris en charge (seuls Point, LineString et MultiLineString sont acceptés).`
      )
      return
    }

    const validated = toImportedTrace(obj)
    if (!validated.ok) {
      errors.push(`${contextLabel} : ${validated.reason}`)
      return
    }
    items.push(validated.trace)
  }

  if (rootType === "FeatureCollection") {
    if (!Array.isArray(root.features)) {
      return {
        ok: false,
        error: "FeatureCollection GeoJSON invalide : tableau « features » manquant.",
      }
    }
    if (root.features.length === 0) {
      return {
        ok: false,
        error: "Le fichier GeoJSON ne contient aucune entité (features).",
      }
    }
    if (root.features.length > MAX_MAP_IMPORT_FEATURES) {
      return { ok: false, error: tooManyFeaturesError() }
    }
    root.features.forEach((feature, idx) => {
      processFeatureOrGeometry(feature, `Entité ${idx + 1}`)
    })
  } else if (rootType === "Feature") {
    processFeatureOrGeometry(root, "Entité")
  } else if (typeof rootType === "string") {
    if (!SUPPORTED_GEOMETRY_TYPES.has(rootType)) {
      return {
        ok: false,
        error: `Type de géométrie GeoJSON non pris en charge : « ${rootType} ». Seuls Point, LineString et MultiLineString sont acceptés.`,
      }
    }
    processFeatureOrGeometry(root, "Géométrie")
  } else {
    return {
      ok: false,
      error: "Format GeoJSON non reconnu : propriété « type » manquante.",
    }
  }

  if (items.length === 0) {
    if (errors.length > 0) {
      return { ok: false, error: errors[0] }
    }
    if (warnings.length > 0) {
      return { ok: false, error: warnings[0] }
    }
    return {
      ok: false,
      error: "Aucune géométrie valide (Point, LineString ou MultiLineString) trouvée.",
    }
  }

  return {
    ok: true,
    format: "geojson",
    items,
    warnings: [...warnings, ...errors],
  }
}

/* -------------------------------------------------------------------------- */
/*  Safe, dependency-free KML XML extractor (no DOMParser, zero XXE risk)      */
/* -------------------------------------------------------------------------- */

function decodeXmlEntities(text: string): string {
  return text.replace(
    /&(amp|lt|gt|quot|apos|#x[0-9a-fA-F]+|#[0-9]+);/g,
    (match, entity: string) => {
      switch (entity) {
        case "amp":
          return "&"
        case "lt":
          return "<"
        case "gt":
          return ">"
        case "quot":
          return '"'
        case "apos":
          return "'"
        default: {
          if (entity.startsWith("#x")) {
            const code = Number.parseInt(entity.slice(2), 16)
            return Number.isFinite(code) && code >= 0 && code <= 0x10ffff
              ? String.fromCodePoint(code)
              : match
          }
          if (entity.startsWith("#")) {
            const code = Number.parseInt(entity.slice(1), 10)
            return Number.isFinite(code) && code >= 0 && code <= 0x10ffff
              ? String.fromCodePoint(code)
              : match
          }
          return match
        }
      }
    }
  )
}

function readXmlText(fragment: string): string {
  const parts: string[] = []
  const cdataRegex = /<!\[CDATA\[([\s\S]*?)\]\]>/g
  let lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = cdataRegex.exec(fragment)) !== null) {
    if (match.index > lastIndex) {
      parts.push(decodeXmlEntities(fragment.slice(lastIndex, match.index)))
    }
    parts.push(match[1])
    lastIndex = cdataRegex.lastIndex
  }
  if (lastIndex < fragment.length) {
    parts.push(decodeXmlEntities(fragment.slice(lastIndex)))
  }
  return parts.join("").trim()
}

function stripXmlComments(xml: string): string {
  // Scan comments instead of stripping them with a single regex: removing a
  // comment can splice surrounding fragments into a fresh `<!--` marker, so
  // repeat until no opener remains. An unclosed comment consumes the rest of
  // the document, matching XML comment semantics and never leaking its body.
  let remaining = xml
  while (remaining.includes("<!--")) {
    let result = ""
    let cursor = 0
    while (cursor < remaining.length) {
      const start = remaining.indexOf("<!--", cursor)
      if (start === -1) {
        result += remaining.slice(cursor)
        break
      }
      result += remaining.slice(cursor, start)
      const end = remaining.indexOf("-->", start + 4)
      if (end === -1) break
      cursor = end + 3
    }
    remaining = result
  }
  return remaining
}

/**
 * Find direct or nested element inner bodies matching a local tag name
 * (ignoring XML namespace prefixes such as `kml:`). Uses a simple tag-depth
 * scanner so nested `<MultiGeometry>` or `<Placemark>` elements never confuse
 * the extractor.
 */
function findElements(xml: string, localTag: string): string[] {
  const results: string[] = []
  const openOrClose = /<\/?(?:[A-Za-z_][\w.-]*:)?([A-Za-z_][\w.-]*)(?:\s[^<>]*)?\/?>/g
  let depth = 0
  let contentStart = -1
  let match: RegExpExecArray | null

  while ((match = openOrClose.exec(xml)) !== null) {
    const token = match[0]
    const name = match[1]
    if (name !== localTag) continue

    const isClose = token.startsWith("</")
    const isSelfClosing = token.endsWith("/>")

    if (isSelfClosing) continue

    if (!isClose) {
      if (depth === 0) {
        contentStart = openOrClose.lastIndex
      }
      depth += 1
    } else if (depth > 0) {
      depth -= 1
      if (depth === 0 && contentStart !== -1) {
        results.push(xml.slice(contentStart, match.index))
        contentStart = -1
      }
    }
  }

  return results
}

/**
 * Remove top-level and nested elements matching a local tag name using the
 * same tag-depth rules as `findElements`, avoiding flat-regex truncation on
 * nested `<Placemark>` or `<MultiGeometry>` blocks.
 */
function stripElements(xml: string, localTag: string): string {
  const openOrClose = /<\/?(?:[A-Za-z_][\w.-]*:)?([A-Za-z_][\w.-]*)(?:\s[^<>]*)?\/?>/g
  let depth = 0
  let cursor = 0
  const kept: string[] = []
  let match: RegExpExecArray | null

  while ((match = openOrClose.exec(xml)) !== null) {
    const token = match[0]
    const name = match[1]
    if (name !== localTag) continue

    const isClose = token.startsWith("</")
    const isSelfClosing = token.endsWith("/>")

    if (isSelfClosing) {
      if (depth === 0) {
        kept.push(xml.slice(cursor, match.index))
        cursor = openOrClose.lastIndex
      }
      continue
    }

    if (!isClose) {
      if (depth === 0) {
        kept.push(xml.slice(cursor, match.index))
      }
      depth += 1
    } else if (depth > 0) {
      depth -= 1
      if (depth === 0) {
        cursor = openOrClose.lastIndex
      }
    }
  }

  if (depth === 0 && cursor < xml.length) {
    kept.push(xml.slice(cursor))
  }

  return kept.join("")
}

function firstTagText(xml: string, localTag: string): string | undefined {
  const elements = findElements(xml, localTag)
  if (elements.length === 0) return undefined
  const text = readXmlText(elements[0])
  return text.length > 0 ? text : undefined
}

function parseKmlCoordinates(raw: string): readonly LngLat[] | null {
  const cleaned = readXmlText(raw)
  if (!cleaned) return null
  const tuples = cleaned.split(/\s+/).filter(Boolean)
  if (tuples.length === 0) return null

  const coords: LngLat[] = []
  for (const tuple of tuples) {
    const parts = tuple.split(",")
    if (parts.length < 2) return null
    const lng = Number(parts[0])
    const lat = Number(parts[1])
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null
    coords.push([lng, lat])
  }
  return coords
}

function detectUnsupportedKmlGeometries(
  fragment: string,
  contextLabel: string,
  warnings: string[]
): void {
  for (const unsupported of ["Polygon", "LinearRing", "Model", "Track"]) {
    // Skip LinearRing when it only sits inside a Polygon (already warned).
    if (unsupported === "LinearRing" && findElements(fragment, "Polygon").length > 0) {
      continue
    }
    const found = findElements(fragment, unsupported)
    if (found.length > 0) {
      warnings.push(
        `${contextLabel} ignoré : élément KML « ${unsupported} » non pris en charge (seuls Point, LineString et MultiGeometry sont acceptés).`
      )
    }
  }
}

function extractGeometriesFromKmlContainer(
  fragment: string,
  label: string | undefined,
  contextLabel: string,
  items: ImportedMapTrace[],
  warnings: string[],
  errors: string[]
): void {
  const multiGeometries = findElements(fragment, "MultiGeometry")
  if (multiGeometries.length > 0) {
    // Process each MultiGeometry while stripping it out before scanning direct siblings.
    for (const mgBody of multiGeometries) {
      const pointBodies = findElements(mgBody, "Point")
      const lineBodies = findElements(mgBody, "LineString")

      for (const pBody of pointBodies) {
        const coordRaw = firstTagText(pBody, "coordinates")
        const coords = coordRaw ? parseKmlCoordinates(coordRaw) : null
        if (!coords || coords.length === 0) {
          errors.push(`${contextLabel} : coordonnées Point KML invalides.`)
          continue
        }
        const validated = toImportedTrace(
          { type: "Point", coordinates: coords[0] },
          label
        )
        if (!validated.ok) errors.push(`${contextLabel} : ${validated.reason}`)
        else items.push(validated.trace)
      }

      if (lineBodies.length === 1) {
        const coordRaw = firstTagText(lineBodies[0], "coordinates")
        const coords = coordRaw ? parseKmlCoordinates(coordRaw) : null
        if (!coords) {
          errors.push(`${contextLabel} : coordonnées LineString KML invalides.`)
        } else {
          const validated = toImportedTrace(
            { type: "LineString", coordinates: coords },
            label
          )
          if (!validated.ok) errors.push(`${contextLabel} : ${validated.reason}`)
          else items.push(validated.trace)
        }
      } else if (lineBodies.length > 1) {
        const lines: (readonly LngLat[])[] = []
        let lineError = false
        for (const lBody of lineBodies) {
          const coordRaw = firstTagText(lBody, "coordinates")
          const coords = coordRaw ? parseKmlCoordinates(coordRaw) : null
          if (!coords) {
            errors.push(`${contextLabel} : coordonnées LineString KML invalides.`)
            lineError = true
            break
          }
          lines.push(coords)
        }
        if (!lineError) {
          const validated = toImportedTrace(
            { type: "MultiLineString", coordinates: lines },
            label
          )
          if (!validated.ok) errors.push(`${contextLabel} : ${validated.reason}`)
          else items.push(validated.trace)
        }
      }

      detectUnsupportedKmlGeometries(mgBody, contextLabel, warnings)
    }
  }

  const remaining =
    multiGeometries.length > 0
      ? stripElements(fragment, "MultiGeometry")
      : fragment

  const pointBodies = findElements(remaining, "Point")
  for (const pBody of pointBodies) {
    const coordRaw = firstTagText(pBody, "coordinates")
    const coords = coordRaw ? parseKmlCoordinates(coordRaw) : null
    if (!coords || coords.length === 0) {
      errors.push(`${contextLabel} : coordonnées Point KML invalides.`)
      continue
    }
    const validated = toImportedTrace(
      { type: "Point", coordinates: coords[0] },
      label
    )
    if (!validated.ok) errors.push(`${contextLabel} : ${validated.reason}`)
    else items.push(validated.trace)
  }

  const lineBodies = findElements(remaining, "LineString")
  for (const lBody of lineBodies) {
    const coordRaw = firstTagText(lBody, "coordinates")
    const coords = coordRaw ? parseKmlCoordinates(coordRaw) : null
    if (!coords) {
      errors.push(`${contextLabel} : coordonnées LineString KML invalides.`)
      continue
    }
    const validated = toImportedTrace(
      { type: "LineString", coordinates: coords },
      label
    )
    if (!validated.ok) errors.push(`${contextLabel} : ${validated.reason}`)
    else items.push(validated.trace)
  }

  detectUnsupportedKmlGeometries(remaining, contextLabel, warnings)
}

/**
 * Parse and normalise a KML document (`Point`, `LineString`, and
 * `MultiGeometry` inside `Placemark` or bare elements) without `DOMParser`.
 * Rejects DTD and ENTITY declarations explicitly for security.
 */
export function parseKmlImport(input: string): MapImportResult {
  if (isInputTooLarge(input)) {
    return { ok: false, error: INPUT_TOO_LARGE_ERROR }
  }
  const trimmed = input.trim()
  if (!trimmed) {
    return { ok: false, error: "Le contenu KML est vide." }
  }

  if (/<!(?:DOCTYPE|ENTITY)\b/i.test(trimmed)) {
    return {
      ok: false,
      error:
        "Fichier KML refusé par sécurité : les déclarations DTD et entités externes ne sont pas autorisées.",
    }
  }

  const withoutComments = stripXmlComments(trimmed)
  if (!/<(?:[A-Za-z_][\w.-]*:)?kml(?:\s|>|\/)/i.test(withoutComments)) {
    return {
      ok: false,
      error: "Format KML non reconnu : élément racine <kml> manquant.",
    }
  }

  const items: ImportedMapTrace[] = []
  const warnings: string[] = []
  const errors: string[] = []

  const placemarks = findElements(withoutComments, "Placemark")
  if (placemarks.length > MAX_MAP_IMPORT_FEATURES) {
    return { ok: false, error: tooManyFeaturesError() }
  }
  if (placemarks.length > 0) {
    placemarks.forEach((placemark, index) => {
      const label = firstTagText(placemark, "name")
      extractGeometriesFromKmlContainer(
        placemark,
        label,
        label ? `Repère « ${label} »` : `Repère ${index + 1}`,
        items,
        warnings,
        errors
      )
    })
  }

  // Also check bare geometries outside any Placemark (depth-tracked strip).
  const withoutPlacemarks = stripElements(withoutComments, "Placemark")
  extractGeometriesFromKmlContainer(
    withoutPlacemarks,
    undefined,
    "Géométrie KML",
    items,
    warnings,
    errors
  )

  if (items.length > MAX_MAP_IMPORT_FEATURES) {
    return { ok: false, error: tooManyFeaturesError() }
  }

  if (items.length === 0) {
    if (errors.length > 0) return { ok: false, error: errors[0] }
    if (warnings.length > 0) return { ok: false, error: warnings[0] }
    return {
      ok: false,
      error:
        "Aucune géométrie KML valide (Point, LineString ou MultiGeometry) trouvée.",
    }
  }

  return {
    ok: true,
    format: "kml",
    items,
    warnings: [...warnings, ...errors],
  }
}

/**
 * Auto-detect and parse GeoJSON or KML input from an optional filename
 * extension and/or content signature.
 */
export function parseMapImport(
  input: string,
  options?: {
    readonly fileName?: string
    readonly format?: "auto" | MapImportFormat
  }
): MapImportResult {
  if (isInputTooLarge(input)) {
    return { ok: false, error: INPUT_TOO_LARGE_ERROR }
  }
  const explicit = options?.format
  if (explicit === "geojson") return parseGeoJsonImport(input)
  if (explicit === "kml") return parseKmlImport(input)

  const fileName = options?.fileName?.toLowerCase() ?? ""
  if (fileName.endsWith(".kml")) return parseKmlImport(input)
  if (fileName.endsWith(".geojson") || fileName.endsWith(".json")) {
    return parseGeoJsonImport(input)
  }

  const trimmed = input.trim()
  if (!trimmed) {
    return {
      ok: false,
      error: "Collez ou sélectionnez un fichier GeoJSON ou KML non vide.",
    }
  }
  if (trimmed.startsWith("<")) return parseKmlImport(input)
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    return parseGeoJsonImport(input)
  }

  return {
    ok: false,
    error:
      "Format non reconnu : seuls les fichiers GeoJSON (.geojson, .json) et KML (.kml) sont pris en charge.",
  }
}
