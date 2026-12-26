import { describe, expect, it } from "vitest"

import {
  assertCanonicalDocument,
  elementDeclarations,
  elementStateDeclarations,
  fetchPage,
  fetchStylesheets,
  mediaBlockBodies,
  resolveCssVars,
  withoutEnvironmentBlocks,
} from "./helpers"

/**
 * Identity contract — ADR-0009 / the Tesla-like trame specification §6.
 *
 * The narrow contract asserts the decisions that have no other mechanical
 * guard: the Tesla-like type ceiling and the header's solid, sticky, 3.5 rem bar.
 * It replaces the ADR-0007 contract (display 400, 4.75 rem bar) with the
 * ADR-0009 values; the old assertions are rewritten, never dropped.
 *
 * Everything is read from the served stylesheet: the token values and
 * declarations the browser actually receives, never a class name or a source
 * file.
 */

/** The served CSS of the homepage, as one document. */
async function servedCss(): Promise<string> {
  const page = await fetchPage("/")
  return (await fetchStylesheets(page))
    .map((stylesheet) => stylesheet.text)
    .join("\n")
}

/** The last value a custom property takes in the served stylesheet. */
function cssVariable(css: string, name: string): string {
  const pattern = new RegExp(`(?:^|[;{])\\s*${name}\\s*:\\s*([^;}]+)`, "gu")
  const matches = [...css.matchAll(pattern)]
  expect(
    matches.length,
    `${name} must be part of the served theme`
  ).toBeGreaterThan(0)
  return matches[matches.length - 1][1].trim()
}

/** A CSS `clamp()`'s two ends, as numbers in rem. */
function clampBoundsPx(value: string): { min: number; max: number } {
  const clamp = /^clamp\(([^,]+),([^,]+),([^)]+)\)$/u.exec(value.trim())
  if (!clamp) throw new Error(`not a clamp(): ${value}`)
  const rem = (part: string): number => {
    const match = /^(-?[\d.]+)rem$/u.exec(part.trim())
    if (!match) throw new Error(`not a rem bound: ${part}`)
    return Number(match[1]) * 16
  }
  return { min: rem(clamp[1]), max: rem(clamp[3]) }
}

/** A tracking value in em. */
function trackingEm(value: string): number {
  const match = /^(-?[\d.]+)em$/u.exec(value.trim())
  if (!match) throw new Error(`not an em tracking value: ${value}`)
  return Number(match[1])
}

describe("identity contract — type (ADR-0009, trame §2/§6)", () => {
  it("caps the display token at 4rem (64 px), floor 3rem (48 px), weight 500", async () => {
    const css = await servedCss()
    const display = cssVariable(css, "--text-display")
    const bounds = clampBoundsPx(display)

    // ADR-0009: the display stays at Tesla's 48–64 px range, now at weight
    // 500 (a neutral grotesque) instead of ADR-0007's 400.
    expect(bounds.max, "the display ceiling is 4rem (64 px)").toBe(64)
    expect(bounds.min, "the display floor is 48 px at 390 px").toBe(48)
    expect(
      cssVariable(css, "--text-display--font-weight"),
      "the display sits at weight 500"
    ).toBe("500")
  })

  it("sets the heading roles at weight 500 and the lead at 400", async () => {
    const css = await servedCss()

    // ADR-0009 §2: one heading weight (500) across display/title/title-sm;
    // the lead stays regular 400.
    for (const token of ["--text-display", "--text-title", "--text-title-sm"]) {
      expect(
        Number(cssVariable(css, `${token}--font-weight`)),
        `${token} must use the single heading weight 500`
      ).toBe(500)
    }
    expect(Number(cssVariable(css, "--text-lead--font-weight"))).toBe(400)
  })

  it("never tightens the display tracking below −0.01em", async () => {
    const css = await servedCss()

    // ADR-0007 / trame §1: the display moves from −0.035em to −0.01em and
    // never goes below it again. (The title tokens carry their own −0.015em
    // entries in the §1 table; only the display role is bounded here.)
    const tracking = trackingEm(
      cssVariable(css, "--text-display--letter-spacing")
    )
    expect(
      tracking,
      "the display must not go below −0.01em tracking"
    ).toBeGreaterThanOrEqual(-0.01)
    expect(tracking, "the display tracking is −0.01em").toBe(-0.01)
  })
})

