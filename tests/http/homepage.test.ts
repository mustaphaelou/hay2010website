import type { HTMLElement } from "node-html-parser"
import { describe, expect, it } from "vitest"

import {
  assertCanonicalDocument,
  elementChildren,
  elementDeclarations,
  fetchPage,
  fetchStylesheets,
  findAnalyticsSignals,
  findConsentBanners,
  isFrench,
  mediaBlockBodies,
  textOf,
} from "./helpers"
import { scenario } from "./scenarios"
import { linksIn } from "./surfaces"

/**
 * Accueil over HTTP — ticket #23 acceptance:
 * - the seven CDC sections render once each, in the decided order:
 *   hero → intro → domain blocks → repères → réalisations teaser →
 *   engagements → contact CTA;
 * - the hero renders the licensed documentary image when the content carries
 *   one and the typographic ink fallback otherwise, with explicit dimensions
 *   and no stock/placeholder media;
 * - the domain blocks link only the published domain pages of the scenario;
 * - the repères band carries only facts the register clears — no invented
 *   counts, no statistics strip, no ONEE wording;
 * - the réalisations teaser keeps the `Références sur demande` fallback and
 *   links /realisations without project cards;
 * - the engagements block is text-only (qualité, sécurité, délais);
 * - no careers teaser and no news teaser exist;
 * - the contact CTA closes the page and links the published contact route;
 * - hero motion is guarded by `prefers-reduced-motion`;
 * - the metadata is unique, French, and within the SEO bounds.
 *
 * The expected wording comes from the decided documents
 * (docs/homepage/README.md §3.4, docs/seo/seo-metadata.md §3.3/§8.3,
 * docs/company/facts-register.md §2.2), not from the fixture corpus under test.
 */

const HOMEPAGE = "/"

/** SEO §8.3: the homepage H1 is the query phrase, not the poetic line. */
const HERO_HEADLINE = "Éclairage public et électrification à Rabat"

/** SEO §3.3: the homepage uses `title.absolute`, brand first (≤65 chars). */
const HOMEPAGE_TITLE = "HAY2010 — Éclairage public et électrification à Rabat"

/** Approved facts only (facts register §2.2). */
const APPROVED_EXPERIENCE_LINE = "Plus de 10 ans d’expérience"
const APPROVED_BASE = "Rabat — Maroc"
const APPROVED_SERVICE_WORDS = [
  "Éclairage public",
  "Réseaux HTA/MT",
  "MT/BT",
  "Postes de transformation",
  "CFO/CFA",
] as const

/**
 * Non-hero band headings, in order (trame §4, ADR-0007).
 *
 * The grammar makes the claim the h2 and the CDC label the eyebrow. Repères
 * therefore claims the cleared experience fact and Réalisations claims the
 * approved fallback statement. The intro, domain and engagement bands keep
 * their CDC label as the heading: their content source has no separate
 * approved claim line, and the trame forbids inventing one.
 */
const TRAME_HEADINGS = [
  "Qui sommes-nous",
  "Nos domaines d’activité",
  "Plus de 10 ans d’expérience",
  "Références sur demande.",
  "Nos engagements",
] as const

/** Full CDC titles of the five canonical domains (IA §Domaines d’activité). */
const DOMAIN_TITLES: Readonly<Record<string, string>> = {
  "eclairage-public": "Éclairage public",
  "installations-electriques": "Installations électriques",
  "infrastructures-reseaux-electriques":
    "Infrastructures et réseaux électriques",
  "energies-renouvelables": "Énergies renouvelables et solaire",
  "fourniture-equipements": "Fourniture d’équipements et de matériel",
}

/** Top-level sections of `<main>`, in document order (the trame is flat). */
function sectionsOf(main: HTMLElement): HTMLElement[] {
  return elementChildren(main).filter(
    (element) => element.tagName === "SECTION"
  )
}

function heroOf(main: HTMLElement): HTMLElement {
  const hero = sectionsOf(main)[0]
  if (!hero) throw new Error("the homepage must open with its hero section")
  return hero
}

function sectionByHeading(main: HTMLElement, heading: string): HTMLElement {
  const section = sectionsOf(main).find((candidate) => {
    const h2 = candidate.querySelector("h2")
    if (h2 !== null && textOf(h2) === heading) return true
    // Trame §4: the uppercase label that used to be the h2 is now the
    // section-band eyebrow. Bands are still looked up by that label.
    const eyebrow = candidate.querySelector(
      '[data-slot="section-band-eyebrow"]'
    )
    return eyebrow !== null && textOf(eyebrow) === heading
  })
  if (!section)
    throw new Error(`the homepage must render the « ${heading} » section`)
  return section
}

function domainLinksIn(section: HTMLElement): string[] {
  return section
    .querySelectorAll("a[href]")
    .map((anchor) => anchor.getAttribute("href") ?? "")
    .filter((href) => href.startsWith("/domaines-activite/"))
}

async function fetchHomepage() {
  const page = await fetchPage(HOMEPAGE)
  expect(
    page.status,
    `the homepage must be served in scenario "${scenario.name}"`
  ).toBe(200)
  const canonical = assertCanonicalDocument(page)
  return { page, canonical, main: canonical.main }
}

/** The CSS the homepage ships, as one document. */
async function homepageCss(): Promise<string> {
  const page = await fetchPage(HOMEPAGE)
  return (await fetchStylesheets(page))
    .map((stylesheet) => stylesheet.text)
    .join("\n")
}

/** The brace-balanced body of the CSS block that opens at `openBrace`. */
function blockBody(css: string, openBrace: number): string {
  let depth = 0
  for (let index = openBrace; index < css.length; index += 1) {
    if (css[index] === "{") depth += 1
    else if (css[index] === "}") {
      depth -= 1
      if (depth === 0) return css.slice(openBrace + 1, index)
    }
  }
  throw new Error("the served stylesheet contains an unbalanced block")
}

/** One flat CSS rule; `selector` is whitespace-insensitive. */
interface CssRule {
  readonly selector: string
  readonly body: string
}

function cssRules(block: string): CssRule[] {
  return [...block.matchAll(/([^{}]+)\{([^{}]*)\}/gu)].map((match) => ({
    selector: match[1].replace(/\s+/gu, ""),
    body: match[2],
  }))
}

