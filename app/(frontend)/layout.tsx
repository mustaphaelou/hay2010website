import type { Metadata, Viewport } from "next"
import type { ReactNode } from "react"

import { SiteFooter } from "@/components/site/site-footer"
import { SiteHeader } from "@/components/site/site-header"
import { SkipLink } from "@/components/site/skip-link"
import { PAGE_SEO } from "@/lib/seo"
import { getSite, getSiteUrl } from "@/lib/seo/site"
import { inter } from "@/lib/site/fonts"
import { cn } from "@/lib/utils"

import "./globals.css"

/**
 * Every public page renders per request from the active runtime content source
 * (#79, #80), never from a build-time snapshot.
 *
 * `next build` must be hermetic: Coolify exposes runtime variables to the image
 * build, and `DATABASE_URL` only exists once containers start, so a build that
 * prerendered a content page would either crash or bake a fallback corpus into
 * the image. This segment config makes the whole `(frontend)` tree request-time
 * — a deploy serves live CMS content on the very first request, with no
 * revalidation step required. Route-level publication guards still run on every
 * request (docs/build/content-seam.md §5).
 */
export const dynamic = "force-dynamic"

/**
 * The site-wide crawler defaults (ticket #32; docs/seo/seo-metadata.md §2.4,
 * §3.2, §3.6, §4.2):
 *
 * - `metadataBase` is mandatory and code-owned: the canonical apex (or the
 *   staging origin via `NEXT_PUBLIC_SERVER_URL`), never localhost;
 * - `title.template` appends the single `— HAY2010` suffix; pages supply the
 *   keyword-led phrase only, and the homepage uses `title.absolute`;
 * - the default Open Graph/Twitter block is complete, because Next's metadata
 *   merge is shallow — each page's helper re-spreads the full object;
 * - `lang` is `fr` on the document below; `robots`, `formatDetection` and the
 *   viewport export are the decided baseline.
 *
 * - Icons are supplied by the root App Router metadata files
 *   (`app/favicon.ico`, `app/icon.svg`, `app/apple-icon.png`).
 */
const homepage = PAGE_SEO["/"]
const homepageTitle = `HAY2010 — ${homepage.phrase}`

/**
 * Read the origin per metadata resolution, not once at module import: the
 * Runtime Config module owns validation and normalisation, and the layout must
 * not freeze a different view of it.
 */
export function generateMetadata(): Metadata {
  const site = getSite()

  return {
    metadataBase: getSiteUrl(),
    title: {
      template: "%s — HAY2010",
      default: homepageTitle,
    },
    description: homepage.description,
    applicationName: site.name,
    referrer: "origin-when-cross-origin",
    formatDetection: { telephone: false, email: false, address: false },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
    openGraph: {
      type: "website",
      title: homepageTitle,
      description: homepage.description,
      url: site.url,
      siteName: site.name,
      locale: site.locale,
      images: [site.ogImage],
    },
    twitter: {
      card: "summary_large_image",
      title: homepageTitle,
      description: homepage.description,
      images: [site.ogImage],
    },
  }
}

/** Theme/viewport are the `viewport` export, not deprecated metadata fields. */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Light theme only in v1 (#4 §2.2); paper is the brand background.
  colorScheme: "light",
  themeColor: "#FFFFFF",
}

/**
 * French root layout of the site, inside the `(frontend)` route group.
 *
 * There is deliberately no `app/layout.tsx`: the embedded Payload admin (#29)
 * brings its own root layout in `app/(payload)/layout.tsx`, which is only legal
 * when no root layout exists at the app root. Each root group owns its
 * `<html lang="fr">` document — see docs/build/content-seam.md §"Layout".
 *
 * Pages are rendered per request (`dynamic = "force-dynamic"` above) from the
 * runtime content source: one build serves every deployment environment, and
 * the HTTP suite proves each gate scenario by starting that one build with a
 * different `CONTENT_SCENARIO` (see docs/build/verification.md). No runtime
 * flag weakens the render path, and no content is baked into the image.
 */

/**
 * One header, one main, one footer around every page. Header and footer render
 * here once, not per page; they derive their links from the published set.
 */
export default function FrontendLayout({
  children,
}: Readonly<{
  children: ReactNode
}>) {
  return (
    <html lang="fr" className={cn(inter.variable, "font-sans")}>
      <body className="relative flex min-h-svh flex-col bg-background text-foreground antialiased">
        <SkipLink />

        <SiteHeader />

        <main id="contenu" tabIndex={-1} className="flex-1">
          {children}
        </main>

        <SiteFooter />
      </body>
    </html>
  )
}
