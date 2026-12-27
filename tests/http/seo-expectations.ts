/**
 * SEO expectations — the independent source of truth for ticket #32's crawler
 * surface.
 *
 * These values are transcribed from the decided documents, not imported from
 * the implementation: docs/seo/seo-metadata.md §2 (canonical origin/URL policy),
 * §3.2–§3.3 (title pattern and the launch title/description table, adapted to
 * the decided P1 routes `/a-propos` and `/domaines-activite`), §4 (Open Graph /
 * Twitter), §5 (structured data types) and §6 (robots, sitemap, 404/410).
 *
 * A route is in this map only when it is a decided P1 page *and* its metadata
 * is approved copy. The P2/P3 simulation scenarios open routes that have no
 * decided metadata yet (for example the gated domain documents opened by the
 * `p2` corpus); those routes are covered by the generic rules (unique title,
 * one canonical, no gated claim) but not by the P1 literals.
 */

/** Canonical production origin (SEO §2.1). */
export const CANONICAL_ORIGIN = "https://hay2010.ma"

/** Open Graph locale: fr_FR, never fr_MA (SEO §4.3). */
export const OG_LOCALE = "fr_FR"

/** The only structured-data types allowed on a P1 page (SEO §5.6). */
export type WebPageType = "WebPage" | "AboutPage" | "ContactPage" | "CollectionPage"

export interface PageSeoExpectation {
  /** The resolved `<title>`, brand suffix included exactly once. */
  readonly title: string
  /** The resolved meta description, 120–160 characters. */
  readonly description: string
  /** The schema.org WebPage subtype the page must declare (§5.4). */
  readonly webPageType: WebPageType
}

/**
 * Approved metadata for the launch routes, from SEO §3.3 adapted to the P1
 * routes (`/entreprise` → `/a-propos`, `/metiers` → `/domaines-activite`).
 *
 * `/carrieres` is intentionally absent: its description depends on the F-113
 * gate state and is supplied by `scenario.careers.description` instead.
 */
