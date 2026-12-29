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
 * Accueil over HTTP — the Bloc Trame (#156, ticket #157).
 *
 * The page has two content-driven orders from the same renderer:
 * - state A, zero published completed Réalisation: hero → logos (optional) →
 *   intro → Domaines carousel → paper proof band → « Références sur demande »
 *   fallback → contact CTA;
 * - state B, at least one: hero → logos (optional) → Réalisations carousel →
 *   intro → Domaines → proof → contact CTA.
 *
 * `p1` is state A, `p1-portfolio` is state B. The fixed non-logo band count is
 * the same in both (hero + five bands). All expectations are read from the
 * served document and the served stylesheet — not from component source.
 */

const HOMEPAGE = "/"

/** SEO §8.3: the homepage H1 is the query phrase, not the poetic line. */
const HERO_HEADLINE = "Éclairage, énergie & électrotechnique"

/** SEO §3.3: the homepage uses `title.absolute`, brand first (≤65 chars). */
const HOMEPAGE_TITLE = "HAY2010 — Éclairage, énergie & électrotechnique"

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

/** The four engagement cards on the paper proof band (PDF values). */
const ENGAGEMENT_TITLES = ["Fiabilité", "Qualité", "Engagement", "Sécurité"] as const

/** Full CDC titles of the five canonical domains (IA §Domaines d’activité). */
const DOMAIN_TITLES: Readonly<Record<string, string>> = {
  "electricite-reseaux": "Électricité & réseaux",
  "eclairage": "Éclairage",
  "energies-renouvelables": "Énergies renouvelables",
  "fourniture-integration-solutions-techniques":
    "Fourniture & intégration de solutions techniques",
  "froid-climatisation": "Froid & climatisation",
  "maintenance-renovation": "Maintenance & rénovation",
}

/** The tile order this scenario's published completed seam serves (#157/#158). */
const TILES = scenario.realisations.published.slice(0, 3)
const TILE_TITLES = TILES.map((realisation) => realisation.title)

/**
 * The ongoing Chantiers en cours of this scenario (#156/#162): newest first.
 * The homepage caps its conditional band at two; the index shows them all.
 */
const ONGOING = scenario.realisations.ongoing
const HOME_ONGOING = ONGOING.slice(0, 2)
const ONGOING_TITLES = HOME_ONGOING.map((ongoing) => ongoing.title)
const HAS_ONGOING = HOME_ONGOING.length > 0

/**
 * The fixed non-hero band count, identical in state A and state B (#156).
 * #227 adds the Carte de présence band directly before Contact.
 * #162 adds the conditional « Chantiers en cours » band only when an ongoing
 * record is published — never counted as a fixed band.
 */
const FIXED_BAND_COUNT = 6
const BAND_COUNT = FIXED_BAND_COUNT + (HAS_ONGOING ? 1 : 0)
const STATE_B = scenario.hasPublishedRealisations

/**
 * The band eyebrows in the order the active content state declares. Every
 * band goes through `SectionBand`; the hero is the only centred band. #156/#162:
 * the conditional Chantiers en cours band carries the same « Réalisations »
 * eyebrow as the completed grid (or fallback) and the claim « Chantiers en
 * cours »; it sits right after that band in either state.
 */
const BASE_BAND_EYEBROWS = STATE_B
  ? [
      "Réalisations",
      "Qui sommes-nous",
      "Domaines d’activité",
      "Repères",
      "Carte de présence",
      "Contact",
    ]
  : [
      "Qui sommes-nous",
      "Domaines d’activité",
      "Repères",
      "Réalisations",
      "Carte de présence",
      "Contact",
    ]
const BAND_EYEBROWS = HAS_ONGOING
  ? BASE_BAND_EYEBROWS.flatMap((eyebrow) =>
      eyebrow === "Réalisations" ? [eyebrow, "Réalisations"] : [eyebrow]
    )
  : BASE_BAND_EYEBROWS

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

/** The `<section>` labelled by a claim id. */
function sectionByLabel(main: HTMLElement, id: string): HTMLElement {
  const section = main.querySelector(`section[aria-labelledby="${id}"]`)
  if (!section) throw new Error(`the homepage must render the ${id} band`)
  return section
}

/** The band section whose `SectionBand` eyebrow is `eyebrow`. */
function sectionByEyebrow(main: HTMLElement, eyebrow: string): HTMLElement {
  const section = sectionsOf(main).find((candidate) => {
    const label = candidate.querySelector('[data-slot="section-band-eyebrow"]')
    return label !== null && textOf(label) === eyebrow
  })
  if (!section) {
    throw new Error(`the homepage must render the « ${eyebrow} » band`)
  }
  return section
}

function domainLinksIn(section: HTMLElement): string[] {
  return section
    .querySelectorAll("a[href]")
    .map((anchor) => anchor.getAttribute("href") ?? "")
    .filter((href) => href.startsWith("/domaines-activite/"))
}

function classTokens(element: HTMLElement): string[] {
  return (element.getAttribute("class") ?? "").split(/\s+/u).filter(Boolean)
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

/** One declaration's value from a rule body. */
function cssDeclaration(body: string, property: string): string | null {
  const pattern = new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`, "u")
  return pattern.exec(body)?.[1]?.trim() ?? null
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

/** A font-size declaration's ceiling in px. */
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
    expect(textOf(h1)).toMatch(/éclairage/i)
    expect(textOf(canonical.main)).toMatch(/Rabat/)
  })

  it("renders the fixed Trame in the order its content state declares", async () => {
    const { main } = await fetchHomepage()
    const sections = sectionsOf(main)

    // #156 "Fixed sequences": hero + five fixed bands in both states; #162 adds
    // the conditional « Chantiers en cours » band on top only when an ongoing
    // record is published. The count is read from the same constants by every
    // scenario, so a switch that drops or adds a fixed band fails one of them.
    expect(
      sections,
      `the homepage is a hero, ${FIXED_BAND_COUNT} fixed non-logo bands and the conditional ongoing band`
    ).toHaveLength(1 + BAND_COUNT)

    const hero = sections[0]
    expect(hero.querySelector("h1"), "the hero opens the page").not.toBeNull()

    const bandSections = sections.filter(
      (section) => section.querySelector('[data-slot="section-band"]') !== null
    )
    expect(bandSections).toHaveLength(BAND_COUNT)

    const eyebrows = bandSections.map((section) => {
      const eyebrow = section.querySelector(
        '[data-slot="section-band-eyebrow"]'
      )
      expect(eyebrow, "every band carries an eyebrow").not.toBeNull()
      return textOf(eyebrow as HTMLElement)
    })
    expect(eyebrows, "the content-driven order of the Bloc Trame").toEqual(
      BAND_EYEBROWS
    )

    // The state's own evidence: state A has the fallback and no project card;
    // state B has the image-led realisations carousel and no separate
    // « Références sur demande » band.
    const realisations = sectionByEyebrow(main, "Réalisations")
    if (STATE_B) {
      expect(
        realisations.querySelectorAll('[data-slot="feature-card"]').length,
        "state B shows the image-led Réalisations cards"
      ).toBeGreaterThan(0)
      expect(
        realisations.querySelector('[data-slot="card-carousel"]'),
        "state B uses the shared CardCarousel"
      ).not.toBeNull()
      expect(textOf(realisations)).not.toContain("Références sur demande")
    } else {
      expect(
        realisations.querySelectorAll('[data-slot="feature-card"]'),
        "state A has no project cards"
      ).toHaveLength(0)
      expect(
        realisations.querySelector('[data-slot="card-carousel"]'),
        "state A has no empty carousel"
      ).toBeNull()
      expect(textOf(realisations)).toContain("Références sur demande")
    }

    // Accessible names: every band points at its own claim heading.
    for (const section of bandSections) {
      const labelledBy = section.getAttribute("aria-labelledby")
      expect(labelledBy, "a band must reference its claim").toBeTruthy()
      expect(
        section.querySelector(`#${labelledBy}`),
        `section aria-labelledby="${labelledBy}" must resolve inside the band`
      ).not.toBeNull()
    }
  })

  it("renders the full-bleed Carte de présence directly before Contact (#227/#228)", async () => {
    const { main } = await fetchHomepage()
    const mapBand = sectionByEyebrow(main, "Carte de présence")
    const mapText = textOf(mapBand)

    if (
      scenario.name === "p1-presence-map" ||
      scenario.name === "p1-presence-map-single-domain"
    ) {
      expect(mapText).toContain("Siège social et réalisations")
    } else {
      expect(mapText).toContain("Siège social à Rabat")
    }
    expect(mapText).toContain("Liste des implantations")
    expect(mapText).toContain("© OpenStreetMap")
    expect(mapBand.querySelectorAll("iframe")).toHaveLength(0)
    expect(mapBand.querySelectorAll('[data-slot="feature-card"]')).toHaveLength(
      0
    )
    expect(mapText).not.toMatch(/\+212|\btéléphone\b|\btél\.|horaires?/i)

    const sections = sectionsOf(main)
    const mapIndex = sections.indexOf(mapBand)
    expect(mapIndex).toBe(sections.length - 2)
  })

  it("links the À propos page from the intro only while it is published", async () => {
    const { main } = await fetchHomepage()
    const intro = sectionByEyebrow(main, "Qui sommes-nous")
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
    expect(text).toContain("Éclairage, énergie & électrotechnique")
    // Positioning line as the hero subline (PDF real data).
    expect(text).toContain(
      "Des solutions techniques au service des infrastructures et du développement."
    )
    expect(text).not.toMatch(
      /visuel provisoire|placeholder|image de|lorem ipsum/i
    )

    expect(
      hero.querySelector(".accueil-hero-fallback"),
      "the no-photo hero fallback is the flat navy field (#156)"
    ).not.toBeNull()

    // The accepted two actions: Réalisations and Contact.
    const hrefs = linksIn(hero).map((link) => link.href)
    expect(hrefs).toContain("/realisations")
    expect(hrefs).toContain("/contact")
  })

  it("omits a raw internal link to a non-public rubrique from the rendered HTML while keeping public links", async () => {
    const { page, main } = await fetchHomepage()
    const hero = heroOf(main)
    const hrefs = linksIn(hero).map((link) => link.href)

    // The fixture corpus stores a raw link to /references-et-partenaires in
    // the public homepage hero. The Publication reader strips it because that
    // rubrique is not public in every scenario; a public internal link stays.
    expect(hrefs).toContain("/realisations")
    expect(hrefs).toContain("/contact")
    expect(hrefs).not.toContain("/references-et-partenaires")
    expect(page.html).not.toContain("/references-et-partenaires")
    expect(page.html).not.toContain("Références et partenaires")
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

    const { page } = await fetchHomepage()
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")
    const mediaLayer = hero.querySelector('[data-slot="hero-media"]')
    expect(mediaLayer, "the hero image layer must exist").not.toBeNull()
    expect(
      elementDeclarations(css, mediaLayer as HTMLElement).get("position"),
      "the hero media layer must not stretch the stage past --spacing-hero"
    ).toBe("absolute")
    expect(
      elementDeclarations(css, image).get("object-fit"),
      "the hero image must cover its contained stage"
    ).toBe("cover")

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
    expect(textOf(hero)).toContain(
      "Des solutions techniques au service des infrastructures et du développement."
    )
  })

  it("serves one static hero: no entrance animation, no image zoom, no carousel", async () => {
    const page = await fetchPage(HOMEPAGE)
    const { main } = assertCanonicalDocument(page)
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")
    const hero = heroOf(main)

    // #156 "Hero height / Motion and hover": a single static hero. The #142
    // Ken Burns pass and copy cascade are deleted, not merely reduced.
    expect(hero.querySelectorAll('[data-slot="hero-stage"]')).toHaveLength(1)
    expect(
      hero.querySelectorAll(
        '[aria-roledescription="carousel"], [data-carousel], [data-slot="carousel"]'
      )
    ).toHaveLength(0)
    expect(css).not.toMatch(/accueil-rise|accueil-ken-burns/u)
    expect(css).not.toMatch(/animation[^;}]*accueil|accueil[^;}]*animation/u)
    expect(
      css,
      "the retired glow-blob atmosphere is deleted (#156)"
    ).not.toContain("accueil-hero-atmosphere")

    for (const image of hero.querySelectorAll("img")) {
      const declarations = elementDeclarations(css, image)
      expect(
        declarations.get("animation") ?? "",
        "no Ken Burns pass may run on the hero image"
      ).toBe("")
      expect(
        declarations.get("transition") ?? "",
        "the hero image must not zoom on hover"
      ).not.toMatch(/transform|scale/u)
    }
  })

  it("renders a sentence-case text-label eyebrow and a text-lead proof line, with no pill", async () => {
    const page = await fetchPage(HOMEPAGE)
    const { main } = assertCanonicalDocument(page)
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")
    const hero = heroOf(main)

    // ADR-0009 §2 hero anatomy: a plain centred eyebrow on the sentence-case
    // label token — no glass pill, no blur, no border, no legacy orange dot.
    const eyebrow = hero.querySelector('[data-slot="hero-eyebrow"]')
    expect(eyebrow, "the hero carries its approved eyebrow").not.toBeNull()
    if (!eyebrow) throw new Error("missing hero eyebrow")
    expect(textOf(eyebrow)).toBe("HAY2010 · Rabat — Maroc")
    const eyebrowTokens = classTokens(eyebrow)
    expect(eyebrowTokens).toContain("text-label")
    expect(eyebrowTokens).not.toContain("uppercase")
    expect(
      eyebrowTokens.filter(
        (token) =>
          token === "inline-flex" ||
          token.startsWith("rounded-full") ||
          token.startsWith("backdrop-blur") ||
          token === "border" ||
          token.startsWith("border-") ||
          token.startsWith("bg-surface") ||
          token.startsWith("bg-orange") ||
          token.startsWith("px-") ||
          token.startsWith("py-") ||
          token.startsWith("gap-")
      ),
      "the hero eyebrow is plain text: no glass pill, blur, border or orange dot"
    ).toEqual([])
    expect(
      eyebrow.querySelectorAll("*"),
      "the eyebrow is plain text with no orange-dot element"
    ).toHaveLength(0)
    expect(
      elementDeclarations(css, eyebrow).get("font-size"),
      "the eyebrow uses the sentence-case label token"
    ).toBe("var(--text-label)")
    expect(
      elementDeclarations(css, eyebrow).get("text-transform"),
      "ADR-0009 §2: the eyebrow is sentence case, not uppercase"
    ).toBeUndefined()

    // The proof line uses the trame lead role while keeping its approved copy
    // and contrast-safe colour.
    const proof = hero.querySelector('[data-slot="hero-proof"]')
    expect(proof, "the hero carries its proof line").not.toBeNull()
    if (!proof) throw new Error("missing hero proof line")
    expect(textOf(proof)).toContain(
      "Des solutions techniques au service des infrastructures et du développement."
    )
    expect(
      elementDeclarations(css, proof).get("font-size"),
      "the hero proof line uses the trame lead token"
    ).toBe("var(--text-lead)")
    expect(
      classTokens(proof),
      "the proof line keeps its contrast-safe colour"
    ).toContain("text-surface/80")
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
})

