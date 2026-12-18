/**
 * Domaine d'activité helpers — the domain children of `/domaines-activite`.
 *
 * Domains are content documents, not navigation entries (the flat row has no
 * dropdowns). Their five canonical slugs and CDC labels live in the pure
 * Domaine registry; the content source supplies state facts and documents
 * only, never a verdict. Every public surface goes through the one Publication
 * decision (`lib/content/publication-decision.ts`, ADR-0008): the code-owned
 * Domaine gate, the stored Published revision and the required page document.
 * No surface here applies a second gate.
 */
import { cache } from "react"

import { getContentSource, getDomainePublicationPolicy } from "@/lib/content"
import {
  domaineSubject,
  evaluatePublication,
  type PublicationDecision,
  type PublicationStateSnapshot,
} from "@/lib/content/publication-decision"
import type {
  CaseStudyDocument,
  DomainDocument,
  DomainSlug,
} from "@/lib/content/types"
import { resolvePageSeo, type PageSeo } from "@/lib/seo"
import { isDomaineSlug } from "@/lib/site/domaine-registry"
import {
  getPublishedCaseStudies,
  isOngoingCaseStudy,
} from "@/lib/site/projects"

/** Route prefix of the domain child pages (code-owned). */
export const DOMAINES_ROUTE = "/domaines-activite"

/** Canonical route of a domain page. */
export function getDomainPath(slug: DomainSlug): string {
  return `${DOMAINES_ROUTE}/${slug}`
}

/**
 * What the state-aware Domaine consumers receive: the Publication decision and
 * the document the snapshot's presence fact came from.
 */
export interface DomainePublicationView {
  readonly decision: PublicationDecision
  readonly domain: DomainDocument | null
}

/**
 * The state-aware Publication decision for one Domaine.
 *
 * The content source supplies the state facts (`getDomainPublishState`: a
 * Published revision exists; `getDomain`: the required page document exists)
 * and the document. The active policy is the production declaration — with its
 * code-owned Domaine gate — or the fixture adapter's test-only scenario policy.
 * The pure module evaluates both; this function never builds a verdict. A
 * state read error propagates. A slug outside the code-owned registry is not a
 * semantic subject and is rejected before any read (`getPublishedDomain`
 * answers `null` for it without calling this view).
 *
 * Cached for one React render pass only: the guard, metadata, the index list
 * and the related band share one read per slug.
 */
export const getDomainePublicationView = cache(
  async function getDomainePublicationView(
    slug: DomainSlug
  ): Promise<DomainePublicationView> {
    if (!isDomaineSlug(slug)) {
      throw new Error(`Unknown domaine slug "${slug}" is not a decision subject.`)
    }
    const source = await getContentSource()
    const [publishState, domain] = await Promise.all([
      source.getDomainPublishState(slug),
      source.getDomain(slug),
    ])
    const state: PublicationStateSnapshot = {
      hasPublishedRevision: publishState.published,
      hasRequiredPageDocument: domain !== null,
    }
    return {
      decision: evaluatePublication({
        subject: domaineSubject(slug),
        policy: getDomainePublicationPolicy(),
        state,
      }),
      domain,
    }
  }
)

/** The state-aware Publication decision for one Domaine (no document payload). */
export async function getDomaineDecision(
  slug: DomainSlug
): Promise<PublicationDecision> {
  return (await getDomainePublicationView(slug)).decision
}

/**
 * Domains the Publication decision returns public (code-owned gate, the
 * Published revision and the required page document all met), in the source's
 * CDC order. This is the one public list the index, homepage band, Réalisation
 * tabs/tags and sitemap derive from.
 */
export const getPublishedDomains = cache(
  async function getPublishedDomains(): Promise<readonly DomainDocument[]> {
    const source = await getContentSource()
    const candidates = await source.listPublishedDomains()
    const views = await Promise.all(
      candidates.map((candidate) => getDomainePublicationView(candidate.slug))
    )
    return views.flatMap((view) =>
      view.decision.status === "public" && view.domain !== null ? [view.domain] : []
    )
  }
)

/**
 * A published domain by slug, or `null` when the decision is not public.
 *
 * The code-owned slug validation runs BEFORE any content-source read: an
 * unknown slug is not a decision subject (and must never become a Postgres
 * enum query in CMS mode). A failed state read is not null: it propagates.
 */
export async function getPublishedDomain(
  slug: DomainSlug
): Promise<DomainDocument | null> {
  if (!isDomaineSlug(slug)) return null
  const view = await getDomainePublicationView(slug)
  return view.decision.status === "public" ? view.domain : null
}

/** Resolve a published domain document's metadata (no extra seam read). */
export function domainPageSeo(domain: DomainDocument): PageSeo {
  return resolvePageSeo({
    path: getDomainPath(domain.slug),
    phrase: domain.title,
    description: domain.description,
  })
}

/** Maximum number of related Réalisations a Domaine detail page shows. */
export const RELATED_REALISATIONS_LIMIT = 3

/**
 * The pure related-Réalisations selection (#156/#159).
 *
 * A related match is a published case study whose `domains` relation names
 * this Domaine. The seam's list order is the display order (featured first,
 * then newest); the band is capped at three. No match yields `[]`, and the
 * caller then omits the band — never an empty grid or a placeholder.
 *
 * The source is the public case-study set from the one Publication decision
 * (`getPublishedCaseStudies()`), completed Réalisations and ongoing Chantiers
 * en cours alike. Since #162 the related band selects completed Réalisations
 * only: an en-cours record is never proof of a Réalisation and never displaces
 * one. This selection is not a gate: it filters the already-public set.
 */
export function selectRelatedCaseStudies(
  projects: readonly CaseStudyDocument[],
  slug: DomainSlug,
  limit: number = RELATED_REALISATIONS_LIMIT
): readonly CaseStudyDocument[] {
  return projects
    .filter(
      (project) =>
        !isOngoingCaseStudy(project) &&
        (project.domains?.includes(slug) ?? false)
    )
    .slice(0, Math.max(0, limit))
}

/**
 * Published completed Réalisations of one public Domaine, at most three, in
 * seam order. The same Publication decision decides whether the Domaine is
 * public; a non-public or unknown Domaine selects nothing, so the related band
 * can never render from a hidden Domaine.
 */
export async function getRelatedCaseStudies(
  slug: DomainSlug,
  limit: number = RELATED_REALISATIONS_LIMIT
): Promise<readonly CaseStudyDocument[]> {
  if (!isDomaineSlug(slug)) return []
  const view = await getDomainePublicationView(slug)
  if (view.decision.status !== "public") return []
  return selectRelatedCaseStudies(await getPublishedCaseStudies(), slug, limit)
}