/** A rule whose selector list contains `selector`, minifier-tolerant. */
function findRule(
  rules: readonly CssRule[],
  selector: string
): CssRule | undefined {
  const wanted = selector.replace(/\s+/gu, "")
  return rules.find((rule) => rule.selector.split(",").includes(wanted))
}

/** One declaration's value from a rule body, tolerant of minified spacing. */
function cssDeclaration(body: string, property: string): string | null {
  const pattern = new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`, "u")
  return pattern.exec(body)?.[1]?.trim() ?? null
}

/** A CSS time (`500ms`, `.5s`) in milliseconds. */
function cssTimeMs(value: string): number {
  const match = /^(-?\d*\.?\d+)(ms|s)$/u.exec(value.trim())
  if (!match) throw new Error(`not a CSS time: ${value}`)
  const amount = Number(match[1])
  return match[2] === "s" ? amount * 1000 : amount
}

/** A CSS length (`12px`, `.75rem`) in pixels. */
function cssLengthPx(value: string): number {
  const match = /^(-?\d*\.?\d+)(px|rem)$/u.exec(value.trim())
  if (!match) throw new Error(`not a CSS length: ${value}`)
  const amount = Number(match[1])
  return match[2] === "rem" ? amount * 16 : amount
}

/** CSS custom properties of the served stylesheet, last declaration wins. */
function cssVariables(css: string): Map<string, string> {
  const variables = new Map<string, string>()
  for (const match of css.matchAll(/--([A-Za-z0-9-]+)\s*:\s*([^;}]+)/gu)) {
    variables.set(`--${match[1]}`, match[2].trim())
  }
  return variables
}

/** A shared `clamp()` token's two ends, in px. */
function clampEndsPx(value: string): { min: number; max: number } {
  const clamp = /^clamp\(([^,]+),([^,]+),([^)]+)\)$/u.exec(value.trim())
  if (!clamp) throw new Error(`not a clamp(): ${value}`)
  return { min: cssLengthPx(clamp[1]), max: cssLengthPx(clamp[3]) }
}

/**
 * A font-size declaration's ceiling in px, following `var()` references and
 * the upper bound of a `clamp()`. `null` when the value is not an absolute
 * length (inherit, a percentage, a keyword) and has no ceiling to compare.
 */
function fontSizeCeilingPx(
  value: string,
  variables: ReadonlyMap<string, string>,
  depth = 0
): number | null {
  if (depth > 8) return null
  const trimmed = value.trim()
  const variable = /^var\((--[\w-]+)(?:\s*,[^)]*)?\)$/u.exec(trimmed)
  if (variable) {
    return fontSizeCeilingPx(
      variables.get(variable[1]) ?? "",
      variables,
      depth + 1
    )
  }
  const clamp = /^clamp\(([^,]+),([^,]+),([^)]+)\)$/u.exec(trimmed)
  if (clamp) return fontSizeCeilingPx(clamp[3], variables, depth + 1)
  const rem = /^(-?[\d.]+)rem$/u.exec(trimmed)
  if (rem) return Number(rem[1]) * 16
  const px = /^(-?[\d.]+)px$/u.exec(trimmed)
  if (px) return Number(px[1])
  return null
}

describe(`accueil — composition (${scenario.name})`, () => {
  it("serves a French homepage with exactly one h1 outside the shell", async () => {
    const { canonical } = await fetchHomepage()

    expect(canonical.html.getAttribute("lang")).toBe("fr")
    expect(canonical.main.querySelectorAll("h1")).toHaveLength(1)

    const h1 = canonical.main.querySelector("h1")
    if (!h1) throw new Error("the homepage must carry an h1")
    expect(textOf(h1)).toBe(HERO_HEADLINE)
    // SEO §8.3: the H1 carries the query — éclairage public and Rabat.
    expect(textOf(h1)).toMatch(/éclairage public/i)
    expect(textOf(h1)).toMatch(/Rabat/)
  })

  it("renders the CDC sections once each, in the decided order", async () => {
    const { main } = await fetchHomepage()
    const sections = sectionsOf(main)

    // hero + six trames: intro, domaines, repères, réalisations, engagements,
    // contact CTA. Nothing else may be a top-level section of the page.
    expect(sections, "the homepage trame is seven sections").toHaveLength(7)

    const hero = sections[0]
    expect(hero.querySelector("h1"), "the hero opens the page").not.toBeNull()

    const headings = sections.slice(1).map((section) => {
      const h2 = section.querySelector("h2")
      expect(h2, "every trame section must be labelled by an h2").not.toBeNull()
      return textOf(h2 as NonNullable<typeof h2>)
    })
    expect(headings.slice(0, TRAME_HEADINGS.length)).toEqual([
      ...TRAME_HEADINGS,
    ])
    // The last section is the contact CTA, phrased as the decided question.
    expect(headings[5]).toMatch(
      /^Un projet d’éclairage public ou d’électrification\s*\?$/
    )

    // Accessible names: every section points at its own heading.
    for (const section of sections) {
      const labelledBy = section.getAttribute("aria-labelledby")
      expect(labelledBy, "a section must reference its heading").toBeTruthy()
      expect(
        section.querySelector(`#${labelledBy}`),
        `section aria-labelledby="${labelledBy}" must resolve inside the section`
      ).not.toBeNull()
    }
  })

  it("links the À propos page from the intro only while it is published", async () => {
    const { main } = await fetchHomepage()
    const intro = sectionByHeading(main, "Qui sommes-nous")
    const hrefs = linksIn(intro).map((link) => link.href)

    if (scenario.gatedRoutes.includes("/a-propos")) {
      expect(hrefs, "a closed À propos gate must not be linked").not.toContain(
        "/a-propos"
      )
    } else {
      expect(
        hrefs,
        "the intro must link the published À propos page"
      ).toContain("/a-propos")
    }
    // The intro is a short company statement, not a second hero.
    expect(textOf(intro).length).toBeGreaterThan(120)
    expect(textOf(intro).length).toBeLessThan(700)
  })
})

