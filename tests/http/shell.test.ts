import { describe, expect, it } from "vitest"

import {
  assertCanonicalDocument,
  containerBlocks,
  elementStateDeclarations,
  fetchPage,
  fetchStylesheets,
  fetchText,
  findAnalyticsSignals,
  findConsentBanners,
  findTrackingCookies,
  fontPreloadUrls,
  isFrench,
  mediaBlockBodies,
  mediaBlocks,
  resolveLengthPx,
  textOf,
  withoutEnvironmentBlocks,
} from "./helpers"
import { scenario, UNKNOWN_ROUTE } from "./scenarios"
import { mobileDrawer } from "./surfaces"

/** Assert a regex against a large served artifact without dumping it on failure. */
function expectMatch(haystack: string, pattern: RegExp, description: string) {
  expect(pattern.test(haystack), `${description} (missing ${pattern})`).toBe(
    true
  )
}

/**
 * The shell suite (#20, extended by #21).
 *
 * It runs for every fixture scenario, so the nav/footer assertions follow the
 * published set of that scenario (5 items at P1, 4 with a closed P1 rubrique,
 * 7/8 at P2/P3) instead of a hardcoded launch list.
 */
describe(`root shell over HTTP (${scenario.name})`, () => {
  it("serves / as an HTML document", async () => {
    const page = await fetchPage("/")
    expect(page.status).toBe(200)
    expect(page.headers.get("content-type") ?? "").toMatch(/text\/html/)
    expect(page.html.trimStart()).toMatch(/^<!DOCTYPE html>/i)
  })

  it("declares French as the document language", async () => {
    const page = await fetchPage("/")
    const canonical = assertCanonicalDocument(page)
    expect(canonical.html.getAttribute("lang")).toBe("fr")
  })

  it("renders one banner, one main and one contentinfo around the homepage", async () => {
    const page = await fetchPage("/")
    const canonical = assertCanonicalDocument(page)
    // The shell keeps a single banner/contentinfo pair; the homepage trame
    // (#23) lives under the one main landmark and carries the page h1.
    expect(
      textOf(canonical.main).length,
      "the homepage must render its trame, not an empty shell"
    ).toBeGreaterThan(0)
    expect(canonical.main.querySelectorAll("h1")).toHaveLength(1)
  })

  it("opens with a skip link targeting the main landmark", async () => {
    const page = await fetchPage("/")
    const canonical = assertCanonicalDocument(page)
    expect(canonical.main.getAttribute("id")).toBe("contenu")
    expect(canonical.main.getAttribute("tabindex")).toBe("-1")
    expect(canonical.skipLink.getAttribute("href")).toBe("#contenu")
    expect(textOf(canonical.skipLink)).toBe("Aller au contenu")
  })

  it("titles and describes the page in French for HAY2010", async () => {
    const page = await fetchPage("/")
    const { title, description } = assertCanonicalDocument(page)

    expect(title).toContain("HAY2010")
    expect(title.length).toBeLessThanOrEqual(65)
    expect(isFrench(title), `title is not French: ${title}`).toBe(true)

    expect(description.length).toBeGreaterThanOrEqual(100)
    expect(description.length).toBeLessThanOrEqual(170)
    expect(
      isFrench(description),
      `description is not French: ${description}`
    ).toBe(true)
    expect(description).toMatch(/éclairage public/i)
  })

  it("renders the HAY2010 badge in the header, linking home", async () => {
    const page = await fetchPage("/")
    const { header } = assertCanonicalDocument(page)
    const badges = header.querySelectorAll('img[alt="HAY2010"]')
    expect(badges.length).toBeGreaterThan(0)
    const logoLink = badges[0].closest("a")
    expect(logoLink?.getAttribute("href")).toBe("/")
  })

  it("renders the published rubriques in the header, in CDC order", async () => {
    const page = await fetchPage("/")
    const { header } = assertCanonicalDocument(page)
    const nav = header.querySelector('nav[aria-label="Navigation principale"]')
    expect(nav, "the header must render the desktop navigation").not.toBeNull()
    if (!nav) return

    const links = nav.querySelectorAll("a[href]").map((anchor) => ({
      label: textOf(anchor),
      href: anchor.getAttribute("href") ?? "",
    }))
    expect(links).toEqual(
      scenario.navigation.map((item) => ({
        label: item.label,
        href: item.href,
      }))
    )
  })

  it("lists the footer links from the same published set", async () => {
    const page = await fetchPage("/")
    const { footer } = assertCanonicalDocument(page)
    const hrefs = footer
      .querySelectorAll("a[href]")
      .map((anchor) => anchor.getAttribute("href") ?? "")
      .filter((href) => href.startsWith("/"))
    expect(hrefs).toEqual(
      [...scenario.navigation, ...scenario.utilities].map((item) => item.href)
    )
  })

  it("renders the footer identity, mailbox and legal line", async () => {
    const page = await fetchPage("/")
    const { footer } = assertCanonicalDocument(page)
    const footerText = textOf(footer)

    expect(
      footer.querySelectorAll('img[alt="HAY2010"]').length
    ).toBeGreaterThan(0)
    expect(footerText).toContain("Local N° 21")
    expect(footerText).toContain("Hay El Manzeh")
    expect(footerText).toContain("Hay Er-Riad")
    expect(footerText).toContain("Rabat — Maroc")

    const mailtos = footer.querySelectorAll('a[href^="mailto:"]')
    expect(mailtos).toHaveLength(1)
    expect(mailtos[0].getAttribute("href")).toBe("mailto:contact@hay2010.ma")
    expect(textOf(mailtos[0])).toBe("contact@hay2010.ma")

    expect(footerText).toContain(
      "© 2026 SOCIETE HAY 2010 — Tous droits réservés"
    )
  })

  it("keeps gated channels out of the footer", async () => {
    const page = await fetchPage("/")
    const { footer } = assertCanonicalDocument(page)
    const footerText = textOf(footer)
    const hrefs = footer
      .querySelectorAll("a[href]")
      .map((anchor) => anchor.getAttribute("href") ?? "")

    expect(hrefs.filter((href) => href.startsWith("tel:"))).toEqual([])
    expect(
      hrefs.filter((href) =>
        /facebook|linkedin|instagram|twitter|x\.com|youtube|tiktok/i.test(href)
      )
    ).toEqual([])
    expect(footerText).not.toMatch(/\+212|\btéléphone\b|\btél\./i)
    expect(footerText).not.toMatch(/newsletter|s’abonner|s'abonner/i)
    expect(footerText).not.toMatch(/recrutement@/i)
  })

  it("only links to the declared published routes or contact channels", async () => {
    const page = await fetchPage("/")
    const allowed = new Set([
      ...scenario.navigation.map((item) => item.href),
      ...scenario.utilities.map((item) => item.href),
      // The homepage domain blocks link the published domain children (#23).
      ...scenario.publishedDomains.map((slug) => `/domaines-activite/${slug}`),
      // #156/#157 state B: the homepage tile grid links its published fiches.
      ...scenario.openRoutes.filter((route) =>
        route.startsWith("/realisations/")
      ),
      // ADR-0014 / #227: declared outbound Carte de présence links.
      "https://www.openstreetmap.org/copyright",
      "https://www.openstreetmap.org/directions?to=33.955946%2C-6.87263#map=16/33.955946/-6.87263",
    ])
    const hrefs = page.document
      .querySelectorAll("a[href]")
      .map((anchor) => anchor.getAttribute("href") ?? "")
    const undeclared = [...new Set(hrefs)].filter(
      (href) =>
        !allowed.has(href) &&
        !href.startsWith("#") &&
        !href.startsWith("mailto:")
    )
    expect(undeclared).toEqual([])
  })

  it("only links to published routes, never to a closed gate", async () => {
    const page = await fetchPage("/")
    const gated = new Set(scenario.gatedRoutes)
    const gatedHrefs = page.document
      .querySelectorAll("a[href]")
      .map((anchor) => anchor.getAttribute("href") ?? "")
      .filter((href) => gated.has(href))
    expect(gatedHrefs).toEqual([])
  })

  it("removes the framework template demo content", async () => {
    const page = await fetchPage("/")
    const { body } = assertCanonicalDocument(page)
    expect(textOf(body)).not.toMatch(
      /Project ready|You may now add components|toggle dark mode/i
    )
  })

  it("ships light theme only, without the template theme provider", async () => {
    const page = await fetchPage("/")
    const { html } = assertCanonicalDocument(page)
    expect(html.getAttribute("class") ?? "").not.toMatch(/(^|\s)dark(\s|$)/)
    expect(page.html).not.toContain("next-themes")
  })
})

describe("privacy surface over HTTP", () => {
  it("renders no form element", async () => {
    const page = await fetchPage("/")
    for (const selector of ["form", "input", "textarea", "select"]) {
      expect(
        page.document.querySelectorAll(selector),
        `unexpected <${selector}>`
      ).toHaveLength(0)
    }
  })

  it("loads no analytics script", async () => {
    const page = await fetchPage("/")
    expect(findAnalyticsSignals(page)).toEqual([])
  })

  it("shows no cookie-consent banner and sets no tracking cookie", async () => {
    const page = await fetchPage("/")
    expect(findConsentBanners(page)).toEqual([])
    expect(findTrackingCookies(page.headers)).toEqual([])
  })
})

describe("brand and accessibility styling", () => {
  it("serves the ADR-0009 Tesla-like palette and semantic mapping", async () => {
    const page = await fetchPage("/")
    const stylesheets = await fetchStylesheets(page)
    const css = stylesheets.map((stylesheet) => stylesheet.text).join("\n")

    // ADR-0009 §1: white / light grey / near-black plus one electric blue.
    expectMatch(
      css,
      /--color-surface:\s*#(?:ffffff|fff)\b/i,
      "served stylesheet must carry the white surface token"
    )
    expectMatch(
      css,
      /--color-paper:\s*#f4f4f4/i,
      "served stylesheet must carry the light-grey panel token"
    )
    expectMatch(
      css,
      /--color-ink:\s*#171a20/i,
      "served stylesheet must carry the near-black ink token"
    )
    expectMatch(
      css,
      /--color-electric:\s*#3e6ae1/i,
      "served stylesheet must carry the electric accent token"
    )
    expectMatch(
      css,
      /--color-electric-hover:\s*#3457b1/i,
      "served stylesheet must carry the electric hover token"
    )
    expectMatch(
      css,
      /--color-line:\s*#e2e3e3/i,
      "served stylesheet must carry the quiet hairline token"
    )

    // The old navy/orange/copper UI tokens are retired; the badge artwork
    // keeps its own colours.
    for (const retired of [
      "--color-navy",
      "--color-orange",
      "--color-copper",
      "--color-badge-blue",
    ]) {
      expect(css, `${retired} must not be served as a UI token`).not.toContain(
        retired
      )
    }

    expectMatch(
      css,
      /--background:\s*var\(--color-surface\)/i,
      "background must map to the white surface"
    )
    expectMatch(
      css,
      /--foreground:\s*var\(--color-ink\)/i,
      "foreground must map to ink"
    )
    expectMatch(
      css,
      /--border:\s*var\(--color-line\)/i,
      "border must map to line"
    )
    expectMatch(
      css,
      /--ring:\s*var\(--color-electric\)/i,
      "focus ring must map to the electric accent"
    )
    expectMatch(
      css,
      /--radius:\s*0?\.25rem/i,
      "the shared radius is 4 px, not a pill scale"
    )
  })

  it("self-hosts the Inter typeface", async () => {
    const page = await fetchPage("/")
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")

    const preloads = fontPreloadUrls(page)
    expect(
      preloads.length,
      "expected the Inter font files to be preloaded"
    ).toBeGreaterThan(0)
    for (const preload of preloads) {
      const font = await fetchText(preload)
      expect(font.status, `font ${preload} must be served`).toBe(200)
      expect(font.text.length).toBeGreaterThan(0)
    }
    expectMatch(
      `${page.html}\n${css}`,
      /Inter/,
      "the document must load Inter"
    )
    expectMatch(
      css,
      /font-family:\s*["']?Inter/i,
      "the stylesheet must embed the Inter face"
    )
    expect(css, "Poppins is retired from the web trame").not.toMatch(
      /font-family:\s*["']?Poppins/i
    )
  })

  it("exposes a visible global focus ring and reduced-motion protection", async () => {
    const page = await fetchPage("/")
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")

    expectMatch(
      css,
      /:focus-visible/,
      "served stylesheet must style keyboard focus"
    )
    expectMatch(css, /outline:\s*2px/, "focus ring must be 2px")
    expectMatch(
      css,
      /outline-offset:\s*2px/,
      "focus ring must be offset by 2px"
    )
    expectMatch(
      css,
      /prefers-reduced-motion:\s*reduce/,
      "motion must respect reduced-motion"
    )
  })

  it("keeps button motion named, 150 ms, capability-gated and reduced-motion safe", async () => {
    const page = await fetchPage("/")
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")

    // One blanket `transition-property: all` repaints every property and can
    // never be reasoned about (good-css `motion`); the button names its list.
    expect(css, "no transition may name `all`").not.toMatch(
      /transition-property:\s*all\b/i
    )

    // Hover is a pointer capability, not a viewport size (#57/F4): every hover
    // query pairs `(hover: hover)` with `(pointer: fine)`, so a tap cannot leave
    // a state stuck.
    const hoverBlocks = mediaBlocks(css).filter((block) =>
      /\(hover:/.test(block.condition)
    )
    expect(
      hoverBlocks.length,
      "the stylesheet must gate its hover states"
    ).toBeGreaterThan(0)
    for (const block of hoverBlocks) {
      expect(
        block.condition,
        `hover query without a fine pointer: @media ${block.condition}`
      ).toMatch(/\(pointer:\s*fine\)/)
    }

    // The pill responds within the 150 ms press budget, on the brand curve.
    expect(css, "the pill transition must run in 150 ms").toMatch(
      /[;{]transition-duration:\s*\.15s/
    )
    expect(css, "the brand ease-out curve is its timing function").toMatch(
      /--ease-out:\s*cubic-bezier\(\.?0?\.23,\s*1,\s*\.?0?\.32,\s*1\)/
    )

    // A trailing vector arrow gets its own 2 px forward nudge on a fine pointer
    // — at 150 ms on the same curve ...
    const fineHover = mediaBlockBodies(
      css,
      /\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)/
    ).join("\n")
    expect(
      fineHover,
      "trailing button arrows must nudge 2 px on fine-pointer hover"
    ).toMatch(
      /\[data-slot=["']?button["']?\]:hover\s+\[data-icon=["']?inline-end["']?\]\s*\{[^}]*transform:\s*(?:translateX|translate)\(2px\)/
    )
    const motionSafe = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*no-preference\)/
    ).join("\n")
    expect(
      motionSafe,
      "the arrow nudge is its own 150 ms brand ease-out transform transition"
    ).toMatch(
      /\[data-slot=["']?button["']?\][^{]*\[data-icon=["']?inline-end["']?\]\s*\{[^}]*transition:\s*transform\s+\.15s\s+var\(--ease-out\)/
    )

    // ... and stays put for visitors who ask for reduced motion.
    const reduced = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*reduce\)/
    ).join("\n")
    expect(
      reduced,
      "the arrow nudge must be stationary under reduced motion"
    ).toMatch(
      /\[data-slot=["']?button["']?\]:hover\s+\[data-icon=["']?inline-end["']?\]\s*\{[^}]*transform:\s*none/
    )
  })
})

/**
 * Shared chrome interactions (#59).
 *
 * These are compiled-CSS contracts, not class-name lists: the skip link's
 * positioning strategy is read from the rule that the served element opts into
 * with `data-skip-link`, and the interaction guards are read from the media
 * queries Tailwind emits around the hover and press utilities.
 */
describe("shared chrome interaction styling", () => {
  it("keeps the skip link a fixed first tab stop above the sticky header", async () => {
    const page = await fetchPage("/")
    // `assertCanonicalDocument` fails if the skip link is not the first
    // focusable element of the document.
    const canonical = assertCanonicalDocument(page)
    const skipLink = canonical.skipLink

    expect(
      skipLink.getAttribute("data-skip-link"),
      "the skip link must carry the position hook"
    ).not.toBeNull()

    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")

    // The hidden state is clipped, never removed from flow: the link is
    // `position: fixed` from the start, so revealing it on Tab cannot push the
    // sticky header or <main> down (the #59 layout-shift defect).
    const hidden = css.match(/\[data-skip-link\]\s*\{[^}]*\}/)?.[0] ?? ""
    expect(hidden, "the skip link must have a base rule").not.toBe("")
    expectMatch(
      hidden,
      /position:\s*fixed/,
      "the skip link must stay out of flow"
    )
    expect(hidden, "a hidden skip link must still be focusable").not.toMatch(
      /display:\s*none/
    )
    expect(hidden, "a hidden skip link must stay in the a11y tree").not.toMatch(
      /visibility:\s*hidden/
    )

    // The sticky header paints at z-index 40; the pill must sit above it.
    const zIndex = Number(hidden.match(/z-index:\s*(-?\d+)/)?.[1] ?? NaN)
    expect(
      Number.isFinite(zIndex) && zIndex > 40,
      `the skip link must paint above the header, got z-index ${zIndex}`
    ).toBe(true)

    const focus =
      css.match(/\[data-skip-link\]:focus-visible\s*\{[^}]*\}/)?.[0] ?? ""
    expect(
      focus,
      "the skip link must reveal itself on keyboard focus"
    ).not.toBe("")
    expectMatch(focus, /clip-path:\s*none/, "focus must un-clip the skip link")
  })

  it("gates hover on a fine pointer and press motion on the motion preference", async () => {
    const page = await fetchPage("/")
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")

    expectMatch(
      css,
      /@media\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)/,
      "hover must be reserved for a fine pointer"
    )
    const motionBlocks = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*no-preference\)/
    )
    expect(
      motionBlocks.some((block) => /\bscale:\s*0?\.97\b/.test(block)),
      "press scale must live inside a no-preference query"
    ).toBe(true)
    expect(css, "transitions must name their properties").not.toMatch(
      /transition-property:\s*all/
    )
  })
})

/**
 * Mobile drawer (#60) over HTTP.
 *
 * The drawer stays the native modal `<dialog>` from #21/F10: closed by default,
 * opened with `showModal()`, locked by CSS and dismissed by Escape with focus
 * returned to the trigger. #60 only adds progressive motion, so the contract is
 * asserted where it is observable — the served markup and the compiled CSS —
 * never through class-name lists.
 */
describe(`mobile drawer motion and touch ergonomics (${scenario.name})`, () => {
  it("keeps the served drawer a closed native dialog with the published links", async () => {
    const page = await fetchPage("/")
    const drawer = mobileDrawer(page)

    expect(drawer.tagName.toLowerCase()).toBe("dialog")
    expect(drawer.getAttribute("open")).toBeFalsy()
    expect(drawer.getAttribute("aria-label")).toBe("Menu")

    // Same link set as the row plus the drawer-only logo, utilities and contact
    // channel: no gated route, no duplicate, no added navigation.
    const hrefs = drawer
      .querySelectorAll("a[href]")
      .map((anchor) => anchor.getAttribute("href"))
    expect(hrefs).toEqual([
      "/",
      ...scenario.navigation.map((item) => item.href),
      ...scenario.utilities.map((item) => item.href),
      "mailto:contact@hay2010.ma",
    ])

    const utilityHrefs = drawer
      .querySelectorAll('nav[aria-label="Informations"] a[href]')
      .map((anchor) => anchor.getAttribute("href"))
    expect(utilityHrefs).toEqual(scenario.utilities.map((item) => item.href))

    expect(
      drawer.querySelectorAll('button[aria-label="Fermer le menu"]'),
      "the drawer keeps one explicit close button"
    ).toHaveLength(1)
  })

  it("serves guarded native entry/exit transitions for the drawer", async () => {
    const page = await fetchPage("/")
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")
    const motion = mediaBlockBodies(
      css,
      /prefers-reduced-motion:\s*no-preference/
    ).join("\n")

    expect(
      motion,
      "drawer motion must live inside prefers-reduced-motion: no-preference"
    ).toContain("dialog.site-drawer")
    expect(
      motion,
      "the entry state must be declared with @starting-style"
    ).toContain("@starting-style")
    expectMatch(
      motion,
      /dialog\.site-drawer\{[^}]*transition-behavior:\s*allow-discrete/,
      "display/overlay must flip discretely at the end of the transition"
    )
    for (const property of ["display", "overlay", "opacity", "translate"]) {
      expectMatch(
        motion,
        new RegExp(`transition-property:[^;]*\\b${property}\\b`),
        `the drawer must transition ${property}`
      )
    }

    // 240 ms on the way in (the [open] destination state) and 160 ms back out
    // (the closed base state) — never longer than the drawer budget.
    expectMatch(
      motion,
      /dialog\.site-drawer\[open\]\{[^}]*transition-duration:\s*(?:240ms|\.24s)/,
      "opening must take 240 ms"
    )
    expectMatch(
      motion,
      /dialog\.site-drawer\{[^}]*transition-duration:\s*(?:160ms|\.16s)/,
      "closing must take 160 ms"
    )
    expectMatch(
      motion,
      /dialog\.site-drawer\{[^}]*translate:\s*0\s+12px/,
      "the surface must rise from a subtle 12 px offset"
    )
    expect(motion, "the drawer must never scale in from zero").not.toMatch(
      /scale\(\s*0\s*\)/
    )

    // Link entrances cascade in 35 ms steps and stay non-blocking. The
    // minifier hoists `@keyframes` to the top level; only its *use* must be
    // inside the motion query, so the reduce path never runs it.
    expectMatch(
      css,
      /@keyframes\s+site-drawer-link-in/,
      "the rubrique links must have their own entrance animation"
    )
    expectMatch(
      motion,
      /animation:\s*site-drawer-link-in/,
      "the rubrique entrance animation must only exist under no-preference"
    )
    expectMatch(
      motion,
      /animation-delay:\s*35ms/,
      "the second link must start 35 ms after the first"
    )
    expectMatch(
      motion,
      /animation-delay:\s*70ms/,
      "the third link must start 70 ms after the first"
    )

    // Hover is a fine-pointer capability, not a viewport size.
    const hover = mediaBlockBodies(
      css,
      /hover:\s*hover\)\s*and\s*\(pointer:\s*fine/
    ).join("\n")
    expectMatch(
      hover,
      /dialog\.site-drawer[^{}]*:hover/,
      "drawer hover feedback must require a fine pointer"
    )
  })

  it("switches drawer motion and stagger off under reduce", async () => {
    const page = await fetchPage("/")
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")
    const reduce = mediaBlockBodies(
      css,
      /prefers-reduced-motion:\s*reduce/
    ).join("\n")

    expectMatch(
      reduce,
      /dialog\.site-drawer[^{}]*\{[^{}]*transition:\s*none/,
      "the reduced path must open and close instantly, with no transition left"
    )
    expectMatch(
      reduce,
      /dialog\.site-drawer[^{}]*\{[^{}]*animation:\s*none/,
      "the reduced path must carry an explicit animation: none"
    )
    expectMatch(
      reduce,
      /dialog\.site-drawer[^{}]*nav\[[^{}]*\{[^{}]*animation:\s*none/,
      "the rubrique stagger must be disabled under reduce"
    )
  })

  it("keeps the 44 px utility targets and the safe-area padding", async () => {
    const page = await fetchPage("/")
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")

    expectMatch(
      css,
      /dialog\.site-drawer[^{}]*\[aria-label=Informations\][^{}]*\{[^{}]*min-block-size:\s*(?:2\.75rem|44px)/,
      "drawer utility links must keep a 44 px minimum block size"
    )
    const safeAreaPadding = {
      top: "padding-block-start",
      bottom: "padding-block-end",
      left: "padding-inline-start",
      right: "padding-inline-end",
    } as const
    for (const [inset, property] of Object.entries(safeAreaPadding)) {
      expectMatch(
        css,
        new RegExp(
          `${property}:\\s*max\\(1\\.25rem,\\s*env\\(safe-area-inset-${inset}\\)\\)`
        ),
        `the drawer must pad ${property} for the ${inset} safe-area inset`
      )
    }

    // The scroll lock stays CSS-only and keeps the page width stable.
    expectMatch(
      css,
      /html:has\(dialog:modal\)\{[^{}]*overflow:\s*hidden/,
      "the modal must lock scrolling by CSS"
    )
    expectMatch(
      css,
      /scrollbar-gutter:\s*stable/,
      "the page must reserve the scrollbar while the drawer locks scroll"
    )
  })

  it("keeps the mobile drawer mailto target inline-flex at least 44 px tall (#222)", async () => {
    const page = await fetchPage("/")
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")
    const restCss = withoutEnvironmentBlocks(css)

    const mailtos = mobileDrawer(page).querySelectorAll('a[href^="mailto:"]')
    expect(mailtos).toHaveLength(1)

    const declarations = elementStateDeclarations(restCss, mailtos[0], "")
    expect(
      declarations.get("display"),
      "drawer mailto link must be inline-flex so its minimum block size applies"
    ).toBe("inline-flex")
    expect(
      resolveLengthPx(css, declarations.get("min-height"), declarations),
      "drawer mailto link must be at least 44 px (2.75rem) tall at rest"
    ).toBeGreaterThanOrEqual(44)
  })

  it("keeps the footer mailto and navigation links at least 44 px tall across viewports (#222)", async () => {
    const page = await fetchPage("/")
    const { footer } = assertCanonicalDocument(page)
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")
    const restCss = withoutEnvironmentBlocks(css)
    const allMediaBlocks = mediaBlocks(css)

    const mailtos = footer.querySelectorAll('a[href^="mailto:"]')
    expect(mailtos).toHaveLength(1)

    const footerNav = footer.querySelector('nav[aria-label="Pied de page"]')
    expect(footerNav, "footer must render its navigation").not.toBeNull()
    const navDeclarations = elementStateDeclarations(restCss, footerNav!, "")
    expect(
      resolveLengthPx(css, navDeclarations.get("row-gap"), navDeclarations),
      "footer nav must keep row-gap at 0"
    ).toBe(0)

    const navLinks = footerNav!.querySelectorAll("a")
    expect(navLinks.length).toBeGreaterThan(0)

    for (const link of [...mailtos, ...navLinks]) {
      const restDeclarations = elementStateDeclarations(restCss, link, "")
      expect(
        resolveLengthPx(
          css,
          restDeclarations.get("min-height"),
          restDeclarations
        ),
        `footer link ${textOf(link)} must be at least 44 px tall at rest`
      ).toBeGreaterThanOrEqual(44)

      for (const block of allMediaBlocks) {
        const blockDeclarations = elementStateDeclarations(block.body, link, "")
        const rawMinHeight = blockDeclarations.get("min-height")
        if (rawMinHeight !== undefined) {
          const minHeight = resolveLengthPx(css, rawMinHeight, blockDeclarations)
          expect(
            minHeight,
            `footer link ${textOf(link)} must not override min-height to ${rawMinHeight} (< 44 px) in @media ${block.condition}`
          ).toBeGreaterThanOrEqual(44)
        }
      }
    }
  })

  it("renders the borderless Tesla-like footer architecture with a container-switched link list", async () => {
    const page = await fetchPage("/")
    const { footer } = assertCanonicalDocument(page)
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")
    const restCss = withoutEnvironmentBlocks(css)

    const footerDeclarations = elementStateDeclarations(restCss, footer, "")
    expect(
      footerDeclarations.get("container-type"),
      "footer must be its own inline-size container"
    ).toBe("inline-size")
    expect(
      footerDeclarations.get("background-color"),
      "footer must sit on pure --color-surface"
    ).toBe("var(--color-surface)")
    expect(
      footerDeclarations.get("border-block-start-width"),
      "footer must carry no top border"
    ).toBeUndefined()

    for (const descendant of footer.querySelectorAll("*")) {
      const declarations = elementStateDeclarations(restCss, descendant, "")
      expect(
        declarations.get("border-block-start-width"),
        `footer descendant <${descendant.tagName.toLowerCase()}> must carry no hairline divider`
      ).toBeUndefined()
    }

    const footerNav = footer.querySelector('nav[aria-label="Pied de page"]')
    expect(footerNav, "footer must render its navigation").not.toBeNull()
    const list = footerNav!.querySelector("ul")
    expect(list, "footer nav must render a semantic <ul>").not.toBeNull()

    const expectedLinks = [...scenario.navigation, ...scenario.utilities]
    const items = list!.querySelectorAll(":scope > li")
    expect(
      items,
      "footer <ul> must contain the legal line plus every published nav and utility link"
    ).toHaveLength(1 + expectedLinks.length)

    expect(textOf(items[0])).toBe(
      "© 2026 SOCIETE HAY 2010 — Tous droits réservés"
    )
    expect(
      items[0].querySelectorAll("a"),
      "footer legal line <li> must stay plain text without a link"
    ).toHaveLength(0)

    for (const [index, expected] of expectedLinks.entries()) {
      const link = items[index + 1].querySelector("a")
      expect(link, `footer item ${expected.label} must contain an <a>`).not.toBeNull()
      expect(link!.getAttribute("href")).toBe(expected.href)
      expect(textOf(link!)).toBe(expected.label)
    }

    const listRest = elementStateDeclarations(restCss, list!, "")
    expect(
      resolveLengthPx(css, listRest.get("font-size"), listRest),
      "footer <ul> must set font-size to 12 px (0.75rem)"
    ).toBe(12)
    expect(
      listRest.get("flex-direction"),
      "footer <ul> must stack vertically at rest (below 37.5 rem)"
    ).toBe("column")

    const rowContainerBlocks = containerBlocks(css).filter((block) => {
      const normalized = block.condition.replace(/\s+/gu, "")
      return (
        normalized === "(min-width:37.5rem)" || normalized === "(width>=37.5rem)"
      )
    })
    expect(
      rowContainerBlocks.length,
      "stylesheet must serve a @container block at 37.5rem"
    ).toBeGreaterThan(0)
    expect(
      rowContainerBlocks.map((block) =>
        elementStateDeclarations(block.body, list!, "").get("flex-direction")
      ),
      "footer <ul> must switch to flex-direction: row inside @container 37.5rem"
    ).toContain("row")

    const mediaAt37_5 = mediaBlocks(css).filter((block) =>
      block.condition.replace(/\s+/gu, "").includes("37.5rem")
    )
    expect(
      mediaAt37_5
        .map((block) =>
          elementStateDeclarations(block.body, list!, "").get("flex-direction")
        )
        .filter(Boolean),
      "no @media rule at 37.5rem may control footer <ul> flex-direction"
    ).toEqual([])

    const footerLinks = [
      ...footer.querySelectorAll('a[href^="mailto:"]'),
      ...footerNav!.querySelectorAll("a"),
    ]
    expect(footerLinks.length).toBeGreaterThan(0)
    for (const link of footerLinks) {
      const linkRest = elementStateDeclarations(restCss, link, "")
      expect(
        linkRest.get("text-decoration-line"),
        `footer link ${textOf(link)} must not be underlined at rest`
      ).not.toBe("underline")
    }
  })
})

/**
 * Trame utility pages (#161): the header band adds no focusable control in
 * front of the page's existing content. The skip link stays the first tab
 * stop and the main landmark keeps its id/tabindex (trame §4, ADR-0007), so
 * the focus order the content already had is unchanged.
 */
describe("trame utility pages: skip link and focus order (#161)", () => {
  const routes = [
    "/contact",
    "/mentions-legales",
    "/politique-de-confidentialite",
    UNKNOWN_ROUTE,
  ]

  it("keeps the skip link the first focusable element on all four utility pages", async () => {
    for (const route of routes) {
      const page = await fetchPage(route)
      const canonical = assertCanonicalDocument(page)

      expect(canonical.skipLink.getAttribute("data-skip-link")).not.toBeNull()
      expect(
        canonical.skipLink.getAttribute("href"),
        `${route}: the skip link targets the main landmark`
      ).toBe("#contenu")
      expect(textOf(canonical.skipLink)).toBe("Aller au contenu")
      expect(canonical.main.getAttribute("id")).toBe("contenu")
      expect(canonical.main.getAttribute("tabindex")).toBe("-1")
    }
  })

  it("keeps the header band free of focusable controls so the tab order after it is unchanged", async () => {
    for (const route of routes) {
      const page = await fetchPage(route)
      const canonical = assertCanonicalDocument(page)
      const band = canonical.main.querySelector('[data-slot="section-band"]')

      expect(band, `${route}: the band renders`).not.toBeNull()
      expect(
        band?.querySelectorAll(
          "a[href], button, input, select, textarea, [tabindex]"
        ),
        `${route}: the band adds no tab stop`
      ).toHaveLength(0)
    }
  })

  it("keeps the first tab stop inside the existing content of each page", async () => {
    const expectations = [
      { route: "/contact", selector: 'a[href="mailto:contact@hay2010.ma"]' },
      {
        route: "/mentions-legales",
        selector: "a[href]",
      },
      {
        route: "/politique-de-confidentialite",
        selector: "a[href]",
      },
      {
        route: UNKNOWN_ROUTE,
        selector: 'nav[aria-label="Retour aux rubriques"] a[href]',
      },
    ]

    for (const { route, selector } of expectations) {
      const page = await fetchPage(route)
      const canonical = assertCanonicalDocument(page)
      const focusables = canonical.main
        .querySelectorAll("a[href], button, [tabindex]")
        .filter((element) => element.getAttribute("tabindex") !== "-1")
      expect(
        focusables[0],
        `${route}: the first tab stop is the one the page already had`
      ).toBe(canonical.main.querySelector(selector))
    }
  })
})
