import type { HTMLElement } from "node-html-parser"
import { describe, expect, it } from "vitest"

import {
  assertCanonicalDocument,
  elementDeclarations,
  fetchPage,
  fetchSitemapPaths,
  fetchStylesheets,
  isFrench,
  mediaBlockBodies,
  resolveCssVars,
  SITEMAP_ORIGIN,
  textOf,
} from "./helpers"
import { scenario } from "./scenarios"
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
  "infrastructures-reseaux-electriques": "Infrastructures et réseaux électriques",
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
  return P1_CONTENT_DOMAINS.filter((slug) => scenario.publishedDomains.includes(slug))
}

/** Section elements of `<main>`, in document order. */
function sectionsOf(main: HTMLElement): HTMLElement[] {
  return main.querySelectorAll("section")
}

/** Collapsed text of every `h2`/`h3` under an element. */
function headingsOf(element: HTMLElement, selector: "h2" | "h3"): string[] {
  return element.querySelectorAll(selector).map((heading) => textOf(heading))
}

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
      expect(headings, `${slug} must render exactly the CDC trame`).toHaveLength(4)
      expect(headings.slice(0, TRAME_HEADINGS.length), `${slug} trame order`).toEqual([
        ...TRAME_HEADINGS,
      ])
      // The last trame section is the contact CTA, phrased as a question.
      expect(headings[3], `${slug} contact CTA must be phrased as a question`).toMatch(
        /projet|installation|réseau/i
      )
      expect(headings[3], `${slug} contact CTA must end with a question mark`).toMatch(
        /\?$/
      )
    }
  })

  it("renders presentation and needs, confirmed prestations and methods from content", async () => {
    for (const slug of publishedContentDomains()) {
      const page = await fetchPage(domainPath(slug))
      const { main } = assertCanonicalDocument(page)
      const sections = sectionsOf(main)
      expect(sections, `${slug} must render one section per trame block`).toHaveLength(4)

      const [presentation, prestations, methods, contact] = sections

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
      expect(
        headingsOf(methods, "h3").length,
        `${slug} must detail its methods, means and competences`
      ).toBeGreaterThanOrEqual(3)

      // 4. Contact CTA: the cleared contact route, once.
      const ctaLinks = contact.querySelectorAll('a[href="/contact"]')
      expect(ctaLinks, `${slug} must close on the contact CTA`).toHaveLength(1)
      expect(textOf(ctaLinks[0]).length).toBeGreaterThan(0)
    }
  })

  it("keeps CFO/CFA and postes de transformation inside their domain", async () => {
    const installations = await fetchPage(domainPath("installations-electriques"))
    if (scenario.publishedDomains.includes("installations-electriques")) {
      expect(installations.status).toBe(200)
      const text = textOf(installations.document.querySelector("main") as HTMLElement)
      expect(text, "CFO/CFA is a prestation of the installations domain").toContain(
        "CFO/CFA"
      )
    }

    const infrastructures = await fetchPage(domainPath("infrastructures-reseaux-electriques"))
    if (scenario.publishedDomains.includes("infrastructures-reseaux-electriques")) {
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

  it("omits the photo and associated-réalisations blocks instead of faking them", async () => {
    for (const slug of publishedContentDomains()) {
      const page = await fetchPage(domainPath(slug))
      const { main } = assertCanonicalDocument(page)

      // DEV-006: no photo block and no associated-réalisations block at P1.
      for (const selector of ["img", "figure", "picture"]) {
        expect(
          main.querySelectorAll(selector),
          `${slug} must not render a ${selector} block (DEV-006)`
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
      ).not.toMatch(/bientôt|à venir|prochainement|lorem ipsum|placeholder|en construction/i)
    }
  })
})

describe(`domaines d’activité — gates, claims and metadata (${scenario.name})`, () => {
  it("gives the index and each published domain page a unique title, description and canonical URL", async () => {
    const paths = [
      DOMAINES_INDEX,
      ...publishedContentDomains().map(domainPath),
    ]
    const titles: string[] = []
    const descriptions: string[] = []
    const canonicals: string[] = []

    for (const path of paths) {
      const page = await fetchPage(path)
      expect(page.status, `${path} must be served`).toBe(200)
      const document = assertCanonicalDocument(page)

      // One canonical, absolute, on the apex origin, without a trailing slash.
      const canonicalLinks = page.document.querySelectorAll('link[rel="canonical"]')
      expect(canonicalLinks, `${path} must carry exactly one canonical`).toHaveLength(1)
      const href = canonicalLinks[0].getAttribute("href") ?? ""
      expect(href, `${path} canonical must be the apex URL`).toBe(
        `${SITEMAP_ORIGIN}${path}`
      )
      expect(href.endsWith("/"), `${path} canonical must not end with a slash`).toBe(
        false
      )

      // One HAY2010 suffix, French, within the SEO title bound (#32 completes).
      expect(document.title, `${path} title must carry the brand`).toContain("HAY2010")
      expect(document.title.length, `${path} title length`).toBeLessThanOrEqual(65)
      expect(isFrench(document.title), `${path} title must be French`).toBe(true)

      // Description: unique, French, within the SEO length bounds.
      expect(document.description.length, `${path} description length`).toBeGreaterThanOrEqual(
        100
      )
      expect(
        document.description.length,
        `${path} description length`
      ).toBeLessThanOrEqual(170)
      expect(isFrench(document.description), `${path} description must be French`).toBe(
        true
      )

      titles.push(document.title)
      descriptions.push(document.description)
      canonicals.push(href)
    }

    expect(new Set(titles).size, "titles must be unique per page").toBe(paths.length)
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
      expect(paths, `${slug} belongs in the sitemap`).toContain(domainPath(slug))
    }
    // …the index too…
    expect(paths, "the domain index belongs in the sitemap").toContain(DOMAINES_INDEX)

    // …and a domain whose gate is closed is never listed.
    for (const slug of TIER_GATED_DOMAINS) {
      if (scenario.publishedDomains.includes(slug)) continue
      expect(paths, `gated domain ${slug} must stay out of the sitemap`).not.toContain(
        domainPath(slug)
      )
    }
  })

  it("keeps the gated claims vocabulary out of the published domain pages", async () => {
    // The tier-gated domains are a P2 simulation in p2/p3; the vocabulary is
    // gated only while those domains are actually withheld (DEV-005).
    const tierGatesClosed = TIER_GATED_DOMAINS.every(
      (slug) => !scenario.publishedDomains.includes(slug)
    )
    if (!tierGatesClosed) return

    const routes = [DOMAINES_INDEX, ...publishedContentDomains().map(domainPath)]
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

/** Attribute selector for a `data-slot` hook, quoted or not in the minified CSS. */
function slotSelector(slot: string): string {
  return `\\[data-slot=["']?${slot}["']?\\]`
}

/** Class tokens of a served element. */
function classTokens(element: HTMLElement): string[] {
  return (element.getAttribute("class") ?? "").split(/\s+/).filter(Boolean)
}

/** The utility a responsive/state token applies (`lg:pt-24` → `pt-24`). */
function baseUtility(token: string): string {
  return token.split(":").pop() ?? token
}

/** Declarations of the first rule whose selector matches, wherever it sits. */
function ruleBody(css: string, selector: RegExp): string | null {
  const match = selector.exec(css)
  if (!match) return null
  const open = css.indexOf("{", match.index)
  if (open === -1) return null
  let depth = 1
  let index = open + 1
  while (index < css.length && depth > 0) {
    if (css[index] === "{") depth += 1
    else if (css[index] === "}") depth -= 1
    index += 1
  }
  return css.slice(open + 1, index - 1)
}

/** Class tokens of `<main>` that bypass the shared layout and type scale. */
function legacyUtilities(main: HTMLElement): string[] {
  const legacy: string[] = []
  for (const element of main.querySelectorAll("[class]")) {
    // The shared Button primitive owns its own label size and hit area.
    if (element.closest('[data-slot="button"]')) continue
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

describe(`domaines d’activité — index rows (${scenario.name})`, () => {
  it("makes each row one full-area heading link with a vector arrow and tabular numeral", async () => {
    const page = await fetchPage(DOMAINES_INDEX)
    const { main } = assertCanonicalDocument(page)
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")
    const rows = main.querySelectorAll('[data-slot="domaines-index-row"]')

    expect(
      rows,
      `one row per published domain of ${scenario.name}`
    ).toHaveLength(scenario.publishedDomains.length)

    rows.forEach((row, index) => {
      const slug = scenario.publishedDomains[index]

      // One link, on the title, extended across the row by a pseudo-element:
      // the accessible name stays the domain title alone.
      const links = row.querySelectorAll("a[href]")
      expect(
        links,
        `the ${slug} row must expose exactly one link`
      ).toHaveLength(1)
      expect(links[0].getAttribute("href")).toBe(domainPath(slug))
      expect(
        textOf(links[0]),
        `the ${slug} row link must be named by the domain title`
      ).toBe(DOMAIN_TITLES[slug])
      expect(
        row.querySelector("h2 a"),
        `the ${slug} row link must sit on the title heading`
      ).not.toBeNull()

      // The glyph is gone: the arrow is the brand's stroke-matched vector.
      const arrow = row.querySelector('svg[data-icon="inline-end"]')
      expect(
        arrow,
        `the ${slug} row must carry its vector arrow`
      ).not.toBeNull()
      expect(
        arrow?.getAttribute("aria-hidden"),
        "the arrow is decorative, never part of the link name"
      ).toBe("true")
      expect(
        arrow?.getAttribute("stroke-width"),
        "the arrow uses the brand's 1.4 grid stroke"
      ).toBe("1.4")
      expect(
        textOf(row),
        `the ${slug} row must not fall back to a text arrow glyph`
      ).not.toMatch(/[→➔➜⟶]/)

      // The index numeral is decorative but tabular, so the rows align.
      const numeral = row.querySelector('[data-slot="domaines-index-numeral"]')
      expect(
        numeral,
        `the ${slug} row must carry its index numeral`
      ).not.toBeNull()
      expect(numeral?.getAttribute("aria-hidden")).toBe("true")
      expect(textOf(numeral as HTMLElement)).toBe(
        String(index + 1).padStart(2, "0")
      )
      const numeralDeclarations = elementDeclarations(
        css,
        numeral as HTMLElement
      )
      expect(
        resolveCssVars(
          css,
          numeralDeclarations.get("font-variant-numeric") ?? "",
          numeralDeclarations
        ),
        "index numerals are tabular"
      ).toContain("tabular-nums")
    })
  })

  it("compiles the row hover, press, focus ring and arrow motion as gated states", async () => {
    const page = await fetchPage(DOMAINES_INDEX)
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")
    const row = slotSelector("domaines-index-row")

    // The whole row is the target: the heading link's pseudo-element covers it.
    const overlay = ruleBody(css, new RegExp(`${row}\\s+a:{1,2}after\\s*\\{`))
    expect(
      overlay,
      "the row link must paint an overlay pseudo-element"
    ).not.toBeNull()
    expect(overlay, "the overlay must be positioned").toMatch(
      /position:\s*absolute/
    )
    expect(overlay, "the overlay must cover the whole row").toMatch(
      /inset:\s*0/
    )
    expect(overlay, "the overlay must render").toMatch(/content:\s*["']{2}/)

    // A row-level keyboard ring, on the row rather than the link box.
    const ring = ruleBody(
      css,
      new RegExp(`${row}\\s*:has\\(a:focus-visible\\)\\s*\\{`)
    )
    expect(ring, "the row must draw its own keyboard focus ring").not.toBeNull()
    expect(ring, "the row ring is 2 px").toMatch(/outline:\s*2px/)
    expect(ring, "the row ring is offset by 2 px").toMatch(
      /outline-offset:\s*2px/
    )

    // Hover belongs to a fine pointer only, and tints the row plus the arrow.
    const fineHover = mediaBlockBodies(
      css,
      /\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)/
    ).join("\n")
    expect(fineHover, "hovering the row must tint it").toMatch(
      new RegExp(`${row}:hover\\s*\\{[^}]*background-color:`)
    )
    expect(
      fineHover,
      "the row arrow must brighten to copper on fine-pointer hover"
    ).toMatch(
      new RegExp(
        `${row}:hover\\s+\\[data-icon=["']?inline-end["']?\\]\\s*\\{[^}]*color:`
      )
    )
    expect(
      fineHover,
      "the row arrow must glide 2 px forward on fine-pointer hover"
    ).toMatch(
      new RegExp(
        `${row}:hover\\s+\\[data-icon=["']?inline-end["']?\\]\\s*\\{[^}]*transform:\\s*(?:translateX|translate)\\(2px\\)`
      )
    )

    // The row answers a press, so a tap is acknowledged without hover.
    expect(css, "the row must answer a press").toMatch(
      new RegExp(`${row}:has\\(a:active\\)\\s*\\{[^}]*background-color:`)
    )

    // Motion is named, 150 ms, on the brand curve, and opt-in.
    const motionSafe = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*no-preference\)/
    ).join("\n")
    expect(
      motionSafe,
      "the row arrow animates only colour and transform"
    ).toMatch(
      new RegExp(
        `${row}[^{}]*\\[data-icon=["']?inline-end["']?\\]\\s*\\{[^}]*transition:[^}]*color[^}]*transform[^}]*\\.15s[^}]*var\\(--ease-out\\)`
      )
    )
    expect(motionSafe, "the row tint eases in over 150 ms").toMatch(
      new RegExp(
        `${row}\\s*\\{[^}]*transition:[^}]*background-color[^}]*\\.15s[^}]*var\\(--ease-out\\)`
      )
    )

    // Reduced motion keeps the arrow stationary.
    const reduced = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*reduce\)/
    ).join("\n")
    expect(
      reduced,
      "the row arrow must stand still under reduced motion"
    ).toMatch(
      new RegExp(
        `${row}:hover\\s+\\[data-icon=["']?inline-end["']?\\]\\s*\\{[^}]*transform:\\s*none`
      )
    )
  })
})

describe(`domaine pages — closing CTA (${scenario.name})`, () => {
  it("closes every detail page on the shared accent-surface link button", async () => {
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
      // ADR-0007 / trame §3 (Buttons): the four variants take their colour
      // context from `tone`, not from a colour-named variant — the orange band
      // is the primary variant in its on-accent tone.
      expect(
        cta?.getAttribute("data-variant"),
        `${slug} orange band needs the primary variant`
      ).toBe("primary")
      expect(
        cta?.getAttribute("data-tone"),
        `${slug} orange band needs the on-accent tone`
      ).toBe("on-accent")
      expect(cta?.getAttribute("href")).toBe("/contact")
      expect(cta?.rawTagName, `${slug} CTA must stay a semantic link`).toBe("a")

      // A vector arrow, not the retired text glyph.
      const arrow = cta?.querySelector('svg[data-icon="inline-end"]')
      expect(arrow, `${slug} CTA must carry a vector arrow`).not.toBeNull()
      expect(arrow?.getAttribute("stroke-width")).toBe("1.4")
      expect(
        arrow?.getAttribute("aria-hidden"),
        "the CTA arrow is decorative"
      ).toBe("true")
      expect(
        textOf(cta as HTMLElement),
        `${slug} CTA must not fall back to a text arrow glyph`
      ).not.toMatch(/[→➔➜⟶]/)

      // Page main never gains a `<button>`: the CTA is a navigation link.
      expect(
        main.querySelectorAll("button"),
        `${slug} main must not render page buttons`
      ).toHaveLength(0)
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

      // One shared shell: the page width, the fluid gutter, the section rhythm.
      // The element's compiled declarations are the contract; the utility names
      // it happens to use are not.
      const article = main.querySelector("article")
      expect(article, `${path} must keep its page article`).not.toBeNull()
      const shell = elementDeclarations(css, article as HTMLElement)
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
