/**
 * The rubrique registry's seam half — the Publication decision over the one
 * code-owned registry (`lib/site/rubrique-registry.ts`).
 *
 * The registry itself stays pure structure (key, title, label, route, tier);
 * the publication policy, its conditions and its blocker messages live in the
 * pure module `lib/content/publication-decision.ts` (ADR-0008). This file
 * delegates every state-aware read to the deepened Publication reader seam
 * (`lib/content/publication-reading.ts`, #205), which owns snapshot assembly,
 * the decision, structural non-leakage and hidden-link filtering. It exposes
 * the public derivations every surface uses (navigation, footer, 404 links,
 * sitemap, metadata inputs).
 *
 * Rendering code must never read `RUBRIQUES` directly to build a menu: use the
 * public derivations below or `requirePublishedRubrique` from
 * `lib/site/gates.ts`. Every surface asks the same decision — no surface
 * applies a second gate.
 */
import { cache } from "react"

import {
  rubriqueSubject,
  type PublicationDecision,
  type RubriqueSubject,
} from "@/lib/content/publication-decision"
import { getPublicationReader } from "@/lib/content/publication-reading"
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
 * Delegates to the Publication reader seam: the reader supplies the state
 * facts, the active policy and the decision, and returns the page document
 * only when it is public. A not-public view carries the blockers and a null
 * page, never a raw document. A state read error propagates unchanged.
 *
 * Cached for one React render pass only: the gate, `getPublishedRubriques`,
 * metadata and the page share one read per key. Nothing survives into another
 * request/render pass; outside a render pass the read goes straight through.
 */
export const getRubriquePublicationView = cache(
  async function getRubriquePublicationView(
    key: RubriqueKey
  ): Promise<RubriquePublicationView> {
    const outcome = await getPublicationReader().read({
      family: "rubrique",
      key,
    })
    if (outcome.status === "public") {
      return { decision: { status: "public" }, page: outcome.document }
    }
    if (outcome.status === "not-public") {
      return {
        decision: { status: "not-public", blockers: outcome.blockers },
        page: null,
      }
    }
    throw new Error(
      `Unknown rubrique key "${String(key)}" has no publication snapshot.`
    )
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
 * reader lists every public rubrique in one snapshot pass (and filters their
 * documents); the registry order is re-applied here. The render-pass memo lets
 * surfaces share the pass; it never spans requests.
 */
export const getPublishedRubriques = cache(async function getPublishedRubriques(): Promise<
  RubriqueEntry[]
> {
  const documents = await getPublicationReader().list("rubrique")
  const publicKeys = new Set(documents.map((document) => document.key))
  return RUBRIQUES.filter((rubrique) => publicKeys.has(rubrique.key))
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
