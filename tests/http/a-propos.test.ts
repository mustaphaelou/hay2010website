import type { HTMLElement } from "node-html-parser"
import { describe, expect, it } from "vitest"

import {
  assertCanonicalDocument,
  assertNotFoundDocument,
  elementChildren,
  elementDeclarations,
  fetchPage,
  fetchStylesheets,
  findAnalyticsSignals,
  findConsentBanners,
  findTrackingCookies,
  isFrench,
  mediaBlocks,
  textOf,
} from "./helpers"
import { scenario } from "./scenarios"

/**
 * À propos over HTTP — ticket #25 acceptance:
 * - the institutional page renders the cleared identity/positioning content;
 * - the activity/perimeter, mission/vision/values and qualité/sécurité/
 *   conformité sections render once each, in the decided order;
 * - history, team and certification material stay absent while gated, and the
 *   page links to no unpublished certifications section;
 * - metadata is unique, French and carries no unverified claim.
 *
 * Ticket #63 additionally pins the page on the shared interaction and layout
 * system: the closing CTA is the accent-surface Button rendered as a link, the
 * certifications extension link stays absent while its P2 rubrique is gated,
 * every band uses the fluid page shell, the type roles come from the rem-bounded
 * scale with body copy at 15 px or more, and the chapter indices are tabular.
 *
 * The expected wording comes from the decided documents
 * (docs/company/facts-register.md §5.3, docs/spec/p1-website-build.md
 * "Static rubriques"), not from the fixture corpus under test. Styles are read
 * from the served stylesheet, never from a list of class names.
 */

const A_PROPOS = "/a-propos"

/** The scenario where À propos is closed proves the gate from the other side. */
const A_PROPOS_GATED = scenario.gatedRoutes.includes(A_PROPOS)

/** One rule the served stylesheet applies through a class an element carries. */
interface AppliedRule {
  /** The `@media` query the rule sits in, or `null` at the top level. */
  readonly condition: string | null
  /** The interaction state the selector targets. */
  readonly state: "base" | "hover" | "active"
  readonly declarations: ReadonlyMap<string, string>
}

