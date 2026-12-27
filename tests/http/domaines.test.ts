import type { HTMLElement } from "node-html-parser"
import { describe, expect, it } from "vitest"

import {
  assertCanonicalDocument,
  elementDeclarations,
  elementChildren,
  fetchPage,
  fetchSitemapPaths,
  fetchStylesheets,
  isFrench,
  mediaBlockBodies,
  resolveCssVars,
  SITEMAP_ORIGIN,
  textOf,
} from "./helpers"
import { scenario, type ExpectedRealisation } from "./scenarios"
import { internalHrefs, linksIn } from "./surfaces"

/**
 * Domaine d'activité pages over HTTP — ticket #22 acceptance.
 *
 * The expected public shape is derived from the decided documents, never from
 * the code under test:
 * - docs/content/information-architecture.md §Domaines d'activité (three P1
 *   domains, two gated, CFO/CFA and postes de transformation are prestations);
 * - docs/spec/p1-website-build.md §"Domaines d'activité and prestations" (the
 *   CDC trame order and the DEV-006 absence rule);
 * - docs/company/facts-register.md §2.2 (no ONEE wording while the certificate
 *   gate is closed) and §3 (no Solaire, no gated claim);
 * - docs/build/content-seam.md §3 (content comes from the seam; a closed gate
 *   is absent, never a placeholder).
 *
 * The suite runs once per fixture scenario, so the same assertions observe the
 * launch state (three domains, two gated) and the closed-gate regression
 * (Éclairage public withheld).
 */

const DOMAINES_INDEX = "/domaines-activite"

/** Canonical route of a domain page. */
function domainPath(slug: string): string {
  return `${DOMAINES_INDEX}/${slug}`
}

/** Full CDC titles of the five canonical domains (IA §Domaines d'activité). */
const DOMAIN_TITLES: Readonly<Record<string, string>> = {
  "eclairage-public": "Éclairage public",
  "installations-electriques": "Installations électriques",
  "infrastructures-reseaux-electriques":
    "Infrastructures et réseaux électriques",
  "energies-renouvelables": "Énergies renouvelables et solaire",
  "fourniture-equipements": "Fourniture d’équipements et de matériel",
}

/** The two domains gated by the P1 tier (DEV-005): never published at launch. */
const TIER_GATED_DOMAINS = [
  "energies-renouvelables",
  "fourniture-equipements",
] as const

/** Links under `<main>` that point at a domain child page. */
function domainLinksIn(main: HTMLElement): string[] {
  return main
    .querySelectorAll("a[href]")
    .map((anchor) => anchor.getAttribute("href") ?? "")
    .filter((href) => href.startsWith(`${DOMAINES_INDEX}/`))
}

describe(`domaines d’activité — index (${scenario.name})`, () => {
  it("serves the index as a canonical French document with its own h1", async () => {
    const page = await fetchPage(DOMAINES_INDEX)
    expect(page.status, "the domain index must be published").toBe(200)

    const canonical = assertCanonicalDocument(page)
    expect(canonical.html.getAttribute("lang")).toBe("fr")

    const h1 = canonical.main.querySelector("h1")
    expect(h1, "the index must carry one h1").not.toBeNull()
    if (!h1) throw new Error("missing index h1")
    expect(textOf(h1)).toBe("Nos domaines d’activité")
  })

  it("lists exactly the published domains, in CDC order, and links each page", async () => {
    const page = await fetchPage(DOMAINES_INDEX)
    const { main } = assertCanonicalDocument(page)

    expect(
      domainLinksIn(main),
      `the index must link exactly the published domains of ${scenario.name}`
    ).toEqual(scenario.publishedDomains.map(domainPath))

    const mainText = textOf(main)
    for (const slug of scenario.publishedDomains) {
      expect(
        mainText,
        `the index must name the published domain ${slug}`
      ).toContain(DOMAIN_TITLES[slug])
    }
  })

  it("keeps the tier-gated domains off the index while their gate is closed", async () => {
    const page = await fetchPage(DOMAINES_INDEX)
    const { main } = assertCanonicalDocument(page)
    const hrefs = internalHrefs(page)
    const mainText = textOf(main)

    for (const slug of TIER_GATED_DOMAINS) {
      if (scenario.publishedDomains.includes(slug)) continue
      expect(
        hrefs,
        `a gated domain must not be linked from the index (${slug})`
      ).not.toContain(domainPath(slug))
      expect(
        mainText,
        `a gated domain title must not appear on the index (${slug})`
      ).not.toContain(DOMAIN_TITLES[slug])
    }

    // CFO/CFA and postes de transformation are prestations, not domains: they
    // never appear in the index domain list.
    const listTitles = linksIn(main).map((link) => link.label)
    expect(listTitles).not.toContain("CFO/CFA")
    expect(listTitles).not.toContain("Postes de transformation")
  })
})

/** The three P1 domains carrying the CDC trame (IA §Domaines d'activité). */
const P1_CONTENT_DOMAINS = [
  "eclairage-public",
  "installations-electriques",
  "infrastructures-reseaux-electriques",
] as const

/** Section headings of the fixed CDC trame, in order (spec §Domaines). */
const TRAME_HEADINGS = [
  "Présentation et besoins",
  "Prestations confirmées",
  "Méthode, moyens et compétences",
] as const

/** Content domains published in the active scenario. */
function publishedContentDomains(): string[] {
  return P1_CONTENT_DOMAINS.filter((slug) =>
    scenario.publishedDomains.includes(slug)
  )
}

/** Section elements of `<main>`, in document order. */
function sectionsOf(main: HTMLElement): HTMLElement[] {
  return main.querySelectorAll("section")
}

/** Collapsed text of every `h2`/`h3` under an element. */
function headingsOf(element: HTMLElement, selector: "h2" | "h3"): string[] {
  return element.querySelectorAll(selector).map((heading) => textOf(heading))
}

/** The top-level Band surfaces of `<main>`, in document order (#156). */
function bandsOf(main: HTMLElement): HTMLElement[] {
  return elementChildren(main).filter(
    (element) => element.getAttribute("data-slot") === "band"
  )
}

/** The band whose SectionBand eyebrow is `eyebrow`, when it exists. */
function bandByEyebrow(
  main: HTMLElement,
  eyebrow: string
): HTMLElement | undefined {
  return bandsOf(main).find((band) => {
    const label = band.querySelector('[data-slot="section-band-eyebrow"]')
    return label !== null && textOf(label) === eyebrow
  })
}

/**
 * Expected related-fiche routes for one domain in the active scenario.
 * Derived from the scenario's own published completed set (#158/#159): the
 * related band is capped at three and omitted without a match, so a scenario
 * that publishes only one or two records must not inherit the three-record
 * `p1-portfolio` fixture.
 */
