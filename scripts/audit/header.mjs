#!/usr/bin/env node
/**
 * Header audit — the browser half of the one-navbar and solid-bar contracts.
 *
 * `tests/http/header.test.ts` proves the served stylesheet carries the
 * mechanism: the header is an inline-size container, the pill/trigger swap and
 * the CTA label swap are `@container` queries, the pad is one clamp, the arrow
 * transitions `translate`, press opacity lives outside the reduce block, and
 * the bar is the solid, sticky 4.75 rem surface of ADR-0007 / trame §2 with its
 * hairline only after scroll. This script proves the consequences those tests
 * cannot see: what the browser computes, where the boxes land, the scroll
 * hairline, the focus order and focus rings, what animates on hover and press,
 * the no-JS drawer, the 200 % text switch, and that axe stays clean.
 *
 * The audit is NOT a merge gate: `npm test` remains the single HTTP suite and
 * stays browser-free. Evidence is written to
 * `docs/build/p1-audit/header-results.json` and the header screenshots under
 * `docs/build/p1-audit/screens/`; `docs/build/header-css-audit.md` cites both.
 *
 * Usage:
 *   node scripts/audit/header.mjs                 # build p1, serve on 3133, audit
 *   node scripts/audit/header.mjs --no-build      # reuse the existing .next
 *   node scripts/audit/header.mjs --base-url URL  # audit an already-running server
 *
 * `--base-url` is for a production server only; the dev server is not evidence.
 * On this Mac, Chrome is not installed from Playwright:
 *   CHROME_BIN=/Applications/Opera.app/Contents/MacOS/Opera node scripts/audit/header.mjs
 */
import fs from "node:fs"
import path from "node:path"

import { chromium } from "playwright-core"

import {
  AUDIT_DIR,
  AXE_BIN,
  CHROME_BIN,
  DEFAULT_SITE_PORT,
  SCREENS_DIR,
  assertNoFindings,
  buildScenario,
  currentCommit,
  run,
  isPortServing,
  log,
  packageVersion,
  relative,
  startServer,
  timestamp,
  writeJson,
} from "./lib.mjs"

const SCENARIO = "p1"

/** Matches the container-query thresholds at the default 16 px root. */
const NAV_MIN_WIDTH = 1024
const LABEL_MIN_WIDTH = 640

/** The width matrix from the handoff, on three routes plus the 404 shell. */
const WIDTHS = [320, 375, 639, 640, 768, 1023, 1024, 1280, 1440]
const ROUTES = ["/", "/a-propos", "/contact"]
/** A URL that answers 404: the 404 document renders the same header. */
const NOT_FOUND_ROUTE = "/header-container-audit-404"

/** 200 % text: the header must switch to the drawer and stay inside itself. */
const TEXT_SCALE_WIDTHS = [1024, 1280, 1440]
const TEXT_SCALE_ROUTES = ["/", "/a-propos"]

const PRESS_BUDGET_MS = 260
const ARROW_DURATION_MS = 150
const PAD_AT_390 = 16
const PAD_AT_1440 = 20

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
  reuseBaseUrl ?? `http://127.0.0.1:${DEFAULT_SITE_PORT}`
).replace(/\/+$/u, "")
const needsServer = !reuseBaseUrl
const skipBuild = noBuild && needsServer

// ---------------------------------------------------------------------------
// Existing audit harness, same shape
// ---------------------------------------------------------------------------

/** @type {{ label: string, findings: object[] }[]} */
const checks = []

/** @param {string} label @param {object[]} findings */
function record(label, findings) {
  checks.push({ label, findings })
}

/** @type {Record<string, unknown>} */
const results = { meta: {}, checks }

// ---------------------------------------------------------------------------
// Measurement helpers (page context)
// ---------------------------------------------------------------------------

/**
 * Measure the header at rest: container type, the computed state of both
 * switches, the CTA pad, the label state, the item boxes and the overflow of
 * the header row and the document.
 *
 * The expectation is derived from the header's measured inline size, because
 * the header itself is the query container: a classic scrollbar changes that
 * size, and the switch must still follow the bar, not the window.
 */
