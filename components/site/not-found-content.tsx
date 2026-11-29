import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import { getPublishedNavigation } from "@/lib/site/rubriques"
import { NOT_FOUND_MESSAGE, NOT_FOUND_TITLE } from "@/lib/site/site"

/**
 * The 404 body — one implementation for the two places that can render it:
 *
 * - `app/global-not-found.tsx`: unmatched URLs and closed gates (the proxy
 *   rewrites a closed route to `/_not-found`), rendered as its own document
 *   because the app has no root `app/layout.tsx`;
 * - `app/(frontend)/not-found.tsx`: a page or route segment that calls
 *   `notFound()` at render time (the CMS gate from #29, `generateStaticParams`
 *   misses), rendered inside the normal site layout.
 *
 * Links come from the published set through the content seam, so a gated
 * rubrique can never appear on the 404 page.
 *
 * The way-back links use the shared Button `link` shape (#67, audit F12) —
 * rendered as elements of Next's `Link`, never a `<button>` — with a 44 px hit
 * target, the brand's 1.4-stroke arrow and the press/hover response every
 * button on the site already has. The document itself takes the same fluid
 * shell and type roles as the legal pages (`max-w-page`, `px-gutter`,
 * `py-section`, `text-*`), so the 404 reads as a page of the site rather than a
 * bare error screen.
 */
export async function NotFoundContent() {
  const navigation = await getPublishedNavigation()

  return (
    <section className="mx-auto max-w-page px-gutter py-section">
      <p className="text-label text-copper uppercase">Erreur 404</p>
      <h1 className="mbs-4 text-title text-ink">{NOT_FOUND_TITLE}</h1>
      <p className="mbs-6 max-w-[52ch] text-copy text-body">
        {NOT_FOUND_MESSAGE}
      </p>

      <nav aria-label="Retour aux rubriques" className="mbs-12">
        <p className="text-label text-copper uppercase">Rubriques</p>
        <ul className="mbs-5 flex flex-wrap gap-x-2 gap-y-1">
          {navigation.map((item) => (
            <li key={item.key}>
              <Button
                render={<Link href={item.href} />}
                nativeButton={false}
                variant="link"
              >
                {item.label}
                <HugeiconsIcon
                  icon={ArrowRight02Icon}
                  strokeWidth={1.4}
                  data-icon="inline-end"
                  aria-hidden="true"
                />
              </Button>
            </li>
          ))}
        </ul>
      </nav>
    </section>
  )
}
