#!/usr/bin/env node
/**
 * Browser and served-HTML audit for ticket #33 — P1 verification — extended by
 * spec #57 (site-wide interactions, motion restraint, inner-page layout).
 *
 * This is NOT a second gate: `npm test` remains the single HTTP suite and stays
 * browser-free. This script proves the behaviour that only a browser can show
 * (keyboard operation, focus management, reduced motion, layout stability,
 * breakpoints, axe rule scan) and independently scans the real served HTML of
 * the P1 route matrix for gated claims and tracking surfaces.
 *
 * The #57 passes prove the spec's browser-only contracts: the floating skip
 * link cannot shift layout, the accent-band CTA keeps a 4.5:1 contrast at rest
 * and on hover, trailing arrows and domaine rows move exactly 2 px over 150 ms
 * (and stay still under `prefers-reduced-motion: reduce`), the native drawer
 * keeps its 240/160 ms asymmetric timing, scroll lock and 44 px utility
 * targets, the Contact copy-address button confirms without storage, inner-page
 * gutters match the header, the 404 recovery links are 44 px anchors, and
 * axe-core stays clean at mobile, tablet and desktop widths.
 *
 * Usage:
 *   node scripts/audit/audit.mjs                 # build p1, serve on 3133, audit
 *   node scripts/audit/audit.mjs --no-build      # reuse the existing .next
 *   node scripts/audit/audit.mjs --base-url URL  # audit an already-running server
 *
 * Evidence: `docs/build/p1-audit/audit-results.json` + screenshots under
 * `docs/build/p1-audit/screens/`. The report `docs/build/p1-audit.md` cites
 * both. Exit code 0 only when every assertion passes.
 */
import fs from "node:fs"
import path from "node:path"

import { chromium } from "playwright-core"

import {
  AUDIT_DIR,
  AXE_BIN,
  CHROME_BIN,
  DEFAULT_SITE_PORT,
  HOSTNAME,
  SCREENS_DIR,
  analyseClaims,
  analyseClearedFacts,
  analyseLinks,
  analyseMedia,
  analysePrivacy,
  analyseStructuredData,
  assertNoFindings,
  auditRoutes,
  buildScenario,
  currentCommit,
  fetchDocument,
  fetchSitemapPaths,
  log,
  packageVersion,
  relative,
  startServer,
  timestamp,
  writeJson,
} from "./lib.mjs"

const SCENARIO = "p1"

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

const argv = process.argv.slice(2)
const argValue = (name) => {
  const index = argv.indexOf(name)
  return index >= 0 ? argv[index + 1] : undefined
}
const reuseBaseUrl = argValue("--base-url")
const noBuild = argv.includes("--no-build")
const baseUrl = (
  reuseBaseUrl ?? `http://${HOSTNAME}:${DEFAULT_SITE_PORT}`
).replace(/\/+$/u, "")
const needsServer = !reuseBaseUrl
const skipBuild = noBuild && needsServer

// ---------------------------------------------------------------------------
// Tiny assertion collector
// ---------------------------------------------------------------------------

/** @type {{ label: string, findings: object[] }[]} */
const checks = []

/**
 * Record one named check.
 * @param {string} label
 * @param {object[]} findings
 */
function record(label, findings) {
  checks.push({ label, findings })
}

/** Assert one boolean condition and return a readable finding. */
function expectThat(condition, label, detail) {
  if (!condition) record(label, [{ key: "assertion", detail }])
}

/** @type {Record<string, unknown>} */
const results = { meta: {}, routes: {}, claims: {}, privacy: {}, a11y: {} }

// ---------------------------------------------------------------------------
// Browser helpers
// ---------------------------------------------------------------------------

function launchBrowser() {
  return chromium.launch({
    headless: true,
    executablePath: CHROME_BIN,
    ...(process.getuid?.() === 0 ? { args: ["--no-sandbox"] } : {}),
  })
}

/** Focused-element description, including the computed focus ring. */
const focusInfo = () =>
  document.activeElement
    ? (() => {
        const active = document.activeElement
        const style = getComputedStyle(active)
        return {
          tag: active.tagName.toLowerCase(),
          id: active.id,
          text: (active.textContent ?? "")
            .trim()
            .replace(/\s+/gu, " ")
            .slice(0, 60),
          ariaLabel: active.getAttribute("aria-label"),
          href: active.getAttribute("href"),
          ariaExpanded: active.getAttribute("aria-expanded"),
          ariaControls: active.getAttribute("aria-controls"),
          focusVisible: active.matches(":focus-visible"),
          outlineStyle: style.outlineStyle,
          outlineWidth: style.outlineWidth,
          outlineColor: style.outlineColor,
          boxShadow: style.boxShadow,
        }
      })()
    : null

/** Is a visible focus ring computed on the focused element? */
function hasVisibleRing(info) {
  const outlined =
    info.outlineStyle !== "none" &&
    info.outlineWidth !== "0px" &&
    info.outlineWidth !== "0"
  return info.focusVisible && (outlined || info.boxShadow !== "none")
}

const waitForFonts = (page) => page.evaluate(() => document.fonts.ready)

/** Parse a computed CSS time list ("0.15s, 150ms") into milliseconds. */
function timesMs(value) {
  return String(value ?? "")
    .split(",")
    .map((token) => token.trim())
    .filter(Boolean)
    .map((token) =>
      token.endsWith("ms")
        ? Number.parseFloat(token)
        : Number.parseFloat(token) * 1000
    )
}

/** Every value in a computed time list is within `tolerance` of `target` ms. */
function everyTimeIs(value, target, tolerance = 2) {
  const times = timesMs(value)
  return (
    times.length > 0 &&
    times.every((time) => Math.abs(time - target) <= tolerance)
  )
}

/** Difference between two computed edges, in px, rounded for the report. */
function edgeGap(a, b) {
  return Number(Math.abs(a - b).toFixed(2))
}

/**
 * Run `run()` while a CDP-forced pseudo-class is active on the first match of
 * `selector`. Used for `:active` press feedback, which cannot be held with
 * Playwright's mouse without also firing a click. The forced state is cleared
 * when the CDP session is detached.
 * @param {import("playwright-core").Page} page
 * @param {string} selector
 * @param {string[]} states
 * @param {() => Promise<T>} run
 * @returns {Promise<T>}
 * @template T
 */
async function withForcedPseudoState(page, selector, states, run) {
  const session = await page.context().newCDPSession(page)
  try {
    await session.send("DOM.enable")
    await session.send("CSS.enable")
    const { root } = await session.send("DOM.getDocument")
    const { nodeId } = await session.send("DOM.querySelector", {
      nodeId: root.nodeId,
      selector,
    })
    if (!nodeId) throw new Error(`no element matches ${selector}`)
    await session.send("CSS.forcePseudoState", {
      nodeId,
      forcedPseudoClasses: states,
    })
    return await run()
  } finally {
    await session.detach().catch(() => {})
  }
}

/** Is `color` (a computed CSS colour) opaque enough to be a surface? */
const READABLE_SURFACE = (color) =>
  Boolean(color) && color !== "transparent" && color !== "rgba(0, 0, 0, 0)"

// ---------------------------------------------------------------------------
// 1. Served-HTML audit: claims, structured data, media, links, privacy, status
// ---------------------------------------------------------------------------

async function servedHtmlAudit() {
  log(
    "scanning every P1 route served over HTTP (claims, media, links, privacy)"
  )
  const sitemapPaths = await fetchSitemapPaths(baseUrl)
  const routes = auditRoutes(sitemapPaths)
  const published = new Set(sitemapPaths)
  const documents = new Map()
  const statuses = {}
  const claimFindings = []
  const claimExceptions = []
  const structuredDataFindings = []
  const mediaFindings = []
  const mediaAllowed = []
  const linkFindings = []
  const privacyByRoute = {}
  const privacyFindings = []

  // 1. Fetch the whole matrix first: the 404 set drives the link audit (a link
  // is gated only when its target is closed in this launch state).
  for (const route of routes) {
    const document = await fetchDocument(baseUrl, route)
    statuses[route] = {
      status: document.status,
      contentType: document.contentType,
    }
    documents.set(route, {
      html: document.html,
      status: document.status,
      setCookies: document.setCookies,
    })
  }
  /** Routes closed in this launch state (404 in the served matrix). */
  const gatedLinkTargets = routes.filter(
    (route) => statuses[route].status === 404
  )

  // 2. Scan every served document.
  for (const route of routes) {
    const { html } = documents.get(route)
    const claims = analyseClaims(html, { scenario: SCENARIO, route })
    claimFindings.push(
      ...claims.findings.map((finding) => ({ route, ...finding }))
    )
    claimExceptions.push(
      ...claims.allowed.map((finding) => ({ route, ...finding }))
    )

    structuredDataFindings.push(
      ...analyseStructuredData(html).map((finding) => ({ route, ...finding }))
    )

    const media = analyseMedia(html, { scenario: SCENARIO, route })
    mediaFindings.push(
      ...media.findings.map((finding) => ({ route, ...finding }))
    )
    mediaAllowed.push(
      ...media.allowed.map((finding) => ({ route, ...finding }))
    )

    const links = analyseLinks(html, {
      scenario: SCENARIO,
      route,
      gatedRoutes: gatedLinkTargets,
    })
    linkFindings.push(
      ...links.findings.map((finding) => ({ route, ...finding }))
    )

    const privacy = analysePrivacy(html, {
      setCookies: documents.get(route).setCookies ?? [],
    })
    if (privacy.length > 0) privacyByRoute[route] = privacy
    privacyFindings.push(...privacy.map((finding) => ({ route, ...finding })))
  }

  // Status matrix: the sitemap is the published set (200); every other audited
  // route is gated or unknown (404). No redirects and no 5xx allowed.
  const statusFindings = []
  for (const route of routes) {
    const expected = published.has(route) ? 200 : 404
    if (statuses[route].status !== expected) {
      statusFindings.push({
        route,
        expected,
        actual: statuses[route].status,
      })
    }
  }

  // The cleared facts must render where the decisions put them.
  const clearedFactFindings = analyseClearedFacts(documents)

  record("gated-claim absence", claimFindings)
  record("structured-data gated types/properties", structuredDataFindings)
  record("photograph/logo absence", mediaFindings)
  record("link audit (gated routes, phone, social, mailboxes)", linkFindings)
  record("no analytics/consent/form/cookie", privacyFindings)
  record("route status matrix", statusFindings)
  record(
    "cleared facts render (no false-positive denylist)",
    clearedFactFindings
  )

  results.routes = { sitemapPaths, audited: routes, statuses }
  results.claims = {
    findings: claimFindings,
    documentedExceptions: claimExceptions,
    clearedFactsChecked: documents.size,
    structuredDataFindings,
    mediaFindings,
    mediaAllowed,
    linkFindings,
  }
  results.privacy = { byRoute: privacyByRoute, findings: privacyFindings }
  log(
    `served-HTML scan: ${routes.length} routes, ${claimFindings.length} claim finding(s), ` +
      `${privacyFindings.length} privacy finding(s), ${clearedFactFindings.length} cleared-fact finding(s)`
  )
}

