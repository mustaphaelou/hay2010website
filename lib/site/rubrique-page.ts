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
 * where they are. The optional `metadataTitle` on the document is inert here
 * (#42 wires the owner-title rule); until then the homepage keeps its document
 * title as the SEO phrase and every other route keeps its `PAGE_SEO` phrase, so
 * visitor-visible bytes are unchanged.
 */
import { notFound } from "next/navigation"

import type { PageDocument, RubriqueKey } from "@/lib/content/types"
import { resolvePageSeo, getPageSeoDefault, type PageSeo } from "@/lib/seo"
import { requirePublishedRubrique } from "@/lib/site/gates"
import { getPageDocument } from "@/lib/site/page-content"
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

  const seo = resolvePageSeo({
    path,
    // #42 replaces this with the metadata-title rule. Until then the homepage
    // keeps its document-title phrase; all other routes keep PAGE_SEO's phrase.
    phrase: path === "/" ? document.title : undefined,
    description,
  })

  return { page, seo }
}
