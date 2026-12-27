/**
 * Shared helpers and inline styles for the Carte de présence Payload admin
 * editors (ADR-0014, Spec #224 / #231).
 *
 * The Payload back office never loads the public site's Tailwind stylesheet,
 * so styles use Payload theme CSS variables plus the monochrome HAY2010 map
 * tokens (`#171a20` ink, `#3e6ae1` electric blue) from ADR-0009.
 */
import type { CSSProperties } from "react"
import type { Map as MapLibreMap } from "maplibre-gl"

import {
  computeBounds,
  type MapCoordinates,
  type MapTraceGeometry,
} from "../../../lib/map/geometry"
import { HQ_COORDINATES } from "../../../lib/site/company"

export type AdminLanguage = "fr" | "en"

export function adminLanguage(language: string | undefined): AdminLanguage {
  return language === "en" ? "en" : "fr"
}

export const MAP_COORD_PRECISION = 1_000_000

export function roundCoord(value: number): number {
  const rounded = Math.round(value * MAP_COORD_PRECISION) / MAP_COORD_PRECISION
  return rounded === 0 ? 0 : rounded
}

export function formatCoord(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—"
  return value.toFixed(6)
}

export function isFiniteCoord(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value)
}

export function deriveSiblingPath(path: string, siblingName: string): string {
  const lastDot = path.lastIndexOf(".")
  if (lastDot === -1) return siblingName
  return `${path.slice(0, lastDot + 1)}${siblingName}`
}

export function supportsWebGL(): boolean {
  if (typeof document === "undefined") return false
  try {
    const canvas = document.createElement("canvas")
    return Boolean(
      canvas.getContext("webgl2") ||
        canvas.getContext("webgl") ||
        canvas.getContext("experimental-webgl")
    )
  } catch {
    return false
  }
}

export function defaultCenter(): [number, number] {
  return [HQ_COORDINATES.lng, HQ_COORDINATES.lat]
}

export function isValidHqCoords(
  lat: unknown,
  lng: unknown
): { readonly lng: number; readonly lat: number } | null {
  if (!isFiniteCoord(lat) || !isFiniteCoord(lng)) return null
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null
  return { lat, lng }
}

export function fitMapToGeometry(
  map: MapLibreMap,
  geometry: MapTraceGeometry | null,
  fallbackCenter: MapCoordinates = HQ_COORDINATES
): void {
  if (!geometry) {
    map.easeTo({
      center: [fallbackCenter.lng, fallbackCenter.lat],
      zoom: 13.5,
      duration: 0,
    })
    return
  }

  if (geometry.type === "Point") {
    map.easeTo({
      center: [geometry.coordinates[0], geometry.coordinates[1]],
      zoom: 15,
      duration: 0,
    })
    return
  }

  const bounds = computeBounds([geometry])
  if (!bounds) return
  const [[minLng, minLat], [maxLng, maxLat]] = bounds
  if (minLng === maxLng && minLat === maxLat) {
    map.easeTo({ center: [minLng, minLat], zoom: 15, duration: 0 })
    return
  }

  map.fitBounds(
    [
      [minLng, minLat],
      [maxLng, maxLat],
    ],
    { padding: 48, maxZoom: 16, duration: 0 }
  )
}

export function createVertexElement(
  label: string,
  kind: "active" | "draft" | "hq"
): HTMLButtonElement {
  const el = document.createElement("button")
  el.type = "button"
  el.setAttribute("aria-label", label)
  el.className =
    kind === "hq"
      ? "hay-map-editor__marker hay-map-editor__marker--hq"
      : kind === "draft"
        ? "hay-map-editor__marker hay-map-editor__marker--draft"
        : "hay-map-editor__marker hay-map-editor__marker--vertex"
  if (kind === "hq") {
    el.textContent = "H"
  }
  return el
}

export const panelStyle: CSSProperties = {
  border: "1px solid var(--theme-elevation-150)",
  borderRadius: "4px",
  background: "var(--theme-elevation-0)",
  padding: "16px",
  marginBottom: "16px",
}

export const metaRowStyle: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "8px 12px",
  marginTop: "10px",
  fontSize: "13px",
}

export const helpTextStyle: CSSProperties = {
  fontSize: "12px",
  lineHeight: 1.5,
  margin: "6px 0 0",
  color: "var(--theme-elevation-700)",
}

export const monoReadoutStyle: CSSProperties = {
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  fontSize: "12px",
  color: "var(--theme-elevation-800)",
}
