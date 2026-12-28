/**
 * Pure route constants and path helpers shared by the site modules, the
 * request proxy and the database-free route gate (#208). No React, Next,
 * content-seam or Payload import: the proxy and `lib/site/route-gate.ts` must
 * stay rules-only and database-free.
 */

/** Route prefix of the Domaine d'activité child pages (code-owned). */
export const DOMAINES_ROUTE = "/domaines-activite"

/** Route prefix of the Réalisation fiche pages (code-owned). */
export const REALISATIONS_ROUTE = "/realisations"

/** Reduce a pathname to the canonical no-trailing-slash form used by the maps. */
export function normalisePathname(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith("/")) {
    return pathname.replace(/\/+$/, "")
  }
  return pathname
}
