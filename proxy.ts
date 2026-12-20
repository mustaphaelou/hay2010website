import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

import { getRubriquePublicationPolicy } from "@/lib/content"
import {
  evaluatePublication,
  rubriqueSubject,
} from "@/lib/content/publication-decision"
import { inspectRuntimeConfig, RuntimeConfigError } from "@/lib/runtime-config"
import {
  applyDocumentSecurityHeaders,
  applyReportOnlyContentSecurityPolicy,
  CSP_NONCE_REQUEST_HEADER,
} from "@/lib/security/headers"
import { normalisePathname } from "@/lib/site/paths"
import { resolveRouteGate, type RouteGate } from "@/lib/site/route-gate"

/**
 * Request proxy — Next.js 16 renamed `middleware` to `proxy`, and the
 * project-root `proxy.ts` convention is the supported one (see the Next docs
 * "Proxy"). It runs on the Node runtime and reads the environment at **request**
 * time.
 *
 * Responsibilities, in order:
 *
 * 0. Baseline security headers (#107, spec #104): every response this pipeline
 *    answers — page, back office, health, 410 body, redirect, gate rewrite or
 *    the 404 document — carries `lib/security/headers.ts`'s document set.
 *    Staging's noindex directive is added to the same set, never in place of a
 *    security header. Static assets are outside this matcher and are covered by
 *    `next.config.ts` `headers()`.
 *    A report-only CSP with a per-request nonce (#108) is added on top of the
 *    same responses. It is observation only: the enforced CSP stays
 *    `frame-ancestors 'none'`. The nonce is also exposed to the rendered
 *    document through the `x-nonce` request header (Next 16 CSP guide), which
 *    the enforced phase can read without another pipeline change.
 * 1. Staging non-indexability (#31): every staging response carries
 *    `X-Robots-Tag: noindex, nofollow`. The `/robots.txt` rules themselves are
 *    owned by `app/robots.ts`, which renders per request from runtime
 *    `SITE_ENV` (#80) — no proxy rewrite is needed, and production is untouched.
 * 2. Developer surfaces are never touched: `/admin`, `/api` and `/preview`
 *    keep their behaviour (the embedded Payload admin from #29 included).
 * 3. Legacy WordPress query cleanup (#32, SEO §7.5): the old shortlink and
 *    search go home with a 301 and drop the query; every other known WP query
 *    parameter is a 410. Tracking parameters are left alone.
 * 4. Legacy 410s (#32, SEO §7.3): demo posts and date archives, the portfolio
 *    CPT records, members, taxonomies, author, feeds, WooCommerce, WP assets,
 *    the sitemap stylesheet, the filler page, pagination, search and `/blog/`
 *    until Actualités is live. 410 is a permanent retirement — no redirect, no
 *    canonical, `X-Robots-Tag: noindex`, a minimal branded body with a home
 *    link. The 301 equivalents live in `next.config.ts` because redirects run
 *    before the proxy.
 * 5. Publication gates (#21, ADR-0008): the route layer maps the pathname to
 *    its semantic subject (rubrique, Domaine, Réalisation, Actualité or offre
 *    d'emploi) and runs the rules-only Publication decision with the active
 *    policy (no state read). A proven code-closed route is rewritten to the
 *    site's 404 document and served with a 404 status — the real branded 404,
 *    not a redirect and not a hollow shell. `state-required` is passed to the
 *    state-aware render guard (docs/build/content-seam.md §5). There is no
 *    per-family gate branch left in this file.
 */
const STAGING_ROBOTS_TAG = "noindex, nofollow"

/** Developer surfaces: never redirect, rewrite or 410 them. */
const DEVELOPER_SURFACE = /^\/(?:admin|api|preview)(?:\/|$)/

/** Espace client surfaces (#182, ADR-0011): gated on runtime config. */
const CLIENT_PORTAL_PAGE = /^\/espace-client(?:\/|$)/
const CLIENT_PORTAL_API = /^\/api\/(?:client-auth|espace-client)(?:\/|$)/
const CLIENT_PORTAL_CACHE_CONTROL = "no-store, private"

/**
 * Case variants of the old WordPress pages (§7.6). The old site served them with
 * 200 and a lowercase self-canonical, so they must 301 to the new equivalent.
 * They are handled here, not in `next.config.ts`, because Next's redirect
 * sources match case-insensitively: a `/CONTACT` source would also match the
 * canonical `/contact` and self-redirect. Exact, case-sensitive matching.
 */
const CASE_VARIANTS: Readonly<Record<string, string>> = {
  "/Company": "/a-propos",
  "/Company/": "/a-propos",
  "/SERVICES": "/domaines-activite",
  "/SERVICES/": "/domaines-activite",
  "/PROJECTS": "/realisations",
  "/PROJECTS/": "/realisations",
  "/CONTACT": "/contact",
  "/CONTACT/": "/contact",
}

