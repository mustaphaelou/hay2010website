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
 *    valid, a configured database answers, and that database carries the
 *    application schema (see `checks.schema` below);
 *  - `503` `{ status: "error", … }` when configuration is invalid
 *    (`checks.config: "error"`), a configured database cannot answer
 *    (`checks.database: "error"`), or it answers but is **not migrated**
 *    (`checks.schema: "missing"`);
 *  - `checks.database: "skipped"` and `checks.schema: "skipped"` only when
 *    `DATABASE_URL` is legitimately unset in fixture mode; a missing database in
 *    runtime CMS mode is `"error"`, never `"skipped"`.
 *
 * Why the schema leg exists: `SELECT 1` alone passes on an empty Postgres, so a
 * stack booted without `--profile migrate run migrator` used to report healthy
 * while every page answered 404 (the content seam fails closed on a missing
 * table). Probing Payload's migration ledger and the `users` table turns that
 * silent half-ready state into an unhealthy container, which keeps the release
 * out of rotation — Docker shows `unhealthy`, Coolify keeps the previous
 * release, and the Caddy profile drops the upstream.
 *
 * The report never contains a connection string, credential, driver message or
 * stack trace: a probe is public, so it says only which check failed.
 */

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

type DatabaseCheck = "ok" | "skipped" | "error"
type SchemaCheck = "ok" | "missing" | "skipped"

const DATABASE_TIMEOUT_MS = 1_500

const NO_STORE = {
  "cache-control": "no-store",
  "content-type": "application/json; charset=utf-8",
} as const

/** One row of the schema sentinel query. */
interface SchemaRow {
  readonly has_migrations: boolean
  readonly has_users: boolean
}

/**
 * Payload owns this ledger; it exists as soon as any migration has run, so it
 * separates "empty database" from "database that was never migrated". `users`
 * proves the application schema itself is present, not just the ledger.
 */
const SCHEMA_PROBE =
  "SELECT to_regclass('public.payload_migrations') IS NOT NULL AS has_migrations," +
  " to_regclass('public.users') IS NOT NULL AS has_users"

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
    const { rows } = await client.query<SchemaRow>(SCHEMA_PROBE)
    const row = rows[0]
    const migrated = row?.has_migrations === true && row?.has_users === true
    return { database: "ok", schema: migrated ? "ok" : "missing" }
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
    inspection.ok && probe.database !== "error" && probe.schema !== "missing"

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
      // "missing" means the database answers but has no migration applied yet.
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