function measureHeader() {
  const header = document.querySelector("header[data-header-variant]")
  if (!header)
    return { error: "no header[data-header-variant] in the document" }
  const row = header.firstElementChild
  const nav = header.querySelector('nav[aria-label="Navigation principale"]')
  const trigger = header.querySelector('button[aria-controls="menu-mobile"]')
  const logo = header.querySelector('a[aria-label="HAY2010 — accueil"]')
  const contacts = [...header.querySelectorAll('a[href="/contact"]')]
  const endCell = row?.lastElementChild
  const cta =
    contacts.find((anchor) =>
      (anchor.textContent ?? "").includes("Nous contacter")
    ) ??
    endCell?.querySelector('a[href="/contact"]') ??
    null
  if (!row || !nav || !trigger || !logo) {
    return { error: "the header is missing one of its contract elements" }
  }

  const rect = (element) => {
    const box = element.getBoundingClientRect()
    return {
      left: box.left,
      right: box.right,
      top: box.top,
      bottom: box.bottom,
      width: box.width,
      height: box.height,
    }
  }
  const visible = (element) => {
    const style = getComputedStyle(element)
    return (
      style.display !== "none" &&
      style.visibility !== "hidden" &&
      element.getBoundingClientRect().width > 0
    )
  }
  const overlaps = (a, b) =>
    Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 &&
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5
  const label = (text) =>
    [...cta.querySelectorAll("span")].find(
      (span) => (span.textContent ?? "").trim() === text
    )
  const fullLabel = cta ? label("Nous contacter") : null
  const shortLabel = cta ? label("Contact") : null
  const headerStyle = getComputedStyle(header)
  const headerBox = header.getBoundingClientRect()
  const hairlineStyle = getComputedStyle(header, "::after")
  const currentLink = nav.querySelector('a[aria-current="page"]')
  const currentStyle = currentLink ? getComputedStyle(currentLink) : null

  const boxes = {
    logo: rect(logo),
    ...(cta ? { cta: rect(cta) } : {}),
    ...(visible(nav) ? { nav: rect(nav) } : {}),
    ...(visible(trigger) ? { trigger: rect(trigger) } : {}),
  }
  const pairs = [
    ["logo/nav", "logo", "nav"],
    ["logo/cta", "logo", "cta"],
    ["logo/trigger", "logo", "trigger"],
    ["nav/cta", "nav", "cta"],
    ["nav/trigger", "nav", "trigger"],
    ["cta/trigger", "cta", "trigger"],
  ]
  const overlap = pairs
    .filter(([, a, b]) => boxes[a] && boxes[b] && overlaps(boxes[a], boxes[b]))
    .map(([name]) => name)

  return {
    innerWidth: window.innerWidth,
    clientWidth: document.documentElement.clientWidth,
    containerType: getComputedStyle(header).containerType,
    headerWidth: Math.round(header.getBoundingClientRect().width * 100) / 100,
    row: { scrollWidth: row.scrollWidth, clientWidth: row.clientWidth },
    page: {
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    },
    nav: { display: getComputedStyle(nav).display, visible: visible(nav) },
    trigger: {
      display: getComputedStyle(trigger).display,
      visible: visible(trigger),
    },
    cta: cta
      ? {
          padInlineStart: getComputedStyle(cta).paddingInlineStart,
          labelFull: fullLabel ? getComputedStyle(fullLabel).display : null,
          labelShort: shortLabel ? getComputedStyle(shortLabel).display : null,
        }
      : null,
    overlap,
    solid: {
      position: headerStyle.position,
      top: Math.round(headerBox.top * 100) / 100,
      height: Math.round(headerBox.height * 100) / 100,
      backgroundColor: headerStyle.backgroundColor,
      backgroundImage: headerStyle.backgroundImage,
      backdropFilter: headerStyle.backdropFilter,
      scrolled: header.hasAttribute("data-scrolled"),
      glassNodes: header.querySelectorAll(
        ".site-header-glass, .site-header-scrim, [data-slot='site-header-glass']"
      ).length,
      hairline: {
        content: hairlineStyle.content,
        height: hairlineStyle.height,
        width: hairlineStyle.width,
        backgroundColor: hairlineStyle.backgroundColor,
      },
      active: currentLink
        ? {
            backgroundColor: currentStyle.backgroundColor,
            color: currentStyle.color,
            boxShadow: currentStyle.boxShadow,
          }
        : null,
    },
  }
}

/** Locate the CTA on a page: the contact anchor in the row's end cell. */
const ctaLocator = (page) =>
  page.locator('header > div > div:last-child a[href="/contact"]').first()

/** Parse a computed pixel length ("19.9984px") into a number. */
function px(value) {
  const parsed = Number.parseFloat(String(value ?? ""))
  return Number.isFinite(parsed) ? parsed : NaN
}

/** Wait for the fonts, then measure. */
async function measure(page) {
  await page.evaluate(() => document.fonts.ready)
  return page.evaluate(measureHeader)
}

// ---------------------------------------------------------------------------
// Pass 1 — width matrix on the production build
// ---------------------------------------------------------------------------