/**
 * Old WordPress query parameters (§7.5). `p=143` and `s` are handled first
 * because they keep value; any other use of these keys is a 410.
 */
const LEGACY_WP_QUERY_KEYS = [
  "p",
  "page_id",
  "cat",
  "author",
  "m",
  "attachment_id",
  "preview",
  "wc-ajax",
  "replytocom",
  "share",
  "customize_changeset_uuid",
] as const

/**
 * Paths that are permanently gone (§7.3), matched on the slash-normalised form.
 * Exact-equivalents are 301s in `next.config.ts`; this list is only what has no
 * replacement and must never come back.
 */
const GONE_PATH_PATTERNS: readonly RegExp[] = [
  // Demo posts and date archives (§7.3): any path under a four-digit year.
  /^\/(?:19|20)\d{2}(?:\/.*)?$/,
  // Portfolio CPT records — `/project` and `/project/` are 301s to /realisations.
  /^\/project\/[^/]+$/,
  // Member CPT, taxonomies, author.
  /^\/member(?:\/.*)?$/,
  /^\/category(?:\/.*)?$/,
  /^\/tag(?:\/.*)?$/,
  /^\/author(?:\/.*)?$/,
  // Feeds and comments feeds (no RSS at launch).
  /^\/feed(?:\/.*)?$/,
  /^\/comments\/feed(?:\/.*)?$/,
  // WooCommerce surface (no e-commerce).
  /^\/shop(?:\/.*)?$/,
  /^\/cart$/,
  /^\/my-account$/,
  /^\/checkout$/,
  /^\/product(?:\/.*)?$/,
  /^\/product-category(?:\/.*)?$/,
  // Demo assets, sitemap stylesheet and the default filler page.
  /^\/wp-content(?:\/.*)?$/,
  /^\/wp-includes(?:\/.*)?$/,
  /^\/sitemaps\.xsl$/,
  // Old WordPress sitemap files (spec §"SEO, metadata and redirects"): retired
  // with 410, never redirected to the new `/sitemap.xml`.
  /^\/sitemaps\.xml$/,
  /^\/sitemap_index\.xml$/,
  /^\/wp-sitemap\.xml$/,
  /^\/page-sitemap1\.xml$/,
  /^\/post-sitemap1\.xml$/,
  /^\/category-sitemap1\.xml$/,
  /^\/sample-page$/,
  // Pagination at the root and old search routes.
  /^\/page\/\d+$/,
  /^\/search(?:\/.*)?$/,
]

/**
 * Attach the baseline security header set to every response this pipeline
 * produces, then the staging noindex directive.
 *
 * The staging directive is additive (#107 acceptance criterion): it is set
 * after the security headers and never replaces one. Production public
 * responses stay free of `X-Robots-Tag`; the 410 builder keeps its own
 * `noindex`.
 */
function withBaselineHeaders(
  response: NextResponse,
  staging: boolean,
  nonce: string
): NextResponse {
  const inspection = inspectRuntimeConfig()
  const hsts = inspection.ok
    ? inspection.config.hsts
    : { maxAge: 300, includeSubDomains: false }
  applyDocumentSecurityHeaders(
    response.headers,
    `max-age=${hsts.maxAge}${hsts.includeSubDomains ? "; includeSubDomains" : ""}`
  )
  applyReportOnlyContentSecurityPolicy(response.headers, nonce)
  if (staging) response.headers.set("X-Robots-Tag", STAGING_ROBOTS_TAG)
  return response
}

/**
 * One nonce per request, unpredictable and unguessable (122 bits from the
 * CSPRNG). Base64 of a random UUID is the encoding the Next 16 CSP guide
 * documents, and `'nonce-…'` sources accept it.
 */
function createNonce(): string {
  return Buffer.from(crypto.randomUUID()).toString("base64")
}

/**
 * The incoming request headers plus `x-nonce`. Only responses that render a
 * document can use it; redirects and the static 410 body have no render.
 */
function requestHeadersWithNonce(
  request: NextRequest,
  nonce: string
): Headers {
  const headers = new Headers(request.headers)
  headers.set(CSP_NONCE_REQUEST_HEADER, nonce)
  return headers
}

/** Permanent redirect to a site path, keeping no query. */
function permanentRedirect(request: NextRequest, path: string): NextResponse {
  return NextResponse.redirect(new URL(path, request.url), 301)
}

/**
 * The 410 document: permanent retirement. Minimal, French, branded with the
 * ink/paper tokens, one home link, no canonical, noindex, never cached.
 */