// ---------------------------------------------------------------------------
// 2. Keyboard-only pass
// ---------------------------------------------------------------------------

async function keyboardPass(browser) {
  log(
    "keyboard-only pass (skip link, drawer open/trap/Escape/focus return, rings, aria-current)"
  )
  const context = await browser.newContext({
    viewport: { width: 360, height: 800 },
    reducedMotion: "reduce",
    hasTouch: true,
  })
  const page = await context.newPage()
  const keyboard = {}

  try {
    // -- Skip link is the first Tab stop and lands on <main id="contenu">.
    await page.goto(`${baseUrl}/`, { waitUntil: "networkidle" })
    await waitForFonts(page)
    await page.keyboard.press("Tab")
    const firstTab = await page.evaluate(focusInfo)
    keyboard.skipLink = firstTab
    expectThat(
      firstTab?.href === "#contenu",
      "skip-link-first-tab",
      `first Tab must focus the skip link, got ${JSON.stringify(firstTab)}`
    )
    expectThat(
      firstTab ? hasVisibleRing(firstTab) : false,
      "skip-link-focus-ring",
      `the skip link must show a visible focus ring, got ${JSON.stringify(firstTab)}`
    )
    await page.screenshot({
      path: path.join(SCREENS_DIR, "keyboard-skip-link-focus-360.png"),
    })
    await page.keyboard.press("Enter")
    await page.waitForFunction(() => document.activeElement?.id === "contenu")
    const afterSkip = await page.evaluate(() => ({
      id: document.activeElement?.id,
      tag: document.activeElement?.tagName.toLowerCase(),
      hash: location.hash,
    }))
    keyboard.afterSkipLinkEnter = afterSkip
    expectThat(
      afterSkip.id === "contenu" && afterSkip.tag === "main",
      "skip-link-moves-focus-to-main",
      `Enter on the skip link must move focus to <main id="contenu">, got ${JSON.stringify(afterSkip)}`
    )

    // -- The drawer trigger must be reachable by Tab, then open with Enter.
    await page.goto(`${baseUrl}/`, { waitUntil: "networkidle" })
    await waitForFonts(page)
    /** @type {object[]} */
    const tabOrder = []
    /** @type {object | null} */
    let trigger = null
    for (let index = 0; index < 12; index += 1) {
      await page.keyboard.press("Tab")
      const info = await page.evaluate(focusInfo)
      tabOrder.push(info)
      if (info?.ariaExpanded !== null) {
        trigger = info
        break
      }
    }
    keyboard.tabOrder = tabOrder
    keyboard.trigger = trigger
    expectThat(
      trigger?.tag === "button" && trigger?.ariaExpanded === "false",
      "drawer-trigger-reachable-by-tab",
      `the drawer trigger must be reachable by Tab with aria-expanded="false", got ${JSON.stringify(trigger)}`
    )
    expectThat(
      trigger ? hasVisibleRing(trigger) : false,
      "drawer-trigger-focus-ring",
      `the drawer trigger must show a visible focus ring, got ${JSON.stringify(trigger)}`
    )
    expectThat(
      trigger?.ariaControls === "menu-mobile",
      "drawer-trigger-aria-controls",
      `the trigger must control #menu-mobile, got ${JSON.stringify(trigger?.ariaControls)}`
    )

    await page.keyboard.press("Enter")
    await page.waitForFunction(
      () => document.querySelector("#menu-mobile")?.open === true
    )
    const opened = await page.evaluate(() => {
      const dialog = document.querySelector("#menu-mobile")
      const control = document.querySelector("header button[aria-expanded]")
      return {
        open: dialog?.open === true,
        role: dialog?.getAttribute("role") ?? "dialog (native)",
        ariaLabel: dialog?.getAttribute("aria-label"),
        ariaExpanded: control?.getAttribute("aria-expanded"),
        focusInsideDialog: dialog?.contains(document.activeElement) ?? false,
        focusId: document.activeElement?.id,
        focusTag: document.activeElement?.tagName.toLowerCase(),
        bodyOverflow: document.body.style.overflow,
      }
    })
    keyboard.drawerOpen = opened
    expectThat(
      opened.open && opened.ariaExpanded === "true",
      "drawer-opens-with-enter",
      `Enter must open the drawer and set aria-expanded="true", got ${JSON.stringify(opened)}`
    )
    expectThat(
      opened.focusInsideDialog,
      "drawer-focus-enters",
      `focus must move inside the open dialog, got ${JSON.stringify(opened)}`
    )
    await page.screenshot({
      path: path.join(SCREENS_DIR, "keyboard-drawer-open-360.png"),
    })

    // -- Tab is trapped inside the modal dialog, both directions.
    const tabTrap = []
    for (let index = 0; index < 8; index += 1) {
      await page.keyboard.press("Tab")
      tabTrap.push(
        await page.evaluate(() => ({
          inside:
            document
              .querySelector("#menu-mobile")
              ?.contains(document.activeElement) ?? false,
          text: (document.activeElement?.textContent ?? "").trim().slice(0, 40),
        }))
      )
    }
    keyboard.tabTrap = tabTrap
    expectThat(
      tabTrap.every((step) => step.inside),
      "drawer-tab-trap-forward",
      `Tab must stay inside the drawer, got ${JSON.stringify(tabTrap)}`
    )
    const shiftTabTrap = []
    for (let index = 0; index < 5; index += 1) {
      await page.keyboard.press("Shift+Tab")
      shiftTabTrap.push(
        await page.evaluate(
          () =>
            document
              .querySelector("#menu-mobile")
              ?.contains(document.activeElement) ?? false
        )
      )
    }
    keyboard.shiftTabTrap = shiftTabTrap
    expectThat(
      shiftTabTrap.every(Boolean),
      "drawer-tab-trap-backward",
      `Shift+Tab must stay inside the drawer, got ${JSON.stringify(shiftTabTrap)}`
    )

    // -- Escape closes and returns focus to the trigger.
    await page.keyboard.press("Escape")
    await page.waitForFunction(() => {
      const dialog = document.querySelector("#menu-mobile")
      const control = document.querySelector("header button[aria-expanded]")
      return (
        dialog?.open === false &&
        control?.getAttribute("aria-expanded") === "false" &&
        document.body.style.overflow === ""
      )
    })
    const closed = await page.evaluate(() => {
      const dialog = document.querySelector("#menu-mobile")
      const control = document.querySelector("header button[aria-expanded]")
      return {
        open: dialog?.open === true,
        ariaExpanded: control?.getAttribute("aria-expanded"),
        focusReturnedToTrigger: document.activeElement === control,
        focusTag: document.activeElement?.tagName.toLowerCase(),
        bodyOverflow: document.body.style.overflow,
      }
    })
    keyboard.drawerClosed = closed
    expectThat(
      closed.open === false && closed.ariaExpanded === "false",
      "drawer-escape-closes",
      `Escape must close the drawer, got ${JSON.stringify(closed)}`
    )
    expectThat(
      closed.focusReturnedToTrigger,
      "drawer-focus-return",
      `focus must return to the trigger, got ${JSON.stringify(closed)}`
    )

    // -- Space also opens the trigger (native button activation).
    await page.keyboard.press("Space")
    await page.waitForFunction(
      () => document.querySelector("#menu-mobile")?.open === true
    )
    const spaceOpen = await page.evaluate(
      () => document.querySelector("#menu-mobile")?.open === true
    )
    keyboard.spaceOpens = spaceOpen
    expectThat(
      spaceOpen,
      "drawer-opens-with-space",
      "Space on the trigger must open the drawer"
    )
    await page.keyboard.press("Escape")
    await page.waitForFunction(
      () => document.querySelector("#menu-mobile")?.open === false
    )

    // -- aria-current on the current section (row + drawer), inner page and home.
    const ctxDesktop = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    })
    const desktop = await ctxDesktop.newPage()
    const ariaCurrent = {}
    await desktop.goto(`${baseUrl}/domaines-activite/eclairage-public`, {
      waitUntil: "networkidle",
    })
    await waitForFonts(desktop)
    ariaCurrent.innerPage = await desktop.evaluate(() => {
      const read = (selector) =>
        [...document.querySelectorAll(`${selector} a[aria-current]`)].map(
          (anchor) => ({
            label: (anchor.textContent ?? "").trim(),
            href: anchor.getAttribute("href"),
            current: anchor.getAttribute("aria-current"),
          })
        )
      return {
        row: read('nav[aria-label="Navigation principale"]'),
        drawer: read('nav[aria-label="Navigation mobile"]'),
      }
    })
    await desktop.goto(`${baseUrl}/`, { waitUntil: "networkidle" })
    await waitForFonts(desktop)
    ariaCurrent.home = await desktop.evaluate(() =>
      [
        ...document.querySelectorAll(
          'nav[aria-label="Navigation principale"] a[aria-current]'
        ),
      ].map((anchor) => ({
        label: (anchor.textContent ?? "").trim(),
        href: anchor.getAttribute("href"),
        current: anchor.getAttribute("aria-current"),
      }))
    )
    keyboard.ariaCurrent = ariaCurrent
    await ctxDesktop.close()

    const innerRow = ariaCurrent.innerPage.row
    expectThat(
      innerRow.length === 1 &&
        innerRow[0].href === "/domaines-activite" &&
        innerRow[0].current === "page",
      "aria-current-inner-page",
      `the domain child page must mark its parent section, got ${JSON.stringify(innerRow)}`
    )
    expectThat(
      ariaCurrent.home.length === 1 &&
        ariaCurrent.home[0].href === "/" &&
        ariaCurrent.home[0].current === "page",
      "aria-current-home",
      `the homepage must mark Accueil, got ${JSON.stringify(ariaCurrent.home)}`
    )

    // -- No horizontal overflow at the keyboard test width.
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }))
    keyboard.overflow = overflow
    expectThat(
      overflow.scrollWidth <= overflow.clientWidth,
      "keyboard-viewport-no-overflow",
      `horizontal overflow at 360 px: ${JSON.stringify(overflow)}`
    )
  } finally {
    await context.close()
  }
  results.a11y.keyboard = keyboard
}

// ---------------------------------------------------------------------------
// 3. Reduced motion + control
// ---------------------------------------------------------------------------

