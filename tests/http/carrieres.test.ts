import { describe, expect, it } from "vitest"
import type { HTMLElement } from "node-html-parser"

import {
  assertCanonicalDocument,
  assertNotFoundDocument,
  fetchPage,
  fetchStylesheets,
  textOf,
  type CanonicalDocument,
} from "./helpers"
import {
  CAREERS_EMPTY_STATE,
  CAREERS_EXPIRED_OPENING_SLUG,
  CAREERS_LIVE_CTA,
  CAREERS_NOTICE_FRAGMENT,
  CAREERS_PENDING_CTA,
  CAREERS_PENDING_LINE,
  CAREERS_SPONTANEOUS_BODY_FRAGMENT,
  CAREERS_SPONTANEOUS_TITLE,
  CAREERS_TITLE,
  scenario,
} from "./scenarios"
import {
  desktopNavigation,
  drawerNavigation,
  internalHrefs,
  linksIn,
} from "./surfaces"

/**
 * Carrières over HTTP — ticket #27 acceptance:
 * - the page is reachable from the footer and never from the primary navigation
 *   (desktop row or drawer): it is a utility page, not a CDC rubrique;
 * - openings render inline from the content source, with the approved honest
 *   empty state when there are none — never a placeholder and never a detail
 *   route;
 * - the apply-by-email route follows the F-113 gate: `contact@` (questions
 *   only) until the authorization covers `recrutement@`, then the careers
 *   mailbox with the approved notice and no blank CNDP reference;
 * - no application form, no CV upload, no `JobPosting` structured data;
 * - metadata is the approved unique title/description and never leaks a gated
 *   claim before the gate opens.
 *
 * The same bodies run in every fixture scenario (`scripts/test-http.mjs`), and
 * the two gate states are simulated by the corpus: `p1`/`p2`/`p3` keep F-113
 * closed, the `p1-recrutement` scenario opens it.
 */
