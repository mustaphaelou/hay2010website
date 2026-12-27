import { existsSync, lstatSync, realpathSync } from "node:fs"
import path from "node:path"

import { withPayload } from "@payloadcms/next/withPayload"
import type { NextConfig } from "next"

import {
  hstsHeaderValue,
  STATIC_ASSET_SECURITY_HEADERS,
} from "./lib/security/headers"

/**
 * `output: "standalone"` is only enabled for the Docker image build.
 *
 * Next.js 16 does not support `next start` with standalone output, and the merge
 * gate (`npm test`, scripts/test-http.mjs) serves the production build with
 * `next start`. The Dockerfile sets `NEXT_STANDALONE=1` for the image build, so
 * the deployed artefact is a standalone server (`node server.js`) while the suite
 * keeps the supported `next start` path. Do not "simplify" this to an
 * unconditional `output` — it breaks the harness (verified on Next 16.4.6).
 *
 * `NEXT_PUBLIC_SERVER_URL` is a server-only runtime value despite its public-
 * looking name (#80): `lib/runtime-config.ts` reads it on every request through
 * the `EnvSource` adapter, so it is never inlined into a bundle and never a
 * Docker/Compose/CI build argument. The same image serves staging and
 * production; changing the origin is a Coolify env change plus a restart.
 *
 * The config is wrapped in `withPayload` (#29) because the embedded Payload
 * admin lives in this app (`app/(payload)`). It injects the empty `turbopack`
 * key Next 16 requires next to a `webpack` function, the `serverExternalPackages`
 * required by Payload's server packages (graphql, drizzle-kit, sharp, …) and the
 * admin theme negotiation headers. Do NOT hand-roll those, and do not add a
 * `webpack` block of your own.
 *
 * Legacy WordPress redirects (#32, docs/seo/seo-metadata.md §7.2): the 301 map
 * lives here because `redirects()` runs before `proxy.ts`, so a permanent
 * equivalent wins before any 410/query logic. `statusCode: 301` is deliberate —
 * `permanent: true` would emit 308. Both slash and no-slash sources are listed
 * so the redirect matches before Next's trailing-slash normaliser; `/contact`
 * itself is never a source (it is the 200 target). 410s cannot be expressed
 * here and live in `proxy.ts` (§7.3).
 *
 * Media is deliberately absent from the image optimizer (ADR-0004). A remote
 * allow-list here would let `/_next/image` fetch the public bucket and persist
 * derived bytes under `.next/cache/images`; Next serves a stale entry while its
 * upstream 404s and re-persists it on that error (`server/response-cache` in
 * 16.4.6), so no repository control could end the exposure after
 * `rightsStatus=revoked` deleted the object. With no remote pattern the
 * optimizer refuses every media URL before it fetches, and
 * `components/home/home-hero.tsx` renders the stored derivative with
 * `unoptimized` instead. Do not re-add the media host here without a purge path
 * that also clears the optimizer cache, including its in-memory response cache.
 */

/** One legacy equivalent kept for value: old path → decided new route. */
interface LegacyRedirect {
  readonly source: string
  readonly destination: string
}

const LEGACY_REDIRECTS: readonly LegacyRedirect[] = [
  // Old pages → the P1 equivalents (both slash variants + case variants).
  { source: "/company", destination: "/a-propos" },
  { source: "/company/", destination: "/a-propos" },
  { source: "/services", destination: "/domaines-activite" },
  { source: "/services/", destination: "/domaines-activite" },
  // The four demo service children have no HAY2010 equivalent: the honest
  // destination is the domain index, which explains the four real services.
  { source: "/services/pre-construction", destination: "/domaines-activite" },
  { source: "/services/pre-construction/", destination: "/domaines-activite" },
  {
    source: "/services/general-construction",
    destination: "/domaines-activite",
  },
  {
    source: "/services/general-construction/",
    destination: "/domaines-activite",
  },
  { source: "/services/plumbing", destination: "/domaines-activite" },
  { source: "/services/plumbing/", destination: "/domaines-activite" },
  { source: "/services/painting", destination: "/domaines-activite" },
  { source: "/services/painting/", destination: "/domaines-activite" },
  // Portfolio archive `/project` is a 301; `/project/{slug}` records are 410s
  // in proxy.ts (§7.3), so the exact archive is listed before any wildcard.
  { source: "/projects", destination: "/realisations" },
  { source: "/projects/", destination: "/realisations" },
  { source: "/project", destination: "/realisations" },
  { source: "/project/", destination: "/realisations" },
  // Slash variant of the new contact page; `/contact` stays the 200 target.
  { source: "/contact/", destination: "/contact" },
  // File paths with a trailing slash normalise to the file (§7.5).
  { source: "/robots.txt/", destination: "/robots.txt" },
  { source: "/sitemap.xml/", destination: "/sitemap.xml" },
] as const

/*
 * The old WordPress sitemap files (`/sitemaps.xml`, `/sitemap_index.xml`,
 * `/wp-sitemap.xml`, `/page-sitemap1.xml`, `/post-sitemap1.xml`,
 * `/category-sitemap1.xml`) are **410s, not 301s**: the spec
 * (docs/spec/p1-website-build.md §"SEO, metadata and redirects") retires the
 * old sitemaps permanently, and a redirect cannot express 410 — they live in
 * `proxy.ts`'s 410 map like the other dead WordPress structures.
 */