async function matrixPass(browser) {
  log(
    "width matrix (320/375/639/640/768/1023/1024/1280/1440 × /, /a-propos, /contact, 404)"
  )
  const measured = {}
  const switchFindings = []
  const labelFindings = []
  const ctaFindings = []
  const layoutFindings = []
  const padFindings = []
  const containerFindings = []
  const solidFindings = []
  const activeFindings = []

  const context = await browser.newContext({ reducedMotion: "no-preference" })
  try {
    for (const width of WIDTHS) {
      const page = await context.newPage()
      try {
        await page.setViewportSize({ width, height: 900 })
        for (const route of [...ROUTES, NOT_FOUND_ROUTE]) {
          await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" })
          const header = await measure(page)
          measured[`${route}@${width}`] = header

          if (header.error) {
            switchFindings.push({ route, width, error: header.error })
            continue
          }

          if (header.containerType !== "inline-size") {
            containerFindings.push({
              route,
              width,
              containerType: header.containerType,
            })
          }

          // ADR-0007 / trame §2: one solid, sticky, 76 px bar on every route —
          // the homepage hero included — with no glass material.
          const solid = header.solid
          if (solid.position !== "sticky") {
            solidFindings.push({
              route,
              width,
              kind: "not-sticky",
              position: solid.position,
            })
          }
          if (Math.abs(solid.height - 76) > 0.01) {
            solidFindings.push({
              route,
              width,
              kind: "wrong-height",
              height: solid.height,
            })
          }
          if (solid.backgroundColor !== "rgb(255, 255, 255)") {
            solidFindings.push({
              route,
              width,
              kind: "not-solid-surface",
              backgroundColor: solid.backgroundColor,
            })
          }
          if (solid.backgroundImage !== "none") {
            solidFindings.push({
              route,
              width,
              kind: "background-image",
              backgroundImage: solid.backgroundImage,
            })
          }
          if (solid.backdropFilter !== "none") {
            solidFindings.push({
              route,
              width,
              kind: "backdrop-filter",
              backdropFilter: solid.backdropFilter,
            })
          }
          if (solid.glassNodes !== 0) {
            solidFindings.push({
              route,
              width,
              kind: "glass-node",
              nodes: solid.glassNodes,
            })
          }

          // trame §2: the active Rubrique is a flat --color-paper pill with
          // navy text and no shadow. The 404 document has no current section.
          if (route !== NOT_FOUND_ROUTE) {
            if (!solid.active) {
              activeFindings.push({ route, width, kind: "no-current-rubrique" })
            } else if (
              solid.active.backgroundColor !== "rgb(247, 246, 241)" ||
              solid.active.color !== "rgb(15, 32, 63)" ||
              solid.active.boxShadow !== "none"
            ) {
              activeFindings.push({
                route,
                width,
                kind: "not-a-flat-paper-pill",
                active: solid.active,
              })
            }
          }

          // The header is the query container: both switches must follow its
          // measured inline size, not the window.
          const expectedNavVisible = header.headerWidth >= NAV_MIN_WIDTH
          const navVisible = header.nav.display !== "none"
          const triggerVisible = header.trigger.display !== "none"
          if (
            navVisible !== expectedNavVisible ||
            triggerVisible === expectedNavVisible
          ) {
            switchFindings.push({
              route,
              width,
              headerWidth: header.headerWidth,
              expectedNavVisible,
              navDisplay: header.nav.display,
              triggerDisplay: header.trigger.display,
            })
          }

          if (!header.cta) {
            ctaFindings.push({ route, width, kind: "cta-missing" })
          } else {
            const expectedFullLabel = header.headerWidth >= LABEL_MIN_WIDTH
            const fullLabelVisible = header.cta.labelFull === "inline"
            const shortLabelVisible = header.cta.labelShort === "inline"
            if (
              fullLabelVisible !== expectedFullLabel ||
              fullLabelVisible === shortLabelVisible
            ) {
              labelFindings.push({
                route,
                width,
                headerWidth: header.headerWidth,
                expectedFullLabel,
                full: header.cta.labelFull,
                short: header.cta.labelShort,
              })
            }
          }

          if (header.page.scrollWidth > header.page.clientWidth) {
            layoutFindings.push({
              route,
              width,
              kind: "document-overflow",
              page: header.page,
            })
          }
          if (header.row.scrollWidth > header.row.clientWidth + 1) {
            layoutFindings.push({
              route,
              width,
              kind: "row-overflow",
              row: header.row,
            })
          }
          if (header.overlap.length > 0) {
            layoutFindings.push({
              route,
              width,
              kind: "overlap",
              pairs: header.overlap,
            })
          }
        }
      } finally {
        await page.close()
      }
    }

    // The two assertions the handoff calls out by width, measured on the bar
    // itself (the width a scrollbar would otherwise hide).
    for (const [width, route] of [
      [390, "/a-propos"],
      [1440, "/a-propos"],
    ]) {
      const page = await context.newPage()
      try {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" })
        const header = await measure(page)
        if (!header.cta) continue
        const pad = px(header.cta.padInlineStart)
        const expected = width === 390 ? PAD_AT_390 : PAD_AT_1440
        if (!(Math.abs(pad - expected) <= 0.1)) {
          padFindings.push({
            route,
            width,
            pad: header.cta?.padInlineStart,
            expected,
          })
        }
        if (width === 390 && header.cta.labelShort !== "inline") {
          labelFindings.push({
            route,
            width,
            kind: "short-label-not-visible",
            full: header.cta.labelFull,
            short: header.cta.labelShort,
          })
        }
        if (width === 1440 && header.cta.labelFull !== "inline") {
          labelFindings.push({
            route,
            width,
            kind: "full-label-not-visible",
            full: header.cta.labelFull,
            short: header.cta.labelShort,
          })
        }
      } finally {
        await page.close()
      }
    }
  } finally {
    await context.close()
  }

  record("the header is an inline-size container", containerFindings)
  record(
    "the nav and drawer trigger follow the header width at every matrix point",
    switchFindings
  )
  record("the CTA is present at every matrix point", ctaFindings)
  record(
    "the CTA label follows the header width (short at 390, full at 640+)",
    labelFindings
  )
  record(
    "no item overlap and no horizontal overflow at any matrix point",
    layoutFindings
  )
  record("the CTA leading pad is 16 px at 390 and 20 px at 1440", padFindings)
  record(
    "the bar is solid, sticky, 76 px and on --color-surface at every matrix point (no blur, no glass)",
    solidFindings
  )
  record(
    "the active Rubrique is a flat --color-paper pill with navy text and no shadow",
    activeFindings
  )

  results.matrix = {
    widths: WIDTHS,
    routes: [...ROUTES, NOT_FOUND_ROUTE],
    measured,
  }
}

// ---------------------------------------------------------------------------
// Pass 1b — the solid bar and the scroll hairline (ADR-0007, trame §2)
// ---------------------------------------------------------------------------

/** Count layout shifts without user input, the same contract as audit.mjs. */
const CLS_INIT_SCRIPT = () => {
  window.__headerAuditCls = 0
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (!entry.hadRecentInput) window.__headerAuditCls += entry.value
    }
  }).observe({ type: "layout-shift", buffered: true })
}

