import { RowList } from "@/components/site/row-list"
import { SectionBand } from "@/components/site/section-band"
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
 * Since ticket #161 the body opens with the shared SectionBand header band
 * (trame §4, ADR-0007, #156): "Erreur 404", the page claim and the explanatory
 * sentence as its one proof line. The recovery links that follow are the
 * shared RowList (#156) — one whole-row link per published rubrique, with the
 * brand's 1.4-stroke arrow — so the 404 keeps the way back it already had and
 * adds no illustration. The document itself takes the same fluid shell and
 * type roles as the legal pages (`max-w-page`, `px-gutter`, `py-section`,
 * `text-*`), so the 404 reads as a page of the site rather than a bare error
 * screen.
 */
export async function NotFoundContent() {
  const navigation = await getPublishedNavigation()

  return (
    <section
      aria-labelledby="not-found-title"
      className="mx-auto max-w-page px-gutter py-section"
    >
      {/* Trame §4 / ADR-0007 / #156: the band is the page's eyebrow, one
          claim and one proof line; the existing recovery links follow. */}
      <SectionBand
        id="not-found-title"
        level={1}
        size="display"
        eyebrow="Erreur 404"
        claim={NOT_FOUND_TITLE}
        proof={NOT_FOUND_MESSAGE}
      />

      <nav
        aria-label="Retour aux rubriques"
        className="mx-auto mbs-12 max-w-[44rem]"
      >
        <p className="text-label text-subtle">Rubriques</p>
        <RowList
          className="mbs-4"
          headingLevel={2}
          items={navigation.map((item) => ({
            href: item.href,
            title: item.label,
          }))}
        />
      </nav>
    </section>
  )
}