async function motionPass(browser) {
  log("reduced-motion pass (static hero, press scale, domain arrow, control)")
  const motion = {}

  const readMotion = async (reducedMotion) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion,
    })
    const page = await context.newPage()
    try {
      await page.goto(`${baseUrl}/`, { waitUntil: "networkidle" })
      await waitForFonts(page)

      const data = await page.evaluate(() => {
        const copy = document.querySelector('[data-slot="hero-copy"]')
        const lines = copy ? [...copy.children] : []
        const image = document.querySelector(
          '[data-slot="hero-media"] img, [data-slot="hero-stage"] img'
        )
        const describe = (element) => {
          const style = getComputedStyle(element)
          const rect = element.getBoundingClientRect()
          return {
            tag: element.tagName.toLowerCase(),
            animationName: style.animationName,
            animationDuration: style.animationDuration,
            animationDelay: style.animationDelay,
            opacity: style.opacity,
            pointerEvents: style.pointerEvents,
            width: Number(rect.width.toFixed(1)),
            height: Number(rect.height.toFixed(1)),
            animations: element.getAnimations().length,
          }
        }
        const cta = copy?.querySelector("a[href]") ?? null
        let ctaClickable = null
        if (cta) {
          const rect = cta.getBoundingClientRect()
          const hit = document.elementFromPoint(
            rect.left + rect.width / 2,
            rect.top + rect.height / 2
          )
          ctaClickable = hit === cta || cta.contains(hit)
        }
        return {
          reduceMatches: matchMedia("(prefers-reduced-motion: reduce)").matches,
          finePointer: matchMedia("(hover: hover) and (pointer: fine)").matches,
          heroCopyAnimationName: copy
            ? getComputedStyle(copy).animationName
            : null,
          heroCopyAnimations: copy ? copy.getAnimations().length : null,
          lines: lines.map(describe),
          image: image ? describe(image) : null,
          cta: cta
            ? {
                href: cta.getAttribute("href"),
                text: (cta.textContent ?? "").trim().replace(/\s+/gu, " "),
                pointerEvents: getComputedStyle(cta).pointerEvents,
                clickable: ctaClickable,
              }
            : null,
        }
      })

      // Press feedback: hold `:active` with CDP so the pointer never clicks
      // through and navigates away mid-measurement.
      // ADR-0007 / trame §3: the orange band's CTA is the primary variant in
      // its on-accent tone.
      const pressSelector = '[data-variant="primary"][data-tone="on-accent"]'
      let press = null
      try {
        press = await withForcedPseudoState(
          page,
          pressSelector,
          ["active"],
          async () => {
            await page.waitForTimeout(220)
            return page.evaluate((selector) => {
              const element = document.querySelector(selector)
              if (!element) return null
              const style = getComputedStyle(element)
              return {
                scale: style.scale,
                transform: style.transform,
              }
            }, pressSelector)
          }
        )
      } catch (error) {
        press = {
          error: error instanceof Error ? error.message : String(error),
        }
      }

      // Domaine-row arrow: colour feedback must survive reduced motion while
      // the 2 px transform does not.
      const readRowArrow = () =>
        page.evaluate(() => {
          const row = document.querySelector('[data-slot="domain-row"]')
          const arrow = row?.querySelector('[data-icon="inline-end"]')
          if (!arrow) return null
          const style = getComputedStyle(arrow)
          const matrix =
            style.transform === "none"
              ? new DOMMatrixReadOnly()
              : new DOMMatrixReadOnly(style.transform)
          return {
            transform: style.transform,
            offset: Number(matrix.m41.toFixed(2)),
            color: style.color,
          }
        })

      const rowRest = await readRowArrow()
      let rowHover = null
      const rowLocator = page.locator('[data-slot="domain-row"]').first()
      if ((await rowLocator.count()) > 0 && rowRest) {
        await rowLocator.hover()
        await page.waitForTimeout(400)
        rowHover = await readRowArrow()
        await page.mouse.move(0, 0)
      }

      return {
        ...data,
        press,
        domainArrow: { rest: rowRest, hover: rowHover },
      }
    } finally {
      await context.close()
    }
  }

  const reduced = await readMotion("reduce")
  const normal = await readMotion("no-preference")
  motion.reduce = reduced
  motion.noPreference = normal

  expectThat(
    reduced.reduceMatches && normal.reduceMatches === false,
    "motion-media-query",
    `matchMedia must follow the emulated preference, got reduce=${reduced.reduceMatches} no-preference=${normal.reduceMatches}`
  )

  // #156 "Motion and hover" supersedes #61: the hero is a single static band.
  // It must have no entrance animation and no image zoom in either motion
  // preference, while the copy stays visible and clickable from the first frame.
  const heroIsStatic = (data) =>
    data.heroCopyAnimations === 0 &&
    data.lines.length > 0 &&
    data.lines.every(
      (line) =>
        line.animationName === "none" &&
        line.animations === 0 &&
        Number(line.opacity) >= 0.99
    ) &&
    (!data.image ||
      (data.image.animationName === "none" && data.image.animations === 0)) &&
    Boolean(data.cta) &&
    data.cta.pointerEvents !== "none" &&
    data.cta.clickable === true

  expectThat(
    heroIsStatic(reduced),
    "reduced-motion-disables-hero",
    `the static hero must stay visible and clickable under reduced motion, got ${JSON.stringify(reduced)}`
  )
  expectThat(
    heroIsStatic(normal),
    "no-preference-keeps-hero-static",
    `the #156 single static hero must have no entrance animation or image zoom under no-preference, got ${JSON.stringify(normal)}`
  )

  const pressNeutralised =
    Boolean(reduced.press) &&
    !reduced.press.error &&
    (reduced.press.scale === "none" ||
      Math.abs(Number.parseFloat(reduced.press.scale) - 1) <= 0.01)
  expectThat(
    pressNeutralised,
    "reduced-motion-neutralises-press-scale",
    `the button press scale must be neutralised under reduce, got ${JSON.stringify(reduced.press)}`
  )

  const pressScale = Number.parseFloat(normal.press?.scale ?? "NaN")
  expectThat(
    Math.abs(pressScale - 0.97) <= 0.01,
    "no-preference-keeps-press-scale",
    `the no-preference control must scale the button to 0.97 on press, got ${JSON.stringify(normal.press)}`
  )

  const domainArrow = reduced.domainArrow
  const arrowStill =
    Boolean(domainArrow?.rest && domainArrow?.hover) &&
    Math.abs(domainArrow.hover.offset) <= 0.5
  const arrowColour =
    Boolean(domainArrow?.rest && domainArrow?.hover) &&
    domainArrow.rest.color !== domainArrow.hover.color
  expectThat(
    arrowStill && arrowColour,
    "reduced-motion-keeps-colour-feedback",
    `the domaine arrow must stop translating but keep its colour feedback under reduce, got ${JSON.stringify(domainArrow)}`
  )

  const controlOffset = normal.domainArrow?.hover?.offset
  expectThat(
    typeof controlOffset === "number" && Math.abs(controlOffset - 2) <= 0.5,
    "no-preference-arrow-moves",
    `the no-preference control must move the domaine arrow 2 px, got ${JSON.stringify(normal.domainArrow)}`
  )

  results.a11y.motion = motion
}

// ---------------------------------------------------------------------------
// 3b. Spec #57 — skip link layout stability
// ---------------------------------------------------------------------------

async function skipLinkStabilityPass(browser) {
  log(
    "skip-link stability pass (desktop, floating reveal, zero header/main shift)"
  )
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "no-preference",
  })
  const page = await context.newPage()
  const measured = {}

  try {
    await page.goto(`${baseUrl}/`, { waitUntil: "networkidle" })
    await waitForFonts(page)

    const readBlocks = () =>
      page.evaluate(() => {
        const rect = (element) => {
          const box = element.getBoundingClientRect()
          return {
            top: Number(box.top.toFixed(2)),
            height: Number(box.height.toFixed(2)),
          }
        }
        return {
          header: rect(document.querySelector("header")),
          main: rect(document.querySelector("main")),
          scrollY: window.scrollY,
        }
      })

    measured.before = await readBlocks()
    await page.keyboard.press("Tab")
    await page.waitForFunction(
      () => {
        const link = document.querySelector("[data-skip-link]")
        return (
          link === document.activeElement &&
          link.getBoundingClientRect().width > 8
        )
      },
      undefined,
      { timeout: 4_000 }
    )
    // The reveal is a class/state change with no transition; one frame is enough.
    await page.waitForTimeout(150)
    measured.after = await readBlocks()
    measured.link = await page.evaluate(() => {
      const link = document.querySelector("[data-skip-link]")
      const style = getComputedStyle(link)
      const header = document.querySelector("header")
      const rect = link.getBoundingClientRect()
      const hit = document.elementFromPoint(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2
      )
      return {
        position: style.position,
        zIndex: style.zIndex,
        headerZIndex: header ? getComputedStyle(header).zIndex : null,
        visible:
          style.visibility === "visible" &&
          style.display !== "none" &&
          Number(style.opacity) > 0.9 &&
          rect.width > 8 &&
          rect.height > 8,
        width: Number(rect.width.toFixed(1)),
        height: Number(rect.height.toFixed(1)),
        focused: document.activeElement === link,
        paintsAboveHeader: hit === link || Boolean(link.contains(hit)),
        top: Number(rect.top.toFixed(1)),
        text: (link.textContent ?? "").trim(),
      }
    })
    await page.screenshot({
      path: path.join(SCREENS_DIR, "spec57-skip-link-1440.png"),
    })
  } finally {
    await context.close()
  }

  const shift = (before, after) => {
    if (!before || !after) return Number.POSITIVE_INFINITY
    return Math.max(
      Math.abs(after.header.top - before.header.top),
      Math.abs(after.header.height - before.header.height),
      Math.abs(after.main.top - before.main.top),
      Math.abs(after.main.height - before.main.height)
    )
  }
  measured.shift = shift(measured.before, measured.after)

  const findings = []
  if (!(measured.shift <= 0.5)) {
    findings.push({
      key: "layout-shift",
      detail: `header/main moved ${measured.shift}px when the skip link was focused`,
      before: measured.before,
      after: measured.after,
    })
  }
  if (measured.link?.position !== "fixed") {
    findings.push({
      key: "position",
      detail: `expected position: fixed, got ${measured.link?.position}`,
    })
  }
  if (!measured.link?.visible || !measured.link?.focused) {
    findings.push({
      key: "visibility",
      detail: `the focused skip link must be visible, got ${JSON.stringify(measured.link)}`,
    })
  }
  const linkZ = Number(measured.link?.zIndex)
  const headerZ = Number(measured.link?.headerZIndex)
  if (
    !Number.isFinite(linkZ) ||
    !Number.isFinite(headerZ) ||
    linkZ <= headerZ ||
    !measured.link?.paintsAboveHeader
  ) {
    findings.push({
      key: "paint-order",
      detail: `the skip link must paint above the header, got link z=${measured.link?.zIndex} header z=${measured.link?.headerZIndex} hit=${measured.link?.paintsAboveHeader}`,
    })
  }

  record("skip link floats over the header with zero layout shift", findings)
  results.a11y.skipLink = measured
}

