/**
 * Gate enforcement — the only place routing decides that a page is closed.
 *
 * Two layers, on purpose (see docs/build/content-seam.md §"Gate semantics"):
 *
 * 1. `proxy.ts` runs `resolveRouteGate()` before rendering and rewrites a
 *    closed route to the branded 404 with a 404 status. This is the layer a
 *    visitor observes: a real, server-rendered 404 page, not a redirect and
 *    not an empty shell.
 * 2. `requirePublishedRubrique()` / `requirePublishedDomain()` are the single
 *    render-side gate definitions. A rubrique page obtains its page through
 *    `getPublishedRubriquePage()` (`lib/site/rubrique-page.ts`), which calls
 *    this gate first; other gated page files call their guard as the first
 *    line. If a closed route ever reaches rendering (proxy bypassed, static
 *    rendering, a future transport), the page interrupts with `notFound()`
 *    instead of rendering hollow content.
 *
 * Later page tickets MUST obtain a rubrique page through the module (or call
 * `requirePublishedDomain()` for a domain page) before rendering anything —
 * that is the render half of the contract. When a ticket adds a new gated
 * dynamic route family, it also extends `resolveRouteGate` so the 404 page
 * stays server-rendered.
 */
import { notFound } from "next/navigation"

import type { CaseStudyDocument } from "@/lib/content/types"
import { getPublishState, getRubrique, type RubriqueEntry } from "@/lib/site/rubriques"
import { getPublishedDomain } from "@/lib/site/domaines"
import { getPublishedCaseStudy } from "@/lib/site/projects"
import type { DomainDocument } from "@/lib/content/types"

/**
 * Render-side gate for a rubrique page. Rubrique pages call it through
 * `getPublishedRubriquePage()`, which runs it before reading the document:
 *
 * ```ts
 * await requirePublishedRubrique("a-propos")
 * ```
 *
 * Page files outside that module (the legal pages) call it directly first.
 */
export async function requirePublishedRubrique(key: RubriqueEntry["key"]): Promise<RubriqueEntry> {
  const state = await getPublishState(key)
  if (!state.published) notFound()
  return getRubrique(key)
}

/** Render-side gate (and document lookup) for a domain page. */
export async function requirePublishedDomain(slug: string): Promise<DomainDocument> {
  const domain = await getPublishedDomain(slug)
  if (!domain) notFound()
  return domain
}

/**
 * Render-side gate for the named-case-study family `/realisations/{slug}`.
 *
 * The family opens on the first published project (realisations strategy §7.5,
 * re-baselined 2026-11-28); the seam read is the only authority, and the proxy
 * closes the family while the corpus is empty (`resolveRouteGate`). This guard
 * covers a rendering that bypasses the proxy, exactly like the rubrique/domain
 * guards, and returns the record the page renders.
 */
export async function requirePublishedCaseStudy(
  slug: string
): Promise<CaseStudyDocument> {
  const project = await getPublishedCaseStudy(slug)
  if (!project) notFound()
  return project
}