/** Escape one class name the way the compiled selector escapes it. */
function escapeSelector(className: string): string {
  return className.replace(/([!"#$%&'()*+,./:;<=>?@[\\\]^`{|}~])/g, "\\$1")
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

/** Parse a declaration block into a property map (values hold no `;`). */
function declarationsOf(body: string): Map<string, string> {
  const declarations = new Map<string, string>()
  for (const part of body.split(";")) {
    const separator = part.indexOf(":")
    if (separator < 0) continue
    declarations.set(
      part.slice(0, separator).trim(),
      part.slice(separator + 1).trim()
    )
  }
  return declarations
}

/** The class tokens an element carries, as served. */
function classTokens(element: HTMLElement): string[] {
  return (element.getAttribute("class") ?? "").split(/\s+/u).filter(Boolean)
}

// The production stylesheet is large; read its media blocks once per document.
let cachedMedia: {
  css: string
  blocks: ReturnType<typeof mediaBlocks>
} | null = null

function mediaFor(css: string): ReturnType<typeof mediaBlocks> {
  if (cachedMedia?.css !== css) cachedMedia = { css, blocks: mediaBlocks(css) }
  return cachedMedia.blocks
}

/**
 * Every rule the served stylesheet applies to an element through the classes it
 * actually carries — at rest and in its `:hover` / `:active` states, tagged with
 * the `@media` query each one sits in.
 *
 * This is the element's compiled-style contract, not a class-name list: the
 * test reads the element the page served and the stylesheet the browser got.
 */
function appliedRules(css: string, element: HTMLElement): AppliedRule[] {
  const classes = (element.getAttribute("class") ?? "")
    .split(/\s+/)
    .filter(Boolean)
  const media = mediaFor(css)
  const rules: AppliedRule[] = []

  for (const className of classes) {
    const selector = escapeRegExp(escapeSelector(className))
    const pattern = new RegExp(
      `\\.${selector}(?::(hover|active))?\\s*\\{([^}]*)\\}`,
      "g"
    )
    for (const match of css.matchAll(pattern)) {
      const state: AppliedRule["state"] =
        (match[1] as AppliedRule["state"] | undefined) ?? "base"
      // Nested blocks also contain their children, so the shortest matching
      // query is the innermost — the one whose condition actually applies.
      const condition =
        media
          .filter((block) => block.body.includes(match[0]))
          .map((block) => block.condition)
          .sort((left, right) => left.length - right.length)[0] ?? null
      rules.push({ condition, state, declarations: declarationsOf(match[2]) })
    }
  }

  return rules
}

/** Declarations an element receives at rest from its own classes, last wins. */
function baseDeclarations(
  css: string,
  element: HTMLElement
): Map<string, string> {
  const declarations = new Map<string, string>()
  for (const rule of appliedRules(css, element)) {
    if (rule.state !== "base" || rule.condition !== null) continue
    for (const [property, value] of rule.declarations) {
      declarations.set(property, value)
    }
  }
  return declarations
}

/** The nearest declaration of `property`, walking up the served element tree. */
function inheritedDeclaration(
  css: string,
  element: HTMLElement,
  property: string
): string | null {
  let node: HTMLElement | null = element
  while (node) {
    const value = baseDeclarations(css, node).get(property)
    if (value) return value
    node = node.parentNode as HTMLElement | null
  }
  return null
}

/** First definition of one custom property in the served stylesheet. */
function customProperty(css: string, name: string): string | null {
  const pattern = new RegExp(
    `(?:^|[;{])\\s*${escapeRegExp(name)}\\s*:\\s*([^;}]+)`
  )
  return pattern.exec(css)?.[1].trim() ?? null
}

/**
 * Resolve a `var(--x[, fallback])` chain against the rule's own declarations
 * first, then the served stylesheet. The reset layer seeds Tailwind's private
 * `--tw-*` variables with `initial`; the utility rule that sets the public
 * property overrides them in its own block.
 */
function resolveValue(
  css: string,
  value: string,
  declarations?: ReadonlyMap<string, string>,
  depth = 0
): string {
  if (depth > 8 || !value.includes("var(")) return value
  return value.replace(
    /var\(\s*(--[\w-]+)\s*(?:,\s*[^)]*)?\)/g,
    (token, name: string) => {
      const declared = declarations?.get(name) ?? customProperty(css, name)
      return declared === null || declared === undefined
        ? token
        : resolveValue(css, declared, declarations, depth + 1)
    }
  )
}

/** Evaluate a length the suite can read: `rem`, `px`, or `calc(rem * n)`. */
function lengthInPx(value: string): number | null {
  const trimmed = value.trim()
  const rem = /^(-?[\d.]+)rem$/.exec(trimmed)
  if (rem) return Number(rem[1]) * 16
  const px = /^(-?[\d.]+)px$/.exec(trimmed)
  if (px) return Number(px[1])
  const scaled = /^calc\(\s*(-?[\d.]+)rem\s*\*\s*([\d.]+)\s*\)$/.exec(trimmed)
  if (scaled) return Number(scaled[1]) * Number(scaled[2]) * 16
  return null
}

/** The three arguments of a `clamp()`, or `null` for any other value. */
function clampParts(value: string): [string, string, string] | null {
  const match = /^clamp\(\s*([^,]+),\s*([^,]+),\s*([^)]+)\)$/.exec(value.trim())
  return match ? [match[1].trim(), match[2].trim(), match[3].trim()] : null
}

/** The sections of the À propos trame, in document order. */
function sectionsOf(main: HTMLElement): HTMLElement[] {
  return elementChildren(main).filter(
    (element) => element.tagName === "SECTION"
  )
}

/** The stylesheet the À propos page ships, as one document. */
async function aProposCss(): Promise<string> {
  const page = await fetchPage(A_PROPOS)
  expect(
    page.status,
    `À propos must be served in scenario "${scenario.name}"`
  ).toBe(200)
  return (await fetchStylesheets(page))
    .map((stylesheet) => stylesheet.text)
    .join("\n")
}

/** Required sections, in the order the spec fixes for the À propos trame. */
const REQUIRED_SECTIONS = [
  "Activité et périmètre",
  "Mission, vision et valeurs",
  "Qualité, sécurité et conformité",
] as const

async function fetchOpenAPropos() {
  const page = await fetchPage(A_PROPOS)
  expect(
    page.status,
    `À propos must be served in scenario "${scenario.name}"`
  ).toBe(200)
  return { page, canonical: assertCanonicalDocument(page) }
}

describe.skipIf(A_PROPOS_GATED)(`À propos page (${scenario.name})`, () => {
  it("serves a French institutional document with one h1", async () => {
    const { canonical } = await fetchOpenAPropos()

    expect(canonical.html.getAttribute("lang")).toBe("fr")
    expect(canonical.main.querySelectorAll("h1")).toHaveLength(1)
    const heading = canonical.main.querySelector("h1")
    expect(heading, "À propos must carry a page heading").not.toBeNull()
    expect(textOf(heading as NonNullable<typeof heading>)).toBe("À propos")

    // A serious page, not an empty shell: substantive body copy below the h1.
    expect(
      textOf(canonical.main).length,
      "the page must carry substantive institutional copy"
    ).toBeGreaterThan(600)
  })

  it("opens with the cleared identity and positioning paragraph", async () => {
    const { canonical } = await fetchOpenAPropos()
    const mainText = textOf(canonical.main)

    // Approved positioning line (facts register §5.3), typographic apostrophes.
    expect(mainText).toContain(
      "Depuis plus de 10 ans, HAY2010 accompagne les collectivités et les entreprises dans leurs projets d’éclairage public et d’électrification."
    )
    expect(mainText).toContain("HAY2010")
    expect(mainText).toContain("Rabat")
  })

  it("renders the approved experience line and the exact gérant line", async () => {
    const { canonical } = await fetchOpenAPropos()
    const mainText = textOf(canonical.main)

    expect(mainText).toContain("Plus de 10 ans d’expérience")

    // Name and title only (facts register §2.1): exactly one occurrence, no
    // biography, quote or photograph attached to it.
    expect(mainText).toMatch(/Gérant\s*:\s*Rahhal Essamlali/)
    expect(mainText.match(/Rahhal Essamlali/g) ?? []).toHaveLength(1)
  })

  it("renders the required sections once each, in the decided order", async () => {
    const { canonical } = await fetchOpenAPropos()
    const headings = canonical.main
      .querySelectorAll("h2")
      .map((heading) => textOf(heading))

    // spec §"Static rubriques" (À propos): identity (h1 area) → activity and
    // perimeter → mission/vision/values → qualité/sécurité/conformité block.
    let previousIndex = -1
    for (const required of REQUIRED_SECTIONS) {
      const matches = headings.reduce<number[]>(
        (indexes, heading, index) =>
          heading === required ? [...indexes, index] : indexes,
        []
      )
      expect(
        matches,
        `section « ${required} » must render exactly once`
      ).toHaveLength(1)
      expect(
        matches[0],
        `section « ${required} » is out of order`
      ).toBeGreaterThan(previousIndex)
      previousIndex = matches[0]
    }

    // Each section heading labels its own section landmark (accessible name).
    for (const heading of canonical.main.querySelectorAll("h2")) {
      const id = heading.getAttribute("id")
      expect(id, "every h2 must carry an id").toBeTruthy()
      expect(heading.closest("section")?.getAttribute("aria-labelledby")).toBe(
        id
      )
    }
  })

  it("states the activity and perimeter without overclaiming coverage", async () => {
    const { canonical } = await fetchOpenAPropos()
    const mainText = textOf(canonical.main)

    // The four approved launch services (facts register §2.2).
    for (const service of [
      "Éclairage public",
      "Réseaux HTA/MT",
      "MT/BT",
      "Postes de transformation",
      "CFO/CFA",
    ]) {
      expect(mainText, `the activity section must name ${service}`).toContain(
        service
      )
    }

    // Base is Rabat (facts register §2.1); national coverage is not confirmed,
    // so no page-wide coverage claim may be made.
    expect(mainText).toContain("Rabat")
    expect(
      mainText,
      "the page must not claim national coverage before the owner confirms it"
    ).not.toMatch(
      /partout au Maroc|tout le Maroc|sur tout le territoire|toutes les régions|ensemble du Royaume|couverture nationale/i
    )
  })

  it("grounds mission, vision and values in how the company works", async () => {
    const { canonical } = await fetchOpenAPropos()
    const itemTitles = canonical.main
      .querySelectorAll("h3")
      .map((heading) => textOf(heading))
    const mainText = textOf(canonical.main)

    expect(itemTitles).toEqual(
      expect.arrayContaining(["Notre mission", "Notre vision", "Nos valeurs"])
    )
    for (const value of [
      "qualité d’exécution",
      "sécurité",
      "délais",
      "conformité",
    ]) {
      expect(mainText.toLowerCase()).toContain(value)
    }
  })

  it("renders the qualité/sécurité/conformité block from cleared wording only", async () => {
    const { canonical } = await fetchOpenAPropos()
    const itemTitles = canonical.main
      .querySelectorAll("h3")
      .map((heading) => textOf(heading))

    expect(itemTitles).toEqual(
      expect.arrayContaining(["Qualité", "Sécurité", "Conformité"])
    )
  })

  it("keeps gated history, team and certification claims off the page", async () => {
    const { canonical } = await fetchOpenAPropos()
    const mainText = textOf(canonical.main)

    // Facts register §3: no founding year and no "depuis 20xx" claim while the
    // register keeps them gated.
    expect(mainText).not.toMatch(
      /depuis\s+(?:2004|2011)|créée?\s+en\s+\d{4}|fondée?\s+en\s+\d{4}|plus de 20 ans|20 ans d’expérience|date de création/i
    )

    // No certification or agrément claim: the canonical block lives in
    // Références et partenaires (P2) and both ONEE certificates are missing.
    expect(mainText).not.toMatch(
      /agrément|ONEE|ISO\s?\d|norme ISO|certifi|entreprise agréée|homologu|qualification/i
    )

    // Gated activity domains (IA §Domaines d'activité) stay off the page.
    expect(mainText).not.toMatch(/solaire|photovolta|énergies? renouvelables/i)

    // Team material is gated: no org chart, quote or biography section.
    const itemHeadings = canonical.main
      .querySelectorAll("h2, h3")
      .map((heading) => textOf(heading))
    expect(
      itemHeadings.filter((heading) =>
        /équipe|collaborat|organigramme|mot du gérant|biographie|parcours/i.test(
          heading
        )
      )
    ).toEqual([])
    expect(
      canonical.main.querySelectorAll("blockquote"),
      "no testimonial or quote block may render"
    ).toHaveLength(0)
  })

  it("renders no employee name or photograph while they stay gated", async () => {
    const { canonical } = await fetchOpenAPropos()
    const main = canonical.main

    expect(
      main.querySelectorAll("img, picture, figure, video, iframe"),
      "no photograph or media element may render"
    ).toHaveLength(0)
    expect(main.querySelectorAll('[role="img"]')).toHaveLength(0)

    const mainText = textOf(main)
    // The cleared gérant line is the only person named on the page.
    expect(mainText.match(/Rahhal Essamlali/g) ?? []).toHaveLength(1)
    expect(mainText).not.toMatch(/\bMonsieur\b|\bMadame\b|\bMme\b|\bM\.\s/)
  })

  it("links to no unpublished certifications page and no gated route", async () => {
    const { canonical } = await fetchOpenAPropos()
    const hrefs = canonical.main
      .querySelectorAll("a[href]")
      .map((anchor) => anchor.getAttribute("href") ?? "")

    // Références et partenaires is P2. The compliance block's extension point
    // (see app/(frontend)/a-propos/page.tsx) renders the canonical link only
    // once that rubrique is published AND its page document exists; at P1 it
    // must render nothing, so no link and no reference to the page.
    expect(hrefs).not.toContain("/references-et-partenaires")
    expect(
      hrefs.filter((href) => scenario.gatedRoutes.includes(href)),
      "no gated route may be linked"
    ).toEqual([])
    expect(textOf(canonical.main)).not.toMatch(/références et partenaires/i)

    // The only outbound page link is the published contact page (CTA).
    expect(hrefs).toContain("/contact")
  })

  it("has unique metadata on the published route set, within SEO bounds", async () => {
    const { page } = await fetchOpenAPropos()
    const { title, description } = assertCanonicalDocument(page)

    // Unique title and description against every other published page of this
    // scenario, not just against the homepage.
    for (const route of scenario.openRoutes) {
      if (route === A_PROPOS) continue
      const other = await fetchPage(route)
      expect(other.status, `${route} must be served in this scenario`).toBe(200)
      const canonical = assertCanonicalDocument(other)
      expect(
        canonical.title,
        `title of ${route} collides with À propos`
      ).not.toBe(title)
      expect(
        canonical.description,
        `description of ${route} collides with À propos`
      ).not.toBe(description)
    }

    expect(title).toContain("HAY2010")
    expect(title.length).toBeLessThanOrEqual(65)
    expect(isFrench(title), `title is not French: ${title}`).toBe(true)

    expect(description.length).toBeGreaterThanOrEqual(120)
    expect(description.length).toBeLessThanOrEqual(170)
    expect(
      isFrench(description),
      `description is not French: ${description}`
    ).toBe(true)
    expect(description).not.toMatch(
      /agrément|ONEE|certifi|depuis (?:2004|2011)|leader|n°1/i
    )
  })

  it("stays free of forms, analytics, consent banners and tracking cookies", async () => {
    const { page } = await fetchOpenAPropos()

    for (const selector of ["form", "input", "textarea", "select"]) {
      expect(
        page.document.querySelectorAll(selector),
        `unexpected <${selector}>`
      ).toHaveLength(0)
    }
    expect(findAnalyticsSignals(page)).toEqual([])
    expect(findConsentBanners(page)).toEqual([])
    expect(findTrackingCookies(page.headers)).toEqual([])
  })

  it("renders no placeholder or coming-soon copy", async () => {
    const { canonical } = await fetchOpenAPropos()
    expect(textOf(canonical.main)).not.toMatch(
      /lorem ipsum|à venir|coming soon|bientôt disponible|placeholder|TODO/i
    )
  })
})

describe.skipIf(A_PROPOS_GATED)(
  `À propos — shared CTAs, fluid shell and type (${scenario.name})`,
  () => {
    it("closes on the shared accent-surface Button rendered as a link", async () => {
      const { canonical } = await fetchOpenAPropos()
      const sections = sectionsOf(canonical.main)
      const cta = sections[sections.length - 1]
      if (!cta) throw new Error("the À propos trame must close on its CTA band")

      // The CTA navigates to the published contact page.
      const button = cta.querySelector('a[data-slot="button"]')
      expect(
        button,
        "the closing CTA must be the shared Button primitive"
      ).not.toBeNull()
      expect(
        button?.tagName,
        "a navigational CTA must render as an anchor, not a native button"
      ).toBe("A")
      expect(button?.getAttribute("href")).toBe("/contact")
      // ADR-0007 / trame §3 (Buttons): colour context is the separate tone.
      expect(
        button?.getAttribute("data-variant"),
        "the orange band needs the primary pill variant"
      ).toBe("primary")
      expect(
        button?.getAttribute("data-tone"),
        "the orange band needs the on-accent tone"
      ).toBe("on-accent")
      expect(textOf(button as HTMLElement).length).toBeGreaterThan(0)

      // The trailing arrow is the brand's vector icon, not a text glyph.
      const arrow = button?.querySelector('svg[data-icon="inline-end"]')
      expect(
        arrow,
        "the CTA must carry its trailing vector arrow"
      ).not.toBeNull()
      expect(
        arrow?.getAttribute("stroke-width"),
        "the brand arrow is drawn at a 1.4 stroke"
      ).toBe("1.4")

      // A 44 px pointer target, read back from the served stylesheet.
      const css = await aProposCss()
      const minHeight = baseDeclarations(css, button as HTMLElement).get(
        "min-height"
      )
      expect(minHeight, "the CTA must declare a minimum height").toBeTruthy()
      expect(
        lengthInPx(resolveValue(css, minHeight as string)),
        "every CTA target is at least 44 px tall"
      ).toBe(44)
    })

    it("compiles the CTA as a white-with-ink hover and a safe press response", async () => {
      const { canonical } = await fetchOpenAPropos()
      // ADR-0007 / trame §3 (Buttons): primary in its on-accent tone.
      const button = canonical.main.querySelector(
        'a[data-variant="primary"][data-tone="on-accent"]'
      )
      if (!button) throw new Error("the contact CTA must render")
      const css = await aProposCss()
      const rules = appliedRules(css, button)

      // Hover is reachable on a fine pointer only, and it flips the ink pill to
      // a white field with an ink label (brand §2.2: never white on orange).
      const fineHover = /\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)/
      const hoverRules = rules.filter(
        (rule) =>
          rule.state === "hover" &&
          rule.condition !== null &&
          fineHover.test(rule.condition)
      )
      const hoverBackground = hoverRules
        .map((rule) => rule.declarations.get("background-color"))
        .find((value): value is string => Boolean(value))
      const hoverColor = hoverRules
        .map((rule) => rule.declarations.get("color"))
        .find((value): value is string => Boolean(value))
      expect(
        hoverBackground,
        "the CTA must answer a fine-pointer hover"
      ).toBeTruthy()
      expect(
        hoverColor,
        "the CTA label must change with the hover field"
      ).toBeTruthy()
      expect(
        resolveValue(css, hoverBackground as string),
        "the hovered pill is the brand white field"
      ).toBe("#fff")
      expect(
        resolveValue(css, hoverColor as string),
        "the hovered label is the brand ink"
      ).toBe("#111217")

      // Press feedback is a small scale, declared only for visitors who accept
      // motion so a reduced-motion press is not a jump.
      const motionSafe = /\(prefers-reduced-motion:\s*no-preference\)/
      const pressRules = rules.filter(
        (rule) =>
          rule.state === "active" &&
          rule.condition !== null &&
          motionSafe.test(rule.condition)
      )
      const scale = pressRules
        .map((rule) => rule.declarations.get("scale"))
        .find((value): value is string => Boolean(value))
      expect(scale, "the CTA must answer a press").toBe(".97")

      // The transition names its properties at the 150 ms press budget.
      const transition = baseDeclarations(css, button).get(
        "transition-property"
      )
      expect(
        transition,
        "the CTA transition must name its properties"
      ).toBeTruthy()
      expect(transition).not.toMatch(/\ball\b/)
      for (const property of [
        "color",
        "background-color",
        "border-color",
        "box-shadow",
        "scale",
      ]) {
        expect(transition, `the transition must cover ${property}`).toContain(
          property
        )
      }
    })

    it("keeps the certifications extension link absent while its rubrique is gated", async () => {
      const { canonical } = await fetchOpenAPropos()

      // IA §Références et partenaires: the canonical link renders only once the
      // P2 rubrique is published AND has a page document. Every scenario of the
      // suite keeps that page document closed, so nothing may render.
      expect(
        canonical.main.querySelectorAll('a[href="/references-et-partenaires"]')
      ).toHaveLength(0)
      expect(textOf(canonical.main)).not.toMatch(/références et partenaires/i)

      const compliance = sectionsOf(canonical.main).find((section) => {
        const heading = section.querySelector("h2")
        return (
          heading !== null &&
          textOf(heading) === "Qualité, sécurité et conformité"
        )
      })
      if (!compliance)
        throw new Error("the qualité/sécurité/conformité chapter must render")
      expect(
        compliance.querySelectorAll("a"),
        "a gated certifications chapter must carry no link"
      ).toHaveLength(0)
      expect(compliance.querySelectorAll("button")).toHaveLength(0)

      // Whatever CTAs the page does render are the shared primitive: no
      // hand-rolled anchor survives on the page.
      const anchors = canonical.main.querySelectorAll("a[href]")
      expect(anchors.length).toBeGreaterThan(0)
      for (const anchor of anchors) {
        expect(
          anchor.getAttribute("data-slot"),
          "every À propos anchor must be the shared Button primitive"
        ).toBe("button")
      }
    })

    it("lays every band on the shared fluid page shell", async () => {
      const { canonical } = await fetchOpenAPropos()
      const css = await aProposCss()
      const pageWidth = resolveValue(css, "var(--container-page)")
      const gutter = resolveValue(css, "var(--spacing-gutter)")
      const rhythm = resolveValue(css, "var(--spacing-section)")
      expect(pageWidth, "the page container is the shared 1440 px token").toBe(
        "90rem"
      )

      const sections = sectionsOf(canonical.main)
      expect(sections.length).toBeGreaterThanOrEqual(5)

      for (const section of sections) {
        const heading = section.querySelector("h1, h2")
        const shell = section.querySelectorAll("*").find((element) => {
          const declarations = baseDeclarations(css, element)
          const maxWidth = declarations.get("max-width")
          const paddingInline = declarations.get("padding-inline")
          const paddingBlock = declarations.get("padding-block")
          return (
            maxWidth !== undefined &&
            resolveValue(css, maxWidth) === pageWidth &&
            paddingInline !== undefined &&
            resolveValue(css, paddingInline) === gutter &&
            paddingBlock !== undefined &&
            resolveValue(css, paddingBlock) === rhythm
          )
        })
        expect(
          shell,
          `the band « ${heading ? textOf(heading) : section.tagName.toLowerCase()} » must use max-w-page, px-gutter and py-section`
        ).toBeDefined()
      }
    })

    it("takes every type role from the rem-bounded fluid scale, body copy at 15 px or more", async () => {
      const { canonical } = await fetchOpenAPropos()
      const css = await aProposCss()
      const typed = canonical.main.querySelectorAll("h1, h2, h3, p")
      expect(typed.length).toBeGreaterThan(8)

      for (const element of typed) {
        const declared = inheritedDeclaration(css, element, "font-size")
        expect(
          declared,
          `<${element.tagName.toLowerCase()}> must take its size from the shared scale`
        ).toBeTruthy()
        const value = resolveValue(css, declared as string)
        const bounds = clampParts(value)
        if (bounds) {
          // Zoom-safe: both ends in the reader's rem, and the preferred value
          // keeps a rem term instead of a bare `vw` that ignores the font size.
          expect(bounds[0], `lower bound must be rem: ${value}`).toMatch(/rem$/)
          expect(bounds[2], `upper bound must be rem: ${value}`).toMatch(/rem$/)
          expect(
            bounds[1],
            `preferred value must keep a rem term: ${value}`
          ).toMatch(/rem/)
        } else {
          expect(value, `fixed sizes must be rem: ${value}`).toMatch(
            /^-?[\d.]+rem$/
          )
        }
      }

      // Brand §2.3: body copy never below 15 px. The aria-hidden chapter index
      // is a meta numeral, and the section-band eyebrow is the uppercase
      // --text-label token by trame §1/#156 — neither is body copy, so neither
      // is subject to the 15 px floor.
      for (const paragraph of canonical.main.querySelectorAll("p")) {
        if (paragraph.getAttribute("aria-hidden") === "true") continue
        if (paragraph.getAttribute("data-slot") === "section-band-eyebrow") {
          continue
        }
        const declared = inheritedDeclaration(css, paragraph, "font-size")
        expect(declared).toBeTruthy()
        const value = resolveValue(css, declared as string)
        const minimum = clampParts(value)?.[0] ?? value
        const size = lengthInPx(minimum)
        expect(size, `unreadable font size: ${value}`).not.toBeNull()
        expect(
          size as number,
          `body copy must be at least 15 px: ${textOf(paragraph).slice(0, 40)}`
        ).toBeGreaterThanOrEqual(15)
      }
    })

    it("sets each chapter index as the shared section-band eyebrow, tabular in the label token", async () => {
      const { canonical } = await fetchOpenAPropos()
      const css = await aProposCss()

      // #156 / trame §4: a band header is one eyebrow + one claim, and trame §1
      // keeps the eyebrow on the existing --text-label token. The chapter
      // number is that eyebrow (no separate meta numeral); it stays tabular so
      // the scanning index does not shift between chapters.
      const chapterSections = sectionsOf(canonical.main).filter(
        (section) =>
          section.querySelector(
            '[data-slot="basic-section"], [data-slot="text-with-media"]'
          ) !== null
      )
      const indices = chapterSections
        .map((section) =>
          section.querySelector('[data-slot="section-band-eyebrow"]')
        )
        .filter((element): element is HTMLElement => element !== null)
      expect(
        indices,
        "the three chapters must each carry their two-digit index"
      ).toHaveLength(3)
      expect(indices.map((element) => textOf(element))).toEqual([
        "01",
        "02",
        "03",
      ])

      for (const index of indices) {
        expect(
          baseDeclarations(css, index).get("font-size"),
          "the eyebrow uses the existing label token (trame §1)"
        ).toBe("var(--text-label)")
        // Resolve the public `font-variant-numeric` declaration the element's
        // compiled rules apply. Tailwind aliases the value through `--tw-*`
        // custom properties, so resolving them is what proves the browser sees
        // tabular figures; the private variable itself is never asserted.
        const numeric = appliedRules(css, index)
          .filter((rule) => rule.state === "base" && rule.condition === null)
          .some((rule) => {
            const declared = rule.declarations.get("font-variant-numeric")
            return (
              declared !== undefined &&
              resolveValue(css, declared, rule.declarations).includes(
                "tabular-nums"
              )
            )
          })
        expect(numeric, "chapter numerals must not shift between values").toBe(
          true
        )
      }
    })
  }
)

describe.skipIf(A_PROPOS_GATED)(
  `À propos — Bloc Trame (#160) (${scenario.name})`,
  () => {
    it("opens on one shared section header band and the 40 px rule tick is gone", async () => {
      const { canonical } = await fetchOpenAPropos()
      const { main } = canonical
      const css = await aProposCss()
      const opener = sectionsOf(main)[0]
      if (!opener) throw new Error("the À propos trame must open on a band")

      // #156 "Fixed sequences": every template opens with one section header
      // band — eyebrow, one claim, one proof line, at most one action.
      const bands = opener.querySelectorAll('[data-slot="section-band"]')
      expect(bands, "the opener is one section header band").toHaveLength(1)
      const band = bands[0]

      const eyebrow = band.querySelector('[data-slot="section-band-eyebrow"]')
      expect(eyebrow, "the band needs its eyebrow").not.toBeNull()
      expect(textOf(eyebrow as HTMLElement)).toBe("À propos")

      const claims = band.querySelectorAll('[data-slot="section-band-claim"]')
      expect(claims, "one claim per band").toHaveLength(1)
      expect(claims[0].tagName).toBe("H1")
      expect(textOf(claims[0])).toBe("À propos")
      expect(claims[0].getAttribute("id")).toBe("a-propos-titre")
      expect(opener.getAttribute("aria-labelledby")).toBe("a-propos-titre")

      const proof = band.querySelector('[data-slot="section-band-proof"]')
      expect(proof, "the header band carries its one proof line").not.toBeNull()
      expect(textOf(proof as HTMLElement)).toContain("Depuis plus de 10 ans")

      expect(
        band.querySelectorAll('[data-slot="section-band-action"]').length,
        "at most one call to action"
      ).toBeLessThanOrEqual(1)

      // #156 "Section header alignment": start-aligned, never the centred hero.
      expect(classTokens(band)).toContain("items-start")
      expect(classTokens(band)).not.toContain("items-center")

      // #156 / redesign plan §3.1: no decorative 40 px rule tick. The old
      // identity block opened on a 1 px high, 40 px wide aria-hidden rule.
      const ticks = [...opener.querySelectorAll("*")].filter(
        (element) => baseDeclarations(css, element).get("height") === "1px"
      )
      expect(
        ticks,
        "the 40 px rule tick must not render in the header band"
      ).toEqual([])
    })

    it("caps every section-band claim at three lines below 48rem and two from 48rem", async () => {
      const { canonical } = await fetchOpenAPropos()
      const css = await aProposCss()
      const claims = canonical.main.querySelectorAll(
        '[data-slot="section-band-claim"]'
      )
      expect(claims.length).toBeGreaterThanOrEqual(5)

      for (const claim of claims) {
        const rules = appliedRules(css, claim)
        expect(
          rules.some(
            (rule) =>
              rule.state === "base" &&
              rule.condition === null &&
              rule.declarations.get("-webkit-line-clamp") === "3"
          ),
          "the base clamp is three lines (390 px) — trame §4"
        ).toBe(true)
        expect(
          rules.some(
            (rule) =>
              rule.state === "base" &&
              rule.condition !== null &&
              /min-width:\s*48rem/u.test(rule.condition) &&
              rule.declarations.get("-webkit-line-clamp") === "2"
          ),
          "the wide clamp is two lines from 48rem (1440 px) — trame §4"
        ).toBe(true)
      }
    })

    it("renders the chapters through the shared text_with_media and basic_section grammar, ink/paper alternating", async () => {
      const { canonical } = await fetchOpenAPropos()
      const { main } = canonical
      const css = await aProposCss()

      const chapters = sectionsOf(main).filter((section) => {
        const heading = section.querySelector(
          '[data-slot="section-band-claim"]'
        )
        return (
          heading !== null &&
          (REQUIRED_SECTIONS as readonly string[]).includes(textOf(heading))
        )
      })
      expect(chapters, "the three chapters must render").toHaveLength(3)

      const compositionByTitle = new Map<string, string>()
      for (const chapter of chapters) {
        // #156 "The nine Blocs": a chapter is one shared composition — the
        // asymmetric text_with_media split or the basic_section — never a
        // bespoke chapter band.
        const compositions = chapter.querySelectorAll(
          '[data-slot="text-with-media"], [data-slot="basic-section"]'
        )
        expect(
          compositions,
          "each chapter is one shared Bloc composition"
        ).toHaveLength(1)
        expect(chapter.getAttribute("data-slot")).toBe("band")

        const claim = chapter.querySelector('[data-slot="section-band-claim"]')
        expect(claim?.tagName).toBe("H2")
        const title = textOf(claim as HTMLElement)
        compositionByTitle.set(
          title,
          compositions[0].getAttribute("data-slot") ?? ""
        )
        expect(chapter.getAttribute("aria-labelledby")).toBe(
          claim?.getAttribute("id")
        )

        const eyebrow = chapter.querySelector(
          '[data-slot="section-band-eyebrow"]'
        )
        expect(textOf(eyebrow as HTMLElement)).toMatch(/^\d{2}$/u)

        // The chapter's numbered items survive as heading + short body.
        expect(chapter.querySelectorAll("h3").length).toBeGreaterThan(0)
      }

      expect(compositionByTitle.get("Activité et périmètre")).toBe(
        "text-with-media"
      )
      expect(compositionByTitle.get("Mission, vision et valeurs")).toBe(
        "basic-section"
      )
      expect(compositionByTitle.get("Qualité, sécurité et conformité")).toBe(
        "basic-section"
      )

      // #156 text_with_media: asymmetric split, copy never narrower than 4/12.
      const split = main.querySelector('[data-slot="text-with-media"]')
      const copy = split?.querySelector('[data-slot="text-with-media-copy"]')
      expect(copy, "the split has a prose column").not.toBeNull()
      const column = elementDeclarations(css, copy as HTMLElement).get(
        "grid-column"
      )
      const span = Number(/span\s+(\d+)/u.exec(column ?? "")?.[1] ?? 0)
      expect(
        span,
        "text_with_media copy is never narrower than 4 of 12 tracks"
      ).toBeGreaterThanOrEqual(4)
      expect(
        split?.querySelector('[data-slot="text-with-media-media"]'),
        "the split's optional second column carries the service list"
      ).not.toBeNull()
      expect(
        split?.querySelectorAll('[data-slot="chapter-item"]').length,
        "the four service items sit in the split's other column"
      ).toBe(4)

      // #156 "Other templates": À propos keeps its ink/paper chapter alternation.
      expect(
        chapters.map((chapter) => chapter.getAttribute("data-tone"))
      ).toEqual(["ink", "paper", "ink"])
      const backgrounds = chapters.map((chapter) =>
        resolveValue(
          css,
          baseDeclarations(css, chapter).get("background-color") ?? ""
        )
      )
      expect(backgrounds).toEqual(["#111217", "#f7f6f1", "#111217"])
    })

    it("renders the cleared proof as the shared specs list", async () => {
      const { canonical } = await fetchOpenAPropos()
      const { main } = canonical
      const texts = textOf(main)

      const specList = main.querySelector('[data-slot="spec-list"]')
      expect(specList, "the proof is one shared spec list").not.toBeNull()
      expect(specList?.tagName).toBe("DL")
      const items = specList?.querySelectorAll('[data-slot="spec-item"]') ?? []
      expect(
        items,
        "the four approved service words are the specs"
      ).toHaveLength(4)

      const values = items.map((item) =>
        textOf(item.querySelector("dd") as HTMLElement)
      )
      for (const service of [
        "Éclairage public",
        "Réseaux HTA/MT & MT/BT",
        "Postes de transformation",
        "CFO/CFA",
      ]) {
        expect(values, `the proof list must carry « ${service} »`).toContain(
          service
        )
      }
      expect(
        items.every(
          (item) => textOf(item.querySelector("dt") as HTMLElement) === "Métier"
        )
      ).toBe(true)

      // The other two cleared facts are the band's claim and proof line.
      expect(texts).toContain("Plus de 10 ans d’expérience")
      expect(texts).toContain("Rabat — Maroc")
    })

    it("keeps the shared keyboard focus ring on every À propos control", async () => {
      const { canonical } = await fetchOpenAPropos()
      const css = await aProposCss()

      // ADR-0007 / trame §3: one 2 px ring at a 2 px offset, in currentColor.
      expect(css, "the site focus ring is the brand 2 px ring").toMatch(
        /:focus-visible\{[^}]*outline:\s*2px solid\b/u
      )
      expect(css).toMatch(/:focus-visible\{[^}]*outline-offset:\s*2px/u)

      const controls = canonical.main.querySelectorAll("a[href], button")
      expect(controls.length).toBeGreaterThan(0)
      for (const control of controls) {
        // Every control keeps the shared Button ring; none is a hand-rolled
        // focusable element that would lose it.
        expect(control.getAttribute("data-slot")).toBe("button")
      }
    })
  }
)

describe.runIf(A_PROPOS_GATED)(`À propos gate (${scenario.name})`, () => {
  it("returns the branded 404 while the rubrique is closed", async () => {
    assertNotFoundDocument(await fetchPage(A_PROPOS))
  })
})
