/**
 * Server Component wrapper passing the optional runtime `MAP_PMTILES_URL`
 * into the client-side `TraceGeometryField` editor (#231, Spec #224, ADR-0014).
 *
 * Uses `inspectRuntimeConfig()` so it stays behind Runtime Config,
 * never breaks build-time loading of `payload.config.ts`, and cleanly falls
 * back to `null` (bundled offline GeoJSON) when unset (`off`) or invalid.
 */
import type { JSONFieldServerProps } from "payload"

import { inspectRuntimeConfig } from "../../../lib/runtime-config"
import { TraceGeometryField } from "./trace-geometry-field"

export function TraceGeometryFieldServer({
  path,
  readOnly,
}: JSONFieldServerProps) {
  const inspection = inspectRuntimeConfig()
  const pmtilesUrl = inspection.ok ? inspection.config.map.pmtilesUrl : null
  return (
    <TraceGeometryField
      path={path}
      readOnly={readOnly}
      pmtilesUrl={pmtilesUrl}
    />
  )
}
