/**
 * URL → semantic subject mapping for the Publication decision (route layer
 * only), and the rules-only gate the database-free proxy asks.
 *
 * For a rubrique this module never reads publication state: it maps the
 * pathname to the registry key (a semantic subject, never a URL), gets the
 * active policy — the fixed production policy, or the fixture adapter's
 * test-only scenario policy — and asks the pure decision rules-only.
 *
 * - `closed`   the rules alone prove the subject not public → the proxy serves
 *              the branded 404 document;
 * - `deferred` the decision is `state-required` (or public by rules alone) →
 *              the proxy passes to the state-aware render guard, which asks
 *              the same module with the state snapshot;
 * - `unknown`  not a known subject → the router's own 404 (or a guarded page).
 *
 * Domaines d'activité and Réalisations keep their pre-migration branches here
 * (#167/#168, then #169 for the job/actualité family). Only the Rubriques and
 * Pages utilitaires path goes through the decision in #166.
 *
 * No `next/navigation` import: the proxy bundle stays minimal.
 */
import {
  getContentProviderName,
  getRubriquePublicationPolicy,
} from "@/lib/content"
import {
  evaluatePublication,
  rubriqueSubject,
} from "@/lib/content/publication-decision"
import {
  DOMAIN_KEYS,
  domainGateOpen,
} from "@/lib/payload/content-map"
import { getPublishedDomain, DOMAINES_ROUTE } from "@/lib/site/domaines"
import { getPublishedCaseStudy, REALISATIONS_ROUTE } from "@/lib/site/projects"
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
 * - `/realisations/{slug}` → pre-migration case-study branch (#168);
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

  /**
   * Pre-migration CMS branches for the other families: the code-owned gates
   * still resolve without a query (they are literals in
   * `lib/payload/content-map.ts`), while the CMS publish state is deferred to
   * the render guard. These branches are replaced by #167/#168.
   */
  if (getContentProviderName() === "cms") {
    if (isDomainChild(path)) {
      const slug = domainSlugFromPath(path)
      // Unknown or code-gated domain slugs are closed at the code level
      // (the five slugs are a code-owned enum, content-map.ts).
      const known = DOMAIN_KEYS.some((domain) => domain.slug === slug)
      return known && domainGateOpen(slug) ? "deferred" : "closed"
    }

    if (isChildOf(path, REALISATIONS_ROUTE)) {
      // The CMS project read and its database-backed gate ship with the
      // import phase. Until then the family stays closed here.
      return "closed"
    }

    return "unknown"
  }

  if (isDomainChild(path)) {
    const domain = await getPublishedDomain(domainSlugFromPath(path))
    return domain ? "deferred" : "closed"
  }

  if (isChildOf(path, REALISATIONS_ROUTE)) {
    // The family opens on the first published project (pre-migration fixture
    // branch, #168).
    const slug = path.slice(REALISATIONS_ROUTE.length + 1)
    const project = await getPublishedCaseStudy(slug)
    return project === null ? "closed" : "deferred"
  }

  return "unknown"
}
