/**
 * Code-owned content map — the Payload side of the literal contract between the
 * CMS schema and the frontend trames (ticket #30).
 *
 * This module is deliberately dependency-free (no import of the content seam,
 * the fixture corpus or the frontend) so `payload.config.ts` can be loaded by
 * the Payload CLI (`migrate`, `seed`, `generate:types`) without pulling the app
 * graph in. The rubrique metadata it needs (keys, titles, nav labels, admin
 * labels, routes, tiers) is imported from the one pure registry,
 * `lib/site/rubrique-registry.ts`; this file derives from it and never mirrors
 * it. `tests/architecture.test.ts` asserts that the registry stays the single
 * definition (and that no literal copy creeps back here), so drift is a red
 * gate test rather than a silent divergence.
 *
 * What lives here:
 * - which rubrique is stored in which global (the page-trame mapping);
 * - the French admin labels and tier snapshot, derived from the registries;
 * - the Domaine route key re-export and its path helper.
 *
 * The publication rules, blocker codes and admin-facing messages live in the
 * pure Publication decision (`lib/content/publication-decision.ts`, ADR-0008).
 * This file keeps identity and structure only: it carries no gate map, gate
 * note, reason copy or admin-panel compatibility view.
 *
 * Everything in this file is a decision, not content: the owner cannot edit it
 * from the admin because it is not part of the Payload schema at all.
 */
import type { RubriqueKey, Tier } from "../content/types"
import { DOMAINE_KEYS } from "../site/domaine-registry"
import { RUBRIQUE_REGISTRY } from "../site/rubrique-registry"

/** Payload global slug that stores one page trame (content model §5.1). */
export type PageGlobalSlug =
  | "homepage"
  | "entreprise"
  | "metiers"
  | "realisations"
  | "contact"
  | "carrieres"
  | "actualites"

/** French admin labels for the code-owned rubrique keys (registry §Navigation). */
export const RUBRIQUE_LABELS: Readonly<Record<RubriqueKey, string>> =
  Object.fromEntries(
    RUBRIQUE_REGISTRY.map((rubrique) => [rubrique.key, rubrique.adminLabel])
  ) as Record<RubriqueKey, string>

/** Registry/tier snapshot, derived from the one registry (never a mirror). */
export const RUBRIQUE_TIERS: Readonly<Record<RubriqueKey, Tier>> =
  Object.fromEntries(
    RUBRIQUE_REGISTRY.map((rubrique) => [rubrique.key, rubrique.tier])
  ) as Record<RubriqueKey, Tier>

/**
 * Rubrique → global that stores its copy. The legal utility pages are absent on
 * purpose: their approved copy and identity block are code-owned (`lib/legal/`),
 * so they have no CMS document (content model §3, #28). The P2/P3 rubriques have
 * no page document either; the Publication decision's code-owned tier condition
 * keeps them closed whatever a record says (the Actualités listing trame is its
 * own `actualites` global).
 */
export const PAGE_GLOBALS: Readonly<Partial<Record<RubriqueKey, PageGlobalSlug>>> = {
  accueil: "homepage",
  "a-propos": "entreprise",
  "domaines-activite": "metiers",
  realisations: "realisations",
  contact: "contact",
  carrieres: "carrieres",
}

/** Utility pages whose content is code-owned (never CMS-readable/editable). */
export const LEGAL_PAGE_KEYS: readonly RubriqueKey[] = [
  "mentions-legales",
  "politique-de-confidentialite",
]

/** Canonical route of one domaine d'activité (code-owned route pattern). */
export function domainPath(slug: string): string {
  return `/domaines-activite/${slug}`
}

/**
 * The five domain records the schema accepts (code-owned, developer-only
 * slug). Identity and structure live in the pure Domaine registry; this is a
 * re-export so the schema and the admin keep their historical import.
 */
export { DOMAINE_KEYS as DOMAIN_KEYS }