describe(`accueil — hero (${scenario.name})`, () => {
  it("answers the content state the scenario declares", async () => {
    const { main } = await fetchHomepage()
    const images = heroOf(main).querySelectorAll("img")
    expect(images.length, `the hero image state of ${scenario.name}`).toBe(
      scenario.heroImage ? 1 : 0
    )
  })

  it("renders the typographic ink fallback when no licensed image exists", async () => {
    if (scenario.heroImage) return

    const { main } = await fetchHomepage()
    const hero = heroOf(main)

    // No photograph, no generated scene, no placeholder frame — the fallback
    // is type on ink (brand direction §2.5).
    for (const selector of [
      "img",
      "picture",
      "video",
      "iframe",
      "figure",
      "svg[role='img']",
    ]) {
      expect(
        hero.querySelectorAll(selector),
        `the fallback must not render ${selector}`
      ).toHaveLength(0)
    }

    const text = textOf(hero)
    expect(text).toContain("Éclairage public et électrification à Rabat")
    // Approved positioning line as the hero subline (facts register §5.3).
    expect(text).toContain(
      "Depuis plus de 10 ans, HAY2010 accompagne les collectivités et les entreprises dans leurs projets d’éclairage public et d’électrification."
    )
    expect(text).not.toMatch(
      /visuel provisoire|placeholder|image de|lorem ipsum/i
    )

    // The decided CTAs: Réalisations and Contact (spec §Homepage composition).
    const hrefs = linksIn(hero).map((link) => link.href)
    expect(hrefs).toContain("/realisations")
    expect(hrefs).toContain("/contact")
  })

  it("renders the supplied licensed image with explicit dimensions and no layout shift", async () => {
    if (!scenario.heroImage) return

    const { main } = await fetchHomepage()
    const hero = heroOf(main)
    const images = hero.querySelectorAll("img")
    expect(
      images,
      "the hero must render the supplied documentary image"
    ).toHaveLength(1)

    const image = images[0]
    expect(
      image.getAttribute("alt") ?? "",
      "the hero image needs French alt text"
    ).not.toBe("")
    expect(
      isFrench(image.getAttribute("alt") ?? ""),
      "the hero alt text must be French"
    ).toBe(true)

    // Explicit intrinsic dimensions reserve the aspect ratio: no layout shift.
    const width = Number(image.getAttribute("width"))
    const height = Number(image.getAttribute("height"))
    expect(
      width,
      "the hero image must carry its intrinsic width"
    ).toBeGreaterThan(0)
    expect(
      height,
      "the hero image must carry its intrinsic height"
    ).toBeGreaterThan(0)

    // Never a stock or external host: the media comes from the content source
    // (brand direction §2.5/§4).
    const sources = [
      image.getAttribute("src") ?? "",
      image.getAttribute("srcset") ?? "",
    ].join(" ")
    expect(sources).not.toBe("")
    expect(
      sources,
      "the hero image must not be a remote stock image"
    ).not.toMatch(/https?:\/\//i)

    // The headline and the subline stay over the photograph.
    expect(textOf(hero)).toContain(HERO_HEADLINE)
    expect(textOf(hero)).toContain("Depuis plus de 10 ans")
  })
})

describe(`accueil — trame type scale and section band (${scenario.name})`, () => {
  it("serves the five trame tokens and leaves body and label untouched", async () => {
    const css = await homepageCss()
    const variables = cssVariables(css)

    // Trame §1: the four text tokens that change with the trame.
    const changed = [
      {
        name: "--text-display",
        min: 40,
        max: 64,
        lineHeight: 1.02,
        weight: 400,
        tracking: -0.01,
      },
      {
        name: "--text-title",
        min: 30,
        max: 44,
        lineHeight: 1.06,
        weight: 400,
        tracking: -0.015,
      },
      {
        name: "--text-title-sm",
        min: 28,
        max: 36,
        lineHeight: 1.08,
        weight: 400,
        tracking: -0.015,
      },
      {
        name: "--text-lead",
        min: 20,
        max: 24,
        lineHeight: 1.4,
        weight: 400,
        tracking: -0.01,
      },
    ] as const

    for (const token of changed) {
      const value = variables.get(token.name)
      expect(value, `${token.name} must be served`).toBeDefined()
      const ends = clampEndsPx(value ?? "")
      expect(ends.min, `${token.name} floor`).toBe(token.min)
      expect(ends.max, `${token.name} ceiling`).toBe(token.max)
      expect(
        Number(variables.get(`${token.name}--line-height`)),
        `${token.name} line-height`
      ).toBeCloseTo(token.lineHeight, 3)
      expect(
        Number(variables.get(`${token.name}--font-weight`)),
        `${token.name} weight`
      ).toBe(token.weight)
      expect(
        Number(
          variables.get(`${token.name}--letter-spacing`)?.replace("em", "")
        ),
        `${token.name} tracking`
      ).toBeCloseTo(token.tracking, 4)
    }

    // Unchanged by the trame: body 15–17 px at 1.6, the heading, the label
    // and the meta rows.
    const copy = clampEndsPx(variables.get("--text-copy") ?? "")
    expect(copy).toEqual({ min: 15, max: 17 })
    expect(Number(variables.get("--text-copy--line-height"))).toBe(1.6)

    const heading = clampEndsPx(variables.get("--text-heading") ?? "")
    expect(heading).toEqual({ min: 18, max: 20 })
    expect(Number(variables.get("--text-heading--line-height"))).toBe(1.2)
    expect(Number(variables.get("--text-heading--font-weight"))).toBe(500)
    expect(
      Number(variables.get("--text-heading--letter-spacing")?.replace("em", ""))
    ).toBeCloseTo(-0.01, 4)

    expect(cssLengthPx(variables.get("--text-label") ?? "")).toBe(10.5)
    expect(Number(variables.get("--text-label--line-height"))).toBe(1.2)
    expect(Number(variables.get("--text-label--font-weight"))).toBe(600)
    expect(
      Number(variables.get("--text-label--letter-spacing")?.replace("em", ""))
    ).toBeCloseTo(0.2, 4)
    expect(cssLengthPx(variables.get("--text-meta") ?? "")).toBe(10.5)
    expect(Number(variables.get("--text-meta--line-height"))).toBe(1.4)
    expect(Number(variables.get("--text-meta--font-weight"))).toBe(500)

    // Trame §4: the hero measure is the larger of 35rem and the viewport.
    expect((variables.get("--spacing-hero") ?? "").replace(/\s+/gu, "")).toBe(
      "max(35rem,100svh)"
    )
  })

  it("fills the hero through --spacing-hero and sets its headline on the display token", async () => {
    const page = await fetchPage(HOMEPAGE)
    const { main } = assertCanonicalDocument(page)
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")
    const hero = heroOf(main)

    const stage = hero.querySelector('[data-slot="hero-stage"]')
    expect(stage, "the hero stage must exist").not.toBeNull()
    const stageDeclarations = elementDeclarations(css, stage as HTMLElement)
    expect(
      stageDeclarations.get("min-block-size"),
      "the hero minimum height must read the single hero-measure token"
    ).toBe("var(--spacing-hero)")

    const h1 = hero.querySelector("h1")
    if (!h1) throw new Error("the hero must carry its h1")
    const declarations = elementDeclarations(css, h1)
    expect(
      declarations.get("font-size"),
      "the hero headline must use the shared display token, not an arbitrary clamp"
    ).toBe("var(--text-display)")
    expect(
      declarations.get("font-weight"),
      "the hero headline must use the display token's weight"
    ).toContain("--text-display--font-weight")
    expect(
      declarations.get("letter-spacing"),
      "the hero headline must use the display token's tracking"
    ).toContain("--text-display--letter-spacing")
  })

  it("never serves a font size above the 64 px display ceiling", async () => {
    const css = await homepageCss()
    const variables = cssVariables(css)
    const over: string[] = []

    for (const match of css.matchAll(/font-size\s*:\s*([^;}]+)/gu)) {
      const ceiling = fontSizeCeilingPx(match[1], variables)
      if (ceiling !== null && ceiling > 64) over.push(match[0])
    }

    expect(
      over,
      "no served font-size may exceed the 4rem display ceiling (ADR-0007)"
    ).toEqual([])
  })

  it("renders the homepage bands through the shared section-band grammar", async () => {
    const page = await fetchPage(HOMEPAGE)
    const { main } = assertCanonicalDocument(page)
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")
    const bands = main.querySelectorAll('[data-slot="section-band"]')
    expect(
      bands.length,
      "the homepage bands must use the shared section-band primitive"
    ).toBeGreaterThanOrEqual(3)

    const eyebrows: string[] = []
    for (const band of bands) {
      const eyebrow = band.querySelector('[data-slot="section-band-eyebrow"]')
      expect(eyebrow, "a band needs its eyebrow").not.toBeNull()
      eyebrows.push(textOf(eyebrow as HTMLElement))
      expect(
        elementDeclarations(css, eyebrow as HTMLElement).get("font-size"),
        "the eyebrow uses the existing uppercase label token"
      ).toBe("var(--text-label)")
      expect(
        elementDeclarations(css, eyebrow as HTMLElement).get("text-transform")
      ).toBe("uppercase")

      const claims = band.querySelectorAll('[data-slot="section-band-claim"]')
      expect(claims, "one claim per band").toHaveLength(1)
      expect(claims[0].tagName).toMatch(/^H[123]$/u)
      expect(textOf(claims[0]).length).toBeGreaterThan(0)

      expect(
        band.querySelectorAll('[data-slot="section-band-proof"]').length,
        "at most one proof line"
      ).toBeLessThanOrEqual(1)

      const actions = band.querySelectorAll('[data-slot="section-band-action"]')
      expect(actions.length, "at most one call to action").toBeLessThanOrEqual(
        1
      )
      if (actions[0]) {
        expect(
          actions[0].querySelectorAll("a[href], button"),
          "the action slot carries one control"
        ).toHaveLength(1)
      }

      const section = sectionsOf(main).find((candidate) =>
        [candidate, ...candidate.querySelectorAll("section")].some(
          (candidateSection) =>
            candidateSection
              .querySelectorAll('[data-slot="section-band"]')
              .includes(band)
        )
      )
      expect(section, "a band sits inside a labelled section").not.toBeNull()
      expect(section?.getAttribute("aria-labelledby")).toBe(
        claims[0].getAttribute("id")
      )
    }

    // The three bands whose approved copy carries a full claim and proof
    // line: Repères, Réalisations and Contact.
    expect(eyebrows).toEqual(["Repères", "Réalisations", "Contact"])
  })

  it("caps every band claim at two lines from 48rem and three below, in the served CSS", async () => {
    const page = await fetchPage(HOMEPAGE)
    const { main } = assertCanonicalDocument(page)
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")
    const claims = main.querySelectorAll('[data-slot="section-band-claim"]')
    expect(claims.length).toBeGreaterThan(0)

    const threeLines = findRule(cssRules(css), ".line-clamp-3")
    expect(
      cssDeclaration(threeLines?.body ?? "", "-webkit-line-clamp"),
      "the base clamp is three lines (390 px)"
    ).toBe("3")
    expect(cssDeclaration(threeLines?.body ?? "", "display")).toBe(
      "-webkit-box"
    )

    const twoLines = findRule(cssRules(css), ".line-clamp-2")
    expect(
      cssDeclaration(twoLines?.body ?? "", "-webkit-line-clamp"),
      "the wide clamp is two lines (1440 px)"
    ).toBe("2")

    // The two-line clamp must be the responsive step at 48rem, not a rule
    // that also applies at 390 px.
    const responsive = mediaBlockBodies(css, /min-width:\s*48rem/).join("\n")
    const responsiveRule = findRule(cssRules(responsive), ".md\\:line-clamp-2")
    expect(
      responsiveRule,
      "the two-line clamp must sit behind the 48rem media query"
    ).toBeDefined()
    expect(
      cssDeclaration(responsiveRule?.body ?? "", "-webkit-line-clamp")
    ).toBe("2")

    for (const claim of claims) {
      const classes = (claim.getAttribute("class") ?? "").split(/\s+/u)
      expect(classes).toContain("line-clamp-3")
      expect(classes).toContain("md:line-clamp-2")
      expect(
        elementDeclarations(css, claim).get("-webkit-line-clamp"),
        "the claim element carries the served clamp"
      ).toBe("2")
    }
  })
})

