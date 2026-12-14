import { describe, expect, it } from "vitest"

import { fetchPage, fetchStylesheets } from "./helpers"

/**
 * Identity contract — the type half of ADR-0007 / the trame specification §6.
 *
 * The narrow contract asserts the decisions that have no other mechanical
 * guard. The header half (sticky solid bar, no backdrop-filter, 4.75rem)
 * lands with #136 and is deliberately not asserted here yet.
 *
 * Everything is read from the served stylesheet: the token values the browser
 * actually receives, never a class name or a source file.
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
