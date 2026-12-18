/**
 * URL → semantic subject mapping for the Publication decision (route layer
 * only), and the rules-only gate the database-free proxy asks.
 *
 * For a rubrique or a Réalisation this module never reads publication state:
 * it maps the pathname to a semantic subject (a registry key or a fiche slug,
 * never a URL), gets the active policy — the fixed production policy, or the
 * fixture adapter's test-only scenario policy — and asks the pure decision
 * rules-only.
 *
 * - `closed`   the rules alone prove the subject not public → the proxy serves
 *              the branded 404 document;
 * - `deferred` the decision is `state-required` (or public by rules alone) →
 *              the proxy passes to the state-aware render guard, which asks
 *              the same module with the state snapshot;
 * - `unknown`  not a known subject → the router's own 404 (or a guarded page).
 *
 * Domaines d'activité keep their pre-migration branch here (#167), and the
 * job/actualité family is still #169. Rubriques, Pages utilitaires and
 * Réalisations go through the one decision.
 *
 * No `next/navigation` import: the proxy bundle stays minimal.
 */
import {
  getContentProviderName,
  getRealisationPublicationPolicy,
  getRubriquePublicationPolicy,
} from "@/lib/content"
import {
  evaluatePublication,
  realisationSubject,
  rubriqueSubject,
} from "@/lib/content/publication-decision"
import {
  DOMAIN_KEYS,
  domainGateOpen,
} from "@/lib/payload/content-map"
import { getPublishedDomain, DOMAINES_ROUTE } from "@/lib/site/domaines"
import { REALISATIONS_ROUTE } from "@/lib/site/projects"
import { normalisePathname } from "@/lib/site/paths"
import { RUBRIQUES } from "@/lib/site/rubriques"

/** Result of the rules-only gate resolution for one pathname. */
export type RouteGate = "closed" | "deferred" | "unknown"

function isDomainChild(pathname: string): boolean {
  return (
    pathname.startsWith(`${DOMAINES_ROUTE}/`) &&
    !pathname.slice(DOMAINES_ROUTE.length + 1).includes("/")
  )
}

function domainSlugFromPath(pathname: string): string {
  return pathname.slice(DOMAINES_ROUTE.length + 1)
}

/** One-level child of a route, e.g. `/realisations/{slug}` but not a deeper path. */
function isChildOf(pathname: string, route: string): boolean {
  return (
    pathname.startsWith(`${route}/`) &&
    !pathname.slice(route.length + 1).includes("/")
  )
}

/**
 * Resolve the rules-only route gate for a pathname.
 *
 * - exact rubrique route → its semantic subject → the Publication decision
 *   with the active policy and NO state: `not-public` is a code-owned closure
 *   (`closed`), everything else is deferred to the render guard;
 * - `/domaines-activite/{slug}` → pre-migration domain branch (#167);
 * - `/realisations/{slug}` → Réalisation subject → the Publication decision
 *   with the active policy and NO state: a scenario-policy closure (fixture)
 *   is `closed`, the production policy answers `state-required` and defers
 *   to the state-aware fiche guard;
 * - anything else → `unknown` (the router's own 404).
 */
export async function resolveRouteGate(pathname: string): Promise<RouteGate> {
  const path = normalisePathname(pathname)

  // Rubriques and Pages utilitaires: URL → semantic subject, then the
  // rules-only evaluation. The state-aware guard asks the same decision later.
  const rubrique = RUBRIQUES.find((entry) => entry.href === path)
  if (rubrique) {
    const decision = evaluatePublication({
      subject: rubriqueSubject(rubrique.key),
      policy: getRubriquePublicationPolicy(),
    })
    return decision.status === "not-public" ? "closed" : "deferred"
  }

  // Réalisations: URL → semantic slug subject, then the rules-only decision.
  // The state-aware fiche guard asks the same module with the state snapshot.
  if (isChildOf(path, REALISATIONS_ROUTE)) {
    const slug = path.slice(REALISATIONS_ROUTE.length + 1)
    let subject: ReturnType<typeof realisationSubject>
    try {
      subject = realisationSubject(slug)
    } catch {
      return "unknown"
    }
    const decision = evaluatePublication({
      subject,
      policy: getRealisationPublicationPolicy(),
    })
    return decision.status === "not-public" ? "closed" : "deferred"
  }

  /**
   * Pre-migration CMS branches for the other families: the code-owned gates
   * still resolve without a query (they are literals in
   * `lib/payload/content-map.ts`), while the CMS publish state is deferred to
   * the render guard. This branch is replaced by #167.
   */
  if (getContentProviderName() === "cms") {
    if (isDomainChild(path)) {
      const slug = domainSlugFromPath(path)
      // Unknown or code-gated domain slugs are closed at the code level
      // (the five slugs are a code-owned enum, content-map.ts).
      const known = DOMAIN_KEYS.some((domain) => domain.slug === slug)
      return known && domainGateOpen(slug) ? "deferred" : "closed"
    }

    return "unknown"
  }

  if (isDomainChild(path)) {
    const domain = await getPublishedDomain(domainSlugFromPath(path))
    return domain ? "deferred" : "closed"
  }

  return "unknown"
}
