import { spawnSync } from "node:child_process"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs"
import os from "node:os"
import path from "node:path"

import * as yaml from "js-yaml"
import ts from "typescript"
import { describe, expect, it } from "vitest"

import siteFixture from "../content/fixtures/site"
import p1Scenario from "../content/fixtures/scenarios/p1"
import p2Scenario from "../content/fixtures/scenarios/p2"
import p3Scenario from "../content/fixtures/scenarios/p3"
import p1GatesClosedScenario from "../content/fixtures/scenarios/p1-gates-closed"
import p1RecrutementScenario from "../content/fixtures/scenarios/p1-recrutement"
import p1HeroImageScenario from "../content/fixtures/scenarios/p1-hero-image"
import p1PortfolioScenario from "../content/fixtures/scenarios/p1-portfolio"
import { CONTENT_BLOCK_KINDS } from "../lib/content/model"
import { EXPECTED_MIGRATION_NAMES } from "../lib/ops/schema-readiness"
import { RUBRIQUE_LABELS, RUBRIQUE_TIERS } from "../lib/payload/content-map"
import {
  MEDIA_PUBLIC_HOST,
  MEDIA_PUBLIC_ORIGIN,
} from "../lib/payload/media-host"
import { RUBRIQUE_REGISTRY } from "../lib/site/rubrique-registry"

/**
 * Architecture guards — the repository's structural decisions; not HTTP assertions.
 *
 * The suite owns the content seam and layout constraint, plus CI gate topology,
 * workflow shell, dependency and release gates, branch rulesets, the image
 * supply chain, security automation, documentation integrity and GHCR
 * retention. It runs as a filesystem/workflow check in the same Vitest runner.
 *
 * Describe names, in file order (grep -n "describe(" finds each):
 * content seam architecture · dependency upkeep (#121) · honest deploy and watchdog (#120) ·
 * dependency and secret gate (#123) · runtime configuration architecture · rubrique registry single source ·
 * root layout constraint (#29) · code-owned legal pages (#28) · documentation integrity (#46/#55) ·
 * production Compose stack (#76) · object storage architecture (ADR-0004) · operator media cache procedure (ADR-0004) ·
 * build-vs-runtime seam (#80) · conditioned-element architecture (#97) · channel gates (#98) · release path (#105) ·
 * CI gate topology (#114) · required aggregate check (#115) · deploy and rollback share one queue (#118) ·
 * pinned runtime and base images (#111) · documentation-only change scope (#116) · image supply chain (#125) ·
 * repository security automation evidence (#113) · main branch ruleset evidence (#117) ·
 * scheduled image and posture scan (#124) · registry retention (#126)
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

/** Compare dotted numeric versions without normalising away missing parts. */
function atLeast(left: string, right: string): boolean {
  const a = left.split(".").map(Number)
  const b = right.split(".").map(Number)
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0)
    if (difference !== 0) return difference > 0
  }
  return true
}

/** `from "payload"`, `from "@payloadcms/next"`, etc. */
const CMS_IMPORT = /\bfrom\s+["'](?:payload|@payloadcms\/[^"']*)["']/

/**
 * Payload-owned modules (ticket #29), exempt from the "no CMS import" rule
 * because they are the CMS side, not rendering code:
 * - the content provider that implements the seam;
 * - the admin/config helpers (`lib/payload/`) and the collections/access files
 *   are loaded by `payload.config.ts` only;
 * - `app/(payload)` is Payload's own admin and REST/GraphQL surface;
 * - `components/admin/client-logos/` holds the custom Logo client admin fields
 *   (the preview uses `@payloadcms/ui` form hooks, #72). They run only inside
 *   the admin, never in the public site's render tree. The exemption is scoped
 *   to that one directory: any other admin component must still justify itself
 *   here instead of silently escaping the guard.
 * - `lib/auth/` and `components/admin/auth/` are the Better Auth
 *   authentication layer (both staff and Espace client server config, hooks
 *   and provisioning) and the back-office login/logout views. They serve
 *   `/api/auth/*`, `/api/client-auth/*` and `/admin/login` and never enter the
 *   public render tree.
 * - `components/admin/presence-map/` holds the custom interactive MapLibre
 *   authoring fields, GeoJSON/KML import helper, and anonymised-mode notice
 *   for the Carte de présence (#231, ADR-0014). They run only inside the
 *   Payload admin and never enter the public render tree.
 * No `app/(frontend)`, other component or other lib file may be added here.
 */
