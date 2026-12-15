import { describe, expect, it } from "vitest"
import type { HTMLElement } from "node-html-parser"

import {
  assertCanonicalDocument,
  assertNotFoundDocument,
  elementChildren,
  elementDeclarations,
  fetchPage,
  fetchSitemapPaths,
  fetchStylesheets,
  findAnalyticsSignals,
  findConsentBanners,
  findTrackingCookies,
  isFrench,
  mediaBlockBodies,
  resolveCssVars,
  textOf,
  type CanonicalDocument,
} from "./helpers"
import { GATED_CASE_STUDY_ROUTES, scenario } from "./scenarios"

/**
 * /realisations over HTTP — ticket #24 acceptance.
 *
 * The page is credentials-led: it states what is verifiable — the
 * `Références sur demande` fallback, the verified qualification position, what
 * a reference request covers, the permission rules that document a project,
 * the method and the contact CTA — instead of a portfolio the company cannot
 * evidence. The suite proves the negative side too: no project cards, no
 * filter/pagination surface, no client name, logo, quote, amount or project
 * photograph, no gated claim wording, and no named-case-study route/link while
 * the family is gated.
 *
 * Decision sources:
 * - docs/content/realisations-strategy.md §2 (page spec, copy, method,
 *   explicitly-not-on-page) and §4 (detail pages gated at three records);
 * - docs/spec/p1-website-build.md §"Réalisations" (three service rows,
 *   verified qualification position, no catalogue/grid/filters/detail route);
 * - docs/company/facts-register.md §2.2 (approved reference wording; ONEE
 *   wording only behind the certificate gate), §2.3 and §6 (permissions);
 * - docs/seo/seo-metadata.md §3.3 (title/description, gated variant) and §9
 *   (indexable, canonical, no ItemList/CreativeWork/Review until 3 projects).
 *
 * The suite is scenario-agnostic: /realisations is a published P1 rubrique in
 * every fixture state, and the service rows must follow the scenario's
 * published-domain set (a closed domain is absent from the page).
 */

const REALISATIONS = "/realisations"

/** A second member of the gated named-case-study family, never built. */
const UNKNOWN_CASE_STUDY = "/realisations/un-autre-projet"

/**
 * Fixed page metadata (docs/seo/seo-metadata.md §3.3, closed-claim variant):
 * the page is indexable at launch and must not carry gated wording.
 */
const TITLE = "Réalisations et références — HAY2010"
const DESCRIPTION =
  "Références de HAY2010 en éclairage public et électrification\u00a0: méthode de projet et références transmises sur demande. Plus de 10 ans d’expérience."

/** Approved reference wording (facts register §2.2, strategy §2.1). */
const REFERENCES_STATEMENT = "Références sur demande."
const REFERENCES_SENTENCE =
  "Nos références sont transmises sur demande, après accord des maîtres d’ouvrage."

/**
 * The reference CTA decided in strategy §2.1: the cleared mailbox with the
 * filtre subject, so the request lands in the right inbox thread.
 */
const REFERENCES_MAILTO =
  "mailto:contact@hay2010.ma?subject=Demande%20de%20r%C3%A9f%C3%A9rences"

/** Method block, verbatim from strategy §2.5. */
const METHOD_TITLE = "De l’étude à la réception"
const METHOD_STEPS = [
  [
    "Étude et dimensionnement",
    "Études techniques et photométriques, plans d’exécution.",
  ],
  [
    "Chiffrage et approvisionnement",
    "Chiffrage, achats et logistique du matériel.",
  ],
  [
    "Exécution et coordination",
    "Travaux, coordination de chantier et contrôle de conformité.",
  ],
  ["Réception et mise en service", "Essais, réception et mise en service."],
] as const

/** Section headings, in the order the strategy fixes for the page. */
const SECTION_HEADINGS = [
  "Ce que nous réalisons",
  "Nos qualifications",
  "Références",
  "Comment un projet est documenté",
  METHOD_TITLE,
  "Un projet d’éclairage public ou d’électrification ?",
] as const

/**
 * Gated claim wording that may never render while the certificate gate is
 * closed (facts register §2.2, §3; strategy §2.6; SEO §3.3).
 */
const GATED_CLAIM =
  /ONEE|agrément|agréée|certifi|homologu|qualification ONEE|MHVP|HTA-BT0/i

/** Client names, buyers and figures that the evidence check leaves gated. */
const GATED_REFERENCE_EVIDENCE =
  /Al Omrane|CHU Mohammed|Bank Al-Maghrib|AMEE|Aïn Taoujdate|Khemisset|Sania|Ribat Al Fath|187\s?607|78[,.]66|14 marchés|attributaire|admissible|non retenu|marché remporté|losing bid/i