async function solidBarPass(browser) {
  log(
    "solid bar: sticky 76 px surface, no blur; the hairline appears only after scroll"
  )
  const findings = []
  const evidence = {}
  const context = await browser.newContext({ reducedMotion: "no-preference" })
  try {
    for (const width of [390, 1440]) {
      for (const route of ["/", "/a-propos"]) {
        const page = await context.newPage()
        try {
          await page.addInitScript(CLS_INIT_SCRIPT)
          await page.setViewportSize({ width, height: 900 })
          await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" })
          await page.evaluate(() => document.fonts.ready)

          const read = () =>
            page.evaluate(() => {
              const header = document.querySelector(
                "header[data-header-variant]"
              )
              if (!header) return { error: "no header" }
              const style = getComputedStyle(header)
              const after = getComputedStyle(header, "::after")
              const box = header.getBoundingClientRect()
              const hero = document.querySelector('[data-slot="hero-stage"]')
              const heroCopy = document.querySelector('[data-slot="hero-copy"]')
              const firstCopy = heroCopy?.firstElementChild ?? null
              return {
                scrollY: window.scrollY,
                position: style.position,
                top: Math.round(box.top * 100) / 100,
                bottom: Math.round(box.bottom * 100) / 100,
                width: Math.round(box.width * 100) / 100,
                height: Math.round(box.height * 100) / 100,
                backgroundColor: style.backgroundColor,
                backgroundImage: style.backgroundImage,
                backdropFilter: style.backdropFilter,
                scrolled: header.hasAttribute("data-scrolled"),
                hairline: {
                  content: after.content,
                  height: after.height,
                  width: after.width,
                  backgroundColor: after.backgroundColor,
                },
                hero: hero
                  ? {
                      top:
                        Math.round(hero.getBoundingClientRect().top * 100) /
                        100,
                      height:
                        Math.round(hero.getBoundingClientRect().height * 100) /
                        100,
                    }
                  : null,
                copyTop: firstCopy
                  ? Math.round(
                      firstCopy.getBoundingClientRect().top * 100
                    ) / 100
                  : null,
                headerHeightVar: getComputedStyle(document.documentElement)
                  .getPropertyValue("--header-height")
                  .trim(),
                viewportHeight: window.innerHeight,
                heroMinHeight: Math.max(
                  35 * 16,
                  (window.innerWidth >= 768 ? 0.85 : 0.9) *
                    window.innerHeight
                ),
                cls: Number((window.__headerAuditCls ?? 0).toFixed(4)),
              }
            })

          const key = `${route}@${width}`
          const rest = await read()
          evidence[key] = { rest }
          const fail = (kind, detail) =>
            findings.push({ route, width, kind, ...detail })
          if (rest.error) {
            fail("no-header", {})
            continue
          }

          if (rest.position !== "sticky")
            fail("rest-not-sticky", { position: rest.position })
          if (Math.abs(rest.height - 76) > 0.01)
            fail("rest-wrong-height", { height: rest.height })
          if (rest.backgroundColor !== "rgb(255, 255, 255)")
            fail("rest-not-solid-surface", {
              backgroundColor: rest.backgroundColor,
            })
          if (rest.backgroundImage !== "none")
            fail("rest-background-image", {
              backgroundImage: rest.backgroundImage,
            })
          if (rest.backdropFilter !== "none")
            fail("rest-backdrop-filter", {
              backdropFilter: rest.backdropFilter,
            })
          if (rest.scrolled) fail("rest-already-scrolled", {})
          if (Math.abs(rest.top) > 0.01)
            fail("rest-not-at-top", { top: rest.top })
          if (rest.headerHeightVar !== "4.75rem")
            fail("rest-height-token", {
              headerHeightVar: rest.headerHeightVar,
            })
          if (rest.hairline.content !== "none")
            fail("rest-hairline-painted", { hairline: rest.hairline })
          if (rest.cls >= 0.1) fail("cls", { cls: rest.cls })

          if (route === "/") {
            if (!rest.hero) fail("hero-missing", {})
            else {
              if (Math.abs(rest.hero.top - rest.bottom) > 0.5)
                fail("hero-overlapped-by-bar", {
                  hero: rest.hero,
                  headerBottom: rest.bottom,
                })
              // #156: the hero floor is 35rem; 90svh below 768 px and
              // 85svh from 768 px.
              if (rest.hero.height < rest.heroMinHeight - 1)
                fail("hero-under-85-90svh", {
                  hero: rest.hero,
                  heroMinHeight: rest.heroMinHeight,
                  viewportHeight: rest.viewportHeight,
                })
            }
            if (rest.copyTop === null || rest.copyTop <= rest.bottom)
              fail("hero-copy-under-bar", {
                copyTop: rest.copyTop,
                headerBottom: rest.bottom,
              })
          }

          await page.evaluate(() => window.scrollTo(0, 600))
          await page.waitForFunction(
            () =>
              document
                .querySelector("header[data-header-variant]")
                ?.hasAttribute("data-scrolled") === true,
            { timeout: 2000 }
          )
          await page.waitForTimeout(120)
          const scrolled = await read()
          evidence[key].scrolled = scrolled

          if (scrolled.scrollY <= 0)
            fail("did-not-scroll", { scrollY: scrolled.scrollY })
          if (scrolled.position !== "sticky")
            fail("scrolled-not-sticky", { position: scrolled.position })
          if (Math.abs(scrolled.top) > 0.01)
            fail("scrolled-not-at-top", { top: scrolled.top })
          if (Math.abs(scrolled.height - 76) > 0.01)
            fail("scrolled-wrong-height", { height: scrolled.height })
          if (scrolled.backgroundColor !== "rgb(255, 255, 255)")
            fail("scrolled-not-solid-surface", {
              backgroundColor: scrolled.backgroundColor,
            })
          if (scrolled.backdropFilter !== "none")
            fail("scrolled-backdrop-filter", {
              backdropFilter: scrolled.backdropFilter,
            })
          if (scrolled.hairline.content === "none")
            fail("hairline-missing-after-scroll", {
              hairline: scrolled.hairline,
            })
          if (scrolled.hairline.height !== "1px")
            fail("hairline-not-1px", { hairline: scrolled.hairline })
          if (scrolled.hairline.backgroundColor !== "rgb(222, 221, 213)")
            fail("hairline-not-line-colour", {
              hairline: scrolled.hairline,
            })
          if (
            Math.abs(
              Number.parseFloat(scrolled.hairline.width) - scrolled.width
            ) > 1
          )
            fail("hairline-not-full-width", {
              hairline: scrolled.hairline,
              headerWidth: scrolled.width,
            })
          if (scrolled.cls >= 0.1)
            fail("cls-after-scroll", { cls: scrolled.cls })

          await page.evaluate(() => window.scrollTo(0, 0))
          await page.waitForFunction(
            () =>
              document
                .querySelector("header[data-header-variant]")
                ?.hasAttribute("data-scrolled") === false,
            { timeout: 2000 }
          )
          await page.waitForTimeout(120)
          const restored = await read()
          evidence[key].restored = restored
          if (restored.scrolled) fail("scroll-state-stuck", {})
          if (restored.hairline.content !== "none")
            fail("hairline-stuck-after-return", {
              hairline: restored.hairline,
            })
        } finally {
          await page.close()
        }
      }
    }
  } finally {
    await context.close()
  }

  record(
    "solid bar: sticky 76 px on --color-surface, no blur; hairline only after scroll",
    findings
  )
  results.solidBar = evidence
}

// ---------------------------------------------------------------------------
// Pass 2 — 200 % text: the actual regression
// ---------------------------------------------------------------------------