const CMS_OWNED_PREFIXES = [
  "lib/content/providers/",
  "lib/payload/",
  "lib/auth/",
  "app/(payload)/",
  "components/admin/client-logos/",
  "components/admin/auth/",
  "components/admin/presence-map/",
]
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

  /**
   * The Accueil trust strip (#68/#69, ADR-0003) reads Logo client through the
   * one content seam, like every other content family. These guards protect
   * the structure a served document cannot show: the route and the band never
   * import a provider or Payload, the component receives plain seam records,
   * and the read has exactly one home in the site layer.
   */
  it("reads Logos client only through the site-layer seam helper", () => {
    const helperFile = path.join("lib", "site", "client-logos.ts")
    const pageFile = path.join("app", "(frontend)", "page.tsx")
    const componentFile = path.join("components", "home", "home-client-logos.tsx")

    const helper = readFileSync(path.join(ROOT, helperFile), "utf8")
    expect(helper, "the helper must open the content seam").toMatch(
      /\bgetContentSource\(/
    )
    expect(helper, "the helper must call the seam method").toMatch(
      /\bsource\.getClientLogos\(/
    )
    expect(helper, "the site layer must not import Payload").not.toMatch(
      CMS_IMPORT
    )

    // The Accueil route owns the single seam read of the render pass (#43).
    const pageSource = readFileSync(path.join(ROOT, pageFile), "utf8")
    expect(pageSource, "the route must use the site-layer helper").toMatch(
      /from\s+["']@\/lib\/site\/client-logos["']/
    )
    expect(pageSource, "the route must await the seam read").toMatch(
      /\bgetClientLogos\(\)/
    )
    expect(pageSource, "the route must not reach a provider").not.toMatch(
      PROVIDER_IMPORT
    )

    // The band receives plain records: no CMS, no provider, no second read.
    const component = readFileSync(path.join(ROOT, componentFile), "utf8")
    expect(component, "the band must not import Payload").not.toMatch(CMS_IMPORT)
    expect(component, "the band must not import a provider").not.toMatch(
      PROVIDER_IMPORT
    )
    expect(
      component,
      "the band must not open the seam itself: the page passes the records"
    ).not.toMatch(/\bgetContentSource\b/)
    expect(
      component,
      "the band only imports the seam record type"
    ).toMatch(
      /import\s+type\s*\{[^}]*\bClientLogo\b[^}]*\}\s*from\s+["']@\/lib\/content\/types["']/
    )
  })

  it("defines the client-logos read once", () => {
    const definers = allSourceFiles().filter((file) =>
      /export const getClientLogos\b/.test(
        readFileSync(path.join(ROOT, file), "utf8")
      )
    )
    expect(
      definers,
      "the Logo client seam read must have exactly one definition"
    ).toEqual([path.join("lib", "site", "client-logos.ts")])
  })

  it("defines the public-media rights rule once", () => {
    // One predicate, used by both providers, plus one shared decision that
    // delegates to it and is what the Payload hook consumes: the seam and the
    // admin must never disagree about what may be published. The guards match
    // call sites (`name(`), never a bare name in prose: a comment must not be
    // able to satisfy a "uses the rule" assertion.
    const seamFile = path.join("lib", "content", "media-rights.ts")
    const definers = allSourceFiles().filter((file) =>
      /export function mediaRightsCleared\b/.test(
        readFileSync(path.join(ROOT, file), "utf8")
      )
    )
    expect(
      definers,
      "the media-rights predicate must have exactly one definition"
    ).toEqual([seamFile])

    const decisionDefiners = allSourceFiles().filter((file) =>
      /export function mediaEligibility\b/.test(
        readFileSync(path.join(ROOT, file), "utf8")
      )
    )
    expect(
      decisionDefiners,
      "the shared media decision must have exactly one definition"
    ).toEqual([seamFile])

    const seam = readFileSync(path.join(ROOT, seamFile), "utf8")
    expect(
      seam,
      "mediaEligibility must delegate to the one predicate, not re-derive it"
    ).toMatch(
      /export function mediaEligibility\b[\s\S]*?mediaRightsCleared\(rights\)/
    )
    expect(
      seam,
      "lib/content/media-rights.ts must have zero runtime imports (only import type)"
    ).not.toMatch(/^\s*import\s+(?!type\b)/m)
    expect(
      seam,
      "lib/content/media-rights.ts must have zero runtime re-exports (only export type ... from)"
    ).not.toMatch(
      /^\s*export\s+(?!type\b)(?:\*(?:\s+as\s+\w+)?|\{[^}]*\})\s*from\s+["']/m
    )
    expect(
      seam,
      "lib/content/media-rights.ts must not use dynamic import() or require()"
    ).not.toMatch(/\b(?:import|require)\s*\(/)
    for (const payloadField of [
      "rightsStatus",
      "rightsBasis",
      "rightsReference",
    ]) {
      expect(
        seam,
        `lib/content/media-rights.ts must not contain Payload field name ${payloadField}`
      ).not.toMatch(new RegExp(`\\b${payloadField}\\b`))
    }

    // The fixture provider applies the seam predicate itself…
    const fixtureFile = path.join("lib", "content", "providers", "fixture.ts")
    expect(
      readFileSync(path.join(ROOT, fixtureFile), "utf8"),
      `${fixtureFile} must call the shared media-rights predicate`
    ).toMatch(/mediaRightsCleared\(/)

    // …the Payload-row eligibility module is the sole evaluator, delegates to
    // the shared decision, and stays free of Payload/Next/React runtime imports…
    const payloadEligibilityFile = path.join(
      "lib",
      "payload",
      "media-eligibility.ts"
    )
    const evaluatorDefiners = allSourceFiles().filter((file) =>
      /export function evaluatePayloadMediaRights\b/.test(
        readFileSync(path.join(ROOT, file), "utf8")
      )
    )
    expect(
      evaluatorDefiners,
      "the Payload-row media evaluator must have exactly one definition"
    ).toEqual([payloadEligibilityFile])

    const payloadEligibility = readFileSync(
      path.join(ROOT, payloadEligibilityFile),
      "utf8"
    )
    expect(
      payloadEligibility,
      "evaluatePayloadMediaRights must call the shared media decision"
    ).toMatch(/mediaEligibility\(/)
    expect(
      payloadEligibility,
      "lib/payload/media-eligibility.ts must not import payload, @payloadcms/*, next, react, lib/site or lib/content/providers"
    ).not.toMatch(
      /\b(?:from\s+|import\s*\(\s*|import\s+|require\s*\(\s*)["'](?:payload(?:\/[^"']*)?|@payloadcms\/[^"']*|next(?:\/[^"']*)?|react(?:\/[^"']*)?|(?:@\/|(?:\.\.?\/)+)?(?:lib\/)?(?:site|content\/providers)(?:\/[^"']*)?)["']/
    )

    // …and both the Payload hooks and the CMS content adapter delegate to
    // evaluatePayloadMediaRights with no duplicate Payload-row rights mapping.
    for (const file of [
      path.join("lib", "payload", "media-rights.ts"),
      path.join("lib", "content", "providers", "cms.ts"),
    ]) {
      const source = readFileSync(path.join(ROOT, file), "utf8")
      // Ignore the populated-object presence guard (`typeof document.rightsStatus === "string"`),
      // which checks whether the relation is already hydrated rather than mapping rights.
      const withoutPresenceGuard = source.replace(
        /\btypeof\s+[\w.]+\.rightsStatus\s*===\s*["']string["']/g,
        ""
      )
      expect(
        source,
        `${file} must call evaluatePayloadMediaRights`
      ).toMatch(/evaluatePayloadMediaRights\(/)
      for (const forbidden of [
        /\brightsBasis\s*(?:===|!==)/,
        /\brightsStatus\s*(?:===|!==)/,
        /\bswitch\s*\([^)]*\b(?:rightsBasis|rightsStatus|releaseStatus)\b/,
        /\brightsReference\s*(?:\?\.|\.)?trim\s*\(/,
        /\breleaseStatus\s+as\b/,
      ]) {
        expect(
          withoutPresenceGuard,
          `${file} must not duplicate Payload-row rights mapping (${forbidden})`
        ).not.toMatch(forbidden)
      }
    }

    const payloadHooks = readFileSync(
      path.join(ROOT, "lib", "payload", "media-rights.ts"),
      "utf8"
    )
    for (const forbidden of [
      "toSeamRights",
      "mediaRightsProblems",
      "mediaIsCleared",
    ]) {
      expect(
        payloadHooks,
        `lib/payload/media-rights.ts must not define or keep ${forbidden}`
      ).not.toMatch(new RegExp(`\\b${forbidden}\\b`))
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
 * Publication decision boundary (#166–#167, ADR-0008).
 *
 * The decision module is pure: no Next.js, Payload, React, content seam or
 * content adapter import, and no I/O. Its only imports are the type contract
 * and the code-owned registries (identity/structure). Only the fixture adapter
 * supplies the test-only scenario policy; production consumers get the fixed
 * production policy from the seam and cannot pass a policy of their own.
 */
describe("publication decision boundary (#166–#167)", () => {
  const DECISION = path.join("lib", "content", "publication-decision.ts")

  it("keeps the decision module pure: no framework, seam, adapter or I/O import", () => {
    const source = readFileSync(path.join(ROOT, DECISION), "utf8")
    const imports = [...source.matchAll(/\bfrom\s+["']([^"']+)["']/g)]
      .map((match) => match[1])
      .sort()
    expect(imports).toEqual(
      ["./types", "../site/rubrique-registry", "../site/domaine-registry"].sort()
    )
    expect(source, "the decision must not touch the clock or the environment").not.toMatch(
      /\b(?:Date\.now|new Date|process\.|fetch\(|readFile|writeFile)/
    )
    expect(source, "the decision must stay synchronous and I/O-free").not.toMatch(
      /\b(?:async|await)\b/
    )
  })

  it("lets only the fixture adapter supply the scenario policies and policy set", () => {
    const users = allSourceFiles()
      .filter((file) => file !== DECISION)
      .filter((file) =>
        /\b(?:(?:scenario|getFixture)(?:Rubrique|Domaine|Realisation|Actualite|OffreEmploi)PublicationPolicy|(?:getFixture|scenario)PublicationPolicySet)\b/.test(
          readFileSync(path.join(ROOT, file), "utf8")
        )
      )
      .sort()
    expect(users, "the scenario policy is fixture-adapter-only").toEqual([
      path.join("lib", "content", "index.ts"),
      path.join("lib", "content", "providers", "fixture.ts"),
    ])
  })
})

/**
 * Publication reading and rules seams (#203/#205, ADR-0008).
 *
 * The deepened seams stay inside the content seam: neither imports Payload, a
 * provider or a CMS client. The rules seam stays synchronous and React-free so
 * the database-free proxy can resolve the active policy set synchronously and
 * catch RuntimeConfigError. The Rubrique site module, route gate and request
 * proxy delegate to the new seams rather than assembling snapshots, evaluating
 * the decision or reading legacy policy getters themselves.
 */
describe("publication reading seam boundary (#203/#205)", () => {
  const SEAM_FILES = [
    path.join("lib", "content", "publication-subject.ts"),
    path.join("lib", "content", "publication-rules.ts"),
    path.join("lib", "content", "publication-reading.ts"),
  ]

  it("keeps the new Publication seams database-free and behind the content seam", () => {
    for (const file of SEAM_FILES) {
      const source = readFileSync(path.join(ROOT, file), "utf8")
      expect(source, `${file} must not import Payload`).not.toMatch(CMS_IMPORT)
      expect(source, `${file} must not import a content provider`).not.toMatch(
        PROVIDER_IMPORT
      )
    }

    const rules = readFileSync(
      path.join(ROOT, "lib", "content", "publication-rules.ts"),
      "utf8"
    )
    expect(rules, "the rules seam must stay synchronous").not.toMatch(
      /\b(?:async|await)\b/
    )
    expect(rules, "the rules seam must not import React").not.toMatch(
      /from\s+["']react["']/
    )
    expect(rules, "the rules seam must not import Next").not.toMatch(
      /from\s+["']next(?:\/[^"']*)?["']/
    )
    expect(rules, "the rules seam must not resolve a ContentSource").not.toMatch(
      /\bgetContentSource\b|\bread[A-Za-z]+Snapshots\b/
    )
    expect(rules, "the rules seam resolves the active policy set synchronously").toMatch(
      /\bgetPublicationPolicySet\(\)/
    )

    const reading = readFileSync(
      path.join(ROOT, "lib", "content", "publication-reading.ts"),
      "utf8"
    )
    expect(
      reading,
      "the runtime reader binding must be per-request React cache()"
    ).toMatch(/import\s+\{\s*cache\s*\}\s+from\s+["']react["']/)
    expect(reading).toMatch(/\bexport const getPublicationReader\s*=\s*cache\(/)
    expect(reading, "the reader must not cache across requests").not.toMatch(
      /\bunstable_cache\b/
    )
  })

  it("routes the Rubrique site module, route gate and proxy through the deepened seams", () => {
    const read = (file: string) => readFileSync(path.join(ROOT, file), "utf8")
    const OLD_POLICY_GETTER =
      /\bget(?:Rubrique|Domaine|Realisation|OffreEmploi|Actualite)PublicationPolicy\b/

    const rubriques = read(path.join("lib", "site", "rubriques.ts"))
    expect(rubriques, "rubriques must use the reader seam").toMatch(
      /from\s+["']@\/lib\/content\/publication-reading["']/
    )
    expect(rubriques, "rubriques must read through getPublicationReader()").toMatch(
      /\bgetPublicationReader\(\)\.(?:read|list)\(/
    )
    expect(rubriques, "rubriques must not assemble snapshots").not.toMatch(
      /\bgetContentSource\b|\bevaluatePublication\b/
    )
    expect(rubriques, "rubriques must not read legacy policy getters").not.toMatch(
      OLD_POLICY_GETTER
    )

    const routeGate = read(path.join("lib", "site", "route-gate.ts"))
    expect(routeGate, "route-gate must use the rules seam").toMatch(
      /from\s+["']@\/lib\/content\/publication-rules["']/
    )
    expect(routeGate, "route-gate must ask checkRules synchronously").toMatch(
      /\bgetPublicationRules\(\)\.checkRules\(/
    )
    expect(routeGate, "route-gate must not evaluate the decision itself").not.toMatch(
      /\bevaluatePublication\b|\bgetContentSource\b/
    )
    expect(routeGate, "route-gate must not read legacy policy getters").not.toMatch(
      OLD_POLICY_GETTER
    )

    const proxySource = read("proxy.ts")
    expect(proxySource, "proxy must use the rules seam").toMatch(
      /from\s+["']@\/lib\/content\/publication-rules["']/
    )
    expect(proxySource, "proxy must ask checkRules for Actualités").toMatch(
      /\bgetPublicationRules\(\)\.checkRules\(/
    )
    expect(
      proxySource,
      "proxy must not import the pure evaluator or legacy policy getter"
    ).not.toMatch(
      /from\s+["']@\/lib\/content\/publication-decision["']|\bevaluatePublication\b/
    )
    expect(proxySource, "proxy must not read legacy policy getters").not.toMatch(
      OLD_POLICY_GETTER
    )
    expect(proxySource, "proxy must stay database-free").not.toMatch(
      /\bgetContentSource\b|@\/lib\/content\/publication-reading["']/
    )
    expect(proxySource, "proxy must not import the content entrypoint").not.toMatch(
      /from\s+["']@\/lib\/content["']/
    )
  })

  it("keeps the CMS adapter completely decision-free and link-filter free (#208)", () => {
    const cms = readFileSync(
      path.join(ROOT, "lib", "content", "providers", "cms.ts"),
      "utf8"
    )
    expect(
      cms,
      "the CMS adapter must not import the pure Publication decision"
    ).not.toMatch(
      /publication-decision|\bevaluatePublication\b|\brubriqueSubject\b/
    )
    expect(
      cms,
      "the CMS adapter must not import AsyncLocalStorage"
    ).not.toMatch(/\bAsyncLocalStorage\b|node:async_hooks/)
    for (const retired of [
      "publishedLink",
      "rubriqueDecisionOf",
      "mappingRubriques",
    ]) {
      expect(cms, `the CMS adapter must not contain ${retired}`).not.toContain(
        retired
      )
    }
  })

  it("exposes one PublicationPolicySet seam and retires the ten per-family getters (#208)", () => {
    const seam = readFileSync(
      path.join(ROOT, "lib", "content", "index.ts"),
      "utf8"
    )
    const fixture = readFileSync(
      path.join(ROOT, "lib", "content", "providers", "fixture.ts"),
      "utf8"
    )
    expect(seam, "the content seam exports the active policy set").toMatch(
      /export function getPublicationPolicySet\(\): PublicationPolicySet/
    )
    expect(fixture, "the fixture adapter exports its one policy-set builder").toMatch(
      /export function getFixturePublicationPolicySet\(\): PublicationPolicySet/
    )
    expect(
      seam,
      "the five content-seam per-family policy getters are retired"
    ).not.toMatch(
      /\bget(?:Rubrique|Domaine|Realisation|OffreEmploi|Actualite)PublicationPolicy\b/
    )
    expect(
      fixture,
      "the five fixture per-family policy getters are retired"
    ).not.toMatch(
      /\bgetFixture(?:Rubrique|Domaine|Realisation|OffreEmploi|Actualite)PublicationPolicy\b/
    )
  })

  it("routes every site publication module and the sitemap through the reader or rules seam (#208)", () => {
    const read = (file: string) => readFileSync(path.join(ROOT, file), "utf8")
    const OLD_POLICY_GETTER =
      /\bget(?:Rubrique|Domaine|Realisation|OffreEmploi|Actualite)PublicationPolicy\b/
    const SNAPSHOT_READ = /\bread[A-Z]\w*Snapshots\b/

    for (const file of [
      path.join("lib", "site", "rubriques.ts"),
      path.join("lib", "site", "domaines.ts"),
      path.join("lib", "site", "projects.ts"),
      path.join("lib", "site", "careers.ts"),
    ]) {
      const source = read(file)
      expect(source, `${file} must import the reader seam`).toMatch(
        /from\s+["']@\/lib\/content\/publication-reading["']/
      )
      expect(source, `${file} must use getPublicationReader()`).toMatch(
        /\bgetPublicationReader\(\)\.(?:read|list)\(/
      )
      expect(source, `${file} must not evaluate the decision directly`).not.toMatch(
        /\bevaluatePublication\b/
      )
      expect(source, `${file} must not assemble snapshots`).not.toMatch(
        SNAPSHOT_READ
      )
      expect(source, `${file} must not read legacy policy getters`).not.toMatch(
        OLD_POLICY_GETTER
      )
    }
    for (const file of [
      path.join("lib", "site", "rubriques.ts"),
      path.join("lib", "site", "domaines.ts"),
    ]) {
      expect(
        read(file),
        `${file} must not reach the content source directly`
      ).not.toMatch(/\bgetContentSource\b/)
    }

    const routeGate = read(path.join("lib", "site", "route-gate.ts"))
    expect(routeGate, "route-gate must use the rules seam").toMatch(
      /from\s+["']@\/lib\/content\/publication-rules["']/
    )
    expect(routeGate, "route-gate must ask checkRules synchronously").toMatch(
      /\bgetPublicationRules\(\)\.checkRules\(/
    )
    expect(routeGate, "route-gate must stay rules-only").not.toMatch(
      /\bevaluatePublication\b|\bgetContentSource\b/
    )
    expect(routeGate, "route-gate must not assemble snapshots").not.toMatch(
      SNAPSHOT_READ
    )
    expect(routeGate, "route-gate must not read legacy policy getters").not.toMatch(
      OLD_POLICY_GETTER
    )
    expect(routeGate, "route-gate must not import React").not.toMatch(
      /from\s+["']react["']/
    )
    expect(
      routeGate,
      "route-gate must import route constants from the pure routes module"
    ).toMatch(/from\s+["']@\/lib\/site\/routes["']/)
    expect(
      routeGate,
      "route-gate must not import site modules that load React or the content source"
    ).not.toMatch(
      /from\s+["']@\/lib\/site\/(?:rubriques|domaines|projects|careers|actualites)["']/
    )
    expect(
      routeGate,
      "route-gate must not import Payload, React, Next or a content provider"
    ).not.toMatch(
      /from\s+["'](?:payload|@payloadcms\/|next(?:\/[^"']*)?|react)["']|@\/lib\/content\/providers\//
    )
    expect(
      routeGate,
      "route-gate must not import the state-aware reading seam"
    ).not.toMatch(/@\/lib\/content\/publication-reading/)

    const proxySource = read("proxy.ts")
    expect(proxySource, "proxy must stay rules-only").not.toMatch(
      /\bgetContentSource\b|@\/lib\/content\/publication-reading|@\/lib\/content["']/
    )
    expect(
      proxySource,
      "proxy must not import Payload, React or a content provider"
    ).not.toMatch(
      /from\s+["'](?:payload|@payloadcms\/|react)["']|@\/lib\/content\/providers\//
    )
    expect(proxySource, "proxy must not assemble snapshots").not.toMatch(
      SNAPSHOT_READ
    )
    expect(proxySource, "proxy must not read legacy policy getters").not.toMatch(
      OLD_POLICY_GETTER
    )

    const sitemapRoute = read(
      path.join("app", "(frontend)", "sitemap.ts")
    )
    expect(
      sitemapRoute,
      "the sitemap route must delegate to the injectable builder over the reader"
    ).toMatch(/\bbuildSiteSitemap\(\s*getPublicationReader\(\)\s*\)/)
    expect(sitemapRoute, "the sitemap must not read legacy site getters").not.toMatch(
      /\bgetContentSource\b|\bevaluatePublication\b|\bgetPublished(?:Rubriques|Domains|CaseStudies)\b/
    )
  })

  it("has retired every content-seam vi.mock from the publication suites (#208)", () => {
    const testsDir = path.join(ROOT, "tests")
    const publicationSuites = readdirSync(testsDir).filter((file) =>
      /^publication-.*\.test\.ts$/.test(file)
    )
    expect(publicationSuites.length).toBeGreaterThan(0)
    for (const file of publicationSuites) {
      const source = readFileSync(path.join(testsDir, file), "utf8")
      expect(
        source,
        `${file} must not module-mock the content seam or the reader`
      ).not.toMatch(/\bvi\.(?:mock|doMock)\s*\(/)
    }
    for (const file of readdirSync(testsDir).filter((entry) =>
      entry.endsWith(".test.ts")
    )) {
      const source = readFileSync(path.join(testsDir, file), "utf8")
      expect(
        source,
        `${file} must not mock @/lib/content`
      ).not.toMatch(
        /\bvi\.(?:mock|doMock)\s*\(\s*["']@\/lib\/content["']/
      )
    }
  })

  it("keeps each publication site module free of its own cache; the reader binding is the only render-pass coalescer (#203)", () => {
    for (const file of [
      path.join("lib", "site", "rubriques.ts"),
      path.join("lib", "site", "domaines.ts"),
      path.join("lib", "site", "projects.ts"),
    ]) {
      const source = readFileSync(path.join(ROOT, file), "utf8")
      expect(source, `${file} must not import React`).not.toMatch(
        /from\s+["']react["']/
      )
      expect(
        source,
        `${file} must not wrap publication reads in cache()`
      ).not.toMatch(/\b(?:unstable_)?cache\s*\(/)
    }
  })

  it("retires the synchronous Actualité compatibility helper and pass-through site wrapper (#203)", () => {
    expect(existsSync(path.join(ROOT, "lib", "site", "actualites.ts"))).toBe(
      false
    )
    const reading = readFileSync(
      path.join(ROOT, "lib", "content", "publication-reading.ts"),
      "utf8"
    )
    expect(reading).not.toMatch(/\bevaluateActualiteCandidate\b/)
    const types = readFileSync(
      path.join(ROOT, "lib", "content", "types.ts"),
      "utf8"
    )
    expect(types).not.toMatch(/\bActualiteCandidate\b/)
  })
})

/**
 * Dependency upkeep (#121).
 *
 * Dependabot opens one grouped pull request per ecosystem each week, and the
 * auto-merge workflow only enables merge for development dependencies and
 * GitHub Actions. The label is the seven-day review marker; it is applied to
 * every Dependabot pull request, eligible or not. Production, Payload and
 * Next/React stay manual.
 */
describe("dependency upkeep (#121)", () => {
  const DEPENDABOT = path.join(ROOT, ".github", "dependabot.yml")
  const AUTO_MERGE = path.join(
    ROOT,
    ".github",
    "workflows",
    "dependabot-auto-merge.yml"
  )

  interface DependabotUpdate {
    "package-ecosystem"?: string
    schedule?: { interval?: string }
    groups?: Record<string, { patterns?: string[]; "dependency-type"?: string }>
    labels?: string[]
  }

  interface DependabotConfig {
    version?: number
    updates?: DependabotUpdate[]
  }

  it("opens one grouped weekly update per ecosystem", () => {
    const config = yaml.load(readFileSync(DEPENDABOT, "utf8")) as DependabotConfig
    expect(config.version).toBe(2)
    const ecosystems = (config.updates ?? []).map(
      (update) => update["package-ecosystem"]
    )
    expect(ecosystems.sort()).toEqual(["github-actions", "npm"])
    for (const update of config.updates ?? []) {
      expect(update.schedule?.interval, "weekly cadence").toBe("weekly")
      expect(update.groups, "a grouped update").toBeDefined()
      expect(update.labels, "the seven-day label").toContain(
        "merge-or-waive-7d"
      )
    }
    const npm = (config.updates ?? []).find(
      (update) => update["package-ecosystem"] === "npm"
    )
    expect(Object.keys(npm?.groups ?? {}).sort()).toEqual([
      "development",
      "next-react",
      "payload",
      "production",
    ])
  })

  it("auto-merges only dependabot dev/actions updates and labels every PR", () => {
    const workflow = readFileSync(AUTO_MERGE, "utf8")
    expect(workflow).toContain("github.actor == 'dependabot[bot]'")
    expect(workflow).toContain("scripts/dependabot-automerge.mjs")
    expect(workflow).toContain("gh pr merge")
    expect(workflow).toContain("--auto --squash")
    expect(workflow).toContain("merge-or-waive-7d")
    expect(workflow).toContain("gh pr edit")

    const parsed = yaml.load(workflow) as {
      permissions?: Record<string, string>
      jobs?: Record<string, { permissions?: Record<string, string> }>
    }
    expect(parsed.permissions, "the workflow default token is read-only").toEqual(
      { contents: "read" }
    )
    expect(
      parsed.jobs?.["auto-merge"]?.permissions,
      "write scopes are limited to the auto-merge job"
    ).toEqual({
      contents: "write",
      "pull-requests": "write",
      issues: "write",
    })
  })
})

/**
 * Honest deploy and watchdog state (#120).
 *
 * A job-level `if` cannot read `secrets`, so configuration presence is decided
 * in `deploy-config` and `deploy` is skipped when it is absent. The watchdog's
 * deadline is a repository-controlled date: before it, missing configuration is
 * a notice; on or after it, the script fails. Both are parsed here so a future
 * edit cannot quietly turn a skip back into a green check.
 */
describe("honest deploy and watchdog (#120)", () => {
  const CI = path.join(ROOT, ".github", "workflows", "ci.yml")
  const BACKUP = path.join(ROOT, ".github", "workflows", "backup.yml")

  interface Job {
    needs?: string | string[]
    if?: string
    outputs?: Record<string, string>
    "continue-on-error"?: boolean
  }

  interface Workflow {
    jobs: Record<string, Job>
  }

  function load(file: string): Workflow {
    return yaml.load(readFileSync(file, "utf8")) as Workflow
  }

  function needs(job: Job | undefined): string[] {
    if (!job?.needs) return []
    return (Array.isArray(job.needs) ? job.needs : [job.needs]).slice().sort()
  }

  it("skips the deploy when the configuration job reports absent", () => {
    const jobs = load(CI).jobs
    expect(jobs["deploy-config"], "deploy-config must exist").toBeDefined()
    expect(
      jobs["deploy-config"]?.outputs?.configured,
      "the configuration job must expose its decision"
    ).toContain("steps.config.outputs.configured")
    expect(needs(jobs.deploy), "deploy waits for the image and the decision").toEqual([
      "deploy-config",
      "image",
    ])
    expect(
      jobs.deploy?.if,
      "an unconfigured deploy must be skipped, not run"
    ).toContain("needs.deploy-config.outputs.configured == 'true'")
    expect(
      jobs.deploy?.["continue-on-error"],
      "continue-on-error would turn a skip back into a green check"
    ).toBeUndefined()
  })

  it("fails the watchdog after a stated deadline", () => {
    const dedent = readFileSync(BACKUP, "utf8")
    expect(dedent, "the deadline must be explicit").toContain("2027-01-31")
    expect(
      dedent,
      "the deadline must be decided by the testable script"
    ).toContain("scripts/check-backup-config-deadline.mjs")
    const workflow = load(BACKUP)
    expect(workflow.jobs.watchdog, "the watchdog job must exist").toBeDefined()
  })
})

/**
 * Dependencies and secrets in the merge check (#123).
 *
 * The audit gate runs inside `verify`; gitleaks is its own job because it needs
 * the full history but no Node install. Both are part of `CI required`. The
 * register and the audit gate are one pair: the gate reads the register, so a
 * missing register or a scanner that only turns green cannot pass.
 */
describe("dependency and secret gate (#123)", () => {
  const CI = path.join(ROOT, ".github", "workflows", "ci.yml")
  const GITLEAKS = path.join(ROOT, ".gitleaks.toml")
  const FIXTURE = path.join(
    ROOT,
    "tests",
    "fixtures",
    "secrets",
    "hay2010-test-token.txt"
  )

  interface Step {
    name?: string
    run?: string
  }

  interface Job {
    needs?: string | string[]
    steps?: Step[]
  }

  interface Workflow {
    jobs: Record<string, Job>
  }

  function workflow(): Workflow {
    return yaml.load(readFileSync(CI, "utf8")) as Workflow
  }

  it("runs the waiver validator and the audit gate inside verify", () => {
    const verify = workflow().jobs.verify
    const commands = (verify?.steps ?? []).map((step) => step.run ?? "").join("\n")
    expect(commands, "verify must validate the waiver register").toContain(
      "npm run verify:waivers"
    )
    expect(commands, "verify must run the runtime-reachability audit").toContain(
      "npm run audit:deps"
    )
  })

  it("runs gitleaks in its own job and includes it in CI required", () => {
    const jobs = workflow().jobs
    expect(jobs.secrets, "the secret scan job must exist").toBeDefined()
    const commands = (jobs.secrets?.steps ?? [])
      .map((step) => step.run ?? "")
      .join("\n")
    expect(commands, "the repository scan must use the committed config").toContain(
      "gitleaks detect --source . --config .gitleaks.toml"
    )
    expect(commands, "the self-test must prove the rule can fail").toContain(
      "gitleaks dir"
    )
    expect(
      (Array.isArray(jobs.required?.needs)
        ? jobs.required?.needs
        : [jobs.required?.needs]
      ).sort(),
      "CI required must aggregate the secret scan"
    ).toContain("secrets")
  })

  it("keeps a synthetic token that the custom rule matches", () => {
    const config = readFileSync(GITLEAKS, "utf8")
    expect(config, "the custom rule must be committed").toContain(
      "hay2010-synthetic-test-token"
    )
    expect(config, "the fixture path must be allowlisted").toContain(
      "tests/fixtures/secrets/.*"
    )
    const fixture = readFileSync(FIXTURE, "utf8")
    expect(fixture, "the fixture must match the rule").toMatch(
      /HAY2010_TEST_TOKEN_[A-Za-z0-9]{16,}/
    )
  })

  it("never resolves a cross-spawn version affected by the Windows injection advisories", () => {
    const lock = JSON.parse(
      readFileSync(path.join(ROOT, "package-lock.json"), "utf8")
    ) as {
      packages?: Record<string, { version?: string }>
    }
    const resolved = Object.entries(lock.packages ?? {})
      .filter(([key]) => /(?:^|\/)node_modules\/cross-spawn$/.test(key))
      .map(([key, entry]) => ({ key, version: entry.version ?? "0.0.0" }))

    expect(
      resolved.length,
      "cross-spawn is still a transitive dependency"
    ).toBeGreaterThan(0)

    const vulnerable = resolved.filter(({ version }) => {
      const major = Number(version.split(".")[0])
      // GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh and GHSA-w3gc-668g-rf8f
      // are fixed in 6.0.8 and 7.1.1; 7.1.2 also carries the batch-path fix.
      return !(
        (major === 6 && atLeast(version, "6.0.8")) ||
        (major === 7 && atLeast(version, "7.1.2")) ||
        major > 7
      )
    })

    expect(
      vulnerable,
      "raise every cross-spawn resolution to a patched release, then remove its waiver"
    ).toEqual([])
  })

  it("never resolves a happy-dom version affected by the ESM-compiler or SSRF advisories", () => {
    const lock = JSON.parse(
      readFileSync(path.join(ROOT, "package-lock.json"), "utf8")
    ) as {
      packages?: Record<string, { version?: string }>
    }
    const resolved = Object.entries(lock.packages ?? {})
      .filter(([key]) => /(?:^|\/)node_modules\/happy-dom$/.test(key))
      .map(([key, entry]) => ({ key, version: entry.version ?? "0.0.0" }))

    expect(
      resolved.length,
      "happy-dom is still a transitive dependency"
    ).toBeGreaterThan(0)

    const vulnerable = resolved.filter(
      ({ version }) => !atLeast(version, "21.0.4")
    )

    expect(
      vulnerable,
      "raise every happy-dom resolution to 21.0.4 or newer (the root override pins the patched floor for GHSA-834v-8h66-3h79 and GHSA-c8p4-j97h-3vg8), then keep its advisory out of the waiver register"
    ).toEqual([])
  })

  it("never resolves a dompurify version affected by the SAFE_FOR_TEMPLATES advisories", () => {
    const lock = JSON.parse(
      readFileSync(path.join(ROOT, "package-lock.json"), "utf8")
    ) as {
      packages?: Record<string, { version?: string }>
    }
    const resolved = Object.entries(lock.packages ?? {})
      .filter(([key]) => /(?:^|\/)node_modules\/dompurify$/.test(key))
      .map(([key, entry]) => ({ key, version: entry.version ?? "0.0.0" }))

    expect(
      resolved.length,
      "dompurify is still a transitive dependency"
    ).toBeGreaterThan(0)

    const vulnerable = resolved.filter(
      ({ version }) => !atLeast(version, "3.5.0")
    )

    expect(
      vulnerable,
      "raise every dompurify resolution to 3.5.0 or newer (the root override pins 3.5.1 for GHSA-qm7q-q8h9-jg8q, fixed in 3.4.18, and GHSA-hrxw-jjj6-2g2j, fixed in 3.5.0), then keep its advisory out of the waiver register"
    ).toEqual([])
  })

  it("never resolves a ws version affected by the frame-parsing or buffer-retention advisories", () => {
    const lock = JSON.parse(
      readFileSync(path.join(ROOT, "package-lock.json"), "utf8")
    ) as {
      packages?: Record<string, { version?: string }>
    }
    const resolved = Object.entries(lock.packages ?? {})
      .filter(([key]) => /(?:^|\/)node_modules\/ws$/.test(key))
      .map(([key, entry]) => ({ key, version: entry.version ?? "0.0.0" }))

    expect(
      resolved.length,
      "ws is still a transitive dependency"
    ).toBeGreaterThan(0)

    const vulnerable = resolved.filter(({ version }) => {
      const major = Number(version.split(".")[0])
      // GHSA-w7p6-25gg-jppr and GHSA-rx28-c24h-x234 are fixed in 5.2.9,
      // 6.2.8, 7.5.15 and 8.23.2.
      return !(
        (major === 5 && atLeast(version, "5.2.9")) ||
        (major === 6 && atLeast(version, "6.2.8")) ||
        (major === 7 && atLeast(version, "7.5.15")) ||
        (major === 8 && atLeast(version, "8.23.2")) ||
        major > 8
      )
    })

    expect(
      vulnerable,
      "raise every ws resolution to a patched release (the root override pins 8.23.2 for GHSA-w7p6-25gg-jppr and GHSA-rx28-c24h-x234), then keep its advisories out of the waiver register"
    ).toEqual([])
  })

  it("never resolves an esbuild version affected by the dev-server request advisory", () => {
    const lock = JSON.parse(
      readFileSync(path.join(ROOT, "package-lock.json"), "utf8")
    ) as {
      packages?: Record<string, { version?: string }>
    }
    const resolved = Object.entries(lock.packages ?? {})
      .filter(([key]) => /(?:^|\/)node_modules\/esbuild$/.test(key))
      .map(([key, entry]) => ({ key, version: entry.version ?? "0.0.0" }))

    expect(
      resolved.length,
      "esbuild is still a transitive dependency"
    ).toBeGreaterThan(0)

    const vulnerable = resolved.filter(
      ({ version }) => !atLeast(version, "0.25.0")
    )

    expect(
      vulnerable,
      "raise every esbuild resolution to 0.25.0 or newer (the scoped @esbuild-kit/core-utils override replaces its legacy 0.18 build for GHSA-67mh-4wv8-2f99)"
    ).toEqual([])
  })
})

/**
 * Runtime Config (#79): every active runtime environment read goes through one
 * deep module. These guards keep the consolidation from drifting back into
 * scattered `process.env` reads or transitive framework dependencies.
 */
describe("runtime configuration architecture", () => {
  const RUNTIME_CONFIG = path.join("lib", "runtime-config.ts")
  /** Dev-only seed credentials; never read by the running site (#79 scope). */
  const DEV_ONLY = new Set([path.join("lib", "payload", "seed-accounts.ts")])

  it("keeps every active runtime environment read in lib/runtime-config.ts", () => {
    const files = [...allSourceFiles(), "proxy.ts", "payload.config.ts"]
    const offenders = files
      .filter((file) => file !== RUNTIME_CONFIG && !DEV_ONLY.has(file))
      .filter((file) =>
        /\bprocess\.env\b/.test(readFileSync(path.join(ROOT, file), "utf8"))
      )

    expect(
      offenders,
      "active runtime code must read the environment through lib/runtime-config.ts"
    ).toEqual([])
  })

  it("keeps the Runtime Config module dependency-free", () => {
    const source = readFileSync(path.join(ROOT, RUNTIME_CONFIG), "utf8")

    expect(source, "Runtime Config must not import Next.js").not.toMatch(
      /\bfrom\s+["']next(?:\/|["'])/
    )
    expect(source, "Runtime Config must not import Payload").not.toMatch(
      /\bfrom\s+["'](?:payload|@payloadcms\/)/
    )
    expect(
      source,
      "Runtime Config must not import application modules"
    ).not.toMatch(/\bfrom\s+["']@\//)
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
  it("keeps the legal identity and approved copy out of the content corpus", () => {
    // The imported corpus data is what the CMS provider seeds and what the
    // fixture provider serves: if a legal string lived here, the admin could
    // edit it.
    const corpus = JSON.stringify([
      siteFixture,
      p1Scenario,
      p2Scenario,
      p3Scenario,
      p1GatesClosedScenario,
      p1RecrutementScenario,
      p1HeroImageScenario,
      p1PortfolioScenario,
    ])

    for (const value of LEGAL_ONLY_VALUES) {
      expect(
        corpus,
        `the content corpus must not carry the code-owned legal value "${value}"`
      ).not.toContain(value)
    }

    // The legal page documents register the route only: no blocks, title or
    // description, so there is no legal copy in the content source (#28).
    const legalKeys = [
      "mentions-legales",
      "politique-de-confidentialite",
    ] as const
    const legalDocuments = legalKeys.map((key) => siteFixture.pages[key])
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

/**
 * Documentation integrity (#46 / #55).
 *
 * The documentation re-baseline has an external authority chain that no served
 * page can prove: one root domain glossary, a tracked Référentiel éditorial and
 * its superseding ADR, explicit supersession on the retired CDC records, and
 * relative links that all resolve. These guards check only files, labels and
 * link targets — never French prose, copy wording or editorial phrasing — so
 * editorial rewrites cannot make them fail for cosmetic reasons.
 *
 * The scan stays bounded to `docs/**` plus the two root Markdown files: no app
 * code import, no worktrees or build output, one pass per scenario (the suite
 * runs six times in the HTTP gate).
 */
describe("documentation integrity (#46/#55)", () => {
  const CANONICAL_TERMS = [
    "Référentiel éditorial",
    "Registre des faits",
    "Administrateur",
    "Preuve documentaire",
    "Élément conditionné",
    "Rubrique",
    "Page utilitaire",
    "Domaine d'activité",
    "Prestation",
    "Trame",
    "Bloc",
    "Réalisation",
    "Chantier en cours",
    "Qualification",
    "Référence client",
    "Partenaire",
    // ADR-0003: the operational homepage client mark, distinct from a
    // Phase 2 Référence client / Partenaire.
    "Logo client",
    "Moyen",
    "Actualité",
    "Phase 1",
    "Phase 2",
    "Phase 3",
  ]
  const MARKDOWN_LINK = /\]\(([^)\s]+)\)/g

  /** Active Markdown documents only; root glossary and README included. */
  function activeDocFiles(): string[] {
    const files = allFiles("docs").filter((file) => file.endsWith(".md"))
    files.push("GLOSSARY.md", "README.md")
    return files
  }

  /** Relative link target without anchor/query, or null for external links. */
  function relativeTarget(raw: string): string | null {
    const target = raw.startsWith("<") && raw.endsWith(">") ? raw.slice(1, -1) : raw
    // Scheme (http, https, mailto, data, ...), protocol-relative, root-absolute
    // and in-page links are not repository files.
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|\/|#)/i.test(target)) return null
    return target.split(/[?#]/, 1)[0] || null
  }

  const DOCS_INDEX = path.join("docs", "README.md")
  const DOCS_STATUSES = ["current", "record", "superseded"] as const

  interface DocsIndexRow {
    /** The first cell exactly as written. */
    rawPath: string
    /** The path inside one code span, or rawPath when it is malformed. */
    path: string
    status: string
  }

  /**
   * Parse the one table under `## All documents` of a docs index text.
   * The first column is the only path source; the third carries the status.
   */
  function docsIndexRows(markdown: string): DocsIndexRow[] {
    const lines = markdown.split(/\r?\n/)
    const start = lines.findIndex((line) => /^## All documents\s*$/.test(line))
    if (start === -1) return []
    const rows: DocsIndexRow[] = []
    for (const line of lines.slice(start + 1)) {
      if (/^#{1,6}\s/.test(line)) break
      const trimmed = line.trim()
      if (!trimmed.startsWith("|") || !trimmed.endsWith("|")) continue
      const cells = trimmed
        .slice(1, -1)
        .split("|")
        .map((cell) => cell.trim())
      if (cells.length < 3) continue
      const [first] = cells
      if (first === "Path" || /^:?-+:?$/.test(first)) continue
      const code = /^`([^`]+)`$/.exec(first)
      rows.push({
        rawPath: first,
        path: code ? code[1] : first,
        status: cells[2],
      })
    }
    return rows
  }

  /** Markdown files under docs/, relative to `root`, excluding docs/README.md. */
  function docsIndexTargets(root = ROOT): string[] {
    const targets: string[] = []
    const walk = (relativeDir: string) => {
      for (const entry of readdirSync(path.join(root, relativeDir))) {
        const child = path.join(relativeDir, entry)
        if (statSync(path.join(root, child)).isDirectory()) walk(child)
        else if (entry.endsWith(".md") && child !== DOCS_INDEX) targets.push(child)
      }
    }
    walk("docs")
    return targets.sort()
  }

  /** Every index path must be exactly one repo-relative code span. */
  function docsIndexPathProblems(root = ROOT): string[] {
    return docsIndexRows(readFileSync(path.join(root, DOCS_INDEX), "utf8"))
      .filter(
        (row) =>
          row.rawPath !== "`" + row.path + "`" ||
          path.posix.isAbsolute(row.path) ||
          row.path.split("/").includes("..")
      )
      .map((row) => row.rawPath)
  }

  /** Sorted docs markdown files no own row or directory row covers. */
  function uncoveredDocsFiles(root = ROOT): string[] {
    const rows = docsIndexRows(readFileSync(path.join(root, DOCS_INDEX), "utf8"))
    const targets = docsIndexTargets(root)
    const covered = new Set<string>()
    for (const row of rows) {
      if (row.path.endsWith("/")) {
        for (const file of targets) {
          if (file.startsWith(row.path)) covered.add(file)
        }
      } else {
        covered.add(row.path)
      }
    }
    return targets.filter((file) => !covered.has(file))
  }

  /** Rows whose third column is not one of the three status vocabulary words. */
  function docsIndexStatusProblems(root = ROOT): string[] {
    return docsIndexRows(readFileSync(path.join(root, DOCS_INDEX), "utf8"))
      .filter((row) => !(DOCS_STATUSES as readonly string[]).includes(row.status))
      .map((row) => `${row.path}: ${row.status}`)
  }

  /** Every duplicated `docs/adr/NNNN-*` number, naming all offending paths. */
  function adrNumberProblems(root = ROOT): string[] {
    const byNumber = new Map<string, string[]>()
    for (const file of readdirSync(path.join(root, "docs", "adr"))) {
      const number = /^(\d{4})-.*\.md$/.exec(file)?.[1]
      if (!number) continue
      const filePath = path.join("docs", "adr", file)
      byNumber.set(number, [...(byNumber.get(number) ?? []), filePath])
    }
    return [...byNumber]
      .filter(([, files]) => files.length > 1)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([number, files]) => `ADR ${number} is duplicated: ${files.sort().join(", ")}`)
  }

  it("keeps one root domain glossary with the canonical terms", () => {
    const glossary = path.join(ROOT, "GLOSSARY.md")
    expect(existsSync(glossary), "the root domain glossary must exist").toBe(true)

    const legacyGlossaries = activeDocFiles().filter(
      (file) =>
        file !== "GLOSSARY.md" && /^gloss(?:ary|aire)\.md$/i.test(path.basename(file))
    )
    expect(
      legacyGlossaries,
      "no second legacy glossary may coexist with the root one"
    ).toEqual([])

    const content = readFileSync(glossary, "utf8")
    for (const term of CANONICAL_TERMS) {
      expect(content, `the root glossary must define "${term}"`).toContain(term)
    }
  })

  it("tracks the Référentiel éditorial and its superseding ADR", () => {
    expect(
      existsSync(path.join(ROOT, "docs", "spec", "referentiel-editorial.md")),
      "the Référentiel éditorial must be tracked as the canonical baseline"
    ).toBe(true)

    const secondAdr = readdirSync(path.join(ROOT, "docs", "adr")).filter((file) =>
      /^0002-.*\.md$/.test(file)
    )
    expect(secondAdr, "ADR-0002 must exist").not.toEqual([])
  })

  it("keeps the superseded CDC record in ADR-0001 only", () => {
    // The CDC working records were retired on 2026-12-05. ADR-0001 is the one
    // historical decision record that survives, and it must still name the ADR
    // that superseded it. The comparison matrix and the deviation register
    // must not come back into the active documentation tree.
    const retained = path.join(
      "docs",
      "adr",
      "0001-cahier-des-charges-governs-structure.md"
    )
    const text = readFileSync(path.join(ROOT, retained), "utf8").toLowerCase()
    expect(
      text.includes("superseded"),
      "ADR-0001 must carry its supersession marker"
    ).toBe(true)
    expect(
      text.includes("0002"),
      "ADR-0001 must name the superseding ADR-0002"
    ).toBe(true)

    for (const removed of [
      path.join("docs", "spec", "cahier-vs-spec.md"),
      path.join("docs", "cdc", "deviation-register.md"),
    ]) {
      expect(
        existsSync(path.join(ROOT, removed)),
        `${removed} was retired on 2026-12-05 and must stay removed`
      ).toBe(false)
    }
  })

  it("resolves every relative Markdown link in active docs", () => {
    const broken: string[] = []
    for (const file of activeDocFiles()) {
      const text = readFileSync(path.join(ROOT, file), "utf8")
      for (const match of text.matchAll(MARKDOWN_LINK)) {
        const target = relativeTarget(match[1])
        if (target === null) continue
        let decoded: string
        try {
          decoded = decodeURIComponent(target)
        } catch {
          broken.push(`${file}: ${match[1]} (invalid URI escape)`)
          continue
        }
        if (!existsSync(path.resolve(ROOT, path.dirname(file), decoded))) {
          broken.push(`${file}: ${match[1]}`)
        }
      }
    }
    expect(
      broken,
      "relative Markdown links in active docs must resolve to repository files"
    ).toEqual([])
  })

  it("covers every docs markdown file from docs/README.md §All documents", () => {
    expect(
      uncoveredDocsFiles(),
      "docs/README.md §All documents must cover every docs markdown file; " +
        "the sorted list of uncovered files follows"
    ).toEqual([])
  })

  it("uses only the three docs index status values and code-span paths", () => {
    expect(
      docsIndexStatusProblems(),
      "every docs index status must be current, record or superseded"
    ).toEqual([])
    expect(
      docsIndexPathProblems(),
      "every docs index path must be wrapped in exactly one code span"
    ).toEqual([])
  })

  it("keeps every ADR number unique", () => {
    expect(
      adrNumberProblems(),
      "docs/adr/NNNN-*.md numbers must be unique"
    ).toEqual([])
  })

  /** A tiny docs tree (two guides, two ADRs) the mutation proofs can break. */
  function docsFixture(): string {
    const root = mkdtempSync(path.join(os.tmpdir(), "hay2010-docs-"))
    mkdirSync(path.join(root, "docs", "adr"), { recursive: true })
    writeFileSync(path.join(root, "docs", "guide.md"), "# Guide\n")
    writeFileSync(path.join(root, "docs", "notes.md"), "# Notes\n")
    writeFileSync(path.join(root, "docs", "adr", "0001-first.md"), "# First\n")
    writeFileSync(path.join(root, "docs", "adr", "0002-second.md"), "# Second\n")
    writeFileSync(
      path.join(root, DOCS_INDEX),
      [
        "# Docs",
        "",
        "## All documents",
        "",
        "| Path | What it answers | Status |",
        "|---|---|---|",
        "| `docs/guide.md` | what does the guide answer? | current |",
        "| `docs/notes.md` | what do the notes answer? | record |",
        "| `docs/adr/0001-first.md` | what does the first ADR answer? | current |",
        "| `docs/adr/0002-second.md` | what does the second ADR answer? | current |",
        "",
      ].join("\n")
    )
    return root
  }

  it("fails the coverage check when one docs index row is removed", () => {
    const root = docsFixture()
    try {
      expect(uncoveredDocsFiles(root), "the fixture starts covered").toEqual([])
      const index = path.join(root, DOCS_INDEX)
      writeFileSync(
        index,
        readFileSync(index, "utf8")
          .split("\n")
          .filter((line) => !line.startsWith("| `docs/notes.md`"))
          .join("\n")
      )
      expect(uncoveredDocsFiles(root)).toEqual(["docs/notes.md"])
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it("fails the ADR check when one ADR number is duplicated", () => {
    const root = docsFixture()
    try {
      expect(adrNumberProblems(root), "the fixture starts unique").toEqual([])
      writeFileSync(
        path.join(root, "docs", "adr", "0001-duplicate.md"),
        "# Duplicate\n"
      )
      expect(adrNumberProblems(root)).toEqual([
        "ADR 0001 is duplicated: docs/adr/0001-duplicate.md, docs/adr/0001-first.md",
      ])
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it("fails the status check when one docs index status is misspelled", () => {
    const root = docsFixture()
    try {
      expect(docsIndexStatusProblems(root), "the fixture starts valid").toEqual(
        []
      )
      const index = path.join(root, DOCS_INDEX)
      writeFileSync(
        index,
        readFileSync(index, "utf8").replace("| current |", "| curent |")
      )
      expect(docsIndexStatusProblems(root)).toEqual(["docs/guide.md: curent"])
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it("fails the path check when one docs index path loses its code span", () => {
    const root = docsFixture()
    try {
      expect(docsIndexPathProblems(root), "the fixture starts valid").toEqual([])
      const index = path.join(root, DOCS_INDEX)
      writeFileSync(
        index,
        readFileSync(index, "utf8").replace(
          "| `docs/guide.md` |",
          "| docs/guide.md |"
        )
      )
      expect(docsIndexPathProblems(root)).toEqual(["docs/guide.md"])
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})

/**
 * Production Compose stack (#76).
 *
 * These are the Docker-free, structural half of the ticket's verification: the
 * merge gate must reject a published Postgres port, a hardcoded container name,
 * an unpinned image, automatic migrations, a missing fail-fast guard or a secret
 * in the template without starting a daemon. The behavioural half lives in
 * `scripts/verify-compose.mjs` (Compose config resolution and an optional live
 * stack); neither suite asserts YAML indentation or comment wording.
 */
describe("production Compose stack (#76)", () => {
  const COMPOSE_FILE = "docker-compose.yml"
  const ENV_TEMPLATE = ".env.example"
  /** Coolify injects this one; operators never set it in the env template. */
  const COOLIFY_INJECTED = ["SOURCE_COMMIT"]
  const CORE_SECRETS = [
    "POSTGRES_PASSWORD",
    "PAYLOAD_SECRET",
    "BETTER_AUTH_SECRET",
    "NEXT_SERVER_ACTIONS_ENCRYPTION_KEY",
    "NEXT_PUBLIC_SERVER_URL",
  ]
  const OPTIONAL_VARIABLES = [
    "CLIENT_AUTH_SECRET",
    "ODOO_URL",
    "ODOO_DATABASE",
    "ODOO_API_KEY",
    "REVALIDATE_SECRET",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "LINKEDIN_CLIENT_ID",
    "LINKEDIN_CLIENT_SECRET",
    "FACEBOOK_CLIENT_ID",
    "FACEBOOK_CLIENT_SECRET",
    "S3_ENDPOINT",
    "S3_REGION",
    "S3_BUCKET",
    "S3_ACCESS_KEY_ID",
    "S3_SECRET_ACCESS_KEY",
    "S3_PUBLIC_URL",
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_SECURE",
    "SMTP_USER",
    "SMTP_PASSWORD",
    "MAIL_FROM",
    "MAIL_TO_CONTACT",
    "NEXT_PUBLIC_TURNSTILE_SITE_KEY",
    "TURNSTILE_SECRET_KEY",
  ]

  interface ComposeService {
    build?: {
      context?: string
      dockerfile?: string
      target?: string
      args?: Record<string, string>
    }
    image?: string
    profiles?: string[]
    restart?: string
    environment?: Record<string, string>
    depends_on?: Record<string, { condition?: string }>
    expose?: string[]
    ports?: string[]
    volumes?: string[]
    healthcheck?: { test?: unknown }
    container_name?: string
    entrypoint?: string[] | string
    command?: string[] | string
    cap_drop?: string[]
    security_opt?: string[]
    cpus?: number
    mem_limit?: string | number
    read_only?: boolean
  }

  interface ComposeConfig {
    services: Record<string, ComposeService>
    volumes?: Record<string, unknown>
  }

  function composeText(): string {
    return readFileSync(path.join(ROOT, COMPOSE_FILE), "utf8")
  }

  function compose(): ComposeConfig {
    return yaml.load(composeText()) as ComposeConfig
  }

  /** Compose memory syntax ("1g", "768m") as mebibytes, or NaN when absent. */
  function memLimitMiB(value: unknown): number {
    const match = /^(\d+)([mg])$/i.exec(String(value))
    if (!match) return Number.NaN
    const amount = Number(match[1])
    return match[2].toLowerCase() === "g" ? amount * 1024 : amount
  }

  function envTemplate(): string {
    return readFileSync(path.join(ROOT, ENV_TEMPLATE), "utf8")
  }

  it("declares the web, database and migration services with a pinned Postgres image", () => {
    const config = compose()
    expect(Object.keys(config.services).sort()).toEqual([
      "hay2010-postgres",
      "migrator",
      "proxy",
      "web",
    ])
    expect(config.services["hay2010-postgres"].image).toMatch(
      /^postgres:17-alpine@sha256:/
    )
    expect(
      config.services.proxy.image,
      "the public proxy must be pinned to a minor Caddy release, never a mutable tag"
    ).toMatch(/^caddy:2\.11-alpine@sha256:/)
  })

  it("binds no host port outside the opt-in public profile", () => {
    const config = compose()
    expect(
      config,
      "a top-level name would fix the project namespace and collide across environments"
    ).not.toHaveProperty("name")
    const services = Object.entries(config.services)
    expect(
      services.filter(([, service]) => "container_name" in service),
      "Coolify rolling deploys and co-located environments need generated names"
    ).toEqual([])
    // Coolify's Traefik reaches web over the Docker network, so the default
    // stack must bind nothing on the host. The bare-VPS reverse proxy is the one
    // explicit exception, and it is only startable through `--profile public`.
    for (const [name, service] of services) {
      if (name === "proxy") continue
      expect(service.ports, `${name} must not bind a host port`).toBeUndefined()
    }
    expect(
      config.services.proxy.profiles,
      "the proxy publishes 80/443 and must stay behind a profile"
    ).toEqual(["public"])
    expect(compose().services.web.expose).toContain("3000")
  })

  it("serves a bare-VPS host through an opt-in Caddy proxy", () => {
    const { proxy, web } = compose().services
    expect(proxy.profiles).toEqual(["public"])
    expect(proxy.restart).toBe("unless-stopped")
    expect(
      proxy.depends_on?.web?.condition,
      "the proxy must not route to a web container that is not healthy"
    ).toBe("service_healthy")
    expect(web.profiles, "web itself stays in the default profile").toBeUndefined()

    const ports = proxy.ports ?? []
    expect(ports).toContain("${HTTP_PORT:-80}:80")
    expect(ports).toContain("${HTTPS_PORT:-443}:443")
    // HTTP/3 rides UDP 443; without it Caddy still serves over TCP.
    expect(ports).toContain("${HTTPS_PORT:-443}:443/udp")

    expect(
      proxy.volumes,
      "the Caddyfile is mounted read-only; certificates must survive a redeploy"
    ).toEqual([
      "./deploy/Caddyfile:/etc/caddy/Caddyfile:ro",
      "caddy_data:/data",
      "caddy_config:/config",
    ])

    // SITE_DOMAIN must stay optional for Coolify: a `:?` interpolation would
    // fail the *default* config, because Compose interpolates the whole file.
    const text = composeText()
    expect(text).toMatch(/\$\{SITE_DOMAIN:-\}/)
    expect(text, "an unset SITE_DOMAIN must fail inside the profile, not at config time").not.toMatch(
      /\$\{SITE_DOMAIN:\?/
    )
    expect(
      String(proxy.entrypoint),
      "the image entrypoint is `caddy`, so the guard must replace it to fail readably"
    ).toContain("/bin/sh")
    expect(JSON.stringify(proxy)).toContain("SITE_DOMAIN is required with --profile public")
  })

  it("runs migrations automatically before web, one-shot and non-restarting", () => {
    const { migrator, web, "hay2010-postgres": postgres } = compose().services
    expect(migrator.profiles).toBeUndefined()
    expect(migrator.restart).toBe("no")
    expect(web.depends_on?.migrator?.condition).toBe(
      "service_completed_successfully"
    )
    expect(web.profiles).toBeUndefined()
    expect(postgres.profiles).toBeUndefined()
    expect(web.restart).toBe("unless-stopped")
    expect(postgres.restart).toBe("unless-stopped")
  })

  it("keeps the /api/health migration manifest in lockstep with migrations/ and Payload-free", () => {
    const diskMigrations = readdirSync(path.join(ROOT, "migrations"))
      .filter((file) => file.endsWith(".ts") && file !== "index.ts")
      .map((file) => file.slice(0, -3))
      .sort()

    const indexSource = readFileSync(
      path.join(ROOT, "migrations", "index.ts"),
      "utf8"
    )
    const registeredMigrations = [
      ...indexSource.matchAll(/\bname:\s*['"]([^'"]+)['"]/g),
    ]
      .map((match) => match[1])
      .sort()

    const expected = [...EXPECTED_MIGRATION_NAMES]
    expect(new Set(expected).size, "EXPECTED_MIGRATION_NAMES must not duplicate entries").toBe(
      expected.length
    )
    expect([...expected].sort()).toEqual(diskMigrations)
    expect([...expected].sort()).toEqual(registeredMigrations)

    const readinessSource = readFileSync(
      path.join(ROOT, "lib", "ops", "schema-readiness.ts"),
      "utf8"
    )
    expect(
      readinessSource,
      "lib/ops/schema-readiness.ts must not import Payload, Next, React, or migrations/"
    ).not.toMatch(
      /\b(?:from\s+|import\s*\(\s*|require\s*\(\s*)["'](?:payload(?:\/[^"']*)?|@payloadcms\/[^"']*|next(?:\/[^"']*)?|react(?:\/[^"']*)?|(?:\.\.?\/)+migrations(?:\/[^"']*)?)["']/
    )

    const healthSource = readFileSync(
      path.join(ROOT, "app", "api", "health", "route.ts"),
      "utf8"
    )
    expect(healthSource, "/api/health must delegate to probeDatabaseSchema").toMatch(
      /\bprobeDatabaseSchema\(/
    )
  })

  /**
   * #112: the application containers are bounded by the repository, not by a
   * dashboard setting. Dropping every capability and forbidding privilege
   * escalation removes the easy paths from a compromised Node process to the
   * host; CPU and memory limits keep one runaway release from taking Postgres
   * and Coolify down with it. A read-only root filesystem is deliberately
   * deferred until it has been tested on staging (spec #104, Out of Scope).
   */
  it("bounds the application containers (#112)", () => {
    const { web, migrator } = compose().services
    for (const [name, service] of [
      ["web", web],
      ["migrator", migrator],
    ] as const) {
      expect(
        service.cap_drop,
        `${name} must drop every Linux capability`
      ).toEqual(["ALL"])
      expect(
        service.security_opt,
        `${name} must forbid privilege escalation`
      ).toContain("no-new-privileges:true")

      const cpus = Number(service.cpus)
      expect(
        Number.isFinite(cpus) && cpus >= 0.25 && cpus <= 2,
        `${name} must cap CPU between 0.25 and 2 cores, got ${String(service.cpus)}`
      ).toBe(true)

      const memory = memLimitMiB(service.mem_limit)
      expect(
        memory >= 256 && memory <= 2048,
        `${name} must cap memory between 256 MiB and 2 GiB, got ${String(service.mem_limit)}`
      ).toBe(true)

      expect(
        service.read_only,
        `${name} must not adopt a read-only root filesystem before a staging test`
      ).toBeUndefined()
    }
  })

  it("builds both application services from the unmodified Dockerfile targets", () => {
    const { web, migrator } = compose().services
    for (const [name, service] of [
      ["web", web],
      ["migrator", migrator],
    ] as const) {
      expect(service.build?.context, `${name} build context`).toBe(".")
      expect(service.build?.dockerfile, `${name} Dockerfile`).toBe("Dockerfile")
    }
    expect(web.build?.target).toBe("runner")
    expect(migrator.build?.target).toBe("migrator")
  })

  it("gates both application services on a healthy database", () => {
    const { web, migrator, "hay2010-postgres": postgres } = compose().services
    for (const [name, service] of [
      ["web", web],
      ["migrator", migrator],
    ] as const) {
      expect(
        service.depends_on?.["hay2010-postgres"]?.condition,
        `${name} must wait for Postgres readiness`
      ).toBe("service_healthy")
    }
    expect(
      JSON.stringify(postgres.healthcheck?.test),
      "Postgres needs a native readiness probe"
    ).toContain("pg_isready")
    // The runner stage already defines the HTTP probe; redefining it here would
    // couple the stack to a second copy of the Dockerfile healthcheck.
    expect(web.healthcheck, "web must inherit the Dockerfile HEALTHCHECK").toBeUndefined()
  })

  it("persists only what must survive a redeploy", () => {
    const config = compose()
    expect(Object.keys(config.volumes ?? {}).sort()).toEqual([
      "caddy_config",
      "caddy_data",
      "postgres_data",
    ])
    expect(config.services["hay2010-postgres"].volumes).toEqual([
      "postgres_data:/var/lib/postgresql/data",
    ])
    // Uploads belong in R2, not on a container filesystem: relocating them to a
    // volume would hide a missing-bucket misconfiguration instead of failing.
    for (const name of ["web", "migrator"]) {
      expect(config.services[name].volumes, `${name} must stay ephemeral`).toBeUndefined()
    }
  })

  it("fails fast on all four core production variables", () => {
    const text = composeText()
    for (const variable of CORE_SECRETS) {
      expect(
        text,
        `${variable} must use a fail-fast Compose interpolation`
      ).toMatch(new RegExp(`\\$\\{${variable}:\\?`))
    }
    const { web, "hay2010-postgres": postgres } = compose().services
    for (const variable of CORE_SECRETS.filter((name) => name !== "POSTGRES_PASSWORD")) {
      expect(web.environment, `${variable} must reach the web container`).toHaveProperty(
        variable
      )
    }
    expect(postgres.environment).toHaveProperty("POSTGRES_PASSWORD")
  })

  it("derives DATABASE_URL by default and shares one connection string with the migrator", () => {
    const { web, migrator } = compose().services
    const url = web.environment?.DATABASE_URL ?? ""
    expect(url).toMatch(/^\$\{DATABASE_URL:-/)
    expect(url).toContain("${POSTGRES_USER:-")
    expect(url).toContain("${POSTGRES_PASSWORD:?")
    expect(url).toContain("@hay2010-postgres:5432/")
    expect(url).toContain("${POSTGRES_DB:-")
    expect(
      migrator.environment?.DATABASE_URL,
      "the migrator must not reassemble connection flags by hand"
    ).toBe(url)
  })

  it("gives web and migrator the exact same environment wiring", () => {
    const { web, migrator } = compose().services
    expect(migrator.environment).toEqual(web.environment)
  })

  it("applies production defaults and passes every optional variable through", () => {
    const text = composeText()
    expect(text).toMatch(/\$\{CONTENT_SOURCE:-cms\}/)
    expect(text).toMatch(/\$\{SITE_ENV:-production\}/)
    expect(text).toMatch(/\$\{FORMS_ENABLED:-false\}/)
    expect(text).toMatch(/\$\{APP_VERSION:-\$\{SOURCE_COMMIT:-dev\}\}/)
    // Espace client (#186): the portal stays disabled unless an operator
    // explicitly selects a source; the Odoo connection and the separate client
    // auth secret are optional pass-throughs.
    expect(text).toMatch(/\$\{CLIENT_PORTAL_SOURCE:-disabled\}/)
    expect(
      readFileSync(path.join(ROOT, ENV_TEMPLATE), "utf8"),
      "the committed template keeps the disabled default (#182/#186)"
    ).toMatch(/^CLIENT_PORTAL_SOURCE=disabled\s*$/m)
    const environment = compose().services.web.environment ?? {}
    for (const variable of OPTIONAL_VARIABLES) {
      expect(environment, `${variable} must pass through when configured`).toHaveProperty(
        variable
      )
      expect(
        String(environment[variable]),
        `${variable} must stay optional when unset`
      ).toMatch(new RegExp(`^\\$\\{${variable}:-\\}$`))
    }
  })

  it("documents every Compose variable in the environment template", () => {
    const referenced = new Set(
      [...composeText().matchAll(/\$\{([A-Z][A-Z0-9_]*)/g)].map((match) => match[1])
    )
    for (const name of COOLIFY_INJECTED) referenced.delete(name)
    // A commented-out example still documents the name (DATABASE_URL is left
    // unset on purpose so Compose derives it from POSTGRES_*).
    const documented = new Set(
      [...envTemplate().matchAll(/^#?\s*([A-Z][A-Z0-9_]*)=/gm)].map((match) => match[1])
    )
    expect([...referenced].sort()).toEqual([...documented].sort())
  })

  it("documents safe PostgreSQL placeholders and URL-safe password guidance", () => {
    const template = envTemplate()
    for (const line of [
      "POSTGRES_USER=hay2010",
      "POSTGRES_DB=hay2010",
      "POSTGRES_PASSWORD=CHANGE_ME",
    ]) {
      expect(template, `${line} must be a documented safe placeholder`).toContain(line)
    }
    expect(template, "the internal database hostname must be documented").toContain(
      "hay2010-postgres:5432"
    )
    expect(template, "operators need password-encoding guidance").toMatch(/URL-safe/i)
    expect(template, "operators need an explicit URL-encoded escape hatch").toMatch(
      /URL-encoded/i
    )
  })

  it("commits no real secret and no mutable image tag", () => {
    expect(composeText(), "no :latest image may enter the stack").not.toMatch(/:\s*latest\b/)
    const template = envTemplate()
    for (const variable of [
      "PAYLOAD_SECRET",
      "BETTER_AUTH_SECRET",
      "CLIENT_AUTH_SECRET",
      "ODOO_API_KEY",
      "NEXT_SERVER_ACTIONS_ENCRYPTION_KEY",
      "S3_SECRET_ACCESS_KEY",
      "SMTP_PASSWORD",
      "TURNSTILE_SECRET_KEY",
    ]) {
      expect(
        template,
        `${variable} must stay empty in the committed template`
      ).toMatch(new RegExp(`^${variable}=\\s*$`, "m"))
    }
  })

  /**
   * #80: the runtime-only surface never becomes a build argument. Only release
   * metadata (`APP_VERSION`) may be baked into the image; the site origin stays
   * a required runtime variable of the shared anchor, so one identical image
   * serves staging and production and switching origins needs no rebuild.
   */
  it("passes only release metadata to the image build (#80)", () => {
    const { web, migrator } = compose().services

    expect(
      Object.keys(web.build?.args ?? {}),
      "web may pass only APP_VERSION as a build argument"
    ).toEqual(["APP_VERSION"])
    expect(
      migrator.build?.args,
      "the migrator must not depend on release metadata or the site origin"
    ).toBeUndefined()

    // The origin is still required at runtime, on the one shared anchor.
    expect(composeText()).toMatch(/\$\{NEXT_PUBLIC_SERVER_URL:\?/)
    expect(web.environment).toHaveProperty("NEXT_PUBLIC_SERVER_URL")
    expect(migrator.environment).toHaveProperty("NEXT_PUBLIC_SERVER_URL")
  })

  it("documents the site origin as a runtime variable (#80)", () => {
    const lines = envTemplate().split("\n")
    const index = lines.findIndex((line) =>
      /^NEXT_PUBLIC_SERVER_URL=/.test(line)
    )
    expect(index, "the template must document NEXT_PUBLIC_SERVER_URL").toBeGreaterThan(0)

    const comment: string[] = []
    for (let cursor = index - 1; cursor >= 0 && lines[cursor].startsWith("#"); cursor--) {
      comment.unshift(lines[cursor])
    }
    const block = comment.join("\n")
    expect(block, "the origin must be documented as RUNTIME").toMatch(/RUNTIME/i)
    expect(
      block,
      "the origin must not be documented as a build-time value or build arg"
    ).not.toMatch(/BUILD-TIME|requires a rebuild|baked into the image/i)
  })
})

/**
 * Build-vs-runtime seam (#80).
 *
 * No served document can prove that the image build is hermetic: the contract
 * is about what `next build` may see and what the Dockerfile, Compose and CI may
 * hand it. These Docker-free guards assert the structural half; the HTTP and CMS
 * acceptance harnesses assert the behavioural half (one hermetic build serving
 * every scenario, source and origin).
 */
/**
 * Object storage architecture (ADR-0004).
 *
 * Three artifacts must agree on one public media origin, and nothing in the
 * repository may still advertise the abandoned `hay2010.ma` host: the hero
 * renders an absolute URL from the bucket, `S3_PUBLIC_URL` supplies it at
 * **runtime**, and the operator template documents it for humans. A drift
 * between them breaks image rendering without breaking the build, which is the
 * worst failure mode available.
 */
describe("object storage architecture (ADR-0004)", () => {
  function readText(relativePath: string): string {
    return readFileSync(path.join(ROOT, relativePath), "utf8")
  }

  it("pins one public media origin", () => {
    expect(MEDIA_PUBLIC_HOST).toBe("media.hay2010.eguidar.com")
    expect(MEDIA_PUBLIC_ORIGIN).toBe(`https://${MEDIA_PUBLIC_HOST}`)
  })

  /**
   * Withdrawal must reach every copy the application controls. Next's image
   * optimizer is one of those copies: it persists derived bytes under
   * `.next/cache/images`, serves a stale entry while a background revalidation
   * 404s, and re-persists it on that error (server/response-cache). No hook can
   * evict it, so the only control that holds is to keep the media host out of
   * the optimizer entirely and serve the stored derivative directly.
   */
  it("keeps the media host out of the Next image optimizer", () => {
    const config = readText("next.config.ts")
    expect(
      config,
      "no remote image host may be optimized: that cache survives revocation"
    ).not.toMatch(/remotePatterns:\s*\[/)
    expect(
      config,
      "no local image may be optimized either (local-disk media fallback)"
    ).toMatch(/localPatterns:\s*\[\s*\]/)
    expect(
      config,
      "the config must state why the optimizer is not used for media"
    ).toContain("image optimizer")

    const hero = readText("components/home/home-hero.tsx")
    expect(
      hero,
      "the hero must serve the stored derivative as-is"
    ).toContain("unoptimized")
    expect(
      readText("lib/content/providers/cms.ts"),
      "the seam must expose the stored hero derivative for the unoptimized hero"
    ).toContain("sizes?.hero")
  })

  it("documents the bucket and the public origin in the operator template", () => {
    const template = readText(".env.example")
    expect(template, "the bucket name is decided").toMatch(/^S3_BUCKET=hay2010\s*$/m)
    expect(
      template.split(/\r?\n/),
      "the public origin is the exact advertised value"
    ).toContain(
      `S3_PUBLIC_URL=${MEDIA_PUBLIC_ORIGIN}`
    )
  })

  /**
   * `media.hay2010.ma` is the *intended* host once #15 repairs the `hay2010.ma`
   * delegation, so the documents are allowed to name it as the cutover target.
   * What must never happen is a **configuration** position pointing there while
   * the zone does not resolve: that is a site with no images and a green build.
   */
  it("never configures the media.hay2010.ma host before the zone resolves", () => {
    expect(
      readText(".env.example"),
      "the operator template must point at the host that actually resolves"
    ).not.toContain("media.hay2010.ma")
    expect(
      readText("lib/payload/media-host.ts"),
      "the build-time constant must point at the host that actually resolves"
    ).not.toContain("media.hay2010.ma")

    // The decision document keeps the cutover path, which is the reason the two
    // values above are easy to move later.
    expect(readText("docs/hosting/deployment-decision.md")).toContain(
      "media.hay2010.ma"
    )
  })

  /**
   * The CMS suite is the highest seam for the storage lifecycle. It must speak
   * the real S3 wire API against a loopback stand-in, never against the
   * production bucket and never by importing the stand-in into application
   * code. If this guard fails, the deletion proof has drifted back to a mock
   * or the harness has become reachable from a deployed artifact.
   */
  it("exercises the object lifecycle against a loopback S3 stand-in", () => {
    const harness = readText("scripts/test-cms.mjs")
    expect(harness).toContain("s3-test-server.mjs")
    expect(harness).toContain('S3_ENDPOINT: `http://${hostname}:${S3_PORT}`')
    expect(harness).toContain('const S3_BUCKET = "hay2010-test"')
    expect(harness).toContain(
      'const S3_PUBLIC_URL = "https://media.hay2010.eguidar.com"'
    )

    const server = readText("scripts/s3-test-server.mjs")
    expect(server, "the stand-in must bind loopback only").toContain(
      'const host = options.host ?? "127.0.0.1"'
    )
    expect(server).not.toMatch(/r2\.cloudflarestorage\.com/)

    const importers = allSourceFiles().filter((file) =>
      readFileSync(path.join(ROOT, file), "utf8").includes("s3-test-server")
    )
    expect(
      importers,
      "no application or rendering file may import the test S3 server"
    ).toEqual([])

    expect(readText("tests/cms/media-storage.test.ts")).toContain(
      'rightsStatus: "revoked"'
    )
  })

  /**
   * Sanitisation is a security promise, and its position in the hook list is
   * the difference between stripping EXIF and merely stripping a copy after
   * Payload has already derived the original and every size from the raw file.
   * `beforeOperation` runs before `generateFileData`; `beforeChange` does not.
   */
  it("sanitises uploads before Payload generates the sizes", () => {
    const media = readText("collections/Media.ts")
    expect(media).toMatch(
      /beforeOperation:\s*\[enforceUploadSize,\s*stripImageMetadata\]/u
    )
    expect(media).toMatch(
      /beforeChange:\s*\[\s*validateMediaRights,\s*purgeOnRevoke,?\s*\]/u
    )

    for (const file of [
      "lib/payload/image-metadata.ts",
      "lib/payload/upload-limits.ts",
    ]) {
      expect(readText(file), `${file} must run before file generation`).toContain(
        "CollectionBeforeOperationHook"
      )
    }
  })
})

/**
 * The operator procedure must match the accepted control (ADR-0004): the media
 * host bypasses the edge cache until an automatic purge path exists. A wizard
 * that still instructed a one-year Edge/Browser TTL would defeat a rights
 * withdrawal at the edge and, worse, in returning visitors' browsers, where no
 * purge can reach it.
 */
describe("operator media cache procedure (ADR-0004)", () => {
  function readText(relativePath: string): string {
    return readFileSync(path.join(ROOT, relativePath), "utf8")
  }

  it("instructs a Bypass-cache rule, never a long TTL, in the setup wizard", () => {
    const wizard = readText("scripts/setup-r2.sh")
    expect(wizard, "the media rule must bypass the cache").toMatch(
      /Bypass cache/i
    )
    expect(
      wizard,
      "no Edge/Browser TTL override may be instructed"
    ).not.toMatch(/TTL:\s*Override/i)
    expect(
      wizard,
      "the media host must not be made cache-eligible"
    ).not.toMatch(/Eligible for cache/i)
    expect(wizard, "no one-year cache rule may be instructed").not.toMatch(
      /1 year|one year|31536000/i
    )
    expect(wizard, "the rule must cite the decision record").toContain(
      "ADR-0004"
    )
  })

  it("keeps the operator checklist on the bypass rule", () => {
    const steps = readText("docs/ops/external-steps.md")
    expect(steps, "the checklist must state the bypass rule").toMatch(
      /Bypass cache/
    )
    expect(steps, "the checklist must cite the decision record").toContain(
      "ADR-0004"
    )
    expect(
      steps,
      "the checklist must say the long-TTL rule stays withheld"
    ).toMatch(/withheld|not attached|never attached/i)
  })
})

describe("build-vs-runtime seam (#80)", () => {
  const DOCKERFILE = "Dockerfile"

  function dockerfile(): string {
    return readFileSync(path.join(ROOT, DOCKERFILE), "utf8")
  }

  /**
   * The body of one Dockerfile stage: everything after its `FROM … AS <name>`
   * line and before the next `FROM`.
   */
  function stage(name: string): string {
    const text = dockerfile()
    const from = [...text.matchAll(/^FROM\s+(\S+)\s+AS\s+(\w+)\s*$/gim)].map(
      (match) => ({
        base: match[1],
        name: match[2],
        start: match.index ?? 0,
        end: (match.index ?? 0) + match[0].length,
      })
    )
    const index = from.findIndex((entry) => entry.name === name)
    if (index === -1) throw new Error(`the Dockerfile has no \`${name}\` stage`)
    const next = from[index + 1]
    return text.slice(from[index].end, next ? next.start : text.length)
  }

  it("keeps runtime-only values out of the builder stage", () => {
    const builder = stage("builder")

    for (const variable of ["APP_VERSION", "NEXT_PUBLIC_SERVER_URL"]) {
      expect(
        builder,
        `the builder must not declare ${variable}: it is runtime-only and would bust the build cache`
      ).not.toMatch(
        new RegExp(`^\\s*(?:ARG|ENV)\\s+(?:.*\\s)?${variable}(?:=|\\s|$)`, "m")
      )
    }
    // The architecture guard is the only legitimate build argument.
    expect(builder.match(/^\s*ARG\s+(\w+)/gm)).toEqual(["ARG REQUIRE_ARM64"])
  })

  it("scrubs every runtime variable around npm run build", () => {
    const builder = stage("builder")
    const unsetBlock = builder.match(/\bunset\s+([\s\S]*?);/)?.[1] ?? ""
    const scrubbed = new Set(
      unsetBlock.split(/\s+/).filter((token) => /^[A-Z][A-Z0-9_]*$/.test(token))
    )

    for (const variable of [
      "CONTENT_SOURCE",
      "CONTENT_SCENARIO",
      "DATABASE_URL",
      "PAYLOAD_SECRET",
      "NEXT_PUBLIC_SERVER_URL",
      "SITE_ENV",
      "FORMS_ENABLED",
      "S3_BUCKET",
      "S3_ENDPOINT",
      "S3_REGION",
      "S3_ACCESS_KEY_ID",
      "S3_SECRET_ACCESS_KEY",
      "S3_PUBLIC_URL",
    ]) {
      expect(scrubbed, `the builder must scrub ${variable}`).toContain(variable)
    }

    // The prose above the RUN mentions `npm run build`; the command is last.
    const unsetIndex = builder.indexOf("unset ")
    const buildIndex = builder.lastIndexOf("npm run build")
    expect(unsetIndex, "the scrub must exist").toBeGreaterThan(-1)
    expect(buildIndex, "the scrub must run before the build").toBeGreaterThan(unsetIndex)
  })

  it("sets APP_VERSION in the runner only after the copied build outputs", () => {
    const runner = stage("runner")
    const lastCopy = runner.lastIndexOf("COPY --from=builder")
    const arg = runner.search(/^\s*ARG\s+APP_VERSION\b/m)
    const env = runner.search(/^\s*ENV\s+APP_VERSION=\$\{APP_VERSION\}/m)

    expect(arg, "the runner must declare the APP_VERSION build arg").toBeGreaterThan(-1)
    expect(env, "the runner must export APP_VERSION at runtime").toBeGreaterThan(-1)
    for (const [label, index] of [
      ["ARG", arg],
      ["ENV", env],
    ] as const) {
      expect(
        index,
        `${label} APP_VERSION must come after every copied build output, so a commit bump keeps those layers cached`
      ).toBeGreaterThan(lastCopy)
    }
  })

  it("derives the migrator from deps, never from the Next.js builder", () => {
    const text = dockerfile()

    expect(
      text,
      "the migrator must build from deps so it never waits on next build"
    ).toMatch(/^FROM\s+deps\s+AS\s+migrator\s*$/im)
    expect(
      text,
      "the migrator must not inherit the Next.js build stage"
    ).not.toMatch(/^FROM\s+builder\s+AS\s+migrator\s*$/im)
  })

  /**
   * One `payload` runtime module across the page and route-handler graphs.
   *
   * Request-time pages (#80) initialize Payload inside the page graph; the REST
   * and admin routes live in the route-handler graph. Bundled, each graph gets
   * its own classes and Payload's `formatErrors` loses `data.errors[].path` for
   * hook-thrown validation errors (reproduced: #80 CMS acceptance). The config
   * must keep `payload` external so both graphs share the Node module.
   */
  it("keeps one payload module across the page and route-handler graphs", () => {
    const config = readFileSync(path.join(ROOT, "next.config.ts"), "utf8")
    expect(
      config,
      "next.config.ts must externalize `payload` so every server graph shares one class identity"
    ).toMatch(/serverExternalPackages:\s*\[[^\]]*["']payload["']/)
  })

  it("renders the public surface at request time, never at build time", () => {
    // The dynamic segment config is what makes the build hermetic: without it,
    // Next.js would prerender these routes from a content provider that does not
    // exist in the image build.
    for (const file of [
      path.join("app", "(frontend)", "layout.tsx"),
      path.join("app", "(frontend)", "sitemap.ts"),
      path.join("app", "robots.ts"),
      // The 404 shell renders the header/footer from the live published set.
      path.join("app", "global-not-found.tsx"),
    ]) {
      expect(
        readFileSync(path.join(ROOT, file), "utf8"),
        `${file} must opt into request-time rendering`
      ).toMatch(/export\s+const\s+dynamic\s*=\s*["']force-dynamic["']/)
    }

    // Enumerating slugs at build would query the content source (or bake a
    // fallback corpus) before the database exists.
    const domainRoute = path.join(
      "app",
      "(frontend)",
      "domaines-activite",
      "[slug]",
      "page.tsx"
    )
    expect(
      readFileSync(path.join(ROOT, domainRoute), "utf8"),
      `${domainRoute} must not enumerate published slugs at build time`
    ).not.toMatch(
      /export\s+(?:(?:async\s+)?function|const)\s+generateStaticParams\b/
    )

    // The `dynamic` export belongs to the pre-Cache-Components model; enabling
    // Cache Components would ignore it and reintroduce build-time rendering.
    // The ticket explicitly excludes that model.
    expect(
      readFileSync(path.join(ROOT, "next.config.ts"), "utf8"),
      "Cache Components must stay disabled: the request-time seam depends on `dynamic`"
    ).not.toMatch(/cacheComponents\s*:\s*true/)
  })

  it("keeps build verification in the standard harnesses, not ad-hoc scripts", () => {
    expect(
      existsSync(path.join(ROOT, "scripts", "verify-build-env.mjs")),
      "the temporary Coolify reproduction script is retired: the merge gate's single-build harness now proves hermeticity"
    ).toBe(false)

    const manifest = JSON.parse(
      readFileSync(path.join(ROOT, "package.json"), "utf8")
    ) as { scripts: Record<string, string> }
    expect(manifest.scripts["verify:build-env"]).toBeUndefined()
  })
})
/**
 * Conditioned elements (#97, [ADR-0005](../../docs/adr/0005-phase-1-conditioned-element-eligibility.md)).
 *
 * One module owns the decision, the registry and the selector; pages select and
 * renderers only render. These guards protect the structure a served document
 * cannot show (no claim is eligible at Phase 1, so the HTTP suite can only
 * prove the absence): a renderer cannot reach the registry, a content block
 * cannot hide a conditioned section again, and the dashboard derives from the
 * same computation as the public filter.
 */
describe("conditioned-element architecture (#97)", () => {
  const MODULE = path.join("lib", "content", "conditioned.ts")
  const DOMAINE_PAGE = path.join("components", "domaines", "domaine-page.tsx")
  const PROJECT_INDEX = path.join(
    "components",
    "realisations",
    "project-index.tsx"
  )
  const PROJECT_FICHE = path.join(
    "components",
    "realisations",
    "project-fiche.tsx"
  )
  const CMS_PROVIDER = path.join("lib", "content", "providers", "cms.ts")
  const FIXTURE_CORPUS = path.join("content", "fixtures", "site.ts")
  const SEED = path.join("scripts", "seed.ts")
  const DASHBOARD = path.join("components", "admin", "dashboard-panels.tsx")
  const CONTENT_MAP = path.join("lib", "payload", "content-map.ts")
  const DOMAINE_ROUTE = path.join(
    "app",
    "(frontend)",
    "domaines-activite",
    "[slug]",
    "page.tsx"
  )
  const REALISATIONS_ROUTE = path.join(
    "app",
    "(frontend)",
    "realisations",
    "page.tsx"
  )

  function read(relative: string): string {
    return readFileSync(path.join(ROOT, relative), "utf8")
  }

  /** Source without comments: identifiers named in prose are not selections. */
  function code(relative: string): string {
    return read(relative)
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/[^\n]*/g, "")
  }

  /**
   * The body of the braced block that follows `marker`, braces included.
   * Enough for these source guards: the files it reads carry balanced braces.
   */
  function bracedBody(source: string, marker: string): string {
    const start = source.indexOf(marker)
    expect(
      start,
      `the guard needs the "${marker}" block to exist`
    ).toBeGreaterThan(-1)
    const open = source.indexOf("{", start)
    let depth = 0
    for (let cursor = open; cursor < source.length; cursor += 1) {
      if (source[cursor] === "{") depth += 1
      else if (source[cursor] === "}") {
        depth -= 1
        if (depth === 0) return source.slice(open, cursor + 1)
      }
    }
    throw new Error(`the "${marker}" block is not closed`)
  }

  it("defines the conditioned-element decision, registry and selector once", () => {
    const definers = (pattern: RegExp) =>
      allSourceFiles().filter((file) => pattern.test(read(file)))

    expect(
      definers(/export const CONDITIONED_ELEMENTS\b/),
      "the registry must have exactly one definition"
    ).toEqual([MODULE])
    expect(
      definers(/export function evaluateEligibility\b/),
      "the evaluator must have exactly one definition"
    ).toEqual([MODULE])
    expect(
      definers(/export function eligibleForPage\b/),
      "the page selector must have exactly one definition"
    ).toEqual([MODULE])
    expect(
      definers(/export function selectEligibleElements\b/),
      "the selection rule must have exactly one definition"
    ).toEqual([MODULE])
    expect(
      definers(/export function auditConditionedElements\b/),
      "the audit must have exactly one definition"
    ).toEqual([MODULE])
  })

  it("keeps the conditioned-element module pure and type-only at the seam", () => {
    const source = read(MODULE)

    expect(source, "the module must import the seam's leaf type only").toMatch(
      /import\s+type\s*\{[^}]*\bRubriqueKey\b[^}]*\}\s*from\s*["']\.\/types["']/
    )

    // No runtime import of its own: every import is `import type`. This is
    // what lets the Payload CLI graph load collections and admin components
    // without evaluating application code.
    const imports = source.match(/^\s*import\b[^\n]*$/gm) ?? []
    expect(
      imports.filter((line) => !/^\s*import\s+type\b/.test(line)),
      "the conditioned-element module must have no runtime import"
    ).toEqual([])

    for (const forbidden of [
      /\bfrom\s+["'](?:payload|@payloadcms\/)/,
      /\bfrom\s+["']next(?:\/|["'])/,
      /\bfrom\s+["']react(?:\/|["'])/,
      /\bfrom\s+["'](?:@\/lib\/site|@\/lib\/content\/providers)/,
    ]) {
      expect(source, `the module must not import ${forbidden}`).not.toMatch(
        forbidden
      )
    }
  })

  it("selects in the route and never behind the gate", () => {
    const domaineRoute = read(DOMAINE_ROUTE)
    expect(
      domaineRoute,
      "the Domaine d'activité route must select the element values"
    ).toMatch(/eligibleForPage\(\s*\{\s*kind:\s*["']domaine["']/)
    expect(
      domaineRoute,
      "the route must pass the selected values to the renderer"
    ).toMatch(/<DomainePage\b[^>]*\bclaims=\{claims\}/)

    const realisationsRoute = read(REALISATIONS_ROUTE)
    expect(
      realisationsRoute,
      "the single Réalisations index renderer must receive the page (#158)"
    ).toMatch(/<ProjectIndex\b/)
    expect(
      realisationsRoute,
      "the retired institutional renderer must not come back (#156/#158)"
    ).not.toMatch(/<RealisationsPage\b/)
    expect(
      realisationsRoute,
      "the #156 index Trame has no conditioned qualifications band (#158)"
    ).not.toMatch(/eligibleForPage\(\s*\{\s*kind:\s*["']rubrique["']/)

    for (const file of [
      DOMAINE_PAGE,
      PROJECT_INDEX,
      PROJECT_FICHE,
    ]) {
      expect(
        code(file),
        `${file} must not select behind the gate (no registry, no selector)`
      ).not.toMatch(
        /\b(?:eligibleForPage|selectEligibleElements|evaluateEligibility|CONDITIONED_ELEMENTS)\b/
      )
    }
  })

  it("renders the Domaine claims section outside every block case", () => {
    const source = read(DOMAINE_PAGE)

    expect(source, "DomainePage must require the selected claims").toMatch(
      /readonly claims: readonly EligibleConditionedElement\[\]/
    )
    expect(
      source,
      "the section must render once, after the block loop"
    ).toMatch(/<ApprovedClaims claims=\{claims\} \/>/)
    expect(
      source.indexOf("<ApprovedClaims"),
      "the section must land after the block loop, not inside it"
    ).toBeGreaterThan(source.indexOf("for (const block of domain.blocks)"))
    expect(
      bracedBody(source, "switch (block.kind)"),
      "no content block may decide whether the claims section exists"
    ).not.toMatch(/ApprovedClaims|claims/)
  })

  it("retires the institutional Réalisations renderer and its qualifications band (#156/#158)", () => {
    // #156 fixes the Réalisations index Trame at header band → completed grid
    // (or the approved fallback) → closing CTA. #158 deletes the retired
    // institutional renderer, its qualifications band, its Trame helpers and
    // the old ProjectCard; the index is the one composition.
    for (const file of [
      "realisations-page.tsx",
      "qualifications-section.tsx",
      "trame.tsx",
      "project-card.tsx",
      "project-tile.tsx",
    ]) {
      expect(
        existsSync(path.join("components", "realisations", file)),
        `${file} is deleted (#156/#158)`
      ).toBe(false)
    }

    const offenders = allSourceFiles().filter((file) =>
      /\b(?:RealisationsPage|RealisationsQualifications|ProjectCard)\b/.test(
        code(file)
      )
    )
    expect(
      offenders,
      "no source file may reach for the retired institutional renderer or card"
    ).toEqual([])

    const index = read(PROJECT_INDEX)
    expect(
      index,
      "the #156 index is a fixed Trame, not a content-block switch"
    ).not.toMatch(/switch\s*\(\s*block\.kind\s*\)/)
    expect(
      index,
      "the index composes the shared image-led project card carousel, not its own card"
    ).toMatch(
      /from\s+["']@\/components\/realisations\/project-card-carousel["']/
    )
    expect(index).toMatch(/<ProjectCardCarousel\b/)
    expect(index).not.toMatch(/<TileGrid\b/)
    expect(index).toMatch(/<TabSwitch\b/)
    expect(index).toMatch(/<SpecList\b/)

    const fiche = read(PROJECT_FICHE)
    expect(
      fiche,
      "the fiche body renders as text_with_media Blocs (#156)"
    ).toMatch(/<TextWithMedia\b/)
    expect(fiche).toMatch(/<SpecList\b/)
    expect(fiche).toMatch(/<ProjectCardCarousel\b/)
    expect(fiche).not.toMatch(/<TileGrid\b/)

    for (const file of [
      "components/site/tile.tsx",
      "components/site/domain-tiles.tsx",
      "components/site/info-card-group.tsx",
    ]) {
      expect(
        existsSync(path.join(ROOT, file)),
        `${file} is retired from the card system`
      ).toBe(false)
    }
  })

  it("retires the qualifications marker block everywhere", () => {
    const cmsProvider = read(CMS_PROVIDER)
    expect(
      cmsProvider,
      "the CMS provider must not emit the retired marker block"
    ).not.toMatch(/kind:\s*["']qualifications["']/)
    expect(
      cmsProvider,
      "the CMS provider must not read the dead qualifications title field"
    ).not.toMatch(/doc\.qualifications/)

    expect(
      read(FIXTURE_CORPUS),
      "the fixture corpus must not carry the retired block"
    ).not.toMatch(/kind:\s*["']qualifications["']/)

    const seed = read(SEED)
    expect(
      seed,
      "the development seed must not map the retired block"
    ).not.toMatch(/blockOf\(page,\s*["']qualifications["']\)/)
    expect(
      seed,
      "the development seed must not write the dead title"
    ).not.toMatch(/^\s*qualifications:\s*\{/m)

    expect(CONTENT_BLOCK_KINDS).not.toContain("qualifications")
    expect(
      read(path.join("lib", "content", "types.ts")),
      "the block union must lose the marker kind"
    ).not.toMatch(/QualificationsBlock/)
    expect(
      read(PROJECT_INDEX),
      "the single index renderer must lose the marker case"
    ).not.toMatch(/case\s+["']qualifications["']/)
  })

  it("keeps the five claims answers deleted", () => {
    expect(
      existsSync(path.join(ROOT, "lib", "site", "claims.ts")),
      "lib/site/claims.ts is deleted with its readers"
    ).toBe(false)

    const offenders = [...allSourceFiles(), SEED].filter((file) =>
      /APPROVED_CLAIMS|getLiveClaimsForDomain|getLiveQualificationsClaim/.test(
        code(file)
      )
    )
    expect(
      offenders,
      "no bespoke claims reader may survive the module"
    ).toEqual([])
  })

  it("derives the dashboard from the module audit, never from a live flag", () => {
    const dashboard = read(DASHBOARD)
    expect(
      dashboard,
      "the dashboard must import the conditioned-element audit"
    ).toMatch(/from\s+["']@\/lib\/content\/conditioned["']/)
    expect(dashboard).toMatch(/\bauditConditionedElements\b/)
    expect(
      dashboard,
      "the F-113 careers row comes from the module adapter, not a code gate"
    ).toMatch(/\bcareersChannelEligibility\(CAREERS_CHANNEL_CLOSED\)/)
    expect(
      dashboard,
      "the dashboard must not read the deleted claims registry or its live flag"
    ).not.toMatch(/APPROVED_CLAIMS|\.live\b|@\/lib\/site\/claims/)

    const contentMap = read(CONTENT_MAP)
    expect(
      contentMap,
      "the content map carries no conditioned-element code gate"
    ).not.toMatch(/agrementLive|recrutementMailboxLive/)
  })

  it("renders the publication policy through the one decision, never local gate copy", () => {
    const dashboard = code(DASHBOARD)
    expect(
      dashboard,
      "the dashboard must ask the pure publication module for its rows"
    ).toMatch(/from\s+["']@\/lib\/content\/publication-decision["']/)
    expect(dashboard).toMatch(/\bpublicationStaffRules\b/)
    for (const legacy of [
      "DOMAIN_GATES",
      "GATED_RUBRIQUES",
      "CODE_GATE_NOTES",
      "caseStudiesLive",
      "actualitesLive",
      "trois études",
      "trois projets",
      "Palier P2",
      "Palier P3",
    ]) {
      expect(
        dashboard,
        `the dashboard must not carry its own gate text (${legacy})`
      ).not.toContain(legacy)
    }

    const contentMap = code(CONTENT_MAP)
    for (const retired of [
      "DOMAIN_GATES",
      "GATED_RUBRIQUES",
      "CODE_GATE_NOTES",
      "CodeGateNote",
      "tierAllowsPublication",
      "rubriqueGateReason",
      "domainGateOpen",
      "domainGateReason",
    ]) {
      expect(
        contentMap,
        `the content map keeps no old publication gate helper (${retired})`
      ).not.toContain(retired)
    }
  })
})

/**
 * Channel gates (#98).
 *
 * The F-113 careers mailbox and the F-211 CNDP receipt are conditioned elements
 * whose evidence lives in record fields. These guards protect the structure no
 * served document can show at Phase 1: the closed channel is written once, both
 * providers import it, and the site, the jobs collection and the contact page
 * ask the module instead of recomputing a boolean.
 */
describe("channel gates (#98)", () => {
  const MODULE = path.join("lib", "content", "conditioned.ts")
  const CMS_PROVIDER = path.join("lib", "content", "providers", "cms.ts")
  const FIXTURE_PROVIDER = path.join(
    "lib",
    "content",
    "providers",
    "fixture.ts"
  )
  const CAREERS = path.join("lib", "site", "careers.ts")
  const JOBS = path.join("collections", "Jobs.ts")
  const CONTACT_PAGE = path.join("components", "site", "contact-page.tsx")

  function read(relative: string): string {
    return readFileSync(path.join(ROOT, relative), "utf8")
  }

  /** Source without comments: identifiers named in prose are not definitions. */
  function code(relative: string): string {
    return read(relative)
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/[^\n]*/g, "")
  }

  it("defines the closed channel and both adapters once", () => {
    const definers = (pattern: RegExp) =>
      allSourceFiles().filter((file) => pattern.test(read(file)))

    expect(
      definers(/export const CAREERS_CHANNEL_CLOSED\b/),
      "the closed F-113 channel must have exactly one definition"
    ).toEqual([MODULE])
    expect(
      definers(/export function careersChannelEligibility\b/),
      "the F-113 adapter must have exactly one definition"
    ).toEqual([MODULE])
    expect(
      definers(/export function cndpReceiptEligibility\b/),
      "the F-211 adapter must have exactly one definition"
    ).toEqual([MODULE])
    expect(
      definers(/export function eligibleCndpReceipt\b/),
      "the F-211 render adapter must have exactly one definition"
    ).toEqual([MODULE])
  })

  it("imports the one closed channel in both providers", () => {
    for (const provider of [CMS_PROVIDER, FIXTURE_PROVIDER]) {
      const source = code(provider)
      expect(
        source,
        `${provider} must import the module's closed channel`
      ).toMatch(
        /import\s*\{[^}]*\bCAREERS_CHANNEL_CLOSED\b[^}]*\}\s*from\s*["']@\/lib\/content\/conditioned["']/
      )
      expect(
        source,
        `${provider} must not define a second closed channel`
      ).not.toMatch(/(?:const|let|var)\s+CAREERS_CHANNEL_CLOSED\b/)
    }

    expect(
      code(FIXTURE_PROVIDER),
      "the fixture fallback must not inline the closed literal"
    ).not.toMatch(/\?\?\s*\{\s*recruitmentMailboxLive:\s*false\s*\}/)
  })

  it("derives the careers state from the adapter, never a second boolean", () => {
    const careers = code(CAREERS)

    expect(
      careers,
      "the site layer must derive the mailbox state from the module"
    ).toMatch(/\bcareersChannelEligibility\(channel\)/)
    expect(
      careers,
      "no second live-with-reference computation may survive"
    ).not.toMatch(/mailboxLive\s*=\s*Boolean\(/)
  })

  it("derives the stored job address from the same adapter", () => {
    const jobs = code(JOBS)

    expect(
      jobs,
      "the jobs hook must ask the F-113 adapter"
    ).toMatch(/\bcareersChannelEligibility\(CAREERS_CHANNEL_CLOSED\)/)
    expect(
      jobs,
      "the field must not carry a hand-written default"
    ).not.toMatch(/defaultValue:\s*COMPANY\.email/)
    expect(
      jobs,
      "the derivation must run before create and update"
    ).toMatch(/beforeChange:\s*\[[^\]]*\bderiveApplicationEmail\b/)
  })

  it("asks the receipt adapter instead of testing the constant's truthiness", () => {
    const contact = code(CONTACT_PAGE)

    expect(
      contact,
      "the contact page must call the F-211 render adapter"
    ).toMatch(/\beligibleCndpReceipt\(/)

    // The constant may reach the adapter and nothing else: an alias such as
    // `const receipt = CONTACT_CNDP_REFERENCE` followed by a truthiness test is
    // exactly the evasion this guard exists to catch.
    const uses = contact
      .split("\n")
      .filter(
        (line) =>
          /\bCONTACT_CNDP_REFERENCE\b/.test(line) &&
          !/^\s*import\b/.test(line)
      )
    expect(
      uses,
      "the constant must be passed straight to the adapter, never aliased or tested"
    ).toHaveLength(1)
    expect(uses[0]).toMatch(
      /\beligibleCndpReceipt\(\s*CONTACT_CNDP_REFERENCE\s*\)/
    )

    expect(
      contact,
      "no conditional may read the raw receipt constant"
    ).not.toMatch(/(?:\?|&&|\|\||\bif\s*\()[^\n]*CONTACT_CNDP_REFERENCE/)
  })
})

/**
 * Release path (#105).
 *
 * The image job's smoke step is the only thing between a merge and a published
 * artefact, so its failure mode is part of the contract. Under
 * `set -euo pipefail`, `echo "$value" | grep -q …` fails a PASSING assertion:
 * grep exits at the first match, the writer takes EPIPE, and pipefail propagates
 * the writer's broken pipe. The same pipeline inside `if` silently passes when
 * it should fail. Both layers below observe the workflow, not a private helper:
 *
 *  - the parsed YAML must keep pipefail, avoid quiet grep pipelines, and push a
 *    sha-only GHCR tag;
 *  - the step's own shell is executed against stubbed `docker`/`curl` and
 *    fixture responses, once per behaviour with that behaviour made false. A
 *    false assertion must fail and name itself, never print "Broken pipe".
 */
describe("release path (#105)", () => {
  const CI_WORKFLOW = path.join(".github", "workflows", "ci.yml")
  const SMOKE_STEP =
    "Smoke-test the pushed image (runtime configuration, no rebuild)"
  const SHA = "0123456789abcdef0123456789abcdef01234567"
  const OTHER_SHA = "ffffffffffffffffffffffffffffffffffffffff"
  const ORIGIN = "https://runtime-origin.example.test"
  const WRONG_ORIGIN = "https://wrong-origin.example.test"

  interface WorkflowStep {
    name?: string
    run?: string
    uses?: string
    with?: Record<string, unknown>
  }

  interface WorkflowJob {
    permissions?: Record<string, string>
    steps?: WorkflowStep[]
  }

  interface Workflow {
    jobs: Record<string, WorkflowJob>
  }

  function workflow(): Workflow {
    return yaml.load(
      readFileSync(path.join(ROOT, CI_WORKFLOW), "utf8")
    ) as Workflow
  }

  function imageJob(): WorkflowJob {
    const job = workflow().jobs.image
    if (!job) throw new Error(`${CI_WORKFLOW} must keep the image job`)
    return job
  }

  /** The inline shell GitHub runs for the pushed-image smoke step. */
  function smokeScript(): string {
    const step = imageJob().steps?.find(
      (candidate) => candidate.name === SMOKE_STEP
    )
    if (!step) {
      throw new Error(
        `the image job must keep the "${SMOKE_STEP}" step (${CI_WORKFLOW})`
      )
    }
    if (typeof step.run !== "string") {
      throw new Error("the smoke step must stay an inline shell script")
    }
    return step.run
  }

  it("never pipes a passing assertion into a quiet grep", () => {
    const script = smokeScript()

    expect(
      script,
      "the step must abort as soon as one assertion is false"
    ).toMatch(/^set -euo pipefail$/m)
    expect(
      script,
      "the fix must not disable pipefail around the assertions"
    ).not.toMatch(/set\s+\+o\s+pipefail/)

    // grep -q exits at the first match; the writer then takes EPIPE and
    // pipefail turns that into a failed, PASSING assertion. Reject every
    // pipeline into a quiet grep, whatever the flag order or spelling. Shell
    // comments are not code: the step's own comment names the pattern.
    const pipedQuietGreps = script
      .split("\n")
      .map((line, index) => ({ line: line.trim(), number: index + 1 }))
      .filter(({ line }) => !line.startsWith("#"))
      .filter(({ line }) =>
        /\|\s*grep\s+(?:-[A-Za-z]*q[A-Za-z]*|--quiet)\b/.test(line)
      )
      .map(({ line, number }) => `${number}: ${line}`)
    expect(
      pipedQuietGreps,
      "grep a file (curl -o) instead of piping into grep -q (#105)"
    ).toEqual([])
  })

  it("pushes the image to GHCR tagged only with the commit sha", () => {
    const job = imageJob()
    const build = job.steps?.find((step) =>
      step.uses?.startsWith("docker/build-push-action@")
    )
    if (!build) {
      throw new Error("the image job must keep its build-and-push step")
    }

    expect(
      build.with?.push,
      "the smoke test proves the pushed registry artefact"
    ).toBe(true)
    expect(
      build.with?.tags,
      "the commit sha is the rollback unit and must be the only tag"
    ).toBe("${{ env.IMAGE }}:${{ github.sha }}")
    expect(
      job.permissions?.packages,
      "pushing to GHCR requires packages: write"
    ).toBe("write")
  })

  type SmokeFixture =
    | "health.json"
    | "headers-staging.txt"
    | "headers-production.txt"
    | "robots-staging.txt"
    | "robots-production.txt"
    | "home.html"
    | "sitemap.xml"

  /**
   * The smallest responses that satisfy every assertion in the smoke step.
   * They are fixtures for the step's own shell, not a second implementation of
   * the site: each one carries only the bytes the assertion reads.
   */
  function smokeFixtures(): Record<SmokeFixture, string> {
    return {
      "health.json": JSON.stringify({
        status: "ok",
        service: "hay2010-website",
        version: SHA,
        checks: {
          app: "ok",
          config: "ok",
          database: "skipped",
          schema: "skipped",
        },
        features: { forms: false },
        timestamp: "2026-12-13T00:00:00.000Z",
      }),
      "headers-staging.txt":
        "HTTP/1.1 200 OK\r\ncontent-type: text/html\r\n" +
        "x-robots-tag: noindex, nofollow\r\n\r\n",
      "headers-production.txt":
        "HTTP/1.1 200 OK\r\ncontent-type: text/html\r\n\r\n",
      "robots-staging.txt": "User-Agent: *\nDisallow: /\n",
      "robots-production.txt": `User-Agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`,
      "home.html":
        "<!DOCTYPE html><html><head>" +
        `<link rel="canonical" href="${ORIGIN}"/>` +
        "</head><body>hay2010</body></html>",
      "sitemap.xml":
        '<?xml version="1.0" encoding="UTF-8"?>' +
        `<urlset><url><loc>${ORIGIN}</loc></url></urlset>`,
    }
  }

  /**
   * A `docker` that records which runtime environment the step booted and does
   * nothing else. The smoke step only needs pull/run/rm/logs to succeed.
   */
  const DOCKER_STUB = [
    "#!/bin/sh",
    "set -eu",
    'for arg in "$@"; do',
    '  case "$arg" in',
    '    SITE_ENV=*) printf \'%s\\n\' "${arg#SITE_ENV=}" > "$SMOKE_STATE/site-env" ;;',
    "  esac",
    "done",
    "exit 0",
  ].join("\n")

  /**
   * A `curl` that serves a fixture per URL. It reads the SITE_ENV recorded by
   * the docker stub, so the two boots of the same image answer differently —
   * exactly the runtime switch the smoke step exists to prove.
   */
  const CURL_STUB = [
    "#!/bin/sh",
    "set -eu",
    'out=""',
    'url=""',
    "head=0",
    'while [ "$#" -gt 0 ]; do',
    '  case "$1" in',
    '    -o) out="$2"; shift 2 ;;',
    "    -I) head=1; shift ;;",
    "    -*I*) head=1; shift ;;",
    "    -*) shift ;;",
    '    http://*|https://*) url="$1"; shift ;;',
    "    *) shift ;;",
    "  esac",
    "done",
    'site_env="production"',
    'if [ -f "$SMOKE_STATE/site-env" ]; then',
    '  site_env="$(cat "$SMOKE_STATE/site-env")"',
    "fi",
    'fixture=""',
    'case "$url" in',
    '  */api/health) fixture="$SMOKE_FIXTURES/health.json" ;;',
    '  */robots.txt) fixture="$SMOKE_FIXTURES/robots-$site_env.txt" ;;',
    '  */sitemap.xml) fixture="$SMOKE_FIXTURES/sitemap.xml" ;;',
    "  */)",
    '    if [ "$head" -eq 1 ]; then',
    '      fixture="$SMOKE_FIXTURES/headers-$site_env.txt"',
    "    else",
    '      fixture="$SMOKE_FIXTURES/home.html"',
    "    fi",
    "    ;;",
    "esac",
    'if [ -z "$fixture" ]; then',
    '  echo "curl stub: unexpected URL $url" >&2',
    "  exit 22",
    "fi",
    'if [ -n "$out" ]; then',
    '  cp "$fixture" "$out"',
    "else",
    '  cat "$fixture"',
    "fi",
  ].join("\n")

  /**
   * Run the workflow's smoke shell verbatim with fake docker/curl on PATH.
   * Returns the exit status and the combined output, which is what a GitHub log
   * would show.
   */
  function runSmoke(overrides: Partial<Record<SmokeFixture, string>> = {}): {
    status: number
    output: string
  } {
    const dir = mkdtempSync(path.join(os.tmpdir(), "hay2010-smoke-"))
    try {
      const bin = path.join(dir, "bin")
      const fixturesDir = path.join(dir, "fixtures")
      const stateDir = path.join(dir, "state")
      mkdirSync(bin)
      mkdirSync(fixturesDir)
      mkdirSync(stateDir)

      for (const [name, content] of Object.entries({
        ...smokeFixtures(),
        ...overrides,
      })) {
        writeFileSync(path.join(fixturesDir, name), content)
      }
      writeFileSync(path.join(bin, "docker"), DOCKER_STUB, { mode: 0o755 })
      writeFileSync(path.join(bin, "curl"), CURL_STUB, { mode: 0o755 })

      const result = spawnSync("bash", ["-c", smokeScript()], {
        cwd: dir,
        encoding: "utf8",
        timeout: 15_000,
        env: {
          ...process.env,
          PATH: `${bin}${path.delimiter}${process.env.PATH ?? ""}`,
          IMAGE: "ghcr.io/example/hay2010website",
          GITHUB_SHA: SHA,
          SMOKE_FIXTURES: fixturesDir,
          SMOKE_STATE: stateDir,
        },
      })
      expect(
        result.error,
        `the smoke step could not run: ${String(result.error)}`
      ).toBeUndefined()
      return {
        status: result.status ?? -1,
        output: `${result.stdout ?? ""}${result.stderr ?? ""}`,
      }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }

  it("passes when staging and production postures are true", () => {
    const result = runSmoke()
    expect(result.output).not.toContain("::error::")
    expect(result.status, result.output).toBe(0)
  }, 60_000)

  it("fails a false assertion with a readable message, not a broken pipe", () => {
    const base = smokeFixtures()
    const cases: Array<{
      label: string
      overrides: Partial<Record<SmokeFixture, string>>
    }> = [
      {
        label: "health status",
        overrides: {
          "health.json": base["health.json"].replace(
            '"status":"ok"',
            '"status":"error"'
          ),
        },
      },
      {
        label: "health forms flag",
        overrides: {
          "health.json": base["health.json"].replace(
            '"forms":false',
            '"forms":true'
          ),
        },
      },
      {
        label: "health version",
        overrides: {
          "health.json": base["health.json"].replace(SHA, OTHER_SHA),
        },
      },
      {
        label: "staging X-Robots-Tag",
        overrides: {
          "headers-staging.txt":
            "HTTP/1.1 200 OK\r\ncontent-type: text/html\r\n\r\n",
        },
      },
      {
        label: "staging robots.txt disallow-all",
        overrides: {
          "robots-staging.txt": "User-Agent: *\nAllow: /\n",
        },
      },
      {
        label: "production canonical",
        overrides: {
          "home.html": base["home.html"].replace(ORIGIN, WRONG_ORIGIN),
        },
      },
      {
        label: "sitemap lists the runtime origin",
        overrides: {
          "sitemap.xml": base["sitemap.xml"].replace(ORIGIN, WRONG_ORIGIN),
        },
      },
      {
        label: "robots.txt advertises the sitemap",
        overrides: {
          "robots-production.txt": "User-Agent: *\nAllow: /\n",
        },
      },
      {
        label: "production must not carry X-Robots-Tag",
        overrides: {
          "headers-production.txt":
            "HTTP/1.1 200 OK\r\nx-robots-tag: noindex\r\n\r\n",
        },
      },
    ]

    for (const { label, overrides } of cases) {
      const result = runSmoke(overrides)
      expect(
        result.status,
        `${label}: a false assertion must fail the step\n${result.output}`
      ).not.toBe(0)
      expect(
        result.output,
        `${label}: the failure must name the assertion`
      ).toContain(`::error::${label}`)
      expect(
        result.output,
        `${label}: a false assertion must not fail as a broken pipe`
      ).not.toContain("Broken pipe")
    }
  }, 60_000)
})

/**
 * CI gate topology (#114).
 *
 * CMS acceptance runs beside verification, and only an image that passed both
 * can be published. Two GitHub facts behind that shape cannot be executed by a
 * local test: a job with no `needs` is queued as soon as the run starts, and a
 * job whose dependency failed is skipped unless its `if` calls a status
 * function — `always()`, `failure()` or `cancelled()` cause the job to
 * continue; `success()` is the implicit default and does not override the
 * skip. The remote run graph is the acceptance evidence; this guard parses
 * `ci.yml` so the graph and those conditions cannot drift back to the serial
 * topology.
 */
describe("CI gate topology (#114)", () => {
  const CI_WORKFLOW = path.join(".github", "workflows", "ci.yml")

  interface WorkflowJob {
    name?: string
    needs?: string | string[]
    if?: string
  }

  interface Workflow {
    on?: Record<string, unknown>
    jobs: Record<string, WorkflowJob>
  }

  function workflow(): Workflow {
    return yaml.load(
      readFileSync(path.join(ROOT, CI_WORKFLOW), "utf8")
    ) as Workflow
  }

  /** `needs` is a scalar or a list in GitHub's schema; normalise to a set. */
  function needs(jobId: string): string[] {
    const value = workflow().jobs[jobId]?.needs
    if (value === undefined) return []
    return (Array.isArray(value) ? value : [value]).slice().sort()
  }

  /** Every job the job waits for, directly or through another job. */
  function ancestors(jobId: string): string[] {
    const seen = new Set<string>()
    const visit = (id: string) => {
      for (const need of needs(id)) {
        if (seen.has(need)) continue
        seen.add(need)
        visit(need)
      }
    }
    visit(jobId)
    return [...seen].sort()
  }

  /**
   * A failed need skips the dependent job. Only a status check function in the
   * job's `if` makes GitHub run it anyway, so any of those here would let a red
   * CMS publish an image.
   */
  function canRunAfterFailure(condition: string | undefined): boolean {
    return /\b(?:always|failure|cancelled)\s*\(/.test(condition ?? "")
  }

  it("runs CMS acceptance beside verification, not after it", () => {
    expect(
      ancestors("verify"),
      "verification waits only for the change detector"
    ).toEqual(["changes"])
    expect(
      ancestors("cms"),
      "cms waits only for the change detector, never for verify"
    ).toEqual(["changes"])
  })

  it("starts the image only after verification and CMS acceptance", () => {
    expect(
      needs("image"),
      "the image waits for both gate jobs and the detector they read"
    ).toEqual(["changes", "cms", "verify"])
  })

  it("runs the docs integrity gate on every event and through CI required", () => {
    const job = workflow().jobs.docs
    expect(job, "ci.yml must define the docs job").toBeDefined()
    expect(job?.name, "the job name PR checks will show").toBe("Docs integrity")
    expect(
      job?.if,
      "no condition: a docs-only pull request must still run this gate"
    ).toBeUndefined()
    expect(
      needs("docs"),
      "the docs job waits only for the change detector"
    ).toEqual(["changes"])
    expect(needs("required")).toContain("docs")
  })

  it("keeps the image push-only and skipped when CMS fails", () => {
    const job = workflow().jobs.image
    expect(
      job?.if,
      "a push publishes one image; a pull request only verifies"
    ).toContain("github.event_name == 'push'")
    expect(
      job?.if,
      "a docs-only push must not publish an image"
    ).toContain("needs.changes.outputs.docs_only != 'true'")
    expect(
      canRunAfterFailure(job?.if),
      "a failed dependency must skip the image, never build it anyway"
    ).toBe(false)
    expect(
      Object.keys(workflow().on ?? {}),
      "pull requests still run the gate, where only the image is skipped"
    ).toContain("pull_request")
  })

  it("keeps deploy behind the image without overriding a failed need", () => {
    expect(needs("deploy")).toEqual(["deploy-config", "image"])
    expect(
      canRunAfterFailure(workflow().jobs.deploy?.if),
      "deploy must not run through a failed image"
    ).toBe(false)
  })
})

/**
 * Required aggregate check (#115).
 *
 * Branch protection names one status, not one job per suite: `CI required` is
 * the check the `main` ruleset will require (#117). Two GitHub facts shape it:
 *
 *  - a job whose dependency failed is skipped unless its `if` calls a status
 *    function, so the aggregate needs `always()` to report a verdict at all;
 *  - a deliberately skipped job (`image` on a pull request, the heavy jobs on a
 *    docs-only run after #116) is not a failure, or a pull request could never
 *    merge.
 *
 * The guard parses `ci.yml` for that shape, then runs the workflow's own shell
 * with fabricated `needs` payloads, so a mutated result-set evaluation fails
 * here instead of turning a red gate green in GitHub.
 */
describe("required aggregate check (#115)", () => {
  const CI_WORKFLOW = path.join(".github", "workflows", "ci.yml")
  const CHECK_NAME = "CI required"
  const GATE_STEP = "Evaluate the gate"

  interface WorkflowStep {
    name?: string
    uses?: string
    run?: string
    env?: Record<string, string>
    "continue-on-error"?: boolean
  }

  interface WorkflowJob {
    name?: string
    needs?: string | string[]
    if?: string
    permissions?: Record<string, string>
    environment?: unknown
    steps?: WorkflowStep[]
    "continue-on-error"?: boolean
  }

  interface Workflow {
    on?: Record<string, unknown>
    jobs: Record<string, WorkflowJob>
  }

  type GateResults = Record<
    string,
    { result: string; outputs?: Record<string, string> }
  >

  function workflow(): Workflow {
    return yaml.load(
      readFileSync(path.join(ROOT, CI_WORKFLOW), "utf8")
    ) as Workflow
  }

  function entries(): Array<[string, WorkflowJob]> {
    return Object.entries(workflow().jobs)
  }

  /** The one job whose `name` is the check branch protection reads. */
  function requiredJob(): { id: string; job: WorkflowJob } {
    const matches = entries().filter(([, job]) => job.name === CHECK_NAME)
    if (matches.length !== 1) {
      throw new Error(
        `${CI_WORKFLOW} must define exactly one job named "${CHECK_NAME}" (found ${matches.length})`
      )
    }
    return { id: matches[0][0], job: matches[0][1] }
  }

  /** `needs` is a scalar or a list in GitHub's schema; normalise to a set. */
  function sortedNeeds(job: WorkflowJob): string[] {
    if (job.needs === undefined) return []
    return (Array.isArray(job.needs) ? job.needs : [job.needs]).slice().sort()
  }

  /** The inline shell that turns `needs` results into the check's verdict. */
  function gateStep(): WorkflowStep {
    const step = (requiredJob().job.steps ?? []).find(
      (candidate) => candidate.name === GATE_STEP
    )
    if (!step) {
      throw new Error(
        `the "${CHECK_NAME}" job must keep the "${GATE_STEP}" step (${CI_WORKFLOW})`
      )
    }
    if (typeof step.run !== "string") {
      throw new Error("the aggregate step must stay an inline shell script")
    }
    return step
  }

  /** Run the workflow's own aggregation shell with fabricated needs results. */
  function evaluate(results: GateResults): {
    status: number
    output: string
  } {
    const result = spawnSync("bash", ["-c", gateStep().run as string], {
      cwd: ROOT,
      encoding: "utf8",
      timeout: 15_000,
      env: {
        ...process.env,
        NEEDS: JSON.stringify(results),
        GITHUB_STEP_SUMMARY: "",
      },
    })
    expect(
      result.error,
      `the aggregate step could not run: ${String(result.error)}`
    ).toBeUndefined()
    return {
      status: result.status ?? -1,
      output: `${result.stdout ?? ""}${result.stderr ?? ""}`,
    }
  }

  it("defines exactly one check named CI required", () => {
    const jobEntries = entries()
    expect(
      jobEntries.filter(([id]) => id === CHECK_NAME),
      "the check name is a job `name:`, not a job id"
    ).toEqual([])

    const named = jobEntries.filter(([, job]) => job.name === CHECK_NAME)
    expect(
      named,
      `${CI_WORKFLOW} must define exactly one "${CHECK_NAME}" job`
    ).toHaveLength(1)
    expect(
      named[0][1]["continue-on-error"],
      "a continue-on-error aggregate would report green when the gate failed"
    ).toBeUndefined()
  })

  it("runs on every pull request and every push, even after a failed need", () => {
    const triggers = workflow().on ?? {}
    for (const event of ["push", "pull_request"]) {
      expect(
        Object.keys(triggers),
        `the workflow must still trigger on ${event}`
      ).toContain(event)
      const trigger = triggers[event] as Record<string, unknown> | null
      if (trigger) {
        expect(
          trigger,
          `a workflow-level path filter on ${event} leaves the required check pending`
        ).not.toHaveProperty("paths")
        expect(
          trigger,
          `a workflow-level path filter on ${event} leaves the required check pending`
        ).not.toHaveProperty("paths-ignore")
      }
    }

    const { job } = requiredJob()
    expect(
      job.if,
      "always() is what runs the check after a failed gate job"
    ).toBe("always()")
    expect(
      job.environment,
      "an environment rule would hold the required check back"
    ).toBeUndefined()
  })

  it("aggregates the gate jobs that exist today and reads their results", () => {
    const jobs = workflow().jobs
    const { job } = requiredJob()
    expect(
      sortedNeeds(job),
      "the aggregate names the detector and the gate jobs, and only those"
    ).toEqual(["browser", "changes", "cms", "docs", "image", "secrets", "verify"])
    for (const id of ["verify", "browser", "cms", "docs", "image", "changes", "secrets"]) {
      expect(jobs[id], `${id} is in needs and must still exist`).toBeDefined()
    }
    expect(
      gateStep().env?.NEEDS,
      "GitHub hands the job its results through toJSON(needs)"
    ).toBe("${{ toJSON(needs) }}")
  })

  it("never deploys anything", () => {
    const { job } = requiredJob()
    expect(
      job.permissions,
      "the aggregate reads the repository and nothing else"
    ).toEqual({ contents: "read" })
    expect(
      job.environment,
      "the aggregate must not bind a deployment environment"
    ).toBeUndefined()

    const steps = job.steps ?? []
    expect(steps.length, "the aggregate is a shell step, not a pipeline")
      .toBeGreaterThan(0)
    for (const step of steps) {
      expect(
        step.uses,
        "the aggregate runs no action, third-party or first-party"
      ).toBeUndefined()
      expect(
        step["continue-on-error"],
        "a masked step could never fail the gate"
      ).toBeUndefined()
      expect(
        JSON.stringify(step),
        "the aggregate must hold no deploy, registry or container command"
      ).not.toMatch(/\b(?:deploy|docker|coolify|ghcr|registry)\b/i)
    }
  })

  it("treats success and skipped as pass, and failure and cancelled as fail", () => {
    const cases: Array<{
      label: string
      results: GateResults
      pass: boolean
      job: string
      result: string
    }> = [
      {
        label: "every gate job succeeded",
        results: {
          changes: { result: "success" },
          verify: { result: "success" },
          cms: { result: "success" },
          image: { result: "success" },
        },
        pass: true,
        job: "verify",
        result: "success",
      },
      {
        label: "the image was deliberately skipped on a pull request",
        results: {
          changes: { result: "success" },
          verify: { result: "success" },
          cms: { result: "success" },
          image: { result: "skipped" },
        },
        pass: true,
        job: "image",
        result: "skipped",
      },
      {
        label: "CMS acceptance failed",
        results: {
          changes: { result: "success" },
          verify: { result: "success" },
          cms: { result: "failure" },
          image: { result: "skipped" },
        },
        pass: false,
        job: "cms",
        result: "failure",
      },
      {
        label: "verification was cancelled",
        results: {
          changes: { result: "success" },
          verify: { result: "cancelled" },
          cms: { result: "success" },
          image: { result: "skipped" },
        },
        pass: false,
        job: "verify",
        result: "cancelled",
      },
      {
        label: "a docs-only change skipped every heavy job",
        results: {
          changes: {
            result: "success",
            outputs: { docs_only: "true", changed_count: "2" },
          },
          verify: { result: "skipped" },
          cms: { result: "skipped" },
          image: { result: "skipped" },
        },
        pass: true,
        job: "verify",
        result: "skipped",
      },
      {
        label: "the change detector failed",
        results: {
          changes: { result: "failure" },
          verify: { result: "skipped" },
          cms: { result: "skipped" },
          image: { result: "skipped" },
        },
        pass: false,
        job: "changes",
        result: "failure",
      },
    ]

    for (const testCase of cases) {
      const { status, output } = evaluate(testCase.results)
      const summary = `${testCase.pass ? "PASS" : "FAIL"} ${testCase.job}: ${testCase.result}`
      expect(
        output,
        `${testCase.label}: the raw needs results must be printed`
      ).toContain(`"result": "${testCase.result}"`)
      expect(
        output,
        `${testCase.label}: the readable summary must report ${summary}`
      ).toContain(summary)

      if (testCase.pass) {
        expect(status, `${testCase.label}: must pass\n${output}`).toBe(0)
        expect(
          output,
          `${testCase.label}: a pass must not print an annotation error`
        ).not.toContain("::error::")
        continue
      }

      expect(status, `${testCase.label}: must fail\n${output}`).not.toBe(0)
      expect(
        output,
        `${testCase.label}: the annotation must name the failed need`
      ).toContain("::error::CI required failed:")
      expect(
        output,
        `${testCase.label}: the annotation must name the job and its result`
      ).toContain(`${testCase.job} (${testCase.result})`)
    }
  })

  it("fails closed when it aggregates no job", () => {
    const { status, output } = evaluate({})
    expect(
      status,
      `an aggregate that checks nothing must never pass\n${output}`
    ).not.toBe(0)
    expect(output).toContain("::error::CI required aggregated no jobs")
  })
})

/**
 * One deploy queue, never cancelled (#118).
 *
 * GitHub applies a workflow-level concurrency group to the whole run: with
 * `cancel-in-progress: true`, a newer push cancels the older run wherever it is,
 * including mid-deploy, and a cancelled step can leave Coolify pointing at a tag
 * that is not running. A job-level group is separate: it queues only that job,
 * and the group name is shared with any other workflow that names it. The two
 * writers of the Coolify image tag are therefore `ci.yml`'s `deploy` job and
 * `rollback.yml`; they must share one literal group with cancellation off.
 *
 * GitHub's scheduler is remote behaviour no local run can exercise, so the
 * guard parses both workflows. It also feeds the pre-#118 YAML through the same
 * check: "#104: a control that cannot fail is documentation".
 */
describe("deploy and rollback share one queue (#118)", () => {
  const CI_WORKFLOW = path.join(".github", "workflows", "ci.yml")
  const ROLLBACK_WORKFLOW = path.join(".github", "workflows", "rollback.yml")
  const SHARED_GROUP = "deploy-staging"
  const PR_ONLY_CANCEL = "${{ github.event_name == 'pull_request' }}"

  interface ConcurrencyConfig {
    group?: string
    "cancel-in-progress"?: boolean | string
  }

  interface WorkflowJob {
    concurrency?: ConcurrencyConfig
  }

  interface Workflow {
    concurrency?: ConcurrencyConfig
    jobs: Record<string, WorkflowJob>
  }

  function load(relative: string): Workflow {
    return yaml.load(
      readFileSync(path.join(ROOT, relative), "utf8")
    ) as Workflow
  }

  /** The rollback outlet is one job today; accept either level, never both. */
  function rollbackQueue(workflow: Workflow): ConcurrencyConfig | undefined {
    return workflow.concurrency ?? workflow.jobs.rollback?.concurrency
  }

  /**
   * Every violated #118 invariant, so one regression names the block that
   * drifted. The run group must also stay different from the deploy group: a
   * run holding `deploy-staging` at workflow level would wait, inside itself,
   * for its own deploy job — the one way this shape can deadlock.
   */
  function queueViolations(ci: Workflow, rollback: Workflow): string[] {
    const violations: string[] = []

    const run = ci.concurrency
    if (!run) {
      violations.push("ci.yml: the run needs a workflow-level concurrency group")
    } else {
      const group = run.group ?? ""
      if (!/\$\{\{\s*github\.ref\s*\}\}/.test(group)) {
        violations.push(
          "ci.yml: the run group must be stable per ref (github.ref)"
        )
      }
      if (/github\.event_name/.test(group)) {
        violations.push(
          "ci.yml: the run group must not vary by event, or a push escapes the queue"
        )
      }
      if (group.includes(SHARED_GROUP)) {
        violations.push(
          "ci.yml: the run group must differ from the deploy group, or the deploy job waits on its own run"
        )
      }
      if (run["cancel-in-progress"] !== PR_ONLY_CANCEL) {
        violations.push(
          `ci.yml: cancel-in-progress must be ${PR_ONLY_CANCEL}, so only a pull request cancels`
        )
      }
    }

    const deploy = ci.jobs.deploy?.concurrency
    if (!deploy) {
      violations.push("ci.yml: the deploy job needs its own concurrency group")
    } else {
      if (deploy.group !== SHARED_GROUP) {
        violations.push(`ci.yml: the deploy group must be ${SHARED_GROUP}`)
      }
      if (deploy["cancel-in-progress"] !== false) {
        violations.push(
          "ci.yml: the deploy job must set cancel-in-progress: false"
        )
      }
    }

    const rollbackConfig = rollbackQueue(rollback)
    if (!rollbackConfig) {
      violations.push("rollback.yml: rollback needs the shared concurrency group")
    } else {
      if (rollbackConfig.group !== SHARED_GROUP) {
        violations.push(
          `rollback.yml: the rollback group must be ${SHARED_GROUP}`
        )
      }
      if (rollbackConfig["cancel-in-progress"] !== false) {
        violations.push(
          "rollback.yml: rollback must set cancel-in-progress: false"
        )
      }
    }

    if (
      deploy?.group !== undefined &&
      rollbackConfig?.group !== undefined &&
      deploy.group !== rollbackConfig.group
    ) {
      violations.push("ci.yml and rollback.yml must name the same deploy queue")
    }

    return violations
  }

  it("keeps the deploy queue and the cancellation rules on both workflows", () => {
    expect(
      queueViolations(load(CI_WORKFLOW), load(ROLLBACK_WORKFLOW)),
      "the parsed workflow shape is the only local evidence for GitHub's scheduler (#118)"
    ).toEqual([])
  })

  it("rejects the pre-change YAML, so the guard can fail", () => {
    const beforeCi = [
      "concurrency:",
      "  group: ci-${{ github.ref }}",
      "  cancel-in-progress: true",
      "jobs:",
      "  deploy:",
      "    needs: image",
      "",
    ].join("\n")
    const beforeRollback = [
      "concurrency:",
      "  group: rollback-staging",
      "  cancel-in-progress: false",
      "jobs:",
      "  rollback:",
      "    runs-on: ubuntu-24.04",
      "",
    ].join("\n")

    const violations = queueViolations(
      yaml.load(beforeCi) as Workflow,
      yaml.load(beforeRollback) as Workflow
    )
    expect(
      violations,
      "the pre-#118 shape must violate each acceptance rule, not pass silently"
    ).toEqual(
      expect.arrayContaining([
        expect.stringContaining("cancel-in-progress must be"),
        expect.stringContaining("deploy job needs its own concurrency group"),
        expect.stringContaining("rollback group must be deploy-staging"),
      ])
    )
  })
})

/**
 * Pinned runtime and base images (#111).
 *
 * Reproducibility is a structural contract no served document can reveal: the
 * package manifest, the committed Node version file and CI must agree on one
 * exact Node/npm pair, and every external base image must be referenced by
 * digest so a moved tag cannot change what a clean runner builds. The versions
 * are asserted literally because the digest-pinned image is the independent
 * source of truth: `node:22-bookworm-slim@sha256:bb1b…` resolves Node 22.24.0
 * and npm 10.9.9 (verified 2026-12-13). Bump these values with the digest.
 */
describe("pinned runtime and base images (#111)", () => {
  /** Payload 3's floor: the runtime may move up, never below this. */
  const PAYLOAD_NODE_FLOOR = "22.23.5"
  /** Resolved from the digest-pinned `node:22-bookworm-slim` base. */
  const NODE_VERSION = "22.24.0"
  const NPM_VERSION = "10.9.9"
  /** `name:tag@sha256:<64 hex>`: the human tag stays, the digest is mandatory. */
  const DIGEST_PINNED = /^[a-z0-9][a-z0-9._/-]*:[A-Za-z0-9._-]+@sha256:[0-9a-f]{64}$/
  const DIGEST = /@sha256:[0-9a-f]{64}$/

  function read(relative: string): string {
    return readFileSync(path.join(ROOT, relative), "utf8")
  }

  function numeric(version: string): number[] {
    return version.split(".").map(Number)
  }

  /** `true` when `left` is the same version as or newer than `right`. */
  function atLeast(left: string, right: string): boolean {
    const a = numeric(left)
    const b = numeric(right)
    for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
      const difference = (a[index] ?? 0) - (b[index] ?? 0)
      if (difference !== 0) return difference > 0
    }
    return true
  }

  it("declares one exact package manager and a bounded runtime", () => {
    const manifest = JSON.parse(read("package.json")) as {
      packageManager?: string
      engines?: { node?: string; npm?: string }
    }

    expect(
      manifest.packageManager,
      "packageManager must name the exact npm release bundled in the pinned Node image"
    ).toBe(`npm@${NPM_VERSION}`)

    const nvmrc = read(".nvmrc").trim()
    expect(
      nvmrc,
      "commit the Node version resolved from the digest-pinned base image"
    ).toBe(NODE_VERSION)

    const nodeRange = manifest.engines?.node ?? ""
    const nodeFloor = nodeRange.match(/>=\s*(\d+\.\d+\.\d+)/)?.[1]
    expect(nodeFloor, "engines.node must declare an explicit floor").toBeDefined()
    expect(
      atLeast(nodeFloor ?? "0.0.0", PAYLOAD_NODE_FLOOR),
      `engines.node must keep Payload 3's ${PAYLOAD_NODE_FLOOR} floor`
    ).toBe(true)
    expect(
      atLeast(nvmrc, nodeFloor ?? "0.0.0"),
      ".nvmrc must satisfy the engines.node floor"
    ).toBe(true)

    const nodeCap = nodeRange.match(/<\s*(\d+)/)?.[1]
    expect(nodeCap, "engines.node must cap the major version").toBeDefined()
    expect(
      Number(nvmrc.split(".")[0]),
      ".nvmrc must stay under the engines.node major cap"
    ).toBeLessThan(Number(nodeCap))

    const npmRange = manifest.engines?.npm ?? ""
    expect(
      npmRange.match(/>=\s*(\d+\.\d+\.\d+)/)?.[1],
      "engines.npm must declare the pinned npm floor"
    ).toBe(NPM_VERSION)
    expect(npmRange, "engines.npm must cap the major version").toMatch(
      /<\s*\d+/
    )
  })

  it("pins every Dockerfile base image by digest", () => {
    const text = read("Dockerfile")
    const fromLines = [...text.matchAll(/^FROM\s+(\S+)(?:\s+AS\s+(\w+))?\s*$/gim)]
    const stages = new Set<string>()
    const external: string[] = []
    const unpinned: string[] = []
    const withoutTag: string[] = []

    for (const match of fromLines) {
      const reference = match[1]
      // `FROM deps AS migrator` inherits a stage built by this file.
      if (stages.has(reference.toLowerCase())) {
        if (match[2]) stages.add(match[2].toLowerCase())
        continue
      }
      external.push(reference)
      if (!DIGEST.test(reference)) unpinned.push(reference)
      else if (!reference.split("@")[0].includes(":")) withoutTag.push(reference)
      if (match[2]) stages.add(match[2].toLowerCase())
    }

    expect(
      unpinned,
      "every external base image must be `name:tag@sha256:<digest>`"
    ).toEqual([])
    expect(
      withoutTag,
      "keep the human-readable tag before the digest"
    ).toEqual([])
    expect(
      external.filter((reference) =>
        reference.startsWith("node:22-bookworm-slim@sha256:")
      ),
      "every application stage builds on the pinned Node 22 Debian base"
    ).toEqual(external)
    expect(
      fromLines.length,
      "the Dockerfile stages must exist"
    ).toBeGreaterThanOrEqual(4)
  })

  it("pins every Compose service image by digest", () => {
    const config = yaml.load(read("docker-compose.yml")) as {
      services: Record<string, { image?: string }>
    }
    const images = Object.entries(config.services)
      .filter(([, service]) => service.image)
      .map(([name, service]) => [name, service.image as string] as const)

    expect(images.map(([name]) => name).sort()).toEqual([
      "hay2010-postgres",
      "proxy",
    ])
    for (const [name, image] of images) {
      expect(
        image,
        `${name} must be pinned as name:tag@sha256:<digest>`
      ).toMatch(DIGEST_PINNED)
    }
    expect(
      config.services["hay2010-postgres"].image,
      "the database tag must stay PostgreSQL 17 Alpine"
    ).toMatch(/^postgres:17-alpine@sha256:/)
    expect(
      config.services.proxy.image,
      "the proxy tag must stay the Caddy 2.11 Alpine line"
    ).toMatch(/^caddy:2\.11-alpine@sha256:/)
  })

  it("removes unused package managers from the runtime image", () => {
    const text = read("Dockerfile")
    const runnerIndex = text.indexOf("AS runner")
    expect(runnerIndex, "the runtime stage must exist").toBeGreaterThan(-1)
    const runner = text.slice(runnerIndex)
    expect(
      runner,
      "the runtime stage must delete the bundled npm/corepack/yarn trees"
    ).toMatch(/rm -rf \/usr\/local\/lib\/node_modules \/opt\/yarn-v\*/)
    for (const binary of ["npm", "npx", "corepack", "yarn", "yarnpkg"]) {
      expect(
        runner,
        `the runtime stage must remove the ${binary} shim`
      ).toContain(`/usr/local/bin/${binary}`)
    }
    expect(runner, "the server still starts with node server.js").toContain(
      'CMD ["node", "server.js"]'
    )
  })

  it("reads the pinned Node version in both CI jobs", () => {
    const workflow = yaml.load(read(".github/workflows/ci.yml")) as {
      env?: Record<string, unknown>
      jobs: Record<string, { steps?: Array<Record<string, unknown>> }>
    }

    expect(
      workflow.env ?? {},
      "no loose NODE_VERSION variable may remain"
    ).not.toHaveProperty("NODE_VERSION")

    for (const job of ["verify", "cms"]) {
      const setup = (workflow.jobs[job]?.steps ?? []).filter(
        (step) =>
          typeof step.uses === "string" &&
          step.uses.startsWith("actions/setup-node@")
      )
      expect(setup, `${job} must configure Node exactly once`).toHaveLength(1)
      const withBlock = (setup[0].with ?? {}) as Record<string, unknown>
      expect(
        withBlock["node-version-file"],
        `${job} must read the pinned Node version from .nvmrc`
      ).toBe(".nvmrc")
      expect(
        withBlock,
        `${job} must not configure a loose node-version major`
      ).not.toHaveProperty("node-version")
    }

    expect(
      read(".github/workflows/ci.yml"),
      "a loose NODE_VERSION variable must not return"
    ).not.toMatch(/NODE_VERSION/)
  })
})

/**
 * Documentation-only change scope (#116).
 *
 * A documentation-only change must skip the heavy jobs without leaving the
 * required check pending. Two GitHub facts decide the shape, and neither is
 * observable in a local run:
 *
 *  - a workflow-level `paths` filter leaves `CI required` pending forever, so
 *    the scope is a job-level condition;
 *  - `needs.<job>` only exists for jobs named in `needs`, so the detector must
 *    be a dependency of every job that reads `docs_only`.
 *
 * The guard parses `ci.yml` for that shape, then runs the detector's own shell
 * against fixture path lists with a stubbed `git`. An empty change list, a
 * manual dispatch and a push without a previous commit are deliberately *not*
 * docs-only: skipping verification there would be a false green.
 */
describe("documentation-only change scope (#116)", () => {
  const CI_WORKFLOW = path.join(".github", "workflows", "ci.yml")
  const JOB_ID = "changes"
  const JOB_NAME = "Detect change scope"
  const SCOPE_STEP_ID = "scope"
  const REQUIRED_NAME = "CI required"
  const GATE_STEP = "Evaluate the gate"
  const ZERO_SHA = "0".repeat(40)
  const SHA = "0123456789abcdef0123456789abcdef01234567"

  interface WorkflowStep {
    id?: string
    name?: string
    uses?: string
    run?: string
    with?: Record<string, unknown>
  }

  interface WorkflowJob {
    name?: string
    needs?: string | string[]
    if?: string
    outputs?: Record<string, string>
    steps?: WorkflowStep[]
  }

  interface Workflow {
    on?: Record<string, Record<string, unknown> | null>
    jobs: Record<string, WorkflowJob>
  }

  function workflow(): Workflow {
    return yaml.load(
      readFileSync(path.join(ROOT, CI_WORKFLOW), "utf8")
    ) as Workflow
  }

  /** `needs` is a scalar or a list in GitHub's schema; normalise to a set. */
  function sortedNeeds(jobId: string): string[] {
    const value = workflow().jobs[jobId]?.needs
    if (value === undefined) return []
    return (Array.isArray(value) ? value : [value]).slice().sort()
  }

  function condition(jobId: string): string {
    const value = workflow().jobs[jobId]?.if
    expect(
      value,
      `${jobId} must carry a job-level condition, never a workflow path filter`
    ).toBeTypeOf("string")
    return value as string
  }

  /** The detector step that produces the scope outputs and the summary. */
  function detectStep(): WorkflowStep {
    const job = workflow().jobs[JOB_ID]
    if (!job) {
      throw new Error(`${CI_WORKFLOW} must define the "${JOB_ID}" job`)
    }
    const step = (job.steps ?? []).find(
      (candidate) => candidate.id === SCOPE_STEP_ID
    )
    if (!step || typeof step.run !== "string") {
      throw new Error(
        `the "${JOB_ID}" job must keep the "${SCOPE_STEP_ID}" shell step`
      )
    }
    return step
  }

  function detectScript(): string {
    return detectStep().run as string
  }

  /** The aggregate shell that turns `needs` results into the gate verdict. */
  function gateStep(): WorkflowStep {
    const matches = Object.entries(workflow().jobs).filter(
      ([, job]) => job.name === REQUIRED_NAME
    )
    expect(
      matches,
      `${CI_WORKFLOW} must define exactly one "${REQUIRED_NAME}" job`
    ).toHaveLength(1)
    const step = (matches[0][1].steps ?? []).find(
      (candidate) => candidate.name === GATE_STEP
    )
    if (!step || typeof step.run !== "string") {
      throw new Error(
        `the "${REQUIRED_NAME}" job must keep the "${GATE_STEP}" step`
      )
    }
    return step
  }

  function evaluate(results: Record<string, unknown>): {
    status: number
    output: string
  } {
    const result = spawnSync("bash", ["-c", gateStep().run as string], {
      cwd: ROOT,
      encoding: "utf8",
      timeout: 15_000,
      env: {
        ...process.env,
        NEEDS: JSON.stringify(results),
        GITHUB_STEP_SUMMARY: "",
      },
    })
    expect(
      result.error,
      `the aggregate step could not run: ${String(result.error)}`
    ).toBeUndefined()
    return {
      status: result.status ?? -1,
      output: `${result.stdout ?? ""}${result.stderr ?? ""}`,
    }
  }

  /**
   * A `git` that answers every revision query and prints one fixture list for
   * `git diff --name-only`. The detector's shell is the real one from
   * `ci.yml`; only the repository is replaced.
   */
  const GIT_STUB = [
    "#!/bin/sh",
    "set -eu",
    'case "$1" in',
    "  fetch|rev-parse|merge-base|cat-file) exit 0 ;;",
    "  diff)",
    '    cat "$FIXTURE_PATHS"',
    "    exit 0",
    "    ;;",
    '  *) echo "git stub: unexpected arguments: $*" >&2; exit 1 ;;',
    "esac",
  ].join("\n")

  interface DetectionCase {
    label: string
    event: string
    baseRef?: string
    before?: string
    paths: string[]
    docsOnly: string
    changedCount: string
  }

  function runDetection(testCase: DetectionCase): {
    status: number
    outputs: Record<string, string>
    summary: string
    output: string
  } {
    const dir = mkdtempSync(path.join(os.tmpdir(), "hay2010-scope-"))
    try {
      const bin = path.join(dir, "bin")
      const fixture = path.join(dir, "paths.txt")
      const outputFile = path.join(dir, "github-output")
      const summaryFile = path.join(dir, "github-summary")
      mkdirSync(bin)
      writeFileSync(
        fixture,
        testCase.paths.length ? `${testCase.paths.join("\n")}\n` : ""
      )
      writeFileSync(path.join(bin, "git"), GIT_STUB, { mode: 0o755 })
      writeFileSync(outputFile, "")
      writeFileSync(summaryFile, "")

      const result = spawnSync("bash", ["-c", detectScript()], {
        cwd: dir,
        encoding: "utf8",
        timeout: 15_000,
        env: {
          ...process.env,
          PATH: `${bin}${path.delimiter}${process.env.PATH ?? ""}`,
          FIXTURE_PATHS: fixture,
          EVENT_NAME: testCase.event,
          BASE_REF: testCase.baseRef ?? "",
          PUSH_BEFORE: testCase.before ?? "",
          HEAD_SHA: SHA,
          GITHUB_SHA: SHA,
          GITHUB_OUTPUT: outputFile,
          GITHUB_STEP_SUMMARY: summaryFile,
        },
      })
      expect(
        result.error,
        `the detector step could not run: ${String(result.error)}`
      ).toBeUndefined()

      const outputs: Record<string, string> = {}
      for (const line of readFileSync(outputFile, "utf8").split("\n")) {
        const separator = line.indexOf("=")
        if (separator > 0) {
          outputs[line.slice(0, separator)] = line.slice(separator + 1)
        }
      }
      return {
        status: result.status ?? -1,
        outputs,
        summary: readFileSync(summaryFile, "utf8"),
        output: `${result.stdout ?? ""}${result.stderr ?? ""}`,
      }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }

  it("keeps the workflow trigger free of path filters", () => {
    const triggers = workflow().on ?? {}
    for (const event of ["push", "pull_request"]) {
      expect(
        triggers,
        `the workflow must still run on ${event}`
      ).toHaveProperty(event)
      const trigger = triggers[event] ?? {}
      expect(
        trigger,
        `a workflow-level ${event}.paths filter leaves CI required pending`
      ).not.toHaveProperty("paths")
      expect(
        trigger,
        `a workflow-level ${event}.paths-ignore filter leaves CI required pending`
      ).not.toHaveProperty("paths-ignore")
    }
  })

  it("detects the scope in a job that publishes it and its summary", () => {
    const job = workflow().jobs[JOB_ID]
    if (!job) {
      throw new Error(`${CI_WORKFLOW} must define the "${JOB_ID}" job`)
    }
    expect(
      job.name,
      "the detector's check name must say what it does"
    ).toBe(JOB_NAME)
    expect(
      job.if,
      "the detector runs on every event; the event is handled inside the script"
    ).toBeUndefined()
    expect(
      job.needs,
      "the detector must not wait for a gate job"
    ).toBeUndefined()
    expect(job.outputs?.docs_only).toBe(
      "${{ steps.scope.outputs.docs_only }}"
    )
    expect(job.outputs?.changed_count).toBe(
      "${{ steps.scope.outputs.changed_count }}"
    )

    const checkout = (job.steps ?? []).find((step) =>
      step.uses?.startsWith("actions/checkout@")
    )
    expect(
      checkout?.with?.["fetch-depth"],
      "full history is what makes origin/<base> and the merge base available"
    ).toBe(0)

    const script = detectScript()
    expect(script, "the detector compares against the PR base").toContain(
      "origin/${BASE_REF}...HEAD"
    )
    expect(
      script,
      "the detector compares a push with its previous commit"
    ).toContain("${PUSH_BEFORE}..${HEAD_SHA}")
    expect(
      script,
      "rename detection must not hide a removed code path"
    ).toContain("git diff --no-renames --name-only")
    expect(
      script,
      "a zero previous commit means a new branch: run the full gate"
    ).toContain(ZERO_SHA)
    expect(script, "a manual dispatch always runs the full gate").toContain(
      "workflow_dispatch"
    )
    expect(script, "the detection must be visible in the job summary").toContain(
      "GITHUB_STEP_SUMMARY"
    )
  })

  it("skips verification, the browser gate, CMS acceptance and the image on docs-only changes", () => {
    for (const jobId of ["verify", "browser", "cms"]) {
      expect(
        sortedNeeds(jobId),
        `${jobId} must depend on the detector to read its output`
      ).toEqual(["changes"])
      expect(
        condition(jobId),
        `${jobId} must skip only when docs_only is exactly true`
      ).toContain("needs.changes.outputs.docs_only != 'true'")
      expect(
        condition(jobId),
        `${jobId} must not run after the detector failed or was skipped`
      ).not.toMatch(/\b(?:always|failure|cancelled)\s*\(/)
    }

    expect(
      sortedNeeds("image"),
      "the image still waits for both gate jobs, plus the detector"
    ).toEqual(["changes", "cms", "verify"])
    const imageCondition = condition("image")
    expect(imageCondition, "the image stays push-only").toContain(
      "github.event_name == 'push'"
    )
    expect(
      imageCondition,
      "a docs-only push must not publish an image"
    ).toContain("needs.changes.outputs.docs_only != 'true'")
    expect(
      imageCondition,
      "a status function would run the image after a failed dependency"
    ).not.toMatch(/\b(?:always|failure|cancelled)\s*\(/)
  })

  it("keeps CI required green when every heavy job is deliberately skipped", () => {
    const matches = Object.entries(workflow().jobs).filter(
      ([, job]) => job.name === REQUIRED_NAME
    )
    expect(
      matches,
      `${CI_WORKFLOW} must keep the ${REQUIRED_NAME} aggregate`
    ).toHaveLength(1)
    expect(
      sortedNeeds(matches[0][0]),
      "the aggregate reads the detector's result too, so a failed detection fails closed"
    ).toEqual(["browser", "changes", "cms", "docs", "image", "secrets", "verify"])
    expect(
      matches[0][1].if,
      "always() is what reports the gate after a failed need"
    ).toBe("always()")

    const skipped = evaluate({
      changes: {
        result: "success",
        outputs: {
          docs_only: "true",
          changed_count: "3",
          reason: "every changed path is documentation",
        },
      },
      verify: { result: "skipped" },
      cms: { result: "skipped" },
      image: { result: "skipped" },
      docs: { result: "success" },
    })
    expect(
      skipped.status,
      `a docs-only run must report success\n${skipped.output}`
    ).toBe(0)
    expect(skipped.output).toContain("PASS verify: skipped")
    expect(skipped.output).toContain("PASS cms: skipped")
    expect(skipped.output).toContain("PASS image: skipped")
    expect(skipped.output).toContain("PASS docs: success")
    expect(skipped.output, "the required check must show why it passed").toContain(
      "docs_only=true"
    )
  })

  it("fails CI required when the detector itself failed", () => {
    const failed = evaluate({
      changes: { result: "failure" },
      verify: { result: "skipped" },
      cms: { result: "skipped" },
      image: { result: "skipped" },
    })
    expect(
      failed.status,
      `a failed detector must not turn the gate green\n${failed.output}`
    ).not.toBe(0)
    expect(failed.output).toContain("changes (failure)")
  })

  it("classifies docs-only, mixed, empty, new-branch and manual runs", () => {
    const cases: DetectionCase[] = [
      {
        label: "documentation-only pull request",
        event: "pull_request",
        baseRef: "main",
        paths: ["docs/research/ci-cd-workflow-improvements.md", "README.md"],
        docsOnly: "true",
        changedCount: "2",
      },
      {
        label: "mixed pull request",
        event: "pull_request",
        baseRef: "main",
        paths: [
          "docs/research/ci-cd-workflow-improvements.md",
          "app/(frontend)/page.tsx",
        ],
        docsOnly: "false",
        changedCount: "2",
      },
      {
        label: "empty change list",
        event: "pull_request",
        baseRef: "main",
        paths: [],
        docsOnly: "false",
        changedCount: "0",
      },
      {
        label: "push with a zero before",
        event: "push",
        before: ZERO_SHA,
        paths: ["docs/research/ci-cd-workflow-improvements.md"],
        docsOnly: "false",
        changedCount: "0",
      },
      {
        label: "docs-only push from a previous commit",
        event: "push",
        before: "1".repeat(40),
        paths: ["docs/adr/0006-note.md"],
        docsOnly: "true",
        changedCount: "1",
      },
      {
        label: "manual dispatch",
        event: "workflow_dispatch",
        paths: ["docs/research/ci-cd-workflow-improvements.md"],
        docsOnly: "false",
        changedCount: "0",
      },
    ]

    for (const testCase of cases) {
      const result = runDetection(testCase)
      expect(
        result.status,
        `${testCase.label}: the detector must not fail the gate\n${result.output}`
      ).toBe(0)
      expect(result.outputs.docs_only, `${testCase.label}: docs_only`).toBe(
        testCase.docsOnly
      )
      expect(
        result.outputs.changed_count,
        `${testCase.label}: changed_count`
      ).toBe(testCase.changedCount)
      expect(
        result.summary,
        `${testCase.label}: the summary must show the verdict`
      ).toContain(`| Docs-only | \`${testCase.docsOnly}\` |`)
      expect(
        result.summary,
        `${testCase.label}: the summary must show the count`
      ).toContain(`| Changed files | ${testCase.changedCount} |`)
    }
  })
})

/**
 * Image supply chain evidence (#125).
 *
 * No served document can prove that the pushed image carries an SBOM and a
 * signed attestation, so the proof is the workflow plus the registry commands
 * that read the evidence back. This guard fails when:
 *
 *  - the build stops emitting the SBOM or the provenance (`sbom`/`provenance`);
 *  - the build step stops exposing its digest, or a later step stops using it;
 *  - the digest stops being signed into a GitHub artifact attestation;
 *  - the verification step (`imagetools inspect` + `gh attestation verify`) or
 *    its job-summary record disappears;
 *  - a second, mutable tag is added to the pushed image.
 *
 * The checks run through a pure `auditImageSupplyChain` so they are exercised
 * against mutated copies of the real `ci.yml`. A guard that only reads the
 * current file cannot prove it would catch a regression ("#104: a control that
 * cannot fail is documentation").
 */
describe("image supply chain (#125)", () => {
  const CI_WORKFLOW = path.join(".github", "workflows", "ci.yml")
  const SHA_TAG = "${{ env.IMAGE }}:${{ github.sha }}"

  interface CiStep {
    id?: string
    name?: string
    uses?: string
    run?: string
    env?: Record<string, string>
    with?: Record<string, unknown>
  }

  interface CiJob {
    permissions?: Record<string, string>
    steps?: CiStep[]
  }

  interface CiWorkflow {
    jobs?: Record<string, CiJob>
  }

  function imageWorkflowText(): string {
    return readFileSync(path.join(ROOT, CI_WORKFLOW), "utf8")
  }

  function buildStep(job: CiJob): CiStep {
    const step = job.steps?.find((candidate) =>
      candidate.uses?.startsWith("docker/build-push-action@")
    )
    if (!step) throw new Error("the image build step is missing")
    return step
  }

  function verificationStep(job: CiJob): CiStep {
    const step = job.steps?.find((candidate) =>
      candidate.run?.includes("gh attestation verify")
    )
    if (!step) throw new Error("the attestation verification step is missing")
    return step
  }

  /**
   * Everything the image job must keep, as human-readable failures. Pure over
   * the YAML text so the mutation test below can run it on fixtures.
   */
  function auditImageSupplyChain(text: string): string[] {
    const workflow = yaml.load(text) as CiWorkflow
    const job = workflow?.jobs?.image
    if (!job) return ["ci.yml must keep the image job"]

    const findings: string[] = []
    const steps = job.steps ?? []

    // The attestation is signed with the job's OIDC identity and stored in the
    // repository's attestation store; push-to-registry also writes it beside
    // the image. Anything beyond these four permissions is scope creep.
    const requiredPermissions: Record<string, string> = {
      contents: "read",
      packages: "write",
      "id-token": "write",
      attestations: "write",
    }
    for (const [name, value] of Object.entries(requiredPermissions)) {
      if (job.permissions?.[name] !== value) {
        findings.push(`the image job must grant ${name}: ${value}`)
      }
    }
    for (const name of Object.keys(job.permissions ?? {})) {
      if (!(name in requiredPermissions)) {
        findings.push(`the image job must not grant ${name}`)
      }
    }

    const build = steps.find((step) =>
      step.uses?.startsWith("docker/build-push-action@")
    )
    if (!build) {
      findings.push("the image build step is missing")
    } else {
      if (typeof build.id !== "string" || build.id.length === 0) {
        findings.push(
          "the image build step must have an id so the digest output is addressable"
        )
      }
      if (build.with?.push !== true) {
        findings.push("the image build must push to the registry (push: true)")
      }
      if (build.with?.sbom !== true) {
        findings.push("the image build must emit an SBOM (sbom: true)")
      }
      if (build.with?.provenance !== true) {
        findings.push(
          "the image build must attach provenance (provenance: true)"
        )
      }

      const tags = build.with?.tags
      if (typeof tags !== "string") {
        findings.push("the image build must declare its one immutable tag")
      } else {
        const pushed = tags
          .split(/[,\n]/)
          .map((tag) => tag.trim())
          .filter((tag) => tag.length > 0)
        if (pushed.length !== 1 || pushed[0] !== SHA_TAG) {
          findings.push(
            `the image build must push exactly one tag, ${SHA_TAG}; found ${
              pushed.join(", ") || "none"
            }`
          )
        }
      }
    }

    // The build step owns the digest; every later consumer must read it from
    // there rather than recompute a tag.
    const digestExpression =
      typeof build?.id === "string"
        ? "${{ steps." + build.id + ".outputs.digest }}"
        : undefined

    const attest = steps.find((step) => step.uses?.startsWith("actions/attest"))
    if (!attest) {
      findings.push(
        "the digest must be signed into a GitHub artifact attestation (actions/attest)"
      )
    } else {
      if (attest.with?.["subject-name"] !== "${{ env.IMAGE }}") {
        findings.push("the attestation must name the pushed image")
      }
      if (
        digestExpression === undefined ||
        attest.with?.["subject-digest"] !== digestExpression
      ) {
        findings.push("the attestation must use the build step's digest output")
      }
      if (attest.with?.["push-to-registry"] !== true) {
        findings.push(
          "the attestation must be pushed to the registry (push-to-registry: true)"
        )
      }
    }

    const verify = steps.find((step) =>
      step.run?.includes("gh attestation verify")
    )
    if (!verify || typeof verify.run !== "string") {
      findings.push("the attestation verification step is missing")
    } else {
      const script = verify.run
      if (!script.includes("docker buildx imagetools inspect")) {
        findings.push("the verification must show the SBOM exists")
      }
      if (!script.includes("json .SBOM")) {
        findings.push("the verification must read the SBOM attestation")
      }
      if (!script.includes("oci://")) {
        findings.push("gh attestation verify must read the image over oci://")
      }
      if (!script.includes('--repo "${GITHUB_REPOSITORY}"')) {
        findings.push("gh attestation verify must be scoped to this repository")
      }
      if (
        digestExpression === undefined ||
        !script.includes(digestExpression)
      ) {
        findings.push(
          "the verification must use the build step's digest output"
        )
      }
      if (!script.includes("@${digest}")) {
        findings.push(
          "the verification must address the image by digest, never by tag"
        )
      }
      if (!script.includes("GITHUB_STEP_SUMMARY")) {
        findings.push(
          "the verification results must be recorded in the job summary"
        )
      }
      // A command that runs but cannot fail is documentation, not a control.
      if (!script.includes("if ! grep -q '\"SPDXID\"'")) {
        findings.push("a missing SBOM must fail the verification step")
      }
      if (!script.includes('if ! attestation="$(gh attestation verify')) {
        findings.push("a failed attestation verification must fail the step")
      }
      if (!script.includes('echo "### Attestation"')) {
        findings.push(
          'the job summary must record the results under "Attestation"'
        )
      }
      if (verify.env?.GH_TOKEN !== "${{ secrets.GITHUB_TOKEN }}") {
        findings.push("gh attestation verify needs GH_TOKEN")
      }
    }

    return findings
  }

  /** Parse the real workflow, apply one regression, and serialise it back. */
  function mutated(mutator: (job: CiJob) => void): string {
    const workflow = yaml.load(imageWorkflowText()) as CiWorkflow
    const job = workflow.jobs?.image
    if (!job) throw new Error("ci.yml must keep the image job")
    mutator(job)
    return yaml.dump(workflow)
  }

  it("attaches an SBOM, provenance and a digest-pinned attestation to the image", () => {
    expect(
      auditImageSupplyChain(imageWorkflowText()),
      "the image job must keep the #125 supply-chain evidence"
    ).toEqual([])
  })

  it("fails on a mutation of every property it exists to protect", () => {
    const cases: Array<{
      label: string
      expected: string
      mutate: (job: CiJob) => void
    }> = [
      {
        label: "SBOM removed",
        expected: "emit an SBOM",
        mutate: (job) => {
          delete buildStep(job).with?.sbom
        },
      },
      {
        label: "provenance removed",
        expected: "attach provenance",
        mutate: (job) => {
          delete buildStep(job).with?.provenance
        },
      },
      {
        label: "build id removed",
        expected: "must have an id",
        mutate: (job) => {
          delete buildStep(job).id
        },
      },
      {
        label: "digest output not used",
        expected: "the verification must use the build step's digest",
        mutate: (job) => {
          const step = verificationStep(job)
          step.run = step.run?.replace(
            "${{ steps.build.outputs.digest }}",
            "${{ steps.build.outputs.imageid }}"
          )
        },
      },
      {
        label: "verification removed",
        expected: "the attestation verification step is missing",
        mutate: (job) => {
          job.steps = job.steps?.filter(
            (step) => !step.run?.includes("gh attestation verify")
          )
        },
      },
      {
        label: "failed attestation swallowed",
        expected: "a failed attestation verification must fail the step",
        mutate: (job) => {
          const step = verificationStep(job)
          step.run = step.run?.replace(
            'if ! attestation="$(gh attestation verify',
            'attestation="$(gh attestation verify'
          )
        },
      },
      {
        label: "missing SBOM swallowed",
        expected: "a missing SBOM must fail the verification step",
        mutate: (job) => {
          const step = verificationStep(job)
          step.run = step.run?.replace(`if ! grep -q '"SPDXID"'`, `if true`)
        },
      },
      {
        label: "second tag added",
        expected: "exactly one tag",
        mutate: (job) => {
          buildStep(job).with!.tags =
            `${SHA_TAG},ghcr.io/example/website:latest`
        },
      },
      {
        label: "attestation step removed",
        expected: "GitHub artifact attestation",
        mutate: (job) => {
          job.steps = job.steps?.filter(
            (step) => !step.uses?.startsWith("actions/attest")
          )
        },
      },
      {
        label: "id-token permission removed",
        expected: "grant id-token: write",
        mutate: (job) => {
          delete job.permissions?.["id-token"]
        },
      },
    ]

    for (const { label, expected, mutate } of cases) {
      const findings = auditImageSupplyChain(mutated(mutate))
      expect(findings, `${label}: the guard must fail`).toContainEqual(
        expect.stringContaining(expected)
      )
    }
  })
})

/**
 * Repository security automation evidence (#113).
 *
 * CodeQL default setup, Dependabot alerts and secret scanning are GitHub
 * settings, not served behaviour: no HTTP response can prove they are on. The
 * repository-controlled proof is the dated evidence file under
 * `docs/security/evidence/`, linked from the quarterly checklist. This guard
 * fails when the file, the recorded commands or the three control names
 * disappear — "#104: a control that cannot fail is documentation".
 */
describe("repository security automation evidence (#113)", () => {
  const EVIDENCE = path.join(
    "docs",
    "security",
    "evidence",
    "2026-12-13-repository-automation.md"
  )
  const CHECKLIST = path.join("docs", "security", "quarterly-checklist.md")

  function read(relative: string): string {
    return readFileSync(path.join(ROOT, relative), "utf8")
  }

  it("keeps the dated evidence for the repository automation settings", () => {
    expect(
      existsSync(path.join(ROOT, EVIDENCE)),
      "the repository automation evidence file must exist"
    ).toBe(true)

    const evidence = read(EVIDENCE)
    expect(evidence, "the evidence must be dated").toContain("2026-12-13")

    // One documented command per control, not just a prose claim.
    for (const [control, command] of [
      ["CodeQL", "code-scanning/default-setup"],
      ["Dependabot alerts", "vulnerability-alerts"],
      ["Dependabot security updates", "automated-security-fixes"],
      ["secret scanning", "security_and_analysis"],
    ] as const) {
      expect(evidence, `the evidence must name ${control}`).toContain(control)
      expect(
        evidence,
        `the evidence must record the ${control} command`
      ).toContain(command)
    }

    // The evidence contract is command + timestamp + status code.
    expect(evidence, "the evidence must record HTTP statuses").toMatch(
      /HTTP\/2\.0 (?:200|202|204|404|422)/
    )
    expect(evidence, "the evidence must record UTC timestamps").toMatch(
      /2026-12-13T\d{2}:\d{2}:\d{2}Z/
    )
  })

  it("links the automation evidence from the quarterly checklist", () => {
    expect(
      existsSync(path.join(ROOT, CHECKLIST)),
      "the quarterly checklist must exist"
    ).toBe(true)
    expect(
      read(CHECKLIST),
      "the quarterly checklist must point at the automation evidence"
    ).toContain("2026-12-13-repository-automation.md")
  })

  it("records no credential-shaped value in the evidence", () => {
    const evidence = read(EVIDENCE)
    // gh api responses carry no token; a copied Authorization header would.
    expect(evidence).not.toMatch(/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})/)
    expect(evidence).not.toMatch(/\bAuthorization:\s*(?:Bearer|token)\s+\S+/i)
  })
})

/**
 * Main branch ruleset evidence (#117).
 *
 * A ruleset is a repository setting: no served document can prove it exists,
 * and `main` must never be force-pushed or deleted to test it. The
 * repository-controlled proof is the dated evidence file under
 * `docs/security/evidence/`, the API state it records, and the operational
 * documents that must stop calling the gate an intent. The guard returns
 * readable violations instead of asserting inline so the mutation test can
 * prove it rejects a doctored file — "#104: a control that cannot fail is
 * documentation".
 */
describe("main branch ruleset evidence (#117)", () => {
  const EVIDENCE = path.join(
    "docs",
    "security",
    "evidence",
    "2026-12-13-main-ruleset.md"
  )
  const DEPLOY = path.join("docs", "ops", "deploy.md")
  const PROGRAM = path.join("docs", "security", "security-program.md")
  const CHECKLIST = path.join("docs", "security", "quarterly-checklist.md")

  function read(relative: string): string {
    return readFileSync(path.join(ROOT, relative), "utf8")
  }

  /**
   * Every fact a reader needs to replay the change: the ruleset identity, its
   * enforcement, each rule this ticket names, the bypass actor, and the calls
   * that produced the state. A claim without the API state behind it is a plan.
   */
  const REQUIRED_FACTS: ReadonlyArray<readonly [string, string]> = [
    ["the ticket date", "2026-12-13"],
    ["the ruleset name", "Protect main"],
    ["the ruleset id", "29416178"],
    ["the enforcement state", '"enforcement": "active"'],
    ["the required check context", '"context": "CI required"'],
    [
      "the up-to-date branch policy",
      '"strict_required_status_checks_policy": true',
    ],
    ["deletion protection", '"type": "deletion"'],
    ["force-push protection", '"type": "non_fast_forward"'],
    ["linear history", '"type": "required_linear_history"'],
    ["the pull-request rule", '"type": "pull_request"'],
    ["zero required approvals", '"required_approving_review_count": 0'],
    ["the bypass actor id", '"actor_id": 5'],
    ["the bypass actor type", '"actor_type": "RepositoryRole"'],
    ["the bypass mode", '"bypass_mode": "always"'],
    ["the create call", "POST repos/mustaphaelou/hay2010website/rulesets"],
    ["the ruleset list call", "GET repos/mustaphaelou/hay2010website/rulesets"],
    [
      "the branch-rules call",
      "GET repos/mustaphaelou/hay2010website/rules/branches/main",
    ],
    ["the force-push refusal", "Cannot force-push to this branch"],
    ["the deletion refusal", "Cannot delete this branch"],
  ]

  function rulesetEvidenceViolations(evidence: string): string[] {
    const violations = REQUIRED_FACTS.filter(
      ([, needle]) => !evidence.includes(needle)
    ).map(([label]) => `missing ${label}`)

    if (!/HTTP\/2\.0 (?:200|201|204|422)/.test(evidence)) {
      violations.push("missing the HTTP status of a recorded call")
    }
    if (!/2026-12-13T\d{2}:\d{2}:\d{2}Z/.test(evidence)) {
      violations.push("missing a UTC timestamp")
    }
    if (
      /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})/.test(
        evidence
      )
    ) {
      violations.push("records a credential-shaped value")
    }
    if (/\bAuthorization:\s*(?:Bearer|token)\s+\S+/i.test(evidence)) {
      violations.push("records an Authorization header")
    }
    return violations
  }

  it("keeps a self-contained, replayable evidence file", () => {
    expect(
      existsSync(path.join(ROOT, EVIDENCE)),
      "the ruleset evidence file must exist"
    ).toBe(true)
    expect(
      rulesetEvidenceViolations(read(EVIDENCE)),
      "the ruleset evidence must keep every recorded fact"
    ).toEqual([])
  })

  it("rejects a doctored evidence file", () => {
    const evidence = read(EVIDENCE)
    const mutations: ReadonlyArray<
      readonly [string, (text: string) => string, string]
    > = [
      [
        "the required check renamed to the job id",
        (text) => text.replace('"context": "CI required"', '"context": "required"'),
        "the required check context",
      ],
      [
        "enforcement switched off",
        (text) => text.replace('"enforcement": "active"', '"enforcement": "disabled"'),
        "the enforcement state",
      ],
      [
        "the bypass actor narrowed away",
        (text) => text.replace('"actor_id": 5', '"actor_id": 2'),
        "the bypass actor id",
      ],
      [
        "the force-push refusal dropped",
        (text) => text.replaceAll("Cannot force-push to this branch", "force push refused"),
        "the force-push refusal",
      ],
      [
        "a token pasted into the record",
        (text) => `${text}\nghp_${"a".repeat(36)}\n`,
        "credential-shaped",
      ],
    ]

    for (const [label, mutate, expected] of mutations) {
      expect(
        rulesetEvidenceViolations(mutate(evidence)).join("\n"),
        `${label}: the guard must reject this file`
      ).toContain(expected)
    }
  })

  it("stops the deploy note calling the gate an intent", () => {
    const deploy = read(DEPLOY)
    expect(
      deploy,
      "docs/ops/deploy.md §1 must name the enforced ruleset"
    ).toContain("Protect main")
    expect(
      deploy,
      "docs/ops/deploy.md §1 must link the ruleset evidence"
    ).toContain("2026-12-13-main-ruleset.md")
    expect(
      deploy,
      "docs/ops/deploy.md §1 must not claim main has no ruleset"
    ).not.toContain("has no ruleset")
  })

  it("marks #117 landed and links the evidence from the program docs", () => {
    const program = read(PROGRAM)
    expect(
      program,
      "the program note must link the ruleset evidence"
    ).toContain("2026-12-13-main-ruleset.md")
    expect(
      program,
      "the program note must record #117 as landed with a date"
    ).toMatch(/\| #117 \|[^\n]*Landed 2026-12-13/)
    expect(
      read(CHECKLIST),
      "the quarterly checklist must point at the ruleset evidence"
    ).toContain("2026-12-13-main-ruleset.md")
  })
})

/**
 * Scheduled image and posture scan (#124).
 *
 * Trivy and OpenSSF Scorecard are report-only for thirty days, so the merge
 * gate must never depend on this workflow: it has no push/pull_request trigger
 * and CI does not reference it. The scan target must be an immutable digest,
 * never the mutable sha tag the image job pushes. These are workflow YAML
 * semantics, not application behaviour, so the guard parses the file and checks
 * structure. `structuralViolations` returns readable violations instead of
 * asserting inline, which lets the mutation test prove the guard can fail on a
 * deliberately broken fixture ("a control that cannot fail is documentation").
 */
describe("scheduled image and posture scan (#124)", () => {
  const SCAN_WORKFLOW = path.join(".github", "workflows", "security-scan.yml")
  const CI_WORKFLOW = path.join(".github", "workflows", "ci.yml")
  const EVIDENCE = path.join(
    "docs",
    "security",
    "evidence",
    "2026-12-13-scheduled-image-scan.md"
  )
  const REPORT_ONLY_END = "2027-01-12"
  const TRIVY = "aquasecurity/trivy-action@"
  const SCORECARD = "ossf/scorecard-action@"
  const SARIF_UPLOAD = "github/codeql-action/upload-sarif@"
  const ARTIFACT_UPLOAD = "actions/upload-artifact@"

  interface WorkflowStep {
    name?: string
    id?: string
    uses?: string
    run?: string
    if?: string
    with?: Record<string, unknown>
  }

  interface WorkflowJob {
    permissions?: Record<string, string>
    needs?: string | string[]
    env?: Record<string, unknown>
    services?: unknown
    container?: unknown
    steps?: WorkflowStep[]
  }

  interface WorkflowTrigger {
    schedule?: Array<{ cron?: string }>
    workflow_dispatch?: { inputs?: Record<string, unknown> } | null
    push?: unknown
    pull_request?: unknown
  }

  interface Workflow {
    name?: string
    on?: WorkflowTrigger
    permissions?: Record<string, string>
    env?: Record<string, unknown>
    defaults?: unknown
    jobs?: Record<string, WorkflowJob>
  }

  function scanText(): string {
    return readFileSync(path.join(ROOT, SCAN_WORKFLOW), "utf8")
  }

  function workflow(): Workflow {
    return yaml.load(scanText()) as Workflow
  }

  /** Five-field cron with a fixed weekday and no day-of-month/month pinning. */
  function isWeeklyCron(cron: string): boolean {
    const fields = cron.trim().split(/\s+/)
    if (fields.length !== 5) return false
    const [, , dayOfMonth, month, dayOfWeek] = fields
    return (
      /^\d+$/.test(fields[0]) &&
      /^\d+$/.test(fields[1]) &&
      dayOfMonth === "*" &&
      month === "*" &&
      /^[0-7](?:,[0-7])*$/.test(dayOfWeek)
    )
  }

  function hasPermission(
    job: WorkflowJob,
    name: string,
    level: string
  ): boolean {
    return job.permissions?.[name] === level
  }

  /**
   * Every structural promise of ticket #124, as violations. Empty means the
   * workflow still does what the ticket says; a mutation must make this
   * non-empty, which is what the next test proves.
   */
  function structuralViolations(candidate: Workflow): string[] {
    const violations: string[] = []
    const triggers = candidate.on ?? {}

    const schedule = triggers.schedule
    if (!Array.isArray(schedule) || schedule.length === 0) {
      violations.push("trigger: a weekly schedule must remain")
    } else {
      const crons = schedule
        .map((entry) => entry?.cron)
        .filter((cron): cron is string => typeof cron === "string")
      if (crons.length !== schedule.length) {
        violations.push("trigger: every schedule entry needs a cron expression")
      } else if (!crons.some(isWeeklyCron)) {
        violations.push(
          "trigger: the schedule must stay weekly (fixed weekday, no month or day-of-month pinning)"
        )
      }
    }

    if (!triggers.workflow_dispatch) {
      violations.push("trigger: workflow_dispatch must remain available")
    } else if (
      !triggers.workflow_dispatch.inputs ||
      !("image_tag" in triggers.workflow_dispatch.inputs)
    ) {
      violations.push("trigger: workflow_dispatch must expose the image_tag input")
    }

    for (const forbidden of ["push", "pull_request"]) {
      if (forbidden in triggers) {
        violations.push(
          `trigger: ${forbidden} would turn a scheduled report into a merge check`
        )
      }
    }

    // Scorecard v2 forbids top-level writes, env and defaults; writes belong to
    // the one job that needs them.
    const workflowWrites = Object.entries(candidate.permissions ?? {}).filter(
      ([, level]) => level === "write"
    )
    if (workflowWrites.length > 0) {
      violations.push(
        `permissions: ${workflowWrites
          .map(([name]) => name)
          .join(", ")} must not be granted at workflow level (Scorecard restriction)`
      )
    }
    if (candidate.env) {
      violations.push("scorecard: the workflow must not declare top-level env")
    }
    if (candidate.defaults) {
      violations.push("scorecard: the workflow must not declare top-level defaults")
    }

    const jobs = candidate.jobs ?? {}
    const imageJob = jobs["image-scan"]
    const scorecardJob = jobs.scorecard
    if (!imageJob) violations.push("jobs: the image-scan job must remain")
    if (!scorecardJob) violations.push("jobs: the scorecard job must remain")
    const unexpected = Object.keys(jobs).filter(
      (name) => !["image-scan", "scorecard"].includes(name)
    )
    if (unexpected.length > 0) {
      violations.push(
        `jobs: no extra job (${unexpected.join(", ")}) may join the scheduled scan`
      )
    }

    if (imageJob) {
      if (
        !hasPermission(imageJob, "contents", "read") ||
        !hasPermission(imageJob, "packages", "read") ||
        !hasPermission(imageJob, "security-events", "write")
      ) {
        violations.push(
          "permissions: image-scan needs exactly contents: read, packages: read, security-events: write"
        )
      }
      if (hasPermission(imageJob, "id-token", "write")) {
        violations.push(
          "permissions: id-token: write belongs to the Scorecard job only"
        )
      }
      if (imageJob.needs) {
        violations.push(
          "merge gate: image-scan must not need a CI job; the scan is independent"
        )
      }

      const steps = imageJob.steps ?? []
      const trivySteps = steps.filter(
        (step) => step.uses?.startsWith(TRIVY) === true
      )
      if (trivySteps.length === 0) {
        violations.push("trivy: at least one pinned aquasecurity/trivy-action step must remain")
      }

      for (const [index, step] of trivySteps.entries()) {
        const label = step.name ?? `trivy step ${index + 1}`
        const inputs = step.with ?? {}
        if (String(inputs["exit-code"]) !== "0") {
          violations.push(
            `trivy: ${label} must stay report-only while the window is open (exit-code: "0")`
          )
        }
        const severity = String(inputs.severity ?? "")
        if (!/(?:^|,)HIGH(?:,|$)/.test(severity) || !/(?:^|,)CRITICAL(?:,|$)/.test(severity)) {
          violations.push(`trivy: ${label} must scan HIGH,CRITICAL`)
        }
        if (String(inputs["ignore-unfixed"]) !== "true") {
          violations.push(
            `trivy: ${label} must report only findings with an available fix (ignore-unfixed: "true")`
          )
        }

        // The target must come from the resolution step's digest output, not
        // from a tag expression a mutable image could satisfy.
        const reference = String(inputs["image-ref"] ?? "")
        const output = reference.match(
          /^\$\{\{\s*steps\.([A-Za-z0-9_-]+)\.outputs\.([A-Za-z0-9_-]+)\s*\}\}$/
        )
        if (!output) {
          violations.push(
            `trivy: ${label} must scan a digest-pinned ref from the resolution step, not a mutable tag`
          )
          continue
        }
        const source = steps.find((candidateStep) => candidateStep.id === output[1])
        const script = source?.run ?? ""
        if (!script.includes("docker buildx imagetools inspect")) {
          violations.push(
            "digest: the image reference must be resolved with `docker buildx imagetools inspect`"
          )
        }
        if (!script.includes("commits/main")) {
          violations.push(
            "digest: the default commit sha must come from the main HEAD API"
          )
        }
        if (!script.includes("@${digest}") || !script.includes("sha256:")) {
          violations.push(
            "digest: the scan target must be ghcr.io/<repo>@sha256:<digest>, never a tag"
          )
        }
      }

      const trivyOutputs = trivySteps
        .map((step) => String(step.with?.output ?? ""))
        .filter((output) => output.length > 0)
      if (trivyOutputs.length === 0) {
        violations.push("trivy: a report file must be written for the artifact")
      }
      const artifactPaths = steps
        .filter((step) => step.uses?.startsWith(ARTIFACT_UPLOAD) === true)
        .map((step) => String(step.with?.path ?? ""))
        .join("\n")
      for (const output of trivyOutputs) {
        if (!artifactPaths.includes(output)) {
          violations.push(
            `artifact: ${output} must be uploaded, not only logged`
          )
        }
      }
      if (
        trivySteps.some((step) => step.with?.format === "sarif") &&
        !steps.some((step) => step.uses?.startsWith(SARIF_UPLOAD) === true)
      ) {
        violations.push(
          "trivy: a SARIF report must be uploaded to code scanning or not produced"
        )
      }
    }

    if (scorecardJob) {
      if (
        !hasPermission(scorecardJob, "contents", "read") ||
        !hasPermission(scorecardJob, "security-events", "write") ||
        !hasPermission(scorecardJob, "id-token", "write")
      ) {
        violations.push(
          "permissions: scorecard needs contents: read, security-events: write and id-token: write"
        )
      }
      if (
        hasPermission(scorecardJob, "packages", "write") ||
        hasPermission(scorecardJob, "contents", "write")
      ) {
        violations.push("permissions: the scorecard job must stay read-only")
      }
      if (scorecardJob.needs) {
        violations.push(
          "merge gate: scorecard must not need a CI job; the posture report is independent"
        )
      }
      // Scorecard v2 refuses job-level env, containers and services.
      if (scorecardJob.env) {
        violations.push("scorecard: the job must not declare env (action restriction)")
      }
      if (scorecardJob.services || scorecardJob.container) {
        violations.push(
          "scorecard: the job must not declare services or a container (action restriction)"
        )
      }

      const steps = scorecardJob.steps ?? []
      const scorecardStep = steps.find(
        (step) => step.uses?.startsWith(SCORECARD) === true
      )
      if (!scorecardStep) {
        violations.push("scorecard: a pinned ossf/scorecard-action step must remain")
      } else {
        if (scorecardStep.with?.publish_results !== true) {
          violations.push("scorecard: publish_results must stay true")
        }
        if (scorecardStep.with?.results_format !== "sarif") {
          violations.push("scorecard: results_format must stay sarif")
        }
        if (String(scorecardStep.with?.results_file ?? "").length === 0) {
          violations.push("scorecard: results_file must be written for the artifact")
        }
      }
      if (!steps.some((step) => step.uses?.startsWith(SARIF_UPLOAD) === true)) {
        violations.push("scorecard: the SARIF result must be uploaded")
      }
      if (!steps.some((step) => step.uses?.startsWith(ARTIFACT_UPLOAD) === true)) {
        violations.push("scorecard: the SARIF result must be kept as an artifact")
      }
    }

    return violations
  }

  it("keeps the scan scheduled, digest-pinned and report-only", () => {
    const violations = structuralViolations(workflow())
    expect(
      violations,
      "the scheduled scan must keep every structural promise of #124"
    ).toEqual([])
  })

  it("records the thirty-day report-only window", () => {
    expect(
      scanText(),
      "the workflow comment must record the report-only end date"
    ).toContain(REPORT_ONLY_END)
    expect(scanText(), "the workflow must name its ticket").toContain("#124")
    expect(
      existsSync(path.join(ROOT, EVIDENCE)),
      "the report-only window needs a dated evidence note"
    ).toBe(true)
    const evidence = readFileSync(path.join(ROOT, EVIDENCE), "utf8")
    expect(evidence).toContain(REPORT_ONLY_END)
    expect(evidence).toContain("security-scan.yml")
    expect(
      evidence,
      "the note must state that no image means no first real scan"
    ).toMatch(/cannot run until|no image|first real scan/i)
    expect(
      evidence,
      "the note must not let the missing-image failure pass as a green run"
    ).toMatch(/not be silenced|silenced into a green/i)
  })

  it("stays out of the merge gate", () => {
    const ci = readFileSync(path.join(ROOT, CI_WORKFLOW), "utf8")
    expect(
      ci,
      "ci.yml must not reference the scheduled scan: it cannot block a merge"
    ).not.toMatch(/security-scan|scorecard|trivy/i)
  })

  it("fails on a deliberately mutated fixture", () => {
    const mutations: Array<{
      label: string
      expected: string
      mutate: (candidate: Workflow) => void
    }> = [
      {
        label: "schedule removed",
        expected: "weekly schedule",
        mutate: (candidate) => {
          delete candidate.on?.schedule
        },
      },
      {
        label: "workflow_dispatch removed",
        expected: "workflow_dispatch",
        mutate: (candidate) => {
          delete candidate.on?.workflow_dispatch
        },
      },
      {
        label: "pull_request trigger added",
        expected: "pull_request",
        mutate: (candidate) => {
          candidate.on!.pull_request = {}
        },
      },
      {
        label: "trivy made blocking",
        expected: "exit-code",
        mutate: (candidate) => {
          const trivy = candidate.jobs?.["image-scan"]?.steps?.find((step) =>
            step.uses?.startsWith(TRIVY)
          )
          if (!trivy) throw new Error("the fixture needs a Trivy step")
          trivy.with = { ...trivy.with, "exit-code": "1" }
        },
      },
      {
        label: "trivy reports unfixed findings",
        expected: "ignore-unfixed",
        mutate: (candidate) => {
          const trivy = candidate.jobs?.["image-scan"]?.steps?.find((step) =>
            step.uses?.startsWith(TRIVY)
          )
          if (!trivy) throw new Error("the fixture needs a Trivy step")
          trivy.with = { ...trivy.with, "ignore-unfixed": "false" }
        },
      },
      {
        label: "digest target replaced by a mutable tag",
        expected: "mutable tag",
        mutate: (candidate) => {
          const trivy = candidate.jobs?.["image-scan"]?.steps?.find((step) =>
            step.uses?.startsWith(TRIVY)
          )
          if (!trivy) throw new Error("the fixture needs a Trivy step")
          trivy.with = {
            ...trivy.with,
            "image-ref": "ghcr.io/${{ github.repository }}:${{ github.sha }}",
          }
        },
      },
      {
        label: "scorecard publication removed",
        expected: "publish_results",
        mutate: (candidate) => {
          const scorecard = candidate.jobs?.scorecard?.steps?.find((step) =>
            step.uses?.startsWith(SCORECARD)
          )
          if (!scorecard) throw new Error("the fixture needs a Scorecard step")
          scorecard.with = { ...scorecard.with, publish_results: false }
        },
      },
      {
        label: "workflow-level write permission added",
        expected: "workflow level",
        mutate: (candidate) => {
          candidate.permissions = {
            ...candidate.permissions,
            "security-events": "write",
          }
        },
      },
      {
        label: "trivy report no longer uploaded",
        expected: "artifact",
        mutate: (candidate) => {
          const steps = candidate.jobs?.["image-scan"]?.steps
          if (!steps) throw new Error("the fixture needs the image-scan steps")
          candidate.jobs!["image-scan"]!.steps = steps.filter(
            (step) => step.uses?.startsWith(ARTIFACT_UPLOAD) !== true
          )
        },
      },
    ]

    for (const { label, expected, mutate } of mutations) {
      const candidate = structuredClone(workflow())
      mutate(candidate)
      const violations = structuralViolations(candidate)
      expect(
        violations.join("\n"),
        `${label}: the guard must reject this fixture`
      ).toContain(expected)
    }
  })
})

/**
 * Workflow action pinning (Scorecard Pinned-Dependencies).
 *
 * A mutable major tag can move to a new commit without a change here. Every
 * external action must be referenced by a full commit SHA and carry the
 * adjacent version comment Dependabot updates. The guard rejects a mutable
 * tag, an abbreviated SHA and a pinned line that loses its version comment.
 */
describe("workflow action pinning (Scorecard Pinned-Dependencies)", () => {
  const WORKFLOW_DIR = path.join(ROOT, ".github", "workflows")
  const PINNED_ACTION =
    /^([A-Za-z0-9_.-]+\/[A-Za-z0-9_./-]+)@([0-9a-f]{40})\s+#\s+(\S+)$/

  function pinViolations(file: string, text: string): string[] {
    const violations: string[] = []
    for (const [index, line] of text.split(/\r?\n/).entries()) {
      const match = /^\s*(?:-\s*)?uses:\s+(.+?)\s*$/.exec(line)
      if (!match) continue
      const reference = match[1]
      if (reference.startsWith("./")) continue
      const pinned = PINNED_ACTION.exec(reference)
      if (!pinned) {
        violations.push(
          `${file}:${index + 1}: action reference must be owner/repo@<40-hex commit> # <version tag> (got ${reference})`
        )
      }
    }
    return violations
  }

  it("pins every workflow action to a full commit SHA with a version comment", () => {
    const files = readdirSync(WORKFLOW_DIR)
      .filter((name) => name.endsWith(".yml") || name.endsWith(".yaml"))
      .sort()
    expect(files.length, "the workflow files must exist").toBeGreaterThanOrEqual(5)
    const violations = files.flatMap((name) =>
      pinViolations(name, readFileSync(path.join(WORKFLOW_DIR, name), "utf8"))
    )
    expect(
      violations,
      "Scorecard Pinned-Dependencies requires every external action to be pinned by commit SHA; Dependabot updates the SHA and adjacent version comment"
    ).toEqual([])
  })

  it("rejects mutable tags, abbreviated SHAs and missing version comments", () => {
    const SHA = "3d3c42e5aac5ba805825da76410c181273ba90b1"
    expect(pinViolations("fixture.yml", "      - uses: actions/checkout@v7\n")).toHaveLength(1)
    expect(
      pinViolations("fixture.yml", "      - uses: actions/checkout@3d3c42e5aac5 # v7\n")
    ).toHaveLength(1)
    expect(
      pinViolations("fixture.yml", `      - uses: actions/checkout@${SHA}\n`)
    ).toHaveLength(1)
    expect(
      pinViolations("fixture.yml", `      - uses: actions/checkout@${SHA} # v7\n`)
    ).toEqual([])
  })
})

/**
 * Registry retention (#126).
 *
 * The rollback procedure in `docs/ops/deploy.md` rolls back by commit-sha tag,
 * so the GHCR package must keep at least ten image versions. The retention
 * workflow is the control that guarantees it. No served document can prove a
 * scheduled workflow still exists, still keeps ten, and still cannot delete the
 * package itself, so the guard has two halves:
 *
 *  - the parsed workflow must schedule a weekly run, expose a safe manual
 *    dry-run, request only `contents: read` + `packages: write`, pass a keep
 *    count of at least ten, and stay off the merge gate;
 *  - the shell script must refuse a keep count below ten and must only ever
 *    delete `/versions/<numeric id>` URLs.
 *
 * A guard that has never failed is documentation. The mutation test below
 * feeds the guard deliberately broken copies of the workflow and asserts each
 * one is rejected, so a future change that removes the schedule, lowers the
 * keep count or adds a package-level delete fails this suite.
 */
describe("registry retention (#126)", () => {
  const RETENTION_WORKFLOW = path.join(
    ".github",
    "workflows",
    "registry-retention.yml"
  )
  const RETENTION_SCRIPT = path.join("scripts", "prune-ghcr-versions.sh")
  const CI_WORKFLOW = path.join(".github", "workflows", "ci.yml")
  const MINIMUM_KEEP = 10

  interface RetentionStep {
    name?: string
    run?: string
    uses?: string
    env?: Record<string, string>
  }

  interface RetentionJob {
    steps?: RetentionStep[]
    permissions?: Record<string, string>
  }

  interface RetentionWorkflow {
    on?: {
      schedule?: Array<{ cron?: string }>
      workflow_dispatch?: {
        inputs?: Record<string, { type?: string; default?: unknown }>
      }
      pull_request?: unknown
      workflow_call?: unknown
    }
    permissions?: Record<string, string>
    env?: Record<string, string>
    jobs?: Record<string, RetentionJob>
  }

  function retentionWorkflow(): RetentionWorkflow {
    return yaml.load(
      readFileSync(path.join(ROOT, RETENTION_WORKFLOW), "utf8")
    ) as RetentionWorkflow
  }

  function retentionScript(): string {
    return readFileSync(path.join(ROOT, RETENTION_SCRIPT), "utf8")
  }

  function retentionSteps(workflow: RetentionWorkflow): RetentionStep[] {
    return Object.values(workflow.jobs ?? {}).flatMap(
      (job) => job.steps ?? []
    )
  }

  /** Shell code lines only: a comment must not satisfy or trip a guard. */
  function retentionCodeLines(text: string): string[] {
    return text
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith("#"))
  }

  function retentionViolations(
    workflow: RetentionWorkflow,
    script: string
  ): string[] {
    const violations: string[] = []
    const on = workflow.on ?? {}
    const schedules = on.schedule ?? []

    if (
      !schedules.some(
        (entry) =>
          typeof entry.cron === "string" &&
          entry.cron.trim().split(/\s+/).length === 5
      )
    ) {
      violations.push("registry retention must keep its schedule trigger")
    }
    for (const entry of schedules) {
      const fields = (entry.cron ?? "").trim().split(/\s+/)
      if (fields.length === 5 && fields[4] === "*") {
        violations.push("registry retention must run weekly, not every day")
      }
    }

    if (!on.workflow_dispatch) {
      violations.push("registry retention must keep its workflow_dispatch trigger")
    } else {
      const dryRun = on.workflow_dispatch.inputs?.dry_run
      if (!dryRun) {
        violations.push("workflow_dispatch must expose a dry_run input")
      } else {
        if (dryRun.type !== "boolean") {
          violations.push("dry_run must be a boolean input")
        }
        if (dryRun.default !== true) {
          violations.push("a manual retention run must default to dry-run")
        }
      }
    }

    if (on.pull_request) {
      violations.push("registry retention must not run on pull requests")
    }
    if (on.workflow_call) {
      violations.push("registry retention must not be called by CI")
    }

    const permissions = workflow.permissions ?? {}
    if (permissions.contents !== "read") {
      violations.push("registry retention must request contents: read")
    }
    if (permissions.packages !== undefined) {
      violations.push(
        "registry retention must not grant packages write at workflow level"
      )
    }
    const jobPermissions = workflow.jobs?.retention?.permissions ?? {}
    if (jobPermissions.contents !== "read") {
      violations.push("the retention job must request contents: read")
    }
    if (jobPermissions.packages !== "write") {
      violations.push("the retention job must request packages: write")
    }

    const packageName = workflow.env?.PACKAGE
    if (packageName !== "hay2010website") {
      violations.push(
        `the GHCR package must be hay2010website (got ${String(packageName)})`
      )
    } else if (packageName !== packageName.toLowerCase()) {
      violations.push("the GHCR package name must stay lowercase")
    }

    const keep = Number(workflow.env?.KEEP)
    if (!Number.isInteger(keep) || keep < MINIMUM_KEEP) {
      violations.push(
        `the keep count must stay at least ${MINIMUM_KEEP} (got ${String(
          workflow.env?.KEEP
        )})`
      )
    }

    const steps = retentionSteps(workflow)
    const runText = steps.map((step) => step.run ?? "").join("\n")
    const dryRunExpression = steps
      .map((step) => step.env?.DRY_RUN)
      .find((value): value is string => typeof value === "string")

    if (
      !dryRunExpression ||
      !/workflow_dispatch/.test(dryRunExpression) ||
      !/inputs\.dry_run/.test(dryRunExpression)
    ) {
      violations.push(
        "DRY_RUN must be true only for a workflow_dispatch dry_run input; a scheduled run must delete"
      )
    }
    if (!/--keep\s+"?\$\{?KEEP\}?"?/.test(runText)) {
      violations.push("the run step must pass KEEP to the retention script")
    }
    if (!/--dry-run/.test(runText) || !/DRY_RUN/.test(runText)) {
      violations.push("the run step must gate --dry-run on DRY_RUN")
    }
    for (const match of runText.matchAll(/--keep\s+(\d+)/g)) {
      if (Number(match[1]) < MINIMUM_KEEP) {
        violations.push(
          `a literal --keep below ${MINIMUM_KEEP} is forbidden (got ${match[1]})`
        )
      }
    }

    // A delete is allowed only against a package version URL. The package
    // itself is the package URL without `/versions/<id>` and must never be a
    // delete target.
    const hasVersionUrlGuard = retentionCodeLines(script).some((line) =>
      line.includes("*/versions/*")
    )
    for (const line of [
      ...retentionCodeLines(runText),
      ...retentionCodeLines(script),
    ]) {
      if (!/(?:--method|-X)\s+DELETE\b/.test(line)) continue
      if (line.includes("/versions/")) continue
      // A variable is acceptable only when the script builds it from
      // /versions/<id> and refuses any URL outside /versions/ at runtime.
      const usesValidatedVariable =
        /(?:--method|-X)\s+DELETE\s+["']?\$/.test(line) &&
        hasVersionUrlGuard
      if (usesValidatedVariable) continue
      violations.push(
        `a delete must target /versions/<id>, never the package: ${line}`
      )
    }
    if (!/versions\/\$\{?id\}?/.test(script)) {
      violations.push("the retention script must build /versions/<id> URLs")
    }

    const minimumKeep = Number(
      (/\bMIN_KEEP=(\d+)/.exec(script) ?? [])[1]
    )
    if (!Number.isInteger(minimumKeep) || minimumKeep < MINIMUM_KEEP) {
      violations.push(
        `the retention script must refuse a keep count below ${MINIMUM_KEEP}`
      )
    }
    if (!hasVersionUrlGuard) {
      violations.push(
        "the retention script must refuse a delete URL outside /versions/"
      )
    }

    // The retention workflow is operational, never a merge gate: CI must not
    // call it and it must not run per pull request.
    const ci = readFileSync(path.join(ROOT, CI_WORKFLOW), "utf8")
    if (/registry-retention/.test(ci)) {
      violations.push("ci.yml must not depend on the retention workflow")
    }

    return violations
  }

  it("schedules a weekly run and exposes a safe manual dry-run", () => {
    const workflow = retentionWorkflow()
    const schedule = workflow.on?.schedule ?? []
    const dryRun = workflow.on?.workflow_dispatch?.inputs?.dry_run

    expect(schedule.length, "the weekly schedule trigger must exist").toBe(1)
    expect(schedule[0].cron, "the schedule must be a five-field cron").toMatch(
      /^\S+\s+\S+\s+\S+\s+\S+\s+\S+$/
    )
    expect(
      schedule[0].cron?.trim().split(/\s+/)[4],
      "the schedule must be weekly, not daily"
    ).not.toBe("*")
    expect(
      dryRun,
      "manual runs must expose dry_run and default to it"
    ).toMatchObject({ type: "boolean", default: true })

    expect(
      retentionViolations(workflow, retentionScript()),
      "the shipped workflow and script must satisfy the guard"
    ).toEqual([])
  })

  it("keeps at least ten versions and stays off the merge gate", () => {
    const workflow = retentionWorkflow()
    const permissions = workflow.permissions ?? {}
    const jobPermissions = workflow.jobs?.retention?.permissions ?? {}

    expect(workflow.env?.PACKAGE).toBe("hay2010website")
    expect(Number(workflow.env?.KEEP)).toBeGreaterThanOrEqual(MINIMUM_KEEP)
    expect(
      readFileSync(path.join(ROOT, CI_WORKFLOW), "utf8"),
      "the package name must be the lowercased last segment of the pushed image"
    ).toContain("IMAGE: ghcr.io/${{ github.repository }}")
    expect(permissions, "the workflow default token is read-only").toEqual({
      contents: "read",
    })
    expect(
      jobPermissions,
      "only the retention job writes package versions"
    ).toMatchObject({
      contents: "read",
      packages: "write",
    })
    expect(workflow.on?.pull_request).toBeUndefined()
    expect(workflow.on?.workflow_call).toBeUndefined()
    expect(
      readFileSync(path.join(ROOT, CI_WORKFLOW), "utf8"),
      "ci.yml must not reference or wait on the retention workflow"
    ).not.toMatch(/registry-retention/)
  })

  /**
   * The workflow only wires the script; the retention rule is the script's.
   * These tests execute the committed script with a fake `gh` on PATH that
   * serves a version fixture and records DELETE calls. They observe the shell
   * the workflow runs, not a reimplementation of its decision.
   */
  interface RetentionVersionFixture {
    id: number | string
    name?: string
    created_at: string
    metadata?: { container?: { tags?: string[] } }
  }

  interface RetentionRun {
    status: number
    output: string
    deletes: number[]
    gets: string[]
    summary: string
  }

  const RETENTION_GH_STUB = [
    "#!/usr/bin/env node",
    'const fs = require("node:fs")',
    "const args = process.argv.slice(2)",
    'let method = "GET"',
    'let url = ""',
    "for (let index = 0; index < args.length; index += 1) {",
    "  const arg = args[index]",
    '  if (arg === "--method" || arg === "-X") {',
    "    method = args[index + 1]",
    "    index += 1",
    '  } else if (arg !== "api" && !arg.startsWith("-")) {',
    "    url = arg",
    "  }",
    "}",
    "",
    'if (process.env.GH_STUB_ABSENT === "1") {',
    '  console.error("gh: Not Found (HTTP 404)")',
    "  process.exit(1)",
    "}",
    'if (process.env.GH_STUB_FORBIDDEN === "1") {',
    '  console.error("gh: You need at least read:packages scope to list package versions. (HTTP 403)")',
    "  process.exit(1)",
    "}",
    "",
    'const fixturePath = process.env.GH_STUB_FIXTURE',
    'const deletesPath = process.env.GH_STUB_DELETES',
    'const getsPath = process.env.GH_STUB_GETS',
    'const readVersions = () => JSON.parse(fs.readFileSync(fixturePath, "utf8"))',
    "",
    'if (method === "DELETE") {',
    "  const match = /\\/versions\\/([0-9]+)$/.exec(url)",
    "  if (!match) {",
    '    console.error("gh: Not Found (HTTP 404)")',
    "    process.exit(1)",
    "  }",
    "  const id = Number(match[1])",
    '  fs.appendFileSync(deletesPath, String(id) + "\\n")',
    "  const remaining = readVersions().filter((version) => Number(version.id) !== id)",
    '  fs.writeFileSync(fixturePath, JSON.stringify(remaining, null, 2))',
    "  process.exit(0)",
    "}",
    "",
    'if (!url.includes("/versions")) {',
    '  console.error("gh: Not Found (HTTP 404)")',
    "  process.exit(1)",
    "}",
    "if (getsPath) {",
    '  fs.appendFileSync(getsPath, url + "\\n")',
    "}",
    'const parsed = new URL("https://api.github.com/" + url)',
    'const perPage = Number(parsed.searchParams.get("per_page") || "100")',
    'const page = Number(parsed.searchParams.get("page") || "1")',
    "const versions = readVersions()",
    "const start = (page - 1) * perPage",
    "process.stdout.write(JSON.stringify(versions.slice(start, start + perPage)))",
  ].join("\n")

  function retentionSha(seed: number): string {
    return seed.toString(16).padStart(40, "0")
  }

  function retentionVersion(
    id: number | string,
    createdAt: string,
    tags: string[]
  ): RetentionVersionFixture {
    return {
      id,
      name: `sha256:${String(id).padStart(64, "0")}`,
      created_at: createdAt,
      metadata: { container: { tags } },
    }
  }

  function retentionDate(day: number): string {
    return new Date(
      Date.UTC(2026, 10, 1) + day * 86_400_000
    ).toISOString()
  }

  /**
   * 12 image versions (101–112), one old untagged version (90), one old
   * non-sha tag (100), and two versions newer than the cutoff (113 untagged,
   * 114 tagged `latest`). Out of creation order on purpose.
   */
  function retentionFixture(): RetentionVersionFixture[] {
    const images = Array.from({ length: 12 }, (_, index) =>
      retentionVersion(
        101 + index,
        retentionDate(index),
        [retentionSha(101 + index)]
      )
    )
    return [
      retentionVersion(114, retentionDate(13), ["latest"]),
      ...images.slice(0, 1),
      retentionVersion(90, retentionDate(-2), []),
      ...images.slice(1),
      retentionVersion(100, retentionDate(-1), ["latest"]),
      retentionVersion(113, retentionDate(12), []),
    ]
  }

  function runRetentionScript(
    versions: RetentionVersionFixture[],
    options: { args?: string[]; env?: Record<string, string> } = {}
  ): RetentionRun {
    const dir = mkdtempSync(path.join(os.tmpdir(), "hay2010-retention-"))
    try {
      const bin = path.join(dir, "bin")
      const fixture = path.join(dir, "versions.json")
      const deletesFile = path.join(dir, "deletes.txt")
      const getsFile = path.join(dir, "gets.txt")
      const summaryFile = path.join(dir, "summary.md")
      mkdirSync(bin)
      writeFileSync(fixture, JSON.stringify(versions, null, 2))
      writeFileSync(deletesFile, "")
      writeFileSync(getsFile, "")
      writeFileSync(summaryFile, "")
      writeFileSync(path.join(bin, "gh"), RETENTION_GH_STUB, { mode: 0o755 })

      const result = spawnSync(
        "bash",
        [
          path.join(ROOT, RETENTION_SCRIPT),
          "--owner",
          "test-owner",
          "--owner-type",
          "user",
          "--package",
          "hay2010website",
          "--keep",
          "10",
          ...(options.args ?? []),
        ],
        {
          cwd: dir,
          encoding: "utf8",
          timeout: 15_000,
          env: {
            ...process.env,
            PATH: `${bin}${path.delimiter}${process.env.PATH ?? ""}`,
            GH_STUB_FIXTURE: fixture,
            GH_STUB_DELETES: deletesFile,
            GH_STUB_GETS: getsFile,
            GITHUB_STEP_SUMMARY: summaryFile,
            ...(options.env ?? {}),
          },
        }
      )
      expect(
        result.error,
        `the retention script could not run: ${String(result.error)}`
      ).toBeUndefined()
      return {
        status: result.status ?? -1,
        output: `${result.stdout ?? ""}${result.stderr ?? ""}`,
        deletes: readFileSync(deletesFile, "utf8")
          .split("\n")
          .filter(Boolean)
          .map(Number),
        gets: readFileSync(getsFile, "utf8")
          .split("\n")
          .filter(Boolean),
        summary: readFileSync(summaryFile, "utf8"),
      }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }

  function plannedDeletes(output: string): number[] {
    return output
      .split("\n")
      .filter((line) => line.startsWith("DELETE\t"))
      .map((line) => Number(line.split("\t")[1]))
      .sort((left, right) => left - right)
  }

  it("keeps the ten newest commit-sha versions and prunes older history", () => {
    const result = runRetentionScript(retentionFixture(), {
      args: ["--dry-run"],
    })

    expect(result.status, result.output).toBe(0)
    expect(result.deletes, "a dry run must never delete").toEqual([])
    expect(
      plannedDeletes(result.output),
      "only versions older than the oldest kept image may be deleted"
    ).toEqual([90, 100, 101, 102])
    expect(result.output).toContain("BEFORE total=16 images=12")
    expect(result.output).toContain(
      "AFTER(dry-run) total=12 images=10 would_delete=4"
    )
    expect(result.output).toContain("KEEP\t103\t")
    expect(result.output).toContain("DELETE\t101\t")
    expect(result.summary, "the summary must say it was a dry run").toContain(
      "**Dry run**"
    )
    expect(result.summary, "the summary must list the kept window").toContain(
      "| `103` |"
    )
    expect(result.summary, "the summary must list what would go").toContain(
      "| `101` |"
    )
    expect(result.summary).toContain("Rollback window")
  })

  it("deletes exactly the planned versions and records the after list", () => {
    const result = runRetentionScript(retentionFixture())

    expect(result.status, result.output).toBe(0)
    expect(
      result.deletes.slice().sort((left, right) => left - right)
    ).toEqual([90, 100, 101, 102])
    expect(result.output).toContain("AFTER total=12 images=10")
    expect(result.output).toContain("AFTER-KEEP\t103\t")
    expect(
      result.output
        .split("\n")
        .filter((line) => line.startsWith("AFTER-KEEP\t"))
    ).toHaveLength(10)
    expect(result.summary).toContain("Deleted 4 of 4 planned versions")
    expect(result.summary).toContain(
      "| Before | 16 versions (12 image versions) |"
    )
    expect(result.summary).toContain(
      "| After | 12 versions (10 image versions) |"
    )
  }, 30_000)

  it("keeps attestations for kept images and prunes the old ones (#125)", () => {
    // #125 attaches an SBOM and an attestation to each pushed digest. Those
    // versions carry a `sha256-…att` tag, not a commit sha, so they must not
    // consume the ten-image window. An attestation newer than the oldest kept
    // image survives with its image; one older than the cutoff is pruned.
    const attestationTag = (seed: string): string =>
      `sha256-${seed.repeat(64)}.att`
    const images = Array.from({ length: 11 }, (_, index) =>
      retentionVersion(
        201 + index,
        retentionDate(index + 1),
        [retentionSha(201 + index)]
      )
    )
    const fixture = [
      retentionVersion(100, retentionDate(12), [attestationTag("a")]),
      ...images,
      retentionVersion(101, retentionDate(0), [attestationTag("b")]),
    ]

    const result = runRetentionScript(fixture, { args: ["--dry-run"] })

    expect(result.status, result.output).toBe(0)
    expect(plannedDeletes(result.output)).toEqual([101, 201])
    expect(result.output).toContain("BEFORE total=13 images=11")
    expect(result.output).toContain(
      "AFTER(dry-run) total=11 images=10 would_delete=2"
    )
    expect(result.output).toContain("KEEP\t211\t")
    expect(result.output).not.toContain("DELETE\t100\t")
  })

  it("pages through more than one hundred versions", () => {
    const versions = Array.from({ length: 105 }, (_, index) =>
      retentionVersion(
        1000 + index,
        retentionDate(index),
        [retentionSha(1000 + index)]
      )
    )
    const result = runRetentionScript(versions, { args: ["--dry-run"] })

    expect(result.status, result.output).toBe(0)
    expect(result.gets.some((url) => url.includes("page=1"))).toBe(true)
    expect(result.gets.some((url) => url.includes("page=2"))).toBe(true)
    expect(result.gets.every((url) => url.includes("per_page=100"))).toBe(true)
    expect(plannedDeletes(result.output)).toHaveLength(95)
  })

  it("deletes nothing when there are fewer than ten image versions", () => {
    const versions = Array.from({ length: 9 }, (_, index) =>
      retentionVersion(
        200 + index,
        retentionDate(index),
        [retentionSha(200 + index)]
      )
    )
    const result = runRetentionScript(versions)

    expect(result.status, result.output).toBe(0)
    expect(result.deletes).toEqual([])
    expect(result.output).toContain("NO-OP")
    expect(result.output).toContain("AFTER total=9 images=9")
    expect(result.summary).toContain("fewer than 10 image versions")
  })

  it("refuses a keep count below the rollback window", () => {
    const result = runRetentionScript(retentionFixture(), {
      args: ["--keep", "9"],
    })

    expect(result.status, result.output).not.toBe(0)
    expect(result.output).toContain("rollback window")
    expect(result.deletes).toEqual([])
  })

  it("turns a missing package into an explicit notice, not a silent pass", () => {
    const result = runRetentionScript([], { env: { GH_STUB_ABSENT: "1" } })

    expect(result.status, result.output).toBe(0)
    expect(result.output).toContain("No package")
    expect(result.deletes).toEqual([])
    expect(result.summary).toContain("pending a published image")
  })

  it("fails loudly when the token cannot read the package", () => {
    const result = runRetentionScript([], {
      env: { GH_STUB_FORBIDDEN: "1" },
    })

    expect(result.status, result.output).not.toBe(0)
    expect(result.output).toContain("403")
    expect(result.output).toContain("Manage Actions access")
    expect(result.deletes).toEqual([])
  })

  it("refuses a non-version delete id before any DELETE", () => {
    const versions = Array.from({ length: 10 }, (_, index) =>
      retentionVersion(
        300 + index,
        retentionDate(index + 1),
        [retentionSha(300 + index)]
      )
    )
    versions.push(
      retentionVersion(
        "12/../../packages/container/hay2010website",
        retentionDate(0),
        [retentionSha(999)]
      )
    )

    const result = runRetentionScript(versions, { args: ["--dry-run"] })

    expect(result.status, result.output).not.toBe(0)
    expect(result.output).toContain("positive integer")
    expect(result.deletes).toEqual([])
  })

  it("fails its own guard on mutated workflow and script fixtures", () => {
    const workflow = retentionWorkflow()
    const script = retentionScript()
    expect(retentionViolations(workflow, script)).toEqual([])

    const mutations: Array<{
      label: string
      mutate: (copy: RetentionWorkflow) => void
      expected: RegExp
    }> = [
      {
        label: "schedule removed",
        mutate: (copy) => {
          if (copy.on) delete copy.on.schedule
        },
        expected: /schedule trigger/i,
      },
      {
        label: "dispatch removed",
        mutate: (copy) => {
          if (copy.on) delete copy.on.workflow_dispatch
        },
        expected: /workflow_dispatch trigger/i,
      },
      {
        label: "keep count lowered",
        mutate: (copy) => {
          copy.env = { ...copy.env, KEEP: "9" }
        },
        expected: /at least 10|keep count/i,
      },
      {
        label: "manual dry-run disabled",
        mutate: (copy) => {
          const input = copy.on?.workflow_dispatch?.inputs?.dry_run
          if (input) input.default = false
        },
        expected: /default to dry-run/i,
      },
      {
        label: "scheduled run made dry",
        mutate: (copy) => {
          const step = copy.jobs?.retention?.steps?.find(
            (candidate) => candidate.env?.DRY_RUN
          )
          if (step?.env) step.env.DRY_RUN = "true"
        },
        expected: /scheduled run must delete/i,
      },
      {
        label: "daily cron",
        mutate: (copy) => {
          const schedule = copy.on?.schedule?.[0]
          if (schedule) schedule.cron = "43 4 * * *"
        },
        expected: /weekly/i,
      },
      {
        label: "package name changed",
        mutate: (copy) => {
          copy.env = { ...copy.env, PACKAGE: "hay2010Website" }
        },
        expected: /hay2010website|lowercase/i,
      },
      {
        label: "packages permission lowered",
        mutate: (copy) => {
          const job = copy.jobs?.retention
          if (job?.permissions) {
            job.permissions = { ...job.permissions, packages: "read" }
          }
        },
        expected: /packages: write/i,
      },
      {
        label: "packages write granted at workflow level",
        mutate: (copy) => {
          copy.permissions = { ...copy.permissions, packages: "write" }
        },
        expected: /must not grant packages write at workflow level/i,
      },
      {
        label: "package-level delete added",
        mutate: (copy) => {
          copy.jobs?.retention?.steps?.push({
            name: "bad delete",
            run: 'gh api --method DELETE "users/o/packages/container/hay2010website"',
          })
        },
        expected: /never the package/i,
      },
    ]

    for (const { label, mutate, expected } of mutations) {
      const copy = structuredClone(workflow)
      mutate(copy)
      const violations = retentionViolations(copy, script)
      expect(
        violations.length,
        `${label}: the guard must fail on a mutated workflow`
      ).toBeGreaterThan(0)
      expect(
        violations.join("\n"),
        `${label}: the guard must name the failure`
      ).toMatch(expected)
    }

    const loweredKeep = script.replace("MIN_KEEP=10", "MIN_KEEP=9")
    expect(loweredKeep).not.toBe(script)
    expect(
      retentionViolations(workflow, loweredKeep).join("\n"),
      "a mutated script must fail the guard"
    ).toMatch(/refuse a keep count below 10/i)

    const packageDelete = script.replace(
      'if gh api --method DELETE "$url"',
      'if gh api --method DELETE "users/o/packages/container/hay2010website"'
    )
    expect(packageDelete).not.toBe(script)
    expect(
      retentionViolations(workflow, packageDelete).join("\n"),
      "a package-level delete must fail the guard"
    ).toMatch(/never the package/i)
  })
})

/**
 * Shared Button API (#135, trame §3).
 *
 * The served pages cannot show which variant or size values still exist in the
 * component's API — a page only exercises the ones it uses. This guard reads
 * the cva config and closes both unions: four variants (primary, secondary,
 * ghost, link) and two sizes (md, sm), with the colour context living on the
 * separate `tone` prop. A deleted value cannot quietly come back.
 */
describe("shared Button API (#135, trame §3)", () => {
  const BUTTON_FILE = path.join(ROOT, "components", "ui", "button.tsx")

  function propertyName(name: ts.PropertyName): string {
    return ts.isIdentifier(name) || ts.isStringLiteral(name)
      ? name.text
      : name.getText()
  }

  function objectProperty(
    object: ts.ObjectLiteralExpression,
    name: string
  ): ts.ObjectLiteralExpression | null {
    const property = object.properties.find(
      (candidate): candidate is ts.PropertyAssignment =>
        ts.isPropertyAssignment(candidate) &&
        propertyName(candidate.name) === name
    )
    return property && ts.isObjectLiteralExpression(property.initializer)
      ? property.initializer
      : null
  }

  function keysOf(object: ts.ObjectLiteralExpression): string[] {
    return object.properties
      .filter(ts.isPropertyAssignment)
      .map((property) => propertyName(property.name))
      .sort()
  }

  function buttonConfig(): ts.ObjectLiteralExpression | null {
    const sourceFile = ts.createSourceFile(
      "button.tsx",
      readFileSync(BUTTON_FILE, "utf8"),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX
    )
    let found: ts.ObjectLiteralExpression | null = null
    const visit = (node: ts.Node): void => {
      if (
        ts.isVariableDeclaration(node) &&
        ts.isIdentifier(node.name) &&
        node.name.text === "buttonVariants" &&
        node.initializer &&
        ts.isCallExpression(node.initializer) &&
        ts.isObjectLiteralExpression(node.initializer.arguments[1])
      ) {
        found = node.initializer.arguments[1]
      }
      ts.forEachChild(node, visit)
    }
    ts.forEachChild(sourceFile, visit)
    return found
  }

  it("offers exactly four variants and two sizes", () => {
    const config = buttonConfig()
    expect(config, "components/ui/button.tsx keeps a cva config").not.toBeNull()
    const variants = objectProperty(config!, "variants")
    expect(variants, "the cva config keeps its variants block").not.toBeNull()
    const variant = objectProperty(variants!, "variant")
    const size = objectProperty(variants!, "size")
    expect(variant, "the Button has a variant dimension").not.toBeNull()
    expect(size, "the Button has a size dimension").not.toBeNull()
    expect(
      keysOf(variant!),
      "trame §3: the Button variant union is closed at four"
    ).toEqual(["ghost", "link", "primary", "secondary"])
    expect(
      keysOf(size!),
      "trame §3: the Button size union is closed at md and sm"
    ).toEqual(["md", "sm"])
  })
})

describe("homepage Bloc Trame architecture (#156/#157)", () => {
  const read = (file: string): string =>
    readFileSync(path.join(ROOT, file), "utf8")

  it("retires the portfolio switch, its reader and the losing renderer", () => {
    for (const file of [
      "lib/site/homepage-variant.ts",
      "components/home/portfolio-home-page.tsx",
    ]) {
      expect(existsSync(path.join(ROOT, file)), `${file} is deleted`).toBe(
        false
      )
    }

    const offenders = allSourceFiles().filter((file) =>
      /PORTFOLIO_HOMEPAGE|isPortfolioHomepageEnabled|homepage-variant|portfolio-home-page/.test(
        read(file)
      )
    )
    expect(
      offenders,
      "no source file may reference the retired portfolio switch"
    ).toEqual([])
  })

  it("keeps one homepage renderer and the shared Trame primitives", () => {
    const page = read("app/(frontend)/page.tsx")
    expect(page, "the homepage is rendered by HomePage").toContain(
      "from \"@/components/home/home-page\""
    )
    expect(page).not.toMatch(/PortfolioHomePage|portfolioHomePage/)

    for (const file of [
      "components/site/band.tsx",
      "components/site/card-carousel.tsx",
      "components/site/feature-card.tsx",
      "components/site/spec-list.tsx",
      "components/site/row-list.tsx",
      "components/site/section-band.tsx",
      "components/domaines/domain-card-carousel.tsx",
      "components/realisations/project-card-carousel.tsx",
      "components/home/engagement-card-carousel.tsx",
    ]) {
      expect(existsSync(path.join(ROOT, file)), `${file} exists`).toBe(true)
    }

    for (const file of [
      "components/site/tile.tsx",
      "components/site/domain-tiles.tsx",
      "components/site/info-card-group.tsx",
      "components/realisations/project-tile.tsx",
    ]) {
      expect(
        existsSync(path.join(ROOT, file)),
        `${file} is retired: the shared FeatureCard/CardCarousel pair replaces it`
      ).toBe(false)
    }

    // #156/#158: the one index renderer is ProjectIndex; the institutional
    // renderer and the portfolio switch are retired.
    const realisations = read("app/(frontend)/realisations/page.tsx")
    expect(realisations).toContain("ProjectIndex")
    expect(realisations).not.toMatch(
      /RealisationsPage|isPortfolioHomepageEnabled/
    )
    expect(realisations, "server-side ?domaine= is the only filter").toMatch(
      /searchParams/
    )
  })

  it("keeps the content-block inventory unchanged: the nine Blocs add no block kind", () => {
    expect([...CONTENT_BLOCK_KINDS]).toEqual([
      "hero",
      "intro",
      "presentation",
      "prestations",
      "methods",
      "domaines",
      "reperes",
      "engagements",
      "credentials",
      "contact-cta",
      "sections",
      "steps",
    ])
  })
})

describe("client portal seam architecture (#183)", () => {
  const CLIENT_PORTAL_PROVIDER_IMPORT =
    /\bfrom\s+["'](?:@\/|\.\.\/)*lib\/client-portal\/providers\//

  it("lets only lib/client-portal import a client-portal provider directly", () => {
    const offenders = allSourceFiles()
      .filter((file) => !file.startsWith("lib/client-portal/"))
      .filter((file) =>
        CLIENT_PORTAL_PROVIDER_IMPORT.test(
          readFileSync(path.join(ROOT, file), "utf8")
        )
      )

    expect(
      offenders,
      "Espace client routes and components must go through getClientPortalSource(), never a provider"
    ).toEqual([])
  })

  it("keeps client-portal routes and components free of lucide-react", () => {
    const offenders = allSourceFiles()
      .filter(
        (file) =>
          file.startsWith("app/(client)/") ||
          file.startsWith("components/client/") ||
          file.startsWith("lib/client-portal/")
      )
      .filter((file) =>
        /\bfrom\s+["']lucide-react["']/.test(
          readFileSync(path.join(ROOT, file), "utf8")
        )
      )

    expect(offenders, "use @hugeicons/react, never lucide-react").toEqual([])
  })

  it("isolates Espace client code from staff auth and the public content seam", () => {
    const STAFF_AUTH_OR_CONTENT_IMPORT =
      /\bfrom\s+["'](?:@\/|\.\.\/)*(?:lib\/auth\/(?:config|policy|provision)|lib\/content)(?:\/|["'])/
    const offenders = allSourceFiles()
      .filter(
        (file) =>
          file.startsWith("app/(client)/") ||
          file.startsWith("components/client/") ||
          file.startsWith("lib/client-portal/")
      )
      .filter((file) =>
        STAFF_AUTH_OR_CONTENT_IMPORT.test(
          readFileSync(path.join(ROOT, file), "utf8")
        )
      )

    expect(
      offenders,
      "Espace client code must not import staff auth or lib/content"
    ).toEqual([])
  })

  it("keeps the three Espace client read surfaces behind the access module", () => {
    const readSurfaces = [
      path.join("app", "(client)", "espace-client", "page.tsx"),
      path.join(
        "app",
        "(client)",
        "espace-client",
        "dossiers",
        "[id]",
        "page.tsx"
      ),
      path.join(
        "app",
        "api",
        "espace-client",
        "dossiers",
        "[id]",
        "documents",
        "[docId]",
        "route.ts"
      ),
    ]

    for (const file of readSurfaces) {
      const content = readFileSync(path.join(ROOT, file), "utf8")
      expect(
        content,
        `${file} must import the Espace client access module`
      ).toMatch(/from\s+["']@\/lib\/client-portal\/access["']/)
      expect(content, `${file} must call getEspaceClientAccess`).toMatch(
        /\bgetEspaceClientAccess\(/
      )
      expect(
        content,
        `${file} must not import Runtime Config directly`
      ).not.toMatch(
        /from\s+["'](?:@\/|\.\.\/)*lib\/runtime-config(?:\/|["'])/
      )
      expect(
        content,
        `${file} must not resolve Contact client sessions directly`
      ).not.toMatch(
        /from\s+["'](?:@\/|\.\.\/)*lib\/auth\/client-session(?:\/|["'])/
      )
      expect(
        content,
        `${file} must not call inspectRuntimeConfig directly`
      ).not.toMatch(/\binspectRuntimeConfig\b/)
      expect(
        content,
        `${file} must not call getClientSession directly`
      ).not.toMatch(/\bgetClientSession\b/)
      expect(
        content,
        `${file} must not select a client-portal source directly`
      ).not.toMatch(/\bgetClientPortalSource\b/)
      expect(
        content,
        `${file} must not import a client-portal provider directly`
      ).not.toMatch(CLIENT_PORTAL_PROVIDER_IMPORT)
      expect(
        content,
        `${file} must not pass an organisationRef into a read`
      ).not.toMatch(/\borganisationRef\b/)
    }
  })
})


/**
 * Card-system browser gate (ADR-0013, 2026-12-23).
 *
 * The user-approved verification plan added a separate required browser job
 * beside the browser-free HTTP suite. These guards keep its shape: docs-only
 * runs skip it, CI required aggregates it, the job runs the real command in
 * the pinned Playwright image, the same image tag+digest is in the Dockerfile
 * that refreshes the committed baselines, and every snapshot has a baseline.
 */
describe("card-system browser gate (ADR-0013)", () => {
  const CI = path.join(ROOT, ".github", "workflows", "ci.yml")
  const PACKAGE = JSON.parse(
    readFileSync(path.join(ROOT, "package.json"), "utf8")
  ) as { scripts?: Record<string, string> }
  const ADR = path.join(ROOT, "docs", "adr", "0013-required-card-browser-gate.md")
  const DOCKERFILE = path.join(ROOT, "scripts", "browser", "Dockerfile")

  interface BrowserJob {
    name?: string
    needs?: string | string[]
    if?: string
    "runs-on"?: string
    "timeout-minutes"?: number
    container?: { image?: string; options?: string }
    steps?: Array<{
      name?: string
      run?: string
      if?: string
      uses?: string
      with?: Record<string, string>
    }>
  }

  interface Workflow {
    jobs: Record<string, BrowserJob>
  }

  function workflow(): Workflow {
    return yaml.load(readFileSync(CI, "utf8")) as Workflow
  }

  function needsOf(job: BrowserJob | undefined): string[] {
    if (!job?.needs) return []
    return (Array.isArray(job.needs) ? job.needs : [job.needs]).slice().sort()
  }

  it("runs the browser suite in a required docs-only-aware CI job", () => {
    const jobs = workflow().jobs
    const browser = jobs.browser
    expect(browser, "ci.yml must define the browser job").toBeDefined()
    expect(needsOf(browser)).toEqual(["changes"])
    expect(
      browser?.if,
      "a docs-only change must skip the browser job like verify/cms"
    ).toContain("needs.changes.outputs.docs_only != 'true'")
    expect(browser?.if).not.toMatch(/\b(?:always|failure|cancelled)\s*\(/)
    expect(browser?.["runs-on"]).toBe("ubuntu-24.04-arm")
    expect(browser?.container?.options ?? "").toContain("--ipc=host")
    expect(needsOf(jobs.required)).toContain("browser")

    const commands = (browser?.steps ?? []).map((step) => step.run ?? "").join("\n")
    expect(commands).toContain("npm ci --no-audit --no-fund")
    expect(commands).toContain("TEST_BROWSER_PORT=3141 npm run test:browser")

    const upload = (browser?.steps ?? []).find((step) =>
      step.uses?.startsWith("actions/upload-artifact@")
    )
    expect(upload, "the browser job must upload its failure artifacts").toBeDefined()
    expect(upload?.if, "artifacts upload even when the suite failed").toBe("always()")
    expect(upload?.with?.path).toBe("browser-artifacts/")
    expect(upload?.uses).toMatch(
      /^actions\/upload-artifact@[0-9a-f]{40}$/u
    )
  })

  it("pins the same Playwright image in CI and the baseline Dockerfile", () => {
    const ciImage = workflow().jobs.browser?.container?.image
    expect(ciImage).toMatch(
      /^mcr\.microsoft\.com\/playwright:v1\.66\.1-noble@sha256:[0-9a-f]{64}$/u
    )
    const dockerfile = readFileSync(DOCKERFILE, "utf8")
    const from = dockerfile.match(/^FROM\s+(\S+)/mu)?.[1]
    expect(
      from,
      "the Dockerfile FROM must be the exact tag@digest pinned in ci.yml"
    ).toBe(ciImage)
    expect(dockerfile).toContain("npm ci --no-audit --no-fund")
  })

  it("keeps npm test browser-free and exposes the dedicated browser commands", () => {
    expect(PACKAGE.scripts?.test).toBe("node scripts/test-http.mjs")
    expect(PACKAGE.scripts?.["test:browser"]).toBe("node scripts/test-browser.mjs")
    expect(PACKAGE.scripts?.["test:browser:baselines"]).toBe(
      "bash scripts/browser/run-linux-baselines.sh"
    )
  })

  it("has a committed Linux baseline for every declared snapshot", () => {
    const visuals = readFileSync(
      path.join(ROOT, "scripts", "browser", "visuals.mjs"),
      "utf8"
    )
    const names = [...visuals.matchAll(/^\s+name: "([a-z0-9-]+)",$/gmu)].map(
      (match) => match[1]
    )
    expect(names.length, "the snapshot list must not be empty").toBeGreaterThanOrEqual(15)
    for (const name of names) {
      expect(
        existsSync(path.join(ROOT, "tests", "browser", "baselines", `${name}.png`)),
        `missing Linux baseline for snapshot ${name}`
      ).toBe(true)
    }
    expect(existsSync(path.join(ROOT, "tests", "browser", "fixtures", "cleared-cover-test.svg"))).toBe(true)
    expect(existsSync(path.join(ROOT, "tests", "browser", "fixtures", "cleared-gallery-test.svg"))).toBe(true)
  })

  it("records the gate decision in an ADR and the verification document", () => {
    expect(existsSync(ADR), "ADR-0013 must be tracked").toBe(true)
    const adr = readFileSync(ADR, "utf8")
    expect(adr).toContain("Status: accepted")
    expect(adr).toContain("npm run test:browser")
    expect(adr).toContain("npm run test:browser:baselines")
    const verification = readFileSync(
      path.join(ROOT, "docs", "build", "verification.md"),
      "utf8"
    )
    expect(verification).toContain("npm run test:browser")
    expect(verification).toContain("npm run test:browser:baselines")
    expect(verification).toContain("ADR-0013")
    expect(
      verification,
      "the browser suite's honest limits must stay documented"
    ).toMatch(/real (?:iOS|device|iPhone)/iu)
    const readme = readFileSync(path.join(ROOT, "docs", "README.md"), "utf8")
    expect(readme).toContain("0013-required-card-browser-gate.md")
  })
})

describe("case-study cards architecture (#215/#217)", () => {
  const CARD_MODULE = path.join("lib", "site", "project-cards.ts")
  const PROJECTS_MODULE = path.join("lib", "site", "projects.ts")
  const CAROUSEL_MODULE = path.join(
    "components",
    "realisations",
    "project-card-carousel.tsx"
  )
  const CARD_ROUTES = [
    path.join("app", "(frontend)", "page.tsx"),
    path.join("app", "(frontend)", "realisations", "page.tsx"),
    path.join("app", "(frontend)", "realisations", "[slug]", "page.tsx"),
    path.join("app", "(frontend)", "domaines-activite", "[slug]", "page.tsx"),
  ]
  const SURFACE_QUERIES = [
    "getFeaturedCaseStudyCards",
    "getOngoingCaseStudyCards",
    "getRealisationsIndexCards",
    "getRelatedCaseStudyCardsForDomain",
    "getRelatedCaseStudyCardsForProject",
  ] as const

  function code(relative: string): string {
    return readFileSync(path.join(ROOT, relative), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/[^\n]*/g, "")
  }

  it("keeps resolveCaseStudyCovers deleted everywhere", () => {
    const projectsSource = readFileSync(path.join(ROOT, PROJECTS_MODULE), "utf8")
    expect(
      projectsSource,
      "resolveCaseStudyCovers must be removed from lib/site/projects.ts"
    ).not.toMatch(/\bresolveCaseStudyCovers\b/)

    const offenders = allSourceFiles().filter((file) =>
      /\bresolveCaseStudyCovers\b/.test(code(file))
    )
    expect(
      offenders,
      "no source file may define or call resolveCaseStudyCovers"
    ).toEqual([])
  })

  it("keeps CaseStudyCard assembly solely in lib/site/project-cards.ts", () => {
    expect(
      existsSync(path.join(ROOT, CARD_MODULE)),
      "lib/site/project-cards.ts must exist"
    ).toBe(true)

    const cardCode = code(CARD_MODULE)
    expect(cardCode).toMatch(/\bexport function createCaseStudyCardReader\b/)
    for (const query of SURFACE_QUERIES) {
      expect(
        cardCode,
        `lib/site/project-cards.ts must export ${query}`
      ).toMatch(new RegExp(`\\bexport function ${query}\\b`))
    }

    expect(
      cardCode,
      "lib/site/project-cards.ts must not import from components/"
    ).not.toMatch(
      /\b(?:from|import|require)\s*(?:\(\s*)?["'](?:@\/|(?:\.\.?\/)+)?components\//
    )
    expect(
      cardCode,
      "lib/site/project-cards.ts must not use React.cache locally"
    ).not.toMatch(/from\s+["']react["']|\bcache\s*\(/)

    const others = allSourceFiles().filter((file) => file !== CARD_MODULE)
    expect(
      others.filter((file) =>
        /\b(?:interface|type)\s+CaseStudyCard\b/.test(code(file))
      ),
      "no other source file may define CaseStudyCard"
    ).toEqual([])
    expect(
      others.filter((file) => /\bPROJECT_CARD_LABELS\b/.test(code(file))),
      "no other source file may define or reference PROJECT_CARD_LABELS"
    ).toEqual([])
    expect(
      others.filter((file) =>
        /["'](?:Voir le chantier|Voir la réalisation)["']/.test(code(file))
      ),
      "card CTA strings live only in lib/site/project-cards.ts"
    ).toEqual([])

    for (const route of CARD_ROUTES) {
      expect(
        code(route),
        `${route} must import @/lib/site/project-cards`
      ).toMatch(/from\s+["']@\/lib\/site\/project-cards["']/)
    }
  })

  it("keeps ProjectCardCarousel as a pure card renderer", () => {
    const carouselCode = code(CAROUSEL_MODULE)
    expect(
      carouselCode,
      "ProjectCardCarousel must not import lib/site/projects"
    ).not.toMatch(
      /\b(?:from|import|require)\s*(?:\(\s*)?["'][^"']*lib\/site\/projects["']/
    )
    expect(
      carouselCode,
      "ProjectCardCarousel must not import lib/content/types"
    ).not.toMatch(
      /\b(?:from|import|require)\s*(?:\(\s*)?["'][^"']*lib\/content\/types["']/
    )
    expect(
      carouselCode,
      "ProjectCardCarousel must not define PROJECT_CARD_LABELS"
    ).not.toMatch(/\bPROJECT_CARD_LABELS\b/)
  })
})

describe("Carte de présence seam boundaries (#227, ADR-0014)", () => {
  const readSource = (file: string) =>
    readFileSync(path.join(ROOT, file), "utf8")

  it("keeps frontend map components and pure map helpers free of Payload and content provider imports", () => {
    const mapFiles = allSourceFiles().filter(
      (file) =>
        file.startsWith("components/map/") || file.startsWith("lib/map/")
    )
    const payloadOffenders = mapFiles.filter((file) =>
      /\bfrom\s+["'](?:payload|@payloadcms\/)/.test(readSource(file))
    )
    const providerOffenders = mapFiles.filter((file) =>
      /\bfrom\s+["'][^"']*lib\/content\/providers\//.test(readSource(file))
    )
    const envOffenders = mapFiles.filter((file) =>
      /\bprocess\.env\b/.test(readSource(file))
    )

    expect(
      payloadOffenders,
      "map files must never import Payload directly"
    ).toEqual([])
    expect(
      providerOffenders,
      "map files must never import a content provider directly"
    ).toEqual([])
    expect(
      envOffenders,
      "map files must read configuration via plain props, never process.env"
    ).toEqual([])
  })

  it("keeps lib/site/presence-map.ts free of Payload, provider, and component imports", () => {
    const seamCode = readSource("lib/site/presence-map.ts")
    expect(seamCode).not.toMatch(/\bfrom\s+["'](?:payload|@payloadcms\/)/)
    expect(seamCode).not.toMatch(
      /\bfrom\s+["'][^"']*lib\/content\/providers\//
    )
    expect(seamCode).not.toMatch(
      /\b(?:from|import|require)\s*(?:\(\s*)?["'](?:@\/|(?:\.\.?\/)+)?components\//
    )
  })
})
