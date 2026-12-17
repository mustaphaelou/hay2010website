import { describe, expect, it } from "vitest"
import type { HTMLElement } from "node-html-parser"

import {
  assertCanonicalDocument,
  containerBlocks,
  elementDeclarations,
  elementStateDeclarations,
  fetchPage,
  fetchStylesheets,
  mediaBlocks,
  textOf,
  withoutEnvironmentBlocks,
  type PageDocument,
} from "./helpers"

/**
 * Header container contract (the one-navbar `good-css` pass).
 *
 * The header is its own inline-size container: the inline rubrique pill and the
 * drawer trigger swap on the **header's** width (64 rem), and the CTA label
 * swaps on it too (40 rem), so an enlarged root font size moves both switches
 * with the space the bar actually has — not with the viewport. The stylesheet
 * is what the browser receives, so these tests assert the compiled capability
 * there instead of the Tailwind class list.
 *
 * What they prove: the mechanism cannot silently revert to a `sm:` / `lg:`
 * viewport ladder. What they cannot prove: rendering, overlap, animation. The
 * browser audit (`scripts/audit/header.mjs`) owns those claims.
 */

/** Collapse the dev/production formatting difference before comparing. */
function normalized(condition: string): string {
  return condition.replace(/\s+/gu, "")
}

/** Body of every `@container` block whose query is the given minimum width. */
function containerBodies(css: string, minWidth: string): string[] {
  return containerBlocks(css)
    .filter(
      (block) => normalized(block.condition) === `(min-width:${minWidth})`
    )
    .map((block) => block.body)
}

/** Body of every `@media` block whose query mentions the given minimum width. */
function mediaBodiesAt(css: string, minWidth: string): string[] {
  return mediaBlocks(css)
    .filter((block) =>
      normalized(block.condition).includes(`min-width:${minWidth}`)
    )
    .map((block) => block.body)
}

/** Every `prefers-reduced-motion: reduce` media block of the served CSS. */
function reducedMotionBodies(css: string): string[] {
  return mediaBlocks(css)
    .filter((block) =>
      /\(prefers-reduced-motion:\s*reduce\)/u.test(block.condition)
    )
    .map((block) => block.body)
}

/** Fail with a readable message instead of a null dereference. */
function required<T>(value: T | null | undefined, message: string): T {
  if (value === null || value === undefined) throw new Error(message)
  return value
}

interface HeaderFixture {
  readonly page: PageDocument
  readonly css: string
  readonly header: HTMLElement
  readonly nav: HTMLElement
  readonly trigger: HTMLElement
  readonly logo: HTMLElement
  readonly cta: HTMLElement
  readonly arrow: HTMLElement
  readonly fullLabel: HTMLElement
  readonly shortLabel: HTMLElement
  readonly current: HTMLElement
}

/**
 * Read the served header and its stylesheet, asserting the structural hooks the
 * contract needs: one main nav, one drawer trigger, one CTA with both labels.
 */
async function readHeader(): Promise<HeaderFixture> {
  const page = await fetchPage("/")
  const canonical = assertCanonicalDocument(page)
  const header = canonical.header

  const nav = required(
    header.querySelector('nav[aria-label="Navigation principale"]'),
    "the header must render the main nav"
  )
  const trigger = required(
    header.querySelector('button[aria-controls="menu-mobile"]'),
    "the header must render the drawer trigger"
  )
  const logo = required(
    header.querySelector('a[aria-label="HAY2010 — accueil"]'),
    "the header must render the badge link"
  )
  const cta = required(
    header
      .querySelectorAll('a[href="/contact"]')
      .find((anchor) => textOf(anchor).includes("Nous contacter")),
    "the header must render the contact CTA"
  )
  const spans = cta.querySelectorAll("span")
  const fullLabel = required(
    spans.find((span) => textOf(span) === "Nous contacter"),
    "the CTA must carry its full label"
  )
  const shortLabel = required(
    spans.find((span) => textOf(span) === "Contact"),
    "the CTA must carry its short label"
  )
  const arrow = required(
    cta.querySelector('span[aria-hidden="true"]'),
    "the CTA must carry its decorative arrow"
  )
  const current = required(
    nav.querySelector('a[aria-current="page"]'),
    "the main nav must mark the current rubrique"
  )
  const css = (await fetchStylesheets(page))
    .map((stylesheet) => stylesheet.text)
    .join("\n")

  return {
    page,
    css,
    header,
    nav,
    trigger,
    logo,
    cta,
    arrow,
    fullLabel,
    shortLabel,
    current,
  }
}

