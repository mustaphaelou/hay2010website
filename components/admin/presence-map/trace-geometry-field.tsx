/**
 * Interactive MapLibre GL JS drawing field for `mapItems.*.geometry` on
 * `projects` (#231, Spec #224 §2, ADR-0014).
 *
 * Replaces the raw JSON coordinate input with visual authoring:
 * - `geometryType === "line"`: click along a street to trace a `LineString`
 *   (or append to the active segment of an imported `MultiLineString`), drag
 *   vertices to refine the corridor, undo the last vertex, or clear.
 * - `geometryType === "point"`: single-click to place the site marker, drag to
 *   refine.
 * - Automatically recomputes and writes derived `centroid.lat` and
 *   `centroid.lng` using `lib/map/geometry.ts`.
 * - Reuses `buildPresenceMapStyle(null)` (offline-safe, zero external
 *   requests, zero glyphs/sprites) and lazy-loads `maplibre-gl` dynamically.
 */
"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useField, useTranslation } from "@payloadcms/ui"
import type { GeoJSONSource, Map as MapLibreMap, Marker } from "maplibre-gl"

import {
  computeCentroid,
  isGeometryMatchingType,
  validateMapGeometry,
  type LngLat,
  type MapTraceGeometry,
  type MapTraceKind,
} from "../../../lib/map/geometry"
import {
  isIgnorableMapTileError,
  loadMapLibreRuntime,
} from "../../../lib/map/maplibre-client"
import { buildPresenceMapStyle, MAP_PALETTE } from "../../../lib/map/style"
import { HQ_COORDINATES } from "../../../lib/site/company"
import {
  adminLanguage,
  createVertexElement,
  defaultCenter,
  deriveSiblingPath,
  fitMapToGeometry,
  formatCoord,
  helpTextStyle,
  metaRowStyle,
  monoReadoutStyle,
  panelStyle,
  roundCoord,
  supportsWebGL,
  type AdminLanguage,
} from "./shared"

const EDITOR_SOURCE_ID = "hay-admin-trace-source"
const EDITOR_LINE_GLOW_ID = "hay-admin-trace-glow"
const EDITOR_LINE_CORE_ID = "hay-admin-trace-core"

interface TraceCopy {
  readonly label: string
  readonly lineInstructions: string
  readonly pointInstructions: string
  readonly draftSecondPoint: string
  readonly undoButton: string
  readonly clearButton: string
  readonly recenterButton: string
  readonly rabatButton: string
  readonly zoomInLabel: string
  readonly zoomOutLabel: string
  readonly segmentLabel: (index: number) => string
  readonly mismatchMessage: (kind: MapTraceKind) => string
  readonly resetForTypeButton: string
  readonly centroidLabel: string
  readonly pointsCount: (count: number) => string
  readonly segmentsCount: (count: number) => string
  readonly emptyGeometry: string
  readonly webglFallback: string
  readonly rawGeoJsonSummary: string
  readonly applyRawButton: string
  readonly rawInvalidError: string
  readonly vertexLabel: (index: number) => string
  readonly pointMarkerLabel: string
  readonly hqRefLabel: string
}

