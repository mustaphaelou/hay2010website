/**
 * Pure schema-readiness check for `/api/health`.
 *
 * Keeps zero Payload, Next.js, React, or `migrations/` imports so Next's
 * standalone trace never bundles Payload into the health route.
 * `tests/architecture.test.ts` asserts `EXPECTED_MIGRATION_NAMES` stays in
 * lockstep with `migrations/*.ts` and `migrations/index.ts`.
 */

export const EXPECTED_MIGRATION_NAMES = [
  "20261126_214945_initial_cms_content_types",
  "20261129_170238_client_logos",
  "20261217_191342_project_status",
  "20261220_105929_better_auth_staff_login",
  "20261220_160000_espace_client_auth",
  "20261227_111113_presence_map_locations",
  "20261227_135331_six_domaines",
] as const

export type SchemaCheck = "ok" | "missing" | "pending" | "skipped"
export type DatabaseSchemaStatus = Exclude<SchemaCheck, "skipped">

export interface SchemaQueryClient {
  query<Row extends Record<string, unknown> = Record<string, unknown>>(
    sql: string
  ): Promise<{ rows: readonly Row[] }>
}

interface TablePresenceRow extends Record<string, unknown> {
  readonly has_migrations: boolean
  readonly has_users: boolean
}

interface AppliedMigrationRow extends Record<string, unknown> {
  readonly name: string | null
}

/**
 * Check whether both the Payload migration ledger and `users` exist before
 * querying rows, avoiding a `42P01` error in Postgres logs on an empty DB.
 */
const TABLE_PRESENCE_SQL =
  "SELECT to_regclass('public.payload_migrations') IS NOT NULL AS has_migrations," +
  " to_regclass('public.users') IS NOT NULL AS has_users"

/**
 * `batch > 0` excludes Payload's dev-mode schema push marker (`batch = -1`).
 */
const APPLIED_MIGRATIONS_SQL =
  "SELECT name FROM public.payload_migrations WHERE batch > 0 AND name IS NOT NULL"

export function evaluateSchemaReadiness(input: {
  hasMigrationsTable: boolean
  hasUsersTable: boolean
  appliedMigrations: readonly string[]
  expectedMigrations?: readonly string[]
}): DatabaseSchemaStatus {
  if (!input.hasMigrationsTable || !input.hasUsersTable) {
    return "missing"
  }

  const expected = input.expectedMigrations ?? EXPECTED_MIGRATION_NAMES
  const applied = new Set(input.appliedMigrations)
  const hasAllExpected = expected.every((name) => applied.has(name))

  return hasAllExpected ? "ok" : "pending"
}

export async function probeDatabaseSchema(
  client: SchemaQueryClient,
  expectedMigrations: readonly string[] = EXPECTED_MIGRATION_NAMES
): Promise<DatabaseSchemaStatus> {
  const { rows: tableRows } =
    await client.query<TablePresenceRow>(TABLE_PRESENCE_SQL)
  const tableRow = tableRows[0]
  if (tableRow?.has_migrations !== true || tableRow?.has_users !== true) {
    return "missing"
  }

  const { rows: migrationRows } = await client.query<AppliedMigrationRow>(
    APPLIED_MIGRATIONS_SQL
  )
  const appliedMigrations = migrationRows
    .map((row) => row.name)
    .filter((name): name is string => typeof name === "string")

  return evaluateSchemaReadiness({
    hasMigrationsTable: true,
    hasUsersTable: true,
    appliedMigrations,
    expectedMigrations,
  })
}
