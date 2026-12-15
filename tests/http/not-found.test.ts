import type { HTMLElement } from "node-html-parser"
import { describe, expect, it } from "vitest"

import {
  assertBandOpensMain,
  assertCanonicalDocument,
  assertNotFoundDocument,
  assertSingleSectionBand,
  elementDeclarations,
  fetchPage,
  fetchStylesheets,
  mediaBlockBodies,
  textOf,
} from "./helpers"
import { scenario, UNKNOWN_ROUTE } from "./scenarios"
import { expectLinks, internalLinksIn } from "./surfaces"

/*
 * Compiled-CSS helpers for the #67 contracts. The seam is the served document:
 * a class only counts once the stylesheet that ships with the page declares the
 * behaviour, so these helpers read a served element's classes and resolve the
 * rules generated for them instead of asserting a class list.
 */

interface CssRule {
  readonly selector: string
  readonly body: string
}

function cssRules(css: string): CssRule[] {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/gu)].map((match) => ({
    selector: match[1].replace(/\s+/gu, ""),
    body: match[2],
  }))
}

function classTokens(element: HTMLElement): string[] {
  return (element.getAttribute("class") ?? "").split(/\s+/u).filter(Boolean)
}

function escapedClass(token: string): string {
  return token.replace(/[^a-zA-Z0-9_-]/gu, (character) => `\\${character}`)
}

function rulesForClasses(css: string, classes: readonly string[]): CssRule[] {
  const bases = classes.map((token) => `.${escapedClass(token)}`)
  return cssRules(css).filter((rule) =>
    rule.selector
      .split(/(?<!\\),/u)
      .map((selector) => selector.trim())
      .some((selector) =>
        bases.some(
          (base) => selector === base || selector.startsWith(`${base}:`)
        )
      )
  )
}

function declarationsForClasses(
  css: string,
  classes: readonly string[]
): string {
  return rulesForClasses(css, classes)
    .map((rule) => rule.body)
    .join(";")
}

