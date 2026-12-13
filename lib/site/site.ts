/**
 * Shared 404 shell constants — code-owned, never CMS-editable.
 *
 * The canonical origin and the whole crawler policy moved to `lib/seo` in #32;
 * this module keeps only the 404 interface copy the 404 document renders.
 */

/** The 404 page's heading (French interface copy, not a company claim). */
export const NOT_FOUND_TITLE = "Page introuvable"

/** The 404 page's explanatory line (French interface copy). */
export const NOT_FOUND_MESSAGE =
  "La page demandée n’existe pas ou n’est plus disponible."

/**
 * The 500 page's heading (French interface copy, #110). Code-owned so a CMS or
 * runtime failure can never replace the error page with content that is itself
 * unavailable — or with a framework default that carries internals.
 */
export const ERROR_TITLE = "Une erreur est survenue"

/** The 500 page's explanatory line (French interface copy, #110). */
export const ERROR_MESSAGE =
  "Le site n’a pas pu afficher cette page. Réessayez dans un instant ou revenez à l’accueil."