describe(`carrieres (${scenario.name})`, () => {
  async function fetchCareers(): Promise<CanonicalDocument> {
    const page = await fetchPage("/carrieres")
    expect(page.status, "the Carrières route must be published").toBe(200)
    return assertCanonicalDocument(page)
  }

  it("is reachable from the footer of every published page", async () => {
    for (const route of scenario.openRoutes) {
      const page = await fetchPage(route)
      expect(page.status, `${route} must be published`).toBe(200)
      const { footer } = assertCanonicalDocument(page)
      expect(
        linksIn(footer),
        `the footer of ${route} must link Carrières`
      ).toContainEqual({ label: "Carrières", href: "/carrieres" })
    }
  })

  it("is absent from the primary navigation", async () => {
    const canonical = await fetchCareers()

    expect(
      linksIn(desktopNavigation(canonical.page)).map((link) => link.href),
      "Carrières must never be in the desktop row"
    ).not.toContain("/carrieres")
    expect(
      linksIn(drawerNavigation(canonical.page)).map((link) => link.href),
      "Carrières must never be in the primary drawer navigation"
    ).not.toContain("/carrieres")

    const headings = canonical.main.querySelectorAll("h1")
    expect(headings, "the page must carry exactly one h1").toHaveLength(1)
    expect(textOf(headings[0])).toBe("Carrières")
  })

  it("explains the company with cleared facts only", async () => {
    const { page, main } = await fetchCareers()
    const mainText = textOf(main)

    expect(mainText).toContain("HAY2010")
    expect(mainText).toContain("éclairage public")
    expect(mainText).toContain("Plus de 10 ans d’expérience")

    // Facts register §3: no founding year, no generic "entreprise agréée".
    expect(page.html).not.toMatch(
      /depuis (?:19|20)\d{2}|créée en (?:19|20)\d{2}/i
    )
    expect(page.html).not.toMatch(/entreprise agréée/i)
  })

  it("lists the open roles inline, in the decided order", async () => {
    const { page, main } = await fetchCareers()
    const mainText = textOf(main)
    const cards = main
      .querySelectorAll("article h3")
      .map((heading) => textOf(heading))

    expect(
      cards,
      "opening cards must equal the expected open roles, in order"
    ).toEqual(scenario.careers.openings.map((opening) => opening.title))

    for (const opening of scenario.careers.openings) {
      expect(mainText, `card title ${opening.title}`).toContain(opening.title)
      expect(mainText, `contract type of ${opening.title}`).toContain(
        opening.contractType
      )
      expect(mainText, `location of ${opening.title}`).toContain(
        opening.location
      )
      expect(mainText, `summary of ${opening.title}`).toContain(opening.summary)
      expect(mainText, `posting date of ${opening.title}`).toContain(
        opening.postedOn
      )
    }

    // A published record past its closing date is not an opening (forms §4.2).
    for (const hidden of scenario.careers.hiddenOpenings) {
      expect(mainText, `closed record ${hidden} must not render`).not.toContain(
        hidden
      )
    }

    // No detail route exists: no card may link into `/carrieres/…`.
    const detailLinks = internalHrefs(page).filter((href) =>
      href.startsWith("/carrieres/")
    )
    expect(detailLinks, "no link may point at a job detail route").toEqual([])

    // An opening card carries an application/question CTA for the current gate.
    if (scenario.careers.openings.length > 0) {
      const expectedMailto = scenario.careers.mailboxLive
        ? 'a[href^="mailto:recrutement@hay2010.ma"]'
        : 'a[href="mailto:contact@hay2010.ma"]'
      const cardArticles = main.querySelectorAll("ul li article")
      expect(cardArticles, "each open role renders one card").toHaveLength(
        scenario.careers.openings.length
      )
      for (const card of cardArticles) {
        expect(
          card.querySelector(expectedMailto),
          "every card must carry the CTA of the current gate state"
        ).not.toBeNull()
      }
    }
  })

  it("renders the approved empty state when no role is open", async () => {
    const { main } = await fetchCareers()
    const mainText = textOf(main)

    if (scenario.careers.openings.length === 0) {
      expect(mainText).toContain(CAREERS_EMPTY_STATE)
      expect(
        main.querySelectorAll("article h3"),
        "the empty state must not render a card"
      ).toHaveLength(0)
    } else {
      expect(mainText).not.toContain(CAREERS_EMPTY_STATE)
    }
  })

  it("follows the F-113 application gate", async () => {
    const { page, main } = await fetchCareers()
    const mainText = textOf(main)

    if (scenario.careers.mailboxLive) {
      const authorization = scenario.careers.authorization
      expect(
        authorization,
        "a live careers channel must carry its CNDP reference"
      ).toBeDefined()

      expect(mainText).toContain(CAREERS_SPONTANEOUS_TITLE)
      expect(mainText).toContain(CAREERS_SPONTANEOUS_BODY_FRAGMENT)
      expect(mainText).toContain(CAREERS_LIVE_CTA)
      expect(mainText, "the address is visible as text").toContain(
        "recrutement@hay2010.ma"
      )
      expect(
        main.querySelectorAll('a[href^="mailto:recrutement@hay2010.ma"]')
          .length,
        "the live CTA must use the careers mailbox"
      ).toBeGreaterThan(0)

      // The approved notice renders with the real reference, never a blank n°.
      expect(mainText).toContain(CAREERS_NOTICE_FRAGMENT)
      expect(mainText).toContain("autorisation CNDP n°")
      expect(mainText).toContain(authorization?.number)
      expect(mainText).toContain(authorization?.date)
      expect(page.html, "no blank CNDP placeholder may render").not.toMatch(
        /\[\s*●\s*\]|n°\s*(?:du\b|\.|,|$)/i
      )
      expect(mainText).toContain("politique-de-confidentialite")
    } else {
      // Questions only: the general mailbox, never the gated careers channel.
      expect(mainText).toContain(CAREERS_PENDING_LINE)
      expect(mainText).toContain(CAREERS_PENDING_CTA)
      expect(
        main.querySelectorAll('a[href="mailto:contact@hay2010.ma"]').length,
        "the pending CTA must use the general mailbox"
      ).toBeGreaterThan(0)

      expect(
        page.html,
        "recrutement@ must stay unpublished before F-113"
      ).not.toMatch(/recrutement@/i)
      expect(page.html, "no CV invitation before F-113").not.toMatch(
        /\bpostuler\b|lettre de motivation|\bCV\b|candidature spontanée/i
      )
      expect(page.html, "no CNDP reference before F-113").not.toMatch(
        /autorisation CNDP/i
      )
    }
  })

  it("renders no application form and no CV upload", async () => {
    const { page } = await fetchCareers()

    expect(page.document.querySelectorAll("form")).toHaveLength(0)
    expect(page.document.querySelectorAll("input")).toHaveLength(0)
    expect(page.document.querySelectorAll("textarea")).toHaveLength(0)
    expect(page.document.querySelectorAll("select")).toHaveLength(0)
    expect(page.html).not.toMatch(
      /téléverser|télécharger|déposer (?:un|votre) cv|joindre (?:un|votre) cv/i
    )
  })

  it("renders no JobPosting structured data", async () => {
    const { page } = await fetchCareers()

    expect(page.html).not.toMatch(/JobPosting/)
    for (const script of page.document.querySelectorAll(
      'script[type="application/ld+json"]'
    )) {
      expect(script.text, "no JobPosting in JSON-LD").not.toMatch(/JobPosting/)
    }
  })

  it("has no job detail route", async () => {
    const slugs = [
      ...scenario.careers.openings.map((opening) => opening.slug),
      CAREERS_EXPIRED_OPENING_SLUG,
      "offre-inexistante",
    ]
    for (const slug of slugs) {
      const page = await fetchPage(`/carrieres/${slug}`)
      assertNotFoundDocument(page)
    }
  })

  it("keeps gated claims and channels off the page", async () => {
    const { page } = await fetchCareers()

    // Facts register §2.3/§3: phone, socials and the private Gmail are gated.
    expect(page.html).not.toMatch(/\+212|\btéléphone\b|\btél\./i)
    expect(page.html).not.toMatch(/gmail/i)
    // No social profile link. (The Open Graph/Twitter *card* metadata required
    // by SEO §4.2 legitimately mentions the Twitter card; the gate is about
    // profile links and handles, asserted in the SEO suite.)
    const socialLinks = page.document
      .querySelectorAll("a[href]")
      .map((anchor) => anchor.getAttribute("href") ?? "")
      .filter((href) =>
        /facebook|linkedin|instagram|twitter|x\.com|youtube|tiktok/i.test(href)
      )
    expect(socialLinks).toEqual([])
    // No unverified certification, client or salary claim.
    expect(page.html).not.toMatch(/ONEE|agrément|certifié|certification/i)
    expect(page.html).not.toMatch(/client|référence sur demande/i)
    expect(page.html).not.toMatch(/salaire|rémunération/i)
  })

  it("serves unique, approved metadata", async () => {
    const canonical = await fetchCareers()

    expect(canonical.title).toBe(CAREERS_TITLE)
    expect(canonical.description).toBe(scenario.careers.description)
    expect(
      canonical.description.length,
      "the meta description must follow the 120–160 character rule (SEO §3)"
    ).toBeGreaterThanOrEqual(120)
    expect(canonical.description.length).toBeLessThanOrEqual(160)

    // The description never carries a claim the gate does not allow.
    if (!scenario.careers.mailboxLive) {
      expect(canonical.description).not.toMatch(
        /recrutement@|\bCV\b|candidature spontanée|CNDP/i
      )
    }

    // Unique across the published route matrix.
    for (const route of scenario.openRoutes) {
      if (route === "/carrieres") continue
      const other = assertCanonicalDocument(await fetchPage(route))
      expect(other.title, `title must be unique (${route})`).not.toBe(
        canonical.title
      )
      expect(
        other.description,
        `description must be unique (${route})`
      ).not.toBe(canonical.description)
    }
  })
})