async function textScalePass(browser) {
  log(
    "200 % text (root 32 px): the bar must switch to the drawer and stay inside"
  )
  const measured = {}
  const findings = []

  const context = await browser.newContext({ reducedMotion: "no-preference" })
  try {
    for (const width of TEXT_SCALE_WIDTHS) {
      for (const route of TEXT_SCALE_ROUTES) {
        const page = await context.newPage()
        try {
          await page.setViewportSize({ width, height: 1000 })
          await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" })
          await page.evaluate(() => document.fonts.ready)
          // The documented 200 % text path: the reader doubles the root size.
          await page.evaluate(() => {
            document.documentElement.style.fontSize = "32px"
          })
          await page.waitForTimeout(120)
          const header = await measure(page)
          measured[`${route}@${width}`] = header

          if (header.error) {
            findings.push({ route, width, error: header.error })
            continue
          }
          if (header.nav.display !== "none") {
            findings.push({
              route,
              width,
              kind: "nav-still-inline",
              navDisplay: header.nav.display,
              headerWidth: header.headerWidth,
            })
          }
          if (header.trigger.display === "none") {
            findings.push({
              route,
              width,
              kind: "trigger-hidden",
              triggerDisplay: header.trigger.display,
            })
          }
          if (header.row.scrollWidth > header.row.clientWidth + 1) {
            findings.push({
              route,
              width,
              kind: "row-overflow",
              row: header.row,
            })
          }
          if (header.overlap.length > 0) {
            findings.push({
              route,
              width,
              kind: "overlap",
              pairs: header.overlap,
            })
          }
        } finally {
          await page.close()
        }
      }
    }
  } finally {
    await context.close()
  }

  record(
    "200 % text: the inline nav yields to the drawer and the row stays inside",
    findings
  )
  results.textScale = {
    rootFontSize: "32px",
    widths: TEXT_SCALE_WIDTHS,
    routes: TEXT_SCALE_ROUTES,
    measured,
  }
}

// ---------------------------------------------------------------------------
// Pass 2b — focus order, visible focus rings, drawer focus trap and return
// ---------------------------------------------------------------------------

async function focusPass(browser) {
  log(
    "keyboard: skip link → header in DOM order with a 2 px ring; drawer focus trap and return"
  )
  const findings = []
  const evidence = {}
  const context = await browser.newContext({ reducedMotion: "no-preference" })
  try {
    for (const width of [1440, 390]) {
      const page = await context.newPage()
      try {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(`${baseUrl}/a-propos`, { waitUntil: "networkidle" })
        await page.evaluate(() => document.fonts.ready)

        const expectedFocusables = await page.evaluate(() => {
          const header = document.querySelector("header[data-header-variant]")
          if (!header) return []
          return [...header.querySelectorAll("a[href], button:not([disabled])")]
            .filter((element) => {
              const style = getComputedStyle(element)
              const rect = element.getBoundingClientRect()
              return (
                style.display !== "none" &&
                style.visibility !== "hidden" &&
                rect.width > 0 &&
                rect.height > 0
              )
            })
            .map((element) => ({
              text: (element.textContent ?? "")
                .replace(/\s+/gu, " ")
                .trim()
                .slice(0, 40),
              ariaLabel: element.getAttribute("aria-label"),
              href: element.getAttribute("href"),
              controls: element.getAttribute("aria-controls"),
            }))
        })

        const steps = []
        let leftHeader = null
        for (let index = 0; index < 40; index += 1) {
          await page.keyboard.press("Tab")
          const info = await page.evaluate(() => {
            const element = document.activeElement
            if (!element || element === document.body) return null
            const style = getComputedStyle(element)
            const rect = element.getBoundingClientRect()
            return {
              tag: element.tagName.toLowerCase(),
              text: (element.textContent ?? "")
                .replace(/\s+/gu, " ")
                .trim()
                .slice(0, 40),
              ariaLabel: element.getAttribute("aria-label"),
              href: element.getAttribute("href"),
              controls: element.getAttribute("aria-controls"),
              skip: element.hasAttribute("data-skip-link"),
              inHeader: Boolean(element.closest("header")),
              inMain: Boolean(element.closest("main")),
              focusVisible: element.matches(":focus-visible"),
              outlineStyle: style.outlineStyle,
              outlineWidth: style.outlineWidth,
              outlineOffset: style.outlineOffset,
              outlineColor: style.outlineColor,
              visible: rect.width > 0 && rect.height > 0,
            }
          })
          if (!info) break
          if (!info.inHeader && !info.skip) {
            leftHeader = info
            break
          }
          steps.push(info)
        }

        const skipStep = steps.find((step) => step.skip) ?? null
        const headerSteps = steps.filter((step) => step.inHeader)
        const expected = expectedFocusables.map((item) =>
          JSON.stringify(item)
        )
        const actual = headerSteps.map((step) =>
          JSON.stringify({
            text: step.text,
            ariaLabel: step.ariaLabel,
            href: step.href,
            controls: step.controls,
          })
        )

        evidence[`${width}-order`] = {
          skipLink: skipStep,
          header: headerSteps.map((step) => ({
            text: step.text,
            ariaLabel: step.ariaLabel,
            href: step.href,
            controls: step.controls,
          })),
          nextAfterHeader: leftHeader,
        }

        if (!skipStep) {
          findings.push({ width, kind: "skip-link-not-first-tab-stop" })
        } else if (steps[0]?.skip !== true) {
          findings.push({ width, kind: "skip-link-not-first" })
        }
        if (JSON.stringify(actual) !== JSON.stringify(expected)) {
          findings.push({
            width,
            kind: "focus-order-differs-from-dom",
            expected: expectedFocusables,
            actual: headerSteps.map((step) => ({
              text: step.text,
              ariaLabel: step.ariaLabel,
              href: step.href,
              controls: step.controls,
            })),
          })
        }
        if (!leftHeader || !leftHeader.inMain) {
          findings.push({ width, kind: "focus-does-not-continue-into-main" })
        }
        for (const step of steps) {
          if (!step.focusVisible || !step.visible) {
            findings.push({
              width,
              kind: "no-visible-focus",
              target: step.ariaLabel ?? step.text ?? step.tag,
            })
          }
          if (
            step.outlineStyle !== "solid" ||
            step.outlineWidth !== "2px" ||
            step.outlineOffset !== "2px"
          ) {
            findings.push({
              width,
              kind: "wrong-focus-ring",
              target: step.ariaLabel ?? step.text ?? step.tag,
              outlineStyle: step.outlineStyle,
              outlineWidth: step.outlineWidth,
              outlineOffset: step.outlineOffset,
              outlineColor: step.outlineColor,
            })
          }
        }

        if (width === 390) {
          const trigger = page.locator(
            'header button[aria-controls="menu-mobile"]'
          )
          await trigger.focus()
          await page.keyboard.press("Enter")
          await page.waitForFunction(
            () => document.getElementById("menu-mobile")?.open === true,
            { timeout: 2000 }
          )
          await page.waitForTimeout(80)
          const drawerOpen = await page.evaluate(() => {
            const dialog = document.getElementById("menu-mobile")
            const active = document.activeElement
            return {
              open: dialog?.open === true,
              activeInside: Boolean(active?.closest("#menu-mobile")),
              activeTag: active?.tagName.toLowerCase() ?? null,
              activeLabel: active?.getAttribute("aria-label") ?? null,
            }
          })
          evidence[`${width}-drawer-open`] = drawerOpen
          if (!drawerOpen.open || !drawerOpen.activeInside) {
            findings.push({
              width,
              kind: "drawer-focus-not-trapped",
              ...drawerOpen,
            })
          }

          await page.keyboard.press("Escape")
          await page.waitForFunction(
            () => document.getElementById("menu-mobile")?.open === false,
            { timeout: 2000 }
          )
          await page.waitForTimeout(120)
          const drawerClosed = await page.evaluate(() => {
            const button = document.querySelector(
              'header button[aria-controls="menu-mobile"]'
            )
            return {
              open: document.getElementById("menu-mobile")?.open === true,
              focusReturned: document.activeElement === button,
              activeTag: document.activeElement?.tagName.toLowerCase() ?? null,
            }
          })
          evidence[`${width}-drawer-closed`] = drawerClosed
          if (drawerClosed.open || !drawerClosed.focusReturned) {
            findings.push({
              width,
              kind: "drawer-focus-not-returned",
              ...drawerClosed,
            })
          }
        }
      } finally {
        await page.close()
      }
    }
  } finally {
    await context.close()
  }

  record(
    "focus: skip link → header in DOM order, visible 2 px rings, dialog trap and return",
    findings
  )
  results.focus = evidence
}