describe("identity contract — header (ADR-0009, trame §3/§6)", () => {
  it("keeps the header sticky on a solid surface with no backdrop-filter", async () => {
    const page = await fetchPage("/")
    const { header } = assertCanonicalDocument(page)
    const css = (
      await fetchStylesheets(page)
    )
      .map((stylesheet) => stylesheet.text)
      .join("\n")
    const declarations = elementDeclarations(css, header)

    // ADR-0007 / trame §2: solid surface, sticky, edge to edge; the capsule's
    // translucency, backdrop blur, rim, sheen and lens shadow are deleted.
    expect(
      declarations.get("position"),
      "the bar is sticky, never an absolute homepage overlay"
    ).toBe("sticky")
    expect(
      declarations.get("background-color"),
      "the bar is the opaque --color-surface, never a translucent tint"
    ).toBe("var(--color-surface)")
    expect(
      declarations.get("background-image"),
      "no gradient or sheen may come back on the bar"
    ).toBeUndefined()
    expect(
      declarations.has("backdrop-filter"),
      "no backdrop-filter may come back on the bar"
    ).toBe(false)
    expect(
      declarations.has("-webkit-backdrop-filter"),
      "no prefixed backdrop-filter may come back on the bar"
    ).toBe(false)

    // A translucent class anywhere in the header subtree reopens the drift;
    // no descendant of the banner may carry a filter.
    for (const element of header.querySelectorAll("*")) {
      const child = elementDeclarations(css, element)
      expect(
        child.has("backdrop-filter") || child.has("-webkit-backdrop-filter"),
        "no header descendant may carry a backdrop-filter"
      ).toBe(false)
    }

    expect(css, "the glass pane class is deleted").not.toContain(
      "site-header-glass"
    )
    expect(css, "the scroll scrim class is deleted").not.toContain(
      "site-header-scrim"
    )
  })

  it("keeps the header 3.5rem (56 px) tall", async () => {
    const css = await servedCss()

    // ADR-0009 §3: Tesla's 56 px header. The 44 px badge plus air fits the
    // 3.5rem token; changing it changes the bar, so it stays the contract.
    expect(cssVariable(css, "--header-height")).toBe("3.5rem")
  })
})

describe("identity contract — hero measure (ADR-0009 §4/§6)", () => {
  it("keeps the 35rem floor at 90svh below 768 px and 80svh (38rem floor) from 768 px", async () => {
    const css = await servedCss()
    const compact = css.replace(/\s+/gu, "")

    // ADR-0009 §4: Tesla's homepage hero is 80 vh on desktop / 90 vh on
    // mobile; the approved 35 rem floor below 48 rem becomes a 38 rem floor
    // above it. The token stays the one the hero stage reads.
    expect(compact).toContain("--spacing-hero:max(35rem,90svh)")

    const wide = mediaBlockBodies(css, /min-width:\s*48rem/u)
      .join("\n")
      .replace(/\s+/gu, "")
    expect(wide).toContain("--spacing-hero:max(38rem,80svh)")

    const values = [...css.matchAll(/--spacing-hero\s*:\s*([^;}]+)/gu)].map(
      (match) => match[1].replace(/\s+/gu, "")
    )
    expect(values).toContain("max(35rem,90svh)")
    expect(values).toContain("max(38rem,80svh)")
    for (const value of values) {
      expect(value, "the retired 100svh hero may not come back").not.toContain(
        "100svh"
      )
    }
  })
})

describe("identity contract — secondary buttons (ADR-0009, #222)", () => {
  it("gives light-band secondary buttons a crisp 2 px solid ink outline on white at rest", async () => {
    const page = await fetchPage("/")
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")
    const restCss = withoutEnvironmentBlocks(css)
    const fineHoverCss = mediaBlockBodies(
      css,
      /\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)/u
    ).join("\n")

    const buttons = page.document.querySelectorAll(
      'main [data-slot="button"][data-variant="secondary"][data-tone="default"]'
    )
    expect(
      buttons.length,
      "expected at least one light-band secondary button on /"
    ).toBeGreaterThan(0)

    for (const button of buttons) {
      const declarations = elementStateDeclarations(restCss, button, "")
      expect(
        declarations.get("border-width"),
        "light-band secondary button must have a 2 px border at rest"
      ).toBe("2px")
      const borderStyle =
        declarations.get("border-style") ??
        declarations.get("--tw-border-style") ??
        ""
      expect(
        resolveCssVars(restCss, borderStyle, declarations),
        "light-band secondary button must have a solid border at rest"
      ).toBe("solid")
      expect(
        declarations.get("border-color"),
        "light-band secondary button must use --color-ink for its border at rest"
      ).toBe("var(--color-ink)")
      expect(
        declarations.get("background-color"),
        "light-band secondary button must keep --color-surface fill at rest"
      ).toBe("var(--color-surface)")

      const hover = elementStateDeclarations(fineHoverCss, button, ":hover")
      expect(
        hover.get("background-color"),
        "light-band secondary button must invert background to --color-ink on fine-pointer hover"
      ).toBe("var(--color-ink)")
      expect(
        hover.get("color"),
        "light-band secondary button must invert text to --color-surface on fine-pointer hover"
      ).toBe("var(--color-surface)")

      const focus = elementStateDeclarations(restCss, button, ":focus-visible")
      expect(
        focus.get("outline-color"),
        "light-band secondary button must use --color-electric for :focus-visible outline"
      ).toBe("var(--color-electric)")
    }
  })

  it("keeps inverse dark-band secondary buttons white without the 2 px ink outline", async () => {
    const page = await fetchPage("/")
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")
    const restCss = withoutEnvironmentBlocks(css)

    const buttons = page.document.querySelectorAll(
      'main [data-slot="button"][data-variant="secondary"][data-tone="inverse"]'
    )
    expect(
      buttons.length,
      "expected at least one inverse secondary button on /"
    ).toBeGreaterThan(0)

    for (const button of buttons) {
      const declarations = elementStateDeclarations(restCss, button, "")
      expect(
        declarations.get("background-color"),
        "inverse secondary button must keep --color-surface fill at rest"
      ).toBe("var(--color-surface)")
      expect(
        declarations.get("border-width"),
        "inverse secondary button must not pick up the 2 px light-band border"
      ).not.toBe("2px")
      expect(
        declarations.get("border-color"),
        "inverse secondary button must not pick up the --color-ink light-band border"
      ).not.toBe("var(--color-ink)")
    }
  })
})
