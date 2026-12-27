import { describe, expect, it } from "vitest"

import {
  EXPECTED_MIGRATION_NAMES,
  evaluateSchemaReadiness,
  probeDatabaseSchema,
  type SchemaQueryClient,
} from "@/lib/ops/schema-readiness"

const MISSING_MAP_MIGRATION = "20261227_111113_presence_map_locations"
const SIX_OF_SEVEN = EXPECTED_MIGRATION_NAMES.filter(
  (name) => name !== MISSING_MAP_MIGRATION
)

function createFakeClient(
  handler: (sql: string) => readonly Record<string, unknown>[]
): { client: SchemaQueryClient; queries: string[] } {
  const queries: string[] = []
  const client: SchemaQueryClient = {
    async query<Row extends Record<string, unknown> = Record<string, unknown>>(
      sql: string
    ) {
      queries.push(sql)
      return { rows: handler(sql) as readonly Row[] }
    },
  }
  return { client, queries }
}

describe("evaluateSchemaReadiness", () => {
  it("reports missing on an empty database", () => {
    expect(
      evaluateSchemaReadiness({
        hasMigrationsTable: false,
        hasUsersTable: false,
        appliedMigrations: [],
      })
    ).toBe("missing")
  })

  it("reports missing when the migration ledger exists without users", () => {
    expect(
      evaluateSchemaReadiness({
        hasMigrationsTable: true,
        hasUsersTable: false,
        appliedMigrations: [...EXPECTED_MIGRATION_NAMES],
      })
    ).toBe("missing")
  })

  it("reports pending when a committed migration is missing", () => {
    expect(
      evaluateSchemaReadiness({
        hasMigrationsTable: true,
        hasUsersTable: true,
        appliedMigrations: SIX_OF_SEVEN,
      })
    ).toBe("pending")
  })

  it("reports ok when all committed migrations are applied", () => {
    expect(
      evaluateSchemaReadiness({
        hasMigrationsTable: true,
        hasUsersTable: true,
        appliedMigrations: [...EXPECTED_MIGRATION_NAMES],
      })
    ).toBe("ok")
  })

  it("reports ok when newer migrations are also applied", () => {
    expect(
      evaluateSchemaReadiness({
        hasMigrationsTable: true,
        hasUsersTable: true,
        appliedMigrations: [
          ...EXPECTED_MIGRATION_NAMES,
          "20270101_000000_future_release",
        ],
      })
    ).toBe("ok")
  })
})

describe("probeDatabaseSchema", () => {
  it("stops after the table probe on an empty database", async () => {
    const { client, queries } = createFakeClient(() => [
      { has_migrations: false, has_users: false },
    ])

    await expect(probeDatabaseSchema(client)).resolves.toBe("missing")
    expect(queries).toHaveLength(1)
    expect(queries[0]).toContain("public.payload_migrations")
    expect(queries[0]).toContain("public.users")
  })

  it("reports pending when 6 of 7 committed migrations are applied", async () => {
    const { client, queries } = createFakeClient((sql) => {
      if (sql.includes("to_regclass")) {
        return [{ has_migrations: true, has_users: true }]
      }
      return SIX_OF_SEVEN.map((name) => ({ name }))
    })

    await expect(probeDatabaseSchema(client)).resolves.toBe("pending")
    expect(queries).toHaveLength(2)
    expect(queries[1]).toMatch(/WHERE\s+batch\s*>\s*0/i)
  })

  it("reports ok when all committed migrations are applied", async () => {
    const { client, queries } = createFakeClient((sql) => {
      if (sql.includes("to_regclass")) {
        return [{ has_migrations: true, has_users: true }]
      }
      return EXPECTED_MIGRATION_NAMES.map((name) => ({ name }))
    })

    await expect(probeDatabaseSchema(client)).resolves.toBe("ok")
    expect(queries).toHaveLength(2)
  })

  it("excludes Payload dev-push markers via batch > 0", async () => {
    const { client, queries } = createFakeClient((sql) => {
      if (sql.includes("to_regclass")) {
        return [{ has_migrations: true, has_users: true }]
      }
      const rows: Array<{ name: string | null; batch: number }> = [
        ...SIX_OF_SEVEN.map((name) => ({ name, batch: 1 })),
        { name: MISSING_MAP_MIGRATION, batch: -1 },
      ]
      if (/WHERE\s+batch\s*>\s*0/i.test(sql)) {
        return rows.filter((row) => row.batch > 0)
      }
      return rows
    })

    await expect(probeDatabaseSchema(client)).resolves.toBe("pending")
    expect(queries[1]).toMatch(/batch\s*>\s*0/i)
  })
})