export const P1_PAGE_SEO: Readonly<Record<string, PageSeoExpectation>> = {
  "/": {
    title: "HAY2010 — Éclairage, énergie & électrotechnique",
    description:
      "HAY2010, entreprise d’éclairage, d’énergie et d’électrotechnique à Rabat. Plus de 10 ans d’expérience au service des infrastructures et du développement.",
    webPageType: "WebPage",
  },
  "/a-propos": {
    title: "Une expérience construite sur le terrain — HAY2010",
    description:
      "HAY2010, entreprise marocaine d’électricité, d’éclairage, d’énergie et d’équipements techniques. Plus de 10 ans d’expérience pour les projets publics et privés.",
    webPageType: "AboutPage",
  },
  "/domaines-activite": {
    title: "Électricité, éclairage et énergies renouvelables — HAY2010",
    description:
      "Les six expertises de HAY2010 : électricité & réseaux, éclairage, énergies renouvelables, fourniture, froid & climatisation et maintenance.",
    webPageType: "WebPage",
  },
  "/domaines-activite/eclairage": {
    title: "Éclairage — HAY2010",
    description:
      "HAY2010 met en œuvre des solutions d’éclairage public, urbain, architectural et sportif, des études photométriques à l’installation et à la maintenance.",
    webPageType: "WebPage",
  },
  "/domaines-activite/electricite-reseaux": {
    title: "Électricité & réseaux — HAY2010",
    description:
      "HAY2010 étudie et réalise les infrastructures électriques HTA/BT, les réseaux de distribution, les postes de transformation et les installations CFO/CFA.",
    webPageType: "WebPage",
  },
  "/domaines-activite/energies-renouvelables": {
    title: "Énergies renouvelables — HAY2010",
    description:
      "HAY2010 propose des installations photovoltaïques, des lampadaires et chauffe-eau solaires et des solutions d’efficacité énergétique adaptées au site.",
    webPageType: "WebPage",
  },
  "/domaines-activite/fourniture-integration-solutions-techniques": {
    title: "Fourniture & intégration de solutions techniques — HAY2010",
    description:
      "HAY2010 accompagne le choix et l’intégration d’équipements techniques : luminaires, matériel électrique, équipements solaires et conseil technique.",
    webPageType: "WebPage",
  },
  "/domaines-activite/froid-climatisation": {
    title: "Froid & climatisation — HAY2010",
    description:
      "HAY2010 intervient en climatisation tertiaire et industrielle et en froid commercial : étude, mise en œuvre, mise en service et suivi des installations.",
    webPageType: "WebPage",
  },
  "/domaines-activite/maintenance-renovation": {
    title: "Maintenance & rénovation — HAY2010",
    description:
      "HAY2010 assure la maintenance préventive et curative, la rénovation, la modernisation et la mise en conformité des installations électriques et techniques.",
    webPageType: "WebPage",
  },
  "/realisations": {
    title: "Réalisations et références — HAY2010",
    description:
      "Les réalisations de HAY2010 en électricité, éclairage et solutions énergétiques : des projets documentés, leur contexte et les interventions de l’entreprise.",
    webPageType: "CollectionPage",
  },
  "/contact": {
    title: "Contact à Rabat — HAY2010",
    description:
      "Contactez HAY2010 à Rabat : électricité, éclairage, énergies renouvelables, froid & climatisation et maintenance. Écrivez-nous par e-mail.",
    webPageType: "ContactPage",
  },
  "/mentions-legales": {
    title: "Mentions légales — HAY2010",
    description:
      "Mentions légales de SOCIETE HAY 2010 (SARL, RC 87305, ICE 001459327000056) : éditeur, propriété intellectuelle, données personnelles et cookies.",
    webPageType: "WebPage",
  },
  "/politique-de-confidentialite": {
    title: "Politique de confidentialité — HAY2010",
    description:
      "Politique de confidentialité de SOCIETE HAY 2010 : données traitées, finalités, durées de conservation, droits et cookies. Comment exercer vos droits.",
    webPageType: "WebPage",
  },
}

/** Approved Carrières metadata title (SEO §3.3, one brand suffix). */
export const CAREERS_TITLE = "Carrières et offres d’emploi — HAY2010"

/** 404 document metadata: French title, no description, no canonical (§3.3/§6.3). */
export const NOT_FOUND_TITLE = "Page introuvable — HAY2010"

/**
 * Gated claims/values that may never appear in the metadata of a published P1
 * page (facts register §2–§3, SEO §3.4/§8). Each entry is a regular expression
 * matched case-insensitively against the title, description, Open Graph,
 * Twitter and JSON-LD text of the P1 route set.
 */
export const GATED_METADATA_PATTERNS: readonly RegExp[] = [
  /agrément/i,
  /ONEE/,
  /certifi/i,
  /entreprise agréée/i,
  /depuis (?:2004|2011)/i,
  /créée? en 2004/i,
  /plus de 20 ans/i,
  /\bleader\b/i,
  /n°\s*1\b/i,
  /partenaire officiel/i,
  /RC\s*517/i,
  /6\s*000\s*000/,
  /4\s*700\s*000/,
  /500\s*000/,
  /IF\s*6580342/,
  /HTA-BT0/i,
  /\+212/,
  /05\s*37\s*281\s*111/,
  /téléphone/i,
  /ste\.hay2010@gmail\.com/i,
  /recrutement@/i,
  /CNDP\s*n°/i,
]

/** Accepted sitemap pathnames for one scenario (helper: route → expected path). */
export function sitemapPathOf(route: string): string {
  return route === "/" ? "" : route
}

/** PNG ceil(width/height) can be read from IHDR: bytes 16–23. */
export function pngDimensions(buffer: Uint8Array): { width: number; height: number } {
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength)
  return { width: view.getUint32(16), height: view.getUint32(20) }
}