/* ------------------------------------------------------------------------- *
 * Interaction, layout and type acceptance (#66)
 *
 * The page must adopt the shared Button primitive and the fluid layout/type
 * tokens. The evidence is the served document resolved against the served
 * stylesheet: the classes a visitor receives are read back through the compiled
 * CSS as the declarations they produce. Asserting resolved declarations rather
 * than a class-name list keeps the contract valid if a utility is renamed and
 * still proves what the browser would compute.
 * ------------------------------------------------------------------------- */

interface ServedRule {
  readonly selector: string
  readonly body: string
}

/** Every flat rule of the minified stylesheet, media-nested rules included. */
function servedRules(css: string): ServedRule[] {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/gu)].map((match) => ({
    selector: match[1].trim(),
    body: match[2],
  }))
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")
}

/** Class names an element carries. */
function classNamesOf(element: HTMLElement): string[] {
  return (element.getAttribute("class") ?? "").split(/\s+/u).filter(Boolean)
}

/** Does a CSS selector target an element carrying this exact class? */
function selectorCarriesClass(selector: string, className: string): boolean {
  // Utilities escape punctuation in their selectors (`active\:opacity-70`);
  // decoding the simple escapes lets the class attribute be matched as written.
  const decoded = selector.replace(/\\([^0-9a-fA-F])/gu, "$1")
  return new RegExp(`\\.${escapeRegExp(className)}(?![\\w-])`, "u").test(
    decoded
  )
}