function relatedRealisationsFor(slug: string): readonly ExpectedRealisation[] {
  return scenario.realisations.published
    .filter((realisation) => realisation.domaine === slug)
    .slice(0, 3)
}

function relatedRoutesFor(slug: string): string[] {
  return relatedRealisationsFor(slug).map(
    (realisation) => `/realisations/${realisation.slug}`
  )
}

describe(`domaines d’activité — page-opening section header band (${scenario.name})`, () => {
  it("opens the index with one SectionBand header and the shared image-led card carousel", async () => {
    const page = await fetchPage(DOMAINES_INDEX)
    const { main } = assertCanonicalDocument(page)
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")

    const bands = bandsOf(main)
    expect(
      bands,
      "the index is one Band surface: its header and its card catalogue"
    ).toHaveLength(1)
    const band = bands[0]
    expect(
      band.getAttribute("data-tone"),
      "the index renders on the white surface with its image-led cards"
    ).toBe("surface")

    const sectionBands = band.querySelectorAll('[data-slot="section-band"]')
    expect(
      sectionBands,
      "the index opens with one shared section header band"
    ).toHaveLength(1)
    const header = sectionBands[0]

    const eyebrow = header.querySelector('[data-slot="section-band-eyebrow"]')
    expect(eyebrow, "a band needs its eyebrow").not.toBeNull()
    expect(textOf(eyebrow as HTMLElement)).toBe("Domaines d’activité")
    expect(
      elementDeclarations(css, eyebrow as HTMLElement).get("font-size"),
      "the eyebrow uses the sentence-case label token"
    ).toBe("var(--text-label)")
    expect(
      elementDeclarations(css, eyebrow as HTMLElement).get("text-transform")
    ).toBeUndefined()

    const claims = header.querySelectorAll('[data-slot="section-band-claim"]')
    expect(claims, "one claim per header band").toHaveLength(1)
    expect(claims[0].tagName).toBe("H1")
    expect(textOf(claims[0])).toBe("Nos domaines d’activité")
    expect(main.querySelectorAll("h1"), "one page h1").toHaveLength(1)

    const proof = header.querySelector('[data-slot="section-band-proof"]')
    expect(
      proof,
      "the page proof line comes from the approved intro copy"
    ).not.toBeNull()
    expect(textOf(proof as HTMLElement).length).toBeGreaterThan(0)
    expect(
      header.querySelectorAll('[data-slot="section-band-action"]'),
      "the content carries no call to action; the band invents none"
    ).toHaveLength(0)

    expect(band.getAttribute("aria-labelledby")).toBe(
      claims[0].getAttribute("id")
    )
    expect(
      main.querySelectorAll('[data-slot="section-band"]'),
      "no other band-header grammar competes with the page opener"
    ).toHaveLength(1)

    // The approved card system replaces the old DomainTiles grid with the
    // shared DomainCardCarousel (same component as the homepage). The visual
    // field is an original decorative vector scene, never a photograph.
    expect(
      band.querySelector('[data-slot="domain-tile"], [data-slot="tile"]')
    ).toBeNull()
    const carousel = band.querySelector('[data-slot="card-carousel"]')
    expect(
      carousel,
      "the index renders one shared card carousel"
    ).not.toBeNull()
    expect(carousel?.getAttribute("role")).toBe("region")
    expect(carousel?.getAttribute("aria-roledescription")).toBe("carrousel")
    expect(carousel?.getAttribute("aria-label")).toBe(
      "Domaines d’activité — cartes"
    )
    expect(
      carousel?.querySelector('[data-slot="card-carousel-track"]')?.tagName
    ).toBe("UL")
    const cards = band.querySelectorAll('[data-slot="feature-card"]')
    expect(
      cards,
      `one card per published domain of ${scenario.name}`
    ).toHaveLength(scenario.publishedDomains.length)
    expect(
      band.querySelector('[data-slot="row-list"]'),
      "the index no longer uses the old numbered rows"
    ).toBeNull()
    expect(
      band.querySelectorAll("img"),
      "no domain photograph is invented"
    ).toHaveLength(0)
    for (const card of cards) {
      const visual = card.querySelector('[data-slot="feature-card-media"]')
      expect(
        visual,
        "each domain card has its full-bleed artwork"
      ).not.toBeNull()
      expect(
        visual?.querySelectorAll('svg[aria-hidden="true"]'),
        "the original vector scene is decorative"
      ).toHaveLength(1)
    }
  })

  it("opens every published domain page on the full-bleed Domaine hero and shared h1 band", async () => {
    for (const slug of publishedContentDomains()) {
      const page = await fetchPage(domainPath(slug))
      const { main } = assertCanonicalDocument(page)
      const css = (await fetchStylesheets(page))
        .map((stylesheet) => stylesheet.text)
        .join("\n")

      const bands = bandsOf(main)
      expect(
        bands.length,
        `${slug} must compose the Trame from Band surfaces`
      ).toBeGreaterThan(1)
      const header = bands[0]
      const stage = header.querySelector('[data-slot="domain-hero-stage"]')
      expect(
        stage,
        `${slug} must open on the full-bleed Domaine hero stage`
      ).not.toBeNull()
      expect(
        elementDeclarations(css, stage as HTMLElement).get("min-block-size"),
        `${slug} hero reads the shared hero measure`
      ).toBe("var(--spacing-hero)")

      const visual = header.querySelector('[data-slot="domain-hero-visual"]')
      expect(
        visual,
        `${slug} hero carries its original vector scene`
      ).not.toBeNull()
      expect(visual?.getAttribute("aria-hidden")).toBe("true")
      expect(
        visual?.querySelectorAll('svg[aria-hidden="true"]'),
        `${slug} hero scene is one decorative DomainVisual`
      ).toHaveLength(1)
      expect(
        header.querySelectorAll("img"),
        `${slug} hero invents no photograph`
      ).toHaveLength(0)

      const sectionBand = header.querySelector('[data-slot="section-band"]')
      expect(
        sectionBand,
        `${slug} must open on the shared section header band`
      ).not.toBeNull()
      if (!sectionBand) throw new Error(`missing opening band on ${slug}`)

      const eyebrow = sectionBand.querySelector(
        '[data-slot="section-band-eyebrow"]'
      )
      expect(textOf(eyebrow as HTMLElement)).toBe("Domaine d’activité")
      expect(
        elementDeclarations(css, eyebrow as HTMLElement).get("font-size")
      ).toBe("var(--text-label)")

      const claims = sectionBand.querySelectorAll(
        '[data-slot="section-band-claim"]'
      )
      expect(claims, `${slug} header band carries one claim`).toHaveLength(1)
      expect(claims[0].tagName).toBe("H1")
      expect(textOf(claims[0])).toBe(DOMAIN_TITLES[slug])
      expect(main.querySelectorAll("h1"), `${slug} has one h1`).toHaveLength(1)
      expect(
        elementDeclarations(css, claims[0]).get("font-size"),
        `${slug} hero headline uses the shared display token`
      ).toBe("var(--text-display)")

      const proof = sectionBand.querySelector(
        '[data-slot="section-band-proof"]'
      )
      expect(
        proof,
        `${slug} header band carries its approved summary as the proof line`
      ).not.toBeNull()
      expect(textOf(proof as HTMLElement).length).toBeGreaterThan(0)
      expect(
        sectionBand.querySelectorAll('[data-slot="section-band-proof"]')
      ).toHaveLength(1)

      const action = sectionBand.querySelector(
        '[data-slot="section-band-action"]'
      )
      expect(
        action,
        `${slug} hero carries the page's real actions`
      ).not.toBeNull()
      const actionLinks = action?.querySelectorAll("a[href]") ?? []
      expect(actionLinks.length).toBeGreaterThan(0)
      expect(actionLinks[0].getAttribute("href")).toBe("/contact")
      expect(textOf(actionLinks[0])).toBe("Nous contacter")
      expect(actionLinks[0].getAttribute("data-variant")).toBe("primary")
      expect(actionLinks[0].getAttribute("data-tone")).toBe("hero")

      const relatedJump = [...actionLinks].find(
        (link) => link.getAttribute("href") === "#domaine-realisations"
      )
      expect(
        relatedJump !== undefined,
        `${slug} offers the related jump only when that band exists`
      ).toBe(relatedRoutesFor(slug).length > 0)
      if (relatedJump) {
        expect(textOf(relatedJump)).toBe("Voir les réalisations")
        expect(relatedJump.getAttribute("data-variant")).toBe("secondary")
        expect(relatedJump.getAttribute("data-tone")).toBe("inverse")
      }
      expect(header.getAttribute("aria-labelledby")).toBe(
        claims[0].getAttribute("id")
      )
    }
  })

  it("caps every section-band claim at the band width and lets long words wrap", async () => {
    const paths = [DOMAINES_INDEX, ...publishedContentDomains().map(domainPath)]

    for (const path of paths) {
      const page = await fetchPage(path)
      const { main } = assertCanonicalDocument(page)
      const css = (await fetchStylesheets(page))
        .map((stylesheet) => stylesheet.text)
        .join("\n")
      const claims = main.querySelectorAll('[data-slot="section-band-claim"]')
      expect(
        claims.length,
        `${path} serves a section-band claim`
      ).toBeGreaterThan(0)

      for (const claim of claims) {
        const declarations = elementDeclarations(css, claim)
        expect(
          declarations.get("max-width"),
          `${path}: ADR-0009 §4 — the 22ch claim measure never exceeds the band at 390 px`
        ).toMatch(/min\(22ch,\s*100%\)/)
        expect(
          declarations.get("overflow-wrap"),
          `${path}: #156 "Responsive" — an unbreakable claim must break rather than widen the page`
        ).toBe("anywhere")
      }
    }
  })
})