describe(`accueil — trame type scale and section band (${scenario.name})`, () => {
  it("serves the ADR-0009 Tesla-like type scale", async () => {
    const css = await homepageCss()
    const variables = cssVariables(css)

    // ADR-0009 §2 / the Tesla-like trame §2: one display/title/title-sm
    // weight (500), tighter sizes, sentence-case label at 14 px.
    const changed = [
      {
        name: "--text-display",
        min: 48,
        max: 64,
        lineHeight: 1.05,
        weight: 500,
        tracking: -0.01,
      },
      {
        name: "--text-title",
        min: 28,
        max: 48,
        lineHeight: 1.12,
        weight: 500,
        tracking: -0.01,
      },
      {
        name: "--text-title-sm",
        min: 24,
        max: 36,
        lineHeight: 1.15,
        weight: 500,
        tracking: -0.01,
      },
      {
        name: "--text-lead",
        min: 18,
        max: 20,
        lineHeight: 1.4,
        weight: 400,
        tracking: 0,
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

    // Body moves 15–16 px / 1.5; heading 18–20 / 1.3 at 500 with zero tracking.
    const copy = clampEndsPx(variables.get("--text-copy") ?? "")
    expect(copy).toEqual({ min: 15, max: 16 })
    expect(Number(variables.get("--text-copy--line-height"))).toBe(1.5)

    const heading = clampEndsPx(variables.get("--text-heading") ?? "")
    expect(heading).toEqual({ min: 18, max: 20 })
    expect(Number(variables.get("--text-heading--line-height"))).toBe(1.3)
    expect(Number(variables.get("--text-heading--font-weight"))).toBe(500)
    expect(
      Number(variables.get("--text-heading--letter-spacing")?.replace("em", ""))
    ).toBeCloseTo(0, 4)

    // The old tracked 10.5 px uppercase eyebrow is replaced by 14 px / 500
    // sentence case; meta is 12 px / 400.
    expect(cssLengthPx(variables.get("--text-label") ?? "")).toBe(14)
    expect(Number(variables.get("--text-label--line-height"))).toBe(1.3)
    expect(Number(variables.get("--text-label--font-weight"))).toBe(500)
    expect(
      Number(variables.get("--text-label--letter-spacing")?.replace("em", ""))
    ).toBeCloseTo(0, 4)
    expect(cssLengthPx(variables.get("--text-meta") ?? "")).toBe(12)
    expect(Number(variables.get("--text-meta--line-height"))).toBe(1.5)
    expect(Number(variables.get("--text-meta--font-weight"))).toBe(400)
  })

  it("declares one fluid --spacing-hero clamp with no breakpoint override", async () => {
    const css = await homepageCss()
    const compact = css.replace(/\s+/gu, "")

    expect(compact).toContain("--spacing-hero:clamp(34rem,68svh,42.5rem)")
    const wide = mediaBlockBodies(css, /min-width:\s*48rem/u)
      .join("\n")
      .replace(/\s+/gu, "")
    expect(wide).not.toContain("--spacing-hero:")

    const values = [...css.matchAll(/--spacing-hero\s*:\s*([^;}]+)/gu)].map(
      (match) => match[1].replace(/\s+/gu, "")
    )
    expect(values).toEqual(["clamp(34rem,68svh,42.5rem)"])
    for (const value of values) {
      expect(value, "the retired 100svh hero stays retired").not.toContain(
        "100svh"
      )
      expect(value, "the retired 90svh hero stays retired").not.toContain(
        "90svh"
      )
      expect(value, "the retired 80svh hero stays retired").not.toContain(
        "80svh"
      )
    }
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
      "no served font-size may exceed the 4rem display ceiling (ADR-0009)"
    ).toEqual([])
  })

  it("renders every homepage band through the shared section-band grammar", async () => {
    const page = await fetchPage(HOMEPAGE)
    const { main } = assertCanonicalDocument(page)
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")
    const bands = main.querySelectorAll('[data-slot="section-band"]')
    expect(
      bands.length,
      "every homepage band, including the conditional Chantiers en cours band (#162), uses the shared section-band primitive"
    ).toBe(BAND_COUNT)

    const eyebrows: string[] = []
    for (const band of bands) {
      const eyebrow = band.querySelector('[data-slot="section-band-eyebrow"]')
      expect(eyebrow, "a band needs its eyebrow").not.toBeNull()
      eyebrows.push(textOf(eyebrow as HTMLElement))
      expect(
        elementDeclarations(css, eyebrow as HTMLElement).get("font-size"),
        "the eyebrow uses the sentence-case label token"
      ).toBe("var(--text-label)")
      expect(
        elementDeclarations(css, eyebrow as HTMLElement).get("text-transform")
      ).toBeUndefined()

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

      const tokens = classTokens(band)
      expect(
        tokens,
        "ADR-0009 §4: every band header is centred like Tesla's section header group"
      ).toContain("items-center")
      expect(tokens).not.toContain("items-start")
      expect(tokens).toContain("text-center")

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

    expect(eyebrows).toEqual(BAND_EYEBROWS)

    // The hero copy is centred in a grouped upper-center stack.
    const heroCopy = heroOf(main).querySelector('[data-slot="hero-copy"]')
    const heroCopyTokens = classTokens(heroCopy as HTMLElement)
    expect(heroCopyTokens, "the hero is centred").toContain("text-center")
    expect(
      heroCopyTokens,
      "the hero groups copy and actions from the upper center"
    ).toContain("justify-start")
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
      const tokens = classTokens(claim)
      expect(tokens).toContain("line-clamp-3")
      expect(tokens).toContain("md:line-clamp-2")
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
    const section = sectionByEyebrow(main, "Domaines d’activité")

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
    const section = sectionByEyebrow(main, "Domaines d’activité")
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

    expect(
      linksIn(section)
        .map((link) => link.href)
        .filter((href) => !href.startsWith("/domaines-activite/")),
      "each card pairs its domain page with the published Contact CTA"
    ).toEqual(scenario.publishedDomains.map(() => "/contact"))
  })

  it("renders the domaines as image-led feature cards in one native carousel", async () => {
    const { main } = await fetchHomepage()
    const section = sectionByEyebrow(main, "Domaines d’activité")

    // The sample card section stays on the white surface: no second section
    // and no old paper tile catalogue are mixed into the carousel band.
    expect(section.getAttribute("data-tone")).toBe("surface")
    expect(textOf(section)).not.toContain("Nos engagements")

    const carousel = section.querySelector('[data-slot="card-carousel"]')
    expect(carousel, "the domaines render as one card carousel").not.toBeNull()
    expect(carousel?.getAttribute("role")).toBe("region")
    expect(carousel?.getAttribute("aria-roledescription")).toBe("carrousel")
    expect(carousel?.getAttribute("aria-label")).toBe(
      "Domaines d’activité — cartes"
    )
    expect(
      carousel?.getAttribute("data-count"),
      "the carousel knows how many published slides it carries"
    ).toBe(String(scenario.publishedDomains.length))

    const track = section.querySelector('[data-slot="card-carousel-track"]')
    expect(track, "the carousel is a native horizontal list").not.toBeNull()
    expect(track?.tagName).toBe("UL")
    expect(track?.getAttribute("tabindex")).toBe("0")
    expect(track?.getAttribute("aria-label")).toBe(
      "Domaines d’activité — diapositives"
    )

    const slides = section.querySelectorAll('[data-slot="card-carousel-slide"]')
    expect(
      slides,
      `one slide per published domain of ${scenario.name}`
    ).toHaveLength(scenario.publishedDomains.length)

    const cards = section.querySelectorAll('[data-slot="feature-card"]')
    expect(cards, "each slide carries one image-led feature card").toHaveLength(
      scenario.publishedDomains.length
    )
    expect(section.querySelector('[data-slot="domain-tile"]')).toBeNull()
    expect(section.querySelector('[data-slot="domain-tile-grid"]')).toBeNull()

    cards.forEach((card, index) => {
      const slug = scenario.publishedDomains[index]
      const title = DOMAIN_TITLES[slug]

      expect(card.tagName).toBe("ARTICLE")
      expect(slides[index].querySelector('[data-slot="feature-card"]')).toBe(
        card
      )
      expect(
        textOf(
          card.querySelector(
            '[data-slot="feature-card-eyebrow"]'
          ) as HTMLElement
        ),
        "each card carries its editorial ordinal"
      ).toBe(`Domaine d’activité · ${String(index + 1).padStart(2, "0")}`)

      const heading = card.querySelector('[data-slot="feature-card-title"]')
      expect(
        heading?.tagName,
        "the card title is an h3 under the band h2"
      ).toBe("H3")
      expect(textOf(heading as HTMLElement)).toBe(title)

      const description = card.querySelector(
        '[data-slot="feature-card-description"]'
      )
      if (description) {
        expect(textOf(description).length).toBeGreaterThan(20)
      }

      // Original HAY2010 artwork fills the card, never a stock photograph.
      const visual = card.querySelector('[data-slot="feature-card-media"]')
      expect(visual, "the visual field fills the card").not.toBeNull()
      expect(
        visual?.querySelectorAll("svg[aria-hidden='true']"),
        "the original vector scene is decorative and fills the media layer"
      ).toHaveLength(1)
      expect(
        visual?.querySelectorAll("img, picture, video"),
        "no stock photograph or external image is used for a domain card"
      ).toHaveLength(0)
      expect(
        card
          .querySelector('[data-slot="feature-card-scrim"]')
          ?.getAttribute("aria-hidden"),
        "the legibility scrim is decorative"
      ).toBe("true")

      // Two real actions: the solid domain primary and the light Contact
      // secondary. Filled CTAs carry no trailing arrow (ADR-0009 §4).
      const actions = card.querySelectorAll(
        '[data-slot="feature-card-actions"] a[href]'
      )
      expect(actions, "each card pairs two actions").toHaveLength(2)
      const [primary, secondary] = actions

      expect(primary.getAttribute("data-slot")).toBe("button")
      expect(primary.getAttribute("data-variant")).toBe("primary")
      expect(primary.getAttribute("data-tone")).toBe("inverse")
      expect(textOf(primary)).toBe("Découvrir le domaine")
      expect(primary.getAttribute("aria-label")).toBe(
        `Découvrir le domaine : ${title}`
      )
      expect(primary.getAttribute("href")).toBe(`/domaines-activite/${slug}`)

      expect(secondary.getAttribute("data-slot")).toBe("button")
      expect(secondary.getAttribute("data-variant")).toBe("secondary")
      expect(secondary.getAttribute("data-tone")).toBe("inverse")
      expect(textOf(secondary)).toBe("Nous contacter")
      expect(secondary.getAttribute("aria-label")).toBe(
        `Nous contacter : ${title}`
      )
      expect(secondary.getAttribute("href")).toBe("/contact")

      expect(
        card.querySelectorAll('[data-icon="inline-end"]'),
        "filled and outlined CTAs stay arrow-free"
      ).toHaveLength(0)
    })
  })
})

describe(`accueil — the paper proof band (${scenario.name})`, () => {
  it("keeps repères as a spec list and renders engagements as image-led cards on paper", async () => {
    const { main } = await fetchHomepage()
    const section = sectionByEyebrow(main, "Repères")

    // The approved card system moves the proof band to the quiet paper surface
    // so its full-bleed artwork stands out; the closing CTA is the only ink
    // band after the hero.
    expect(section.getAttribute("data-tone")).toBe("paper")
    const inkBands = sectionsOf(main).filter(
      (candidate) => candidate.getAttribute("data-tone") === "ink"
    )
    expect(
      inkBands,
      "the closing contact CTA is the only ink band among the homepage bands"
    ).toHaveLength(1)
    expect(inkBands[0]?.getAttribute("aria-labelledby")).toBe("accueil-contact")

    const text = textOf(section)
    expect(text).toContain(APPROVED_EXPERIENCE_LINE)
    expect(text).toContain(APPROVED_BASE)
    for (const service of APPROVED_SERVICE_WORDS) {
      expect(text, `the proof band must carry « ${service} »`).toContain(
        service
      )
    }

    const specList = section.querySelector('[data-slot="spec-list"]')
    expect(
      specList,
      "repères render as a definition-list spec list"
    ).not.toBeNull()
    expect(specList?.tagName).toBe("DL")
    expect(specList?.querySelectorAll("dt").length).toBeGreaterThan(0)
    expect(specList?.querySelectorAll("dd").length).toBeGreaterThan(0)
    expect(specList?.querySelectorAll('[data-slot="spec-item"]').length).toBe(4)

    const carousel = section.querySelector('[data-slot="card-carousel"]')
    expect(
      carousel,
      "the engagements are one shared CardCarousel, not old info cards"
    ).not.toBeNull()
    expect(carousel?.getAttribute("aria-label")).toBe("Engagements — cartes")
    const track = section.querySelector('[data-slot="card-carousel-track"]')
    expect(track?.tagName).toBe("UL")
    expect(track?.getAttribute("tabindex")).toBe("0")
    expect(
      section.querySelectorAll(
        '[data-slot="info-card"], [data-slot="info-card-group"]'
      ),
      "the retired text-only info cards are gone"
    ).toHaveLength(0)

    const cards = [...section.querySelectorAll('[data-slot="feature-card"]')]
    expect(cards).toHaveLength(ENGAGEMENT_TITLES.length)
    expect(
      cards.map((card) =>
        textOf(
          card.querySelector('[data-slot="feature-card-title"]') as HTMLElement
        )
      )
    ).toEqual([...ENGAGEMENT_TITLES])

    cards.forEach((card, index) => {
      const title = ENGAGEMENT_TITLES[index]
      expect(card.tagName).toBe("ARTICLE")
      expect(
        textOf(
          card.querySelector(
            '[data-slot="feature-card-eyebrow"]'
          ) as HTMLElement
        )
      ).toBe(`Engagement · ${String(index + 1).padStart(2, "0")}`)
      expect(
        card.querySelector('[data-slot="feature-card-title"]')?.tagName
      ).toBe("H3")
      expect(
        textOf(
          card.querySelector(
            '[data-slot="feature-card-description"]'
          ) as HTMLElement
        ).length
      ).toBeGreaterThan(30)

      const media = card.querySelector('[data-slot="feature-card-media"]')
      expect(media?.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(1)
      expect(
        media?.querySelectorAll("img, picture, figure, video, iframe"),
        "the engagement artwork is original vector art, never a photograph"
      ).toHaveLength(0)
      expect(media?.querySelectorAll("[src]")).toHaveLength(0)

      const actions = [
        ...card.querySelectorAll('[data-slot="feature-card-actions"] a'),
      ]
      expect(
        actions,
        "each engagement card carries two real actions"
      ).toHaveLength(2)
      const [primary, secondary] = actions
      expect(textOf(primary)).toBe("Nous contacter")
      expect(primary.getAttribute("href")).toBe("/contact")
      expect(primary.getAttribute("data-variant")).toBe("primary")
      expect(primary.getAttribute("data-tone")).toBe("inverse")
      expect(primary.getAttribute("aria-label")).toBe(
        `Nous contacter : ${title}`
      )
      expect(textOf(secondary)).toBe("Voir nos réalisations")
      expect(secondary.getAttribute("href")).toBe("/realisations")
      expect(secondary.getAttribute("data-variant")).toBe("secondary")
      expect(secondary.getAttribute("data-tone")).toBe("inverse")
      expect(secondary.getAttribute("aria-label")).toBe(
        `Voir nos réalisations : ${title}`
      )
      expect(card.querySelectorAll('[data-icon="inline-end"]')).toHaveLength(0)
    })

    const dots = section.querySelectorAll('[data-slot="card-carousel-dot"]')
    expect(dots).toHaveLength(ENGAGEMENT_TITLES.length)
    expect(dots[0].getAttribute("aria-current")).toBe("true")
    expect(dots[1].getAttribute("aria-label")).toBe("Afficher Qualité")
    expect(
      section
        .querySelector('[data-slot="card-carousel-prev"]')
        ?.hasAttribute("disabled")
    ).toBe(true)

    // The merged band replaces both old sections: no separate repères or
    // engagements section exists any more.
    expect(BAND_EYEBROWS).not.toContain("Nos engagements")
    expect(
      sectionsOf(main).filter(
        (candidate) =>
          textOf(candidate).includes("Fiabilité") &&
          textOf(candidate).includes("Qualité") &&
          textOf(candidate).includes("Engagement") &&
          textOf(candidate).includes("Sécurité")
      ),
      "engagements exist only inside the proof band"
    ).toHaveLength(1)

    expect(text).not.toMatch(
      /ISO\s?\d|norme ISO|certifi|agrément|ONEE|entreprise agréée/i
    )
    expect(text).not.toMatch(
      /\b(?:nacelle|grue|camion|flotte|parc matériel|matériel|outillage)\b/i
    )
  })

  it("prints no invented figures, no statistics strip and no gated claim", async () => {
    const { main } = await fetchHomepage()
    const mainText = textOf(main)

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
    expect(mainText).not.toMatch(
      /Khemisset|78[.,]?\s?66|187\s?607|14\s+marchés/i
    )

    // The merged proof band (repères + three engagement sentences) stays a
    // facts band, not a statistics strip dressed as figures.
    expect(textOf(sectionByEyebrow(main, "Repères")).length).toBeLessThan(1200)
  })
})

describe(`accueil — réalisations (${scenario.name})`, () => {
  it.runIf(!STATE_B)(
    "keeps the Références sur demande fallback and links /realisations",
    async () => {
      const { main } = await fetchHomepage()
      const section = sectionByEyebrow(main, "Réalisations")
      const text = textOf(section)

      expect(text).toContain("Références sur demande")
      expect(text).toContain(
        "Nos références sont transmises sur demande, après accord des maîtres d’ouvrage."
      )

      expect(
        section.querySelectorAll(
          "article, figure, img, picture, video, [data-slot='card-carousel'], [data-slot='feature-card']"
        ),
        "the fallback must not render project cards or project photography"
      ).toHaveLength(0)

      const hrefs = linksIn(section).map((link) => link.href)
      expect(hrefs).toContain("/realisations")
      expect(
        hrefs.filter((href) => href.startsWith("/realisations/")),
        "gated case-study routes must never be linked"
      ).toEqual([])
    }
  )

  it.runIf(STATE_B)(
    "renders completed Réalisations as image-led cards in the shared carousel",
    async () => {
      const { main } = await fetchHomepage()
      const section = sectionByEyebrow(main, "Réalisations")

      expect(section.getAttribute("data-tone")).toBe("surface")
      const carousel = section.querySelector('[data-slot="card-carousel"]')
      expect(
        carousel,
        "the shared card carousel renders the projects"
      ).not.toBeNull()
      expect(carousel?.getAttribute("role")).toBe("region")
      expect(carousel?.getAttribute("aria-roledescription")).toBe("carrousel")
      expect(carousel?.getAttribute("aria-label")).toBe(
        "Réalisations choisies — cartes"
      )
      expect(
        carousel?.querySelector('[data-slot="card-carousel-track"]')?.tagName
      ).toBe("UL")
      expect(section.querySelector('[data-slot="tile-grid"]')).toBeNull()
      expect(section.querySelector('[data-slot="tile"]')).toBeNull()

      const cards = [...section.querySelectorAll('[data-slot="feature-card"]')]
      expect(cards).toHaveLength(TILE_TITLES.length)
      expect(
        cards.map((card) =>
          textOf(
            card.querySelector(
              '[data-slot="feature-card-title"]'
            ) as HTMLElement
          )
        ),
        "titles follow the seam order (featured then newest)"
      ).toEqual([...TILE_TITLES])

      cards.forEach((card, index) => {
        const expected = TILES[index]
        expect(card.tagName).toBe("ARTICLE")
        expect(card.getAttribute("data-slot")).toBe("feature-card")

        const eyebrow = textOf(
          card.querySelector(
            '[data-slot="feature-card-eyebrow"]'
          ) as HTMLElement
        )
        expect(
          eyebrow,
          "the eyebrow carries the record's factual metadata"
        ).toContain(expected.domaineTitre)
        if (expected.maitreOuvrage) {
          expect(eyebrow).toContain(expected.maitreOuvrage)
        }
        expect(eyebrow).toContain(expected.lieu)
        expect(eyebrow).toContain(String(expected.annee))
        expect(eyebrow).not.toContain("En cours")

        const title = card.querySelector('[data-slot="feature-card-title"]')
        expect(title?.tagName).toBe("H3")
        expect(textOf(title as HTMLElement)).toBe(expected.title)

        const description = card.querySelector(
          '[data-slot="feature-card-description"]'
        )
        expect(textOf(description as HTMLElement)).toBe(expected.scope)

        const media = card.querySelector('[data-slot="feature-card-media"]')
        expect(media, "the artwork fills the card").not.toBeNull()
        if (expected.media) {
          expect(
            media?.querySelectorAll("img"),
            "a cleared cover renders as the full-bleed card image"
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
        expect(actions, "each project card carries two actions").toHaveLength(2)
        expect(textOf(actions[0])).toBe("Voir la réalisation")
        expect(actions[0].getAttribute("href")).toBe(
          `/realisations/${expected.slug}`
        )
        expect(actions[0].getAttribute("data-variant")).toBe("primary")
        expect(actions[0].getAttribute("data-tone")).toBe("inverse")
        expect(actions[0].getAttribute("aria-label")).toBe(
          `Voir la réalisation : ${expected.title}`
        )
        expect(textOf(actions[1])).toBe("Nous contacter")
        expect(actions[1].getAttribute("href")).toBe("/contact")
        expect(actions[1].getAttribute("data-variant")).toBe("secondary")
        expect(actions[1].getAttribute("data-tone")).toBe("inverse")
        expect(actions[1].getAttribute("aria-label")).toBe(
          `Nous contacter : ${expected.title}`
        )
        expect(card.querySelectorAll('[data-icon="inline-end"]')).toHaveLength(
          0
        )
      })

      const dots = section.querySelectorAll('[data-slot="card-carousel-dot"]')
      if (TILES.length > 1) {
        expect(dots).toHaveLength(TILES.length)
        expect(dots[0].getAttribute("aria-current")).toBe("true")
        expect(
          section
            .querySelector('[data-slot="card-carousel-prev"]')
            ?.hasAttribute("disabled")
        ).toBe(true)
        expect(
          section
            .querySelector('[data-slot="card-carousel-next"]')
            ?.hasAttribute("disabled")
        ).toBe(false)
      } else {
        expect(dots).toHaveLength(0)
        expect(
          section.querySelector('[data-slot="card-carousel-next"]')
        ).toBeNull()
      }

      expect(linksIn(section).map((link) => link.href)).toContain(
        "/realisations"
      )
    }
  )

  it("ships the feature-card hover and motion guards", async () => {
    const css = await homepageCss()
    const fineHover = mediaBlockBodies(
      css,
      /\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)/
    ).join("\n")
    expect(fineHover, "the card artwork eases in on a fine pointer").toMatch(
      /\.feature-card:hover\s+\.feature-card__media\s*\{[^}]*transform:\s*scale\(1\.025\)/u
    )

    const motionSafe = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*no-preference\)/
    ).join("\n")
    expect(
      motionSafe,
      "the card media transition is named and branded"
    ).toMatch(
      /\.feature-card__media\s*\{[^}]*transition:\s*transform\s+(?:600ms|\.6s|0\.6s)\s+var\(--ease-out\)/u
    )
    expect(
      motionSafe,
      "the carousel rail scrolls smoothly when motion is welcome"
    ).toMatch(/\.feature-carousel__track\s*\{[^}]*scroll-behavior:\s*smooth/u)

    const reduced = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*reduce\)/
    ).join("\n")
    expect(reduced, "the artwork stands still under reduced motion").toMatch(
      /\.feature-card:hover\s+\.feature-card__media\s*\{[^}]*transform:\s*none/u
    )
    expect(reduced).not.toContain("scroll-behavior: smooth")
  })
})