// ---------------------------------------------------------------------------
// 3c. Spec #57 — accent-band CTA contrast at rest and on fine-pointer hover
// ---------------------------------------------------------------------------

const CTA_ROUTE_ORDER = ["/", "/a-propos", "/realisations"]

async function ctaContrastPass(browser, publishedRoutes) {
  log("accent-band CTA pass (rest + hover contrast >= 4.5:1, 150 ms)")
  const published = new Set(publishedRoutes)
  const domainRoutes = publishedRoutes.filter((route) =>
    route.startsWith("/domaines-activite/")
  )
  const routes = [...new Set([...CTA_ROUTE_ORDER, ...domainRoutes])].filter(
    (route) => published.has(route)
  )

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "no-preference",
  })
  const page = await context.newPage()
  const byRoute = {}
  const findings = []

  const readCta = () => {
    const elements = [
      ...document.querySelectorAll(
        '[data-variant="primary"][data-tone="on-accent"]'
      ),
    ]
    const element = elements.find((candidate) => {
      const rect = candidate.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0
    })
    if (!element) return { found: false, count: elements.length }

    const probe = document.createElement("canvas")
    probe.width = 1
    probe.height = 1
    const paint = probe.getContext("2d", { willReadFrequently: true })
    const readColor = (value) => {
      paint.clearRect(0, 0, 1, 1)
      paint.fillStyle = "rgba(0, 0, 0, 0)"
      paint.fillStyle = value
      paint.fillRect(0, 0, 1, 1)
      const [r, g, b, a] = paint.getImageData(0, 0, 1, 1).data
      return { r, g, b, a: Number((a / 255).toFixed(3)) }
    }
    const linear = (byte) => {
      const value = byte / 255
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    }
    const luminance = (rgb) =>
      0.2126 * linear(rgb.r) + 0.7152 * linear(rgb.g) + 0.0722 * linear(rgb.b)
    const contrast = (foreground, background) => {
      const a = luminance(foreground)
      const b = luminance(background)
      return Number(
        ((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2)
      )
    }

    const style = getComputedStyle(element)
    const foreground = readColor(style.color)
    const background = readColor(style.backgroundColor)
    const rect = element.getBoundingClientRect()
    return {
      found: true,
      count: elements.length,
      text: (element.textContent ?? "").trim().replace(/\s+/gu, " "),
      color: style.color,
      backgroundColor: style.backgroundColor,
      foreground,
      background,
      contrast: contrast(foreground, background),
      transitionDuration: style.transitionDuration,
      transitionProperty: style.transitionProperty,
      height: Number(rect.height.toFixed(1)),
      width: Number(rect.width.toFixed(1)),
    }
  }

  try {
    for (const route of routes) {
      await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" })
      await waitForFonts(page)
      const rest = await page.evaluate(readCta)
      if (!rest.found) {
        findings.push({
          route,
          key: "missing-pill",
          detail:
            'no visible [data-variant="primary"][data-tone="on-accent"] pill on the accent band',
        })
        byRoute[route] = { rest }
        continue
      }

      const locator = page
        .locator('[data-variant="primary"][data-tone="on-accent"]')
        .first()
      await locator.hover()
      await page.waitForTimeout(400)
      const hover = await page.evaluate(readCta)
      await page.mouse.move(0, 0)

      byRoute[route] = { rest, hover }
      const restDistinct =
        rest.color !== rest.backgroundColor &&
        READABLE_SURFACE(rest.backgroundColor) &&
        READABLE_SURFACE(rest.color)
      const hoverDistinct =
        hover.color !== hover.backgroundColor &&
        READABLE_SURFACE(hover.backgroundColor) &&
        READABLE_SURFACE(hover.color)
      const surfaceChanged =
        rest.backgroundColor !== hover.backgroundColor &&
        rest.color !== hover.color
      const timing =
        rest.transitionProperty.includes("color") &&
        rest.transitionProperty.includes("background-color") &&
        everyTimeIs(rest.transitionDuration, 150) &&
        everyTimeIs(hover.transitionDuration, 150)

      if (
        !restDistinct ||
        !hoverDistinct ||
        rest.contrast < 4.5 ||
        hover.contrast < 4.5 ||
        !surfaceChanged ||
        !timing
      ) {
        findings.push({
          route,
          key: "contrast-or-timing",
          detail: `rest ${rest.contrast}:1 (${rest.backgroundColor} on ${rest.color}), hover ${hover.contrast}:1 (${hover.backgroundColor} on ${hover.color}), duration ${rest.transitionDuration}, property ${rest.transitionProperty}`,
        })
      }
    }
  } finally {
    await context.close()
  }

  record(
    "accent-band CTA keeps >= 4.5:1 contrast at rest and on hover (150 ms)",
    findings
  )
  results.a11y.ctaContrast = { routes, byRoute, findings }
}

// ---------------------------------------------------------------------------
// 3d. Spec #57 — trailing arrow motion (2 px / 150 ms, still under reduce)
// ---------------------------------------------------------------------------

async function arrowMotionPass(browser) {
  log("trailing arrow pass (2 px / 150 ms on fine pointer, still under reduce)")

  const readArrow = () => {
    const button = document.querySelector(
      '[data-variant="primary"][data-tone="on-accent"]'
    )
    const arrow = button?.querySelector('[data-icon="inline-end"]')
    if (!button || !arrow) return { found: false }
    const arrowStyle = getComputedStyle(arrow)
    const buttonStyle = getComputedStyle(button)
    const matrix =
      arrowStyle.transform === "none"
        ? new DOMMatrixReadOnly()
        : new DOMMatrixReadOnly(arrowStyle.transform)
    return {
      found: true,
      variant: button.dataset.variant,
      finePointer: matchMedia("(hover: hover) and (pointer: fine)").matches,
      arrowTransform: arrowStyle.transform,
      offset: Number(matrix.m41.toFixed(2)),
      arrowTransitionProperty: arrowStyle.transitionProperty,
      arrowTransitionDuration: arrowStyle.transitionDuration,
      arrowColor: arrowStyle.color,
      buttonBackground: buttonStyle.backgroundColor,
      buttonColor: buttonStyle.color,
    }
  }

  const read = async (reducedMotion) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion,
    })
    const page = await context.newPage()
    try {
      await page.goto(`${baseUrl}/`, { waitUntil: "networkidle" })
      await waitForFonts(page)
      const rest = await page.evaluate(readArrow)
      if (!rest.found) return { rest, hover: null }
      await page
        .locator('[data-variant="primary"][data-tone="on-accent"]')
        .first()
        .hover()
      await page.waitForTimeout(400)
      const hover = await page.evaluate(readArrow)
      await page.mouse.move(0, 0)
      return { rest, hover }
    } finally {
      await context.close()
    }
  }

  const normal = await read("no-preference")
  const reduced = await read("reduce")

  const normalFindings = []
  if (!normal.rest?.found) {
    normalFindings.push({
      key: "missing-arrow",
      detail: "no on-accent trailing arrow on the homepage",
    })
  } else if (
    !normal.rest.finePointer ||
    Math.abs((normal.hover?.offset ?? Number.NaN) - 2) > 0.5 ||
    !normal.rest.arrowTransitionProperty.includes("transform") ||
    !everyTimeIs(normal.rest.arrowTransitionDuration, 150)
  ) {
    normalFindings.push({
      key: "arrow-motion",
      detail: `expected a 2 px transform over 150 ms, got ${JSON.stringify({ rest: normal.rest, hover: normal.hover })}`,
    })
  }

  const reducedFindings = []
  if (!reduced.rest?.found) {
    reducedFindings.push({
      key: "missing-arrow",
      detail: "no on-accent trailing arrow on the homepage",
    })
  } else if (
    Math.abs(reduced.hover?.offset ?? Number.NaN) > 0.5 ||
    reduced.rest.buttonBackground === reduced.hover?.buttonBackground
  ) {
    reducedFindings.push({
      key: "reduced-arrow",
      detail: `under reduce the arrow must not translate and the colour feedback must remain, got ${JSON.stringify({ rest: reduced.rest, hover: reduced.hover })}`,
    })
  }

  record(
    "trailing arrow translates 2 px over 150 ms on fine pointer hover",
    normalFindings
  )
  record(
    "reduced motion keeps the trailing arrow still with colour feedback",
    reducedFindings
  )
  results.a11y.arrows = { noPreference: normal, reduce: reduced }
}

// ---------------------------------------------------------------------------
// 3e. Spec #57 — domaine rows (one link, full-row target, 150 ms arrow)
// ---------------------------------------------------------------------------

