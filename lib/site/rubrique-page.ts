/**
 * Rubrique page — the one call that yields a complete page for a rubrique.
 *
 * Before this module, every P1 route walked the same sequence by hand: gate,
 * document read, copy check, SEO resolution, structured data. Some routes
 * copied the same guard verbatim, some threw on a missing document and two
 * called `notFound()`. A page file now declares only its rubrique key; this
 * module owns the decisions that must not depend on a page author's discipline:
 *
 * 1. the existing render-side gate (`lib/site/gates.ts`) runs first, so a
 *    closed rubrique interrupts before anything is read for rendering;
 * 2. a published rubrique without a document answers `notFound()` rather than
 *    throwing (the sitemap already omits such a route);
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
import { cache } from "react"

import { getContentSource } from "@/lib/content"
import type { PageDocument, RubriqueKey } from "@/lib/content/types"
import {
  resolvePageSeo,
  getPageSeoDefault,
  TITLE_PHRASE_MAX,
  type PageSeo,
} from "@/lib/seo"
import { requirePublishedRubrique } from "@/lib/site/gates"
import { getRubrique } from "@/lib/site/rubriques"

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
 * The page document for a rubrique key, or `null` when none exists.
 *
 * `cache()` memoizes this read for one React render pass only: the page body
 * and the metadata pass share a single seam read. It is not a cross-request
 * cache — outside a render pass the read goes straight through, and a new
 * render pass starts with an empty memo.
 */
const getPageDocument = cache(async function getPageDocument(
  key: RubriqueKey
): Promise<PageDocument | null> {
  const source = await getContentSource()
  return source.getPage(key)
})

/**
 * Obtain a published rubrique page, or interrupt. The gate runs before the
 * document is read; a complete page or an interruption, never a nullable one.
 */
export async function getPublishedRubriquePage(
  key: RubriqueKey,
  options: RubriquePageOptions = {}
): Promise<RubriquePage> {
  await requirePublishedRubrique(key)

  const document = await getPageDocument(key)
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
