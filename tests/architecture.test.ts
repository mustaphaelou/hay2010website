import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { RUBRIQUE_LABELS, RUBRIQUE_TIERS } from "../lib/payload/content-map"
import { RUBRIQUE_REGISTRY } from "../lib/site/rubrique-registry"

/**
 * Architecture guards for the content seam and the layout constraint.
 *
 * These are not HTTP assertions: they protect two structural decisions that no
 * served document can reveal, and that are explicitly part of ticket #21:
 *
 * - every content decision goes through the content-source adapter, so no
 *   rendering file may import the CMS or a provider directly (acceptance
 *   criterion); ticket #29 must keep this true;
 * - the app has no root `app/layout.tsx`, because the embedded Payload admin
 *   (#29) brings its own root layout in `app/(payload)/layout.tsx`.
 *
 * They run as a pure filesystem check in the same Vitest runner (no second
 * runner, no second seam); the rest of the suite stays HTTP-only.
 */

const ROOT = process.cwd()
const SOURCE_DIRS = ["app", "components", "lib"]

function sourceFiles(relativeDir: string): string[] {
  const absolute = path.join(ROOT, relativeDir)
  const files: string[] = []
  for (const entry of readdirSync(absolute)) {
    const child = path.join(relativeDir, entry)
    const stats = statSync(path.join(ROOT, child))
    if (stats.isDirectory()) files.push(...sourceFiles(child))
    else if (/\.(ts|tsx|mts|js|mjs|jsx)$/.test(entry)) files.push(child)
  }
  return files
}

function allSourceFiles(): string[] {
  return SOURCE_DIRS.flatMap((dir) => sourceFiles(dir))
}

/** Every file under a directory, whatever its extension. */
function allFiles(relativeDir: string): string[] {
  const absolute = path.join(ROOT, relativeDir)
  const files: string[] = []
  for (const entry of readdirSync(absolute)) {
    const child = path.join(relativeDir, entry)
    const stats = statSync(path.join(ROOT, child))
    if (stats.isDirectory()) files.push(...allFiles(child))
    else files.push(child)
  }
  return files
}

function readSources(files: readonly string[]): string {
  return files.map((file) => readFileSync(path.join(ROOT, file), "utf8")).join("\n")
}

/** `from "payload"`, `from "@payloadcms/next"`, etc. */
const CMS_IMPORT = /\bfrom\s+["'](?:payload|@payloadcms\/[^"']*)["']/

/**
 * Payload-owned modules (ticket #29), exempt from the "no CMS import" rule
 * because they are the CMS side, not rendering code:
 * - the content provider that implements the seam;
 * - the admin/config helpers (`lib/payload/`) and the collections/access files
 *   are loaded by `payload.config.ts` only;
 * - `app/(payload)` is Payload's own admin and REST/GraphQL surface.
 * No `app/(frontend)`, component or other lib file may be added here.
 */
