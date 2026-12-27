/**
 * Launch metadata defaults, code-owned — one row per P1 route.
 *
 * Source of truth: docs/seo/seo-metadata.md §3.2 (title pattern), §3.3 (launch
 * title and description table, adapted to the decided P1 routes: `/entreprise`
 * → `/a-propos`, `/metiers` → `/domaines-activite`). The phrase never carries
 * the brand suffix; the title pattern appends `— HAY2010` exactly once.
 *
 * Ownership (SEO §3.1): these defaults are developer-owned, never CMS-editable.
 * A page's content model may supply the description (the page document's
 * `description`), and #30 may add optional `seo.title`/`seo.description`
 * overrides on the page model; both are validated by `resolvePageSeo`, and an
 * empty or invalid override falls back to these defaults rather than shipping
 * an empty head.
 *
 * The legal-page values move here from `lib/legal/metadata.ts` (#28's temporary
 * home, absorbed by #32 per the content-seam contract). The `/contact` and
 * `/politique-de-confidentialite` descriptions are the staging-safe variants
 * (§3.3): the mailboxes are owner-approved but a mailbox send/receive test is a
 * public-launch gate, so no `contact@`/`donnees@` address is published in
 * metadata yet.
 */
export interface PageSeoDefault {
  /** Keyword-led page phrase, without the `— HAY2010` brand suffix. */
  readonly phrase: string
  /** Approved 120–160 character description. */
  readonly description: string
  /** schema.org WebPage subtype (§5.4). */
  readonly webPageType: WebPageType
}

/** The schema.org WebPage subtypes a P1 page may declare (SEO §5.4). */
export type WebPageType = "WebPage" | "AboutPage" | "ContactPage" | "CollectionPage"

/** The P1 launch routes: title phrase, description and WebPage subtype. */
export const PAGE_SEO: Readonly<Record<string, PageSeoDefault>> = {
  "/": {
    phrase: "Éclairage, énergie & électrotechnique",
    description:
      "HAY2010, entreprise d’éclairage, d’énergie et d’électrotechnique à Rabat. Plus de 10 ans d’expérience au service des infrastructures et du développement.",
    webPageType: "WebPage",
  },
  "/a-propos": {
    phrase: "Une expérience construite sur le terrain",
    description:
      "HAY2010, entreprise marocaine d’électricité, d’éclairage, d’énergie et d’équipements techniques. Plus de 10 ans d’expérience pour les projets publics et privés.",
    webPageType: "AboutPage",
  },
  "/domaines-activite": {
    phrase: "Électricité, éclairage et énergies renouvelables",
    description:
      "Les six expertises de HAY2010 : électricité & réseaux, éclairage, énergies renouvelables, fourniture, froid & climatisation et maintenance.",
    webPageType: "WebPage",
  },
  "/realisations": {
    phrase: "Réalisations et références",
    description:
      "Les réalisations de HAY2010 en électricité, éclairage et solutions énergétiques : des projets documentés, leur contexte et les interventions de l’entreprise.",
    webPageType: "CollectionPage",
  },
  "/contact": {
    phrase: "Contact à Rabat",
    description:
      "Contactez HAY2010 à Rabat : électricité, éclairage, énergies renouvelables, froid & climatisation et maintenance. Écrivez-nous par e-mail.",
    webPageType: "ContactPage",
  },
  "/carrieres": {
    phrase: "Carrières et offres d’emploi",
    description:
      "Découvrez les offres d’emploi de HAY2010, entreprise d’électricité, d’éclairage et d’énergies renouvelables à Rabat, et comment nous contacter.",
    webPageType: "WebPage",
  },
  "/mentions-legales": {
    phrase: "Mentions légales",
    description:
      "Mentions légales de SOCIETE HAY 2010 (SARL, RC 87305, ICE 001459327000056)\u00a0: éditeur, propriété intellectuelle, données personnelles et cookies.",
    webPageType: "WebPage",
  },
  "/politique-de-confidentialite": {
    phrase: "Politique de confidentialité",
    description:
      "Politique de confidentialité de SOCIETE HAY 2010\u00a0: données traitées, finalités, durées de conservation, droits et cookies. Comment exercer vos droits.",
    webPageType: "WebPage",
  },
}

/** The code-owned default for a route, or `undefined` for a content-only route. */
export function getPageSeoDefault(path: string): PageSeoDefault | undefined {
  return PAGE_SEO[path]
}
