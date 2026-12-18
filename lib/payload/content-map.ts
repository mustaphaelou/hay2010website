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
 * - the code-owned tier gate and the reasons the admin shows for it;
 * - the code-owned domain gates (Solaire and distribution: never admin-openable);
 * - the labels of the gated families (case studies, actualités, careers mailbox);
 * - the French admin labels of the code-owned content keys.
 *
 * Everything in this file is a decision, not content: the owner cannot edit it
 * from the admin because it is not part of the Payload schema at all.
 */
import type { RubriqueKey, Tier } from "../content/types"
import { DOMAINE_GATE_REASONS } from "../content/publication-decision"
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
 * so they have no CMS document (content model §3, #28). The P2/P3 rubriques are
 * absent too: their whole model is gated, so there is nothing the admin can
 * open (a page that does not exist in the schema cannot be published).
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

/**
 * Code-owned domain gate. A record may exist and even be published in the CMS;
 * the Publication decision keeps it not public anyway (spec: "gates are
 * enforced by the schema and the adapter, not by memory"; content model §6
 * `solaireLive`, IA). Since #167 the policy and its admin-facing reasons live
 * in the pure publication-decision module; this Record is the temporary
 * admin-panel compatibility view derived from that one declaration (#170
 * retires it with the dashboard migration). No public path reads it for a
 * verdict.
 */
export const DOMAIN_GATES: Readonly<
  Record<string, { readonly open: boolean; readonly reason: string }>
> = Object.fromEntries(
  Object.entries(DOMAINE_GATE_REASONS).map(([slug, reason]) => [
    slug,
    { open: false, reason } as const,
  ])
)

/**
 * Gated rubriques — the tier gate is code-owned (content model §3/§6): P2 and
 * P3 pages are not part of the P1 publication surface and there is no CMS
 * document for them, so no admin action can open them. They are listed in the
 * admin with this reason so the owner sees *why* they are absent.
 */
export const GATED_RUBRIQUES: ReadonlyArray<{
  readonly key: RubriqueKey
  readonly tier: Tier
  readonly reason: string
}> = [
  {
    key: "moyens-et-competences",
    tier: "P2",
    reason:
      "Palier P2 — inventaire matériel, photographique et RH de l’owner requis (CDC §11).",
  },
  {
    key: "references-et-partenaires",
    tier: "P2",
    reason:
      "Palier P2 — autorisations clients, partenaires et certifications requises (CDC §11).",
  },
  {
    key: "actualites",
    tier: "P3",
    reason:
      "Palier P3 — au moins une actualité approuvée requise ; `actualitesLive` est false (code-owned).",
  },
]

// #166 moved the rubrique publication policy (tier rule, utility rule, stable
// blocker codes and admin-facing messages) to the pure Publication decision
// (`lib/content/publication-decision.ts`). GATED_RUBRIQUES above is the
// temporary admin-panel copy that #170 retires with the dashboard migration;
// no content source, guard or route reads it for a verdict any more.

/**
 * Gated families and switches the admin dashboard lists read-only. They are not
 * fields anywhere in the schema — code decisions (`lib/runtime-config.ts`,
 * forms) — so the owner sees their current state and the reason, and knows to
 * ask the developer. Conditioned elements (the ONEE agréments and the F-113
 * careers channel) are not listed here: the dashboard derives their state from
 * `lib/content/conditioned.ts` (ADR-0005).
 */
export interface CodeGateNote {
  readonly key: string
  readonly label: string
  readonly state: string
  readonly reason: string
}

export const CODE_GATE_NOTES: readonly CodeGateNote[] = [
  {
    key: "caseStudiesLive",
    label: "Fiches réalisations (/realisations/{slug})",
    state: "Fermé",
    reason:
      "Ouvre quand trois études de cas nommées et autorisées existent (stratégie réalisations §4). Décision code-owned.",
  },
  {
    key: "actualitesLive",
    label: "Rubrique Actualités (/actualites)",
    state: "Fermé",
    reason:
      "Palier P3 : le modèle de communiqués existe dans l’admin, la route et le lien de navigation restent fermés (code-owned).",
  },
  {
    key: "mapLive",
    label: "Carte et canaux de contact gated",
    state: "Fermé",
    reason:
      "Téléphone, horaires, carte et réseaux sociaux restent absents jusqu’à validation de l’owner et du registre des faits.",
  },
  {
    key: "formLive",
    label: "Formulaire de contact",
    state: "Fermé",
    reason:
      "Désactivé au lancement P1 (décision formulaires) ; le site est e-mail d’abord, sans stockage de message.",
  },
]
