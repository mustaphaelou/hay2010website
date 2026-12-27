import { expect } from "vitest"
import { parse, type HTMLElement } from "node-html-parser"

/**
 * Helpers shared by the HTTP suites.
 *
 * The suite observes the production build over HTTP only: status, headers,
 * rendered document. It never imports page components and never asserts class
 * names (docs/spec/p1-website-build.md, "Testing Decisions").
 */

const TEST_HTTP_PORT = process.env.TEST_HTTP_PORT ?? "3100"

/** Base URL of the already-running production server, without a trailing slash. */
export const baseUrl = (
  process.env.TEST_HTTP_BASE_URL ?? `http://127.0.0.1:${TEST_HTTP_PORT}`
).replace(/\/+$/, "")

export interface PageDocument {
  readonly url: string
  readonly status: number
  readonly headers: Headers
  readonly html: string
  readonly document: HTMLElement
}

/** Fetch a document from the running production server, without following redirects. */
export async function fetchPage(path = "/"): Promise<PageDocument> {
  const url = `${baseUrl}${path.startsWith("/") ? path : `/${path}`}`
  const response = await fetch(url, {
    redirect: "manual",
    headers: { accept: "text/html,application/xhtml+xml" },
  })
  const html = await response.text()
  return {
    url,
    status: response.status,
    headers: response.headers,
    html,
    document: parse(html),
  }
}

/** Fetch a sub-resource (stylesheet, font, ...) referenced by the document. */
export async function fetchText(
  href: string
): Promise<{ status: number; headers: Headers; text: string }> {
  const response = await fetch(new URL(href, `${baseUrl}/`).toString())
  return {
    status: response.status,
    headers: response.headers,
    text: await response.text(),
  }
}

/** Element children only (node-html-parser exposes text nodes too). */
export function elementChildren(parent: HTMLElement): HTMLElement[] {
  return parent.childNodes.filter(
    (node): node is HTMLElement => node.nodeType === 1
  )
}

export interface CanonicalDocument {
  readonly page: PageDocument
  readonly html: HTMLElement
  readonly body: HTMLElement
  readonly head: HTMLElement
  readonly header: HTMLElement
  readonly main: HTMLElement
  readonly footer: HTMLElement
  readonly skipLink: HTMLElement
  readonly title: string
  readonly description: string
}

/**
 * Assert the canonical document shell and return its parts.
 *
 * A canonical document has one language-bearing `<html>`, one `<header>`
 * (banner), one `<main>` (target of the skip link) and one `<footer>`
 * (contentinfo), with the skip link as the first focusable element.
 */
export function assertCanonicalDocument(page: PageDocument): CanonicalDocument {
  const { document } = page
  const html = document.querySelector("html")
  const body = document.querySelector("body")
  if (!html || !body) {
    throw new Error("the document must expose <html> and <body> elements")
  }

  const headers = document.querySelectorAll("header")
  expect(headers, "expected exactly one <header> banner landmark").toHaveLength(
    1
  )
  const mains = document.querySelectorAll("main")
  expect(mains, "expected exactly one <main> landmark").toHaveLength(1)
  const footers = document.querySelectorAll("footer")
  expect(
    footers,
    "expected exactly one <footer> contentinfo landmark"
  ).toHaveLength(1)

  const header = headers[0]
  const main = mains[0]
  const footer = footers[0]

  // Implicit ARIA roles: banner/contentinfo only hold when the landmark is a
  // direct child of <body>, not nested in a sectioning element.
  expect(
    header.parentNode,
    "<header> must be a direct child of <body> to be the banner"
  ).toBe(body)
  expect(
    footer.parentNode,
    "<footer> must be a direct child of <body> to be contentinfo"
  ).toBe(body)

  const mainId = main.getAttribute("id")
  expect(
    mainId,
    "<main> must carry an id so the skip link can target it"
  ).toBeTruthy()

  const skipLink = body.querySelectorAll("a").find((anchor) => {
    const href = anchor.getAttribute("href") ?? ""
    return href.startsWith("#")
  })
  expect(
    skipLink,
    "expected a skip link pointing inside the document"
  ).toBeDefined()
  expect(
    skipLink?.getAttribute("href"),
    "the skip link must target the main landmark"
  ).toBe(`#${mainId}`)

  const firstFocusable = elementChildren(body).find(
    (element) => element.tagName === "A" || element.tagName === "BUTTON"
  )
  expect(
    firstFocusable,
    "the skip link must be the first focusable element"
  ).toBe(skipLink)

  const title = document.querySelector("title")?.text.trim() ?? ""
  expect(title, "the document must render a <title>").not.toBe("")

  const description =
    document
      .querySelector('meta[name="description"]')
      ?.getAttribute("content")
      ?.trim() ?? ""
  expect(description, "the document must render a meta description").not.toBe(
    ""
  )

  return {
    page,
    html: html as HTMLElement,
    body: body as HTMLElement,
    head: document.querySelector("head") as HTMLElement,
    header,
    main,
    footer,
    skipLink: skipLink as HTMLElement,
    title,
    description,
  }
}