/** Route/doc links that belong to the gated case-study family. */
const CASE_STUDY_HREF = /^\/realisations\/.+/

/** Fetch /realisations and assert the shared shell; returns the observable parts. */
async function fetchOpen(): Promise<CanonicalDocument> {
  const page = await fetchPage(REALISATIONS)
  expect(page.status, "/realisations is a published P1 rubrique").toBe(200)
  expect(page.headers.get("content-type") ?? "").toMatch(/text\/html/)
  return assertCanonicalDocument(page)
}

/** The `<section>` labelled by an h2 with this exact text. */
function sectionFor(main: HTMLElement, heading: string): HTMLElement {
  const match = main
    .querySelectorAll("h2")
    .find((candidate) => textOf(candidate) === heading)
  expect(match, `section « ${heading} » must render`).toBeDefined()
  const section = match?.closest("section") ?? null
  expect(
    section,
    `section « ${heading} » must be a <section> landmark`
  ).not.toBeNull()
  return section as HTMLElement
}

/** Anchors of a region, as raw href strings. */
function hrefsIn(region: HTMLElement): string[] {
  return region
    .querySelectorAll("a[href]")
    .map((anchor) => anchor.getAttribute("href") ?? "")
}

/** `class` tokens of an element, empty when it carries none. */
function tokensOf(element: HTMLElement): string[] {
  return (element.getAttribute("class") ?? "").split(/\s+/).filter(Boolean)
}

/**
 * Escape a utility class into the regular expression a compiled selector needs.
 *
 * Tailwind writes every character outside `[A-Za-z0-9_-]` as a CSS escape —
 * `md:text-base` is served as `.md\:text-base` — so the pattern must match a
 * literal backslash and then the character, regex-quoted in turn.
 */
function escapeClassToken(token: string): string {
  return [...token]
    .map((character) => {
      if (/[A-Za-z0-9_-]/.test(character)) return character
      const regexSafe = character.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&")
      return `\\\\${regexSafe}`
    })
    .join("")
}

/**
 * The declaration blocks of one utility class in the served stylesheet.
 *
 * A relatively simple lookup rather than a CSS parser: the production
 * stylesheet is minified, and a token is observable only through what it
 * compiles to. `state` reads a state selector (`:hover`, `:active`). The
 * returned declarations are the contract — font sizes, paddings, colours — not
 * the class name.
 */
function declarationsFor(css: string, token: string, state = ""): string[] {
  const pattern = new RegExp(
    `\\.${escapeClassToken(token)}${state}\\{([^{}]*)\\}`,
    "g"
  )
  return [...css.matchAll(pattern)].map((match) => match[1])
}

/** CSS custom properties of the served stylesheet, last declaration wins. */
function cssVariables(css: string): Map<string, string> {
  const variables = new Map<string, string>()
  for (const match of css.matchAll(/--([A-Za-z0-9-]+)\s*:\s*([^;}]+)/g)) {
    variables.set(`--${match[1]}`, match[2].trim())
  }
  return variables
}

/**
 * The lower bound of a font-size declaration in pixels, following `var()`
 * references and `clamp()` bounds. `null` when the value cannot be resolved —
 * which is itself a failure for body copy: the size is then not observable.
 */
function fontSizePx(
  value: string,
  variables: ReadonlyMap<string, string>
): number | null {
  const trimmed = value.trim()
  const variable = /^var\((--[\w-]+)(?:\s*,[^)]*)?\)$/.exec(trimmed)
  if (variable) {
    return fontSizePx(variables.get(variable[1]) ?? "", variables)
  }
  const lowerBound = /^clamp\(\s*([^,]+),/.exec(trimmed)
  if (lowerBound) return fontSizePx(lowerBound[1], variables)
  const rem = /^(-?[\d.]+)rem$/.exec(trimmed)
  if (rem) return Number(rem[1]) * 16
  const px = /^(-?[\d.]+)px$/.exec(trimmed)
  if (px) return Number(px[1])
  return null
}

/** The font sizes an element declares through its own utilities, in px. */
function fontSizesOf(
  element: HTMLElement,
  css: string,
  variables: ReadonlyMap<string, string>
): (number | null)[] {
  return tokensOf(element).flatMap((token) =>
    declarationsFor(css, token).flatMap((declarations) =>
      [...declarations.matchAll(/font-size\s*:\s*([^;}]+)/g)].map((match) =>
        fontSizePx(match[1], variables)
      )
    )
  )
}

/**
 * Tokens every element of a set carries. The shared shell is whatever all the
 * bands agree on, so the test never lists the utilities it expects.
 */
function commonTokens(elements: readonly HTMLElement[]): Set<string> {
  const [first, ...rest] = elements.map(tokensOf)
  if (!first) return new Set()
  return new Set(
    first.filter((token) => rest.every((tokens) => tokens.includes(token)))
  )
}