/*
 * The case variants (`/Company/`, `/SERVICES/`, `/PROJECTS/`, `/CONTACT/`) and
 * the legacy query redirects (`/?p=143`, `/?s=…`) are handled in `proxy.ts`
 * instead: Next's redirect sources match case-insensitively, so a `/CONTACT`
 * source would also match `/contact` and self-redirect, and a redirect cannot
 * drop the incoming query string. Both need exact path matching and a clean
 * `Location`, which the proxy gives.
 */

// Next.js 16.5.1+ Turbopack refuses to resolve `next/package.json` when
// `node_modules` is a symlink pointing outside the workspace root, and requires
// `turbopack.root` to contain both the project root and the symlink target (e.g.
// sibling git worktrees). This is a no-op when `node_modules` is a real
// directory (CI, Docker builds).
function commonAncestor(a: string, b: string): string {
  const partsA = a.split(path.sep)
  const partsB = b.split(path.sep)
  let shared = 0
  while (
    shared < partsA.length &&
    shared < partsB.length &&
    partsA[shared] === partsB[shared]
  ) {
    shared += 1
  }
  return shared > 1 ? partsA.slice(0, shared).join(path.sep) : path.sep
}

const nodeModulesPath = path.resolve(process.cwd(), "node_modules")
const linkedNodeModules =
  existsSync(nodeModulesPath) && lstatSync(nodeModulesPath).isSymbolicLink()
    ? realpathSync(nodeModulesPath)
    : null
const turbopackRoot = linkedNodeModules
  ? commonAncestor(realpathSync(process.cwd()), linkedNodeModules)
  : null

const nextConfig: NextConfig = {
  ...(process.env.NEXT_STANDALONE === "1"
    ? { output: "standalone" as const }
    : {}),
  /**
   * One `payload` module at runtime, shared by every Next.js server graph.
   *
   * #80 makes the public pages request-time, so a CMS page render initializes
   * Payload inside the page graph while the REST/admin routes live in the route
   * handler graph. Bundled (as `withPayload` does by default in a production
   * build), each graph carries its own copy of `payload` classes: Payload's
   * `formatErrors` then fails `instanceof ValidationError` for an error thrown
   * by a collection hook loaded from the other graph, and the REST response
   * loses `data.errors[].path` — the admin form stops attaching the message to
   * the field. Externalizing `payload` gives both graphs the same Node module,
   * so the hook's class and the formatter's class are the same class again.
   */
  serverExternalPackages: ["payload"],
  // Do not advertise the framework in responses. This also suppresses Payload's
  // `X-Powered-By: Next.js, Payload` header on purpose: the site does not
  // advertise its stack (the verification suite asserts its absence).
  poweredByHeader: false,
  images: {
    // Neither remote nor local media is optimized (ADR-0004), so both allow
    // lists are empty. The only `next/image` consumers are the brand logo (an
    // unoptimized SVG) and the Accueil hero (`unoptimized`); an empty local list
    // closes the same derived-cache gap for the local-disk fallback, where an
    // upload URL is root-relative and would otherwise stay optimizable.
    //
    // Do not add the media host: the optimizer cache outlives a withdrawal.
    localPatterns: [],
  },
  // The canonical form has no trailing slash (§2.3). The automatic normaliser
  // is disabled so the explicit legacy slash sources above can answer with a
  // single 301 instead of a 308→301 chain; `proxy.ts` then applies the generic
  // 308 normalisation for every other path (§2.3, §7.7).
  trailingSlash: false,
  skipTrailingSlashRedirect: true,
  experimental: {
    /**
     * The app has no root `app/layout.tsx` (the embedded Payload admin in #29
     * brings its own root layout inside `app/(payload)`), so Next.js cannot
     * compose a global 404 from a single layout. This flag makes
     * `app/global-not-found.tsx` the routed 404 document for unmatched URLs;
     * `proxy.ts` rewrites closed gates to `/_not-found`, which serves the same
     * document with a 404 status.
     */
    globalNotFound: true,
  },
  ...(turbopackRoot
    ? {
        turbopack: {
          root: turbopackRoot,
        },
      }
    : {}),
  async redirects() {
    return [
      ...LEGACY_REDIRECTS.map((redirect) => ({
        source: redirect.source,
        destination: redirect.destination,
        statusCode: 301 as const,
      })),
    ]
  },
  async headers() {
    /**
     * These immutable asset families never reach `proxy.ts` (its matcher
     * excludes them). They receive the static-asset subset — HSTS, nosniff,
     * referrer and opener — from the same contract module as the documents
     * (#107). No document CSP here: a hashed chunk is not framed.
     */
    const staticAssetHeaders = [
      "/_next/static/:path*",
      "/_next/image/:path*",
    ].map((source) => ({
      source,
      headers: STATIC_ASSET_SECURITY_HEADERS.map(({ key, value }) => ({
        key,
        value:
          key === "Strict-Transport-Security"
            ? hstsHeaderValue(process.env)
            : value,
      })),
    }))

    // Developer surfaces are never indexable: defense in depth with robots.txt
    // and the admin layout's `noindex` (SEO §3.8/§6.3). Public pages carry no
    // X-Robots-Tag; staging adds it to every response in proxy.ts.
    const developerSurfaceHeaders = [
      "/admin/:path*",
      "/api/:path*",
      "/preview/:path*",
      "/espace-client/:path*",
    ].map((source) => ({
      source,
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
    }))

    return [...staticAssetHeaders, ...developerSurfaceHeaders]
  },
}

export default withPayload(nextConfig)