/** Fetch every stylesheet referenced by the document and return its served text. */
export async function fetchStylesheets(
  page: PageDocument
): Promise<{ href: string; text: string }[]> {
  const hrefs = page.document
    .querySelectorAll('link[rel="stylesheet"]')
    .map((link) => link.getAttribute("href"))
    .filter((href): href is string => Boolean(href))
  expect(
    hrefs.length,
    "the document must reference at least one stylesheet"
  ).toBeGreaterThan(0)

  const stylesheets: { href: string; text: string }[] = []
  for (const href of hrefs) {
    const stylesheet = await fetchText(href)
    expect(stylesheet.status, `stylesheet ${href} must be served`).toBe(200)
    stylesheets.push({ href, text: stylesheet.text })
  }
  return stylesheets
}

/** A CSS at-rule block: its condition and the text inside its braces. */
export interface AtRuleBlock {
  readonly condition: string
  readonly body: string
}

/** A CSS `@media` block; the shape is shared with every other at-rule. */
export type MediaBlock = AtRuleBlock

/**
 * Read every block of one at-rule (`@media`, `@container`, …) of a served
 * stylesheet, nested blocks included.
 *
 * A declaration only means something inside the right query — a `transform` in
 * a hover block, a transition in a `prefers-reduced-motion` block, a display
 * flip in a `@container` — and the production stylesheet is minified to one
 * line, so a regular expression cannot tell whether a declaration sits inside
 * the query or after it. Brace counting can. Tests use this to assert the
 * capability and motion policy of a rule instead of a list of class names.
 */
export function atRuleBlocks(css: string, atRule: string): AtRuleBlock[] {
  const blocks: AtRuleBlock[] = []
  const opener = new RegExp(`@${atRule}\\s*([^{]+)\\{`, "g")
  let match: RegExpExecArray | null
  while ((match = opener.exec(css)) !== null) {
    const start = match.index + match[0].length - 1
    const end = blockEnd(css, start)
    blocks.push({
      condition: match[1].trim(),
      body: css.slice(start + 1, end - 1),
    })
  }
  return blocks
}

/** Index just past the `}` that closes the block whose `{` sits at `open`. */
function blockEnd(css: string, open: number): number {
  let depth = 1
  let index = open + 1
  while (index < css.length && depth > 0) {
    if (css[index] === "{") depth += 1
    else if (css[index] === "}") depth -= 1
    index += 1
  }
  return index
}

/** Read every `@media` block of a served stylesheet. */
export function mediaBlocks(css: string): MediaBlock[] {
  return atRuleBlocks(css, "media")
}

/** Read every `@container` block of a served stylesheet. */
export function containerBlocks(css: string): AtRuleBlock[] {
  return atRuleBlocks(css, "container")
}

/**
 * Remove every `@media` and `@container` block from a served stylesheet, so a
 * declaration can be read "at rest": the rules every visitor gets before any
 * environment query applies. `@layer` wrappers stay — layered rules apply.
 */
export function withoutEnvironmentBlocks(css: string): string {
  return stripAtRuleBlocks(css, ["media", "container"])
}

function stripAtRuleBlocks(css: string, atRules: readonly string[]): string {
  const opener = new RegExp(`@(?:${atRules.join("|")})\\s*[^{]+\\{`, "gu")
  let stripped = ""
  let cursor = 0
  let match: RegExpExecArray | null
  while ((match = opener.exec(css)) !== null) {
    const start = match.index + match[0].length - 1
    const end = blockEnd(css, start)
    stripped += css.slice(cursor, match.index)
    cursor = end
    opener.lastIndex = end
  }
  return stripped + css.slice(cursor)
}

