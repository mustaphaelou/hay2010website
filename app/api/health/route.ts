import { Client } from "pg"

import {
  inspectRuntimeConfig,
  type DatabaseProbeTarget,
} from "@/lib/runtime-config"

/**
 * `/api/health` — the liveness/readiness probe used by the container
 * `HEALTHCHECK` and by Coolify before it switches traffic
 * (docs/hosting/deployment-decision.md §5, §6.4).
 *
 * Contract:
 *  - `200` `{ status: "ok", … }` only when the full runtime configuration is
 *    valid and, if `DATABASE_URL` is set, a trivial `SELECT 1` succeeds;
 *  - `503` `{ status: "error", … }` when configuration is invalid
 *    (`checks.config: "error"`) or a configured database cannot answer;
 *  - `checks.database: "skipped"` only when `DATABASE_URL` is legitimately
 *    unset in fixture mode; a missing database in runtime CMS mode is
 *    `"error"`, never `"skipped"`.
 *
 * The report never contains a connection string, credential, driver message or
 * stack trace: a probe is public, so it says only which check failed.
 */

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

type DatabaseCheck = "ok" | "skipped" | "error"

const DATABASE_TIMEOUT_MS = 1_500

const NO_STORE = {
  "cache-control": "no-store",
  "content-type": "application/json; charset=utf-8",
} as const

/**
 * Run the database leg of the probe. A connection attempt is intentionally
 * short-lived and time-boxed: a hung database must fail the probe, not hang it.
 */
async function checkDatabase(
  target: DatabaseProbeTarget
): Promise<DatabaseCheck> {
  if (target.status === "unconfigured") return "skipped"
  // A missing runtime-CMS database or a non-Postgres scheme is a
  // misconfiguration: report it as unhealthy instead of silently skipping.
  if (target.status === "invalid") return "error"

  const client = new Client({
    connectionString: target.url,
    connectionTimeoutMillis: DATABASE_TIMEOUT_MS,
    query_timeout: DATABASE_TIMEOUT_MS,
  })

  try {
    await client.connect()
    await client.query("SELECT 1")
    return "ok"
  } catch {
    // Swallow the driver message on purpose: it can carry host names and roles.
    return "error"
  } finally {
    await client.end().catch(() => {})
  }
}

export async function GET(): Promise<Response> {
  const inspection = inspectRuntimeConfig()
  const database = await checkDatabase(inspection.database)
  const healthy = inspection.ok && database !== "error"

  const report = {
    status: healthy ? "ok" : "error",
    // Identifies the running image; the CI deploy pins the commit sha as the tag
    // and passes it as APP_VERSION (Docker build arg), so a rollback is visible.
    service: "hay2010-website",
    version: inspection.appVersion,
    checks: {
      app: "ok",
      config: inspection.ok ? "ok" : "error",
      database,
    },
    features: { forms: inspection.forms.enabled },
    timestamp: new Date().toISOString(),
  }

  return new Response(JSON.stringify(report), {
    status: healthy ? 200 : 503,
    headers: NO_STORE,
  })
}
