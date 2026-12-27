/**
 * Pure, dependency-free helpers shared across the public Carte de présence,
 * geometry validation, and back-office MapLibre editors (ADR-0014).
 */

export const MAP_COORD_PRECISION = 1_000_000

/** Round a WGS84 coordinate to 6 decimals (avoiding `-0`). */
export function roundCoord(value: number): number {
  const rounded = Math.round(value * MAP_COORD_PRECISION) / MAP_COORD_PRECISION
  return rounded === 0 ? 0 : rounded
}

/** Check whether the current browser environment can create a WebGL context. */
export function supportsWebGL(): boolean {
  if (typeof document === "undefined") return false
  try {
    const canvas = document.createElement("canvas")
    return Boolean(
      canvas.getContext("webgl2") ??
        canvas.getContext("webgl") ??
        canvas.getContext("experimental-webgl")
    )
  } catch {
    return false
  }
}

/** Return true when the user has requested reduced motion. */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

/** Format the city · year (· authorised client) metadata line consistently. */
export function formatLocationMeta(entry: {
  readonly location: string
  readonly year: number
  readonly clientName?: string
}): string {
  return [entry.location, String(entry.year), entry.clientName ?? null]
    .filter(Boolean)
    .join(" · ")
}