/** Body text of every media block whose query matches `condition`. */
export function mediaBlockBodies(css: string, condition: RegExp): string[] {
  return mediaBlocks(css)
    .filter((block) => condition.test(block.condition))
    .map((block) => block.body)
}

/**
 * Escape a class token into the pattern the compiled selector needs.
 *
 * Tailwind writes every character outside `[A-Za-z0-9_-]` as a CSS escape
 * (`sm:pbs-1` is served as `.sm\:pbs-1`), so the pattern matches a literal
 * backslash and then the character, regex-quoted in turn.
 */
function classSelectorPattern(token: string): string {
  return [...token]
    .map((character) => {
      if (/[A-Za-z0-9_-]/u.test(character)) return character
      const regexSafe = character.replace(/[\\^$.*+?()[\]{}|/]/gu, "\\$&")
      return `\\\\${regexSafe}`
    })
    .join("")
}

/**
 * The declarations the served stylesheet applies to an element through the
 * classes it carries, at rest; a later declaration of a property wins.
 *
 * Tests use this to assert the value the browser receives — a type size, a
 * numeric variant, a padding — instead of a list of Tailwind utility names.
 * Variant classes compile to a pseudo-class suffix (`.active\:opacity-70:active`),
 * so a selector matches the class itself or the class followed by `:`.
 */
export function elementDeclarations(
  css: string,
  element: HTMLElement
): Map<string, string> {
  return declarationsFor(css, element, "(?::[a-zA-Z-]+)?")
}

/**
 * Declarations the served stylesheet gives an element through the classes it
 * carries, matching `selectorSuffix` after each class selector; a later
 * declaration wins.
 */
function declarationsFor(
  css: string,
  element: HTMLElement,
  selectorSuffix: string
): Map<string, string> {
  const declarations = new Map<string, string>()
  const classes = (element.getAttribute("class") ?? "")
    .split(/\s+/u)
    .filter(Boolean)

  for (const token of classes) {
    const pattern = new RegExp(
      `\\.${classSelectorPattern(token)}${selectorSuffix}\\s*\\{([^{}]*)\\}`,
      "gu"
    )
    for (const match of css.matchAll(pattern)) {
      for (const declaration of match[1].split(";")) {
        const separator = declaration.indexOf(":")
        if (separator < 0) continue
        declarations.set(
          declaration.slice(0, separator).trim(),
          declaration.slice(separator + 1).trim()
        )
      }
    }
  }
  return declarations
}

/**
 * The declarations the served stylesheet applies to an element in one state
 * (a pseudo-class such as `:active`), at rest; a later declaration wins.
 *
 * `elementDeclarations` cannot answer this: it matches a class followed by any
 * one pseudo-class, so a `disabled:opacity-50` rule and an `active:opacity-80`
 * rule both land in its map and the last one in the stylesheet wins. A press
 * state must be read from the `:active` rule alone — that is the rule that
 * tells a touch visitor the target registered the tap.
 */
export function elementStateDeclarations(
  css: string,
  element: HTMLElement,
  state: string
): Map<string, string> {
  return declarationsFor(
    css,
    element,
    state.replace(/[\\^$.*+?()[\]{}|/]/gu, "\\$&")
  )
}

/**
 * Resolve a declaration value's `var(--name[, fallback])` references against
 * the declarations of the rule the value came from, then the served
 * stylesheet, so a public property such as `font-variant-numeric` is checked
 * through the value it actually computes instead of Tailwind's private
 * `--tw-*` plumbing.
 *
 * `declarations` is the element's (or the rule's) own declaration map: the
 * reset layer seeds the `--tw-*` variables with `initial`, and the utility
 * rule that sets `font-variant-numeric` overrides them in the same block. The
 * stylesheet fallback is last-wins for the same reason.
 */
export function resolveCssVars(
  css: string,
  value: string,
  declarations?: ReadonlyMap<string, string>,
  depth = 0
): string {
  if (depth > 8 || !value.includes("var(")) return value
  return value.replace(
    /var\(\s*(--[\w-]+)\s*(?:,[^)]*)?\)/gu,
    (token, name: string) => {
      const local = declarations?.get(name)
      const pattern = new RegExp(
        `(?:^|[;{])\\s*${name}\\s*:\\s*([^;}]+)`,
        "gu"
      )
      const declared = local ?? [...css.matchAll(pattern)].at(-1)?.[1]?.trim()
      return declared
        ? resolveCssVars(css, declared, declarations, depth + 1)
        : token
    }
  )
}

