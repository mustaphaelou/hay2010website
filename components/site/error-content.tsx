"use client"

import Link from "next/link"

import { Button } from "@/components/ui/button"
import { ERROR_MESSAGE, ERROR_TITLE } from "@/lib/site/site"

/**
 * The 500 body shared by both error boundaries (#110):
 *
 * - `app/(frontend)/error.tsx` renders it inside the normal site layout when a
 *   page or nested segment fails at render time;
 * - `app/global-error.tsx` renders it as its own document when a root layout
 *   itself fails (the app has no `app/layout.tsx`).
 *
 * The component receives a recovery callback, never the error. The error's
 * message, stack, digest and request data must not reach a document: a server
 * error can contain a cookie, a query string, an email address or a token. The
 * copy is code-owned French interface text, so a CMS failure cannot also remove
 * the page that explains it.
 *
 * `<title>` and the `noindex` robots directive are React document metadata: a
 * client boundary cannot export `metadata`.
 */
export function ErrorContent({ retry }: { readonly retry: () => void }) {
  return (
    <>
      <title>{`${ERROR_TITLE} — HAY2010`}</title>
      <meta name="robots" content="noindex, nofollow" />

      <section className="mx-auto flex max-w-page flex-col items-center px-gutter py-section text-center">
        <p className="text-label text-subtle">Erreur 500</p>
        <h1 className="mbs-4 max-w-[22ch] text-display text-balance text-ink">
          {ERROR_TITLE}
        </h1>
        <p className="mbs-4 max-w-[52ch] text-lead text-body">
          {ERROR_MESSAGE}
        </p>

        <div className="mbs-10 flex w-full max-w-[28rem] flex-col items-stretch gap-3 sm:w-auto sm:max-w-none sm:flex-row sm:items-center sm:justify-center sm:gap-4">
          <Button
            type="button"
            onClick={retry}
            className="min-h-12 w-full sm:w-auto sm:min-w-52"
          >
            Réessayer
          </Button>
          <Button
            render={<Link href="/" />}
            nativeButton={false}
            variant="secondary"
            className="min-h-12 w-full sm:w-auto sm:min-w-52"
          >
            Retour à l’accueil
          </Button>
        </div>
      </section>
    </>
  )
}