describe(`domaine pages — CDC trame (${scenario.name})`, () => {
  it("serves each published content domain as a canonical document with its title as h1", async () => {
    for (const slug of publishedContentDomains()) {
      const page = await fetchPage(domainPath(slug))
      expect(page.status, `published domain ${slug} must be served`).toBe(200)

      const canonical = assertCanonicalDocument(page)
      const h1 = canonical.main.querySelector("h1")
      expect(h1, `${slug} must carry one h1`).not.toBeNull()
      if (!h1) throw new Error(`missing h1 on ${slug}`)
      expect(textOf(h1)).toBe(DOMAIN_TITLES[slug])
    }
  })

  it("renders the trame sections in the CDC order", async () => {
    for (const slug of publishedContentDomains()) {
      const page = await fetchPage(domainPath(slug))
      const { main } = assertCanonicalDocument(page)

      const headings = headingsOf(main, "h2")
      const related = relatedRoutesFor(slug)
      const expected = [
        ...TRAME_HEADINGS,
        ...(related.length > 0 ? ["Réalisations dans ce domaine"] : []),
      ]
      // #156 "Domaine d’activité detail": presentation → prestations → methods
      // → related Réalisations (only when a published completed match exists,
      // omitted without one) → the orange call-to-action band. The related
      // band is a new state, not an empty placeholder, so the h2 sequence is
      // scenario-dependent.
      expect(headings.slice(0, expected.length), `${slug} trame order`).toEqual(
        expected
      )
      expect(
        headings,
        `${slug} must render exactly the CDC trame and its conditional related band`
      ).toHaveLength(expected.length + 1)

      // The last trame section is the contact CTA, phrased as a question.
      const contactHeading = headings[headings.length - 1]
      expect(
        contactHeading,
        `${slug} contact CTA must be phrased as a question`
      ).toMatch(/projet|installation|réseau/i)
      expect(
        contactHeading,
        `${slug} contact CTA must end with a question mark`
      ).toMatch(/\?$/)
    }
  })

  it("renders presentation and needs, confirmed prestations and methods from content", async () => {
    for (const slug of publishedContentDomains()) {
      const page = await fetchPage(domainPath(slug))
      const { main } = assertCanonicalDocument(page)
      const sections = sectionsOf(main)
      const hasRelated = relatedRoutesFor(slug).length > 0
      // #156: the detail is the header band + the three content bands + the
      // conditional related band + the closing CTA band.
      expect(
        sections,
        `${slug} must render one band per trame block, plus only a non-empty related band`
      ).toHaveLength(5 + (hasRelated ? 1 : 0))

      const [, presentation, prestations, methods] = sections
      const contact = sections[sections.length - 1]

      // 1. Presentation and needs: prose, not a placeholder.
      const presentationParagraphs = presentation.querySelectorAll("p")
      expect(
        presentationParagraphs.length,
        `${slug} presentation must carry its prose`
      ).toBeGreaterThanOrEqual(2)
      expect(
        textOf(presentation).length,
        `${slug} presentation must be substantive`
      ).toBeGreaterThan(250)

      // 2. Confirmed prestations: named items, each with a description.
      const prestationItems = prestations.querySelectorAll("li")
      expect(
        prestationItems.length,
        `${slug} must list its confirmed prestations`
      ).toBeGreaterThanOrEqual(3)
      const prestationNames = headingsOf(prestations, "h3")
      expect(prestationNames).toHaveLength(prestationItems.length)
      for (const name of prestationNames) {
        expect(name, `${slug} prestation names must be French`).not.toBe("")
      }
      prestationItems.forEach((item, index) => {
        expect(
          textOf(item).length,
          `${slug} every prestation must carry its own description`
        ).toBeGreaterThan(prestationNames[index].length)
      })

      // 3. Methods, means and competences: titled items, not one blob.
      // #156 (the nine Blocs: `specs`) / #157 (shared SpecList): the methods
      // use the shared definition-list spec grammar instead of a hand-rolled
      // heading grid; the term is the method title, the definition its body.
      const methodList = methods.querySelector('[data-slot="spec-list"]')
      expect(
        methodList,
        `${slug} methods must use the shared spec-list grammar`
      ).not.toBeNull()
      const methodTerms = methods.querySelectorAll('[data-slot="spec-item"] dt')
      const methodBodies = methods.querySelectorAll(
        '[data-slot="spec-item"] dd'
      )
      expect(
        methodTerms.length,
        `${slug} must detail its methods, means and competences`
      ).toBeGreaterThanOrEqual(3)
      expect(methodBodies).toHaveLength(methodTerms.length)
      methodTerms.forEach((term, index) => {
        expect(textOf(term), `${slug} every method has a title`).not.toBe("")
        expect(
          textOf(methodBodies[index]).length,
          `${slug} every method carries its own description`
        ).toBeGreaterThan(textOf(term).length)
      })

      // 4. Contact CTA: the cleared contact route, once.
      const ctaLinks = contact.querySelectorAll('a[href="/contact"]')
      expect(ctaLinks, `${slug} must close on the contact CTA`).toHaveLength(1)
      expect(textOf(ctaLinks[0]).length).toBeGreaterThan(0)
    }
  })

  it("keeps CFO/CFA and postes de transformation inside their domain", async () => {
    const installations = await fetchPage(
      domainPath("installations-electriques")
    )
    if (scenario.publishedDomains.includes("installations-electriques")) {
      expect(installations.status).toBe(200)
      const text = textOf(
        installations.document.querySelector("main") as HTMLElement
      )
      expect(
        text,
        "CFO/CFA is a prestation of the installations domain"
      ).toContain("CFO/CFA")
    }

    const infrastructures = await fetchPage(
      domainPath("infrastructures-reseaux-electriques")
    )
    if (
      scenario.publishedDomains.includes("infrastructures-reseaux-electriques")
    ) {
      expect(infrastructures.status).toBe(200)
      const text = textOf(
        infrastructures.document.querySelector("main") as HTMLElement
      )
      expect(
        text,
        "postes de transformation is a prestation of the networks domain"
      ).toMatch(/postes de transformation/i)
    }
  })

  it("renders no photo block beyond a cleared related-Réalisation tile (#156/#159)", async () => {
    for (const slug of publishedContentDomains()) {
      const page = await fetchPage(domainPath(slug))
      const { main } = assertCanonicalDocument(page)
      const relatedBand = bandByEyebrow(main, "Réalisations")

      // #156 "Domaine d’activité detail" adds the related Réalisation band
      // (#159): a rights-cleared cover inside a related tile is legitimate.
      // Outside that band the Domaine page still has no photo block.
      for (const selector of ["img", "figure", "picture"]) {
        const inRelated = new Set(relatedBand?.querySelectorAll(selector) ?? [])
        const outsideRelated = [...main.querySelectorAll(selector)].filter(
          (element) => !inRelated.has(element)
        )
        expect(
          outsideRelated,
          `${slug} must not render a ${selector} block outside the related band`
        ).toHaveLength(0)
      }

      const headings = [...headingsOf(main, "h2"), ...headingsOf(main, "h3")]
      expect(
        headings.filter((heading) =>
          /photos?|réalisations associées|galerie/i.test(heading)
        ),
        `${slug} must not render a photo or associated-réalisations heading`
      ).toEqual([])

      expect(
        textOf(main),
        `${slug} must not fill the omitted blocks with placeholder copy`
      ).not.toMatch(
        /bientôt|à venir|prochainement|lorem ipsum|placeholder|en construction/i
      )
    }
  })

  it("omits raw links to a closed Rubrique from a published domain while keeping public links", async () => {
    // installations-electriques is public in every fixture scenario; its raw
    // DomainDocument carries a fixture-only link to the always-non-public
    // Références et partenaires rubrique (#203/#206). The Publication reader
    // strips it before rendering; the public contact link stays.
    const page = await fetchPage(domainPath("installations-electriques"))
    expect(page.status).toBe(200)
    const { main } = assertCanonicalDocument(page)

    expect(
      page.html,
      "a closed Rubrique href must never reach the rendered domain HTML"
    ).not.toContain("/references-et-partenaires")
    expect(
      page.html,
      "a closed Rubrique label must never reach the rendered domain HTML"
    ).not.toContain("Références et partenaires")
    expect(
      main.querySelectorAll('a[href="/contact"]').length,
      "the public contact action remains on the domain page"
    ).toBeGreaterThan(0)
  })
})

