/**
 * The site origin and the code-owned identity of the crawler surface — the
 * single source every metadata, JSON-LD, sitemap and robots builder reads.
 *
 * Decision: docs/seo/seo-metadata.md §2.1/§2.4/§4.1. The canonical origin is
 * the apex `https://hay2010.ma`, HTTPS and without a trailing slash. The host
 * redirects (`http`/`www` → apex) are Cloudflare edge rules, not app routes.
 *
 * `NEXT_PUBLIC_SERVER_URL` is validated and normalised once, by
 * `lib/runtime-config.ts`: every export here is a getter backed by that module,
 * never an import-time freeze of the environment. The documented fallback for
 * every environment that does not set it — local development and unconfigured
 * previews — is the production apex: a share card or canonical must never say
 * `localhost`. Setting the variable to `https://staging.hay2010.ma` on the
 * staging build makes its canonicals self-referencing (staging stays noindex;
 * SEO §6.5). A malformed value fails closed in the Runtime Config validation
 * rather than emitting a broken absolute URL.
 */
import { readRuntimeConfig } from "@/lib/runtime-config"

/** The code-owned brand name, independent of the deployment origin. */
export const SITE_NAME = "HAY2010"

/** Identity that never varies by deployment. */
const SITE_IDENTITY = {
  name: SITE_NAME,
  alternateName: "HAY 2010",
  legalName: "SOCIETE HAY 2010",
  email: "contact@hay2010.ma",
  /** Open Graph locale `fr_FR`, not `fr_MA` (§4.3). */
  locale: "fr_FR",
  language: "fr",
  /** Approved positioning line (facts register §2.2; SEO §5.2 description). */
  description:
    "HAY2010, entreprise marocaine d’électricité, d’éclairage, d’énergie et d’équipements techniques. Plus de 10 ans d’expérience pour les projets publics et privés.",
  /** The one typographic 1200×630 card; no badge or photo until rights (§4.1). */
  ogImage: {
    width: 1200,
    height: 630,
    type: "image/png",
    alt: "HAY2010 — éclairage, énergie & électrotechnique",
  },
} as const

/** Code-owned site identity used by every crawler-facing surface. */
export type SiteIdentity = Readonly<typeof SITE_IDENTITY> & {
  readonly url: string
  readonly ogImage: Readonly<(typeof SITE_IDENTITY)["ogImage"]> & {
    readonly url: string
  }
}

/**
 * Canonical origin, e.g. `https://hay2010.ma` (no trailing slash), read at
 * call time from the validated runtime configuration.
 */
export function getSiteOrigin(): string {
  return readRuntimeConfig().serverUrl
}

/** `metadataBase` value: the canonical origin as a `URL` (§2.4). */
export function getSiteUrl(): URL {
  return new URL(getSiteOrigin())
}

/** Code-owned site identity with the deployment's canonical origin applied. */
export function getSite(): SiteIdentity {
  const origin = getSiteOrigin()
  return {
    ...SITE_IDENTITY,
    url: origin,
    ogImage: {
      ...SITE_IDENTITY.ogImage,
      url: `${origin}/og/hay2010-default.png`,
    },
  }
}

/** Normalise a route to its canonical path: leading slash, no trailing slash. */
export function canonicalPath(path: string): string {
  if (!path || path === "/") return "/"
  const withLeadingSlash = path.startsWith("/") ? path : `/${path}`
  return withLeadingSlash.replace(/\/+$/, "")
}

/**
 * Absolute canonical URL for a route: apex origin, no trailing slash, no query.
 * The homepage is the origin itself (never `https://hay2010.ma/`).
 */
export function absoluteUrl(path: string): string {
  const canonical = canonicalPath(path)
  const origin = getSiteOrigin()
  return canonical === "/" ? origin : `${origin}${canonical}`
}