async function domainRowPass(browser, publishedRoutes) {
  log("domaine-row pass (one link, full-row target, colour+transform arrow)")
  const published = new Set(publishedRoutes)
  const routes = ["/", "/domaines-activite"].filter((route) =>
    published.has(route)
  )
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "no-preference",
  })
  const page = await context.newPage()
  const byRoute = {}
  const findings = []

  const readRows = () => {
    const hooked = [...document.querySelectorAll('[data-slot="domain-row"]')]
    const rows =
      hooked.length > 0
        ? hooked
        : [...document.querySelectorAll("main li")].filter((item) => {
            const links = item.querySelectorAll(
              'a[href^="/domaines-activite/"]'
            )
            return links.length === 1 && Boolean(item.querySelector("h2, h3"))
          })

    return rows.map((row, index) => {
      row.scrollIntoView({ block: "center" })
      const links = [...row.querySelectorAll("a")]
      const link = links[0] ?? null
      const heading = row.querySelector("h2, h3")
      const arrow = row.querySelector('[data-icon="inline-end"]')
      const arrowStyle = arrow ? getComputedStyle(arrow) : null
      const rect = row.getBoundingClientRect()
      const hit = document.elementFromPoint(
        rect.right - 4,
        rect.top + rect.height / 2
      )
      const matrix =
        arrowStyle && arrowStyle.transform !== "none"
          ? new DOMMatrixReadOnly(arrowStyle.transform)
          : null
      return {
        index,
        rowTag: row.tagName.toLowerCase(),
        linkCount: links.length,
        linkHref: link?.getAttribute("href") ?? null,
        linkName: (link?.getAttribute("aria-label") ?? link?.textContent ?? "")
          .trim()
          .replace(/\s+/gu, " "),
        headingText: (heading?.textContent ?? "").trim().replace(/\s+/gu, " "),
        arrow: arrowStyle
          ? {
              transitionProperty: arrowStyle.transitionProperty,
              transitionDuration: arrowStyle.transitionDuration,
              offset: matrix ? Number(matrix.m41.toFixed(2)) : 0,
            }
          : null,
        farRightHitsLink:
          Boolean(link) && (hit === link || Boolean(link.contains(hit))),
        farRightTag: hit?.tagName?.toLowerCase() ?? null,
        width: Number(rect.width.toFixed(1)),
        height: Number(rect.height.toFixed(1)),
      }
    })
  }

  try {
    for (const route of routes) {
      await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" })
      await waitForFonts(page)
      const rows = await page.evaluate(readRows)
      byRoute[route] = rows
      if (rows.length === 0) {
        findings.push({
          route,
          key: "missing-rows",
          detail: "no domaine row found",
        })
        continue
      }
      rows.forEach((row) => {
        const problems = []
        if (row.linkCount !== 1) problems.push(`${row.linkCount} links`)
        if (!row.linkName || row.linkName !== row.headingText) {
          problems.push(
            `link name « ${row.linkName} » != heading « ${row.headingText} »`
          )
        }
        if (!row.farRightHitsLink) {
          problems.push(
            `far-right point hits <${row.farRightTag}> not the link`
          )
        }
        if (!row.arrow) {
          problems.push("no trailing data-icon=inline-end arrow")
        } else if (
          !row.arrow.transitionProperty.includes("transform") ||
          !row.arrow.transitionProperty.includes("color") ||
          !everyTimeIs(row.arrow.transitionDuration, 150)
        ) {
          problems.push(
            `arrow transition ${row.arrow.transitionProperty} / ${row.arrow.transitionDuration}`
          )
        }
        if (problems.length > 0) {
          findings.push({
            route,
            row: row.index,
            key: "row-contract",
            detail: problems.join("; "),
          })
        }
      })
    }
  } finally {
    await context.close()
  }

  record(
    "domaine rows are one full-row link with a 150 ms colour+transform arrow",
    findings
  )
  results.a11y.domainRows = { routes, byRoute, findings }
}

// ---------------------------------------------------------------------------
// 3f. Spec #57 — native drawer motion, scroll lock, targets, stagger, reduce
// ---------------------------------------------------------------------------

async function drawerMotionPass(browser) {
  log("drawer pass (240/160 ms, backdrop, scroll lock, 44 px, stagger, reduce)")

  const measureOn = (target) =>
    target.evaluate(() => {
      const dialog = document.querySelector("#menu-mobile")
      const trigger = document.querySelector("header button[aria-expanded]")
      const rubricLinks = [
        ...document.querySelectorAll(
          '#menu-mobile nav[aria-label="Navigation mobile"] > a'
        ),
      ]
      const utilityLinks = [
        ...document.querySelectorAll(
          '#menu-mobile nav[aria-label="Informations"] > a'
        ),
      ]
      const dialogStyle = getComputedStyle(dialog)
      const backdropStyle = getComputedStyle(dialog, "::backdrop")
      const rect = dialog.getBoundingClientRect()

      const probe = document.createElement("canvas")
      probe.width = 1
      probe.height = 1
      const paint = probe.getContext("2d", { willReadFrequently: true })
      paint.clearRect(0, 0, 1, 1)
      paint.fillStyle = "rgba(0, 0, 0, 0)"
      paint.fillStyle = backdropStyle.backgroundColor
      paint.fillRect(0, 0, 1, 1)
      const backdropAlpha = Number(
        (paint.getImageData(0, 0, 1, 1).data[3] / 255).toFixed(3)
      )

      return {
        open: dialog.open,
        dialogAnimationName: dialogStyle.animationName,
        dialogTransitionDuration: dialogStyle.transitionDuration,
        dialogTransitionProperty: dialogStyle.transitionProperty,
        dialogOpacity: dialogStyle.opacity,
        dialogDisplay: dialogStyle.display,
        dialogVisibility: dialogStyle.visibility,
        dialogWidth: Number(rect.width.toFixed(1)),
        dialogHeight: Number(rect.height.toFixed(1)),
        backdropOpacity: backdropStyle.opacity,
        backdropAlpha,
        backdropBackground: backdropStyle.backgroundColor,
        bodyOverflow: document.body.style.overflow,
        scrollLocked:
          getComputedStyle(document.documentElement).overflowY === "hidden",
        clientWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
        activeInsideDialog: dialog.contains(document.activeElement),
        activeTag: document.activeElement?.tagName.toLowerCase(),
        activeLabel: document.activeElement?.getAttribute("aria-label"),
        rubricDelays: rubricLinks.map(
          (link) => getComputedStyle(link).animationDelay
        ),
        rubricAnimationNames: rubricLinks.map(
          (link) => getComputedStyle(link).animationName
        ),
        utilityHeights: utilityLinks.map((link) =>
          Number(link.getBoundingClientRect().height.toFixed(1))
        ),
        triggerAriaExpanded: trigger?.getAttribute("aria-expanded"),
      }
    })

  const openDrawer = async (page) => {
    await page.locator("header button[aria-expanded]").click()
    await page.waitForFunction(
      () => document.querySelector("#menu-mobile")?.open === true,
      undefined,
      { timeout: 3_000 }
    )
  }

  const closeWithEscape = async (page) => {
    await page.keyboard.press("Escape")
    await page.waitForFunction(
      () => document.querySelector("#menu-mobile")?.open === false,
      undefined,
      { timeout: 3_000 }
    )
    await page.waitForTimeout(100)
    return page.evaluate(() => {
      const dialog = document.querySelector("#menu-mobile")
      const trigger = document.querySelector("header button[aria-expanded]")
      return {
        open: dialog?.open === true,
        ariaExpanded: trigger?.getAttribute("aria-expanded"),
        focusReturned: document.activeElement === trigger,
        activeTag: document.activeElement?.tagName.toLowerCase(),
        activeLabel: document.activeElement?.getAttribute("aria-label"),
      }
    })
  }

  // -- no-preference: asymmetric timing, backdrop, stagger, targets, Escape.
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: "no-preference",
    hasTouch: false,
  })
  const page = await context.newPage()
  const normal = {}
  try {
    await page.goto(`${baseUrl}/`, { waitUntil: "networkidle" })
    await waitForFonts(page)
    normal.closed = await measureOn(page)
    await openDrawer(page)
    await page.waitForTimeout(340)
    normal.open = await measureOn(page)
    await page.screenshot({
      path: path.join(SCREENS_DIR, "spec57-drawer-open-390.png"),
    })
    normal.afterEscape = await closeWithEscape(page)
  } finally {
    await context.close()
  }

  // -- reduce: no animation at all, but the drawer still opens and locks.
  const reducedContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
    hasTouch: false,
  })
  const reducedPage = await reducedContext.newPage()
  const reduced = {}
  try {
    await reducedPage.goto(`${baseUrl}/`, { waitUntil: "networkidle" })
    await waitForFonts(reducedPage)
    reduced.closed = await measureOn(reducedPage)
    await openDrawer(reducedPage)
    await reducedPage.waitForTimeout(120)
    reduced.open = await measureOn(reducedPage)
    reduced.afterEscape = await closeWithEscape(reducedPage)
  } finally {
    await reducedContext.close()
  }

  const findings = []
  const closedDurations = timesMs(normal.closed.dialogTransitionDuration)
  const openDurations = timesMs(normal.open.dialogTransitionDuration)
  const timingOk =
    closedDurations.length > 0 &&
    closedDurations.every((time) => Math.abs(time - 160) <= 2) &&
    openDurations.length > 0 &&
    openDurations.every((time) => Math.abs(time - 240) <= 2) &&
    normal.open.dialogTransitionProperty.includes("display") &&
    normal.open.dialogTransitionProperty.includes("overlay")
  if (!timingOk) {
    findings.push({
      key: "timing",
      detail: `expected 240 ms open / 160 ms close with display+overlay, got open ${normal.open.dialogTransitionDuration} (${normal.open.dialogTransitionProperty}), closed ${normal.closed.dialogTransitionDuration}`,
    })
  }
  const backdropVisible =
    Number(normal.open.backdropOpacity) >= 0.99 &&
    normal.open.backdropAlpha > 0.1
  const dialogVisible =
    normal.open.open &&
    Number(normal.open.dialogOpacity) >= 0.99 &&
    normal.open.dialogDisplay !== "none" &&
    normal.open.dialogVisibility === "visible" &&
    normal.open.dialogWidth > 0 &&
    normal.open.dialogHeight > 0
  if (!backdropVisible || !dialogVisible) {
    findings.push({
      key: "visibility",
      detail: `the open dialog and its backdrop must be visible, got ${JSON.stringify({ backdropVisible, dialogVisible, open: normal.open })}`,
    })
  }
  if (
    normal.open.clientWidth !== normal.closed.clientWidth ||
    !normal.open.scrollLocked
  ) {
    findings.push({
      key: "scroll-lock",
      detail: `expected an unchanged clientWidth with html scroll locked, got closed ${normal.closed.clientWidth} -> open ${normal.open.clientWidth}, locked=${normal.open.scrollLocked}`,
    })
  }
  if (!normal.open.activeInsideDialog) {
    findings.push({
      key: "focus",
      detail: `focus must move inside the drawer, got ${normal.open.activeTag}`,
    })
  }
  if (
    normal.afterEscape.open !== false ||
    normal.afterEscape.ariaExpanded !== "false" ||
    normal.afterEscape.focusReturned !== true
  ) {
    findings.push({
      key: "escape",
      detail: `Escape must close the drawer and return focus to the trigger, got ${JSON.stringify(normal.afterEscape)}`,
    })
  }

  const utilityHeights = normal.open.utilityHeights
  if (
    utilityHeights.length === 0 ||
    utilityHeights.some((height) => height < 43.5)
  ) {
    findings.push({
      key: "utility-targets",
      detail: `drawer utility links need >= 44 px rendered height, got ${JSON.stringify(utilityHeights)}`,
    })
  }
  const delays = normal.open.rubricDelays.map(
    (value) => timesMs(value)[0] ?? Number.NaN
  )
  const staggerOk =
    delays.length >= 4 &&
    Math.abs(delays[0]) <= 1 &&
    delays.slice(1, 4).every((delay, index) => {
      return Math.abs(delay - (index + 1) * 35) <= 2
    })
  if (!staggerOk) {
    findings.push({
      key: "stagger",
      detail: `drawer rubrique links need 35 ms staggered delays, got ${JSON.stringify(normal.open.rubricDelays)}`,
    })
  }

  const reducedFindings = []
  const reducedTiming = timesMs(reduced.open.dialogTransitionDuration)
  const reducedStill =
    reduced.open.open &&
    Number(reduced.open.dialogOpacity) >= 0.99 &&
    reduced.open.dialogDisplay !== "none" &&
    reduced.open.activeInsideDialog &&
    reduced.open.clientWidth === reduced.closed.clientWidth
  if (
    reduced.open.dialogAnimationName !== "none" ||
    reduced.open.rubricAnimationNames.some((name) => name !== "none") ||
    reducedTiming.length === 0 ||
    reducedTiming.some((time) => time !== 0) ||
    !reducedStill
  ) {
    reducedFindings.push({
      key: "reduced-drawer",
      detail: `under reduce the drawer must have animation-name none and 0 s transitions but still open, got ${JSON.stringify(reduced)}`,
    })
  }

  record(
    "drawer opens with dialog+backdrop visible in 240 ms, closes in 160 ms",
    findings.filter((finding) => ["timing", "visibility"].includes(finding.key))
  )
  record(
    "drawer scroll lock, focus, Escape return and stagger/44 px targets",
    findings.filter(
      (finding) => !["timing", "visibility"].includes(finding.key)
    )
  )
  record("reduced motion opens the drawer with no animation", reducedFindings)
  results.a11y.drawer = { noPreference: normal, reduce: reduced }
}

