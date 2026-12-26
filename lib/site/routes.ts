/**
 * Pure route constants shared by the site modules and the database-free route
 * gate (#208). No React, Next, content-seam or Payload import: the proxy and
 * `lib/site/route-gate.ts` must stay rules-only and database-free.
 */

/** Route prefix of the Domaine d'activité child pages (code-owned). */
export const DOMAINES_ROUTE = "/domaines-activite"

/** Route prefix of the Réalisation fiche pages (code-owned). */
export const REALISATIONS_ROUTE = "/realisations"
