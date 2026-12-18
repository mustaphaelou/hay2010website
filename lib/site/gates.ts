/**
 * Gate enforcement — the state-aware consumers of the one Publication
 * decision (ADR-0008, docs/build/content-seam.md §5).
 *
 * 1. `proxy.ts` maps a pathname to its semantic subject and asks the pure
 *    decision with the policy only (no state). A proven code-closed route is
 *    rewritten to the branded 404; a `state-required` route is passed to the
 *    render guard.
 * 2. `requirePublishedRubrique()` asks the same decision with the state
 *    snapshot read through the content seam. A rubrique page obtains its
 *    `{ page, seo }` through `getPublishedRubriquePage()`
 *    (`lib/site/rubrique-page.ts`), which runs that full decision; the legal
 *    pages call this guard as their first line. `requirePublishedDomain()`
 *    asks the same decision for a Domaine slug (#167), and the Réalisation
 *    fiche guard asks the same decision through `getPublishedCaseStudy()`
 *    (state facts: Published revision, required document, first-published
 *    family member).
 *
 * If a closed route ever reaches rendering (proxy bypassed, a future
 * transport), the guard interrupts with `notFound()` instead of rendering
 * hollow content. A failed state read is not a decision: it propagates and the
 * render answers 5xx.
 */
import { notFound } from "next/navigation"

import type { CaseStudyDocument } from "@/lib/content/types"
import { getRubrique, getRubriqueDecision, type RubriqueEntry } from "@/lib/site/rubriques"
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
  const decision = await getRubriqueDecision(key)
  if (decision.status !== "public") notFound()
  return getRubrique(key)
}

/**
 * Render-side gate (and document lookup) for a domain page: `getPublishedDomain`
 * asks the one Publication decision with the Domaine state snapshot, validates
 * the code-owned slug before any read and propagates read failures.
 */
export async function requirePublishedDomain(slug: string): Promise<DomainDocument> {
  const domain = await getPublishedDomain(slug)
  if (!domain) notFound()
  return domain
}

/**
 * Render-side gate for the named-case-study family `/realisations/{slug}`.
 *
 * The family opens on the first published project (realisations strategy §7.5,
 * re-baselined 2026-11-28). `getPublishedCaseStudy()` is the state-aware half
 * of the one Publication decision (ADR-0008): it asks the pure module with the
 * Published revision, required page document and published-family-member
 * facts, and returns a document only on a public decision. This guard covers a
 * rendering that bypasses the proxy, exactly like the rubrique/domain guards,
 * and returns the record the page renders.
 */
export async function requirePublishedCaseStudy(
  slug: string
): Promise<CaseStudyDocument> {
  const project = await getPublishedCaseStudy(slug)
  if (!project) notFound()
  return project
}