describe(`domaine pages — related Réalisations band (${scenario.name})`, () => {
  /** The related band is the one whose SectionBand eyebrow is Réalisations. */
  function relatedBand(main: HTMLElement): HTMLElement | undefined {
    return bandByEyebrow(main, "Réalisations")
  }

  it("shows the published completed Réalisations of this Domaine as image-led cards", async () => {
    for (const slug of publishedContentDomains()) {
      const page = await fetchPage(domainPath(slug))
      const { main } = assertCanonicalDocument(page)
      const expected = relatedRoutesFor(slug)
      const expectedRealisations = relatedRealisationsFor(slug)
      const band = relatedBand(main)

      if (expected.length === 0) {
        // The band is omitted without a match — never an empty carousel and
        // never a placeholder. The card system leaves no empty shell behind.
        expect(
          band,
          `${slug} must omit the related band without a match`
        ).toBeUndefined()
        expect(
          main.querySelectorAll(
            '[data-slot="card-carousel"], [data-slot="feature-card"]'
          ),
          `${slug} must not render an empty card carousel`
        ).toHaveLength(0)
        expect(
          main.querySelectorAll(
            '[data-slot="tile"], [data-slot="tile-grid"], [data-slot="domain-tile"]'
          ),
          `${slug} must not render a retired tile placeholder`
        ).toHaveLength(0)
        expect(
          textOf(main),
          `${slug} must not fill the absent related band with placeholder copy`
        ).not.toMatch(
          /Réalisations dans ce domaine|aucune réalisation|bientôt/i
        )
        continue
      }

      expect(
        band,
        `${slug} must render the related band when a match exists`
      ).toBeDefined()
      if (!band) throw new Error(`missing related band on ${slug}`)

      const heading = band.querySelector('[data-slot="section-band-claim"]')
      expect(
        heading?.tagName,
        "the related band is an h2 after the page h1"
      ).toBe("H2")
      expect(textOf(heading as HTMLElement)).toBe(
        "Réalisations dans ce domaine"
      )
      expect(band.getAttribute("aria-labelledby")).toBe(
        heading?.getAttribute("id")
      )
      expect(
        band.querySelectorAll('[data-slot="section-band-eyebrow"]'),
        "the related band uses the shared section header grammar"
      ).toHaveLength(1)

      const sections = sectionsOf(main)
      const header = sections[0]
      const methods = sections[3]
      const contact = sections[sections.length - 1]
      expect(
        sections.indexOf(band),
        "related band is after the methods band"
      ).toBeGreaterThan(sections.indexOf(methods))
      expect(
        sections.indexOf(band),
        "related band is before the closing CTA"
      ).toBeLessThan(sections.indexOf(contact))
      expect(sections.indexOf(header)).toBe(0)

      const carousel = band.querySelector('[data-slot="card-carousel"]')
      expect(
        carousel,
        "the related band uses the shared CardCarousel"
      ).not.toBeNull()
      expect(carousel?.getAttribute("role")).toBe("region")
      expect(carousel?.getAttribute("aria-roledescription")).toBe("carrousel")
      expect(carousel?.getAttribute("aria-label")).toBe(
        "Réalisations dans ce domaine — cartes"
      )
      expect(
        carousel?.querySelector('[data-slot="card-carousel-track"]')?.tagName
      ).toBe("UL")
      expect(
        band.querySelector('[data-slot="tile-grid"], [data-slot="tile"]'),
        "the old tile grid is retired from the related band"
      ).toBeNull()

      const cards = [...band.querySelectorAll('[data-slot="feature-card"]')]
      expect(
        cards.length,
        `${slug} shows at most three related cards`
      ).toBeLessThanOrEqual(3)
      expect(
        cards,
        `${slug} shows exactly the matching related Réalisation(s)`
      ).toHaveLength(expected.length)

      cards.forEach((card, index) => {
        const item = expectedRealisations[index]
        expect(card.tagName).toBe("ARTICLE")

        const title = card.querySelector('[data-slot="feature-card-title"]')
        expect(title?.tagName).toBe("H3")
        expect(textOf(title as HTMLElement)).toBe(item.title)

        const eyebrow = textOf(
          card.querySelector(
            '[data-slot="feature-card-eyebrow"]'
          ) as HTMLElement
        )
        expect(eyebrow).toContain(item.domaineTitre)
        if (item.maitreOuvrage) {
          expect(eyebrow).toContain(item.maitreOuvrage)
        }
        expect(eyebrow).toContain(String(item.annee))
        expect(eyebrow).not.toContain("En cours")

        expect(
          textOf(
            card.querySelector(
              '[data-slot="feature-card-description"]'
            ) as HTMLElement
          )
        ).toBe(item.scope)

        const media = card.querySelector('[data-slot="feature-card-media"]')
        if (item.media) {
          expect(
            media?.querySelectorAll("img"),
            "a rights-cleared cover renders as the full-bleed card image"
          ).toHaveLength(1)
          expect(media?.querySelector("img")?.getAttribute("alt")).toBeTruthy()
        } else {
          expect(media?.querySelectorAll("img")).toHaveLength(0)
          expect(
            media?.querySelectorAll('svg[aria-hidden="true"]'),
            "no cleared cover → the original HAY2010 Domaine art"
          ).toHaveLength(1)
        }

        const actions = [
          ...card.querySelectorAll('[data-slot="feature-card-actions"] a'),
        ]
        expect(actions, "a related card carries two actions").toHaveLength(2)
        expect(actions[0].getAttribute("href")).toBe(expected[index])
        expect(textOf(actions[0])).toBe("Voir la réalisation")
        expect(actions[0].getAttribute("data-variant")).toBe("primary")
        expect(actions[0].getAttribute("data-tone")).toBe("inverse")
        expect(actions[0].getAttribute("aria-label")).toBe(
          `Voir la réalisation : ${item.title}`
        )
        expect(actions[1].getAttribute("href")).toBe("/contact")
        expect(textOf(actions[1])).toBe("Nous contacter")
        expect(actions[1].getAttribute("data-variant")).toBe("secondary")
        expect(actions[1].getAttribute("data-tone")).toBe("inverse")
      })

      const dots = band.querySelectorAll('[data-slot="card-carousel-dot"]')
      if (expected.length > 1) {
        expect(dots).toHaveLength(expected.length)
        expect(dots[0].getAttribute("aria-current")).toBe("true")
      } else {
        expect(dots).toHaveLength(0)
        expect(
          band.querySelector('[data-slot="card-carousel-next"]')
        ).toBeNull()
      }
      expect(textOf(band).length).toBeGreaterThan(40)
    }
  })

  it("never renders an empty related carousel and keeps every card intact", async () => {
    for (const path of [
      DOMAINES_INDEX,
      ...publishedContentDomains().map(domainPath),
    ]) {
      const page = await fetchPage(path)
      const { main } = assertCanonicalDocument(page)

      expect(
        main.querySelectorAll(
          '[data-slot="tile"], [data-slot="tile-grid"], [data-slot="domain-tile"]'
        ),
        `${path} never carries the retired card markup`
      ).toHaveLength(0)

      for (const band of bandsOf(main)) {
        // #156 "Fixed sequences": a Bloc whose content is absent is omitted.
        expect(
          textOf(band).trim().length,
          `${path} must not render an empty band`
        ).toBeGreaterThan(0)
        const claim = band.querySelector('[data-slot="section-band-claim"]')
        if (claim) {
          expect(
            textOf(claim).length,
            `${path} band claim must not be empty`
          ).toBeGreaterThan(0)
        }
        for (const carousel of band.querySelectorAll(
          '[data-slot="card-carousel"]'
        )) {
          const cards = carousel.querySelectorAll('[data-slot="feature-card"]')
          expect(
            cards.length,
            `${path} must not render an empty card carousel`
          ).toBeGreaterThan(0)
          expect(
            carousel.querySelectorAll('[data-slot="card-carousel-slide"]')
              .length
          ).toBe(cards.length)
        }
        for (const card of band.querySelectorAll(
          '[data-slot="feature-card"]'
        )) {
          const actions = card.querySelectorAll(
            '[data-slot="feature-card-actions"] a'
          )
          expect(actions).toHaveLength(2)
          expect(actions[0].getAttribute("data-variant")).toBe("primary")
          expect(actions[1].getAttribute("data-variant")).toBe("secondary")
          expect(
            card.querySelector('[data-slot="feature-card-media"]')
          ).not.toBeNull()
        }
      }
    }
  })
})