// ---------------------------------------------------------------------------
// Pass 3 — the CTA arrow animates on translate, on a fine pointer
// ---------------------------------------------------------------------------

async function arrowPass(browser) {
  log("CTA arrow: hover must run a 150 ms translate transition")
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "no-preference",
  })
  const findings = []
  let evidence = null
  try {
    await page.goto(`${baseUrl}/a-propos`, { waitUntil: "networkidle" })
    await page.evaluate(() => document.fonts.ready)
    const cta = ctaLocator(page)
    if ((await cta.count()) === 0) {
      findings.push({ kind: "cta-not-visible" })
    } else {
      const box = await cta.boundingBox()
      if (!box) {
        findings.push({ kind: "cta-not-visible" })
      } else {
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
        await page.waitForTimeout(60)
        const running = await page.evaluate(() => {
          const header = document.querySelector("header[data-header-variant]")
          const row = header.firstElementChild
          const cta =
            row.lastElementChild?.querySelector('a[href="/contact"]') ?? null
          const arrow = cta?.querySelector('span[aria-hidden="true"]')
          if (!arrow) return { error: "no decorative arrow in the CTA" }
          const animations = document
            .getAnimations()
            .filter(
              (animation) =>
                animation.effect?.target === arrow &&
                typeof animation.transitionProperty === "string"
            )
            .map((animation) => ({
              property: animation.transitionProperty,
              duration: animation.effect.getTiming().duration,
              playState: animation.playState,
            }))
          return {
            arrow: {
              translate: getComputedStyle(arrow).translate,
              rect: arrow.getBoundingClientRect().x,
            },
            animations,
          }
        })
        await page.waitForTimeout(320)
        const settled = await page.evaluate(() => {
          const header = document.querySelector("header[data-header-variant]")
          const row = header.firstElementChild
          const cta =
            row.lastElementChild?.querySelector('a[href="/contact"]') ?? null
          const arrow = cta?.querySelector('span[aria-hidden="true"]')
          return arrow ? getComputedStyle(arrow).translate : null
        })
        evidence = { running, settled }

        if (running.error) {
          findings.push({ kind: "arrow-missing", error: running.error })
        } else {
          const translateAnimation = running.animations.find(
            (animation) => animation.property === "translate"
          )
          if (!translateAnimation) {
            findings.push({
              kind: "no-translate-transition",
              animations: running.animations,
            })
          } else if (translateAnimation.duration !== ARROW_DURATION_MS) {
            findings.push({
              kind: "wrong-duration",
              duration: translateAnimation.duration,
              expected: ARROW_DURATION_MS,
            })
          }
          if (settled !== "2px -2px") {
            findings.push({ kind: "wrong-settled-translate", settled })
          }
        }
      }
    }
  } finally {
    await page.close()
  }

  record("the CTA arrow nudges 2 px over 150 ms on translate", findings)
  results.arrow = evidence
}

// ---------------------------------------------------------------------------
// Pass 4 — reduced motion: press feedback without scale
// ---------------------------------------------------------------------------

/**
 * Press one target and read its settled computed state while the button is
 * held. Under reduce the press is an opacity change only (`scale: none`).
 */
async function pressState(page, locator, findInPage) {
  if ((await locator.count()) === 0) return { error: "target missing" }
  const box = await locator.boundingBox()
  if (!box) return { error: "target has no box" }
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(PRESS_BUDGET_MS)
  const state = await page.evaluate(findInPage)
  await page.mouse.up()
  await page.waitForTimeout(80)
  return state
}