/** The inner shell of every band: each `<section>` renders one wrapper first. */
function sectionShells(main: HTMLElement): HTMLElement[] {
  return main
    .querySelectorAll("section")
    .map((section) => elementChildren(section)[0])
    .filter((child): child is HTMLElement => Boolean(child))
}

describe(`réalisations page: credentials-led (${scenario.name})`, () => {
  it("serves one canonical French document with a single page heading", async () => {
    const canonical = await fetchOpen()

    expect(canonical.html.getAttribute("lang")).toBe("fr")
    expect(canonical.main.querySelectorAll("h1")).toHaveLength(1)
    const heading = canonical.main.querySelector("h1")
    expect(heading, "the page must carry a heading").not.toBeNull()
    expect(textOf(heading as NonNullable<typeof heading>)).toBe("Réalisations")

    // A credentials-led page, not an empty shell: substantive honest copy.
    expect(
      textOf(canonical.main).length,
      "the page must carry substantive credentials copy"
    ).toBeGreaterThan(800)
  })

  it("states « Références sur demande » with the approved fallback wording", async () => {
    const canonical = await fetchOpen()
    const mainText = textOf(canonical.main)

    // Both the hero statement and the references block carry the approved
    // wording (strategy §2.1); the exact sentence is the settled fallback.
    expect(mainText).toContain(REFERENCES_STATEMENT)
    expect(mainText).toContain(REFERENCES_SENTENCE)
  })

  it("states the qualification position honestly, with no gated claim", async () => {
    const canonical = await fetchOpen()
    const mainText = textOf(canonical.main)

    // The block renders (its title is content-owned) and explains the policy.
    expect(sectionFor(canonical.main, "Nos qualifications")).toBeDefined()
    expect(mainText).toContain("qualifications vérifiables")
    expect(mainText).toContain(
      "Aucune qualification ne figure sur cette page à ce jour"
    )
    expect(mainText).toContain(
      "L’état à jour des qualifications est communiqué sur demande"
    )

    // The ONEE wording is a conditioned element (`lib/content/conditioned.ts`)
    // with no recorded Preuve at Phase 1: no part of it may reach the page.
    expect(mainText).not.toMatch(GATED_CLAIM)
    expect(canonical.main.querySelectorAll("blockquote")).toHaveLength(0)
  })

  it("renders one service row per published domain, linking only live domain pages", async () => {
    const canonical = await fetchOpen()
    const section = sectionFor(canonical.main, "Ce que nous réalisons")
    const rows = section.querySelectorAll("li")

    // The rows are derived from the published set, never hardcoded: closing a
    // domain gate removes its row (proved by the p1-gates-closed scenario).
    expect(rows, "one service row per published domain").toHaveLength(
      scenario.publishedDomains.length
    )

    const hrefs = rows.map(
      (row) => row.querySelector("a")?.getAttribute("href") ?? ""
    )
    expect(hrefs, "each row links its published domain page").toEqual(
      scenario.publishedDomains.map((slug) => `/domaines-activite/${slug}`)
    )

    for (const slug of scenario.gatedDomains) {
      expect(
        textOf(section),
        `gated domain « ${slug} » must not appear among the service rows`
      ).not.toContain(slug)
      expect(hrefs).not.toContain(`/domaines-activite/${slug}`)
    }
  })

  it("provides no catalogue surface: no grid, filters or pagination", async () => {
    const canonical = await fetchOpen()
    const mainText = textOf(canonical.main)

    // No interactive catalogue control in the page content (the shell keeps
    // its own drawer buttons; a filter/pagination surface would live in main).
    for (const selector of ["form", "input", "select", "textarea", "button"]) {
      expect(
        canonical.main.querySelectorAll(selector),
        `unexpected <${selector}>`
      ).toHaveLength(0)
    }

    // No filter/pagination vocabulary and no paginated URL.
    expect(mainText).not.toMatch(
      /filtrer|filtres?\b|pagination|page suivante|page précédente|résultats? de recherche|trier par/i
    )
    const hrefs = hrefsIn(canonical.main)
    expect(
      hrefs.filter((href) => /[?&](?:page|filtre|tri)=/.test(href))
    ).toEqual([])

    // No card wall: the page wrapper is the only <article>; a project-card
    // list would nest articles and carry dates.
    expect(
      canonical.main.querySelectorAll("article article"),
      "a project-card list would nest article elements"
    ).toHaveLength(0)
    expect(canonical.main.querySelectorAll("time")).toHaveLength(0)
  })

  it("renders no client name, logo, quote, amount or project photograph", async () => {
    const canonical = await fetchOpen()
    const main = canonical.main
    const mainText = textOf(main)

    // No image or media element: no project photograph, no logo, no badge.
    expect(
      main.querySelectorAll("img, picture, figure, video, iframe, source"),
      "no project photograph or client logo may render"
    ).toHaveLength(0)
    expect(main.querySelectorAll('[role="img"]')).toHaveLength(0)

    // No client name, buyer record, amount or procurement claim.
    expect(mainText).not.toMatch(GATED_REFERENCE_EVIDENCE)
    expect(mainText).not.toMatch(/\b(?:DH|MAD|dirhams?)\b|\bmontant\b/i)

    // No testimonial or "ils nous font confiance" band. The word
    // « témoignages » may appear in the permission rules (tasted text, not a
    // rendered quote); a quote element may not.
    expect(mainText).not.toMatch(
      /ils nous font confiance|nos clients|portfolio|portefeuille de projets/i
    )
    expect(
      main.querySelectorAll("blockquote, q"),
      "no quote or testimonial element may render"
    ).toHaveLength(0)
  })

  it("explains what a reference request covers and what backs it", async () => {
    const canonical = await fetchOpen()
    const references = sectionFor(canonical.main, "Références")
    const text = textOf(references)

    // What the request can cover (strategy §2.3/§5.1): object, service, place,
    // year and scope, with the owner's contract/réception as evidence.
    for (const expected of [
      "Objet et service",
      "Lieu et année",
      "Périmètre",
      "Pièces du dossier",
      "contrat ou procès-verbal de réception",
    ]) {
      expect(text, `the references block must state: ${expected}`).toContain(
        expected
      )
    }
  })

  it("explains how a project would be documented once permissions exist", async () => {
    const canonical = await fetchOpen()
    const section = sectionFor(
      canonical.main,
      "Comment un projet est documenté"
    )
    const text = textOf(section)

    // The permission rules are the decided ones (facts register §6,
    // strategy §7): name, photography and testimonial each need a written
    // authorisation; a detail page only exists once they are assembled.
    expect(text).toMatch(/nom d’un client/i)
    expect(text).toMatch(/autorisation écrite/i)
    expect(text).toMatch(/photographie/i)
    expect(text).toMatch(/témoignage/i)
    expect(text).toMatch(/fiche détaillée/i)
  })

  it("renders the method block as ordered delivery steps", async () => {
    const canonical = await fetchOpen()
    const section = sectionFor(canonical.main, METHOD_TITLE)
    const lists = section.querySelectorAll("ol")
    expect(lists, "the method must render as an ordered list").toHaveLength(1)

    const steps = lists[0].querySelectorAll("li")
    expect(steps).toHaveLength(METHOD_STEPS.length)
    METHOD_STEPS.forEach(([title, body], index) => {
      expect(textOf(steps[index]), `step ${index + 1} title`).toContain(title)
      expect(textOf(steps[index]), `step ${index + 1} body`).toContain(body)
    })
  })

  it("renders the contact call to action and the reference mailto", async () => {
    const canonical = await fetchOpen()
    const cta = sectionFor(
      canonical.main,
      "Un projet d’éclairage public ou d’électrification ?"
    )
    const ctaLinks = hrefsIn(cta)
    expect(ctaLinks).toContain("/contact")
    expect(textOf(cta)).toContain("Nous contacter")

    // The reference CTA is a mailto to the cleared mailbox with the decided
    // subject — no form, no second mailbox (strategy §2.1, §7).
    const mailtos = hrefsIn(canonical.main).filter((href) =>
      href.startsWith("mailto:")
    )
    expect(
      mailtos.length,
      "the reference CTA must be a mailto"
    ).toBeGreaterThan(0)
    for (const href of mailtos) {
      expect(href).toBe(REFERENCES_MAILTO)
    }
  })

  it("labels every section heading and keeps the decided section order", async () => {
    const canonical = await fetchOpen()
    const headings = canonical.main
      .querySelectorAll("h2")
      .map((heading) => textOf(heading))

    expect(headings).toEqual([...SECTION_HEADINGS])

    for (const heading of canonical.main.querySelectorAll("h2")) {
      const id = heading.getAttribute("id")
      expect(id, "every h2 must carry an id").toBeTruthy()
      expect(heading.closest("section")?.getAttribute("aria-labelledby")).toBe(
        id
      )
    }
  })

  it("links no gated route and no named-case-study URL", async () => {
    const canonical = await fetchOpen()
    const hrefs = hrefsIn(canonical.main)

    const gated = new Set(scenario.gatedRoutes)
    expect(
      hrefs.filter((href) => gated.has(href)),
      "no gated route may be linked"
    ).toEqual([])
    expect(
      hrefs.filter((href) => CASE_STUDY_HREF.test(href)),
      "the gated case-study family must never be linked"
    ).toEqual([])
  })

  it("serves the branded 404 for the gated named-case-study family", async () => {
    for (const route of [...GATED_CASE_STUDY_ROUTES, UNKNOWN_CASE_STUDY]) {
      const page = await fetchPage(route)
      const signature = assertNotFoundDocument(page)
      expect(page.status, `${route} must be a 404`).toBe(404)
      expect(signature.heading, `${route} must serve the branded 404`).toMatch(
        /introuvable/i
      )
    }
  })

  it("keeps the case-study family out of navigation/footer and lists only published fiches in the sitemap", async () => {
    const paths = await fetchSitemapPaths()
    // #156/#156/#157: p1-portfolio publishes three sample Réalisations, so its fiches
    // are legitimately in the sitemap; every other scenario has none.
    const expectedFiches = scenario.sitemapPaths
      .filter((path) => path.startsWith("/realisations/"))
      .sort()
    expect(
      paths.filter((path) => path.startsWith("/realisations/")).sort(),
      "the sitemap lists exactly the published case-study routes"
    ).toEqual(expectedFiches)

    // Every published page of the matrix: no header/footer link may point into
    // the gated family (the page itself never links one either, above).
    for (const route of scenario.openRoutes) {
      const page = await fetchPage(route)
      expect(page.status, `${route} must be served`).toBe(200)
      const { header, footer } = assertCanonicalDocument(page)
      for (const surface of [header, footer]) {
        expect(
          hrefsIn(surface).filter((href) => CASE_STUDY_HREF.test(href)),
          `no case-study link from ${route}`
        ).toEqual([])
      }
    }
  })

  it("exposes unique, honest, indexable metadata and no excluded structured data", async () => {
    const canonical = await fetchOpen()
    const page = canonical.page

    expect(canonical.title).toBe(TITLE)
    expect(canonical.description).toBe(DESCRIPTION)
    expect(page.document.querySelectorAll("title")).toHaveLength(1)

    // SEO §3.4: 120–160 target, hard 100–170; the page is indexable (§9).
    expect(canonical.description.length).toBeGreaterThanOrEqual(120)
    expect(canonical.description.length).toBeLessThanOrEqual(170)
    expect(
      isFrench(canonical.title),
      `title is not French: ${canonical.title}`
    ).toBe(true)
    expect(isFrench(canonical.description)).toBe(true)
    expect(canonical.title).not.toMatch(/HAY2010 — HAY2010/)
    expect(canonical.description).not.toMatch(GATED_CLAIM)

    const robots =
      page.document
        .querySelector('meta[name="robots"]')
        ?.getAttribute("content") ?? ""
    expect(robots.toLowerCase()).not.toContain("noindex")

    // No canonical regression: one absolute apex canonical without a slash.
    const canonicalHref = page.document
      .querySelector('link[rel="canonical"]')
      ?.getAttribute("href")
    expect(canonicalHref, "the page must declare its canonical URL").toBe(
      "https://hay2010.ma/realisations"
    )

    // JSON-LD is #32's; this ticket adds no structured-data type (SEO §9: no
    // ItemList/CreativeWork/Review until three published projects).
    // #24 shipped no structured data of its own; #32 adds the site-wide
    // Organization/WebPage graph. This page must still never publish a
    // catalogue/creative-work type it cannot evidence.
    const graphs = page.document.querySelectorAll(
      'script[type="application/ld+json"]'
    )
    expect(graphs, "exactly one @graph block").toHaveLength(1)
    expect(graphs[0].text).not.toMatch(
      /"@type"\s*:\s*"(?:ItemList|CreativeWork|Review|AggregateRating|LocalBusiness|JobPosting|BreadcrumbList)"/
    )

    // Unique against every other published page of the scenario.
    for (const route of scenario.openRoutes) {
      if (route === REALISATIONS) continue
      const other = await fetchPage(route)
      expect(other.status, `${route} must be served`).toBe(200)
      const otherTitle =
        other.document.querySelector("title")?.text.trim() ?? ""
      const otherDescription =
        other.document
          .querySelector('meta[name="description"]')
          ?.getAttribute("content")
          ?.trim() ?? ""
      expect(
        otherTitle,
        `title of ${route} collides with Réalisations`
      ).not.toBe(canonical.title)
      expect(
        otherDescription,
        `description of ${route} collides with Réalisations`
      ).not.toBe(canonical.description)
    }
  })

  it("carries no ONEE or agrément wording on any P1 scenario page", async () => {
    // The certificate gate is closed in every fixture scenario: the gated
    // claim wording must not leak into any published page of the matrix.
    for (const route of scenario.openRoutes) {
      const page = await fetchPage(route)
      expect(page.status, `${route} must be served`).toBe(200)
      const mainText = textOf(assertCanonicalDocument(page).main)
      expect(mainText, `${route} leaks gated claim wording`).not.toMatch(
        /ONEE|agrément|entreprise agréée/i
      )
    }
  })

  it("stays free of forms, analytics, consent banners and tracking cookies", async () => {
    const { page } = await fetchOpen()

    expect(findAnalyticsSignals(page)).toEqual([])
    expect(findConsentBanners(page)).toEqual([])
    expect(findTrackingCookies(page.headers)).toEqual([])
    expect(page.document.querySelectorAll("form")).toHaveLength(0)
  })

  it("renders no placeholder or coming-soon copy", async () => {
    const canonical = await fetchOpen()
    expect(textOf(canonical.main)).not.toMatch(
      /lorem ipsum|à venir|coming soon|bientôt disponible|placeholder|TODO|en construction/i
    )
  })
})