/**
 * Accueil — the conditional « Chantiers en cours » band (#156/#162).
 *
 * The band exists only when at least one ongoing record is published, sits
 * after the completed tiles in state B or after the « Références sur demande »
 * fallback in state A, orders newest first, caps at two, and never flips the
 * homepage into state B.
 */
describe(`accueil — Chantiers en cours (${scenario.name})`, () => {
  it("renders the band only when an ongoing record is published, in its state's position", async () => {
    const { main } = await fetchHomepage()
    const sections = sectionsOf(main)
    const ongoing = main.querySelector(
      'section[aria-labelledby="accueil-chantiers"]'
    )

    if (!HAS_ONGOING) {
      expect(
        ongoing,
        "no ongoing record published → no Chantiers en cours band"
      ).toBeNull()
      expect(textOf(main)).not.toContain("Chantiers en cours")
      return
    }

    expect(
      ongoing,
      "an ongoing record renders the conditional band"
    ).not.toBeNull()
    const band = ongoing as HTMLElement

    // Position: state B after the completed tiles and before intro; state A
    // after the fallback and before the contact CTA (#156/#162).
    const completedOrFallback = sectionByLabel(main, "accueil-realisations")
    const bandIndex = sections.indexOf(band)
    const anchoredIndex = sections.indexOf(completedOrFallback)
    expect(anchoredIndex).toBeGreaterThanOrEqual(0)
    expect(bandIndex).toBe(anchoredIndex + 1)
    if (STATE_B) {
      expect(bandIndex).toBeLessThan(
        sections.indexOf(sectionByLabel(main, "accueil-intro"))
      )
    } else {
      const contact = sections[sections.length - 1]
      expect(bandIndex).toBeLessThan(sections.indexOf(contact))
      expect(
        sections.indexOf(sectionByLabel(main, "accueil-intro")),
        "an ongoing record alone never promotes the page to the projects-first order"
      ).toBeLessThan(bandIndex)
    }

    // Structure: the shared Band / SectionBand / ProjectCardCarousel grammar.
    expect(band.getAttribute("data-tone")).toBe("surface")
    expect(band.getAttribute("aria-labelledby")).toBe("accueil-chantiers")
    const label = band.querySelector('[data-slot="section-band-eyebrow"]')
    expect(textOf(label as HTMLElement)).toBe("Réalisations")
    const claim = band.querySelector('[data-slot="section-band-claim"]')
    expect(textOf(claim as HTMLElement)).toBe("Chantiers en cours")
    expect(claim?.getAttribute("id")).toBe("accueil-chantiers")
    expect(
      sections.filter(
        (section) =>
          section.getAttribute("aria-labelledby") === "accueil-chantiers"
      ),
      "the band id is unique"
    ).toHaveLength(1)

    expect(band.querySelector('[data-slot="tile-grid"]')).toBeNull()
    const carousel = band.querySelector('[data-slot="card-carousel"]')
    expect(carousel, "the band uses the shared card carousel").not.toBeNull()
    expect(carousel?.getAttribute("aria-label")).toBe(
      "Chantiers en cours — cartes"
    )
    expect(carousel?.getAttribute("role")).toBe("region")
    expect(
      carousel?.querySelector('[data-slot="card-carousel-track"]')?.tagName
    ).toBe("UL")

    const cards = band.querySelectorAll('[data-slot="feature-card"]')
    expect(cards).toHaveLength(Math.min(ONGOING.length, 2))
    expect(
      [...cards].map((card) =>
        textOf(
          card.querySelector('[data-slot="feature-card-title"]') as HTMLElement
        )
      ),
      "the band is newest first and capped at two on the homepage"
    ).toEqual(ONGOING_TITLES)

    cards.forEach((card, index) => {
      const expected = HOME_ONGOING[index]
      const eyebrow = textOf(
        card.querySelector('[data-slot="feature-card-eyebrow"]') as HTMLElement
      )
      expect(
        eyebrow,
        "the ongoing status is visible in the card eyebrow"
      ).toContain("En cours")
      expect(eyebrow).toContain(expected.domaineTitre)
      expect(eyebrow).toContain(expected.lieu)
      expect(eyebrow).toContain(String(expected.annee))

      const actions = [
        ...card.querySelectorAll('[data-slot="feature-card-actions"] a'),
      ]
      expect(actions, "the ongoing card has two actions").toHaveLength(2)
      expect(textOf(actions[0])).toBe("Voir le chantier")
      expect(textOf(actions[0])).not.toContain("Voir la réalisation")
      expect(actions[0].getAttribute("href")).toBe(
        `/realisations/${expected.slug}`
      )
      expect(actions[0].getAttribute("data-variant")).toBe("primary")
      expect(actions[0].getAttribute("aria-label")).toBe(
        `Voir le chantier : ${expected.title}`
      )
      expect(textOf(actions[1])).toBe("Nous contacter")
      expect(actions[1].getAttribute("href")).toBe("/contact")
      expect(actions[1].getAttribute("data-variant")).toBe("secondary")

      const media = card.querySelector('[data-slot="feature-card-media"]')
      expect(media?.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(1)
      expect(media?.querySelectorAll("img, picture, video")).toHaveLength(0)
      expect(card.querySelector("progress, meter")).toBeNull()
      expect(textOf(card)).not.toMatch(/\d+\s*%|progression|avancement/i)

      // Results are a completed-work claim and never appear on an ongoing card.
      expect(
        card.querySelector('[data-slot="feature-card-description"]')
          ?.textContent
      ).toBe(expected.scope)
    })

    const dots = band.querySelectorAll('[data-slot="card-carousel-dot"]')
    if (HOME_ONGOING.length > 1) {
      expect(dots).toHaveLength(HOME_ONGOING.length)
      expect(dots[0].getAttribute("aria-current")).toBe("true")
      expect(
        band
          .querySelector('[data-slot="card-carousel-prev"]')
          ?.hasAttribute("disabled")
      ).toBe(true)
    } else {
      expect(dots).toHaveLength(0)
      expect(band.querySelector('[data-slot="card-carousel-prev"]')).toBeNull()
    }

    // No progress bar, percentage, unverified completion date, result or
    // testimonial ever renders in the band.
    expect(band.querySelectorAll("progress, meter")).toHaveLength(0)
    expect(textOf(band)).not.toMatch(/\d+\s*%/)
    expect(textOf(band)).not.toContain("Livraison prévue")
    expect(band.querySelectorAll("blockquote, q")).toHaveLength(0)
    expect(textOf(band)).not.toContain("Résultats")
    for (const expected of HOME_ONGOING) {
      if (expected.expectedCompletion !== undefined) {
        expect(
          textOf(band),
          "expectedCompletion is never rendered as a public date"
        ).not.toContain(String(expected.expectedCompletion))
      }
    }
  })

  it("keeps ongoing records out of the completed cards and never flips state A", async () => {
    const { main } = await fetchHomepage()
    const completed = sectionByLabel(main, "accueil-realisations")
    const completedCards = completed.querySelectorAll(
      '[data-slot="feature-card"]'
    )

    if (STATE_B) {
      expect(
        [...completedCards].map((card) =>
          textOf(
            card.querySelector(
              '[data-slot="feature-card-title"]'
            ) as HTMLElement
          )
        ),
        "the completed band keeps the featured-first seam order, never ongoing records"
      ).toEqual(TILE_TITLES)
    } else {
      expect(completedCards).toHaveLength(0)
      expect(textOf(completed)).toContain("Références sur demande")
    }

    for (const title of ONGOING_TITLES) {
      expect(
        textOf(completed),
        "ongoing records never mix into the completed carousel"
      ).not.toContain(title)
    }

    // The homepage state switch reads completed Réalisations only: an ongoing
    // record alone keeps state A (fallback + intro first, no projects-first).
    if (!STATE_B) {
      expect(sectionByLabel(main, "accueil-intro")).not.toBeNull()
      expect(textOf(completed)).toContain("Références sur demande")
    }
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
    expect(main.querySelectorAll("video, iframe")).toHaveLength(0)

    // #156/#157 fixes the completed tile grid to state B only; #162 adds the
    // conditional Chantiers en cours band (one tile per ongoing record, capped
    // at two) in either state. The approved card system adds one <article> per
    // published Domaine, one per completed Réalisation, one per ongoing
    // chantier shown, and one per engagement on the proof band. No other
    // article/teaser surface exists.
    expect(main.querySelectorAll("article")).toHaveLength(
      scenario.publishedDomains.length +
        TILE_TITLES.length +
        HOME_ONGOING.length +
        ENGAGEMENT_TITLES.length
    )
  })

  it("closes on the near-black contact CTA linking the published contact page", async () => {
    const { main } = await fetchHomepage()
    const sections = sectionsOf(main)
    const cta = sections[sections.length - 1]

    expect(cta.getAttribute("data-tone")).toBe("ink")
    const heading = cta.querySelector('[data-slot="section-band-claim"]')
    if (!heading) throw new Error("the contact CTA must carry its claim")
    expect(textOf(heading)).toMatch(/\?$/)
    expect(textOf(heading)).toMatch(
      /projet d’électricité|éclairage|énergie/i
    )

    const links = linksIn(cta)
    expect(links.map((link) => link.href)).toEqual(["/contact"])
    expect(links[0].label.length, "the CTA link needs a label").toBeGreaterThan(
      0
    )

    const button = cta.querySelector('a[data-slot="button"]')
    expect(
      button,
      "the closing CTA must be the shared Button primitive"
    ).not.toBeNull()
    expect(
      button?.getAttribute("data-variant"),
      "the near-black contact band needs the electric primary action"
    ).toBe("primary")
    expect(
      button?.getAttribute("data-tone"),
      "on the ink band the primary uses the inverse tone"
    ).toBe("inverse")
  })
})

describe(`accueil — interaction contract (${scenario.name})`, () => {
  it("ships the card carousel controls and retires the old tile, domain and info-card primitives", async () => {
    const page = await fetchPage(HOMEPAGE)
    const { main } = assertCanonicalDocument(page)
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")

    // The rollout replaces every retired card primitive with the shared
    // FeatureCard / CardCarousel pair. No old tile or info-card DOM survives.
    for (const selector of [
      '[data-slot="tile"]',
      '[data-slot="tile-grid"]',
      '[data-slot="domain-tile"]',
      '[data-slot="domain-tile-grid"]',
      '[data-slot="info-card"]',
      '[data-slot="info-card-group"]',
    ]) {
      expect(
        main.querySelectorAll(selector),
        `${selector} is retired`
      ).toHaveLength(0)
    }
    expect(css).not.toMatch(
      /data-slot=["']?(?:tile|tile-grid|domain-tile|info-card|info-card-group)["']?/u
    )

    const carousels = [...main.querySelectorAll('[data-slot="card-carousel"]')]
    expect(
      carousels.length,
      "every card surface uses the shared carousel"
    ).toBeGreaterThanOrEqual(2)
    for (const carousel of carousels) {
      expect(carousel.getAttribute("role")).toBe("region")
      expect(carousel.getAttribute("aria-roledescription")).toBe("carrousel")
      expect(carousel.getAttribute("aria-label")).toBeTruthy()
      expect(
        carousel.querySelectorAll('[data-slot="card-carousel-slide"]').length,
        "every carousel owns at least one slide"
      ).toBeGreaterThan(0)
      const track = carousel.querySelector('[data-slot="card-carousel-track"]')
      expect(track?.tagName).toBe("UL")
      const slideCount = carousel.querySelectorAll(
        '[data-slot="card-carousel-slide"]'
      ).length
      expect(track?.getAttribute("tabindex") ?? null).toBe(
        slideCount > 1 ? "0" : null
      )
      const dots = carousel.querySelectorAll('[data-slot="card-carousel-dot"]')
      if (dots.length > 1) {
        expect(
          carousel.querySelector('[data-slot="card-carousel-prev"]')?.tagName
        ).toBe("BUTTON")
        expect(
          carousel.querySelector('[data-slot="card-carousel-next"]')?.tagName
        ).toBe("BUTTON")
      }
    }

    const fineHover = mediaBlockBodies(
      css,
      /\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)/
    ).join("\n")
    expect(
      fineHover,
      "the carousel arrow brightens on a fine pointer"
    ).toMatch(
      /\.feature-carousel__arrow:hover:not\(:disabled\)\s*\{[^}]*background-color:\s*var\(--color-surface\)/
    )
    expect(fineHover, "the card artwork scales in on a fine pointer").toMatch(
      /\.feature-card:hover\s+\.feature-card__media\s*\{[^}]*transform:\s*scale\(1\.025\)/
    )

    const motionSafe = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*no-preference\)/
    ).join("\n")
    expect(
      motionSafe,
      "the carousel rail scrolls smoothly only when motion is welcome"
    ).toMatch(/\.feature-carousel__track\s*\{[^}]*scroll-behavior:\s*smooth/u)
    expect(
      motionSafe,
      "the arrow press scales in over 150 ms on the brand ease-out"
    ).toMatch(
      /\.feature-carousel__arrow:active:not\(:disabled\)\s*\{[^}]*scale:\s*(?:0?\.94)/
    )

    const reduced = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*reduce\)/
    ).join("\n")
    expect(
      reduced,
      "the card artwork must stand still under reduced motion"
    ).toMatch(
      /\.feature-card:hover\s+\.feature-card__media\s*\{[^}]*transform:\s*none/
    )
    expect(reduced).not.toContain("scroll-behavior: smooth")
  })
})

