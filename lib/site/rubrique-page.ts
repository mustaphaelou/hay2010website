/**
 * Rubrique page — the one call that yields a complete page for a rubrique.
 *
 * Before this module, every P1 route walked the same sequence by hand: gate,
 * document read, copy check, SEO resolution, structured data. Some routes
 * copied the same guard verbatim, some threw on a missing document and two
 * called `notFound()`. A page file now declares only its rubrique key; this
 * module owns the decisions that must not depend on a page author's discipline:
 *
 * 1. the state-aware Publication decision runs first (via
 *    `getRubriquePublicationView`, one call per render pass): a not-public
 *    rubrique — including one whose required page document is missing —
 *    answers `notFound()` before any document is handed to a renderer;
 * 2. the decision's required-page-document condition is the sitemap's too, so
 *    a published rubrique without a document is omitted from both places;
 * 3. the title is guaranteed non-empty and narrowed in the returned page;
 * 4. the description is resolved from the explicit override, the page document
 *    or the route's code-owned approved default — and a missing one fails the
 *    build instead of letting the SEO module emit a shared generated sentence;
 * 5. the SEO record is resolved once and returned beside the page document.
 *
 * This is a site-layer composition: the gate, content seam and SEO module stay
 * where they are. The optional `metadataTitle` on the document is the owner's
 * admin title: when present it becomes the SEO phrase on every route. Without
 * it the Accueil rubrique (addressed by its key) keeps its document-heading
 * phrase (brand first via the SEO resolver) and the other five keep their
 * `PAGE_SEO` phrase, so a page with no metadata title is served byte-for-byte
 * as before.
 */
import { notFound } from "next/navigation"

import type { PageDocument, RubriqueKey } from "@/lib/content/types"
import {
  resolvePageSeo,
  getPageSeoDefault,
  TITLE_PHRASE_MAX,
  type PageSeo,
} from "@/lib/seo"
import { getRubrique, getRubriquePublicationView } from "@/lib/site/rubriques"

/** A rubrique page: the document with a usable title, plus its resolved SEO. */
export interface RubriquePage {
  readonly page: PageDocument & { readonly title: string }
  readonly seo: PageSeo
}

/** Route-owned overrides. `description` wins over the page document. */
export interface RubriquePageOptions {
  readonly description?: string
}

function fail(key: RubriqueKey, detail: string): never {
  throw new Error(
    `The « ${key} » rubrique page cannot render: ${detail} ` +
      "(docs/seo/seo-metadata.md §3)."
  )
}

/**
 * Obtain a public rubrique page, or interrupt. The Publication decision (with
 * the Published revision and the required-page-document state facts) is the
 * only gate; a public result hands back the document it proved exists, so a
 * complete page or an interruption, never a nullable one.
 */
export async function getPublishedRubriquePage(
  key: RubriqueKey,
  options: RubriquePageOptions = {}
): Promise<RubriquePage> {
  const { decision, page: document } = await getRubriquePublicationView(key)
  if (decision.status !== "public") notFound()
  if (!document) notFound()

  if (!document.title?.trim()) {
    fail(key, "the document has no usable title")
  }
  const page: PageDocument & { readonly title: string } = {
    ...document,
    title: document.title,
  }

  const path = getRubrique(key).href
  const approvedDescription = getPageSeoDefault(path)?.description
  // Blank strings count as absent at every step: the head must carry either
  // decided copy or the route's approved default, never a generated sentence.
  const description =
    options.description?.trim() ||
    document.description?.trim() ||
    approvedDescription
  if (!description) {
    fail(key, "neither the document nor the route has a usable description")
  }

  // The owner's metadata title wins when it carries text; blank counts as
  // absent. Without one, Accueil keeps its document-heading phrase (the
  // resolver makes it brand-first) and the other five keep PAGE_SEO's phrase.
  // The admin field caps the phrase at TITLE_PHRASE_MAX so the brand affix
  // still fits the hard 65-character title bound; a stored value written before
  // that cap (or imported directly) is capped here so it cannot 500 the page.
  // In-range titles and every no-title path keep their exact previous bytes.
  const ownerTitle = document.metadataTitle?.trim()
  const metadataTitle =
    ownerTitle && ownerTitle.length > TITLE_PHRASE_MAX
      ? ownerTitle.slice(0, TITLE_PHRASE_MAX)
      : ownerTitle
  const phrase =
    metadataTitle || (key === "accueil" ? document.title : undefined)

  const seo = resolvePageSeo({ path, phrase, description })

  return { page, seo }
}