async function reducedMotionPass(browser) {
  log("reduced motion: press is opacity 0.9/0.8, never a scale")
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
  })
  const findings = []
  const evidence = {}
  try {
    const press = async (route, width, locate, findInPage) => {
      const page = await context.newPage()
      try {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" })
        await page.evaluate(() => document.fonts.ready)
        await page.waitForTimeout(120)
        return await pressState(page, locate(page), findInPage)
      } finally {
        await page.close()
      }
    }

    const headerPress = () => {
      const header = document.querySelector("header[data-header-variant]")
      const cta =
        header.firstElementChild?.lastElementChild?.querySelector(
          'a[href="/contact"]'
        ) ?? null
      const logo = header.querySelector('a[aria-label="HAY2010 — accueil"]')
      const current = header.querySelector(
        'nav[aria-label="Navigation principale"] a[aria-current="page"]'
      )
      const read = (element) => {
        if (!element) return null
        const style = getComputedStyle(element)
        return { opacity: style.opacity, scale: style.scale }
      }
      return { cta: read(cta), logo: read(logo), current: read(current) }
    }

    // One page per target: mouse.up clicks the link and navigates away.
    evidence.cta = await press(
      "/a-propos",
      1440,
      (page) =>
        page
          .locator('header > div > div:last-child a[href="/contact"]')
          .first(),
      headerPress
    )
    evidence.logo = await press(
      "/a-propos",
      1440,
      (page) =>
        page.locator('header > div > a[aria-label="HAY2010 — accueil"]'),
      headerPress
    )
    evidence.current = await press(
      "/a-propos",
      1440,
      (page) =>
        page.locator(
          'header nav[aria-label="Navigation principale"] a[aria-current="page"]'
        ),
      headerPress
    )
    evidence.trigger = await press(
      "/a-propos",
      390,
      (page) => page.locator('header button[aria-controls="menu-mobile"]'),
      () => {
        const trigger = document.querySelector(
          'header button[aria-controls="menu-mobile"]'
        )
        if (!trigger) return { error: "no trigger" }
        const style = getComputedStyle(trigger)
        return { opacity: style.opacity, scale: style.scale }
      }
    )

    /** Assert one read target's expected opacity and scale. */
    const expectPressed = (name, value, opacity) => {
      if (!value || value.error) {
        findings.push({ target: name, kind: "not-measured", value })
        return
      }
      if (Math.abs(Number.parseFloat(value.opacity) - opacity) > 0.01) {
        findings.push({
          target: name,
          kind: "wrong-opacity",
          opacity: value.opacity,
          expected: opacity,
        })
      }
      if (value.scale !== "none") {
        findings.push({
          target: name,
          kind: "scale-motion",
          scale: value.scale,
        })
      }
    }
    expectPressed("logo", evidence.logo?.logo, 0.8)
    expectPressed("cta", evidence.cta?.cta, 0.9)
    expectPressed("current-rubrique", evidence.current?.current, 0.9)
    expectPressed("drawer-trigger", evidence.trigger, 0.8)
  } finally {
    await context.close()
  }

  record(
    "reduced motion: press feedback is an opacity change, scale stays none",
    findings
  )
  results.reducedMotion = evidence
}

// ---------------------------------------------------------------------------
// Pass 5 — no JavaScript: the drawer fallback follows the header width
// ---------------------------------------------------------------------------

async function noJavaScriptPass(browser) {
  log("no-JS: the drawer is a static block below 64 rem, hidden above")
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 900 },
  })
  const findings = []
  const evidence = {}
  try {
    for (const width of [390, 1440]) {
      const page = await context.newPage()
      try {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(`${baseUrl}/a-propos`, { waitUntil: "load" })
        const state = await page.evaluate(() => {
          const dialog = document.getElementById("menu-mobile")
          if (!dialog) return { error: "no drawer in the document" }
          const style = getComputedStyle(dialog)
          const links = [
            ...dialog.querySelectorAll('nav[aria-label="Navigation mobile"] a'),
          ]
          return {
            open: dialog.open,
            display: style.display,
            position: style.position,
            height: Math.round(dialog.getBoundingClientRect().height),
            linksInFlow: links.filter(
              (link) => link.getBoundingClientRect().height > 0
            ).length,
            links: links.length,
          }
        })
        evidence[`a-propos@${width}`] = state
        if (state.error) {
          findings.push({ width, error: state.error })
          continue
        }
        if (state.open) findings.push({ width, kind: "drawer-open" })
        if (width === 390) {
          if (state.display !== "block") {
            findings.push({
              width,
              kind: "drawer-not-block",
              display: state.display,
            })
          }
          if (state.position !== "static") {
            findings.push({
              width,
              kind: "drawer-not-static",
              position: state.position,
            })
          }
          if (state.height <= 0) {
            findings.push({
              width,
              kind: "drawer-collapsed",
              height: state.height,
            })
          }
          if (state.linksInFlow !== state.links || state.links === 0) {
            findings.push({
              width,
              kind: "drawer-links-not-in-flow",
              linksInFlow: state.linksInFlow,
              links: state.links,
            })
          }
        } else if (state.display !== "none") {
          findings.push({
            width,
            kind: "drawer-visible-above-64rem",
            display: state.display,
          })
        }

        // 200 % text: the fallback is a container query, so at 1440 px with a
        // 32 px root (64 rem = 2048 px of container) the no-JS visitor must
        // still get the drawer links, even though the viewport is narrow-first.
        if (width === 1440) {
          await page.evaluate(() => {
            document.documentElement.style.fontSize = "32px"
          })
          await page.waitForTimeout(120)
          const scaled = await page.evaluate(() => {
            const dialog = document.getElementById("menu-mobile")
            const style = getComputedStyle(dialog)
            const links = [
              ...dialog.querySelectorAll(
                'nav[aria-label="Navigation mobile"] a'
              ),
            ]
            return {
              display: style.display,
              position: style.position,
              linksInFlow: links.filter(
                (link) => link.getBoundingClientRect().height > 0
              ).length,
              links: links.length,
            }
          })
          evidence["a-propos@1440@32px"] = scaled
          if (
            scaled.display !== "block" ||
            scaled.position !== "static" ||
            scaled.linksInFlow !== scaled.links ||
            scaled.links === 0
          ) {
            findings.push({
              width,
              kind: "drawer-not-following-container-under-200-percent-text",
              state: scaled,
            })
          }
        }
      } finally {
        await page.close()
      }
    }
  } finally {
    await context.close()
  }

  record(
    "no-JS: the drawer fallback follows the header container width",
    findings
  )
  results.noJs = evidence
}