// ---------------------------------------------------------------------------
// 3g. Spec #57 — Contact copy-address micro-interaction
// ---------------------------------------------------------------------------

const CONTACT_ROUTE = "/contact"
const CONTACT_ADDRESS = "contact@hay2010.ma"

async function contactCopyPass(browser, publishedRoutes) {
  log("contact copy-address pass (clipboard, live region, no storage)")
  if (!publishedRoutes.includes(CONTACT_ROUTE)) {
    record("contact copy-address micro-interaction", [
      {
        route: CONTACT_ROUTE,
        key: "missing-route",
        detail: "route not published",
      },
    ])
    return
  }

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "no-preference",
    permissions: ["clipboard-read", "clipboard-write"],
  })
  const page = await context.newPage()
  const pageErrors = []
  page.on("pageerror", (error) => pageErrors.push(error.message))
  const byRoute = {}
  const findings = []

  try {
    await page.goto(`${baseUrl}${CONTACT_ROUTE}`, { waitUntil: "networkidle" })
    await waitForFonts(page)

    const primary = await page.evaluate((address) => {
      const anchors = [
        ...document.querySelectorAll(`main a[href="mailto:${address}"]`),
      ]
      const anchor = anchors.find(
        (candidate) => (candidate.textContent ?? "").trim() === address
      )
      const label = anchor
        ? (() => {
            const rect = anchor.getBoundingClientRect()
            const hit = document.elementFromPoint(
              rect.left + rect.width / 2,
              rect.top + rect.height / 2
            )
            return {
              href: anchor.getAttribute("href"),
              text: (anchor.textContent ?? "").trim(),
              height: Number(rect.height.toFixed(1)),
              clickable: hit === anchor || anchor.contains(hit),
            }
          })()
        : null
      return {
        anchors: anchors.length,
        exactTextAnchor: label,
        formControls: document.querySelectorAll(
          "main form, main input, main textarea, main select"
        ).length,
      }
    }, CONTACT_ADDRESS)

    if (
      !primary.exactTextAnchor ||
      primary.exactTextAnchor.href !== `mailto:${CONTACT_ADDRESS}` ||
      primary.exactTextAnchor.text !== CONTACT_ADDRESS
    ) {
      findings.push({
        route: CONTACT_ROUTE,
        key: "primary-mailto",
        detail: `expected a bare mailto:${CONTACT_ADDRESS} anchor whose visible text is the address, got ${JSON.stringify(primary)}`,
      })
    }
    if (primary.formControls !== 0) {
      findings.push({
        route: CONTACT_ROUTE,
        key: "form-control",
        detail: `the contact page must stay form-free, got ${primary.formControls} form control(s)`,
      })
    }

    // The confirmation is observable through the polite status region, not
    // through the accessible name: #65 keeps both labels in the DOM for the
    // crossfade, and the review fix keeps the name stable so the button is not
    // announced twice.
    const initial = await page.evaluate(() => {
      const nameOf = (element) =>
        (element.getAttribute("aria-label") ?? element.textContent ?? "")
          .trim()
          .replace(/\s+/gu, " ")
      const buttons = [...document.querySelectorAll("main button")]
      const button = buttons.find((candidate) =>
        /Copier l['’]adresse/iu.test(nameOf(candidate))
      )
      return {
        count: buttons.length,
        found: Boolean(button),
        idleName: button ? nameOf(button) : null,
        type: button?.getAttribute("type") ?? null,
        tag: button?.tagName.toLowerCase() ?? null,
        insideForm: button ? Boolean(button.closest("form")) : null,
        dataState: button?.getAttribute("data-copy-state") ?? null,
        livePolite: [...document.querySelectorAll('[aria-live="polite"]')].map(
          (element) => (element.textContent ?? "").trim()
        ),
        storage: {
          localStorageLength: localStorage.length,
          sessionStorageLength: sessionStorage.length,
          cookie: document.cookie,
        },
      }
    })

    if (!initial.found) {
      findings.push({
        route: CONTACT_ROUTE,
        key: "copy-button-missing",
        detail:
          "no « Copier l’adresse » button (type=button) beside the mailto action",
      })
      byRoute[CONTACT_ROUTE] = { primary, initial }
    } else {
      if (
        initial.type !== "button" ||
        initial.tag !== "button" ||
        initial.insideForm
      ) {
        findings.push({
          route: CONTACT_ROUTE,
          key: "copy-button-shape",
          detail: `expected a type="button" button outside any form, got ${JSON.stringify(initial)}`,
        })
      }

      const clickedAt = Date.now()
      await page
        .getByRole("button", { name: /Copier l.adresse/iu })
        .first()
        .click()
      await page.waitForFunction(
        () => {
          const button = document.querySelector(
            "main button[data-copy-button]"
          )
          const region = document.querySelector("main [data-copy-status]")
          return (
            button?.getAttribute("data-copy-state") === "copied" &&
            /Adresse copi[ée]e/iu.test(region?.textContent ?? "")
          )
        },
        undefined,
        { timeout: 3_000 }
      )
      const shownAfter = Date.now() - clickedAt

      const state = await page.evaluate(async (address) => {
        const nameOf = (element) =>
          (element.getAttribute("aria-label") ?? element.textContent ?? "")
            .trim()
            .replace(/\s+/gu, " ")
        const buttons = [...document.querySelectorAll("main button")]
        const button = buttons.find((candidate) => {
          const name = nameOf(candidate)
          return (
            /Copier l['’]adresse|Adresse copi[ée]e/iu.test(name) ||
            candidate.hasAttribute("data-copy-button")
          )
        })
        const label = button ? nameOf(button) : null
        const stableName =
          Boolean(label) &&
          /Copier l['’]adresse/iu.test(label) &&
          !/Adresse copi[ée]e/iu.test(label)
        const namesMailbox = Boolean(label && label.includes(address))
        const copyState = button?.getAttribute("data-copy-state") ?? null
        const liveRegions = [...document.querySelectorAll("[aria-live]")].map(
          (element) => ({
            politeness: element.getAttribute("aria-live"),
            text: (element.textContent ?? "").trim().replace(/\s+/gu, " "),
          })
        )
        let clipboard = null
        try {
          clipboard = await navigator.clipboard.readText()
        } catch (error) {
          clipboard = `error:${error?.name ?? String(error)}`
        }
        return {
          label,
          stableName,
          namesMailbox,
          copyState,
          liveRegions,
          clipboard,
          address,
          localStorageLength: localStorage.length,
          sessionStorageLength: sessionStorage.length,
          cookie: document.cookie,
        }
      }, CONTACT_ADDRESS)

      const politeRegion = state.liveRegions.find(
        (region) => region.politeness === "polite"
      )
      if (!state.stableName || !state.namesMailbox) {
        findings.push({
          route: CONTACT_ROUTE,
          key: "confirmation-label",
          detail: `the accessible name must stay stable and name the mailbox after the click (the polite region owns the confirmation), got « ${state.label} »`,
        })
      }
      if (
        !politeRegion ||
        !/Adresse copi[ée]e/iu.test(politeRegion.text) ||
        /Copier l['’]adresse/iu.test(politeRegion.text)
      ) {
        findings.push({
          route: CONTACT_ROUTE,
          key: "live-region",
          detail: `an aria-live="polite" region must announce the confirmation, got ${JSON.stringify(state.liveRegions)}`,
        })
      }
      if (state.clipboard !== CONTACT_ADDRESS) {
        findings.push({
          route: CONTACT_ROUTE,
          key: "clipboard",
          detail: `navigator.clipboard.readText() must equal ${CONTACT_ADDRESS}, got ${JSON.stringify(state.clipboard)}`,
        })
      }
      for (const [key, value] of [
        ["localStorage", state.localStorageLength],
        ["sessionStorage", state.sessionStorageLength],
      ]) {
        if (value !== 0) {
          findings.push({
            route: CONTACT_ROUTE,
            key: "storage",
            detail: `${key}.length must stay 0, got ${value}`,
          })
        }
      }
      if (
        state.cookie !== "" ||
        initial.storage.cookie !== "" ||
        initial.storage.localStorageLength !== 0 ||
        initial.storage.sessionStorageLength !== 0
      ) {
        findings.push({
          route: CONTACT_ROUTE,
          key: "storage-before",
          detail: `no cookie or storage may exist before/after the click, got ${JSON.stringify({ before: initial.storage, after: state })}`,
        })
      }

      await page.waitForFunction(
        () => {
          const button = document.querySelector(
            "main button[data-copy-button]"
          )
          const region = document.querySelector("main [data-copy-status]")
          return (
            button?.getAttribute("data-copy-state") === "idle" &&
            (region?.textContent ?? "").trim() === ""
          )
        },
        undefined,
        { timeout: 4_000 }
      )
      const resetAfter = Date.now() - clickedAt
      const afterReset = await page.evaluate(() => {
        const nameOf = (element) =>
          (element.getAttribute("aria-label") ?? element.textContent ?? "")
            .trim()
            .replace(/\s+/gu, " ")
        const button = document.querySelector("main button[data-copy-button]")
        const region = document.querySelector("main [data-copy-status]")
        return {
          label: button ? nameOf(button) : null,
          status: (region?.textContent ?? "").trim().replace(/\s+/gu, " "),
        }
      })
      if (
        resetAfter > 2_600 ||
        !afterReset.label ||
        !/Copier l['’]adresse/iu.test(afterReset.label) ||
        afterReset.status !== ""
      ) {
        findings.push({
          route: CONTACT_ROUTE,
          key: "reset",
          detail: `the confirmation must clear within ~2.2 s without renaming the button, got ${resetAfter} ms, name « ${afterReset.label} » and status « ${afterReset.status} »`,
        })
      }
      byRoute[CONTACT_ROUTE] = {
        primary,
        initial,
        state,
        shownAfter,
        resetAfter,
        resetLabel: afterReset.label,
        resetStatus: afterReset.status,
      }
    }

    if (pageErrors.length > 0) {
      findings.push({
        route: CONTACT_ROUTE,
        key: "page-error",
        detail: `the copy interaction threw: ${pageErrors.join(" | ")}`,
      })
    }
  } finally {
    await context.close()
  }

  record("contact copy-address micro-interaction", findings)
  results.a11y.contactCopy = { byRoute, findings }
}

// ---------------------------------------------------------------------------
// 3h. Spec #57 — inner-page gutter cohesion + long unbreakable copy
// ---------------------------------------------------------------------------

const GUTTER_VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
]

async function gutterCohesionPass(browser, publishedRoutes) {
  log(
    "gutter cohesion pass (header vs max-w-page main containers, 1440/768/390)"
  )
  const byRoute = {}
  const findings = []
  const longWordResults = {}
  const longWordFindings = []

  for (const viewport of GUTTER_VIEWPORTS) {
    const context = await browser.newContext({
      viewport,
      reducedMotion: "reduce",
    })
    const page = await context.newPage()
    try {
      for (const route of publishedRoutes) {
        await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" })
        await waitForFonts(page)
        const measured = await page.evaluate(() => {
          const contentLeft = (element) => {
            const style = getComputedStyle(element)
            const rect = element.getBoundingClientRect()
            return Number(
              (
                rect.left +
                Number.parseFloat(style.paddingLeft) +
                Number.parseFloat(style.borderLeftWidth || "0")
              ).toFixed(2)
            )
          }
          const header = document.querySelector("header")
          const headerCandidates = header
            ? [header, ...header.querySelectorAll("div")]
            : []
          const headerContainer =
            headerCandidates.find((element) => {
              const style = getComputedStyle(element)
              return (
                style.maxWidth === "1440px" &&
                element.getBoundingClientRect().width > 0
              )
            }) ??
            header?.querySelector("div") ??
            null

          const main = document.querySelector("main")
          const containers = []
          if (main) {
            for (const element of [main, ...main.querySelectorAll("*")]) {
              const style = getComputedStyle(element)
              if (style.maxWidth !== "1440px") continue
              const rect = element.getBoundingClientRect()
              if (rect.width <= 0) continue
              containers.push({
                tag: element.tagName.toLowerCase(),
                className: String(element.className ?? "").slice(0, 100),
                borderLeft: Number(rect.left.toFixed(2)),
                contentLeft: contentLeft(element),
                paddingLeft: style.paddingLeft,
                width: Number(rect.width.toFixed(1)),
              })
            }
          }
          return {
            header: headerContainer
              ? {
                  contentLeft: contentLeft(headerContainer),
                  borderLeft: Number(
                    headerContainer.getBoundingClientRect().left.toFixed(2)
                  ),
                }
              : null,
            containers: containers.slice(0, 24),
            containerCount: containers.length,
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
          }
        })

        byRoute[`${route}@${viewport.width}`] = measured
        if (!measured.header) {
          findings.push({
            route,
            width: viewport.width,
            key: "header-missing",
            detail: "no header inner container found",
          })
          continue
        }
        if (measured.containerCount === 0) {
          findings.push({
            route,
            width: viewport.width,
            key: "main-container-missing",
            detail:
              "no <main> element computes max-width: 1440px (the page shell is still on a local width/padding ladder)",
          })
          continue
        }
        for (const container of measured.containers) {
          const gap = edgeGap(
            measured.header.contentLeft,
            container.contentLeft
          )
          if (gap > 1) {
            findings.push({
              route,
              width: viewport.width,
              key: "gutter-gap",
              detail: `<${container.tag} class="${container.className}"> content starts ${gap}px from the header container (header ${measured.header.contentLeft}px, main ${container.contentLeft}px, padding ${container.paddingLeft})`,
            })
          }
        }
      }

      if (viewport.width === 390) {
        for (const route of publishedRoutes) {
          if (route === "/") continue
          await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" })
          await waitForFonts(page)
          const injected = await page.evaluate(() => {
            const heading = document.querySelector("main h1, main h2")
            if (!heading) return { found: false }
            const original = heading.textContent ?? ""
            heading.textContent = `${original} ${"spécimen".repeat(30)}`
            return { found: true, original }
          })
          if (!injected.found) {
            longWordFindings.push({
              route,
              key: "heading-missing",
              detail: "no main h1/h2 to stress",
            })
            continue
          }
          await page.waitForTimeout(120)
          const overflow = await page.evaluate(() => ({
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
          }))
          longWordResults[route] = overflow
          if (overflow.scrollWidth > overflow.clientWidth) {
            longWordFindings.push({
              route,
              key: "overflow",
              detail: `a long unbreakable heading widened the page: ${overflow.scrollWidth} > ${overflow.clientWidth}`,
            })
          }
          await page.evaluate((original) => {
            const heading = document.querySelector("main h1, main h2")
            if (heading) heading.textContent = original
          }, injected.original)
        }
      }
    } finally {
      await context.close()
    }
  }

  record(
    "inner-page gutters match the header container (<= 1 px, 1440/768/390)",
    findings
  )
  record(
    "long unbreakable heading copy does not widen inner pages at 390 px",
    longWordFindings
  )
  results.a11y.gutters = { byRoute, findings, longWordResults }
}

// ---------------------------------------------------------------------------
// 3i. Spec #57 — 404 recovery links
// ---------------------------------------------------------------------------

async function notFoundRecoveryPass(browser) {
  log(
    "404 recovery pass (RowList rows: whole-row links, 44 px rows, arrows, no buttons)"
  )
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  })
  const page = await context.newPage()
  const measured = {}
  const findings = []

  try {
    const response = await page.goto(
      `${baseUrl}/cette-adresse-nexiste-pas-spec57`,
      { waitUntil: "networkidle" }
    )
    measured.status = response?.status() ?? null
    await waitForFonts(page)
    measured.page = await page.evaluate(() => {
      const main = document.querySelector("main")
      const nav = main?.querySelector('nav[aria-label="Retour aux rubriques"]')
      const links = [...(nav?.querySelectorAll("a[href]") ?? [])]
      const rows = [
        ...(nav?.querySelectorAll('[data-slot="domain-row"]') ?? []),
      ]
      return {
        mainFound: Boolean(main),
        mainButtons: main ? main.querySelectorAll("button").length : null,
        navFound: Boolean(nav),
        rowCount: rows.length,
        links: links.map((link) => {
          // #156: the recovery list is the shared RowList. A row is one
          // whole-row link: the title anchor stretches its ::after over the
          // row, so the row — not the 25 px inline text box — is the target.
          const row =
            link.closest('[data-slot="domain-row"]') ?? link.closest("li")
          const rect = (row ?? link).getBoundingClientRect()
          const heading = row?.querySelector("h2, h3")
          const hit = row
            ? document.elementFromPoint(
                rect.right - 4,
                rect.top + rect.height / 2
              )
            : null
          return {
            tag: link.tagName.toLowerCase(),
            href: link.getAttribute("href"),
            text: (link.textContent ?? "").trim().replace(/\s+/gu, " "),
            rowHeight: Number(rect.height.toFixed(1)),
            rowWidth: Number(rect.width.toFixed(1)),
            linkCount: row ? row.querySelectorAll("a[href]").length : null,
            headingText: (heading?.textContent ?? "")
              .trim()
              .replace(/\s+/gu, " "),
            farRightHitsLink:
              Boolean(link) && (hit === link || Boolean(link.contains(hit))),
            trailingArrow: Boolean(
              (row ?? link).querySelector('[data-icon="inline-end"]')
            ),
          }
        }),
      }
    })
  } finally {
    await context.close()
  }

  if (measured.status !== 404) {
    findings.push({
      key: "status",
      detail: `an unknown route must answer 404, got ${measured.status}`,
    })
  }
  if (!measured.page?.mainFound) {
    findings.push({ key: "main", detail: "the 404 document has no <main>" })
  }
  if (measured.page?.mainButtons !== 0) {
    findings.push({
      key: "buttons",
      detail: `<main> must contain zero <button>, got ${measured.page?.mainButtons}`,
    })
  }
  if (!measured.page?.navFound || measured.page?.links.length === 0) {
    findings.push({
      key: "links",
      detail:
        'no recovery links found in main nav[aria-label="Retour aux rubriques"]',
    })
  }
  if (measured.page?.rowCount !== measured.page?.links.length) {
    findings.push({
      key: "rows",
      detail: `${measured.page?.rowCount} RowList rows for ${measured.page?.links.length} recovery links`,
    })
  }
  for (const link of measured.page?.links ?? []) {
    const problems = []
    if (link.tag !== "a") problems.push(`<${link.tag}> is not an anchor`)
    if (link.rowHeight < 43.5) {
      problems.push(`rendered row height ${link.rowHeight}px < 44px`)
    }
    if (link.linkCount !== 1) {
      problems.push(`${link.linkCount} links in the row, expected one`)
    }
    if (link.text !== link.headingText) {
      problems.push(
        `link name « ${link.text} » != row title « ${link.headingText} »`
      )
    }
    if (!link.farRightHitsLink) {
      problems.push("the far-right point of the row is not the link")
    }
    if (!link.trailingArrow) {
      problems.push("no data-icon=inline-end trailing arrow")
    }
    if (problems.length > 0) {
      findings.push({
        href: link.href,
        text: link.text,
        key: "recovery-link",
        detail: problems.join("; "),
      })
    }
  }

  record(
    "404 recovery rows are 44 px whole-row links with trailing arrows and no buttons",
    findings
  )
  results.a11y.notFound = measured
}

// ---------------------------------------------------------------------------
// 4. Layout stability (CLS) + same-origin request audit
// ---------------------------------------------------------------------------

const CLS_INIT_SCRIPT = () => {
  window.__cls = 0
  window.__shifts = []
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (entry.hadRecentInput) continue
      window.__cls += entry.value
      window.__shifts.push({
        value: Number(entry.value.toFixed(4)),
        startTime: Math.round(entry.startTime),
      })
    }
  }).observe({ type: "layout-shift", buffered: true })
}