function declarations(block: string, property: string): string[] {
  const pattern = new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`, "gu")
  return [...block.matchAll(pattern)].map((match) => match[1].trim())
}

function cssVariable(css: string, name: string): string {
  const pattern = new RegExp(`(?:^|[{;])\\s*${name}\\s*:\\s*([^;}]+)`, "u")
  const value = pattern.exec(css)?.[1]?.trim()
  if (!value) throw new Error(`the served stylesheet does not declare ${name}`)
  return value
}

function lengthPx(
  value: string,
  css: string,
  edge: "min" | "max" = "min"
): number {
  const trimmed = value.trim()
  const variable = /^var\((--[a-z0-9-]+)\)$/iu.exec(trimmed)
  if (variable) return lengthPx(cssVariable(css, variable[1]), css, edge)
  const spacing = /^calc\(var\(--spacing\)\s*\*\s*([0-9.]+)\)$/u.exec(trimmed)
  if (spacing) {
    return Number(spacing[1]) * lengthPx(cssVariable(css, "--spacing"), css)
  }
  const clamp = /^clamp\(([\s\S]+)\)$/u.exec(trimmed)
  if (clamp) {
    const parts = clamp[1].split(",").map((part) => part.trim())
    if (parts.length !== 3) throw new Error(`unexpected clamp(): ${value}`)
    return lengthPx(edge === "max" ? parts[2] : parts[0], css)
  }
  const length = /^(-?[0-9.]+)(rem|px)$/u.exec(trimmed)
  if (!length) throw new Error(`cannot resolve a CSS length: ${value}`)
  return Number(length[1]) * (length[2] === "rem" ? 16 : 1)
}

/** A `--text-*` role: a rem-bounded clamp with a `rem + vw` preferred value. */
function typeRoleOf(
  element: HTMLElement,
  css: string
): { token: string; min: number; max: number } {
  const block = declarationsForClasses(css, classTokens(element))
  const [fontSize] = declarations(block, "font-size")
  if (!fontSize) {
    throw new Error(
      `the served element declares no font size: ${element.toString().slice(0, 120)}`
    )
  }
  const token = /^var\((--text-[a-z-]+)\)$/u.exec(fontSize)
  if (!token) {
    throw new Error(
      `the font size must come from the shared --text-* scale, got ${fontSize}`
    )
  }
  const value = cssVariable(css, token[1])
  const clamp = /^clamp\(([^,]+),\s*([^,]+),\s*([^)]+)\)$/u.exec(value)
  if (!clamp) throw new Error(`${token[1]} is not a clamp(): ${value}`)
  const [, min, preferred, max] = clamp.map((part) => part.trim())
  expect(min, `${token[1]} must bound its minimum in rem`).toMatch(/rem$/)
  expect(max, `${token[1]} must bound its maximum in rem`).toMatch(/rem$/)
  expect(
    preferred,
    `${token[1]} must carry a rem term so zoom and the reader font size scale it`
  ).toMatch(/rem/)
  return {
    token: token[1],
    min: lengthPx(min, css),
    max: lengthPx(max, css),
  }
}

/**
 * The 404 page over HTTP — ticket #21 acceptance:
 * - an unknown URL returns a 404 status (not a redirect, not a 200 app shell);
 * - the page is French, carries the one canonical document shell and is
 *   `noindex`;
 * - it routes visitors back to the published main rubriques, derived from the
 *   registry, so a gated rubrique is never suggested.
 */
describe(`not-found page (${scenario.name})`, () => {
  it("serves a real French 404 document for an unknown URL", async () => {
    const page = await fetchPage(UNKNOWN_ROUTE)
    assertNotFoundDocument(page)
  })

  it("returns 404, not a redirect and not a 200 shell", async () => {
    const page = await fetchPage(UNKNOWN_ROUTE)
    expect(page.status).toBe(404)
    expect(page.headers.get("location")).toBeNull()
    expect(page.headers.get("content-type") ?? "").toMatch(/text\/html/)
  })

  it("links back to every published main rubrique", async () => {
    const page = await fetchPage(UNKNOWN_ROUTE)
    assertNotFoundDocument(page)

    const heading = page.document.querySelector("h1")?.text ?? ""
    expect(heading.length, "the 404 page must explain itself").toBeGreaterThan(
      0
    )

    // The links back live in the 404 content's own navigation.
    const backNav = page.document.querySelector(
      'main nav[aria-label="Retour aux rubriques"]'
    )
    expect(backNav, "the 404 page must offer a way back").not.toBeNull()

    if (!backNav) throw new Error("missing 404 back navigation")
    const links = internalLinksIn(backNav)
    expectLinks(links, scenario.navigation, "404 links back")
  })

  it("suggests no gated rubrique", async () => {
    const page = await fetchPage(UNKNOWN_ROUTE)
    assertNotFoundDocument(page)

    const main = page.document.querySelector("main")
    if (!main) throw new Error("missing main landmark")
    const mainHrefs = internalLinksIn(main).map((link) => link.href)
    for (const gated of scenario.gatedRoutes) {
      expect(mainHrefs, `the 404 page must not link ${gated}`).not.toContain(
        gated
      )
    }
  })

  it("is noindex and keeps the canonical French document", async () => {
    const page = await fetchPage(UNKNOWN_ROUTE)
    const canonical = assertCanonicalDocument(page)
    expect(canonical.html.getAttribute("lang")).toBe("fr")
    expect(canonical.title).toMatch(/introuvable/i)

    const robots = page.document
      .querySelector('meta[name="robots"]')
      ?.getAttribute("content")
      ?.toLowerCase()
    expect(robots ?? "").toContain("noindex")
  })
})

describe(`404 — recovery links and fluid document (#67)`, () => {
  it("routes back through the shared RowList primitive (#156)", async () => {
    const page = await fetchPage(UNKNOWN_ROUTE)
    assertNotFoundDocument(page)

    const nav = page.document.querySelector(
      'main nav[aria-label="Retour aux rubriques"]'
    )
    if (!nav) throw new Error("missing 404 back navigation")
    const links = nav.querySelectorAll("a[href]")
    expect(
      links.length,
      "every published rubrique gets exactly one way back"
    ).toBe(scenario.navigation.length)

    // #156 supersedes #67's Button-link list: the 404 recovery is the shared
    // RowList, one whole-row link per published rubrique, numbered and ruled.
    const list = nav.querySelector('[data-slot="row-list"]')
    expect(list, "the recovery links use the shared row list").not.toBeNull()
    expect(list?.tagName, "the row list is one ordered list").toBe("OL")
    const rows = list?.querySelectorAll('[data-slot="domain-row"]') ?? []
    expect(rows.length, "one row per published rubrique").toBe(
      scenario.navigation.length
    )

    expect(
      nav.querySelectorAll('[data-slot="button"]'),
      "the retired Button link list no longer renders the recovery links"
    ).toHaveLength(0)

    for (const [index, row] of rows.entries()) {
      const link = row.querySelector("a[href]")
      expect(link?.tagName, "the recovery control stays a link").toBe("A")
      expect(
        textOf(link as HTMLElement),
        "the row link is named by its title"
      ).toBe(scenario.navigation[index].label)
      expect(
        row.querySelectorAll("h3 a[href]"),
        "the title anchor is the row's one whole-row link"
      ).toHaveLength(1)

      const arrow = row.querySelector('svg[data-icon="inline-end"]')
      expect(arrow, "the link carries the brand vector arrow").not.toBeNull()
      expect(
        arrow?.getAttribute("stroke-width"),
        "the 1.4 stroke of brand §2.6"
      ).toBe("1.4")
      expect(
        arrow?.getAttribute("aria-hidden"),
        "the arrow is decorative, not copy"
      ).toBe("true")
    }

    expect(
      page.document.querySelectorAll("main button"),
      "the 404 offers links, never buttons"
    ).toHaveLength(0)

    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")

    // #156: the whole row is the target — the anchor's ::after overlay covers
    // the RowList row, replacing the old Button link box.
    expect(css, "the recovery row paints a whole-row link overlay").toMatch(
      /\[data-slot=["']?domain-row["']?\]\s+a:{1,2}after\s*\{[^}]*position:\s*absolute/
    )
    expect(css, "the overlay covers the whole row").toMatch(
      /\[data-slot=["']?domain-row["']?\]\s+a:{1,2}after\s*\{[^}]*inset:\s*0/
    )

    // A comfortable hit target: the row's block padding (24 px a side) plus
    // the title line clears 44 px, mobile included.
    const rowBody = rows[0].querySelector("div")
    if (!rowBody) throw new Error("the recovery row carries a padded body")
    const rowBlock = declarationsForClasses(css, classTokens(rowBody))
    expect(
      lengthPx(declarations(rowBlock, "padding-block")[0] ?? "", css),
      "the row keeps 24 px block padding a side (48 px, over the 44 px floor)"
    ).toBe(24)

    // The row-level keyboard ring replaces the old Button ring.
    expect(
      classTokens(rows[0]).filter((token) =>
        token.startsWith("has-[a:focus-visible]:outline")
      ),
      "the whole row draws the keyboard focus ring"
    ).toHaveLength(3)

    // Press and fine-pointer feedback belong to the row's own state classes.
    expect(css, "the recovery row must answer a press").toMatch(
      /\[data-slot=["']?domain-row["']?\]:has\(a:active\)\s*\{[^}]*background-color:/
    )

    const fineHover = mediaBlockBodies(
      css,
      /\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)/
    ).join("\n")
    expect(fineHover, "the arrow must move forward on a fine pointer").toMatch(
      /\[data-slot=["']?domain-row["']?\]:hover\s+\[data-icon=["']?inline-end["']?\]\s*\{[^}]*transform:\s*translate(?:X)?\(2px\)/
    )
    const motionSafe = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*no-preference\)/
    ).join("\n")
    expect(motionSafe, "the arrow eases over the 150 ms brand curve").toMatch(
      /\[data-slot=["']?domain-row["']?\]\s+\[data-icon=["']?inline-end["']?\]\s*\{[^}]*transition:[^}]*transform[^}]*\.15s[^}]*var\(--ease-out\)/
    )
    const reduced = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*reduce\)/
    ).join("\n")
    expect(reduced, "reduced motion keeps the arrow still").toMatch(
      /\[data-slot=["']?domain-row["']?\]:hover\s+\[data-icon=["']?inline-end["']?\]\s*\{[^}]*transform:\s*none/
    )
  })

  it("adopts the shared fluid shell and rem-bounded type scale", async () => {
    const page = await fetchPage(UNKNOWN_ROUTE)
    const canonical = assertCanonicalDocument(page)
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")

    const section = canonical.main.querySelector("section")
    if (!section) throw new Error("the 404 body must be one section")
    const shell = declarationsForClasses(css, classTokens(section))

    const maxWidth = declarations(shell, "max-width")[0] ?? ""
    expect(maxWidth, "the shared page width token").toBe(
      "var(--container-page)"
    )
    expect(lengthPx(maxWidth, css), "1440 px page (§2.4)").toBe(1440)

    const gutter = declarations(shell, "padding-inline")[0] ?? ""
    expect(lengthPx(gutter, css, "min"), "20 px gutter at 390 px").toBe(20)
    expect(lengthPx(gutter, css, "max"), "40 px gutter at 1440 px").toBe(40)

    const rhythm = declarations(shell, "padding-block")[0] ?? ""
    expect(lengthPx(rhythm, css, "min"), "64 px section rhythm").toBe(64)
    expect(lengthPx(rhythm, css, "max"), "112 px section rhythm").toBe(112)

    const heading = canonical.main.querySelector("h1")
    if (!heading) throw new Error("the 404 page carries one h1")
    const title = typeRoleOf(heading, css)
    expect(title.token).toBe("--text-title")
    expect(title.min, "the approved H2 floor").toBe(30)
    // ADR-0007 / trame §1: --text-title's ceiling moves 54 → 44 px; its
    // 30 px floor is unchanged.
    expect(title.max, "the approved H2 ceiling").toBe(44)

    const message = canonical.main
      .querySelectorAll("p")
      .find((paragraph) => /la page demandée/i.test(textOf(paragraph)))
    if (!message) throw new Error("the 404 page explains itself")
    const copy = typeRoleOf(message, css)
    expect(copy.min, "body copy meets the 15 px floor").toBeGreaterThanOrEqual(
      15
    )

    // The eyebrow labels are the one small role the ticket allows to stay
    // small, and they still read through the shared scale.
    const label = canonical.main
      .querySelectorAll("p")
      .find((paragraph) => /^erreur 404$/i.test(textOf(paragraph)))
    if (!label) throw new Error("the 404 page carries its error label")
    const labelFontSize = /^var\((--text-[a-z-]+)\)$/u.exec(
      declarations(
        declarationsForClasses(css, classTokens(label)),
        "font-size"
      )[0] ?? ""
    )
    expect(labelFontSize?.[1], "labels keep the small meta role").toBe(
      "--text-label"
    )
  })
})

/**
 * 404 — the trame header band (ticket #161, trame §4, ADR-0007, #156).
 *
 * The band is eyebrow, claim, proof line only; the recovery links that
 * already existed follow it as the shared RowList. No tile, no new module,
 * no illustration, no invented action.
 */
describe("404 — trame header band (#161)", () => {
  it("opens with one SectionBand, then the existing recovery links", async () => {
    const page = await fetchPage(UNKNOWN_ROUTE)
    assertNotFoundDocument(page)
    const canonical = assertCanonicalDocument(page)
    const band = assertSingleSectionBand(canonical.main)
    assertBandOpensMain(canonical.main, band)

    expect(textOf(band.eyebrow)).toBe("Erreur 404")
    expect(textOf(band.claim)).toBe("Page introuvable")
    expect(
      band.proof,
      "the existing sentence is the one proof line"
    ).not.toBeNull()
    expect(textOf(band.proof as HTMLElement)).toBe(
      "La page demandée n’existe pas ou n’est plus disponible."
    )
    expect(
      band.action,
      "the recovery links are navigation, not a band action"
    ).toBeNull()

    // The whole 404 body is still one section: the band opens it, and the
    // recovery nav it already had follows inside the same shell.
    const sections = canonical.main.querySelectorAll("section")
    expect(sections, "the 404 body is one section").toHaveLength(1)
    const nav = sections[0].querySelector(
      'nav[aria-label="Retour aux rubriques"]'
    )
    expect(nav, "the recovery links follow the band").not.toBeNull()
    expect(
      nav?.querySelectorAll('[data-slot="domain-row"]').length,
      "every published rubrique keeps its recovery row"
    ).toBe(scenario.navigation.length)
    // The band itself carries no link: recovery stays the one navigation.
    expect(band.element.querySelectorAll("a[href]")).toHaveLength(0)

    // #156: no illustration is added to the 404.
    expect(
      canonical.main.querySelectorAll(
        "img, picture, figure, video, iframe, canvas"
      ),
      "the 404 adds no illustration"
    ).toHaveLength(0)
  })

  it("keeps the band label and heading on the shared type tokens", async () => {
    const page = await fetchPage(UNKNOWN_ROUTE)
    const canonical = assertCanonicalDocument(page)
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")
    const band = assertSingleSectionBand(canonical.main)

    expect(
      elementDeclarations(css, band.eyebrow).get("font-size"),
      "the 404 label keeps the small label token"
    ).toBe("var(--text-label)")
    expect(
      elementDeclarations(css, band.claim).get("font-size"),
      "the claim uses the shared title token"
    ).toBe("var(--text-title)")
  })
})
