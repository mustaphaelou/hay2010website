/**
 * Visual click-to-pin MapLibre field for `hqCoordinates` on the `contact`
 * global (#231, Spec #224 §2, ADR-0014).
 *
 * Seeded with the code-owned Hay Er-Riad, Rabat fallback (`HQ_COORDINATES`).
 * Clicking the map or dragging the `#171a20` ink pin updates
 * `hqCoordinates.lat` / `hqCoordinates.lng`; « Réinitialiser par défaut »
 * clears both fields back to the code-owned fallback.
 */
"use client"

import { useEffect, useRef, useState } from "react"
import { useField, useTranslation } from "@payloadcms/ui"
import type { Map as MapLibreMap, Marker } from "maplibre-gl"

import {
  isIgnorableMapTileError,
  loadMapLibreRuntime,
} from "../../../lib/map/maplibre-client"
import { buildPresenceMapStyle } from "../../../lib/map/style"
import { HQ_COORDINATES } from "../../../lib/site/company"
import {
  adminLanguage,
  createVertexElement,
  formatCoord,
  helpTextStyle,
  isFiniteCoord,
  isValidHqCoords,
  metaRowStyle,
  monoReadoutStyle,
  panelStyle,
  roundCoord,
  supportsWebGL,
  type AdminLanguage,
} from "./shared"

interface HqCopy {
  readonly title: string
  readonly instructions: string
  readonly statusDefault: string
  readonly statusCustom: string
  readonly statusPartial: string
  readonly resetButton: string
  readonly recenterButton: string
  readonly zoomInLabel: string
  readonly zoomOutLabel: string
  readonly webglFallback: string
  readonly pinLabel: string
  readonly latitudeLabel: string
  readonly longitudeLabel: string
}

const COPY: Readonly<Record<AdminLanguage, HqCopy>> = {
  fr: {
    title: "Sélecteur visuel du siège social",
    instructions:
      "Cliquez sur la carte ou faites glisser le repère « H » pour ajuster la position du siège social (Rabat — Hay Er-Riad). Aucun déploiement n’est nécessaire.",
    statusDefault: "Position par défaut (Hay Er-Riad, Rabat)",
    statusCustom: "Position personnalisée",
    statusPartial:
      "Coordonnées incomplètes : cliquez sur la carte ou réinitialisez par défaut.",
    resetButton: "Réinitialiser par défaut",
    recenterButton: "Recentrer",
    zoomInLabel: "Zoomer",
    zoomOutLabel: "Dézoomer",
    webglFallback:
      "Aperçu cartographique indisponible dans ce navigateur (WebGL désactivé). Vous pouvez ajuster latitude et longitude ci-dessous ou réinitialiser par défaut.",
    pinLabel: "Siège social HAY2010 — déplaçable",
    latitudeLabel: "Lat.",
    longitudeLabel: "Lng.",
  },
  en: {
    title: "Headquarters visual pin picker",
    instructions:
      "Click the map or drag the “H” pin to adjust the headquarters location (Rabat — Hay Er-Riad). No deployment is required.",
    statusDefault: "Default position (Hay Er-Riad, Rabat)",
    statusCustom: "Custom position",
    statusPartial:
      "Incomplete coordinates: click the map or reset to default.",
    resetButton: "Reset to default",
    recenterButton: "Recenter",
    zoomInLabel: "Zoom in",
    zoomOutLabel: "Zoom out",
    webglFallback:
      "Map preview unavailable in this browser (WebGL disabled). Adjust latitude and longitude below or reset to default.",
    pinLabel: "HAY2010 headquarters — draggable",
    latitudeLabel: "Lat.",
    longitudeLabel: "Lng.",
  },
}

