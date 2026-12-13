"use client"

import Link from "next/link"

import { ErrorContent } from "@/components/site/error-content"
import { SiteLogo } from "@/components/site/site-logo"
import { SkipLink } from "@/components/site/skip-link"
import { poppins } from "@/lib/site/fonts"
import { cn } from "@/lib/utils"

import "@/app/(frontend)/globals.css"

/**
 * Root error boundary (#110) — the document that replaces either root layout
 * when a layout itself fails.
 *
 * The app has no `app/layout.tsx` (the embedded Payload admin owns
 * `app/(payload)/layout.tsx`, the site owns `app/(frontend)/layout.tsx`), so
 * this boundary must render the complete document: `<html lang="fr">`, global
 * styles, Poppins, a skip link and a static way home.
 *
 * It deliberately does not reuse `SiteHeader` or `SiteFooter`: both are async
 * server components that read the live published set through the CMS seam, and
 * this page must render when that read — or the layout that calls it — is what
 * failed. `SkipLink`, `SiteLogo` and the shared `ErrorContent` (which reuses the
 * `Button` primitive) are static and safe. The error object is not forwarded to
 * the UI, so no message, stack, digest or request data can be rendered.
 */
export default function GlobalError({ retry }: { readonly retry: () => void }) {
  return (
    <html lang="fr" className={cn(poppins.variable, "font-sans")}>
      <body className="flex min-h-svh flex-col bg-background text-foreground antialiased">
        <SkipLink />

        <header className="mx-auto flex w-full max-w-page items-center px-gutter py-6">
          <Link href="/" aria-label="HAY2010 — accueil">
            <SiteLogo />
          </Link>
        </header>

        <main id="contenu" tabIndex={-1} className="flex-1">
          <ErrorContent retry={retry} />
        </main>
      </body>
    </html>
  )
}