/** Values of one property, as declared by the classes this element carries. */
function declaredValues(
  element: HTMLElement,
  css: string,
  property: string
): string[] {
  const classes = classNamesOf(element)
  const pattern = new RegExp(
    `(?:^|;)\\s*${escapeRegExp(property)}\\s*:\\s*([^;]+)`,
    "u"
  )
  const values: string[] = []
  for (const rule of servedRules(css)) {
    // Split a selector list only on unescaped commas: utility names may carry
    // escaped ones (`transition-[color\,background-color]`).
    const applies = rule.selector
      .split(/(?<!\\),/u)
      .some((selector) =>
        classes.some((name) => selectorCarriesClass(selector, name))
      )
    if (!applies) continue
    const value = pattern.exec(rule.body)?.[1]?.trim()
    if (value) values.push(value)
  }
  return values
}

/** The custom property a stylesheet defines. */
function cssVariable(css: string, name: string): string | null {
  const match = new RegExp(`${escapeRegExp(name)}\\s*:\\s*([^;}]+)`, "u").exec(
    css
  )
  return match?.[1]?.trim() ?? null
}

/** Substitute the custom properties a declaration references. */
function resolved(value: string, css: string, depth = 0): string {
  if (depth > 5) return value
  const match = /var\(\s*(--[\w-]+)\s*(?:,((?:[^()]|\([^()]*\))*))?\)/u.exec(
    value
  )
  if (!match) return value
  const replacement = cssVariable(css, match[1]) ?? match[2] ?? ""
  return resolved(value.replace(match[0], replacement), css, depth + 1)
}

/** A fixed CSS length in pixels. */
function lengthPx(value: string): number | null {
  const direct = /^(-?\d*\.?\d+)(px|rem)$/u.exec(value.trim())
  if (direct) return Number(direct[1]) * (direct[2] === "rem" ? 16 : 1)
  const product =
    /^calc\(\s*(-?\d*\.?\d+)(px|rem)\s*\*\s*(-?\d*\.?\d+)\s*\)$/u.exec(
      value.trim()
    )
  if (product) {
    return (
      Number(product[1]) * (product[2] === "rem" ? 16 : 1) * Number(product[3])
    )
  }
  return null
}