describe(`domaines d’activité — gates, claims and metadata (${scenario.name})`, () => {
  it("gives the index and each published domain page a unique title, description and canonical URL", async () => {
    const paths = [DOMAINES_INDEX, ...publishedContentDomains().map(domainPath)]
    const titles: string[] = []
    const descriptions: string[] = []
    const canonicals: string[] = []

    for (const path of paths) {
      const page = await fetchPage(path)
      expect(page.status, `${path} must be served`).toBe(200)
      const document = assertCanonicalDocument(page)

      // One canonical, absolute, on the apex origin, without a trailing slash.
      const canonicalLinks = page.document.querySelectorAll(
        'link[rel="canonical"]'
      )
      expect(
        canonicalLinks,
        `${path} must carry exactly one canonical`
      ).toHaveLength(1)
      const href = canonicalLinks[0].getAttribute("href") ?? ""
      expect(href, `${path} canonical must be the apex URL`).toBe(
        `${SITEMAP_ORIGIN}${path}`
      )
      expect(
        href.endsWith("/"),
        `${path} canonical must not end with a slash`
      ).toBe(false)

      // One HAY2010 suffix, French, within the SEO title bound (#32 completes).
      expect(document.title, `${path} title must carry the brand`).toContain(
        "HAY2010"
      )
      expect(document.title.length, `${path} title length`).toBeLessThanOrEqual(
        65
      )
      expect(isFrench(document.title), `${path} title must be French`).toBe(
        true
      )

      // Description: unique, French, within the SEO length bounds.
      expect(
        document.description.length,
        `${path} description length`
      ).toBeGreaterThanOrEqual(100)
      expect(
        document.description.length,
        `${path} description length`
      ).toBeLessThanOrEqual(170)
      expect(
        isFrench(document.description),
        `${path} description must be French`
      ).toBe(true)

      titles.push(document.title)
      descriptions.push(document.description)
      canonicals.push(href)
    }

    expect(new Set(titles).size, "titles must be unique per page").toBe(
      paths.length
    )
    expect(
      new Set(descriptions).size,
      "descriptions must be unique per page"
    ).toBe(paths.length)
    expect(new Set(canonicals).size, "canonicals must be unique per page").toBe(
      paths.length
    )
  })

  it("prints no ONEE agrément wording on any published page while the certificate gate is closed", async () => {
    // The fact is approved but gated: it may appear only once both ONEE
    // certificates are filed (facts register §2.2/§8, seo doc §3.3). This walks
    // the whole published route matrix so a later page ticket cannot leak it.
    for (const route of scenario.openRoutes) {
      const page = await fetchPage(route)
      expect(page.status, `${route} must be served`).toBe(200)
      const { main } = assertCanonicalDocument(page)

      expect(
        textOf(main),
        `${route} must not print the gated ONEE agrément claim`
      ).not.toMatch(/ONEE|agrément|entreprise agréée/i)
    }
  })

  it("keeps gated domains out of the sitemap and the published ones in it", async () => {
    const paths = await fetchSitemapPaths()

    // Every published content domain page is listed…
    for (const slug of publishedContentDomains()) {
      expect(paths, `${slug} belongs in the sitemap`).toContain(
        domainPath(slug)
      )
    }
    // …the index too…
    expect(paths, "the domain index belongs in the sitemap").toContain(
      DOMAINES_INDEX
    )

    // …and a domain whose gate is closed is never listed.
    for (const slug of TIER_GATED_DOMAINS) {
      if (scenario.publishedDomains.includes(slug)) continue
      expect(
        paths,
        `gated domain ${slug} must stay out of the sitemap`
      ).not.toContain(domainPath(slug))
    }
  })

  it("keeps the gated claims vocabulary out of the published domain pages", async () => {
    // The tier-gated domains are a P2 simulation in p2/p3; the vocabulary is
    // gated only while those domains are actually withheld (DEV-005).
    const tierGatesClosed = TIER_GATED_DOMAINS.every(
      (slug) => !scenario.publishedDomains.includes(slug)
    )
    if (!tierGatesClosed) return

    const routes = [
      DOMAINES_INDEX,
      ...publishedContentDomains().map(domainPath),
    ]
    for (const route of routes) {
      const page = await fetchPage(route)
      const text = textOf(page.document.querySelector("main") as HTMLElement)
      expect(text, `${route} must not mention Solaire while gated`).not.toMatch(
        /solaire|photovoltaïque|énergies renouvelables/i
      )
    }
  })
})