describe(`accueil — domain blocks (${scenario.name})`, () => {
  it("links exactly the published domain pages, in CDC order", async () => {
    const { main } = await fetchHomepage()
    const section = sectionByHeading(main, "Nos domaines d’activité")

    expect(
      domainLinksIn(section),
      `the homepage must link the published domains of ${scenario.name}`
    ).toEqual(
      scenario.publishedDomains.map((slug) => `/domaines-activite/${slug}`)
    )

    const text = textOf(section)
    for (const slug of scenario.publishedDomains) {
      expect(text, `the domain block must name ${slug}`).toContain(
        DOMAIN_TITLES[slug]
      )
    }
  })

  it("keeps gated domains out of the blocks", async () => {
    const { main } = await fetchHomepage()
    const section = sectionByHeading(main, "Nos domaines d’activité")
    const hrefs = domainLinksIn(section)
    const text = textOf(section)

    for (const slug of scenario.gatedDomains) {
      expect(
        hrefs,
        `a gated domain must not be linked (${slug})`
      ).not.toContain(`/domaines-activite/${slug}`)
      expect(
        text,
        `a gated domain title must not appear (${slug})`
      ).not.toContain(DOMAIN_TITLES[slug])
    }

    // Internal links inside the block go to domain pages only: never to a
    // page outside the published domain set.
    expect(
      linksIn(section)
        .map((link) => link.href)
        .filter((href) => !href.startsWith("/domaines-activite/")),
      "the domain block may only link domain pages"
    ).toEqual([])
  })

  it("renders each domain as one row that carries a trailing decorative arrow", async () => {
    const { main } = await fetchHomepage()
    const section = sectionByHeading(main, "Nos domaines d’activité")
    const rows = section.querySelectorAll('[data-slot="domain-row"]')

    expect(
      rows,
      `one row per published domain of ${scenario.name}`
    ).toHaveLength(scenario.publishedDomains.length)

    for (const row of rows) {
      // The row is one link: the heading carries it and an overlay extends the
      // target, so the accessible name is the domain name alone.
      expect(
        row.querySelectorAll("a[href]"),
        "a domain row must expose exactly one link"
      ).toHaveLength(1)

      const arrow = row.querySelector('[data-icon="inline-end"]')
      expect(
        arrow,
        "the row must carry its trailing vector arrow"
      ).not.toBeNull()
      expect(
        arrow?.getAttribute("aria-hidden"),
        "the arrow is decorative, not part of the link name"
      ).toBe("true")
    }
  })
})