describe(`accueil — motion and metadata (${scenario.name})`, () => {
  it("serves no hero animation", async () => {
    const css = await homepageCss()

    // #156 "Motion and hover": arrow nudge only. The hero stays static; the
    // shadcn @magicui/marquee keyframes live in globals.css for the references
    // strip directly below the hero.
    expect(css).not.toMatch(/@keyframes\s+(?:accueil-rise|accueil-ken-burns)\b/u)
    expect(css).not.toContain("accueil-hero-copy")
    expect(css).not.toContain("accueil-hero-media")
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
    expect(description).toMatch(/éclairage/i)
    expect(description).not.toMatch(
      /agrément|ONEE|certifi|depuis (?:2004|2011)|leader|n°1/i
    )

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
 * Logo client trust strip (#68/#69), reshaped by #156/#157: a static wrap of
 * at most eight marks on paper, no visible heading, omitted when empty. The
 * fixture corpus publishes zero marks; the presence side is proven over the
 * live CMS in `tests/cms/cms.test.ts`.
 */
describe(`accueil — client logos (${scenario.name})`, () => {
  it("omits the client logos band entirely when no logo is active", async () => {
    const { main } = await fetchHomepage()

    // No heading, no band, no orphan image: an empty strip is never rendered.
    expect(textOf(main)).not.toContain("Ils nous font confiance")
    expect(textOf(main)).not.toContain(
      "La confiance des acteurs publics et privés"
    )
    expect(main.querySelector('[data-slot="client-logos"]')).toBeNull()
    expect(main.querySelector('[data-slot="client-logo"]')).toBeNull()
    expect(main.querySelector('[data-slot="client-logos-band"]')).toBeNull()

    // Removing the band leaves the content order untouched.
    expect(
      sectionsOf(main)
        .filter(
          (section) =>
            section.querySelector('[data-slot="section-band"]') !== null
        )
        .map((section) =>
          textOf(
            section.querySelector(
              '[data-slot="section-band-eyebrow"]'
            ) as HTMLElement
          )
        )
    ).toEqual(BAND_EYEBROWS)
  })

  it("ships the monochrome mark sizing and the fine-pointer hover styling", async () => {
    const css = await homepageCss()

    // The shared mark box (ADR-0015; mirrored in the admin preview and
    // custom.scss, guarded by tests/cms/schema.test.ts): uniform 32 → 40 px
    // height, 140 px max width, contained artwork, forced to ink
    // (brightness-0, no invert) at 60 % on the white surface band.
    expect(css, "the mark height must be shipped").toMatch(/\.h-8\s*\{/)
    expect(css, "the desktop mark height must be shipped").toMatch(
      /\.md\\:h-10\s*\{/
    )
    expect(css, "the mark width must be bounded").toMatch(/max-width:\s*140px/)
    expect(css, "the artwork must stay contained").toMatch(
      /\.object-contain\s*\{/
    )
    expect(css, "the marks are forced to ink").toMatch(/\.brightness-0\s*\{/)
    expect(css, "the default opacity is 60 %").toMatch(/\.opacity-60\s*\{/)

    // #156: the paper band no longer inverts marks to white on navy. The
    // rendered mark's class list is asserted in tests/cms/cms.test.ts; a CSS
    // utility scan cannot prove it because Tailwind also scans test prose.

    const fineHover = mediaBlockBodies(
      css,
      /\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)/
    ).join("\n")
    expect(
      fineHover,
      "hovering a mark must raise it to full opacity on a fine pointer"
    ).toMatch(/\.hover\\:opacity-100:hover\s*\{[^}]*opacity:\s*(?:1|100%)/)
  })

  it("ships the Buffer-style marquee motion, hover-pause, and reduced-motion guards (ADR-0015)", async () => {
    const css = await homepageCss()

    expect(css, "marquee keyframes must be shipped").toMatch(
      /@keyframes\s+marquee\s*\{/
    )
    expect(css, "marquee track hook must be styled").toContain(
      "[data-marquee-track]"
    )

    const motionSafe = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*no-preference\)/
    ).join("\n")
    expect(
      motionSafe,
      "marquee animation must be opt-in under prefers-reduced-motion: no-preference"
    ).toMatch(/\[data-marquee-track\]\s*\{[^}]*animation:\s*marquee\b/)

    const fineHover = mediaBlockBodies(
      css,
      /\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)/
    ).join("\n")
    expect(
      fineHover,
      "marquee must pause on fine-pointer hover/focus-within"
    ).toMatch(
      /\[data-slot=["']?client-logos["']?\]\[data-mode=["']?marquee["']?\]:hover\s+\[data-marquee-track\][^}]*animation-play-state:\s*paused/
    )

    const reduced = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*reduce\)/
    ).join("\n")
    expect(
      reduced,
      "reduced motion must hide clone tracks"
    ).toMatch(/\[data-marquee-track=["']?clone["']?\][^{]*\{[^}]*display:\s*none/)
    expect(
      reduced,
      "reduced motion must hide edge fades"
    ).toMatch(
      /\[data-slot=["']?client-logos-fade["']?\][^{]*\{[^}]*display:\s*none/
    )
  })
})