/** Resolve a served CSS length (`44px`, `2.75rem`, `calc(var(--spacing) * 11)`) to px. */
export function resolveLengthPx(
  css: string,
  value: string | undefined,
  declarations?: ReadonlyMap<string, string>
): number | undefined {
  if (!value) return undefined
  const resolved = resolveCssVars(css, value, declarations).replace(/\s+/gu, "")
  if (resolved === "0") return 0
  const px = /^(-?[\d.]+)px$/u.exec(resolved)
  if (px) return Number(px[1])
  const rem = /^(-?[\d.]+)rem$/u.exec(resolved)
  if (rem) return Number(rem[1]) * 16
  const calc =
    /^calc\((-?[\d.]+)rem\*(-?[\d.]+)\)$/u.exec(resolved) ??
    /^calc\((-?[\d.]+)\*(-?[\d.]+)rem\)$/u.exec(resolved)
  if (calc) return Number(calc[1]) * Number(calc[2]) * 16
  return undefined
}

/**
 * Font files the document preloads.
 *
 * Next 16 emits the same preload hint in two places depending on how the
 * document is produced: prerendered HTML carries `<link rel="preload"
 * as="font">` elements, while a request-time document (the public routes are
 * `force-dynamic` since #80) carries them in the HTTP `Link` header instead —
 * same `rel=preload; as="font"` semantics, applied before the HTML is parsed.
 * Both are preloads, so the suite reads both.
 */
export function fontPreloadUrls(page: PageDocument): string[] {
  const fromDocument = page.document
    .querySelectorAll('link[rel="preload"][as="font"]')
    .map((link) => link.getAttribute("href"))
    .filter((href): href is string => Boolean(href))

  // RFC 8288 Link values: `<url>; param=value; …, <url>; …`. The comma
  // separator can only appear outside the angle brackets.
  const fromHeader = (page.headers.get("link") ?? "")
    .split(/,\s*(?=<)/)
    .filter((entry) => /;\s*as="?font"?/i.test(entry))
    .map((entry) => entry.match(/<([^>]+)>/)?.[1])
    .filter((href): href is string => Boolean(href))

  return [...new Set([...fromDocument, ...fromHeader])]
}

/** French copy carries accents, typographic apostrophes or French guillemets. */
export function isFrench(text: string): boolean {
  return (
    /[àâçéèêëîïôûùüÿœæ]|[’«»]/i.test(text) ||
    /\b(?:froid|climatisation|maintenance|contact|accueil|travaux|entreprise|solutions?|services?)\b/i.test(
      text
    )
  )
}

const ANALYTICS_HOST_PATTERN =
  /(?:google-analytics\.com|googletagmanager\.com|doubleclick\.net|googlesyndication\.com|googleadservices\.com|connect\.facebook\.net|facebook\.net\/tr|segment\.(?:io|com)|plausible\.io|matomo\.(?:org|cloud)|piwik\.(?:org|pro)|hotjar\.com|mixpanel\.com|amplitude\.com|clarity\.ms|fullstory\.com|heap\.io|statcounter\.com|cloudflareinsights\.com|simpleanalytics\.com|ackee\.io|umami\.is)/i