/* ------------------------------------------------------------------------- *
 * #62 — rows, closing CTA and the shared fluid shell.
 *
 * These assertions read the served document and the compiled stylesheet. The
 * stylesheet is minified to a few long lines, so the local helpers below count
 * braces instead of guessing which rule a declaration belongs to; that is what
 * lets a test say "the arrow glides inside a fine-pointer block, under the
 * reduced-motion opt-in" rather than assert a class list.
 * ------------------------------------------------------------------------- */

/** Class tokens of a served element. */
function classTokens(element: HTMLElement): string[] {
  return (element.getAttribute("class") ?? "").split(/\s+/).filter(Boolean)
}

/** The utility a responsive/state token applies (`lg:pt-24` → `pt-24`). */
function baseUtility(token: string): string {
  return token.split(":").pop() ?? token
}

/** Class tokens of `<main>` that bypass the shared layout and type scale. */
function legacyUtilities(main: HTMLElement): string[] {
  const legacy: string[] = []
  for (const element of main.querySelectorAll("[class]")) {
    // The shared Button primitive owns its own label size and hit area.
    if (element.closest('[data-slot="button"]')) continue
    // The shared FeatureCard / CardCarousel / SectionBand / SpecList
    // primitives own their own internal spacing and label sizes; they are the
    // shared grammar, not a page-local ladder.
    if (
      element.closest(
        '[data-slot="feature-card"], [data-slot="card-carousel"], [data-slot="section-band"], [data-slot="spec-list"]'
      )
    ) {
      continue
    }
    for (const token of classTokens(element)) {
      const utility = baseUtility(token)
      if (
        // Hard-coded page width or inline gutter from the retired ladder.
        /^max-w-\[1440px\]$/.test(utility) ||
        /^px-(?:\d|\[)/.test(utility) ||
        // Block/side spacing and rules must be logical (mbs/pbs/border-bs…).
        /^(?:m[trbl]|p[trbl])-/.test(utility) ||
        /^border-[trbl](?:-|$)/.test(utility) ||
        /^(?:top|right|bottom|left)-/.test(utility) ||
        // Arbitrary or small text sizes bypass the zoom-safe role tokens.
        /^text-\[/.test(utility) ||
        /^text-(?:sm|xs)$/.test(utility)
      ) {
        legacy.push(token)
      }
    }
  }
  return legacy
}

describe(`domaines d’activité — index cards (${scenario.name})`, () => {
  it("renders each published domain as an image-led card in the shared carousel", async () => {
    const page = await fetchPage(DOMAINES_INDEX)
    const { main } = assertCanonicalDocument(page)
    const carousel = main.querySelector('[data-slot="card-carousel"]')
    expect(carousel, "the index uses the shared CardCarousel").not.toBeNull()
    expect(carousel?.getAttribute("role")).toBe("region")
    expect(carousel?.getAttribute("aria-roledescription")).toBe("carrousel")
    expect(carousel?.getAttribute("aria-label")).toBe(
      "Domaines d’activité — cartes"
    )
    expect(carousel?.getAttribute("data-count")).toBe(
      String(scenario.publishedDomains.length)
    )
    const track = carousel?.querySelector('[data-slot="card-carousel-track"]')
    expect(track?.tagName).toBe("UL")
    expect(track?.getAttribute("tabindex")).toBe("0")
    const slides =
      carousel?.querySelectorAll('[data-slot="card-carousel-slide"]') ?? []
    expect(slides).toHaveLength(scenario.publishedDomains.length)

    const cards = [...main.querySelectorAll('[data-slot="feature-card"]')]
    expect(
      cards,
      `one image-led card per published domain of ${scenario.name}`
    ).toHaveLength(scenario.publishedDomains.length)
    expect(
      main.querySelectorAll(
        '[data-slot="domain-tile"], [data-slot="domain-tile-grid"], [data-slot="tile"], [data-slot="tile-grid"]'
      ),
      "the retired tile catalogue leaves no DOM behind"
    ).toHaveLength(0)

    cards.forEach((card, index) => {
      const slug = scenario.publishedDomains[index]
      const title = DOMAIN_TITLES[slug]
      expect(card.tagName).toBe("ARTICLE")
      expect(slides[index]?.querySelector('[data-slot="feature-card"]')).toBe(
        card
      )

      const heading = card.querySelector('[data-slot="feature-card-title"]')
      expect(
        heading?.tagName,
        "the index card title is an h2 under the page h1"
      ).toBe("H2")
      expect(textOf(heading as HTMLElement)).toBe(title)
      expect(
        textOf(
          card.querySelector(
            '[data-slot="feature-card-eyebrow"]'
          ) as HTMLElement
        )
      ).toBe(`Domaine d’activité · ${String(index + 1).padStart(2, "0")}`)

      const description = card.querySelector(
        '[data-slot="feature-card-description"]'
      )
      if (description) {
        expect(textOf(description as HTMLElement).length).toBeGreaterThan(20)
      }

      const media = card.querySelector('[data-slot="feature-card-media"]')
      expect(media, "the artwork fills the card").not.toBeNull()
      expect(media?.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(1)
      expect(
        media?.querySelectorAll("img, picture, video, iframe")
      ).toHaveLength(0)

      const actions = [
        ...card.querySelectorAll('[data-slot="feature-card-actions"] a'),
      ]
      expect(
        actions,
        "a domain card pairs a primary and a light secondary"
      ).toHaveLength(2)
      expect(textOf(actions[0])).toBe("Découvrir le domaine")
      expect(actions[0].getAttribute("href")).toBe(domainPath(slug))
      expect(actions[0].getAttribute("data-variant")).toBe("primary")
      expect(actions[0].getAttribute("data-tone")).toBe("inverse")
      expect(actions[0].getAttribute("aria-label")).toBe(
        `Découvrir le domaine : ${title}`
      )
      expect(textOf(actions[1])).toBe("Nous contacter")
      expect(actions[1].getAttribute("href")).toBe("/contact")
      expect(actions[1].getAttribute("data-variant")).toBe("secondary")
      expect(actions[1].getAttribute("data-tone")).toBe("inverse")
      expect(actions[1].getAttribute("aria-label")).toBe(
        `Nous contacter : ${title}`
      )
    })

    const dots = [...main.querySelectorAll('[data-slot="card-carousel-dot"]')]
    expect(dots).toHaveLength(scenario.publishedDomains.length)
    dots.forEach((dot, index) => {
      expect(dot.getAttribute("aria-label")).toBe(
        `Afficher ${DOMAIN_TITLES[scenario.publishedDomains[index]]}`
      )
    })
    expect(dots[0].getAttribute("aria-current")).toBe("true")
    expect(
      main
        .querySelector('[data-slot="card-carousel-prev"]')
        ?.hasAttribute("disabled")
    ).toBe(true)
  })

  it("compiles the shared card hover, keyboard focus and reduced-motion guards", async () => {
    const page = await fetchPage(DOMAINES_INDEX)
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")

    expect(
      css,
      "the retired tile selectors are removed from the stylesheet"
    ).not.toMatch(
      /data-slot=["']?(?:domain-tile|domain-tile-grid|tile|tile-grid|info-card|info-card-group)["']?/u
    )
    expect(css, "the served CSS carries a 2 px focus ring").toMatch(
      /:focus-visible\s*\{[^}]*outline:\s*2px solid/
    )
    expect(css, "the focus ring is offset by 2 px").toMatch(
      /:focus-visible\s*\{[^}]*outline-offset:\s*2px/
    )

    const fineHover = mediaBlockBodies(
      css,
      /\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)/
    ).join("\n")
    expect(fineHover, "the card artwork scales in on a fine pointer").toMatch(
      /\.feature-card:hover\s+\.feature-card__media\s*\{[^}]*transform:\s*scale\(1\.025\)/
    )
    expect(fineHover, "the arrow button brightens on a fine pointer").toMatch(
      /\.feature-carousel__arrow:hover:not\(:disabled\)\s*\{[^}]*background-color:\s*var\(--color-surface\)/
    )

    const motionSafe = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*no-preference\)/
    ).join("\n")
    expect(motionSafe, "the artwork transition is opt-in motion").toMatch(
      /\.feature-card__media\s*\{[^}]*transition:\s*transform\s+(?:600ms|\.6s|0\.6s)\s+var\(--ease-out\)/
    )
    expect(
      motionSafe,
      "the rail scrolls smoothly only when motion is welcome"
    ).toMatch(/\.feature-carousel__track\s*\{[^}]*scroll-behavior:\s*smooth/)

    const reduced = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*reduce\)/
    ).join("\n")
    expect(reduced, "the artwork stands still under reduced motion").toMatch(
      /\.feature-card:hover\s+\.feature-card__media\s*\{[^}]*transform:\s*none/
    )
    expect(reduced).not.toContain("scroll-behavior: smooth")
  })
})