describe(`accueil — repères (${scenario.name})`, () => {
  it("renders only the cleared facts and the four approved service words", async () => {
    const { main } = await fetchHomepage()
    const section = sectionByHeading(main, "Repères")
    const text = textOf(section)

    expect(text).toContain(APPROVED_EXPERIENCE_LINE)
    expect(text).toContain(APPROVED_BASE)
    for (const service of APPROVED_SERVICE_WORDS) {
      expect(text, `the repères band must carry « ${service} »`).toContain(
        service
      )
    }
  })

  it("prints no invented figures, no statistics strip and no gated claim", async () => {
    const { main } = await fetchHomepage()
    const mainText = textOf(main)

    // No invented counts of projects, clients, staff, markets or references.
    expect(mainText).not.toMatch(
      /\b\d+\s+(?:marchés?|projets?|clients?|chantiers?|salariés?|collaborateurs?|références?|agences?|villes?)\b/i
    )
    expect(mainText, "no invented percentage").not.toMatch(/\d+\s*%/)
    expect(mainText, "no financial figures").not.toMatch(
      /\b(?:MAD|DH|dirhams?|millions?|milliard)\b/i
    )
    expect(mainText, "no ranking or certification claim").not.toMatch(
      /\b(?:n°\s*1|leader|meilleur|certifié|ISO\s?\d+|entreprise agréée|ONEE|agrément)\b/i
    )
    expect(mainText, "no founding year or overstated experience").not.toMatch(
      /depuis\s+(?:2004|2011)|créée?\s+en\s+\d{4}|fondée?\s+en\s+\d{4}|plus de 20 ans/i
    )
    // The 2026-11-09 verification found no attributable award: nothing from
    // the procurement record may appear (facts register §3).
    expect(mainText).not.toMatch(
      /Khemisset|78[.,]?\s?66|187\s?607|14\s+marchés/i
    )

    // A facts band, not a statistics strip built to look like three figures.
    expect(textOf(sectionByHeading(main, "Repères")).length).toBeLessThan(700)
  })
})

describe(`accueil — réalisations teaser and engagements (${scenario.name})`, () => {
  it("keeps the Références sur demande fallback and links /realisations", async () => {
    const { main } = await fetchHomepage()
    const section = sectionByHeading(main, "Réalisations")
    const text = textOf(section)

    expect(text).toContain("Références sur demande")
    expect(text).toContain(
      "Nos références sont transmises sur demande, après accord des maîtres d’ouvrage."
    )

    // Fewer than three approved case studies exist: no project cards, no
    // detail links, no photography (realisations-strategy.md §3).
    expect(
      section.querySelectorAll("article, figure, img, picture, video"),
      "the teaser must not render project cards or project photography"
    ).toHaveLength(0)

    const hrefs = linksIn(section).map((link) => link.href)
    expect(hrefs).toContain("/realisations")
    expect(
      hrefs.filter((href) => href.startsWith("/realisations/")),
      "gated case-study routes must never be linked"
    ).toEqual([])
  })

  it("renders text-only engagements (qualité, sécurité, délais) without claims", async () => {
    const { main } = await fetchHomepage()
    const section = sectionByHeading(main, "Nos engagements")

    expect(
      section.querySelectorAll("h3").map((heading) => textOf(heading))
    ).toEqual(["Qualité", "Sécurité", "Délais"])

    expect(
      section.querySelectorAll("img, picture, figure, video, iframe"),
      "the engagements block is text-only"
    ).toHaveLength(0)

    const text = textOf(section)
    expect(text).not.toMatch(
      /ISO\s?\d|norme ISO|certifi|agrément|ONEE|entreprise agréée/i
    )
    // No equipment or fleet claim: only the working commitments.
    expect(text).not.toMatch(
      /\b(?:nacelle|grue|camion|flotte|parc matériel|matériel|outillage)\b/i
    )
  })
})

