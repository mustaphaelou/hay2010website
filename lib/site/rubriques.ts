/**
 * The rubrique registry's seam half — the Publication decision over the one
 * code-owned registry (`lib/site/rubrique-registry.ts`).
 *
 * The registry itself stays pure structure (key, title, label, route, tier);
 * the publication policy, its conditions and its blocker messages live in the
 * pure module `lib/content/publication-decision.ts` (ADR-0008). This file reads
 * the state facts and the page document from the content source, asks that
 * module for the decision, and exposes the public derivations every surface
 * uses (navigation, footer, 404 links, sitemap, metadata inputs).
 *
 * Rendering code must never read `RUBRIQUES` directly to build a menu: use the
 * public derivations below or `requirePublishedRubrique` from
 * `lib/site/gates.ts`. Every surface asks the same decision — no surface
 * applies a second gate.
 */
import { cache } from "react"

import { getContentSource, getRubriquePublicationPolicy } from "@/lib/content"
import {
  evaluatePublication,
  rubriqueSubject,
  type PublicationDecision,
  type PublicationStateSnapshot,
  type RubriqueSubject,
} from "@/lib/content/publication-decision"
import type { PageDocument, RubriqueKey } from "@/lib/content/types"
import {
  RUBRIQUE_REGISTRY,
  type RubriqueEntry,
} from "@/lib/site/rubrique-registry"

export type {
  RubriqueEntry,
  RubriqueKind,
} from "@/lib/site/rubrique-registry"

/**
 * The registry, re-exported under its historical name. It is a reference to the
 * single definition in `lib/site/rubrique-registry.ts`, never a copy.
 */
export const RUBRIQUES = RUBRIQUE_REGISTRY

/** Flat link shape handed to the client navigation and the footer. */
export interface NavigationItem {
  readonly key: RubriqueKey
  readonly label: string
  readonly href: string
}

/** Registry lookup by key; throws on a programming error (unknown key). */
export function getRubrique(key: RubriqueKey): RubriqueEntry {
  const rubrique = RUBRIQUES.find((entry) => entry.key === key)
  if (!rubrique) throw new Error(`Unknown rubrique key "${key}".`)
  return rubrique
}

/** The semantic subject of a rubrique key; the route layer maps URLs to this. */
export function rubriquePublicationSubject(key: RubriqueKey): RubriqueSubject {
  return rubriqueSubject(key)
}

/**
 * What the state-aware page guard receives for one rubrique: the Publication
 * decision and the page document the snapshot's presence fact came from.
 */
export interface RubriquePublicationView {
  readonly decision: PublicationDecision
  readonly page: PageDocument | null
}

/**
 * The state-aware Publication decision for one rubrique.
 *
 * The content source supplies the state facts (`getPublishState`: a Published
 * revision exists; `getPage`: the required page document exists) and the page
 * document. The active policy is the production policy, or the fixture
 * adapter's test-only scenario policy. The pure module evaluates both; this
 * function never builds a verdict. A state read error propagates.
 *
 * Cached for one React render pass only: the gate, `getPublishedRubriques`,
 * metadata and the page share one read per key. Nothing survives into another
 * request/render pass; outside a render pass the read goes straight through.
 */
export const getRubriquePublicationView = cache(
  async function getRubriquePublicationView(
    key: RubriqueKey
  ): Promise<RubriquePublicationView> {
    const source = await getContentSource()
    const [publishState, page] = await Promise.all([
      source.getPublishState(key),
      source.getPage(key),
    ])
    const state: PublicationStateSnapshot = {
      hasPublishedRevision: publishState.published,
      hasRequiredPageDocument: page !== null,
    }
    return {
      decision: evaluatePublication({
        subject: rubriqueSubject(key),
        policy: getRubriquePublicationPolicy(),
        state,
      }),
      page,
    }
  }
)

/** The state-aware Publication decision for one rubrique (no document payload). */
export async function getRubriqueDecision(
  key: RubriqueKey
): Promise<PublicationDecision> {
  return (await getRubriquePublicationView(key)).decision
}

/**
 * Rubriques the Publication decision returns public (code-owned rule, the
 * Published revision and the required page document all met), in registry
 * (CDC) order.
 *
 * This is the one public set every surface derives from: desktop row, drawer,
 * footer, 404 links, internal links, sitemap and metadata inputs. The
 * render-pass memo lets them share one decision loop; it never spans requests.
 */
export const getPublishedRubriques = cache(async function getPublishedRubriques(): Promise<
  RubriqueEntry[]
> {
  const decisions = await Promise.all(
    RUBRIQUES.map(async (rubrique) => ({
      rubrique,
      decision: await getRubriqueDecision(rubrique.key),
    }))
  )
  return decisions
    .filter(({ decision }) => decision.status === "public")
    .map(({ rubrique }) => rubrique)
})

/** Published rubriques that belong in the desktop row / drawer navigation. */
export async function getPublishedNavigation(): Promise<NavigationItem[]> {
  return (await getPublishedRubriques())
    .filter((rubrique) => rubrique.kind === "rubrique")
    .map((rubrique) => ({ key: rubrique.key, label: rubrique.navLabel, href: rubrique.href }))
}

/** Published utility pages (footer and drawer bottom links). */
export async function getPublishedUtilities(): Promise<NavigationItem[]> {
  return (await getPublishedRubriques())
    .filter((rubrique) => rubrique.kind === "utility")
    .map((rubrique) => ({ key: rubrique.key, label: rubrique.navLabel, href: rubrique.href }))
}