/** The smallest size a fluid `clamp()` can reach. */
function floorPx(value: string): number | null {
  const clamp = /^clamp\(\s*([^,]+),/u.exec(value.trim())
  return lengthPx(clamp ? clamp[1] : value)
}

/** The resolved `min-height` of an element, when its classes set one. */
function minHeightPx(element: HTMLElement, css: string): number | null {
  const value = declaredValues(element, css, "min-height").at(-1)
  return value ? lengthPx(resolved(value, css)) : null
}

/** The resolved `font-size` of an element, when its classes set one. */
function fontSizeOf(element: HTMLElement, css: string): string | null {
  const value = declaredValues(element, css, "font-size").at(-1)
  return value ? resolved(value, css) : null
}

/** Does the compiled CSS round this element like a pill (never a rectangle)? */
function isFullPill(element: HTMLElement, css: string): boolean {
  return declaredValues(element, css, "border-radius").some((value) => {
    const px = lengthPx(resolved(value, css))
    return px !== null && px >= 999
  })
}

interface TransitionContract {
  readonly property: string | null
  readonly durationMs: number | null
  readonly timing: string | null
}

/** The transition the compiled CSS attaches to this element's classes. */
function transitionContract(
  element: HTMLElement,
  css: string
): TransitionContract {
  const properties = declaredValues(element, css, "transition-property")
  const durations = declaredValues(element, css, "transition-duration")
    .map((value) => resolved(value, css))
    .map((value) => {
      const match = /^(-?\d*\.?\d+)(ms|s)$/u.exec(value.trim())
      return match ? Number(match[1]) * (match[2] === "s" ? 1000 : 1) : null
    })
    .filter((value): value is number => value !== null)
  const timings = declaredValues(
    element,
    css,
    "transition-timing-function"
  ).map((value) => resolved(value, css))
  return {
    property: properties.at(-1) ?? null,
    durationMs: durations.at(-1) ?? null,
    timing: timings.at(-1) ?? null,
  }
}

/** Does the compiled CSS change this element while it is pressed? */
function hasPressFeedback(element: HTMLElement, css: string): boolean {
  const classes = classNamesOf(element)
  return servedRules(css).some((rule) => {
    const pressed = rule.selector
      .split(/(?<!\\),/u)
      .some(
        (selector) =>
          /:active\b/u.test(selector) &&
          classes.some((name) => selectorCarriesClass(selector, name))
      )
    return (
      pressed && /(?:^|;)\s*(?:opacity|scale|transform)\s*:/u.test(rule.body)
    )
  })
}

/** Background colours the compiled CSS applies to this element on hover. */
function hoverBackgroundColours(element: HTMLElement, css: string): string[] {
  const classes = classNamesOf(element)
  const values: string[] = []
  for (const rule of servedRules(css)) {
    const hovered = rule.selector
      .split(/(?<!\\),/u)
      .some(
        (selector) =>
          /:hover\b/u.test(selector) &&
          classes.some((name) => selectorCarriesClass(selector, name))
      )
    if (!hovered) continue
    const value = /(?:^|;)\s*background-color\s*:\s*([^;]+)/u
      .exec(rule.body)?.[1]
      ?.trim()
    if (value) values.push(resolved(value, css))
  }
  return values
}

/** Elements of a region that own text directly rather than through a child. */
function ownTextElements(root: HTMLElement, selector: string): HTMLElement[] {
  return root
    .querySelectorAll(selector)
    .filter((element) =>
      element.childNodes.some(
        (node) => node.nodeType === 3 && node.rawText.trim().length > 0
      )
    )
}

/** Palette §2.2 — the one accent a primary pill may hover onto. */
const BRAND_ORANGE = "#e97425"

async function fetchCareersDocument(): Promise<{
  readonly canonical: CanonicalDocument
  readonly css: string
}> {
  const page = await fetchPage("/carrieres")
  expect(page.status, "the Carrières route must be published").toBe(200)
  const canonical = assertCanonicalDocument(page)
  const css = (await fetchStylesheets(page))
    .map((stylesheet) => stylesheet.text)
    .join("\n")
  return { canonical, css }
}

describe(`carrieres — Button and fluid-token contract (${scenario.name})`, () => {
  it("renders the live spontaneous application as the shared primary pill", async () => {
    const { canonical, css } = await fetchCareersDocument()
    const { main } = canonical

    if (scenario.careers.mailboxLive) {
      // ADR-0007 / trame §3 (Buttons): the shared pill is the primary variant.
      const pill = main.querySelector(
        'a[data-slot="button"][data-variant="primary"]'
      )
      expect(
        pill,
        "the live gate must render the spontaneous application as the shared primary pill"
      ).not.toBeNull()
      expect(pill?.tagName.toLowerCase()).toBe("a")
      expect(pill?.getAttribute("href") ?? "").toMatch(
        /^mailto:recrutement@hay2010\.ma\?/u
      )
      expect(textOf(pill as HTMLElement)).toBe(CAREERS_LIVE_CTA)

      // The address stays readable as plain text beside the pill, never only
      // inside the mailto label.
      expect(textOf(pill as HTMLElement)).not.toContain(
        "recrutement@hay2010.ma"
      )
      const addresses = main
        .querySelectorAll("span")
        .map((element) => textOf(element))
        .filter((text) => text === "recrutement@hay2010.ma")
      expect(
        addresses.length,
        "the recruitment address must stay visible as plain text beside the CTA"
      ).toBeGreaterThan(0)

      // A decorative vector arrow, hidden from the accessible name.
      const arrow = (pill as HTMLElement).querySelector(
        'svg[data-icon="inline-end"]'
      )
      expect(
        arrow,
        "the pill must carry its trailing vector arrow"
      ).not.toBeNull()
      expect(arrow?.getAttribute("aria-hidden")).toBe("true")

      // 44 px pointer target and a full pill radius, never a sharp rectangle.
      expect(
        minHeightPx(pill as HTMLElement, css),
        "the pill must keep the 44 px minimum pointer target"
      ).toBeGreaterThanOrEqual(44)
      expect(
        isFullPill(pill as HTMLElement, css),
        "the primary CTA must be a pill, not a sharp rectangle"
      ).toBe(true)

      // Brand orange hover (§2.4: never white on orange).
      expect(
        hoverBackgroundColours(pill as HTMLElement, css).map((value) =>
          value.toLowerCase()
        ),
        "the pill must hover onto the brand orange accent"
      ).toContain(BRAND_ORANGE)
    } else {
      // Strict F-113 gating: no primary application pill while the gate is shut.
      expect(
        main.querySelectorAll('[data-slot="button"][data-variant="primary"]'),
        "no primary CTA may render before F-113 opens"
      ).toHaveLength(0)
      expect(textOf(main)).not.toContain(CAREERS_LIVE_CTA)
    }
  })

  it("gives every action link a 44 px target, 150 ms ease-out feedback and a press response", async () => {
    const { canonical, css } = await fetchCareersDocument()
    const { main } = canonical
    const links = main.querySelectorAll('a[data-slot="button"]')

    expect(
      links.length,
      "the page must render its action links through the shared Button primitive"
    ).toBeGreaterThan(0)
    expect(
      main.querySelectorAll("button"),
      "every Carrières action is a link, never a native button"
    ).toHaveLength(0)

    for (const link of links) {
      const label = textOf(link)
      const href = link.getAttribute("href") ?? ""
      // The action is a `mailto:` (an optional subject/body query carries the
      // approved template) or the published privacy route — never a placeholder.
      expect(
        /^mailto:[^?]+/u.test(href) || href === "/politique-de-confidentialite",
        `the action link "${label}" needs a destination`
      ).toBe(true)
      expect(
        minHeightPx(link, css),
        `the action link "${label}" needs a comfortable 44 px target`
      ).toBeGreaterThanOrEqual(44)
      expect(
        hasPressFeedback(link, css),
        `the action link "${label}" needs a press response`
      ).toBe(true)

      const transition = transitionContract(link, css)
      expect(
        transition.property,
        `the action link "${label}" must name the properties it animates`
      ).toMatch(/color|background-color/u)
      expect(
        transition.property,
        "no transition may animate every property"
      ).not.toBe("all")
      expect(
        transition.durationMs,
        `the action link "${label}" must answer within the 150 ms budget`
      ).toBe(150)
      expect(
        transition.timing,
        `the action link "${label}" must use the brand ease-out curve`
      ).toMatch(/^cubic-bezier\(\s*0?\.23\s*,\s*1\s*,\s*0?\.32\s*,\s*1\s*\)$/u)

      // ADR-0007 / trame §3 (Buttons): primary and link are the two variants
      // a Carrières action may use.
      if (link.getAttribute("data-variant") !== "primary") {
        expect(
          link.getAttribute("data-variant"),
          `the action link "${label}" must use the shared link variant`
        ).toBe("link")
      }
    }
  })

  it("aligns the page on the shared fluid container, gutters and section rhythm", async () => {
    const { canonical, css } = await fetchCareersDocument()
    const { main } = canonical
    const shell = main.querySelector("article")
    expect(
      shell,
      "the Carrières document must open on its page article"
    ).not.toBeNull()

    const maxWidths = declaredValues(shell as HTMLElement, css, "max-width")
    expect(
      maxWidths.some((value) => /var\(--container-page\)/u.test(value)),
      "the page must cap on the shared --container-page width"
    ).toBe(true)

    const paddingsInline = declaredValues(
      shell as HTMLElement,
      css,
      "padding-inline"
    )
    expect(
      paddingsInline.some((value) => /var\(--spacing-gutter\)/u.test(value)),
      "the page must take the fluid --spacing-gutter"
    ).toBe(true)

    const paddingsBlock = declaredValues(
      shell as HTMLElement,
      css,
      "padding-block"
    )
    expect(
      paddingsBlock.some((value) => /var\(--spacing-section\)/u.test(value)),
      "the page must take the --spacing-section vertical rhythm"
    ).toBe(true)

    const sections = main.querySelectorAll("section")
    expect(sections.length, "the page must keep its sections").toBeGreaterThan(
      0
    )
    for (const section of sections) {
      expect(
        declaredValues(section, css, "margin-block-start").some((value) =>
          /var\(--spacing-section\)/u.test(value)
        ),
        "every section must take its vertical rhythm from --spacing-section"
      ).toBe(true)
    }
  })

  it("renders its prose and headings from the rem-bounded type scale", async () => {
    const { canonical, css } = await fetchCareersDocument()
    const { main } = canonical

    const prose = ownTextElements(main, "p")
    expect(prose.length, "the page must render its body prose").toBeGreaterThan(
      0
    )
    for (const paragraph of prose) {
      const size = fontSizeOf(paragraph, css)
      if (!size) continue
      const floor = floorPx(size)
      expect(
        floor,
        `body copy "${textOf(paragraph).slice(0, 40)}" must resolve to a rem length`
      ).not.toBeNull()
      expect(size, "body copy must stay rem-bounded for zoom safety").toMatch(
        /\d*\.?\d+rem/u
      )
      expect(
        floor as number,
        `body copy "${textOf(paragraph).slice(0, 40)}" must never fall below 15 px`
      ).toBeGreaterThanOrEqual(15)
    }

    const headings = ownTextElements(main, "h1, h2, h3")
    expect(
      headings.length,
      "the page must keep its heading hierarchy"
    ).toBeGreaterThan(0)
    for (const heading of headings) {
      const size = fontSizeOf(heading, css)
      if (!size) continue
      expect(size, "headings must stay rem-bounded for zoom safety").toMatch(
        /\d*\.?\d+rem/u
      )
      expect(
        floorPx(size) as number,
        `the heading "${textOf(heading)}" must come from the type scale`
      ).toBeGreaterThanOrEqual(18)
    }
  })

  it("separates the application section with a logical hairline", async () => {
    const { canonical, css } = await fetchCareersDocument()
    const { main } = canonical
    const section =
      main.querySelector("section[aria-labelledby='candidature']") ??
      main.querySelector("section[aria-label='Candidatures']")
    expect(section, "the application section must render").not.toBeNull()

    const borders = declaredValues(
      section as HTMLElement,
      css,
      "border-block-start-width"
    )
    expect(
      borders.at(-1),
      "the application section must be ruled with a 1 px logical border"
    ).toBe("1px")
    expect(
      declaredValues(section as HTMLElement, css, "border-top-width"),
      "hairlines must use logical, writing-mode-aware properties"
    ).toEqual([])
  })
})