const CMS_OWNED_PREFIXES = ["lib/content/providers/", "lib/payload/", "app/(payload)/"]
/** A direct import of a provider, which only the adapter may do. */
const PROVIDER_IMPORT = /\bfrom\s+["']@\/lib\/content\/providers\//

describe("content seam architecture", () => {
  it("keeps the CMS behind the content-source adapter", () => {
    const offenders = allSourceFiles()
      .map((file) => ({ file, content: readFileSync(path.join(ROOT, file), "utf8") }))
      // The CMS provider and the Payload-owned admin/config surface (#29).
      .filter(({ file }) => !CMS_OWNED_PREFIXES.some((prefix) => file.startsWith(prefix)))
      .filter(({ content }) => CMS_IMPORT.test(content))
      .map(({ file }) => file)

    expect(
      offenders,
      "no app/component/lib file outside the content provider may import Payload directly"
    ).toEqual([])
  })

  it("lets only the adapter import a content provider", () => {
    const offenders = allSourceFiles()
      .filter((file) => !file.startsWith("lib/content/"))
      .filter((file) =>
        PROVIDER_IMPORT.test(readFileSync(path.join(ROOT, file), "utf8"))
      )

    expect(
      offenders,
      "rendering code must go through getContentSource(), never a provider"
    ).toEqual([])
  })

  it("defines the public-media rights rule once", () => {
    // One predicate, used by both providers and by the Payload publish hook:
    // the seam and the admin must never disagree about what may be published.
    const definers = allSourceFiles().filter((file) =>
      /export function mediaRightsCleared\b/.test(
        readFileSync(path.join(ROOT, file), "utf8")
      )
    )
    expect(
      definers,
      "the media-rights predicate must have exactly one definition"
    ).toEqual([path.join("lib", "content", "media-rights.ts")])

    for (const file of [
      path.join("lib", "content", "providers", "fixture.ts"),
      path.join("lib", "content", "providers", "cms.ts"),
      path.join("lib", "payload", "media-rights.ts"),
    ]) {
      expect(
        readFileSync(path.join(ROOT, file), "utf8"),
        `${file} must use the shared media-rights predicate`
      ).toMatch(/mediaRightsCleared/)
    }
  })

  /**
   * The rubrique-page module is the one home of the page copy rule: the gate,
   * the missing-document 404, the non-empty title and the SEO resolution all
   * happen in the same call. Same shape as the media-rights guard above — a
   * second definition is a structural regression, not a behaviour change.
   */
  it("defines the rubrique-page copy rule once", () => {
    const definers = allSourceFiles().filter((file) =>
      /export async function getPublishedRubriquePage\b/.test(
        readFileSync(path.join(ROOT, file), "utf8")
      )
    )
    expect(
      definers,
      "the rubrique-page copy rule must have exactly one definition"
    ).toEqual([path.join("lib", "site", "rubrique-page.ts")])
  })

  it("keeps the copy rule out of the route files", () => {
    // Same shape as the media-rights guard: the copy rule must have no second
    // definition under app/. A route that reads a page document or resolves
    // page-derived SEO itself has lifted the rule back into its file. The legal
    // pages' code-owned SEO (a path only) is a different mechanism, #28.
    const COPY_RULE =
      /\bgetPageDocument\s*\(|resolvePageSeo\s*\(\s*\{[^}]*\b(?:phrase|description)\s*:/
    const offenders = sourceFiles("app").filter((file) =>
      COPY_RULE.test(readFileSync(path.join(ROOT, file), "utf8"))
    )
    expect(
      offenders,
      "no file under app/ may define the rubrique page copy rule a second time"
    ).toEqual([])
  })

  it("removes the obsolete page ceremony", () => {
    // #44 deletes the page-context helper, its context type and the one-line
    // page-content pass-through; the seam read now lives in the module.
    const obsoleteFiles = [
      path.join("lib", "site", "page-context.ts"),
      path.join("lib", "site", "page-content.ts"),
    ].filter((file) => existsSync(path.join(ROOT, file)))
    expect(
      obsoleteFiles,
      "the page context and the seam pass-through must be gone"
    ).toEqual([])

    const leftovers = allSourceFiles().filter((file) =>
      /\bgetRubriquePageContext\b|\bRubriquePageContextOptions\b|\bPageContext\b|\bphraseFromDocument\b|@\/lib\/site\/page-(?:context|content)/.test(
        readFileSync(path.join(ROOT, file), "utf8")
      )
    )
    expect(
      leftovers,
      "no obsolete helper, context type, pass-through option or import may remain"
    ).toEqual([])
  })

  it("keeps every frontend page behind the right publication gate", () => {
    const publicPages = sourceFiles(path.join("app", "(frontend)")).filter((file) =>
      file.endsWith(`${path.sep}page.tsx`)
    )
    const frontend = path.join("app", "(frontend)")
    const rubriquePages = [
      path.join(frontend, "page.tsx"),
      path.join(frontend, "a-propos", "page.tsx"),
      path.join(frontend, "domaines-activite", "page.tsx"),
      path.join(frontend, "realisations", "page.tsx"),
      path.join(frontend, "contact", "page.tsx"),
      path.join(frontend, "carrieres", "page.tsx"),
    ].sort()

    expect(publicPages.length, "expected the P1 route pages to exist").toBeGreaterThan(0)

    // Exactly the six P1 rubrique pages obtain their complete page (gate,
    // document, copy and SEO) from the module. A seventh caller, or a P1 route
    // that bypasses the module, is a structural regression.
    const moduleCallers = publicPages.filter((file) =>
      /\bawait\s+getPublishedRubriquePage\(/.test(
        readFileSync(path.join(ROOT, file), "utf8")
      )
    )
    expect(
      moduleCallers.sort(),
      "exactly the six P1 rubrique pages must obtain their page through the module"
    ).toEqual(rubriquePages)

    const bypassing = rubriquePages.filter((file) =>
      /requirePublished(?:Rubrique|Domain|CaseStudy)\(/.test(
        readFileSync(path.join(ROOT, file), "utf8")
      )
    )
    expect(
      bypassing,
      "a P1 rubrique page must not lift the direct gate back into its route file"
    ).toEqual([])

    // Every other page keeps its explicit render-side guard: the two legal
    // pages, the domain [slug] route and the gated case-study family.
    const unguarded = publicPages
      .filter((file) => !rubriquePages.includes(file))
      .filter((file) =>
        !/requirePublished(?:Rubrique|Domain|CaseStudy)\(/.test(
          readFileSync(path.join(ROOT, file), "utf8")
        )
      )
    expect(
      unguarded,
      "every non-rubrique page must call its requirePublished*() guard"
    ).toEqual([])
  })
})

/**
 * The rubrique registry is the single source of the Payload content map (#30).
 *
 * The CMS side must stay loadable by the Payload CLI without the app graph, so
 * it cannot import the seam-backed registry in `lib/site/rubriques.ts`. It
 * derives its admin labels and tier gates from the pure registry
 * (`lib/site/rubrique-registry.ts`) instead. These guards fail if a literal
 * mirror is reintroduced — the previous comment-only claim let the two copies
 * drift with nothing in the database-free gate to catch it.
 */
describe("rubrique registry single source", () => {
  it("derives the Payload content map from the pure registry", () => {
    const keys = RUBRIQUE_REGISTRY.map((entry) => entry.key)
    expect(Object.keys(RUBRIQUE_TIERS)).toEqual(keys)
    expect(Object.keys(RUBRIQUE_LABELS)).toEqual(keys)

    for (const entry of RUBRIQUE_REGISTRY) {
      expect(RUBRIQUE_TIERS[entry.key], `tier of ${entry.key}`).toBe(entry.tier)
      expect(RUBRIQUE_LABELS[entry.key], `admin label of ${entry.key}`).toBe(
        entry.adminLabel
      )
    }
  })

  it("keeps the registry the one literal definition", () => {
    const registry = readFileSync(
      path.join(ROOT, "lib", "site", "rubrique-registry.ts"),
      "utf8"
    )
    // Pure data module: no Next/Payload import and no content-seam door.
    expect(registry, "the registry must stay Next-free").not.toMatch(
      /\bfrom\s+["']next(?:\/|["'])/
    )
    expect(registry, "the registry must stay Payload-free").not.toMatch(
      /\bfrom\s+["'](?:payload|@payloadcms\/)/
    )
    expect(registry, "the registry must not open the content seam").not.toMatch(
      /\bgetContentSource\b/
    )

    const rubriques = readFileSync(
      path.join(ROOT, "lib", "site", "rubriques.ts"),
      "utf8"
    )
    expect(
      rubriques,
      "lib/site/rubriques.ts must derive from the registry"
    ).toMatch(/from\s+["']@\/lib\/site\/rubrique-registry["']/)
    expect(
      rubriques,
      "RUBRIQUES must reference the registry, not a literal copy"
    ).not.toMatch(/export const RUBRIQUES[^=]*=\s*\[/)

    const contentMap = readFileSync(
      path.join(ROOT, "lib", "payload", "content-map.ts"),
      "utf8"
    )
    expect(
      contentMap,
      "the Payload content map must derive from the registry"
    ).toMatch(/from\s+["']\.\.\/site\/rubrique-registry["']/)
    expect(
      contentMap,
      "RUBRIQUE_TIERS must be derived, never a literal mirror"
    ).not.toMatch(/RUBRIQUE_TIERS[^=]*=\s*\{/)
    expect(
      contentMap,
      "RUBRIQUE_LABELS must be derived, never a literal mirror"
    ).not.toMatch(/RUBRIQUE_LABELS[^=]*=\s*\{/)
  })
})

describe("root layout constraint (#29)", () => {  it("has no app/layout.tsx, so the Payload admin can own a root layout", () => {
    const rootLayout = path.join(ROOT, "app", "layout.tsx")
    expect(
      (() => {
        try {
          return statSync(rootLayout).isFile()
        } catch {
          return false
        }
      })(),
      "a root app/layout.tsx would break the embedded Payload admin (#29)"
    ).toBe(false)
  })

  it("keeps the global 404 document that replaces a root layout", () => {
    expect(statSync(path.join(ROOT, "app", "global-not-found.tsx")).isFile()).toBe(true)
  })
})

/**
 * The legal pages are a decision, not site content (ticket #28).
 *
 * These guards protect the acceptance criterion no served document can prove on
 * its own: the identity block and the approved copy are code-owned, so the CMS
 * admin can neither edit them nor make them disappear from the content source.
 * #30 re-verifies the admin surface; this test keeps the code boundary honest.
 */
describe("code-owned legal pages (#28)", () => {
  /*
   * The registered address and the general contact mailbox are public contact
   * facts: #26's Contact page publishes them in its own copy. The guard only
   * forbids the identity values that exist for the legal pages alone; the legal
   * page documents themselves must stay route markers (no copy at all), which
   * is what keeps their rendering out of the admin's reach.
   */
  const LEGAL_ONLY_VALUES = [
    "SOCIETE HAY 2010",
    "Registre du commerce : RC 87305",
    "RC 87305 — Tribunal de commerce de Rabat",
    "001459327000056",
    "15 000 000 MAD",
    "donnees@hay2010.ma",
  ]
  const SITE_FIXTURE = path.join("content", "fixtures", "site.json")

  it("keeps the legal identity and approved copy out of the content corpus", () => {
    // `content/fixtures/` is what the CMS provider seeds and what the fixture
    // provider serves: if a legal string lived here, the admin could edit it.
    const corpus = readSources(allFiles(path.join("content", "fixtures")))

    for (const value of LEGAL_ONLY_VALUES) {
      expect(
        corpus,
        `the content corpus must not carry the code-owned legal value "${value}"`
      ).not.toContain(value)
    }

    // The legal page documents register the route only: no blocks, title or
    // description, so there is no legal copy in the content source (#28).
    const site = JSON.parse(readFileSync(path.join(ROOT, SITE_FIXTURE), "utf8")) as {
      pages: Record<string, unknown>
    }
    const legalDocuments = ["mentions-legales", "politique-de-confidentialite"].map(
      (key) => site.pages[key]
    )
    expect(
      legalDocuments,
      "the legal page documents must stay empty route markers (#28)"
    ).toEqual([{ blocks: [] }, { blocks: [] }])
  })

  it("keeps the code-owned legal modules off the content seam", () => {
    const modules = sourceFiles(path.join("lib", "legal"))
    expect(modules.length, "lib/legal/ must hold the legal data").toBeGreaterThan(0)

    const offenders = modules.filter((file) =>
      /from\s+["']@\/lib\/content/.test(
        readFileSync(path.join(ROOT, file), "utf8")
      )
    )
    expect(
      offenders,
      "lib/legal/ must never read the content source: the admin cannot feed it"
    ).toEqual([])
  })

  it("renders both legal pages from lib/legal, behind the publication gate", () => {
    const pages = [
      path.join("app", "(frontend)", "mentions-legales", "page.tsx"),
      path.join("app", "(frontend)", "politique-de-confidentialite", "page.tsx"),
    ]

    for (const file of pages) {
      const content = readFileSync(path.join(ROOT, file), "utf8")
      expect(content, `${file} must import the code-owned legal data`).toMatch(
        /from\s+["']@\/lib\/legal["']/
      )
      expect(
        content,
        `${file} must not read legal copy or metadata from the content source`
      ).not.toMatch(/@\/lib\/content/)
      expect(
        content,
        `${file} must still run the render-side publication gate first`
      ).toMatch(/requirePublishedRubrique\(/)
    }
  })
})
