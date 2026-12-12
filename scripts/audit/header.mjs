#!/usr/bin/env node
/**
 * Header container audit — the browser half of the one-navbar contract.
 *
 * `tests/http/header.test.ts` proves the served stylesheet carries the
 * mechanism: the header is an inline-size container, the pill/trigger swap and
 * the CTA label swap are `@container` queries, the pad is one clamp, the arrow
 * transitions `translate`, and press opacity lives outside the reduce block.
 * This script proves the consequences those tests cannot see: what the browser
 * computes, where the boxes land, what animates on hover and press, the no-JS
 * drawer, and that axe stays clean.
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

  results.matrix = {
    widths: WIDTHS,
    routes: [...ROUTES, NOT_FOUND_ROUTE],
    measured,
  }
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
  await textScalePass(browser)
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
