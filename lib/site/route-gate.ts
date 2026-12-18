/**
 * URL → semantic subject mapping for the Publication decision (route layer
 * only), and the rules-only gate the database-free proxy asks.
 *
 * For a rubrique, a Domaine or a Réalisation this module never reads
 * publication state: it maps the pathname to the semantic subject (a registry
 * key or a slug, never a URL), gets the active policy — the fixed production
 * policy, or the fixture adapter's test-only scenario policy — and asks the
 * pure decision rules-only. An unknown Domaine slug is not a subject: the
 * route layer closes it to the same branded 404 without asking the decision.
 *
 * - `closed`   the rules alone prove the subject not public → the proxy serves
 *              the branded 404 document;
 * - `deferred` the decision is `state-required` (or public by rules alone) →
 *              the proxy passes to the state-aware render guard, which asks
 *              the same module with the state snapshot;
 * - `unknown`  not a known subject → the router's own 404 (or a guarded page).
 *
 * Rubriques and Pages utilitaires (#166), Domaines d'activité (#167) and
 * Réalisations (#168) go through the one decision.
 *
 * No `next/navigation` import: the proxy bundle stays minimal.
 */
import {
  getDomainePublicationPolicy,
  getRealisationPublicationPolicy,
  getRubriquePublicationPolicy,
} from "@/lib/content"
import {
  domaineSubject,
  evaluatePublication,
  realisationSubject,
  rubriqueSubject,
} from "@/lib/content/publication-decision"
import { DOMAINES_ROUTE } from "@/lib/site/domaines"
import { isDomaineSlug } from "@/lib/site/domaine-registry"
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
 * - `/domaines-activite/{slug}` → Domaine slug subject → the same rules-only
 *   evaluation (unknown slugs are not a subject and close to the same 404);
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

  // Domaines d'activité: URL → semantic Domaine slug → rules-only evaluation.
  if (isDomainChild(path)) {
    const slug = domainSlugFromPath(path)
    // The five slugs are a code-owned enum. An unknown slug is not a
    // semantic subject and never reaches the decision or a content read.
    if (!isDomaineSlug(slug)) return "closed"
    const decision = evaluatePublication({
      subject: domaineSubject(slug),
      policy: getDomainePublicationPolicy(),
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

  return "unknown"
}