describe(`domaine pages — closing CTA (${scenario.name})`, () => {
  it("closes every detail page on the shared ink-band primary link button", async () => {
    // The default pill height is 44 px: `--spacing` is .25 rem, × 11. The
    // rendered target is measured by the browser audit; over HTTP the spacing
    // unit itself is the observable contract.
    const indexPage = await fetchPage(DOMAINES_INDEX)
    const css = (await fetchStylesheets(indexPage))
      .map((stylesheet) => stylesheet.text)
      .join("\n")
    expect(css, "the spacing unit must be .25 rem").toMatch(
      /--spacing:\s*(?:0?\.25rem|4px)/
    )

    for (const slug of publishedContentDomains()) {
      const page = await fetchPage(domainPath(slug))
      const { main } = assertCanonicalDocument(page)
      const sections = sectionsOf(main)
      const contact = sections[sections.length - 1]

      // The band keeps its accessible name and its landmark wiring.
      expect(
        contact.getAttribute("aria-labelledby"),
        `${slug} closing band must stay labelled`
      ).toBe("domaine-contact")

      const cta = contact.querySelector('a[data-slot="button"]')
      expect(
        cta,
        `${slug} closing CTA must be the shared Button primitive as a link`
      ).not.toBeNull()
      // ADR-0009 §4: the closing band is near-black; the primary button uses
      // the inverse tone (electric blue, white label) and is text-only.
      expect(
        cta?.getAttribute("data-variant"),
        `${slug} closing band needs the primary variant`
      ).toBe("primary")
      expect(
        cta?.getAttribute("data-tone"),
        `${slug} closing band needs the inverse tone`
      ).toBe("inverse")
      expect(cta?.getAttribute("href")).toBe("/contact")
      expect(cta?.rawTagName, `${slug} CTA must stay a semantic link`).toBe("a")
      expect(
        cta?.querySelector('svg[data-icon="inline-end"]'),
        `${slug} filled CTA is text-only (ADR-0009 §4)`
      ).toBeNull()
      expect(
        textOf(cta as HTMLElement),
        `${slug} CTA must not fall back to a text arrow glyph`
      ).not.toMatch(/[→➔➜⟶]/)

      // The closing CTA stays a navigation link; the only buttons on the page
      // are the shared carousel's arrows and dots when a related band renders
      // more than one card.
      for (const button of main.querySelectorAll("button")) {
        expect(
          button.closest('[data-slot="card-carousel"]'),
          `${slug} has no page button outside the card carousel`
        ).not.toBeNull()
        expect(button.getAttribute("type")).toBe("button")
        expect(button.getAttribute("aria-label")).toBeTruthy()
      }
    }
  })
})