const CLS_WIDTHS = [390, 1280, 1440]

async function stabilityPass(browser, publishedRoutes) {
  log(
    "CLS pass (PerformanceObserver at 390/1280/1440 on every published route) + same-origin requests"
  )
  const cls = {}
  const network = {}
  const failures = []
  const externalFailures = []
  const failedRequests = []

  for (const width of CLS_WIDTHS) {
    const context = await browser.newContext({
      viewport: { width, height: width < 768 ? 844 : 900 },
    })
    cls[width] = {}
    try {
      for (const route of publishedRoutes) {
        const page = await context.newPage()
        /** @type {string[]} */
        const requested = []
        /** @type {string[]} */
        const failed = []
        page.on("request", (request) => requested.push(request.url()))
        page.on("requestfailed", (request) =>
          failed.push(`${request.url()} (${request.failure()?.errorText ?? "?"})`)
        )
        await page.addInitScript(CLS_INIT_SCRIPT)
        try {
          await page.goto(`${baseUrl}${route}`, { waitUntil: "load" })
          await waitForFonts(page)
          // Cover late font/image shifts beyond the 500 ms input window.
          await page.waitForTimeout(2_500)
          const measured = await page.evaluate(() => ({
            cls: Number(window.__cls.toFixed(4)),
            shifts: window.__shifts,
          }))
          cls[width][route] = measured
          if (measured.cls >= 0.1) {
            failures.push({
              width,
              route,
              cls: measured.cls,
              shifts: measured.shifts,
            })
          }
          if (width === 390) {
            const external = requested.filter(
              (url) => !url.startsWith(baseUrl) && !url.startsWith("data:")
            )
            network[route] = {
              requests: requested.length,
              external,
              failed,
            }
            externalFailures.push(...external.map((url) => ({ route, url })))
            failedRequests.push(...failed.map((url) => ({ route, url })))
          }
        } finally {
          await page.close()
        }
      }
    } finally {
      await context.close()
    }
  }

  record(
    "CLS under 0.1 at 390/1280/1440 px on every published route",
    failures
  )
  record("no third-party request on any published route", externalFailures)
  record("no failed request on any published route", failedRequests)
  results.a11y.cls = cls
  results.a11y.network = network
}