const ANALYTICS_MARKER_PATTERN =
  /\b(?:dataLayer|gtag\s*\(|ga\s*\(\s*['"]create|fbq\s*\(|_paq\b|plausible\s*\(|mixpanel\.init|amplitude\.getInstance|hotjar\._hjSettings)/

/**
 * Analytics signals in the served document: known analytics hosts in script
 * sources and known client-side analytics API markers anywhere in the HTML.
 */
export function findAnalyticsSignals(page: PageDocument): string[] {
  const signals: string[] = []
  for (const script of page.document.querySelectorAll("script")) {
    const src = script.getAttribute("src")
    if (src && ANALYTICS_HOST_PATTERN.test(src))
      signals.push(`script src ${src}`)
  }
  if (ANALYTICS_HOST_PATTERN.test(page.html))
    signals.push("analytics host in document")
  if (ANALYTICS_MARKER_PATTERN.test(page.html))
    signals.push("analytics API marker in document")
  return signals
}

const CONSENT_PATTERN =
  /cookie|consent|consentement|gdpr|tarteaucitron|axeptio|didomi|onetrust|usercentrics|klaro|borlabs|cookiebot/i

/** Cookie-consent banner or dialog elements, if any. */
export function findConsentBanners(page: PageDocument): string[] {
  const found: string[] = []
  for (const element of page.document.querySelectorAll("body *")) {
    const markers = [
      "id",
      "class",
      "role",
      "aria-label",
      "aria-describedby",
      "data-testid",
    ]
      .map((attribute) => element.getAttribute(attribute))
      .filter((value): value is string => Boolean(value))
      .join(" ")
    if (markers && CONSENT_PATTERN.test(markers)) {
      found.push(`<${element.tagName.toLowerCase()} ${markers.slice(0, 120)}>`)
    }
  }
  return found
}

/** `Set-Cookie` response header values (Node exposes them through getSetCookie). */
export function getSetCookies(headers: Headers): string[] {
  const withCookies = headers as Headers & { getSetCookie?: () => string[] }
  if (typeof withCookies.getSetCookie === "function")
    return withCookies.getSetCookie()
  const raw = headers.get("set-cookie")
  return raw ? raw.split(/,(?=\s*[^;,]+=)/) : []
}

const TRACKING_COOKIE_PATTERN =
  /^(?:__utm|_ga|_gid|_gat|_gcl|_fbp|_fbc|ajs_|_hj|mp_|_clck|_clsk|_uet|_pk_|amplitude|matomo|piwik|plausible|segment|IDE$|MUID$)/i

/** Tracking cookies among the response `Set-Cookie` headers. */
export function findTrackingCookies(headers: Headers): string[] {
  return getSetCookies(headers).filter((cookie) => {
    const name = cookie.split("=")[0]?.trim() ?? ""
    return TRACKING_COOKIE_PATTERN.test(name)
  })
}

/** Visible text of a document region, whitespace-collapsed. */
export function textOf(element: HTMLElement): string {
  return element.text.replace(/\s+/g, " ").trim()
}

/**
 * One rendered header band — trame §4 / ADR-0007: one eyebrow, one claim, at
 * most one proof line and at most one call to action. Read from the served
 * document through the `data-slot` contract the SectionBand primitive exposes;
 * the copy itself stays with the page suites.
 */
export interface SectionBandView {
  readonly element: HTMLElement
  readonly eyebrow: HTMLElement
  readonly claim: HTMLElement
  readonly proof: HTMLElement | null
  readonly action: HTMLElement | null
}

/**
 * Assert a template opens with exactly one section band and return its parts.
 * "One band" is the per-template grammar (trame §4, ADR-0007): a second band
 * would be an invented module, an empty slot would be a missing claim.
 */
export function assertSingleSectionBand(main: HTMLElement): SectionBandView {
  const bands = main.querySelectorAll('[data-slot="section-band"]')
  expect(
    bands,
    "the template must open with exactly one section band"
  ).toHaveLength(1)
  const element = bands[0]

  const eyebrows = element.querySelectorAll(
    '[data-slot="section-band-eyebrow"]'
  )
  expect(eyebrows, "a band carries one eyebrow").toHaveLength(1)
  expect(
    textOf(eyebrows[0]).length,
    "the eyebrow is not empty"
  ).toBeGreaterThan(0)

  const claims = element.querySelectorAll('[data-slot="section-band-claim"]')
  expect(claims, "a band carries exactly one claim").toHaveLength(1)
  expect(claims[0].tagName).toMatch(/^H[123]$/u)

  const proofs = element.querySelectorAll('[data-slot="section-band-proof"]')
  expect(
    proofs.length,
    "a band carries at most one proof line"
  ).toBeLessThanOrEqual(1)

  const actions = element.querySelectorAll('[data-slot="section-band-action"]')
  expect(
    actions.length,
    "a band carries at most one call to action"
  ).toBeLessThanOrEqual(1)
  if (actions[0]) {
    expect(
      actions[0].querySelectorAll("a[href], button"),
      "the action slot carries one control"
    ).toHaveLength(1)
  }

  return {
    element,
    eyebrow: eyebrows[0],
    claim: claims[0],
    proof: proofs[0] ?? null,
    action: actions[0] ?? null,
  }
}

/**
 * Assert the header band is where the grammar puts it: its claim is the
 * page's h1 and first heading-level content, and the section around the band
 * is named by that claim (trame §4, ADR-0007). Everything after is the page's
 * existing content.
 */
export function assertBandOpensMain(
  main: HTMLElement,
  band: SectionBandView
): void {
  expect(band.claim.tagName, "the band's claim is the page's single h1").toBe(
    "H1"
  )
  expect(
    main.querySelectorAll("h1, h2, h3")[0],
    "the band claim opens the page's heading outline"
  ).toBe(band.claim)

  const section = band.element.closest("section")
  expect(section, "a band sits inside a labelled section").not.toBeNull()
  expect(
    section?.getAttribute("aria-labelledby"),
    "the section is named by its band's claim"
  ).toBe(band.claim.getAttribute("id"))
}

/**
 * Visible text of a document region, excluding non-rendered content: script
 * text (including the JSON-LD graph) and style/template contents are data, not
 * page copy, so claim scans must look at what a visitor can read. The served
 * document is parsed and the non-rendered elements are removed from the DOM,
 * never filtered out of raw HTML with regular expressions.
 */
export function visibleTextOf(element: HTMLElement): string {
  const rendered = parse(element.outerHTML)
  for (const nonRendered of rendered.querySelectorAll(
    "script, style, template, noscript"
  )) {
    nonRendered.remove()
  }
  return textOf(rendered)
}

/** The public origin of the site (SEO §6.2: absolute, HTTPS, apex, no slash). */
export const SITEMAP_ORIGIN = "https://hay2010.ma"

/**
 * Fetch `/sitemap.xml` and return the listed pathnames (`""` for the homepage),
 * asserting the absolute-origin rule on the way.
 */
export async function fetchSitemapPaths(): Promise<string[]> {
  const sitemap = await fetchPage("/sitemap.xml")
  expect(sitemap.status, "the sitemap must be served").toBe(200)
  expect(sitemap.headers.get("content-type") ?? "").toMatch(/xml/i)

  const locations = [...sitemap.html.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) =>
    match[1].trim()
  )
  expect(locations.length, "the sitemap must list at least one URL").toBeGreaterThan(0)

  return locations.map((location) => {
    const url = new URL(location)
    expect(url.origin, `sitemap URL must be absolute on the apex origin: ${location}`).toBe(
      SITEMAP_ORIGIN
    )
    expect(url.search, `sitemap URL must not carry a query: ${location}`).toBe("")
    expect(
      url.pathname.endsWith("/") && url.pathname !== "/",
      `sitemap URL must not carry a trailing slash: ${location}`
    ).toBe(false)
    return url.pathname === "/" ? "" : url.pathname
  })
}

/** A 404 document's signature: what a visitor or crawler sees on it. */
export interface NotFoundSignature {
  readonly status: number
  readonly lang: string
  readonly heading: string
  readonly title: string
  readonly navigation: string[]
  readonly mainLinks: string[]
  readonly footerLinks: string[]
}

/**
 * Assert a served document is the site's real 404 page (status, French
 * language, one canonical shell, `noindex`) and return its observable content.
 *
 * Used both for unmatched URLs and for gated routes, so the suite proves a
 * gated URL serves *the* 404 page rather than a hollow shell or a redirect.
 */
export function assertNotFoundDocument(page: PageDocument): NotFoundSignature {
  expect(page.status, "a 404 response must carry the 404 status").toBe(404)
  expect(
    page.headers.get("location"),
    "a 404 must not redirect"
  ).toBeNull()

  const canonical = assertCanonicalDocument(page)
  expect(canonical.html.getAttribute("lang")).toBe("fr")

  const robots =
    page.document
      .querySelector('meta[name="robots"]')
      ?.getAttribute("content")
      ?.toLowerCase() ?? ""
  expect(robots, "the 404 page must be noindex").toContain("noindex")

  const heading = canonical.main.querySelector("h1")?.text.replace(/\s+/g, " ").trim() ?? ""
  expect(heading, "the 404 page must carry an h1").not.toBe("")
  expect(heading, "the 404 heading must be French").toMatch(/introuvable/i)

  return {
    status: page.status,
    lang: canonical.html.getAttribute("lang") ?? "",
    heading,
    title: canonical.title,
    navigation: canonical.header
      .querySelectorAll("nav a[href]")
      .map((anchor) => anchor.getAttribute("href") ?? ""),
    mainLinks: canonical.main
      .querySelectorAll("a[href]")
      .map((anchor) => anchor.getAttribute("href") ?? ""),
    footerLinks: canonical.footer
      .querySelectorAll("a[href]")
      .map((anchor) => anchor.getAttribute("href") ?? ""),
  }
}