describe(`accueil — excluded teasers and contact CTA (${scenario.name})`, () => {
  it("renders no careers teaser and no news teaser", async () => {
    const { main } = await fetchHomepage()
    const mainText = textOf(main)
    const hrefs = linksIn(main).map((link) => link.href)

    expect(mainText).not.toMatch(
      /carrières|recrutement|actualités|newsletter|derniers articles|\bblog\b/i
    )
    expect(hrefs).not.toContain("/carrieres")
    expect(
      hrefs.filter(
        (href) => href === "/actualites" || href.startsWith("/actualites/")
      ),
      "no news teaser may link Actualités"
    ).toEqual([])

    // No selected-project cards, no video band: this is an institutional page.
    expect(
      main.querySelectorAll("article, video, iframe"),
      "no cards or video band on the homepage"
    ).toHaveLength(0)
  })

  it("closes on the orange contact CTA linking the published contact page", async () => {
    const { main } = await fetchHomepage()
    const sections = sectionsOf(main)
    const cta = sections[sections.length - 1]

    const heading = cta.querySelector("h2")
    if (!heading) throw new Error("the contact CTA must carry an h2")
    expect(textOf(heading)).toMatch(/\?$/)
    expect(textOf(heading)).toMatch(
      /projet d’éclairage public|électrification/i
    )

    const links = linksIn(cta)
    expect(links.map((link) => link.href)).toEqual(["/contact"])
    expect(links[0].label.length, "the CTA link needs a label").toBeGreaterThan(
      0
    )

    // On the orange band the shared pill must use the primary variant's
    // on-accent tone (ADR-0007 / trame §3): its ink field reads at rest and
    // flips to a white field with ink text on a fine pointer, instead of the
    // default orange hover that melts into the band.
    const button = cta.querySelector('a[data-slot="button"]')
    expect(
      button,
      "the closing CTA must be the shared Button primitive"
    ).not.toBeNull()
    expect(
      button?.getAttribute("data-variant"),
      "the orange contact band needs the primary pill"
    ).toBe("primary")
    expect(
      button?.getAttribute("data-tone"),
      "the orange contact band needs the on-accent tone"
    ).toBe("on-accent")
  })
})