describe(`réalisations — call to action primitive (${scenario.name})`, () => {
  it("renders every call to action as an anchor Button with a stroke-matched arrow", async () => {
    const canonical = await fetchOpen()
    const main = canonical.main
    const ctas = main.querySelectorAll("a[href]")

    // The page is anchor-only: every action is a semantic link, and no button
    // control may appear in a credentials-led, form-free <main>.
    expect(
      ctas.length,
      "the page must keep its calls to action"
    ).toBeGreaterThan(3)
    expect(
      main.querySelectorAll("button"),
      "zero <button> elements may render inside <main>"
    ).toHaveLength(0)

    for (const cta of ctas) {
      const label = textOf(cta)
      expect(
        cta.getAttribute("data-slot"),
        `« ${label} » must be the shared Button primitive`
      ).toBe("button")
      expect(label, "a call to action needs a visible label").not.toBe("")

      // §2.6: one vector arrow at the brand 1.4 px stroke, owned by the pill.
      const arrow = cta.querySelector('svg[data-icon="inline-end"]')
      expect(
        arrow,
        `« ${label} » must carry the trailing vector arrow`
      ).not.toBeNull()
      expect(
        arrow?.getAttribute("stroke-width"),
        `« ${label} » arrow must match the brand stroke`
      ).toBe("1.4")
    }
  })

  it("picks the brand variant for the hero, text links and the accent band", async () => {
    const canonical = await fetchOpen()
    const main = canonical.main

    // Trame order: hero primary and secondary pills, then the intro text link.
    // ADR-0007 / trame §3 (Buttons): the four variants are primary, secondary,
    // ghost and link; colour context is the separate `tone`.
    const hero = main.querySelector("h1")?.closest("section") ?? null
    expect(hero, "the page must keep its hero band").not.toBeNull()
    const heroVariants = (hero as HTMLElement)
      .querySelectorAll('a[data-slot="button"]')
      .map((cta) => cta.getAttribute("data-variant"))
    expect(
      heroVariants,
      "hero primary, secondary and the intro link, in trame order"
    ).toEqual(["primary", "secondary", "link"])
    const heroTones = (hero as HTMLElement)
      .querySelectorAll('a[data-slot="button"]')
      .map((cta) => cta.getAttribute("data-tone"))
    expect(heroTones, "the hero pills keep the default tone").toEqual([
      "default",
      "default",
      "default",
    ])

    // One row per published domain; each action is the underlined text link.
    const services = sectionFor(main, "Ce que nous réalisons")
    for (const row of services.querySelectorAll("li")) {
      expect(
        row
          .querySelector('a[data-slot="button"]')
          ?.getAttribute("data-variant"),
        "the domain-row action must be the shared text link"
      ).toBe("link")
    }

    // The reference request keeps the decided mailbox and the primary pill.
    const references = sectionFor(main, "Références")
    const request = hrefsIn(references).includes(REFERENCES_MAILTO)
    expect(request, "the references band keeps the decided mailto").toBe(true)
    const requestCta = references
      .querySelectorAll("a[href]")
      .find((anchor) => anchor.getAttribute("href") === REFERENCES_MAILTO)
    expect(
      requestCta?.getAttribute("data-variant"),
      "the reference request is the primary pill"
    ).toBe("primary")

    // On the orange band the primary pill must take the on-accent tone, which
    // flips to a white field with ink text on a fine pointer instead of an
    // orange hover that would melt into the band (ADR-0007 / trame §3).
    const closing = sectionFor(
      main,
      "Un projet d’éclairage public ou d’électrification ?"
    )
    const closingCta = closing.querySelector('a[data-slot="button"]')
    expect(closingCta?.getAttribute("href")).toBe("/contact")
    expect(
      closingCta?.getAttribute("data-variant"),
      "the orange band needs the primary pill"
    ).toBe("primary")
    expect(
      closingCta?.getAttribute("data-tone"),
      "the orange band needs the on-accent tone"
    ).toBe("on-accent")
  })

  it("compiles the hover contrast and press feedback of every variant it uses", async () => {
    const page = await fetchPage(REALISATIONS)
    const canonical = assertCanonicalDocument(page)
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")

    // Hover is a pointer capability (#57/F4): only the fine-pointer query may
    // carry the contrast change. Press feedback is motion, so the pills scale
    // inside the no-preference query and stay still under reduced motion.
    const fineHover = mediaBlockBodies(
      css,
      /\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)/
    ).join("\n")
    const motionSafe = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*no-preference\)/
    ).join("\n")

    const hovered = (cta: HTMLElement) =>
      tokensOf(cta)
        .flatMap((token) => declarationsFor(fineHover, token, ":hover"))
        .join(";")
    const pressedIn = (cta: HTMLElement, source: string) =>
      tokensOf(cta)
        .flatMap((token) => declarationsFor(source, token, ":active"))
        .join(";")

    const hero = canonical.main.querySelector("h1")?.closest("section") ?? null
    const heroCtas = (hero as HTMLElement).querySelectorAll(
      'a[data-slot="button"]'
    )
    expect(
      heroCtas,
      "the hero must render the primary pill, the secondary pill and the intro link"
    ).toHaveLength(3)
    const [primaryCta, secondaryCta, introLink] = heroCtas

    // Primary ink pill: orange field, ink label (never white on orange).
    expect(hovered(primaryCta), "primary pill hover field").toMatch(
      /background-color:\s*var\(--accent\)/
    )
    expect(hovered(primaryCta), "primary pill hover label").toMatch(
      /color:\s*var\(--accent-foreground\)/
    )

    // Outline pill: the 1 px border crisps to the foreground colour.
    expect(hovered(secondaryCta), "outline pill hover border").toMatch(
      /border-color:\s*var\(--foreground\)/
    )

    // Inline link: underline at rest, ink rule on a fine pointer.
    const linkDeclarations = tokensOf(introLink)
      .flatMap((token) => declarationsFor(css, token))
      .join(";")
    expect(linkDeclarations, "text link must be underlined").toMatch(
      /text-decoration-line:\s*underline/
    )
    expect(hovered(introLink), "text link hover rule").toMatch(
      /text-decoration-color:\s*var\(--foreground\)/
    )

    // Pills press on the brand scale, inside the motion-safe query.
    for (const cta of [primaryCta, secondaryCta]) {
      expect(
        pressedIn(cta, motionSafe),
        "pill press must scale, motion-safe"
      ).toMatch(/\bscale\s*:\s*\.97/)
    }
    expect(pressedIn(introLink, css), "text link press").toMatch(
      /opacity\s*:\s*\.7/
    )

    // Closing band: ink field flips to a white surface with ink text.
    const closing = sectionFor(
      canonical.main,
      "Un projet d’éclairage public ou d’électrification ?"
    )
    const closingCta = closing.querySelector(
      'a[data-slot="button"]'
    ) as HTMLElement | null
    expect(closingCta, "the closing CTA must render").not.toBeNull()
    expect(hovered(closingCta as HTMLElement), "on-accent hover field").toMatch(
      /background-color:\s*var\(--card\)/
    )
    expect(hovered(closingCta as HTMLElement), "on-accent hover label").toMatch(
      /color:\s*var\(--card-foreground\)/
    )
    expect(
      pressedIn(closingCta as HTMLElement, motionSafe),
      "the accent pill presses on the brand scale"
    ).toMatch(/\bscale\s*:\s*\.97/)
  })
})

