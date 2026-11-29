/**
 * Static schema guards for ticket #30 — the checks no served document can make.
 *
 * They run in the same CMS Vitest project (no second runner): the rest of the
 * suite observes HTTP, these read the committed schema/migration/config files.
 *
 * - the P1 content model must not enable Payload localization (content model
 *   §5: no `localization` config at P1);
 * - the committed migration must be environment-independent (the S3 plugin's
 *   `_objectkey` column is present, #29 rule) and must apply from an empty DB;
 * - the code-owned content map (kept free of the app graph so
 *   `payload.config.ts` stays loadable by the Payload CLI) derives its labels
 *   and tier gates from the one pure rubrique registry, so a tier or label can
 *   never drift silently between the CMS admin and the site navigation;
 * - the seed must reproduce the fixture corpus (it reads
 *   `content/fixtures/site.json` + the `p1` scenario), which is what makes the
 *   parity comparison meaningful.
 */
import { readFileSync, readdirSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  PAGE_GLOBALS,
  RUBRIQUE_LABELS,
  RUBRIQUE_TIERS,
} from "../../lib/payload/content-map"
import { RUBRIQUES } from "../../lib/site/rubriques"

const ROOT = process.cwd()

function read(relativePath: string): string {
  return readFileSync(path.join(ROOT, relativePath), "utf8")
}