// ---------------------------------------------------------------------------
// Pass 6 — axe-core stays clean
// ---------------------------------------------------------------------------

const AXE_VIEWPORTS = [
  { label: "mobile", width: 390, height: 844 },
  { label: "desktop", width: 1440, height: 900 },
]

async function axePass(browser) {
  log("axe-core (WCAG 2.0/2.1 A/AA on the header, mobile/desktop)")
  const byViewport = {}
  const findings = []
  const context = await browser.newContext({ reducedMotion: "reduce" })
  try {
    for (const viewport of AXE_VIEWPORTS) {
      const byRoute = {}
      for (const route of ["/", "/a-propos"]) {
        const page = await context.newPage()
        try {
          await page.setViewportSize({
            width: viewport.width,
            height: viewport.height,
          })
          await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" })
          await page.evaluate(() => document.fonts.ready)
          await page.addScriptTag({ path: AXE_BIN })
          const result = await page.evaluate(async () =>
            window.axe.run(document.querySelector("header"), {
              runOnly: {
                type: "tag",
                values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
              },
            })
          )
          byRoute[route] = {
            violations: result.violations.map((violation) => ({
              id: violation.id,
              impact: violation.impact,
              nodes: violation.nodes.length,
            })),
            passes: result.passes.length,
          }
          for (const violation of result.violations) {
            findings.push({
              viewport: viewport.label,
              route,
              id: violation.id,
              impact: violation.impact,
              nodes: violation.nodes.length,
            })
          }
        } finally {
          await page.close()
        }
      }
      byViewport[viewport.label] = byRoute
    }
  } finally {
    await context.close()
  }

  record("axe-core: 0 header violations at mobile and desktop", findings)
  results.axe = { scope: "header", viewports: AXE_VIEWPORTS, byViewport }
}

// ---------------------------------------------------------------------------
// Screenshots — committed evidence, not a gate
// ---------------------------------------------------------------------------

async function screenshotPass(browser) {
  log("screenshots: header at 1440 and 390 on / and /a-propos")
  fs.mkdirSync(SCREENS_DIR, { recursive: true })
  const context = await browser.newContext({ reducedMotion: "no-preference" })
  const written = []
  try {
    for (const [slug, route] of [
      ["accueil", "/"],
      ["a-propos", "/a-propos"],
    ]) {
      for (const width of [1440, 390]) {
        const page = await context.newPage()
        try {
          await page.setViewportSize({
            width,
            height: width === 390 ? 900 : 1000,
          })
          await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" })
          await page.evaluate(() => document.fonts.ready)
          const file = path.join(SCREENS_DIR, `header-${slug}-${width}.png`)
          await page
            .locator("header[data-header-variant]")
            .screenshot({ path: file, animations: "disabled" })
          written.push(relative(file))
        } finally {
          await page.close()
        }
      }
    }
  } finally {
    await context.close()
  }
  results.screenshots = written
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

let browser = null
/** @type {{ stop: () => Promise<void> } | null} */
let server = null

try {
  if (reuseBaseUrl) {
    log(`auditing the already-running production server at ${baseUrl}`)
    if (!(await isPortServing(baseUrl))) {
      throw new Error(`nothing is serving ${baseUrl}`)
    }
  } else if (skipBuild) {
    log(`reusing the existing .next build on ${baseUrl}`)
    server = await startServer({ scenario: SCENARIO, baseUrl })
  } else {
    buildScenario(SCENARIO, baseUrl)
    server = await startServer({ scenario: SCENARIO, baseUrl })
  }

  browser = await chromium.launch({
    headless: true,
    executablePath: CHROME_BIN,
    ...(process.getuid?.() === 0 ? { args: ["--no-sandbox"] } : {}),
  })

  results.meta = {
    pass: "header",
    scenario: SCENARIO,
    commit: currentCommit(),
    timestamp: timestamp(),
    node: process.version,
    playwrightCore: packageVersion("playwright-core"),
    axeCore: packageVersion("axe-core"),
    chromium: browser.version(),
    chrome: CHROME_BIN,
    baseUrl,
    dirty: Boolean(
      run("git", ["status", "--porcelain"], { capture: true }).stdout.trim()
    ),
    widths: WIDTHS,
    routes: [...ROUTES, NOT_FOUND_ROUTE],
    thresholds: {
      navMinWidthPx: NAV_MIN_WIDTH,
      labelMinWidthPx: LABEL_MIN_WIDTH,
      rootFontSizePx: 16,
    },
    method:
      "production build served by `next start`; Chromium launched by playwright-core; " +
      "the switch is asserted against the header's measured inline size because the " +
      "header is its own query container.",
  }

  await matrixPass(browser)
  await solidBarPass(browser)
  await textScalePass(browser)
  await focusPass(browser)
  await arrowPass(browser)
  await reducedMotionPass(browser)
  await noJavaScriptPass(browser)
  await axePass(browser)
  await screenshotPass(browser)

  results.pass = checks.every((check) => check.findings.length === 0)
  writeJson(path.join(AUDIT_DIR, "header-results.json"), results)

  const failed = checks.filter((check) => check.findings.length > 0)
  log(
    `${checks.length - failed.length}/${checks.length} header checks passed — evidence ` +
      `${relative(path.join(AUDIT_DIR, "header-results.json"))}`
  )
  for (const check of checks) {
    log(`  ${check.findings.length === 0 ? "PASS" : "FAIL"} ${check.label}`)
  }
  if (failed.length > 0) assertNoFindings(failed)
} finally {
  if (browser) await browser.close()
  if (server) await server.stop()
}

process.exitCode = 0