describe(`accueil — interaction contract (${scenario.name})`, () => {
  it("compiles the domain row hover as a gated 150 ms colour and transform response", async () => {
    const page = await fetchPage(HOMEPAGE)
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")

    // The row answers a fine pointer only, like every hover state of the site.
    const fineHover = mediaBlockBodies(
      css,
      /\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)/
    ).join("\n")
    expect(fineHover, "hovering a domain row must tint it").toMatch(
      /\[data-slot=["']?domain-row["']?\]:hover\s*\{[^}]*background-color:/
    )
    expect(
      fineHover,
      "the domain row arrow must brighten on fine-pointer hover"
    ).toMatch(
      /\[data-slot=["']?domain-row["']?\]:hover\s+\[data-icon=["']?inline-end["']?\]\s*\{[^}]*color:/
    )
    expect(
      fineHover,
      "the domain row arrow must move forward on fine-pointer hover"
    ).toMatch(
      /\[data-slot=["']?domain-row["']?\]:hover\s+\[data-icon=["']?inline-end["']?\]\s*\{[^}]*transform:\s*(?:translateX|translate)\(2px\)/
    )

    // Colour and transform share one 150 ms ease-out transition, opt-in.
    const motionSafe = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*no-preference\)/
    ).join("\n")
    expect(
      motionSafe,
      "the row arrow animates colour and transform over 150 ms ease-out"
    ).toMatch(
      /\[data-slot=["']?domain-row["']?\][^{]*\[data-icon=["']?inline-end["']?\]\s*\{[^}]*transition:[^}]*color[^}]*transform[^}]*\.15s[^}]*var\(--ease-out\)/
    )
    expect(motionSafe, "the row tint eases in over 150 ms ease-out").toMatch(
      /\[data-slot=["']?domain-row["']?\]\s*\{[^}]*transition:[^}]*background-color[^}]*\.15s[^}]*var\(--ease-out\)/
    )

    // Reduced motion keeps the arrow stationary.
    const reduced = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*reduce\)/
    ).join("\n")
    expect(
      reduced,
      "the domain row arrow must stand still under reduced motion"
    ).toMatch(
      /\[data-slot=["']?domain-row["']?\]:hover\s+\[data-icon=["']?inline-end["']?\]\s*\{[^}]*transform:\s*none/
    )

    // Press feedback: the row tints while its overlay link is pressed.
    expect(css, "the row must answer a press").toMatch(
      /\[data-slot=["']?domain-row["']?\]:has\(a:active\)\s*\{[^}]*background-color:/
    )
  })
})

describe(`accueil — motion and metadata (${scenario.name})`, () => {
  it("guards hero motion behind prefers-reduced-motion", async () => {
    const page = await fetchPage(HOMEPAGE)
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")

    // Motion is opt-in: the animation is declared in a no-preference query and
    // switched off for visitors who ask for reduced motion (brand §2.7).
    expect(css, "hero motion must be guarded by no-preference").toMatch(
      /@media\s*\(prefers-reduced-motion:\s*no-preference\)/
    )
    expect(css, "the guarded motion must be a CSS animation").toMatch(
      /@keyframes\s+[\w-]+/
    )
    expect(css, "reduced motion must disable the animation").toMatch(
      /animation:\s*none/
    )
  })

  it("stages the hero copy into a 50 ms cascade within the 700 ms budget", async () => {
    const css = await homepageCss()

    // The cascade is motion, so it is declared only for visitors who accept it.
    const motionBlocks = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*no-preference\)/
    )
    expect(motionBlocks, "hero motion must be opted in").not.toHaveLength(0)
    const motion = motionBlocks.join("\n")
    const rules = cssRules(motion)

    const staged = findRule(rules, ".accueil-hero-copy > *")
    expect(
      staged,
      "the hero copy must stage its own lines instead of rising as one slab"
    ).toBeDefined()
    const shorthand = cssDeclaration(staged?.body ?? "", "animation") ?? ""
    expect(shorthand, "the staged lines run the rise animation").toMatch(
      /accueil-rise/u
    )
    expect(shorthand, "the brand ease-out curve drives the rise").toContain(
      "var(--ease-out)"
    )
    const duration = /(\d*\.?\d+(?:ms|s))/u.exec(shorthand)
    expect(duration, "the rise declares an explicit duration").not.toBeNull()
    const riseMs = cssTimeMs(duration?.[1] ?? "")

    // The eyebrow leads at 0 ms; the other three lines follow in 50 ms steps.
    const delays = rules
      .filter((rule) =>
        /^\.accueil-hero-copy>:nth-child\(\d+\)$/u.test(rule.selector)
      )
      .map((rule) => ({
        order: Number(/nth-child\((\d+)\)/u.exec(rule.selector)?.[1]),
        delay: cssTimeMs(cssDeclaration(rule.body, "animation-delay") ?? "0ms"),
      }))
      .sort((left, right) => left.order - right.order)

    expect(delays.map((entry) => entry.order)).toEqual([2, 3, 4])
    for (const [index, entry] of delays.entries()) {
      const previous = index === 0 ? 0 : delays[index - 1].delay
      const step = entry.delay - previous
      expect(
        step,
        "each line follows the previous one by about 50 ms"
      ).toBeGreaterThanOrEqual(40)
      expect(
        step,
        "each line follows the previous one by about 50 ms"
      ).toBeLessThanOrEqual(60)
    }

    const lastDelay = delays[delays.length - 1].delay
    expect(
      lastDelay + riseMs,
      "the cascade must finish inside the 700 ms hero budget"
    ).toBeLessThanOrEqual(700)

    // Transform and opacity only: the entrance cannot move layout.
    const keyframes = /@keyframes\s+accueil-rise\s*\{/u.exec(css)
    expect(keyframes, "the rise is a named keyframe animation").not.toBeNull()
    const rise = blockBody(
      css,
      (keyframes?.index ?? 0) + (keyframes?.[0].length ?? 0) - 1
    )
    const properties = new Set(
      [...rise.matchAll(/([a-z-]+)\s*:/gu)].map((match) => match[1])
    )
    expect([...properties].sort()).toEqual(["opacity", "transform"])

    const riseFrom =
      /(?:^|\})\s*(?:from|0%)\s*\{([^{}]*)\}/u.exec(rise)?.[1] ?? ""
    const offset = /translateY\(([^)]+)\)/u.exec(riseFrom)?.[1]
    expect(offset, "the rise starts below its resting place").toBeDefined()
    const risePx = cssLengthPx(offset ?? "")
    expect(risePx, "the rise is a restrained ~12 px").toBeGreaterThanOrEqual(10)
    expect(risePx, "the rise is a restrained ~12 px").toBeLessThanOrEqual(14)

    // Nothing in the entrance suppresses the pointer or hides the actions.
    expect(motion, "the entrance must not suppress pointer events").not.toMatch(
      /pointer-events:\s*none/u
    )
    expect(motion, "the entrance must not hide the copy").not.toMatch(
      /(?:visibility:\s*hidden|display:\s*none)/u
    )
  })

  it("keeps the hero actions non-inert from the first frame", async () => {
    const { main } = await fetchHomepage()
    const actions = heroOf(main).querySelectorAll("a[href]")
    expect(
      actions.length,
      "the hero must expose its action links"
    ).toBeGreaterThanOrEqual(2)
    for (const anchor of actions) {
      expect(anchor.hasAttribute("inert"), "no inert action").toBe(false)
      expect(
        anchor.getAttribute("aria-hidden"),
        "no action is hidden from assistive technology"
      ).not.toBe("true")
      expect(
        anchor.getAttribute("tabindex"),
        "no action is removed from the tab order"
      ).not.toBe("-1")
    }
  })

  it("switches every hero animation off under reduced motion", async () => {
    const css = await homepageCss()
    const reduceBlocks = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*reduce\)/
    )
    expect(reduceBlocks, "reduced motion must be handled").not.toHaveLength(0)
    const reduce = reduceBlocks.join("\n")
    const rules = cssRules(reduce)

    const copy = findRule(rules, ".accueil-hero-copy")
    expect(copy, "the copy container must be switched off").toBeDefined()
    expect(cssDeclaration(copy?.body ?? "", "animation")).toBe("none")

    const staged = findRule(rules, ".accueil-hero-copy > *")
    expect(
      staged,
      "the staggered copy lines must be switched off"
    ).toBeDefined()
    expect(cssDeclaration(staged?.body ?? "", "animation")).toBe("none")

    const photograph = findRule(rules, ".accueil-hero-media img")
    expect(photograph, "the Ken Burns pass must be switched off").toBeDefined()
    expect(cssDeclaration(photograph?.body ?? "", "animation")).toBe("none")

    // No line stays parked at opacity 0 once the animation is off.
    expect(reduce, "reduced motion must not hide the hero").not.toMatch(
      /opacity:\s*0(?:[;}]|$)/u
    )
  })

  it("has a unique title and description within the SEO bounds", async () => {
    const page = await fetchPage(HOMEPAGE)
    const { title, description } = assertCanonicalDocument(page)

    expect(title).toBe(HOMEPAGE_TITLE)
    expect(title.length).toBeLessThanOrEqual(65)
    expect(isFrench(title), `title is not French: ${title}`).toBe(true)

    expect(description.length).toBeGreaterThanOrEqual(120)
    expect(description.length).toBeLessThanOrEqual(160)
    expect(
      isFrench(description),
      `description is not French: ${description}`
    ).toBe(true)
    expect(description).toMatch(/éclairage public/i)
    expect(description).not.toMatch(
      /agrément|ONEE|certifi|depuis (?:2004|2011)|leader|n°1/i
    )

    // The homepage canonical is the apex origin without a trailing slash.
    const canonicals = page.document.querySelectorAll('link[rel="canonical"]')
    expect(canonicals).toHaveLength(1)
    expect(canonicals[0].getAttribute("href")).toBe("https://hay2010.ma")

    // Unique metadata against every other published page of this scenario.
    for (const route of scenario.openRoutes) {
      if (route === HOMEPAGE) continue
      const other = await fetchPage(route)
      expect(other.status, `${route} must be served in this scenario`).toBe(200)
      const document = assertCanonicalDocument(other)
      expect(
        document.title,
        `title of ${route} collides with the homepage`
      ).not.toBe(title)
      expect(
        document.description,
        `description of ${route} collides with the homepage`
      ).not.toBe(description)
    }
  })

  it("stays free of forms, analytics and consent surfaces", async () => {
    const page = await fetchPage(HOMEPAGE)
    for (const selector of ["form", "input", "textarea", "select"]) {
      expect(
        page.document.querySelectorAll(selector),
        `unexpected <${selector}>`
      ).toHaveLength(0)
    }
    expect(findAnalyticsSignals(page)).toEqual([])
    expect(findConsentBanners(page)).toEqual([])
    expect(
      textOf(page.document.querySelector("main") as HTMLElement)
    ).not.toMatch(
      /lorem ipsum|à venir|coming soon|bientôt disponible|placeholder|TODO/i
    )
  })
})

/**
 * Logo client trust strip (#68/#69).
 *
 * The fixture corpus, every scenario and the seed publish **zero** Logo client
 * on purpose (ADR-0003): no demo or placeholder client marks exist in the merge
 * gate, so the band must be absent from the served document and the CDC section
 * order must stay untouched. The presence side (1–3 marks between Réalisations
 * and Nos engagements) is proven over the live CMS in `tests/cms/cms.test.ts`,
 * where an Administrateur can actually upload one.
 */
describe(`accueil — client logos (${scenario.name})`, () => {
  it("omits the client logos band entirely when no logo is active", async () => {
    const { main } = await fetchHomepage()

    // No heading, no band, no orphan image: an empty strip is never rendered.
    expect(textOf(main)).not.toContain("Ils nous font confiance")
    expect(main.querySelector('[data-slot="client-logos"]')).toBeNull()
    expect(main.querySelector('[data-slot="client-logo"]')).toBeNull()

    // The existing trame order is unchanged: Réalisations is still directly
    // followed by Nos engagements (the band only appears between them when a
    // mark is published).
    const headings = sectionsOf(main)
      .slice(1)
      .map((section) => textOf(section.querySelector("h2") as HTMLElement))
    expect(headings.slice(0, TRAME_HEADINGS.length)).toEqual([
      ...TRAME_HEADINGS,
    ])
    // Trame §4: the band heading is its claim; the label "Réalisations" is the
    // eyebrow the section lookup above reads.
    expect(headings[3], "Réalisations keeps its place").toBe(
      "Références sur demande."
    )
    expect(headings[4], "Nos engagements follows Réalisations").toBe(
      "Nos engagements"
    )
  })

  it("ships the monochrome mark sizing and the fine-pointer hover styling", async () => {
    const css = await homepageCss()

    // The shared mark box: uniform height, bounded width, contained artwork,
    // white monochrome silhouette at 70 % by default on the navy band.
    expect(css, "the mark height must be shipped").toMatch(/\.h-8\s*\{/)
    expect(css, "the desktop mark height must be shipped").toMatch(
      /\.md\\:h-10\s*\{/
    )
    expect(css, "the mark width must be bounded").toMatch(/max-width:\s*140px/)
    expect(css, "the artwork must stay contained").toMatch(
      /\.object-contain\s*\{/
    )
    expect(css, "the marks are forced to pure white").toMatch(
      /\.brightness-0\s*\{/
    )
    expect(css, "the marks invert to white").toMatch(/\.invert\s*\{/)
    expect(css, "the default opacity is 70 %").toMatch(/\.opacity-70\s*\{/)

    // The hover brightening is capability-guarded by this stylesheet's custom
    // `hover` variant, so a touch tap can never stick at full opacity.
    const fineHover = mediaBlockBodies(
      css,
      /\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)/
    ).join("\n")
    expect(
      fineHover,
      "hovering a mark must raise it to full opacity on a fine pointer"
    ).toMatch(/\.hover\\:opacity-100:hover\s*\{[^}]*opacity:\s*(?:1|100%)/)
  })

  it("ships the CSS-only marquee and its reduced-motion contract", async () => {
    const css = await homepageCss()

    // Magic UI's Marquee is copied source with pure CSS keyframes: no runtime
    // marquee package. The component keeps the `animate-marquee` literal, so
    // Tailwind emits the keyframes even in a build that renders zero logos.
    expect(css, "the marquee must ship its keyframes").toMatch(
      /@keyframes\s+marquee\s*\{/
    )

    // Motion is opt-in: the animation declaration lives inside a
    // `no-preference` media block rather than the bare `.animate-marquee`
    // utility, so a track stays still by default. Read it with the same
    // helpers used below for the reduced-motion contract.
    const noPreference = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*no-preference\)/
    ).join("\n")
    const motionTrack = findRule(cssRules(noPreference), "[data-marquee-track]")
    expect(
      motionTrack,
      "the track must animate only for users with no motion preference"
    ).toBeTruthy()
    expect(
      cssDeclaration(motionTrack?.body ?? "", "animation"),
      "the opt-in animation must use the duration token"
    ).toBe("marquee var(--duration) infinite linear")

    // One real track plus one decorative copy is seamless because the track
    // fills the band: the loop can never open a gap, whatever the mark widths.
    const trackFill = findRule(
      cssRules(css),
      "[data-slot=client-logos] [data-marquee-track]"
    )
    expect(trackFill, "each marquee track must fill the band").toBeTruthy()
    expect(cssDeclaration(trackFill?.body ?? "", "min-inline-size")).toBe(
      "100%"
    )

    // Hover pause is the component's `group-hover:[animation-play-state:
    // paused]` class, compiled behind this stylesheet's fine-pointer guard.
    const fineHover = mediaBlockBodies(
      css,
      /\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)/
    ).join("\n")
    expect(
      fineHover,
      "hovering the marquee must pause it on a fine pointer"
    ).toMatch(/group-hover[^{]*\{[^}]*animation-play-state:\s*paused/)

    // Reduced motion stops the scroll, removes the duplicated tracks and the
    // decorative edge fades: only the unique, centred set is left. The
    // minifier may merge selector lists, so read rules rather than the text.
    const reduced = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*reduce\)/
    ).join("\n")
    const reducedRules = cssRules(reduced)

    const trackRule = findRule(reducedRules, "[data-marquee-track]")
    expect(trackRule, "the marquee must stop under reduced motion").toBeTruthy()
    expect(cssDeclaration(trackRule?.body ?? "", "animation")).toBe("none")

    const cloneRule = findRule(reducedRules, "[data-marquee-track=clone]")
    expect(cloneRule, "the duplicated tracks must be hidden").toBeTruthy()
    expect(cssDeclaration(cloneRule?.body ?? "", "display")).toBe("none")

    const fadeRule = findRule(reducedRules, "[data-slot=client-logos-fade]")
    expect(fadeRule, "the edge fades are decorative").toBeTruthy()
    expect(cssDeclaration(fadeRule?.body ?? "", "display")).toBe("none")
  })
})