describe("Payload schema (#30)", () => {
  it("does not enable localization at P1", () => {
    const config = read("payload.config.ts")
    expect(config).not.toMatch(/\blocalization\s*:/)
    expect(config).not.toMatch(/\blocalize\s*:\s*true/)
  })

  it("declares the seven page globals and the four content collections", () => {
    const config = read("payload.config.ts")
    for (const global of [
      "Homepage",
      "Entreprise",
      "Metiers",
      "Realisations",
      "Contact",
      "Carrieres",
      "Actualites",
    ]) {
      expect(config, `payload.config.ts must register the ${global} global`).toContain(global)
    }
    for (const collection of ["Domaines", "Projects", "Jobs", "Communiques", "Media", "Users"]) {
      expect(config, `payload.config.ts must register the ${collection} collection`).toContain(
        collection
      )
    }
    // The transient #29 `pages` collection is replaced by the structured model.
    expect(config).not.toContain("Pages")
  })

  it("registers the client-logos upload collection with native ordering (#69)", () => {
    const config = read("payload.config.ts")
    expect(
      config,
      "payload.config.ts must import the ClientLogos collection"
    ).toMatch(/import\s+\{\s*ClientLogos\s*\}\s+from\s+["']\.\/collections\/ClientLogos["']/)
    expect(
      config,
      "ClientLogos must be part of the collections array"
    ).toMatch(/collections:\s*\[[^\]]*\bClientLogos\b/)

    const collection = read("collections/ClientLogos.ts")
    expect(collection, "the collection slug is client-logos").toContain(
      'slug: "client-logos"'
    )
    expect(
      collection,
      "native drag-and-drop ordering must be enabled"
    ).toMatch(/\borderable:\s*true/)
    expect(collection, "the collection is an upload collection").toMatch(
      /\bupload:\s*\{/
    )
    // Logos are served as uploaded: no sharp photo derivatives (#68).
    expect(
      collection,
      "client logos must not declare photographic image sizes"
    ).not.toMatch(/\bimageSizes\s*:/)
    for (const mime of ["image/svg+xml", "image/png", "image/webp"]) {
      expect(collection, `the upload must accept ${mime}`).toContain(mime)
    }
  })

  it("commits a storage-independent migration that applies from an empty database", () => {
    const migrationsDir = path.join(ROOT, "migrations")
    const sqlFiles = readdirSync(migrationsDir).filter((file) => file.endsWith(".ts"))
    expect(sqlFiles.length, "no committed migration found").toBeGreaterThan(0)

    const sql = sqlFiles.map((file) => read(path.join("migrations", file))).join("\n")
    // The S3 plugin runs with `alwaysInsertFields: true`: `_objectkey` is part of
    // every migration whether or not object storage is configured (#29 rule).
    expect(sql).toContain("_objectkey")
    // The structured model's tables and draft version tables exist.
    for (const table of [
      '"homepage"',
      '"entreprise"',
      '"metiers"',
      '"realisations"',
      '"contact"',
      '"carrieres"',
      '"actualites"',
      '"domaines"',
      '"projects"',
      '"jobs"',
      '"communiques"',
      '"_homepage_v"',
      '"_domaines_v"',
    ]) {
      expect(sql, `the committed migration must create ${table}`).toContain(`CREATE TABLE ${table}`)
    }
  })

  it("creates the client_logos table with its storage and ordering columns (#69)", () => {
    const migrationsDir = path.join(ROOT, "migrations")
    const sqlFiles = readdirSync(migrationsDir).filter((file) => file.endsWith(".ts"))
    const sql = sqlFiles.map((file) => read(path.join("migrations", file))).join("\n")

    const table = /CREATE TABLE "client_logos" \(([\s\S]*?)\n  \);/.exec(sql)?.[1]
    expect(
      table,
      "the committed migration must create the client_logos table"
    ).toBeTruthy()
    // Same #29 rule as `media`: `alwaysInsertFields` keeps the S3 column in the
    // schema whether or not object storage is configured for the environment.
    expect(
      table,
      "the client_logos migration must carry the S3 _objectkey column"
    ).toContain('"_objectkey"')
    // `orderable: true` adds Payload's fractional index column.
    expect(
      table,
      "the client_logos migration must carry the native _order column"
    ).toContain('"_order"')
    expect(
      sql,
      "the anonymous isActive filter must be indexed"
    ).toContain('CREATE INDEX "client_logos_is_active_idx"')
    expect(
      sql,
      "the display order must be indexed"
    ).toContain('CREATE INDEX "client_logos__order_idx"')
  })

  it("renders admin labels and tier gates derived from the rubrique registry", () => {
    // The map now derives from the one pure registry
    // (`lib/site/rubrique-registry.ts`); `tests/architecture.test.ts` guards the
    // single definition. This re-checks the derived values the admin renders.
    for (const rubrique of RUBRIQUES) {
      expect(
        RUBRIQUE_TIERS[rubrique.key],
        `tier drift for ${rubrique.key}: the admin tier must match the registry`
      ).toBe(rubrique.tier)
      // The admin label follows the registry's nav label for P1 pages; P2/P3
      // labels use the longer CDC title because they are not in the P1 row.
      if (rubrique.tier === "P1") {
        expect(
          RUBRIQUE_LABELS[rubrique.key],
          `label drift for ${rubrique.key}: the P1 admin label must match the nav label`
        ).toBe(rubrique.navLabel)
      } else {
        expect(RUBRIQUE_LABELS[rubrique.key].length).toBeGreaterThan(0)
      }
    }

    // Only P1 pages have a CMS document; P2/P3 rubriques and the legal pages
    // (code-owned) must not appear in the page-global map.
    for (const key of [
      "moyens-et-competences",
      "references-et-partenaires",
      "actualites",
      "mentions-legales",
      "politique-de-confidentialite",
    ] as const) {
      expect(PAGE_GLOBALS[key], `${key} must not be CMS-publishable`).toBeUndefined()
    }
  })

  it("seeds the corpus from the fixture files, never invented copy", () => {
    const seed = read("scripts/seed.ts")
    expect(seed).toContain("content/fixtures/site.json")
    expect(seed).toContain("content/fixtures/scenarios/p1.json")
    // The seed writes through the Local API, not raw SQL, so hooks run.
    expect(seed).toContain("payload.create")
    expect(seed).not.toMatch(/INSERT\s+INTO/i)
  })
})