describe("header container contract over HTTP", () => {
  it("declares the header as an inline-size container", async () => {
    const { css, header } = await readHeader()

    expect(
      elementDeclarations(css, header).get("container-type"),
      "the header must answer its own inline size, not the viewport"
    ).toBe("inline-size")
  })

  it("switches the rubrique pill and trigger at a 64 rem header width", async () => {
    const { css, nav, trigger } = await readHeader()

    // At rest the row is a single grid with the pill hidden and the trigger
    // visible; the middle column is empty.
    expect(
      elementDeclarations(withoutEnvironmentBlocks(css), nav).get("display"),
      "the inline nav must be hidden below the switch"
    ).toBe("none")

    const blocks = containerBodies(css, "64rem")
    expect(
      blocks.length,
      "the stylesheet must serve a @container (min-width: 64rem) block"
    ).toBeGreaterThan(0)

    expect(
      blocks.map((body) => elementDeclarations(body, nav).get("display")),
      "the 64 rem container block must show the inline nav as a flex row"
    ).toContain("flex")
    expect(
      blocks.map((body) => elementDeclarations(body, trigger).get("display")),
      "the same 64 rem container block must hide the drawer trigger"
    ).toContain("none")

    // The old ladder: `lg:` compiled to `@media (min-width: 64rem)` and would
    // flip the same two elements on the viewport instead of the header. A
    // single such rule anywhere reopens the regression.
    const scoped = mediaBodiesAt(css, "64rem").flatMap((body) =>
      [nav, trigger]
        .map((element) => elementDeclarations(body, element).get("display"))
        .filter(Boolean)
    )
    expect(
      scoped,
      "no 64 rem @media rule may control the nav or the trigger"
    ).toEqual([])
  })

  it("switches the CTA label at a 40 rem header width", async () => {
    const { css, fullLabel, shortLabel } = await readHeader()

    const blocks = containerBodies(css, "40rem")
    expect(
      blocks.length,
      "the stylesheet must serve a @container (min-width: 40rem) block"
    ).toBeGreaterThan(0)

    expect(
      blocks.map((body) => elementDeclarations(body, fullLabel).get("display")),
      "the 40 rem container block must reveal « Nous contacter »"
    ).toContain("inline")
    expect(
      blocks.map((body) =>
        elementDeclarations(body, shortLabel).get("display")
      ),
      "the same 40 rem block must hide the short label"
    ).toContain("none")

    const scoped = mediaBodiesAt(css, "40rem").flatMap((body) =>
      [fullLabel, shortLabel]
        .map((element) => elementDeclarations(body, element).get("display"))
        .filter(Boolean)
    )
    expect(scoped, "no 40 rem @media rule may control the CTA label").toEqual(
      []
    )
  })

  it("keeps the CTA leading pad on one fluid token", async () => {
    const { css, cta } = await readHeader()

    // 16 px at 390 px, 20 px at 1440 px: one clamp, so the pill cannot jump at
    // a label breakpoint.
    expect(css, "the header CTA pad token must be the 16→20 px clamp").toMatch(
      /--spacing-header-cta:\s*clamp\(\s*1rem\s*,\s*0?\.907rem\s*\+\s*0?\.381vw\s*,\s*1\.25rem\s*\)/u
    )
    expect(
      elementDeclarations(css, cta).get("padding-inline-start"),
      "the CTA must read the leading pad from the token"
    ).toBe("var(--spacing-header-cta)")
  })

  it("nudges the CTA arrow with a 150 ms translate transition", async () => {
    const { css, arrow } = await readHeader()

    const motionSafe = mediaBlocks(css)
      .filter((block) =>
        /\(prefers-reduced-motion:\s*no-preference\)/u.test(block.condition)
      )
      .map((block) => block.body)
    expect(
      motionSafe.length,
      "the motion-safe query must be served"
    ).toBeGreaterThan(0)

    const declared = motionSafe.map((body) => elementDeclarations(body, arrow))
    const properties = declared.map((declarations) =>
      (declarations.get("transition-property") ?? "")
        .split(",")
        .map((property) => property.trim())
    )
    expect(
      properties.some((list) => list.includes("translate")),
      "the arrow must transition its translate, not a blanket transform"
    ).toBe(true)

    const durationMs = (value: string | undefined) => {
      const match = (value ?? "").trim().match(/^([\d.]+)(ms|s)$/u)
      return match
        ? Number(match[1]) * (match[2] === "s" ? 1_000 : 1)
        : Number.NaN
    }
    expect(
      declared.map((declarations) =>
        durationMs(declarations.get("transition-duration"))
      ),
      "the arrow nudge must run in 150 ms"
    ).toContain(150)

    // Under reduce the arrow must declare no transition at all.
    for (const body of reducedMotionBodies(css)) {
      expect(
        elementDeclarations(body, arrow).get("transition-property"),
        "the arrow transition must not survive prefers-reduced-motion: reduce"
      ).toBeUndefined()
    }
  })

  it("keeps press opacity outside the reduced-motion block", async () => {
    const { css, logo, cta, current, trigger } = await readHeader()

    const pressed = [
      ["the badge", logo, ".8"],
      ["the CTA", cta, ".9"],
      ["the current rubrique", current, ".9"],
      ["the drawer trigger", trigger, ".8"],
    ] as const

    for (const [label, element, opacity] of pressed) {
      expect(
        elementStateDeclarations(css, element, ":active").get("opacity"),
        `${label} must keep its press feedback outside the motion query`
      ).toBe(opacity)
    }

    for (const body of reducedMotionBodies(css)) {
      for (const [label, element] of pressed) {
        expect(
          elementStateDeclarations(body, element, ":active").get("opacity"),
          `${label} must drop its press opacity under reduced motion`
        ).toBeUndefined()
      }
    }
  })

  it("serves the no-JS drawer fallback on the header container", async () => {
    const { page } = await readHeader()
    const fallback = page.document.querySelector("noscript")?.text ?? ""

    // Without JavaScript the closed `<dialog>` becomes a static block below
    // 64 rem, so the rubrique links stay reachable; above it the pill is the
    // navigation. `width < 64rem` is the container query, not the viewport.
    expect(
      fallback,
      "the no-JS fallback must follow the header container width"
    ).toContain("@container (width < 64rem)")
    expect(fallback, "the fallback must expose the drawer").toContain(
      "#menu-mobile { display: block; position: static;"
    )
    expect(
      fallback,
      "the fallback must hide the drawer close button"
    ).toContain("#menu-mobile button { display: none; }")
  })
})