// ---------------------------------------------------------------------------
// 5. Breakpoints 360 / 390 / 768 / 1024 / 1280 / 1440
// ---------------------------------------------------------------------------

const BREAKPOINT_WIDTHS = [360, 390, 768, 1024, 1280, 1440]
const SCREENSHOT_ROUTES = ["/", "/realisations"]

async function breakpointsPass(browser, publishedRoutes) {
  log(
    "breakpoint pass (360/390/768/1024/1280/1440: no horizontal overflow, screenshots)"
  )
  const overflow = {}
  const failures = []

  for (const width of BREAKPOINT_WIDTHS) {
    const context = await browser.newContext({
      viewport: { width, height: width < 768 ? 800 : 900 },
      reducedMotion: "reduce",
    })
    try {
      for (const route of publishedRoutes) {
        const page = await context.newPage()
        try {
          await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" })
          await waitForFonts(page)
          const measured = await page.evaluate(() => ({
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
          }))
          overflow[`${route}@${width}`] = measured
          if (measured.scrollWidth > measured.clientWidth) {
            failures.push({ route, width, ...measured })
          }
        } finally {
          await page.close()
        }
      }

      for (const route of SCREENSHOT_ROUTES) {
        const page = await context.newPage()
        try {
          await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" })
          await waitForFonts(page)
          const slug =
            route === "/"
              ? "accueil"
              : route.replace(/^\//u, "").replace(/\//gu, "-")
          await page.screenshot({
            path: path.join(SCREENS_DIR, `${slug}-${width}.png`),
            fullPage: true,
            animations: "disabled",
          })
        } finally {
          await page.close()
        }
      }
    } finally {
      await context.close()
    }
  }

  record("no horizontal overflow at 360/390/768/1024/1280/1440 px", failures)
  results.a11y.breakpoints = {
    widths: BREAKPOINT_WIDTHS,
    screenshotRoutes: SCREENSHOT_ROUTES,
    overflow,
    findings: failures,
  }
}

// ---------------------------------------------------------------------------
// 5b. Claim line caps — trame §4 (two lines at 1440, three at 390)
// ---------------------------------------------------------------------------

const CLAIM_VIEWPORTS = [
  { width: 390, maxLines: 3 },
  { width: 1440, maxLines: 2 },
]

async function claimCapPass(browser, publishedRoutes) {
  log(
    "claim cap pass (3 lines at 390, 2 lines at 1440: every section-band claim and the homepage h1)"
  )
  const measured = {}
  const failures = []

  for (const { width, maxLines } of CLAIM_VIEWPORTS) {
    const context = await browser.newContext({
      viewport: { width, height: width < 768 ? 844 : 900 },
      reducedMotion: "reduce",
    })
    try {
      for (const route of publishedRoutes) {
        const page = await context.newPage()
        try {
          await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" })
          await waitForFonts(page)
          const claims = await page.evaluate(
            (selector) =>
              [...document.querySelectorAll(selector)].map((element) => {
                const style = getComputedStyle(element)
                const lineHeight = Number.parseFloat(style.lineHeight)
                const blockSize = element.getBoundingClientRect().height
                return {
                  text: (element.textContent ?? "")
                    .trim()
                    .replace(/\s+/gu, " ")
                    .slice(0, 96),
                  lines:
                    lineHeight > 0 ? Math.round(blockSize / lineHeight) : 0,
                  lineHeight: Number(lineHeight.toFixed(2)),
                  lineClamp: style.webkitLineClamp,
                }
              }),
            route === "/"
              ? '[data-slot="section-band-claim"], main h1'
              : '[data-slot="section-band-claim"]'
          )
          measured[`${route}@${width}`] = claims
          for (const claim of claims) {
            if (claim.lines > maxLines) {
              failures.push({ route, width, maxLines, ...claim })
            }
          }
        } finally {
          await page.close()
        }
      }
    } finally {
      await context.close()
    }
  }

  record("claims cap at 2 lines (1440) and 3 lines (390)", failures)
  results.a11y.claimCaps = measured
}

// ---------------------------------------------------------------------------
// 6. axe-core rule scan (WCAG 2.0/2.1 A/AA)
// ---------------------------------------------------------------------------

const AXE_VIEWPORTS = [
  { label: "mobile", width: 390, height: 844 },
  { label: "tablet", width: 768, height: 1024 },
  { label: "desktop", width: 1440, height: 900 },
]

async function axePass(browser, publishedRoutes) {
  log(
    "axe-core pass (WCAG 2.0/2.1 A/AA, every published route, mobile/tablet/desktop, reduced motion)"
  )
  const byViewport = {}
  const violations = []

  for (const viewport of AXE_VIEWPORTS) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      reducedMotion: "reduce",
    })
    const byRoute = {}
    try {
      for (const route of publishedRoutes) {
        const page = await context.newPage()
        try {
          await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" })
          await waitForFonts(page)
          await page.addScriptTag({ path: AXE_BIN })
          const result = await page.evaluate(async () =>
            window.axe.run(document, {
              runOnly: {
                type: "tag",
                values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
              },
            })
          )
          byRoute[route] = {
            passes: result.passes.length,
            incomplete: result.incomplete.length,
            violations: result.violations.map((violation) => ({
              id: violation.id,
              impact: violation.impact,
              help: violation.help,
              nodes: violation.nodes.length,
            })),
            incompleteRules: result.incomplete.map((item) => item.id),
            incompleteNodes: result.incomplete.map((item) => ({
              id: item.id,
              impact: item.impact,
              nodes: item.nodes.length,
              targets: item.nodes.slice(0, 4).map((node) => node.target),
              html: item.nodes[0]?.html?.slice(0, 200) ?? null,
            })),
          }
          for (const violation of result.violations) {
            violations.push({
              viewport: `${viewport.label} ${viewport.width}x${viewport.height}`,
              route,
              ...violation,
            })
          }
        } finally {
          await page.close()
        }
      }
    } finally {
      await context.close()
    }
    byViewport[`${viewport.label}@${viewport.width}x${viewport.height}`] =
      byRoute
  }

  record(
    "axe-core WCAG 2.0/2.1 A/AA violations (mobile/tablet/desktop)",
    violations
  )
  results.a11y.axe = { viewports: AXE_VIEWPORTS, byViewport }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

let browser = null
/** @type {{ stop: () => Promise<void> } | null} */
let server = null

try {
  if (reuseBaseUrl) {
    log(`auditing the already-running server at ${baseUrl}`)
  } else if (skipBuild) {
    log(`reusing the existing .next build on ${baseUrl}`)
    server = await startServer({ scenario: SCENARIO, baseUrl })
  } else {
    buildScenario(SCENARIO, baseUrl)
    server = await startServer({ scenario: SCENARIO, baseUrl })
  }

  fs.mkdirSync(SCREENS_DIR, { recursive: true })

  results.meta = {
    ticket: 33,
    spec: 57,
    scenario: SCENARIO,
    commit: currentCommit(),
    timestamp: timestamp(),
    node: process.version,
    playwrightCore: packageVersion("playwright-core"),
    axeCore: packageVersion("axe-core"),
    chrome: CHROME_BIN,
    baseUrl,
    method:
      "production build served with `next start`; Chromium launched by playwright-core " +
      "(executablePath = cached Playwright Chromium 1255); every assertion runs against " +
      "the served artefact, never the dev server.",
  }

  browser = await launchBrowser()
  results.meta.chromiumVersion = browser.version()
  log(
    `Chromium ${browser.version()} (playwright-core ${results.meta.playwrightCore})`
  )

  await servedHtmlAudit()
  await keyboardPass(browser)
  await motionPass(browser)
  const publishedRoutes = [
    ...new Set((await fetchSitemapPaths(baseUrl)).map((route) => route)),
  ]
  await skipLinkStabilityPass(browser)
  await ctaContrastPass(browser, publishedRoutes)
  await arrowMotionPass(browser)
  await domainRowPass(browser, publishedRoutes)
  await drawerMotionPass(browser)
  await contactCopyPass(browser, publishedRoutes)
  await gutterCohesionPass(browser, publishedRoutes)
  await notFoundRecoveryPass(browser)
  await stabilityPass(browser, publishedRoutes)
  await breakpointsPass(browser, publishedRoutes)
  await claimCapPass(browser, publishedRoutes)
  await axePass(browser, publishedRoutes)

  results.pass = checks.every((check) => check.findings.length === 0)
  results.checks = checks
  writeJson(path.join(AUDIT_DIR, "audit-results.json"), results)

  const failed = checks.filter((check) => check.findings.length > 0)
  log(
    `${checks.length - failed.length}/${checks.length} audit checks passed — evidence ` +
      `${relative(path.join(AUDIT_DIR, "audit-results.json"))}`
  )
  for (const check of checks) {
    log(`  ${check.findings.length === 0 ? "PASS" : "FAIL"} ${check.label}`)
  }
  if (failed.length > 0) {
    assertNoFindings(failed)
  }
} finally {
  if (browser) await browser.close()
  if (server) await server.stop()
}

process.exitCode = 0
