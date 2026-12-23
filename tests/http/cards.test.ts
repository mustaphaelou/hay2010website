import type { HTMLElement } from "node-html-parser"
import { describe, expect, it } from "vitest"

import {
  assertCanonicalDocument,
  fetchPage,
  fetchStylesheets,
  mediaBlockBodies,
  textOf,
  withoutEnvironmentBlocks,
} from "./helpers"
import { scenario } from "./scenarios"

/**
 * Image-led card system over HTTP — the sample Accueil section.
 *
 * The tests read the served markup and the served stylesheet, never component
 * source. They cover the new behaviour that has no other mechanical guard:
 * the carousel is a native horizontal scroll-snap rail with real controls,
 * arrows are desktop-only, dots are quiet touch-sized controls, the image
 * fills the rounded card under a legibility scrim, and motion is opted into
 * only for fine pointers and `prefers-reduced-motion: no-preference`.
 */

const HOMEPAGE = "/"

/** Full CDC titles of the five canonical domains (IA §Domaines d’activité). */
const DOMAIN_TITLES: Readonly<Record<string, string>> = {
  "eclairage-public": "Éclairage public",
  "installations-electriques": "Installations électriques",
  "infrastructures-reseaux-electriques":
    "Infrastructures et réseaux électriques",
  "energies-renouvelables": "Énergies renouvelables et solaire",
  "fourniture-equipements": "Fourniture d’équipements et de matériel",
}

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

function rulesFor(rules: readonly CssRule[], selector: string): CssRule[] {
  const wanted = selector.replace(/\s+/gu, "")
  return rules.filter((rule) => rule.selector.split(",").includes(wanted))
}