describe(`domaines d’activité — shared fluid shell (${scenario.name})`, () => {
  it("serves the index and every detail page on the fluid shell and type scale", async () => {
    const paths = [DOMAINES_INDEX, ...publishedContentDomains().map(domainPath)]

    for (const path of paths) {
      const page = await fetchPage(path)
      const { main } = assertCanonicalDocument(page)
      const html = main.outerHTML
      const css = (await fetchStylesheets(page))
        .map((stylesheet) => stylesheet.text)
        .join("\n")

      // #156 "Page grammar" / ADR-0007: the template is a stack of Band
      // surfaces, not one wrapping article shell. Every content band's inner
      // shell carries the same page width, fluid gutter and section rhythm;
      // the element's compiled declarations are the contract. The 2026-12-20
      // amendment gives the opening Domaine hero its own full-bleed stage, so
      // only its copy layer carries the shared page width and gutter.
      const bands = bandsOf(main)
      expect(
        bands.length,
        `${path} composes the Trame from Band surfaces`
      ).toBeGreaterThan(0)
      for (const band of bands) {
        if (band.querySelector('[data-slot="domain-hero-stage"]')) {
          const heroCopy = band.querySelector('[data-slot="domain-hero-copy"]')
          expect(
            heroCopy,
            `${path} hero must carry its copy shell`
          ).not.toBeNull()
          const copy = elementDeclarations(css, heroCopy as HTMLElement)
          expect(
            copy.get("max-width"),
            `${path} hero copy must use the shared page width`
          ).toBe("var(--container-page)")
          expect(
            copy.get("padding-inline"),
            `${path} hero copy must use the fluid gutter`
          ).toBe("var(--spacing-gutter)")
          continue
        }
        const shellElement = elementChildren(band)[0]
        expect(shellElement, `${path} band must carry its shell`).toBeDefined()
        const shell = elementDeclarations(css, shellElement)
        expect(
          shell.get("max-width"),
          `${path} must use the shared page width`
        ).toBe("var(--container-page)")
        expect(
          shell.get("padding-inline"),
          `${path} must use the fluid gutter`
        ).toBe("var(--spacing-gutter)")
        expect(
          shell.get("padding-block"),
          `${path} must use the section rhythm`
        ).toBe("var(--spacing-section)")
      }

      // The page title belongs to the shared display role.
      const h1 = main.querySelector("h1")
      expect(h1, `${path} must carry one h1`).not.toBeNull()
      expect(
        elementDeclarations(css, h1 as HTMLElement).get("font-size"),
        `${path} h1 must use the shared display role`
      ).toBe("var(--text-display)")

      // No return to the retired hard-coded ladder, bare-vw clamps or 14 px
      // prose: every size comes from a rem-bounded role token (or the Button).
      expect(html, `${path} must not hard-code the 1440 px width`).not.toMatch(
        /max-w-\[1440px\]/
      )
      expect(
        html,
        `${path} must not use a bare viewport-width clamp`
      ).not.toMatch(/text-\[[^\]]*\bvw\b[^\]]*\]/)
      expect(
        legacyUtilities(main),
        `${path} must use the shared fluid/layout and type utilities`
      ).toEqual([])
    }

    // Prestation step numerals are tabular so the numbered lists align.
    for (const slug of publishedContentDomains()) {
      const page = await fetchPage(domainPath(slug))
      const { main } = assertCanonicalDocument(page)
      const css = (await fetchStylesheets(page))
        .map((stylesheet) => stylesheet.text)
        .join("\n")
      const steps = main.querySelectorAll('[data-slot="prestation-step"]')
      expect(
        steps.length,
        `${slug} must number each confirmed prestation`
      ).toBeGreaterThanOrEqual(3)
      for (const step of steps) {
        const stepDeclarations = elementDeclarations(css, step)
        expect(
          resolveCssVars(
            css,
            stepDeclarations.get("font-variant-numeric") ?? "",
            stepDeclarations
          ),
          `${slug} prestation step numerals are tabular`
        ).toContain("tabular-nums")
      }
    }
  })
})