export function HqCoordinatesField({
  pmtilesUrl = null,
}: {
  readonly pmtilesUrl?: string | null
}) {
  const { i18n } = useTranslation()
  const language = adminLanguage(i18n?.language)
  const copy = COPY[language]

  const {
    value: latValue,
    setValue: setLat,
    readOnly: latReadOnly,
  } = useField<number | null | undefined>({ path: "hqCoordinates.lat" })
  const {
    value: lngValue,
    setValue: setLng,
    readOnly: lngReadOnly,
  } = useField<number | null | undefined>({ path: "hqCoordinates.lng" })

  const readOnly = Boolean(latReadOnly || lngReadOnly)
  const overrideCoords = isValidHqCoords(latValue, lngValue)
  const isDefault =
    (latValue === null || latValue === undefined) &&
    (lngValue === null || lngValue === undefined)
  const isPartial =
    !isDefault &&
    (!isFiniteCoord(latValue) ||
      !isFiniteCoord(lngValue) ||
      overrideCoords === null)

  const activeCoords = overrideCoords ?? HQ_COORDINATES

  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const markerRef = useRef<Marker | null>(null)
  const readOnlyRef = useRef(readOnly)
  const setLatRef = useRef(setLat)
  const setLngRef = useRef(setLng)
  const [mapReady, setMapReady] = useState(false)
  const [webglUnavailable, setWebglUnavailable] = useState(false)

  useEffect(() => {
    readOnlyRef.current = readOnly
    setLatRef.current = setLat
    setLngRef.current = setLng
  }, [readOnly, setLat, setLng])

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
    let markerInstance: Marker | null = null

    const init = async () => {
      try {
        const maplibre = await loadMapLibreRuntime(pmtilesUrl)
        if (cancelled || !containerRef.current) return

        mapInstance = new maplibre.Map({
          container: containerRef.current,
          style: buildPresenceMapStyle(pmtilesUrl),
          center: [activeCoords.lng, activeCoords.lat],
          zoom: 14.5,
          attributionControl: false,
          dragRotate: false,
          pitchWithRotate: false,
        })
        mapRef.current = mapInstance

        mapInstance.on("error", (event) => {
          if (!isIgnorableMapTileError(event)) {
            console.error("[hay-hq-editor] MapLibre error:", event)
          }
        })

        const pinEl = createVertexElement(copy.pinLabel, "hq")
        markerInstance = new maplibre.Marker({
          element: pinEl,
          draggable: !readOnlyRef.current,
          anchor: "center",
        })
          .setLngLat([activeCoords.lng, activeCoords.lat])
          .addTo(mapInstance)
        markerRef.current = markerInstance

        markerInstance.on("dragend", () => {
          if (readOnlyRef.current || !markerInstance) return
          const pos = markerInstance.getLngLat()
          setLatRef.current(roundCoord(pos.lat))
          setLngRef.current(roundCoord(pos.lng))
        })

        mapInstance.on("click", (event) => {
          if (readOnlyRef.current) return
          const nextLat = roundCoord(event.lngLat.lat)
          const nextLng = roundCoord(event.lngLat.lng)
          markerInstance?.setLngLat([nextLng, nextLat])
          setLatRef.current(nextLat)
          setLngRef.current(nextLng)
        })

        mapInstance.on("load", () => {
          if (!cancelled) setMapReady(true)
        })
      } catch {
        if (!cancelled) setWebglUnavailable(true)
      }
    }

    void init()

    return () => {
      cancelled = true
      markerInstance?.remove()
      markerRef.current = null
      mapInstance?.remove()
      mapRef.current = null
      setMapReady(false)
    }
    // Mount once; coordinate changes sync through the dedicated effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const marker = markerRef.current
    if (!marker) return
    marker.setLngLat([activeCoords.lng, activeCoords.lat])
    marker.setDraggable(!readOnly)
  }, [activeCoords.lat, activeCoords.lng, readOnly])

  const handleReset = () => {
    setLat(null)
    setLng(null)
    markerRef.current?.setLngLat([HQ_COORDINATES.lng, HQ_COORDINATES.lat])
    mapRef.current?.easeTo({
      center: [HQ_COORDINATES.lng, HQ_COORDINATES.lat],
      zoom: 14.5,
      duration: 0,
    })
  }

  const handleRecenter = () => {
    mapRef.current?.easeTo({
      center: [activeCoords.lng, activeCoords.lat],
      zoom: 14.5,
      duration: 0,
    })
  }

  return (
    <section
      data-hay-hq-editor
      data-language={language}
      data-mode={isDefault ? "default" : isPartial ? "partial" : "custom"}
      aria-labelledby="hay-hq-editor-title"
      className="hay-map-editor"
      style={panelStyle}
    >
      <div className="hay-map-editor__header">
        <div>
          <strong id="hay-hq-editor-title" className="hay-map-editor__title">
            {copy.title}
          </strong>
          <p style={helpTextStyle}>{copy.instructions}</p>
        </div>
        <span
          className={
            isDefault
              ? "hay-map-editor__badge"
              : isPartial
                ? "hay-map-editor__badge hay-map-editor__badge--warning"
                : "hay-map-editor__badge hay-map-editor__badge--accent"
          }
        >
          {isDefault
            ? copy.statusDefault
            : isPartial
              ? copy.statusPartial
              : copy.statusCustom}
        </span>
      </div>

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
            onClick={handleRecenter}
            className="hay-map-editor__btn"
          >
            {copy.recenterButton}
          </button>
        </div>
        <button
          type="button"
          disabled={readOnly || isDefault}
          onClick={handleReset}
          className="hay-map-editor__btn"
        >
          {copy.resetButton}
        </button>
      </div>

      {webglUnavailable ? (
        <div
          role="note"
          data-hay-hq-editor-fallback
          className="hay-map-editor__fallback"
        >
          {copy.webglFallback}
        </div>
      ) : (
        <div
          ref={containerRef}
          className="hay-map-editor__canvas"
          aria-label={copy.title}
        />
      )}

      <div style={metaRowStyle}>
        <span style={monoReadoutStyle}>
          {copy.latitudeLabel} {formatCoord(activeCoords.lat)} ·{" "}
          {copy.longitudeLabel} {formatCoord(activeCoords.lng)}
        </span>
        <span className="hay-map-editor__attribution">
          {pmtilesUrl
            ? "© OpenStreetMap"
            : "© OpenStreetMap (fond local hors ligne)"}
        </span>
      </div>
    </section>
  )
}