function declaration(body: string, property: string): string | null {
  const pattern = new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`, "u")
  return pattern.exec(body)?.[1]?.trim() ?? null
}

/**
 * One declaration after the bundler's equivalent rewrites: Lightning CSS
 * splits a selector into consecutive rules (colour-mix fallbacks) and writes
 * `.25rem` for `0.25rem`; tests compare the computed value, not that spelling.
 */
function declared(
  rules: readonly CssRule[],
  selector: string,
  property: string
): string | null {
  let value: string | null = null
  for (const rule of rulesFor(rules, selector)) {
    const found = declaration(rule.body, property)
    if (found !== null) value = found
  }
  return value === null ? null : normalizeNumber(value)
}

function normalizeNumber(value: string): string {
  return value
    .trim()
    .replace(
      /(^|[^\d])\.(\d)/gu,
      (_, prefix: string, digit: string) => `${prefix}0.${digit}`
    )
}

function compact(value: string): string {
  return value.replace(/\s+/gu, "")
}

function overflowAxes(
  rules: readonly CssRule[],
  selector: string
): { x: string | null; y: string | null } {
  const shorthand = declared(rules, selector, "overflow")
  if (shorthand !== null) {
    const parts = shorthand.split(/\s+/u)
    return { x: parts[0] ?? null, y: parts[1] ?? parts[0] ?? null }
  }
  return {
    x: declared(rules, selector, "overflow-x"),
    y: declared(rules, selector, "overflow-y"),
  }
}

async function servedHomepage(): Promise<{
  readonly main: HTMLElement
  readonly css: string
}> {
  const page = await fetchPage(HOMEPAGE)
  expect(page.status).toBe(200)
  const canonical = assertCanonicalDocument(page)
  const css = (await fetchStylesheets(page))
    .map((stylesheet) => stylesheet.text)
    .join("\n")
  return { main: canonical.main, css }
}

function domainSection(main: HTMLElement): HTMLElement {
  const section = main.querySelector(
    'section[aria-labelledby="accueil-domaines"]'
  )
  if (!section) throw new Error("missing the sample domaines card section")
  return section
}

describe(`image-led cards — native carousel controls (${scenario.name})`, () => {
  it("renders one region with wired arrows and dots for every published Domaine", async () => {
    const { main } = await servedHomepage()
    const section = domainSection(main)
    const count = scenario.publishedDomains.length
    const carousel = section.querySelector('[data-slot="card-carousel"]')
    expect(carousel).not.toBeNull()
    expect(carousel?.getAttribute("role")).toBe("region")
    expect(carousel?.getAttribute("aria-roledescription")).toBe("carrousel")
    expect(carousel?.getAttribute("aria-label")).toBe(
      "Domaines d’activité — cartes"
    )
    expect(carousel?.getAttribute("data-count")).toBe(String(count))

    const track = carousel?.querySelector('[data-slot="card-carousel-track"]')
    expect(track?.tagName).toBe("UL")
    expect(track?.getAttribute("tabindex")).toBe("0")
    expect(track?.id).toBeTruthy()
    expect(
      carousel?.querySelectorAll('[data-slot="card-carousel-slide"]')
    ).toHaveLength(count)

    const dots = [
      ...(carousel?.querySelectorAll('[data-slot="card-carousel-dot"]') ?? []),
    ]
    expect(dots).toHaveLength(count)
    dots.forEach((dot, index) => {
      expect(dot.tagName).toBe("BUTTON")
      expect(dot.getAttribute("type")).toBe("button")
      expect(dot.getAttribute("aria-controls")).toBe(track?.id)
      expect(dot.getAttribute("aria-label")).toBe(
        `Afficher ${DOMAIN_TITLES[scenario.publishedDomains[index]]}`
      )
      expect(dot.getAttribute("aria-current") ?? null).toBe(
        index === 0 ? "true" : null
      )
      expect(dot.querySelector("span")?.getAttribute("aria-hidden")).toBe(
        "true"
      )
    })

    const prev = carousel?.querySelector('[data-slot="card-carousel-prev"]')
    const next = carousel?.querySelector('[data-slot="card-carousel-next"]')
    if (count > 1) {
      expect(prev?.tagName).toBe("BUTTON")
      expect(next?.tagName).toBe("BUTTON")
      expect(prev?.getAttribute("type")).toBe("button")
      expect(next?.getAttribute("type")).toBe("button")
      expect(prev?.getAttribute("aria-controls")).toBe(track?.id)
      expect(next?.getAttribute("aria-controls")).toBe(track?.id)
      expect(prev?.getAttribute("aria-label")).toBe(
        "Élément précédent : Domaines d’activité"
      )
      expect(next?.getAttribute("aria-label")).toBe(
        "Élément suivant : Domaines d’activité"
      )
      expect(prev?.hasAttribute("disabled")).toBe(true)
      expect(next?.hasAttribute("disabled")).toBe(false)
      expect(
        prev?.querySelector('svg[aria-hidden="true"]'),
        "arrows hold decorative vector icons only"
      ).not.toBeNull()
      expect(
        next?.querySelector('svg[aria-hidden="true"]'),
        "arrows hold decorative vector icons only"
      ).not.toBeNull()
    } else {
      expect(prev).toBeNull()
      expect(next).toBeNull()
    }

    // No autoplay, cloned slides or hidden duplicates: the rail is the content.
    expect(
      section.querySelectorAll('[data-slot="card-carousel-slide"]')
    ).toHaveLength(count)
    expect(
      carousel?.querySelectorAll("[data-autoplay], [aria-live]")
    ).toHaveLength(0)
  })

  it("uses the original HAY2010 art and copy, never an external image or clone", async () => {
    const { main } = await servedHomepage()
    const section = domainSection(main)
    const cards = [...section.querySelectorAll('[data-slot="feature-card"]')]
    expect(cards).toHaveLength(scenario.publishedDomains.length)

    for (const card of cards) {
      const media = card.querySelector('[data-slot="feature-card-media"]')
      expect(media?.querySelectorAll("svg[aria-hidden='true']")).toHaveLength(1)
      expect(
        media?.querySelectorAll("img, picture, video, iframe")
      ).toHaveLength(0)
      expect(card.querySelectorAll("[src], [srcset]")).toHaveLength(0)
    }
    expect(textOf(section)).not.toMatch(/tesla|universal sans|digitalassets/iu)
    expect(textOf(section)).not.toMatch(
      /placeholder|lorem ipsum|visuel provisoire/iu
    )
    expect(textOf(section)).not.toMatch(/https?:\/\//iu)
  })
})

describe(`image-led cards — card anatomy CSS (${scenario.name})`, () => {
  it("fills a softly rounded card with art, scrim and overlay copy, without chrome", async () => {
    const { css } = await servedHomepage()
    const base = withoutEnvironmentBlocks(css)
    const rules = cssRules(base)
    expect(rulesFor(rules, ".feature-card").length).toBeGreaterThan(0)
    expect(declared(rules, ".feature-card", "border-radius")).toBe(
      "var(--radius-card)"
    )
    expect(declared(rules, ".feature-card", "overflow")).toBe("clip")
    expect(declared(rules, ".feature-card", "min-block-size")).toBe("30rem")
    expect(declared(rules, ".feature-card", "border")).toBeNull()
    expect(declared(rules, ".feature-card", "box-shadow")).toBeNull()
    expect(css).toMatch(/--radius-card\s*:\s*1rem/u)
    expect(css).toMatch(/--radius-control\s*:\s*0?\.25rem/u)

    expect(declared(rules, ".feature-card__media", "position")).toBe("absolute")
    expect(declared(rules, ".feature-card__media", "inset")).toBe("0")
    expect(declared(rules, ".feature-card__media", "z-index")).toBe("0")

    expect(declared(rules, ".feature-card__scrim", "position")).toBe("absolute")
    expect(declared(rules, ".feature-card__scrim", "pointer-events")).toBe(
      "none"
    )
    expect(
      declared(rules, ".feature-card__scrim", "background-image")
    ).toContain("gradient")

    expect(declared(rules, ".feature-card__content", "position")).toBe(
      "relative"
    )
    expect(declared(rules, ".feature-card__content", "z-index")).toBe("2")

    // Desktop cards keep 16:9 as a *minimum* height, in container-query
    // units of the carousel: a fixed aspect-ratio clipped copy at 200 % text.
    // The carousel is the inline-size container that makes `cqi` resolve.
    expect(declared(rules, ".feature-carousel", "container-type")).toBe(
      "inline-size"
    )
    const desktop = mediaBlockBodies(css, /min-width:\s*64rem/u).join("\n")
    const desktopRules = cssRules(desktop)
    expect(
      compact(declared(desktopRules, ".feature-card", "aspect-ratio") ?? "")
    ).toBe("auto")
    expect(declared(desktopRules, ".feature-card", "min-block-size")).toBe(
      "56.25cqi"
    )

    // Every card rule avoids border/shadow chrome.
    for (const rule of cssRules(base).filter((candidate) =>
      candidate.selector.includes("feature-card")
    )) {
      expect(declaration(rule.body, "box-shadow"), rule.selector).toBeNull()
      expect(declaration(rule.body, "border"), rule.selector).toBeNull()
    }
  })

  it("serves a native scroll-snap rail with one full desktop card", async () => {
    const { css } = await servedHomepage()
    const base = cssRules(withoutEnvironmentBlocks(css))

    expect(declared(base, ".feature-carousel__viewport", "position")).toBe(
      "relative"
    )
    expect(
      declared(base, ".feature-carousel__viewport", "margin-inline")
    ).toContain("var(--spacing-gutter)")

    const overflow = overflowAxes(base, ".feature-carousel__track")
    expect(overflow.x).toBe("auto")
    expect(overflow.y).toBe("hidden")
    expect(declared(base, ".feature-carousel__track", "display")).toBe("flex")
    expect(declared(base, ".feature-carousel__track", "scroll-snap-type")).toBe(
      "x mandatory"
    )
    expect(
      declared(base, ".feature-carousel__track", "scroll-padding-inline")
    ).toBe("var(--spacing-gutter)")
    expect(
      declared(base, ".feature-carousel__track", "overscroll-behavior-x")
    ).toBe("contain")
    expect(declared(base, ".feature-carousel__track", "scrollbar-width")).toBe(
      "none"
    )
    expect(declared(base, ".feature-carousel__track", "list-style")).toBe(
      "none"
    )

    expect(declared(base, ".feature-carousel__slide", "display")).toBe("flex")
    expect(
      declared(base, ".feature-carousel__slide", "scroll-snap-align")
    ).toBe("start")
    expect(declared(base, ".feature-carousel__slide", "scroll-snap-stop")).toBe(
      "always"
    )
    expect(
      (declared(base, ".feature-carousel__slide", "flex") ?? "").split(/\s+/u)
    ).toEqual(["0", "0", "95%"])

    const tablet = cssRules(
      mediaBlockBodies(css, /min-width:\s*40rem/u).join("\n")
    )
    expect(declared(tablet, ".feature-carousel__slide", "flex-basis")).toBe(
      "80%"
    )

    const desktop = cssRules(
      mediaBlockBodies(css, /min-width:\s*64rem/u).join("\n")
    )
    expect(
      declared(desktop, ".feature-carousel__viewport", "margin-inline")
    ).toBe("0")
    expect(
      declared(desktop, ".feature-carousel__track", "padding-inline")
    ).toBe("0")
    expect(declared(desktop, ".feature-carousel__slide", "flex-basis")).toBe(
      "100%"
    )
  })

  it("hides arrows on phones, shows 44 px arrows from 48rem, and keeps 44 px-high dots everywhere", async () => {
    const { css } = await servedHomepage()
    const base = cssRules(withoutEnvironmentBlocks(css))
    expect(declared(base, ".feature-carousel__arrow", "display")).toBe("none")
    expect(declared(base, ".feature-carousel__arrow", "block-size")).toBe(
      "2.75rem"
    )
    expect(declared(base, ".feature-carousel__arrow", "inline-size")).toBe(
      "2.75rem"
    )
    expect(declared(base, ".feature-carousel__arrow", "cursor")).toBe("pointer")
    expect(declared(base, ".feature-carousel__arrow", "translate")).toBe(
      "0 -50%"
    )

    const fromTablet = cssRules(
      mediaBlockBodies(css, /min-width:\s*48rem/u).join("\n")
    )
    expect(declared(fromTablet, ".feature-carousel__arrow", "display")).toBe(
      "inline-flex"
    )

    expect(declared(base, ".feature-carousel__dot", "display")).toBe(
      "inline-flex"
    )
    expect(declared(base, ".feature-carousel__dot", "block-size")).toBe(
      "2.75rem"
    )

    expect(declared(base, ".feature-carousel__dot>span", "inline-size")).toBe(
      "0.5rem"
    )
    expect(declared(base, ".feature-carousel__dot>span", "block-size")).toBe(
      "0.5rem"
    )
    expect(css).toMatch(
      /\.feature-carousel__dot\[aria-current=["']?true["']?\]\s*>\s*span\s*\{[^}]*background-color:\s*var\(--color-ink\)/u
    )
  })

  it("opts hover and smooth scrolling into fine pointers and no-preference only", async () => {
    const { css } = await servedHomepage()

    const finePointer = mediaBlockBodies(
      css,
      /\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)/u
    ).join("\n")
    expect(finePointer).toMatch(
      /\.feature-card:hover\s+\.feature-card__media\s*\{[^}]*transform:\s*scale\(1\.025\)/u
    )
    expect(finePointer).toMatch(
      /\.feature-carousel__arrow:hover:not\(:disabled\)\s*\{[^}]*background-color:\s*var\(--color-paper\)/u
    )
    expect(finePointer).toMatch(
      /\.feature-carousel__dot:hover\s*>\s*span\s*\{[^}]*background-color:/u
    )

    const noPreference = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*no-preference\)/u
    ).join("\n")
    expect(noPreference).toMatch(
      /\.feature-carousel__track\s*\{[^}]*scroll-behavior:\s*smooth/u
    )
    expect(noPreference).toMatch(
      /\.feature-card__media\s*\{[^}]*transition:\s*transform\s+(?:600ms|\.6s|0\.6s)\s+var\(--ease-out\)/u
    )
    expect(noPreference).toMatch(
      /\.feature-carousel__dot\[aria-current=["']?true["']?\]\s*>\s*span\s*\{[^}]*transform:\s*scale\(1\.18\)/u
    )
    expect(noPreference).toMatch(
      /\.feature-carousel__arrow:active:not\(:disabled\)\s*\{[^}]*scale:\s*(?:0?\.94)/u
    )
    expect(noPreference).toMatch(
      /\.feature-carousel__dot\s*>\s*span\s*\{[^}]*transition:[^}]*background-color[^}]*transform/u
    )

    const reduce = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*reduce\)/u
    ).join("\n")
    expect(reduce).toMatch(
      /\.feature-card:hover\s+\.feature-card__media\s*\{[^}]*transform:\s*none/u
    )
    expect(reduce).not.toContain("scroll-behavior: smooth")
    expect(reduce).not.toMatch(
      /feature-carousel__track\s*\{[^}]*scroll-behavior:\s*smooth/u
    )

    // Named transitions only: no `transition: all` on the card or carousel.
    for (const rule of cssRules(withoutEnvironmentBlocks(css)).filter(
      (candidate) => candidate.selector.includes("feature-")
    )) {
      expect(declaration(rule.body, "transition"), rule.selector).not.toBe(
        "all"
      )
    }
  })
})