const COPY: Readonly<Record<AdminLanguage, TraceCopy>> = {
  fr: {
    label: "Éditeur cartographique du tracé",
    lineInstructions:
      "Cliquez le long d’une rue ou d’une avenue pour tracer la ligne. Faites glisser les sommets bleus pour ajuster le tracé.",
    pointInstructions:
      "Cliquez une fois sur la carte pour placer le repère du site. Faites glisser le marqueur pour affiner la position.",
    draftSecondPoint:
      "Premier point posé — cliquez un deuxième point sur la carte pour créer le tracé linéaire.",
    undoButton: "Annuler le dernier point",
    clearButton: "Effacer le tracé",
    recenterButton: "Recentrer",
    rabatButton: "Rabat",
    zoomInLabel: "Zoomer",
    zoomOutLabel: "Dézoomer",
    segmentLabel: (index) => `Segment ${index + 1}`,
    mismatchMessage: (kind) =>
      kind === "point"
        ? "Le type sélectionné est « Point », mais la géométrie actuelle est une ligne."
        : "Le type sélectionné est « Tracé linéaire », mais la géométrie actuelle est un point.",
    resetForTypeButton: "Réinitialiser pour ce type",
    centroidLabel: "Centroïde",
    pointsCount: (count) => (count <= 1 ? `${count} point` : `${count} points`),
    segmentsCount: (count) =>
      count <= 1 ? `${count} segment` : `${count} segments`,
    emptyGeometry: "Aucun tracé défini",
    webglFallback:
      "Aperçu cartographique indisponible (WebGL désactivé). Utilisez l’éditeur GeoJSON brut ci-dessous ou l’import GeoJSON / KML.",
    rawGeoJsonSummary: "Voir / modifier le GeoJSON brut (avancé)",
    applyRawButton: "Appliquer le GeoJSON",
    rawInvalidError: "JSON GeoJSON invalide.",
    vertexLabel: (index) => `Sommet ${index + 1} — déplaçable`,
    pointMarkerLabel: "Position du site — déplaçable",
    hqRefLabel: "Repère : Siège social HAY2010 (Rabat)",
  },
  en: {
    label: "Interactive trace map editor",
    lineInstructions:
      "Click along a road to trace the line. Drag blue vertices to refine the corridor.",
    pointInstructions:
      "Click once on the map to place the site marker. Drag the marker to refine its position.",
    draftSecondPoint:
      "First vertex placed — click a second point on the map to create the line trace.",
    undoButton: "Undo last point",
    clearButton: "Clear trace",
    recenterButton: "Recenter",
    rabatButton: "Rabat",
    zoomInLabel: "Zoom in",
    zoomOutLabel: "Zoom out",
    segmentLabel: (index) => `Segment ${index + 1}`,
    mismatchMessage: (kind) =>
      kind === "point"
        ? "Selected type is “Point”, but the current geometry is a line."
        : "Selected type is “Line”, but the current geometry is a point.",
    resetForTypeButton: "Reset for this type",
    centroidLabel: "Centroid",
    pointsCount: (count) => (count <= 1 ? `${count} vertex` : `${count} vertices`),
    segmentsCount: (count) =>
      count <= 1 ? `${count} segment` : `${count} segments`,
    emptyGeometry: "No geometry set",
    webglFallback:
      "Map preview unavailable (WebGL disabled). Use the raw GeoJSON editor below or the GeoJSON / KML importer.",
    rawGeoJsonSummary: "View / edit raw GeoJSON (advanced)",
    applyRawButton: "Apply GeoJSON",
    rawInvalidError: "Invalid GeoJSON syntax.",
    vertexLabel: (index) => `Vertex ${index + 1} — draggable`,
    pointMarkerLabel: "Site position — draggable",
    hqRefLabel: "Reference: HAY2010 headquarters (Rabat)",
  },
}

interface TraceGeometryFieldProps {
  readonly path: string
  readonly readOnly?: boolean
  readonly pmtilesUrl?: string | null
  readonly field?: {
    readonly label?: unknown
    readonly required?: boolean
  }
}

function toFeatureCollection(
  geometry: MapTraceGeometry | null
): GeoJSON.FeatureCollection<GeoJSON.LineString | GeoJSON.MultiLineString> {
  if (!geometry || geometry.type === "Point") {
    return { type: "FeatureCollection", features: [] }
  }
  if (geometry.type === "LineString") {
    return {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: {},
          geometry: {
            type: "LineString",
            coordinates: geometry.coordinates.map(([lng, lat]) => [lng, lat]),
          },
        },
      ],
    }
  }
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {},
        geometry: {
          type: "MultiLineString",
          coordinates: geometry.coordinates.map((segment) =>
            segment.map(([lng, lat]) => [lng, lat])
          ),
        },
      },
    ],
  }
}