/**
 * Solid bar contract — ADR-0007 / trame §2.
 *
 * The bar is one solid, sticky, edge-to-edge strip on every route — the
 * homepage included — on --color-surface, 4.75rem tall, with one 1px
 * --color-line hairline that only [data-scrolled] reveals. The glass capsule
 * (inset, blur, rim, sheen, lens shadow) is deleted and may not come back.
 */
describe("header solid bar contract over HTTP", () => {
  it("serves the solid sticky bar on the homepage and on inner routes", async () => {
    for (const route of ["/", "/a-propos", "/contact"]) {
      const page = await fetchPage(route)
      const { header } = assertCanonicalDocument(page)
      const css = (await fetchStylesheets(page))
        .map((stylesheet) => stylesheet.text)
        .join("\n")
      const declarations = elementDeclarations(css, header)

      expect(
        header.getAttribute("data-header-variant"),
        "trame §2: there is one header, and it is solid"
      ).toBe("solid")
      expect(
        declarations.get("position"),
        `trame §2: the header must be sticky on ${route}, never an absolute overlay`
      ).toBe("sticky")
      expect(
        declarations.get("background-color"),
        "trame §2: the bar sits on the solid --color-surface"
      ).toBe("var(--color-surface)")
      expect(
        declarations.get("backdrop-filter"),
        "trame §2: no backdrop-filter may return"
      ).toBeUndefined()
      expect(
        header.querySelector('[data-slot="site-header-glass"]'),
        "the glass pane is deleted from the served markup"
      ).toBeNull()
    }
  })

  it("removes the glass machinery and its tokens from the served stylesheet", async () => {
    const { css, header } = await readHeader()

    for (const hook of ["site-header-glass", "site-header-scrim"]) {
      expect(css, `${hook} must not be served`).not.toContain(hook)
    }
    for (const token of ["--header-inset", "--shadow-lens", "--shadow-cta"]) {
      expect(css, `${token} must be deleted from the token layer`).not.toContain(
        token
      )
    }
    expect(css, "the hero-overlay branch must be gone").not.toContain(
      "hero-overlay"
    )
    expect(
      css,
      "the glass-only reduced-transparency block is gone with the glass"
    ).not.toContain("prefers-reduced-transparency")
    expect(
      header.querySelector(".site-header-scrim"),
      "the scroll scrim must be gone from the markup"
    ).toBeNull()
  })

  it("keeps the prefers-contrast path on the solid bar", async () => {
    const { css } = await readHeader()
    const contrast = mediaBlocks(css)
      .filter((block) => /\(prefers-contrast:\s*more\)/u.test(block.condition))
      .map((block) => block.body)
      .join("\n")

    // trame §2: the contrast path survives the glass deletion — the solid
    // surface needs no transparency workaround, so it only firms up the edge.
    expect(contrast, "the contrast path must still be served").toMatch(
      /data-header-variant=["']?solid["']?/u
    )
    expect(contrast, "the contrast path must keep a defined ink edge").toMatch(
      /outline:\s*1px solid var\(--color-ink\)/u
    )
  })

  it("fills the 4.75rem bar through --header-height", async () => {
    const { css, page } = await readHeader()
    const { header } = assertCanonicalDocument(page)
    const row = required(
      header.firstElementChild as HTMLElement | null,
      "the header must render its one content row"
    )

    expect(css, "trame §2: the header height token is 4.75rem").toMatch(
      /--header-height:\s*4\.75rem/u
    )
    expect(
      elementDeclarations(css, row).get("height"),
      "the row must take its height from --header-height, never a pixel literal"
    ).toBe("var(--header-height)")
  })

  it("draws the 1px --color-line hairline only once data-scrolled is set", async () => {
    const { css, header } = await readHeader()
    // The minified production stylesheet may drop the attribute quotes and
    // spell one pseudo-colon (`:after`); accept the equivalent spellings.
    const hairline =
      /header\[data-header-variant=["']?solid["']?\]\[data-scrolled\]::?after\s*\{([^{}]*)\}/u.exec(
        css
      )?.[1] ?? ""

    expect(
      hairline,
      "trame §2: [data-scrolled] is the only state that may paint the hairline"
    ).not.toBe("")
    expect(hairline, "the hairline is exactly 1 px").toMatch(
      /(?:block-size|height):\s*1px/u
    )
    expect(hairline, "the hairline uses --color-line").toMatch(
      /background-color:\s*var\(--color-line\)/u
    )

    // At rest the bar carries no border or bar shadow; only the scroll state
    // adds the hairline (trame §2).
    const rest = elementDeclarations(withoutEnvironmentBlocks(css), header)
    expect(rest.get("border-block-end-width")).toBeUndefined()
    expect(rest.get("box-shadow")).toBeUndefined()
    expect(
      header.getAttribute("data-scrolled"),
      "the served first paint is the unscrolled state"
    ).toBeUndefined()
  })
})
