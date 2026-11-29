import { describe, expect, it } from "vitest"

import {
  assertCanonicalDocument,
  fetchPage,
  fetchStylesheets,
  fetchText,
  findAnalyticsSignals,
  findConsentBanners,
  findTrackingCookies,
  fontPreloadUrls,
  isFrench,
  textOf,
} from "./helpers"
import { scenario } from "./scenarios"
import { mobileDrawer } from "./surfaces"

/** Assert a regex against a large served artifact without dumping it on failure. */
function expectMatch(haystack: string, pattern: RegExp, description: string) {
  expect(pattern.test(haystack), `${description} (missing ${pattern})`).toBe(
    true
  )
}

/**
 * The bodies of every `@media` block whose header matches `query`, in order.
 * The served stylesheet is minified and holds nested at-rules (`@starting-style`
 * inside a motion query), so the scan is brace-balanced, not line-based.
 */
function mediaBodies(css: string, query: string): string[] {
  const matcher = new RegExp(query)
  const bodies: string[] = []
  const opener = /@media[^{]*\{/g
  let match: RegExpExecArray | null
  while ((match = opener.exec(css)) !== null) {
    const bodyStart = opener.lastIndex
    let depth = 1
    let index = bodyStart
    while (index < css.length && depth > 0) {
      if (css[index] === "{") depth += 1
      else if (css[index] === "}") depth -= 1
      index += 1
    }
    const body = css.slice(bodyStart, index - 1)
    opener.lastIndex = index
    if (matcher.test(match[0])) bodies.push(body)
  }
  return bodies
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
  it("serves the HAY2010 brand palette tokens in the stylesheet", async () => {
    const page = await fetchPage("/")
    const stylesheets = await fetchStylesheets(page)
    const css = stylesheets.map((stylesheet) => stylesheet.text).join("\n")

    expectMatch(
      css,
      /--color-paper:\s*#f7f6f1/i,
      "served stylesheet must carry the paper token"
    )
    expectMatch(
      css,
      /--color-ink:\s*#111217/i,
      "served stylesheet must carry the ink token"
    )
    expectMatch(
      css,
      /--color-orange:\s*#e97425/i,
      "served stylesheet must carry the orange token"
    )

    // shadcn primitives read the semantic names, mapped onto the brand palette.
    expectMatch(
      css,
      /--background:\s*var\(--color-paper\)/i,
      "background must map to paper"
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
    expectMatch(css, /--ring:\s*var\(--color-ink\)/i, "ring must map to ink")
  })

  it("self-hosts the Poppins typeface", async () => {
    const page = await fetchPage("/")
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")

    const preloads = fontPreloadUrls(page)
    expect(
      preloads.length,
      "expected the Poppins font files to be preloaded"
    ).toBeGreaterThan(0)
    for (const preload of preloads) {
      const font = await fetchText(preload)
      expect(font.status, `font ${preload} must be served`).toBe(200)
      expect(font.text.length).toBeGreaterThan(0)
    }
    expectMatch(
      `${page.html}\n${css}`,
      /Poppins/,
      "the document must load Poppins"
    )
    expectMatch(
      css,
      /font-family:\s*["']?Poppins/i,
      "the stylesheet must embed the Poppins face"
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
    const motion = mediaBodies(
      css,
      "prefers-reduced-motion:\\s*no-preference"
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
    const hover = mediaBodies(
      css,
      "hover:\\s*hover\\)\\s*and\\s*\\(pointer:\\s*fine"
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
    const reduce = mediaBodies(css, "prefers-reduced-motion:\\s*reduce").join(
      "\n"
    )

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
})