function countVertices(geometry: MapTraceGeometry | null): number {
  if (!geometry) return 0
  if (geometry.type === "Point") return 1
  if (geometry.type === "LineString") return geometry.coordinates.length
  return geometry.coordinates.reduce((sum, seg) => sum + seg.length, 0)
}

export function TraceGeometryField({
  path,
  readOnly: readOnlyProp,
  pmtilesUrl = null,
}: TraceGeometryFieldProps) {
  const { i18n } = useTranslation()
  const language = adminLanguage(i18n?.language)
  const copy = COPY[language]

  const geometryTypePath = deriveSiblingPath(path, "geometryType")
  const centroidLatPath = deriveSiblingPath(path, "centroid.lat")
  const centroidLngPath = deriveSiblingPath(path, "centroid.lng")

  const {
    value: rawGeometry,
    setValue: setGeometry,
    readOnly: fieldReadOnly,
    showError,
    errorMessage,
  } = useField<unknown>({ path })
  const { value: rawType } = useField<MapTraceKind | undefined>({
    path: geometryTypePath,
  })
  const { value: centroidLat, setValue: setCentroidLat } = useField<
    number | null | undefined
  >({ path: centroidLatPath })
  const { value: centroidLng, setValue: setCentroidLng } = useField<
    number | null | undefined
  >({ path: centroidLngPath })

  const readOnly = Boolean(readOnlyProp || fieldReadOnly)
  const geometryType: MapTraceKind = rawType === "point" ? "point" : "line"

  const parsedValidation = useMemo(() => {
    if (rawGeometry === null || rawGeometry === undefined || rawGeometry === "") {
      return null
    }
    return validateMapGeometry(rawGeometry)
  }, [rawGeometry])

  const geometry: MapTraceGeometry | null =
    parsedValidation && parsedValidation.valid ? parsedValidation.geometry : null
  const hasTypeMismatch = Boolean(
    geometry && !isGeometryMatchingType(geometry, geometryType)
  )

  const [draftFirstVertex, setDraftFirstVertex] = useState<LngLat | null>(null)
  const [activeSegmentIndex, setActiveSegmentIndex] = useState(0)
  const [rawInput, setRawInput] = useState("")
  const [rawError, setRawError] = useState<string | null>(null)
  const [mapReady, setMapReady] = useState(false)
  const [webglUnavailable, setWebglUnavailable] = useState(false)

  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const markerCtorRef = useRef<typeof Marker | null>(null)
  const vertexMarkersRef = useRef<Marker[]>([])
  const hqMarkerRef = useRef<Marker | null>(null)

  const latestRef = useRef({
    geometry,
    geometryType,
    draftFirstVertex,
    activeSegmentIndex,
    readOnly,
    hasTypeMismatch,
  })
  useEffect(() => {
    latestRef.current = {
      geometry,
      geometryType,
      draftFirstVertex,
      activeSegmentIndex,
      readOnly,
      hasTypeMismatch,
    }
  }, [
    geometry,
    geometryType,
    draftFirstVertex,
    activeSegmentIndex,
    readOnly,
    hasTypeMismatch,
  ])

  const safeSegmentIndex =
    geometry?.type === "MultiLineString"
      ? Math.min(activeSegmentIndex, Math.max(0, geometry.coordinates.length - 1))
      : 0

  const commitGeometry = useCallback(
    (next: MapTraceGeometry | null) => {
      if (!next) {
        setGeometry(null)
        setCentroidLat(null)
        setCentroidLng(null)
        setDraftFirstVertex(null)
        return
      }
      const centroid = computeCentroid(next)
      setGeometry(next)
      setCentroidLat(centroid.lat)
      setCentroidLng(centroid.lng)
      setDraftFirstVertex(null)
      setRawError(null)
    },
    [setGeometry, setCentroidLat, setCentroidLng]
  )

  const commitGeometryRef = useRef(commitGeometry)
  useEffect(() => {
    commitGeometryRef.current = commitGeometry
  }, [commitGeometry])

  useEffect(() => {
    if (geometry) {
      // Keep collapsible raw GeoJSON readout synced with latest visual edits.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs controlled textarea with Payload form state
      setRawInput(JSON.stringify(geometry, null, 2))
    } else {
      setRawInput("")
    }
  }, [geometry])

  // Clear pending single-vertex draft when switching to point mode or once a geometry arrives.
  useEffect(() => {
    if (geometryType === "point" || geometry) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- resets transient draft vertex when persisted geometry takes over
      setDraftFirstVertex(null)
    }
  }, [geometryType, geometry])

  // Mount MapLibre GL JS lazily (SSR-safe, offline fallback style only).
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    if (!supportsWebGL()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- detects browser WebGL capability once on mount
      setWebglUnavailable(true)
      return
    }

    let cancelled = false
    let mapInstance: MapLibreMap | null = null
    let hqMarker: Marker | null = null

    const init = async () => {
      try {
        const maplibre = await loadMapLibreRuntime(pmtilesUrl)
        if (cancelled || !containerRef.current) return

        markerCtorRef.current = maplibre.Marker

        mapInstance = new maplibre.Map({
          container: containerRef.current,
          style: buildPresenceMapStyle(pmtilesUrl),
          center: defaultCenter(),
          zoom: 13.5,
          attributionControl: false,
          dragRotate: false,
          pitchWithRotate: false,
        })
        mapRef.current = mapInstance

        mapInstance.on("error", (event) => {
          if (!isIgnorableMapTileError(event)) {
            console.error("[hay-trace-editor] MapLibre error:", event)
          }
        })

        const hqEl = createVertexElement(copy.hqRefLabel, "hq")
        hqEl.tabIndex = -1
        hqEl.setAttribute("aria-hidden", "true")
        hqMarker = new maplibre.Marker({
          element: hqEl,
          draggable: false,
          anchor: "center",
        })
          .setLngLat([HQ_COORDINATES.lng, HQ_COORDINATES.lat])
          .addTo(mapInstance)
        hqMarkerRef.current = hqMarker

        mapInstance.on("load", () => {
          if (cancelled || !mapInstance) return

          mapInstance.addSource(EDITOR_SOURCE_ID, {
            type: "geojson",
            data: toFeatureCollection(latestRef.current.geometry),
          })

          mapInstance.addLayer({
            id: EDITOR_LINE_GLOW_ID,
            type: "line",
            source: EDITOR_SOURCE_ID,
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
              "line-color": MAP_PALETTE.electric,
              "line-opacity": 0.25,
              "line-width": 10,
            },
          })

          mapInstance.addLayer({
            id: EDITOR_LINE_CORE_ID,
            type: "line",
            source: EDITOR_SOURCE_ID,
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
              "line-color": MAP_PALETTE.electric,
              "line-width": 3.5,
            },
          })

          if (latestRef.current.geometry) {
            fitMapToGeometry(mapInstance, latestRef.current.geometry)
          }

          setMapReady(true)
        })

        mapInstance.on("click", (event) => {
          const current = latestRef.current
          if (current.readOnly || current.hasTypeMismatch) return
          const coord: LngLat = [
            roundCoord(event.lngLat.lng),
            roundCoord(event.lngLat.lat),
          ]

          if (current.geometryType === "point") {
            commitGeometryRef.current({ type: "Point", coordinates: coord })
            return
          }

          if (!current.geometry) {
            if (!current.draftFirstVertex) {
              setDraftFirstVertex(coord)
            } else {
              commitGeometryRef.current({
                type: "LineString",
                coordinates: [current.draftFirstVertex, coord],
              })
            }
            return
          }

          if (current.geometry.type === "LineString") {
            commitGeometryRef.current({
              type: "LineString",
              coordinates: [...current.geometry.coordinates, coord],
            })
            return
          }

          if (current.geometry.type === "MultiLineString") {
            const idx = Math.min(
              current.activeSegmentIndex,
              Math.max(0, current.geometry.coordinates.length - 1)
            )
            const nextSegments = current.geometry.coordinates.map((seg, i) =>
              i === idx ? [...seg, coord] : seg
            )
            commitGeometryRef.current({
              type: "MultiLineString",
              coordinates: nextSegments,
            })
          }
        })
      } catch {
        if (!cancelled) setWebglUnavailable(true)
      }
    }

    void init()

    return () => {
      cancelled = true
      vertexMarkersRef.current.forEach((marker) => marker.remove())
      vertexMarkersRef.current = []
      hqMarker?.remove()
      hqMarkerRef.current = null
      mapInstance?.remove()
      mapRef.current = null
      markerCtorRef.current = null
      setMapReady(false)
    }
    // Mount once; geometry/markers sync through the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Sync line source and draggable vertex markers whenever state changes.
  useEffect(() => {
    const map = mapRef.current
    const MarkerCtor = markerCtorRef.current
    if (!map || !mapReady || !MarkerCtor) return

    const source = map.getSource(EDITOR_SOURCE_ID) as GeoJSONSource | undefined
    if (source) {
      source.setData(toFeatureCollection(geometry))
    }

    vertexMarkersRef.current.forEach((marker) => marker.remove())
    vertexMarkersRef.current = []

    const addDraggableMarker = (
      coord: LngLat,
      ariaLabel: string,
      kind: "active" | "draft",
      onDragEnd: (nextCoord: LngLat) => void
    ) => {
      const el = createVertexElement(ariaLabel, kind)
      const marker = new MarkerCtor({
        element: el,
        draggable: !readOnly && !hasTypeMismatch,
        anchor: "center",
      })
        .setLngLat([coord[0], coord[1]])
        .addTo(map)
      marker.on("dragend", () => {
        const pos = marker.getLngLat()
        onDragEnd([roundCoord(pos.lng), roundCoord(pos.lat)])
      })
      vertexMarkersRef.current.push(marker)
    }

    if (!geometry && draftFirstVertex) {
      addDraggableMarker(
        draftFirstVertex,
        copy.vertexLabel(0),
        "draft",
        (nextCoord) => setDraftFirstVertex(nextCoord)
      )
      return
    }

    if (!geometry || hasTypeMismatch) return

    if (geometry.type === "Point") {
      addDraggableMarker(
        geometry.coordinates,
        copy.pointMarkerLabel,
        "active",
        (nextCoord) => commitGeometry({ type: "Point", coordinates: nextCoord })
      )
      return
    }

    if (geometry.type === "LineString") {
      geometry.coordinates.forEach((coord, index) => {
        addDraggableMarker(
          coord,
          copy.vertexLabel(index),
          "active",
          (nextCoord) => {
            const nextCoords = geometry.coordinates.map((item, i) =>
              i === index ? nextCoord : item
            )
            commitGeometry({ type: "LineString", coordinates: nextCoords })
          }
        )
      })
      return
    }

    const activeSegment = geometry.coordinates[safeSegmentIndex] ?? []
    activeSegment.forEach((coord, index) => {
      addDraggableMarker(
        coord,
        copy.vertexLabel(index),
        "active",
        (nextCoord) => {
          const nextSegments = geometry.coordinates.map((seg, sIdx) =>
            sIdx === safeSegmentIndex
              ? seg.map((item, pIdx) => (pIdx === index ? nextCoord : item))
              : seg
          )
          commitGeometry({ type: "MultiLineString", coordinates: nextSegments })
        }
      )
    })
  }, [
    mapReady,
    geometry,
    draftFirstVertex,
    readOnly,
    hasTypeMismatch,
    safeSegmentIndex,
    commitGeometry,
    copy,
  ])

  const handleUndoVertex = () => {
    if (readOnly) return
    if (!geometry) {
      setDraftFirstVertex(null)
      return
    }
    if (geometry.type === "LineString") {
      if (geometry.coordinates.length <= 2) {
        const remaining = geometry.coordinates[0]
        setGeometry(null)
        setCentroidLat(null)
        setCentroidLng(null)
        setDraftFirstVertex(remaining)
      } else {
        commitGeometry({
          type: "LineString",
          coordinates: geometry.coordinates.slice(0, -1),
        })
      }
      return
    }
    if (geometry.type === "MultiLineString") {
      const seg = geometry.coordinates[safeSegmentIndex]
      if (!seg || seg.length <= 2) {
        if (geometry.coordinates.length <= 1) {
          commitGeometry(null)
        } else {
          const nextSegments = geometry.coordinates.filter(
            (_, idx) => idx !== safeSegmentIndex
          )
          setActiveSegmentIndex(Math.max(0, safeSegmentIndex - 1))
          commitGeometry({
            type: "MultiLineString",
            coordinates: nextSegments,
          })
        }
        return
      }
      const nextSegments = geometry.coordinates.map((s, idx) =>
        idx === safeSegmentIndex ? s.slice(0, -1) : s
      )
      commitGeometry({
        type: "MultiLineString",
        coordinates: nextSegments,
      })
    }
  }

  const handleApplyRaw = () => {
    setRawError(null)
    const trimmed = rawInput.trim()
    if (!trimmed) {
      commitGeometry(null)
      return
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(trimmed)
    } catch {
      setRawError(copy.rawInvalidError)
      return
    }
    const validation = validateMapGeometry(parsed)
    if (!validation.valid) {
      setRawError(validation.reason)
      return
    }
    if (!isGeometryMatchingType(validation.geometry, geometryType)) {
      setRawError(copy.mismatchMessage(geometryType))
      return
    }
    commitGeometry(validation.geometry)
    if (mapRef.current) {
      fitMapToGeometry(mapRef.current, validation.geometry)
    }
  }

  const vertexCount = countVertices(geometry)
  const canUndo =
    !readOnly &&
    geometryType === "line" &&
    (Boolean(draftFirstVertex) ||
      geometry?.type === "LineString" ||
      geometry?.type === "MultiLineString")

  return (
    <div
      data-hay-trace-editor
      data-language={language}
      data-geometry-type={geometryType}
      className="hay-map-editor"
      style={panelStyle}
    >
      <div className="hay-map-editor__header">
        <div>
          <strong className="hay-map-editor__title">{copy.label}</strong>
          <p style={helpTextStyle}>
            {geometryType === "point"
              ? copy.pointInstructions
              : copy.lineInstructions}
          </p>
        </div>
        <span className="hay-map-editor__badge">
          {geometry
            ? geometry.type === "MultiLineString"
              ? `${copy.segmentsCount(geometry.coordinates.length)} · ${copy.pointsCount(vertexCount)}`
              : `${geometry.type} · ${copy.pointsCount(vertexCount)}`
            : draftFirstVertex
              ? copy.pointsCount(1)
              : copy.emptyGeometry}
        </span>
      </div>

      {hasTypeMismatch ? (
        <div
          role="alert"
          className="hay-map-editor__notice hay-map-editor__notice--warning"
        >
          <p className="hay-map-editor__notice-body">
            {copy.mismatchMessage(geometryType)}
          </p>
          {!readOnly ? (
            <button
              type="button"
              onClick={() => commitGeometry(null)}
              className="hay-map-editor__btn"
            >
              {copy.resetForTypeButton}
            </button>
          ) : null}
        </div>
      ) : null}

      {geometry?.type === "MultiLineString" && geometry.coordinates.length > 1 ? (
        <div className="hay-map-editor__segments" role="group">
          {geometry.coordinates.map((_, idx) => (
            <button
              key={`seg-${idx}`}
              type="button"
              aria-pressed={idx === safeSegmentIndex}
              onClick={() => setActiveSegmentIndex(idx)}
              className={
                idx === safeSegmentIndex
                  ? "hay-map-editor__btn hay-map-editor__btn--primary"
                  : "hay-map-editor__btn"
              }
            >
              {copy.segmentLabel(idx)}
            </button>
          ))}
        </div>
      ) : null}

      <div className="hay-map-editor__toolbar">
        <div className="hay-map-editor__actions">
          <button
            type="button"
            disabled={!mapReady}
            aria-label={copy.zoomInLabel}
            onClick={() => mapRef.current?.zoomIn({ duration: 0 })}
            className="hay-map-editor__btn hay-map-editor__btn--square"
          >
            +
          </button>
          <button
            type="button"
            disabled={!mapReady}
            aria-label={copy.zoomOutLabel}
            onClick={() => mapRef.current?.zoomOut({ duration: 0 })}
            className="hay-map-editor__btn hay-map-editor__btn--square"
          >
            −
          </button>
          <button
            type="button"
            disabled={!mapReady}
            onClick={() => mapRef.current && fitMapToGeometry(mapRef.current, geometry)}
            className="hay-map-editor__btn"
          >
            {copy.recenterButton}
          </button>
          <button
            type="button"
            disabled={!mapReady}
            onClick={() =>
              mapRef.current?.easeTo({
                center: defaultCenter(),
                zoom: 13.5,
                duration: 0,
              })
            }
            className="hay-map-editor__btn"
          >
            {copy.rabatButton}
          </button>
        </div>

        <div className="hay-map-editor__actions">
          {geometryType === "line" ? (
            <button
              type="button"
              disabled={!canUndo}
              onClick={handleUndoVertex}
              className="hay-map-editor__btn"
            >
              {copy.undoButton}
            </button>
          ) : null}
          <button
            type="button"
            disabled={readOnly || (!geometry && !draftFirstVertex)}
            onClick={() => commitGeometry(null)}
            className="hay-map-editor__btn"
          >
            {copy.clearButton}
          </button>
        </div>
      </div>

      {draftFirstVertex && !geometry ? (
        <p
          role="status"
          className="hay-map-editor__notice hay-map-editor__notice--info"
        >
          {copy.draftSecondPoint}
        </p>
      ) : null}

      {webglUnavailable ? (
        <div
          role="note"
          data-hay-trace-editor-fallback
          className="hay-map-editor__fallback"
        >
          {copy.webglFallback}
        </div>
      ) : (
        <div
          ref={containerRef}
          className="hay-map-editor__canvas hay-map-editor__canvas--draw"
          aria-label={copy.label}
        />
      )}

      <div style={metaRowStyle}>
        <span style={monoReadoutStyle}>
          {copy.centroidLabel} : {formatCoord(centroidLat)},{" "}
          {formatCoord(centroidLng)}
        </span>
        <span className="hay-map-editor__attribution">
          {pmtilesUrl
            ? "© OpenStreetMap"
            : "© OpenStreetMap (fond local hors ligne)"}
        </span>
      </div>

      {showError && errorMessage ? (
        <div
          role="alert"
          className="hay-map-editor__notice hay-map-editor__notice--error"
        >
          {errorMessage}
        </div>
      ) : null}

      <details className="hay-map-editor__details hay-map-editor__details--nested">
        <summary className="hay-map-editor__summary-subtle">
          {copy.rawGeoJsonSummary}
        </summary>
        <div className="hay-map-editor__importer-body">
          <textarea
            value={rawInput}
            disabled={readOnly}
            onChange={(event) => setRawInput(event.target.value)}
            rows={5}
            className="hay-map-editor__textarea"
            aria-label={copy.rawGeoJsonSummary}
          />
          <div className="hay-map-editor__actions">
            <button
              type="button"
              disabled={readOnly}
              onClick={handleApplyRaw}
              className="hay-map-editor__btn"
            >
              {copy.applyRawButton}
            </button>
          </div>
          {rawError ? (
            <div
              role="alert"
              className="hay-map-editor__notice hay-map-editor__notice--error"
            >
              {rawError}
            </div>
          ) : null}
        </div>
      </details>
    </div>
  )
}
