/**
 * Structured data — one JSON-LD `@graph` per page, exactly the decided entity
 * set (docs/seo/seo-metadata.md §5):
 *
 * - `Organization` on every page, built only from facts-register §2 fields
 *   (name, legal name, URL, public mailbox, registered seat, RC/ICE identifiers,
 *   the four approved services). Deliberately absent: `logo` (ownership open),
 *   `telephone` (gated), `sameAs` (no confirmed account), `foundingDate`,
 *   `areaServed`, reviews, prices and every other unsupported property (§5.7).
 * - `WebSite` on the homepage only (§5.3), no `SearchAction` (no site search).
 * - `WebPage` on every page, with the accurate subtype (§5.4): `AboutPage` for
 *   `/a-propos`, `ContactPage` for `/contact`, `CollectionPage` for
 *   `/realisations`, `WebPage` elsewhere.
 *
 * Not at launch: `LocalBusiness`/`Electrician`, `JobPosting`, `BreadcrumbList`,
 * `Review`/`AggregateRating`, `Service`, `FAQPage`, `Person`, `sameAs`, `logo`,
 * `telephone`. The HTTP suite asserts the whitelist and the gated-property
 * denylist; do not add a node without a decided document.
 */
import { getSite, type SiteIdentity } from "./site"
import type { PageSeo } from "./metadata"

/** One JSON-LD node; widely typed because the nodes differ per @type. */
export type JsonLdNode = Record<string, unknown>

export interface JsonLdGraph {
  readonly "@context": "https://schema.org"
  readonly "@graph": readonly JsonLdNode[]
}

/** The Organization node: facts-register-cleared identity only (§5.2). */
function organizationNode(
  site: SiteIdentity,
  organizationId: string
): JsonLdNode {
  return {
    "@type": "Organization",
    "@id": organizationId,
    name: site.name,
    alternateName: [site.alternateName],
    legalName: site.legalName,
    url: site.url,
    email: site.email,
    description: site.description,
    address: {
      "@type": "PostalAddress",
      streetAddress: "Local N° 21, Hay El Manzeh, Hay Er-Riad",
      addressLocality: "Rabat",
      addressCountry: "MA",
    },
    identifier: [
      { "@type": "PropertyValue", name: "RC", value: "87305" },
      { "@type": "PropertyValue", name: "ICE", value: "001459327000056" },
    ],
    knowsAbout: [
      "Électricité & réseaux",
      "Éclairage",
      "Énergies renouvelables",
      "Fourniture & intégration de solutions techniques",
      "Froid & climatisation",
      "Maintenance & rénovation",
    ],
  }
}

/** The WebSite node: homepage only, no site search (§5.3). */
function websiteNode(
  site: SiteIdentity,
  websiteId: string,
  organizationId: string
): JsonLdNode {
  return {
    "@type": "WebSite",
    "@id": websiteId,
    url: site.url,
    name: site.name,
    alternateName: [site.alternateName],
    inLanguage: site.language,
    publisher: { "@id": organizationId },
  }
}

/** The WebPage node of the page being served (§5.4). */
function webPageNode(
  seo: PageSeo,
  site: SiteIdentity,
  organizationId: string
): JsonLdNode {
  return {
    "@type": seo.webPageType,
    "@id": `${seo.canonical}#webpage`,
    url: seo.canonical,
    name: seo.title,
    // A URL value, not a cross-page @id: WebSite exists on the homepage only.
    isPartOf: site.url,
    about: { "@id": organizationId },
    inLanguage: site.language,
  }
}

/**
 * The single `@graph` of one page: Organization, then WebSite on the homepage,
 * then WebPage. One native script per page avoids duplicate entity nodes.
 */
export function buildPageGraph(seo: PageSeo): JsonLdGraph {
  const site = getSite()
  // Stable @ids of the single Organization and WebSite entities (§5.2/§5.3).
  const organizationId = `${site.url}/#organization`
  const websiteId = `${site.url}/#website`

  return {
    "@context": "https://schema.org",
    "@graph": [
      organizationNode(site, organizationId),
      ...(seo.path === "/"
        ? [websiteNode(site, websiteId, organizationId)]
        : []),
      webPageNode(seo, site, organizationId),
    ],
  }
}