function goneResponse(staging: boolean): NextResponse {
  const body = `<!DOCTYPE html>
<html lang="fr">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">
    <title>Page retirée — HAY2010</title>
    <style>
      body { margin: 0; background: #111217; color: #F7F6F1; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
      main { max-width: 40rem; margin: 0 auto; padding: 20vh 1.5rem 0; }
      p { color: rgba(247, 246, 241, 0.72); line-height: 1.65; }
      a { color: #F7F6F1; text-underline-offset: 0.25em; }
    </style>
  </head>
  <body>
    <main>
      <h1>Page retirée</h1>
      <p>Cette adresse n’est plus disponible. Elle appartient à une ancienne version du site et ne sera pas rétablie.</p>
      <p><a href="/">Retour à l’accueil</a></p>
    </main>
  </body>
</html>
`
  return new NextResponse(body, {
    status: 410,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": staging ? "noindex, nofollow" : "noindex",
    },
  })
}

/**
 * May the Actualités rules-only decision redirect the legacy `/blog/` URL? The
 * Publication decision for the Actualités rubrique answers (ADR-0008): the
 * database-free proxy never reads publication state. Only a rules-only
 * `public` result may redirect; `not-public` and `state-required` keep the
 * retired URL at 410 (SEO §7.3/§8.6). A fixture scenario still supplies the
 * only test-only policy.
 */
function actualitesRoutePublic(): boolean {
  try {
    return (
      evaluatePublication({
        subject: rubriqueSubject("actualites"),
        policy: getRubriquePublicationPolicy(),
      }).status === "public"
    )
  } catch (error) {
    // A configuration error must not crash the proxy; the retired URL stays a
    // 410 and the page build fails closed elsewhere.
    if (error instanceof RuntimeConfigError) return false
    throw error
  }
}

/**
 * Route-gate resolution is best-effort in the proxy. A `RuntimeConfigError`
 * (an unrelated R2 or CMS variable) must not crash routing before the staging
 * header or the branded 404 response is applied; the page render itself still
 * fails closed on the same configuration.
 */
async function routeGate(pathname: string): Promise<RouteGate> {
  try {
    return await resolveRouteGate(pathname)
  } catch (error) {
    if (error instanceof RuntimeConfigError) return "unknown"
    throw error
  }
}

/**
 * The legacy query outcome of a request: `home` (301 to `/`, query dropped),
 * `gone` (410) or `null` (not a legacy WP query).
 */