describe(`réalisations — fluid layout and type (${scenario.name})`, () => {
  it("shares the Accueil page shell across every band and keeps rules on the block axis", async () => {
    const page = await fetchPage(REALISATIONS)
    const canonical = assertCanonicalDocument(page)
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")

    const sections = canonical.main.querySelectorAll("section")
    const shells = sectionShells(canonical.main)
    expect(sections, "the trame keeps its seven bands").toHaveLength(7)
    expect(shells, "every band renders one inner shell").toHaveLength(
      sections.length
    )

    // The shell is what every band agrees on; the test never lists utilities.
    const common = commonTokens(shells)
    const declarationsOf = (token: string) =>
      declarationsFor(css, token).join(";")

    const container = [...common].find((token) =>
      /(?:max-width|max-inline-size)\s*:\s*var\(--container-page\)/.test(
        declarationsOf(token)
      )
    )
    expect(
      container,
      "every band must be capped by the shared 1440 px page width"
    ).toBeDefined()

    const gutter = [...common].find((token) =>
      /padding-inline\s*:\s*var\(--spacing-gutter\)/.test(declarationsOf(token))
    )
    expect(
      gutter,
      "every band must use the fluid horizontal gutter"
    ).toBeDefined()

    const rhythm = [...common].find((token) =>
      /padding-block\s*:\s*var\(--spacing-section\)/.test(declarationsOf(token))
    )
    expect(
      rhythm,
      "every band must use the shared section rhythm"
    ).toBeDefined()

    const centered = [...common].find((token) =>
      /margin-inline\s*:\s*auto/.test(declarationsOf(token))
    )
    expect(centered, "the shell must be centred on the page").toBeDefined()

    // Accueil is the reference: the same container and gutter utilities are in
    // use there, so the two pages align horizontally at every viewport.
    const homePage = await fetchPage("/")
    const homeMain = assertCanonicalDocument(homePage).main
    const homeShells = homeMain
      .querySelectorAll("section")
      .filter((section) => section.querySelector("h2") !== null)
      .map((section) => elementChildren(section)[0])
      .filter((child): child is HTMLElement => Boolean(child))
    const homeCommon = commonTokens(homeShells)
    for (const token of [container, gutter, centered] as string[]) {
      expect(
        homeCommon.has(token),
        `Accueil must share the « ${token} » shell`
      ).toBe(true)
    }

    // Band separators sit on the block axis; a physical rule would break the
    // rhythm when the writing direction changes.
    for (const token of sections.flatMap((section) => tokensOf(section))) {
      expect(token, "a band must use a logical block-axis rule").not.toMatch(
        /^border-(?:t|b|l|r)(?:-|$)/
      )
    }
  })

  it("sets body copy from the fluid type scale, never below the 15 px floor", async () => {
    const page = await fetchPage(REALISATIONS)
    const canonical = assertCanonicalDocument(page)
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")
    const variables = cssVariables(css)

    const prose = [
      ...canonical.main
        .querySelectorAll("p")
        .filter(
          (paragraph) => paragraph.getAttribute("aria-hidden") !== "true"
        ),
      ...canonical.main.querySelectorAll("dd, dt"),
    ]
    expect(prose.length, "the page must keep its prose").toBeGreaterThan(10)

    for (const element of prose) {
      const sizes = fontSizesOf(element, css, variables)
      expect(
        sizes.length,
        `a <${element.tagName}> must declare its type role`
      ).toBeGreaterThan(0)
      for (const size of sizes) {
        expect(
          size,
          `a <${element.tagName}> font size must resolve to a length`
        ).not.toBeNull()
        expect(
          size,
          `a <${element.tagName}> renders body copy below the 15 px floor`
        ).toBeGreaterThanOrEqual(15)
      }
    }
  })

  it("keeps the type scale rem-bounded so it grows with the reader's font size", async () => {
    const page = await fetchPage(REALISATIONS)
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")
    const variables = cssVariables(css)

    for (const name of [
      "--text-display",
      "--text-title",
      "--text-title-sm",
      "--text-lead",
      "--text-copy",
      "--text-heading",
    ]) {
      const value = variables.get(name)
      expect(value, `${name} must be part of the served theme`).toBeDefined()
      const parts = /^clamp\(\s*([^,]+),\s*([^,]+),\s*([^)]+)\)$/.exec(
        value ?? ""
      )
      expect(
        parts,
        `${name} must interpolate instead of stepping`
      ).not.toBeNull()
      expect(parts?.[1].trim(), `${name} lower bound must be rem`).toMatch(
        /rem$/
      )
      expect(parts?.[3].trim(), `${name} upper bound must be rem`).toMatch(
        /rem$/
      )
      expect(
        parts?.[2].trim(),
        `${name} preferred value must mix rem with vw, never a bare vw`
      ).toMatch(/rem/)
    }

    // The 15 px body floor is the token's lower bound (§2.3).
    expect(
      fontSizePx(variables.get("--text-copy") ?? "", variables)
    ).toBeGreaterThanOrEqual(15)
  })

  it("table-aligns every numbered index and delivery step", async () => {
    const page = await fetchPage(REALISATIONS)
    const canonical = assertCanonicalDocument(page)
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")

    const numbers = canonical.main
      .querySelectorAll("[aria-hidden]")
      .filter(
        (element) =>
          element.getAttribute("aria-hidden") === "true" &&
          /^\d{2}$/.test(textOf(element))
      )
    expect(
      numbers.length,
      "the trame numbers its bands, service rows and steps"
    ).toBeGreaterThanOrEqual(9)

    for (const index of numbers) {
      const declarations = elementDeclarations(css, index)
      const numeric = declarations.get("font-variant-numeric")
      expect(
        numeric,
        `the « ${textOf(index)} » numeral must declare a numeric variant`
      ).toBeDefined()
      expect(
        resolveCssVars(css, numeric ?? "", declarations),
        `the « ${textOf(index)} » numeral must use tabular figures`
      ).toContain("tabular-nums")
    }
  })
})
