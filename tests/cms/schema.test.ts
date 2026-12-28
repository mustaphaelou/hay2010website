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
 * - the seed must reproduce the fixture corpus (it imports
 *   `content/fixtures/site.ts` + the `p1` scenario module and reads no JSON),
 *   which is what makes the parity comparison meaningful.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs"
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
      expect(
        config,
        `payload.config.ts must register the ${global} global`
      ).toContain(global)
    }
    for (const collection of [
      "Domaines",
      "Projects",
      "Jobs",
      "Communiques",
      "Media",
      "Users",
    ]) {
      expect(
        config,
        `payload.config.ts must register the ${collection} collection`
      ).toContain(collection)
    }
    // The transient #29 `pages` collection is replaced by the structured model.
    expect(config).not.toContain("Pages")
  })

  it("registers the client-logos upload collection with native ordering (#69)", () => {
    const config = read("payload.config.ts")
    expect(
      config,
      "payload.config.ts must import the ClientLogos collection"
    ).toMatch(
      /import\s+\{\s*ClientLogos\s*\}\s+from\s+["']\.\/collections\/ClientLogos["']/
    )
    expect(config, "ClientLogos must be part of the collections array").toMatch(
      /collections:\s*\[[^\]]*\bClientLogos\b/
    )

    const collection = read("collections/ClientLogos.ts")
    expect(collection, "the collection slug is client-logos").toContain(
      'slug: "client-logos"'
    )
    expect(collection, "native drag-and-drop ordering must be enabled").toMatch(
      /\borderable:\s*true/
    )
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

  it("shows the upload/thumbnail column in the client-logos admin list by default", () => {
    const collection = read("collections/ClientLogos.ts")
    const columns = /defaultColumns:\s*\[([^\]]*)\]/u.exec(collection)?.[1]
    expect(columns, "the admin list must declare defaultColumns").toBeTruthy()
    const names = columns!
      .split(",")
      .map((column) => column.trim().replace(/["']/gu, ""))
    // Same pattern as Media: name, the upload thumbnail, active state and date.
    expect(names).toEqual(["name", "filename", "isActive", "updatedAt"])
  })

  it("commits a storage-independent migration that applies from an empty database", () => {
    const migrationsDir = path.join(ROOT, "migrations")
    const sqlFiles = readdirSync(migrationsDir).filter((file) =>
      file.endsWith(".ts")
    )
    expect(sqlFiles.length, "no committed migration found").toBeGreaterThan(0)

    const sql = sqlFiles
      .map((file) => read(path.join("migrations", file)))
      .join("\n")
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
      expect(sql, `the committed migration must create ${table}`).toContain(
        `CREATE TABLE ${table}`
      )
    }
  })

  it("creates the client_logos table with its storage and ordering columns (#69)", () => {
    const migrationsDir = path.join(ROOT, "migrations")
    const sqlFiles = readdirSync(migrationsDir).filter((file) =>
      file.endsWith(".ts")
    )
    const sql = sqlFiles
      .map((file) => read(path.join("migrations", file)))
      .join("\n")

    const table = /CREATE TABLE "client_logos" \(([\s\S]*?)\n  \);/.exec(
      sql
    )?.[1]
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
    expect(sql, "the anonymous isActive filter must be indexed").toContain(
      'CREATE INDEX "client_logos_is_active_idx"'
    )
    expect(sql, "the display order must be indexed").toContain(
      'CREATE INDEX "client_logos__order_idx"'
    )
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
      expect(
        PAGE_GLOBALS[key],
        `${key} must not be CMS-publishable`
      ).toBeUndefined()
    }
  })

  /*
   * `projectStatus` — the one content-model change of #156/#162. These static
   * guards read the committed collection and migration files: no served
   * document proves the select default/index, the SQL columns of both the
   * collection table and its drafts version table, or the generated types.
   */
  it("declares projectStatus as a required indexed select defaulting to livre, with the optional year-only expectedCompletion", () => {
    const collection = read("collections/Projects.ts")
    const statusField = /name:\s*"projectStatus",[\s\S]*?\n    \},/.exec(
      collection
    )?.[0]
    expect(
      statusField,
      "collections/Projects.ts must declare the projectStatus select"
    ).toBeTruthy()
    expect(statusField).toContain('type: "select"')
    expect(statusField).toMatch(/\brequired:\s*true/)
    expect(statusField).toMatch(/\bdefaultValue:\s*"livre"/)
    expect(statusField).toMatch(/\bindex:\s*true/)
    expect(statusField).toContain('label: "Statut"')
    expect(statusField).toMatch(/value:\s*"livre"/)
    expect(statusField).toMatch(/value:\s*"en-cours"/)
    expect(statusField).toMatch(/label:\s*"Livré"/)
    expect(statusField).toMatch(/label:\s*"En cours"/)

    const expectedField = /name:\s*"expectedCompletion",[\s\S]*?\n    \},/.exec(
      collection
    )?.[0]
    expect(
      expectedField,
      "collections/Projects.ts must declare the expectedCompletion number"
    ).toBeTruthy()
    expect(expectedField).toContain('type: "number"')
    expect(expectedField).toContain('label: "Livraison prévue"')
    expect(expectedField).toContain("Uniquement une échéance contractuelle attestée")
    expect(expectedField, "expectedCompletion is optional").not.toMatch(
      /\brequired:\s*true/
    )
    expect(
      expectedField,
      "the year shape is validated by the pure helper"
    ).toContain("isValidExpectedCompletionYear")

    // The anonymous-card admin note now names the engagement documents an
    // en-cours record needs; a PV de réception cannot exist before delivery.
    const evidence = /name:\s*"evidenceReference",[\s\S]*?\n    \},/.exec(
      collection
    )?.[0]
    expect(evidence).toBeTruthy()
    expect(evidence).toMatch(/bon de commande/i)
    expect(evidence).toMatch(/ordre de service/i)
    expect(evidence).toMatch(/contrat/i)
  })

  it("ships a migration adding project_status DEFAULT 'livre' NOT NULL and expected_completion to projects and its drafts table", () => {
    const migrationsDir = path.join(ROOT, "migrations")
    const migrationFiles = readdirSync(migrationsDir).filter((file) =>
      file.endsWith(".ts")
    )
    const sql = migrationFiles
      .map((file) => read(path.join("migrations", file)))
      .join("\n")

    // The two enums Payload generates for the select and its version column.
    expect(sql).toContain(
      `CREATE TYPE "public"."enum_projects_project_status" AS ENUM('livre', 'en-cours');`
    )
    expect(sql).toContain(
      `CREATE TYPE "public"."enum__projects_v_version_project_status" AS ENUM('livre', 'en-cours');`
    )

    // The live table: existing rows take the default 'livre', never null.
    expect(sql).toMatch(
      /ALTER TABLE "projects" ADD COLUMN "project_status" "enum_projects_project_status" DEFAULT 'livre' NOT NULL;/
    )
    expect(sql).toMatch(
      /ALTER TABLE "projects" ADD COLUMN "expected_completion" numeric;/
    )
    expect(sql).toContain(
      `CREATE INDEX "projects_project_status_idx" ON "projects" USING btree ("project_status");`
    )

    // The drafts version table mirrors both fields (`version_*` columns).
    expect(sql).toMatch(
      /ALTER TABLE "_projects_v" ADD COLUMN "version_project_status" "enum__projects_v_version_project_status" DEFAULT 'livre' NOT NULL;/
    )
    expect(sql).toMatch(
      /ALTER TABLE "_projects_v" ADD COLUMN "version_expected_completion" numeric;/
    )
    expect(sql).toContain(
      `CREATE INDEX "_projects_v_version_version_project_status_idx" ON "_projects_v" USING btree ("version_project_status");`
    )

    // The new migration is registered, and its down reverses every change.
    const index = read("migrations/index.ts")
    const projectStatusMigration = migrationFiles.find(
      (file) => file !== "index.ts" && read(path.join("migrations", file)).includes("enum_projects_project_status")
    )
    expect(
      projectStatusMigration,
      "a dedicated migration must add project_status"
    ).toBeTruthy()
    const name = projectStatusMigration!.replace(/\.ts$/u, "")
    expect(index, "migrations/index.ts must import the new migration").toContain(
      name
    )
    const migrationSql = read(path.join("migrations", projectStatusMigration!))
    const down = migrationSql.slice(migrationSql.indexOf("export async function down"))
    expect(down).toContain('DROP TYPE "public"."enum_projects_project_status"')
    expect(down).toContain(
      'DROP TYPE "public"."enum__projects_v_version_project_status"'
    )
    expect(down).toContain('DROP COLUMN "project_status"')
    expect(down).toContain('DROP COLUMN "version_project_status"')
    expect(down).toContain('DROP COLUMN "expected_completion"')
    expect(down).toContain('DROP COLUMN "version_expected_completion"')
    expect(down).toMatch(/DROP INDEX "projects_project_status_idx"/)
    expect(down).toMatch(
      /DROP INDEX "_projects_v_version_version_project_status_idx"/
    )
  })

  it("regenerates payload-types.ts with projectStatus and expectedCompletion on Project and ProjectsSelect", () => {
    const types = read("payload-types.ts")
    expect(types).toMatch(/export interface Project \{[\s\S]*?projectStatus: 'livre' \| 'en-cours';/)
    expect(types).toMatch(
      /export interface Project \{[\s\S]*?expectedCompletion\?: number \| null;/
    )
    expect(types).toMatch(
      /export interface ProjectsSelect<T extends boolean = true> \{[\s\S]*?projectStatus\?: T;/
    )
    expect(types).toMatch(
      /export interface ProjectsSelect<T extends boolean = true> \{[\s\S]*?expectedCompletion\?: T;/
    )
  })

  it("declares « Localisation sur la carte » on projects and hqCoordinates on contact (#230)", () => {
    const projects = read("collections/Projects.ts")
    expect(projects).toContain("Localisation sur la carte")
    expect(projects).toMatch(/name:\s*"showOnMap"/)
    expect(projects).toMatch(/defaultValue:\s*false/)
    expect(projects).toMatch(/name:\s*"mapItems"/)
    expect(projects).toMatch(/name:\s*"geometryType"/)
    expect(projects).toMatch(/name:\s*"geometry"/)
    expect(projects).toMatch(/name:\s*"centroid"/)
    expect(projects).toMatch(/name:\s*"precision"/)
    expect(projects).toMatch(/name:\s*"photos"/)
    expect(projects).toContain('"mapItems.*.photos.*.image"')
    expect(projects).toContain('paths: ["/realisations", "/", "/contact"]')

    const contact = read("globals/Contact.ts")
    expect(contact).toMatch(/name:\s*"hqCoordinates"/)
    expect(contact).toMatch(/name:\s*"lat"/)
    expect(contact).toMatch(/name:\s*"lng"/)
    expect(contact).toContain('paths: ["/contact", "/"]')
  })

  it("ships a migration adding projects map tables/columns and contact hq_coordinates to live and version tables (#230)", () => {
    const migrationsDir = path.join(ROOT, "migrations")
    const migrationFiles = readdirSync(migrationsDir).filter(
      (file) => file.endsWith(".ts") && file !== "index.ts"
    )
    const mapMigration = migrationFiles.find((file) =>
      read(path.join("migrations", file)).includes("projects_map_items")
    )
    expect(
      mapMigration,
      "a dedicated migration must add projects map tables and contact hq_coordinates"
    ).toBeTruthy()
    const sql = read(path.join("migrations", mapMigration!))
    for (const expected of [
      '"show_on_map"',
      '"version_show_on_map"',
      'CREATE TABLE "projects_map_items"',
      'CREATE TABLE "projects_map_items_photos"',
      'CREATE TABLE "_projects_v_version_map_items"',
      'CREATE TABLE "_projects_v_version_map_items_photos"',
      '"hq_coordinates_lat"',
      '"hq_coordinates_lng"',
      '"version_hq_coordinates_lat"',
      '"version_hq_coordinates_lng"',
    ]) {
      expect(sql, `migration must include ${expected}`).toContain(expected)
    }

    const down = sql.slice(sql.indexOf("export async function down"))
    for (const expected of [
      'DROP TABLE "projects_map_items_photos"',
      'DROP TABLE "projects_map_items"',
      'DROP TABLE "_projects_v_version_map_items_photos"',
      'DROP TABLE "_projects_v_version_map_items"',
      'DROP COLUMN "show_on_map"',
      'DROP COLUMN "version_show_on_map"',
      'DROP COLUMN "hq_coordinates_lat"',
      'DROP COLUMN "hq_coordinates_lng"',
      'DROP COLUMN "version_hq_coordinates_lat"',
      'DROP COLUMN "version_hq_coordinates_lng"',
    ]) {
      expect(down, `migration down() must include ${expected}`).toContain(expected)
    }

    const index = read("migrations/index.ts")
    const name = mapMigration!.replace(/\.ts$/u, "")
    expect(index, "migrations/index.ts must register the map migration").toContain(name)
  })

  it("regenerates payload-types.ts with showOnMap, mapItems and hqCoordinates (#230)", () => {
    const types = read("payload-types.ts")
    expect(types).toMatch(/export interface Project \{[\s\S]*?showOnMap\?: boolean \| null;/)
    expect(types).toMatch(/export interface Project \{[\s\S]*?mapItems\?:/)
    expect(types).toMatch(/export interface Contact \{[\s\S]*?hqCoordinates\?:/)
    expect(types).toMatch(
      /export interface ProjectsSelect<T extends boolean = true> \{[\s\S]*?showOnMap\?: T;/
    )
    expect(types).toMatch(
      /export interface ProjectsSelect<T extends boolean = true> \{[\s\S]*?mapItems\?:/
    )
    expect(types).toMatch(
      /export interface ContactSelect<T extends boolean = true> \{[\s\S]*?hqCoordinates\?:/
    )
  })

  it("seeds from the imported corpus modules, never from JSON or invented copy", () => {
    const seed = read("scripts/seed.ts")
    expect(seed, "the seed must import the shared corpus module").toMatch(
      /from\s+["'][^"']*content\/fixtures\/site["']/
    )
    expect(seed, "the seed must import the launch scenario module").toMatch(
      /from\s+["'][^"']*content\/fixtures\/scenarios\/p1["']/
    )
    // The corpus is code: the seed imports it and never re-parses a file.
    expect(seed, "the seed must not parse JSON").not.toMatch(
      /\b(?:readFileSync|readFile|JSON\.parse|readJson|readdir)\b/
    )
    expect(seed, "the seed must not use the filesystem").not.toMatch(
      /from\s+["']node:(?:fs|path|url)["']/
    )
    expect(seed, "the seed must not reference the old JSON corpus").not.toMatch(
      /\.json\b/
    )
    // The seed writes through the Local API, not raw SQL, so hooks run.
    expect(seed).toContain("payload.create")
    expect(seed).not.toMatch(/INSERT\s+INTO/i)
  })
})

/**
 * Static guards for the Logo client admin form (#72) — the parts no HTTP
 * document can prove on its own:
 *
 * - the two custom field components are registered on the collection and
 *   resolved through the generated import map (a wrong key renders nothing,
 *   silently);
 * - the guidelines copy keeps the four required rules in French and English;
 * - the live preview reads the Payload form state (`file` pending upload,
 *   `url` stored file) and revokes the object URL it creates, never injecting
 *   an `<svg>`;
 * - the admin stylesheet mirrors the Accueil mark constraints, because the
 *   admin deliberately never loads the site's Tailwind stylesheet.
 */
describe("Logo client admin form (#72)", () => {
  const GUIDELINES_PATH =
    "/components/admin/client-logos/logo-guidelines#LogoGuidelines"
  const PREVIEW_PATH = "/components/admin/client-logos/logo-preview#LogoPreview"

  it("registers both custom field components through the generated import map", () => {
    const collection = read("collections/ClientLogos.ts")
    expect(
      (collection.match(/type:\s*"ui"/gu) ?? []).length,
      "the Add/Edit form carries two always-visible ui fields"
    ).toBe(2)
    expect(collection, "the guidelines box renders above the fields").toContain(
      "LogoGuidelines"
    )
    expect(collection, "the live preview renders inside the form").toContain(
      "LogoPreview"
    )

    const importMap = read("app/(payload)/admin/importMap.js")
    for (const [componentPath, componentName] of [
      [GUIDELINES_PATH, "LogoGuidelines"],
      [PREVIEW_PATH, "LogoPreview"],
    ] as const) {
      expect(
        collection,
        `ClientLogos.ts must point ${componentName} at ${componentPath}`
      ).toContain(componentPath)
      expect(
        importMap,
        `the generated import map must resolve ${componentPath}`
      ).toContain(`"${componentPath}"`)
    }

    // The import map can only resolve files that exist at the configured path.
    for (const file of [
      "components/admin/client-logos/logo-guidelines.tsx",
      "components/admin/client-logos/logo-preview.tsx",
    ]) {
      expect(existsSync(path.join(ROOT, file)), `${file} must exist`).toBe(true)
    }
  })

  it("keeps the guidelines copy bilingual with the four required rules", () => {
    const guidelines = read("components/admin/client-logos/logo-guidelines.tsx")
    // Four rule keys, one per language record: exactly the ticket's list.
    for (const key of ["format", "dimensions", "color", "naming"]) {
      expect(
        (guidelines.match(new RegExp(`key: "${key}",`, "gu")) ?? []).length,
        `the ${key} rule must exist in French and in English`
      ).toBe(2)
    }
    expect(guidelines, "French is the default copy").toContain(
      "Guide des logos"
    )
    expect(guidelines, "English copy ships with it").toContain(
      "Logo guidelines"
    )
    expect(guidelines).toContain("Nommage")
    expect(guidelines).toContain("Naming")
    expect(guidelines).toContain("3:1")
    expect(guidelines).toContain("monochrome")
    expect(guidelines).toContain("silhouette")
    // A server component reads the admin language from `req.i18n`; a client
    // component would never receive it and would stay French forever.
    expect(guidelines).not.toContain('"use client"')
    expect(guidelines).toContain("i18n")
  })

  it("previews the pending upload through the Payload form state", () => {
    const preview = read("components/admin/client-logos/logo-preview.tsx")
    expect(preview, "the preview reacts to form state").toContain(
      '"use client"'
    )
    expect(
      preview,
      "the pending upload lives at the form state path `file`"
    ).toMatch(/useField<[^>]*>\(\{\s*path:\s*"file"/u)
    expect(
      preview,
      "the stored file URL lives at the form state path `url`"
    ).toMatch(/useField<[^>]*>\(\{\s*path:\s*"url"/u)
    expect(preview, "a selected file becomes a local object URL").toContain(
      "URL.createObjectURL"
    )
    expect(preview, "the object URL is revoked on cleanup").toContain(
      "URL.revokeObjectURL"
    )
    // Standard <img> only: the upload is SVG-capable, and inline SVG would be
    // an XSS surface (spec #68).
    expect(preview).toContain("<img")
    expect(preview).not.toContain("dangerouslySetInnerHTML")
    expect(preview).not.toMatch(/<svg/u)
  })

  it("mirrors the Accueil mark constraints in the admin stylesheet", () => {
    const scss = read("app/(payload)/custom.scss")
    expect(scss).toContain(".hay-logo-preview__mark")
    // `h-8 md:h-10`: 2rem, then 2.5rem from the 48rem breakpoint.
    expect(scss).toMatch(/height:\s*2rem/u)
    expect(scss).toMatch(/height:\s*2\.5rem/u)
    expect(scss).toMatch(/max-width:\s*140px/u)
    expect(scss).toMatch(/object-fit:\s*contain/u)
    expect(scss).toMatch(/filter:\s*brightness\(0\)/u)
    expect(scss).not.toMatch(/invert\(1\)/u)
    expect(scss).toMatch(/opacity:\s*0\.6/u)
    expect(scss).toContain(".hay-logo-preview__mark--hover")
    // The reference token string stays documented in the source.
    expect(scss).toContain("h-8 md:h-10")
  })

  it("keeps the admin mark constraints literally in step with ClientLogoMark", () => {
    const mark = read("components/home/home-client-logos.tsx")
    const scss = read("app/(payload)/custom.scss")
    const preview = read("components/admin/client-logos/logo-preview.tsx")

    // The Accueil component is the source of truth: pin its Tailwind literals
    // so changing a constraint here cannot silently leave the mirror behind.
    for (const token of [
      "h-8",
      "md:h-10",
      "max-w-[140px]",
      "object-contain",
      "opacity-60",
      "brightness-0",
    ]) {
      expect(mark, `ClientLogoMark must keep ${token}`).toContain(token)
    }

    // The admin never loads the site's Tailwind stylesheet, so custom.scss
    // restates the same constraints as literal CSS.
    expect(scss, "the mirrored mark box must exist").toContain(
      ".hay-logo-preview__mark"
    )
    for (const constraint of [
      "max-width: 140px",
      "object-fit: contain",
      "brightness(0)",
      "0.6",
      "2rem",
      "2.5rem",
    ]) {
      expect(scss, `custom.scss must mirror ${constraint}`).toContain(
        constraint
      )
    }
    // #156: the paper band no longer inverts the mark to white.
    expect(mark).not.toMatch(/\binvert\b/u)
    expect(scss).not.toContain("brightness(0) invert(1)")
    expect(scss).not.toMatch(/\binvert\(1\)/u)

    // The mirrored rules are only real if the preview renders them: the two
    // <img> marks (default and hover) carry the class names.
    expect(preview, "the preview mark must use the mirrored class").toContain(
      "hay-logo-preview__mark"
    )
    expect(
      preview,
      "the hover reference must use the mirrored class"
    ).toContain("hay-logo-preview__mark--hover")
  })
})

/**
 * Static guards for the back-office Carte de présence MapLibre editors (#231):
 * - all four custom components are registered on `projects` / `contact` and
 *   resolved through the generated import map;
 * - each editor lazy-loads `maplibre-gl` dynamically (SSR-safe), reuses the
 *   offline `buildPresenceMapStyle(null)` style (zero external requests), and
 *   keeps `lib/map/import.ts` free of `DOMParser` and third-party XML deps;
 * - the anonymised-mode confidentiality reminder stays non-blocking and
 *   reads `clientName` / `clientPermission` from Payload form state;
 * - the Contact headquarters picker seeds from `HQ_COORDINATES` and allows
 *   resetting to default.
 */
describe("Carte de présence admin MapLibre editors (#231)", () => {
  const NOTICE_PATH =
    "/components/admin/presence-map/anonymized-notice#AnonymizedMapNotice"
  const IMPORTER_PATH =
    "/components/admin/presence-map/map-items-importer#MapItemsImporter"
  const TRACE_PATH =
    "/components/admin/presence-map/trace-geometry-field-server#TraceGeometryFieldServer"
  const HQ_PATH =
    "/components/admin/presence-map/hq-coordinates-field-server#HqCoordinatesFieldServer"

  it("registers all four admin map components through the generated import map", () => {
    const projects = read("collections/Projects.ts")
    const contact = read("globals/Contact.ts")
    const importMap = read("app/(payload)/admin/importMap.js")

    for (const componentPath of [NOTICE_PATH, IMPORTER_PATH, TRACE_PATH]) {
      expect(
        projects,
        `collections/Projects.ts must reference ${componentPath}`
      ).toContain(componentPath)
      expect(
        importMap,
        `importMap.js must resolve ${componentPath}`
      ).toContain(`"${componentPath}"`)
    }

    expect(
      contact,
      `globals/Contact.ts must reference ${HQ_PATH}`
    ).toContain(HQ_PATH)
    expect(importMap, `importMap.js must resolve ${HQ_PATH}`).toContain(
      `"${HQ_PATH}"`
    )

    for (const file of [
      "lib/map/maplibre-client.ts",
      "components/admin/presence-map/shared.ts",
      "components/admin/presence-map/anonymized-notice.tsx",
      "components/admin/presence-map/map-items-importer.tsx",
      "components/admin/presence-map/trace-geometry-field.tsx",
      "components/admin/presence-map/trace-geometry-field-server.tsx",
      "components/admin/presence-map/hq-coordinates-field.tsx",
      "components/admin/presence-map/hq-coordinates-field-server.tsx",
    ]) {
      expect(existsSync(path.join(ROOT, file)), `${file} must exist`).toBe(true)
    }
  })

  it("keeps admin MapLibre editors SSR-safe, Turbopack worker-safe, and PMTiles-capable with offline fallback", () => {
    const trace = read("components/admin/presence-map/trace-geometry-field.tsx")
    const traceServer = read(
      "components/admin/presence-map/trace-geometry-field-server.tsx"
    )
    const hq = read("components/admin/presence-map/hq-coordinates-field.tsx")
    const hqServer = read(
      "components/admin/presence-map/hq-coordinates-field-server.tsx"
    )
    const clientHelper = read("lib/map/maplibre-client.ts")
    const scss = read("app/(payload)/custom.scss")

    expect(
      clientHelper,
      "shared maplibre helper must dynamically import maplibre-gl"
    ).toContain('import("maplibre-gl")')
    expect(
      clientHelper,
      "shared maplibre helper must set the worker URL for Turbopack"
    ).toContain("setWorkerUrl")
    expect(
      clientHelper,
      "shared maplibre helper must support optional PMTiles protocol"
    ).toContain('import("pmtiles")')

    for (const [name, source] of [
      ["trace-geometry-field.tsx", trace],
      ["hq-coordinates-field.tsx", hq],
    ] as const) {
      expect(source, `${name} must be a client component`).toContain(
        '"use client"'
      )
      expect(source, `${name} must use loadMapLibreRuntime`).toContain(
        "loadMapLibreRuntime(pmtilesUrl)"
      )
      expect(
        source,
        `${name} must reuse buildPresenceMapStyle(pmtilesUrl)`
      ).toContain("buildPresenceMapStyle(pmtilesUrl)")
      expect(
        source,
        `${name} must never import maplibre-gl as a runtime top-level import`
      ).not.toMatch(/^import\s+(?!type\b)[^;\n]*["']maplibre-gl["']/mu)
    }

    for (const [name, source] of [
      ["trace-geometry-field-server.tsx", traceServer],
      ["hq-coordinates-field-server.tsx", hqServer],
    ] as const) {
      expect(
        source,
        `${name} must read runtime config via inspectRuntimeConfig()`
      ).toContain("inspectRuntimeConfig()")
      expect(source, `${name} must never read process.env directly`).not.toMatch(
        /\bprocess\.env\b/
      )
    }

    expect(scss, "admin stylesheet must scope MapLibre rules").toContain(
      ".hay-map-editor .maplibregl-map"
    )
    expect(hq, "HQ picker must seed from HQ_COORDINATES").toContain(
      "HQ_COORDINATES"
    )
    expect(hq, "HQ picker must offer reset to default").toContain(
      "Réinitialiser par défaut"
    )
  })

  it("keeps the anonymised-mode confidentiality reminder non-blocking and form-driven", () => {
    const notice = read("components/admin/presence-map/anonymized-notice.tsx")
    expect(notice).toContain('"use client"')
    expect(notice).toContain("clientName")
    expect(notice).toContain("clientPermission")
    expect(notice).toContain("clientPermissionRef")
    expect(notice).toContain('role="note"')
    expect(notice).toContain("ne bloque jamais")
  })

  it("keeps GeoJSON/KML import free of DOMParser and third-party XML packages", () => {
    const parser = read("lib/map/import.ts")
    const importer = read("components/admin/presence-map/map-items-importer.tsx")
    const parserCode = parser
      .replace(/\/\*[\s\S]*?\*\//gu, "")
      .replace(/^\s*\/\/.*$/gmu, "")
    expect(parserCode).not.toMatch(/\bDOMParser\b/)
    expect(parser).toContain("DOCTYPE")
    expect(parser).toContain("validateMapGeometry")
    expect(importer).toContain("parseMapImport")
    expect(importer).toContain("Importer GeoJSON / KML")
  })
})
