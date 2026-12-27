import { Client } from "pg"

import {
  probeDatabaseSchema,
  type SchemaCheck,
} from "@/lib/ops/schema-readiness"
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
 *    valid, a configured database answers, and that database carries every
 *    committed migration (`checks.schema: "ok"`);
 *  - `503` `{ status: "error", … }` when configuration is invalid
 *    (`checks.config: "error"`), a configured database cannot answer
 *    (`checks.database: "error"`), the database is empty / unbootstrapped
 *    (`checks.schema: "missing"`), or one or more committed migrations have not
 *    been applied yet (`checks.schema: "pending"`);
 *  - `checks.database: "skipped"` and `checks.schema: "skipped"` only when
 *    `DATABASE_URL` is legitimately unset in fixture mode; a missing database in
 *    runtime CMS mode is `"error"`, never `"skipped"`.
 *
 * Why the schema leg exists: `SELECT 1` alone passes on an empty Postgres, and
 * checking table existence alone passes on a database missing a newly added
 * migration — letting a release report healthy while every page returns 404 or
 * 500. Probing Payload's migration ledger and comparing applied rows against
 * `EXPECTED_MIGRATION_NAMES` turns both half-ready states into an unhealthy
 * container without exposing table or migration names in the public response.
 *
 * The report never contains a connection string, credential, table name,
 * migration name, driver message or stack trace: a probe is public, so it says
 * only which check failed.
 */

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

type DatabaseCheck = "ok" | "skipped" | "error"

const DATABASE_TIMEOUT_MS = 1_500

const NO_STORE = {
  "cache-control": "no-store",
  "content-type": "application/json; charset=utf-8",
} as const

/** The two database legs of the probe: it answers, and it is migrated. */
interface DatabaseProbe {
  readonly database: DatabaseCheck
  readonly schema: SchemaCheck
}

/**
 * Run the database legs of the probe. A connection attempt is intentionally
 * short-lived and time-boxed: a hung database must fail the probe, not hang it.
 * The sentinel query doubles as the liveness check — a database that answers it
 * is reachable.
 */
async function checkDatabase(
  target: DatabaseProbeTarget
): Promise<DatabaseProbe> {
  if (target.status === "unconfigured")
    return { database: "skipped", schema: "skipped" }
  // A missing runtime-CMS database or a non-Postgres scheme is a
  // misconfiguration: report it as unhealthy instead of silently skipping.
  if (target.status === "invalid")
    return { database: "error", schema: "skipped" }

  const client = new Client({
    connectionString: target.url,
    connectionTimeoutMillis: DATABASE_TIMEOUT_MS,
    query_timeout: DATABASE_TIMEOUT_MS,
  })

  try {
    await client.connect()
    const schema = await probeDatabaseSchema(client)
    return { database: "ok", schema }
  } catch {
    // Swallow the driver message on purpose: it can carry host names and roles.
    return { database: "error", schema: "skipped" }
  } finally {
    await client.end().catch(() => {})
  }
}

export async function GET(): Promise<Response> {
  const inspection = inspectRuntimeConfig()
  const probe = await checkDatabase(inspection.database)
  const healthy =
    inspection.ok &&
    probe.database !== "error" &&
    (probe.schema === "ok" || probe.schema === "skipped")

  const report = {
    status: healthy ? "ok" : "error",
    // Identifies the running image; the CI deploy pins the commit sha as the tag
    // and passes it as APP_VERSION (Docker build arg), so a rollback is visible.
    service: "hay2010-website",
    version: inspection.appVersion,
    checks: {
      app: "ok",
      config: inspection.ok ? "ok" : "error",
      database: probe.database,
      // "missing" = empty DB, "pending" = committed migrations not yet applied.
      schema: probe.schema,
    },
    features: { forms: inspection.forms.enabled },
    timestamp: new Date().toISOString(),
  }

  return new Response(JSON.stringify(report), {
    status: healthy ? 200 : 503,
    headers: NO_STORE,
  })
}