function legacyQueryOutcome(request: NextRequest): "home" | "gone" | null {
  const { searchParams } = request.nextUrl
  const path = normalisePathname(request.nextUrl.pathname)

  // Old home shortlink: keep the value, land on the homepage.
  if (path === "/" && searchParams.get("p") === "143") return "home"
  // Old search: the homepage keeps the value, other paths are dead search URLs.
  if (searchParams.has("s")) return path === "/" ? "home" : "gone"
  // Any other legacy WP query parameter is old routing that will not return.
  if (LEGACY_WP_QUERY_KEYS.some((key) => searchParams.has(key))) return "gone"
  return null
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  // The non-throwing reader: a misconfigured deployment keeps its staging
  // protection and never turns this surface into an HTTP 500.
  const inspection = inspectRuntimeConfig()
  const staging = inspection.isStaging
  const clientPortalEnabled = inspection.clientPortal.enabled
  const pathname = request.nextUrl.pathname
  const nonce = createNonce()

  // Espace client APIs (/api/client-auth/*, /api/espace-client/*): fail closed
  // to 404 with no cookie when disabled; never cache or index when enabled.
  if (CLIENT_PORTAL_API.test(pathname)) {
    if (!clientPortalEnabled) {
      const response = new NextResponse(JSON.stringify({ error: "Not found" }), {
        status: 404,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": CLIENT_PORTAL_CACHE_CONTROL,
          "X-Robots-Tag": STAGING_ROBOTS_TAG,
        },
      })
      return withBaselineHeaders(response, staging, nonce)
    }
    const response = withBaselineHeaders(
      NextResponse.next({
        request: { headers: requestHeadersWithNonce(request, nonce) },
      }),
      staging,
      nonce
    )
    response.headers.set("Cache-Control", CLIENT_PORTAL_CACHE_CONTROL)
    response.headers.set("X-Robots-Tag", STAGING_ROBOTS_TAG)
    return response
  }

  // Espace client pages (/espace-client, /espace-client/*): rewrite to the
  // real 404 document with no cookie when disabled; mark private/noindex when
  // enabled.
  if (CLIENT_PORTAL_PAGE.test(pathname)) {
    if (!clientPortalEnabled) {
      const url = request.nextUrl.clone()
      url.pathname = "/_not-found"
      url.search = ""
      const response = withBaselineHeaders(
        NextResponse.rewrite(url, {
          request: { headers: requestHeadersWithNonce(request, nonce) },
        }),
        staging,
        nonce
      )
      response.headers.set("Cache-Control", CLIENT_PORTAL_CACHE_CONTROL)
      response.headers.set("X-Robots-Tag", STAGING_ROBOTS_TAG)
      return response
    }
    if (pathname !== "/" && pathname.endsWith("/")) {
      const target = `${normalisePathname(pathname)}${request.nextUrl.search}`
      const response = withBaselineHeaders(
        NextResponse.redirect(new URL(target, request.url), 308),
        staging,
        nonce
      )
      response.headers.set("Cache-Control", CLIENT_PORTAL_CACHE_CONTROL)
      response.headers.set("X-Robots-Tag", STAGING_ROBOTS_TAG)
      return response
    }
    const response = withBaselineHeaders(
      NextResponse.next({
        request: { headers: requestHeadersWithNonce(request, nonce) },
      }),
      staging,
      nonce
    )
    response.headers.set("Cache-Control", CLIENT_PORTAL_CACHE_CONTROL)
    response.headers.set("X-Robots-Tag", STAGING_ROBOTS_TAG)
    return response
  }

  // Never intercept the developer surfaces: /admin (Payload), /api (health)
  // and /preview keep their own behaviour and status codes.
  if (DEVELOPER_SURFACE.test(pathname)) {
    return withBaselineHeaders(
      NextResponse.next({
        request: { headers: requestHeadersWithNonce(request, nonce) },
      }),
      staging,
      nonce
    )
  }

  // Case variants of old pages (§7.6), before any generic normalisation.
  const caseTarget = CASE_VARIANTS[pathname]
  if (caseTarget)
    return withBaselineHeaders(
      permanentRedirect(request, caseTarget),
      staging,
      nonce
    )

  // Legacy WordPress query cleanup (§7.5). A redirect cannot drop the incoming
  // query string in `next.config.ts`, so these 301s live here.
  const query = legacyQueryOutcome(request)
  if (query === "home")
    return withBaselineHeaders(permanentRedirect(request, "/"), staging, nonce)
  if (query === "gone")
    return withBaselineHeaders(goneResponse(staging), staging, nonce)

  // `/blog/` and children: 410 until Actualités is live, then 301 (§7.3).
  const path = normalisePathname(pathname)
  if (path === "/blog" || path.startsWith("/blog/")) {
    if (actualitesRoutePublic())
      return withBaselineHeaders(
        permanentRedirect(request, "/actualites"),
        staging,
        nonce
      )
    return withBaselineHeaders(goneResponse(staging), staging, nonce)
  }

  // Legacy 410 map (§7.3). Checked before normalisation so `/blog/` is a single
  // direct 410 rather than a 308 hop.
  if (GONE_PATH_PATTERNS.some((pattern) => pattern.test(path))) {
    return withBaselineHeaders(goneResponse(staging), staging, nonce)
  }

  // Generic trailing-slash normalisation (§2.3, §7.7): Next's automatic 308 is
  // disabled so the explicit legacy slash sources answer 301 directly; every
  // other trailing-slash request is normalised here, permanently, query kept.
  if (pathname !== "/" && pathname.endsWith("/")) {
    // Build the absolute string, not a cloned NextURL: its cached slash flag
    // would re-add the trailing slash when the Location header is formatted.
    const target = `${normalisePathname(pathname)}${request.nextUrl.search}`
    return withBaselineHeaders(
      NextResponse.redirect(new URL(target, request.url), 308),
      staging,
      nonce
    )
  }

  // Publication gate: closed routes serve the branded 404 document with a 404
  // status. Unknown routes are left to the router/global-not-found.
  if ((await routeGate(pathname)) === "closed") {
    const url = request.nextUrl.clone()
    url.pathname = "/_not-found"
    url.search = ""
    return withBaselineHeaders(
      NextResponse.rewrite(url, {
        request: { headers: requestHeadersWithNonce(request, nonce) },
      }),
      staging,
      nonce
    )
  }

  return withBaselineHeaders(
    NextResponse.next({
      request: { headers: requestHeadersWithNonce(request, nonce) },
    }),
    staging,
    nonce
  )
}

/**
 * Run on documents and API responses; skip the immutable build output. A robots
 * header on a hashed CSS/JS chunk would buy nothing and would put the proxy on
 * the critical path of every asset. Those two families receive the applicable
 * security subset from `next.config.ts` `headers()` instead (#107).
 */
export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
}
