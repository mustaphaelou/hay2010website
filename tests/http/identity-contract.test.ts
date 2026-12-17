import { describe, expect, it } from "vitest"

import {
  assertCanonicalDocument,
  elementDeclarations,
  fetchPage,
  fetchStylesheets,
  mediaBlockBodies,
} from "./helpers"

/**
 * Identity contract — both halves of ADR-0007 / the trame specification §6.
 *
 * The narrow contract asserts the decisions that have no other mechanical
 * guard: the type ceiling and the header's solid, sticky, 4.75 rem bar. The
 * glass capsule replaced the ratified solid bar in `e946589` without a test
 * turning red; the header half exists so that cannot happen again.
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

/** The display-level text tokens: the scale the trame §1 changed. */
const DISPLAY_LEVEL = [
  "--text-display",
  "--text-title",
  "--text-title-sm",
  "--text-lead",
] as const

describe("identity contract — type (ADR-0007, trame §1/§6)", () => {
  it("caps the display token at 4rem (64 px), weight 400", async () => {
    const css = await servedCss()
    const display = cssVariable(css, "--text-display")
    const bounds = clampBoundsPx(display)

    // ADR-0007: the display moves from a 92 px / weight-300 ceiling to a
    // 64 px / weight-400 ceiling, and never exceeds it again.
    expect(bounds.max, "the display ceiling is 4rem (64 px)").toBe(64)
    expect(bounds.min, "the display floor is 40 px at 390 px").toBe(40)
    expect(
      cssVariable(css, "--text-display--font-weight"),
      "the display sits at weight 400"
    ).toBe("400")
  })

  it("never sets a display-level weight below 400", async () => {
    const css = await servedCss()

    // ADR-0007: display never sits below weight 400 (the old scale was 300).
    for (const token of DISPLAY_LEVEL) {
      const weight = Number(cssVariable(css, `${token}--font-weight`))
      expect(
        weight,
        `${token} must not sit below weight 400`
      ).toBeGreaterThanOrEqual(400)
    }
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

describe("identity contract — header (ADR-0007, trame §2/§6)", () => {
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

  it("keeps the header 4.75rem tall", async () => {
    const css = await servedCss()

    // ADR-0007 / trame §2: --header-height is 4.75rem (76 px), set by the
    // 52 px badge plus air; changing the token changes the bar, so it is the
    // contract.
    expect(cssVariable(css, "--header-height")).toBe("4.75rem")
  })
})

describe("identity contract — hero measure (#156, trame §4/§6)", () => {
  it("keeps the 35rem floor at 90svh below 768 px and 85svh from 768 px", async () => {
    const css = await servedCss()
    const compact = css.replace(/\s+/gu, "")

    // #156 "Hero height" supersedes #142's 100svh: max(35rem, 90svh) below
    // 768 px and max(35rem, 85svh) from 768 px. The token stays the one the
    // hero stage reads, so the measure cannot drift behind a utility.
    expect(compact).toContain("--spacing-hero:max(35rem,90svh)")

    const wide = mediaBlockBodies(css, /min-width:\s*48rem/u)
      .join("\n")
      .replace(/\s+/gu, "")
    expect(wide).toContain("--spacing-hero:max(35rem,85svh)")

    const values = [...css.matchAll(/--spacing-hero\s*:\s*([^;}]+)/gu)].map(
      (match) => match[1].replace(/\s+/gu, "")
    )
    expect(values).toContain("max(35rem,90svh)")
    expect(values).toContain("max(35rem,85svh)")
    for (const value of values) {
      expect(value, "the retired 100svh hero may not come back").not.toContain(
        "100svh"
      )
    }
  })
})
