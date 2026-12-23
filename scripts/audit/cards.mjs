#!/usr/bin/env node
/**
 * Card-system browser audit — the behaviour HTTP tests cannot see.
 *
 * Run this against the already-running PRODUCTION server (never `next dev`).
 * It opens every given route at desktop and mobile sizes, checks that all
 * FeatureCards contain their title, line, artwork and actions, exercises every
 * multi-card carousel with arrows, dots and keyboard keys on desktop, swipes
 * the first multi-card rail on touch, verifies reduced-motion behaviour, runs
 * axe and sweeps widths from 320 to 1440 px for overflow.
 *
 * Usage:
 *   node scripts/audit/cards.mjs \
 *     --base-url http://127.0.0.1:3100 \
 *     --scenario p1-chantiers-mixte \
 *     --routes /,/domaines-activite,/realisations \
 *     --out docs/analysis/cards/rollout-audit.json
 *
 * SUPERSEDED (2026-12-23): this manual script produced the historical rollout
 * evidence under docs/analysis/cards/. It is NOT the release requirement any
 * more. The required card browser gate is `npm run test:browser`
 * (scripts/test-browser.mjs, ADR-0013); it owns the hermetic build/servers,
 * Chromium + WebKit, the 200 % text, contrast, media, filter, isolation,
 * sitemap-crawl and Linux visual-baseline assertions.
 */
import fs from "node:fs"
import path from "node:path"
import { createRequire } from "node:module"

import { chromium } from "playwright-core"

const require = createRequire(import.meta.url)

const argv = process.argv.slice(2)
const argValue = (name, fallback) => {
  const index = argv.indexOf(name)
  return index >= 0 && argv[index + 1] ? argv[index + 1] : fallback
}

const baseUrl = argValue("--base-url", "http://127.0.0.1:3100").replace(
  /\/+$/u,
  ""
)
const scenario = argValue("--scenario", process.env.CONTENT_SCENARIO ?? "p1")
const routes = argValue(
  "--routes",
  "/,/domaines-activite,/realisations,/domaines-activite/eclairage-public,/realisations/eclairage-public-rabat-sale-2024"
)
  .split(",")
  .map((route) => route.trim())
  .filter(Boolean)
const outFile = argValue("--out", "docs/analysis/cards/rollout-audit.json")
const sweepWidths = [320, 360, 390, 768, 1024, 1280, 1440]
const chromeBin =
  process.env.CHROME_BIN ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
const axeSource = fs.readFileSync(
  require.resolve("axe-core/axe.min.js"),
  "utf8"
)

const checks = []
const routeSummaries = {}

function record(label, findings) {
  checks.push({ label, findings })
  console.log(
    `[cards-audit] ${findings.length === 0 ? "PASS" : "FAIL"} ${label}`
  )
  for (const finding of findings) {
    console.log(`[cards-audit]   - ${finding}`)
  }
}

function assert(condition, message, findings) {
  if (!condition) findings.push(message)
}

async function newPage(
  browser,
  viewport,
  mobile = false,
  reducedMotion = "no-preference"
) {
  const context = await browser.newContext({
    viewport,
    isMobile: mobile,
    hasTouch: mobile,
    deviceScaleFactor: mobile ? 2 : 1,
    reducedMotion,
    locale: "fr-FR",
  })
  const page = await context.newPage()
  const errors = []
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`))
  page.on("console", (message) => {
    if (message.type() === "error")
      errors.push(`console: ${message.text().slice(0, 240)}`)
  })
  return { context, page, errors }
}

async function load(page, route) {
  const response = await page.goto(`${baseUrl}${route}`, {
    waitUntil: "networkidle",
    timeout: 60_000,
  })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(350)
  return response?.status() ?? 0
}

async function waitForCurrent(carousel, index) {
  await carousel
    .locator('[data-slot="card-carousel-dot"]')
    .nth(index)
    .waitFor({ state: "attached" })
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const current = await carousel
      .locator('[data-slot="card-carousel-dot"]')
      .nth(index)
      .getAttribute("aria-current")
    if (current === "true") return true
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  return false
}

async function waitForDisabled(locator) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (await locator.isDisabled()) return true
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  return false
}

async function cardMetrics(page) {
  return page.evaluate(() => {
    const rectOf = (element) => {
      const rect = element.getBoundingClientRect()
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
    }
    const cards = [...document.querySelectorAll('[data-slot="feature-card"]')]
    const carousels = [
      ...document.querySelectorAll('[data-slot="card-carousel"]'),
    ]
    return {
      page: {
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        h1s: document.querySelectorAll("h1").length,
      },
      cards: cards.map((card) => {
        const cardRect = rectOf(card)
        const title = card.querySelector('[data-slot="feature-card-title"]')
        const description = card.querySelector(
          '[data-slot="feature-card-description"]'
        )
        const visual = card.querySelector('[data-slot="feature-card-media"]')
        const actions = [
          ...card.querySelectorAll('[data-slot="feature-card-actions"] a'),
        ]
        const children = [title, description, ...actions].filter(Boolean)
        const within = (rect) =>
          rect.x >= cardRect.x - 1 &&
          rect.y >= cardRect.y - 1 &&
          rect.x + rect.width <= cardRect.x + cardRect.width + 1 &&
          rect.y + rect.height <= cardRect.y + cardRect.height + 1
        const style = getComputedStyle(card)
        return {
          title: title?.textContent?.trim().slice(0, 90) ?? null,
          headingTag: title?.tagName ?? null,
          eyebrow:
            card
              .querySelector('[data-slot="feature-card-eyebrow"]')
              ?.textContent?.trim() ?? null,
          description: description?.textContent?.trim().length ?? 0,
          actions: actions.map((action) => ({
            label: action.textContent?.trim() ?? "",
            href: action.getAttribute("href"),
            variant: action.getAttribute("data-variant"),
            tone: action.getAttribute("data-tone"),
            ariaLabel: action.getAttribute("aria-label"),
            height: Math.round(action.getBoundingClientRect().height),
            width: Math.round(action.getBoundingClientRect().width),
            within: within(rectOf(action)),
          })),
          visual: {
            hasSvg: Boolean(visual?.querySelector('svg[aria-hidden="true"]')),
            hasImage: Boolean(visual?.querySelector("img")),
            imageAlt: visual?.querySelector("img")?.getAttribute("alt") ?? null,
            fillsCard:
              Boolean(visual) &&
              Math.abs(visual.getBoundingClientRect().width - cardRect.width) <=
                1 &&
              Math.abs(
                visual.getBoundingClientRect().height - cardRect.height
              ) <= 1,
          },
          card: {
            width: Math.round(cardRect.width),
            height: Math.round(cardRect.height),
            borderRadius: style.borderRadius,
            boxShadow: style.boxShadow,
            borderTopWidth: style.borderTopWidth,
            overflow: style.overflow,
          },
          childrenWithinCard: children.every((child) => within(rectOf(child))),
        }
      }),
      carousels: carousels.map((carousel) => {
        const dots = [
          ...carousel.querySelectorAll('[data-slot="card-carousel-dot"]'),
        ]
        const prev = carousel.querySelector('[data-slot="card-carousel-prev"]')
        const next = carousel.querySelector('[data-slot="card-carousel-next"]')
        const track = carousel.querySelector(
          '[data-slot="card-carousel-track"]'
        )
        const style = track ? getComputedStyle(track) : null
        return {
          label: carousel.getAttribute("aria-label"),
          roleDescription: carousel.getAttribute("aria-roledescription"),
          slides: carousel.querySelectorAll('[data-slot="card-carousel-slide"]')
            .length,
          dots: dots.length,
          activeDot: dots.findIndex(
            (dot) => dot.getAttribute("aria-current") === "true"
          ),
          prevLabel: prev?.getAttribute("aria-label") ?? null,
          nextLabel: next?.getAttribute("aria-label") ?? null,
          prevDisplay: prev ? getComputedStyle(prev).display : null,
          nextDisplay: next ? getComputedStyle(next).display : null,
          prevDisabled: prev?.hasAttribute("disabled") ?? null,
          nextDisabled: next?.hasAttribute("disabled") ?? null,
          trackTabIndex: track?.getAttribute("tabindex") ?? null,
          scrollSnapType: style?.scrollSnapType ?? null,
          overflowX: style?.overflowX ?? null,
          scrollBehavior: style?.scrollBehavior ?? null,
        }
      }),
    }
  })
}

function auditMetrics(label, metrics) {
  const findings = []
  assert(
    metrics.page.scrollWidth === metrics.page.clientWidth,
    `horizontal overflow: scrollWidth ${metrics.page.scrollWidth} vs clientWidth ${metrics.page.clientWidth}`,
    findings
  )
  assert(
    metrics.page.h1s === 1,
    `expected one h1, found ${metrics.page.h1s}`,
    findings
  )

  metrics.cards.forEach((card, index) => {
    const prefix = `card ${index + 1} (${card.title ?? "untitled"})`
    assert(card.title !== null, `${prefix}: missing title`, findings)
    assert(
      ["H2", "H3"].includes(card.headingTag ?? ""),
      `${prefix}: heading is ${card.headingTag}`,
      findings
    )
    assert(
      card.childrenWithinCard,
      `${prefix}: copy or actions overflow the card`,
      findings
    )
    assert(
      card.visual.hasSvg || card.visual.hasImage,
      `${prefix}: missing artwork or image`,
      findings
    )
    assert(
      card.visual.fillsCard,
      `${prefix}: visual does not fill the card`,
      findings
    )
    assert(
      card.actions.length >= 1 && card.actions.length <= 2,
      `${prefix}: expected 1–2 actions, got ${card.actions.length}`,
      findings
    )
    card.actions.forEach((action) => {
      assert(
        action.within,
        `${prefix}: action « ${action.label} » overflows the card`,
        findings
      )
      assert(
        action.height >= 44,
        `${prefix}: action « ${action.label} » is ${action.height}px tall`,
        findings
      )
      assert(
        Boolean(action.href),
        `${prefix}: action « ${action.label} » has no href`,
        findings
      )
      assert(
        Boolean(action.ariaLabel),
        `${prefix}: action « ${action.label} » has no aria-label`,
        findings
      )
    })
    if (card.actions.length === 2) {
      assert(
        card.actions[0].variant === "primary",
        `${prefix}: first action is not primary`,
        findings
      )
      assert(
        card.actions[1].variant === "secondary",
        `${prefix}: second action is not secondary`,
        findings
      )
    }
    assert(
      card.card.boxShadow === "none",
      `${prefix}: card has a shadow (${card.card.boxShadow})`,
      findings
    )
    assert(
      card.card.borderTopWidth === "0px",
      `${prefix}: card has a border (${card.card.borderTopWidth})`,
      findings
    )
    assert(
      card.card.borderRadius !== "0px",
      `${prefix}: card has no rounded corner`,
      findings
    )
  })

  metrics.carousels.forEach((carousel, index) => {
    const prefix = `carousel ${index + 1} (${carousel.label})`
    assert(
      carousel.roleDescription === "carrousel",
      `${prefix}: wrong role description`,
      findings
    )
    assert(
      carousel.scrollSnapType?.includes("mandatory"),
      `${prefix}: missing mandatory scroll-snap`,
      findings
    )
    assert(
      carousel.overflowX === "auto",
      `${prefix}: track is not a native scroller`,
      findings
    )
    if (carousel.slides > 1) {
      const controlContext = (carousel.label ?? "").replace(/ — cartes$/u, "")
      assert(
        carousel.dots === carousel.slides,
        `${prefix}: ${carousel.dots} dots for ${carousel.slides} slides`,
        findings
      )
      assert(
        carousel.trackTabIndex === "0",
        `${prefix}: multi-card track is not keyboard focusable`,
        findings
      )
      assert(
        carousel.prevLabel?.includes(controlContext),
        `${prefix}: previous label lacks carousel context`,
        findings
      )
      assert(
        carousel.nextLabel?.includes(controlContext),
        `${prefix}: next label lacks carousel context`,
        findings
      )
      assert(
        carousel.activeDot === 0,
        `${prefix}: initial active dot is ${carousel.activeDot}`,
        findings
      )
      assert(
        carousel.prevDisabled === true,
        `${prefix}: previous should start disabled`,
        findings
      )
    } else {
      assert(
        carousel.dots === 0,
        `${prefix}: single-card rail renders dots`,
        findings
      )
      assert(
        carousel.trackTabIndex === null,
        `${prefix}: single-card track should not be a tab stop`,
        findings
      )
    }
  })
  record(label, findings)
}

async function interactDesktop(page, routeLabel) {
  const findings = []
  const carousels = page.locator('[data-slot="card-carousel"]')
  const count = await carousels.count()
  for (let index = 0; index < count; index += 1) {
    const carousel = carousels.nth(index)
    const label =
      (await carousel.getAttribute("aria-label")) ?? `carousel ${index + 1}`
    const slides = await carousel
      .locator('[data-slot="card-carousel-slide"]')
      .count()
    if (slides < 2) continue

    const track = carousel.locator('[data-slot="card-carousel-track"]')
    await carousel.scrollIntoViewIfNeeded()
    const before = await track.evaluate((element) => element.scrollLeft)
    await carousel.locator('[data-slot="card-carousel-next"]').click()
    const movedToSecond = await waitForCurrent(carousel, 1)
    const afterNext = await track.evaluate((element) => element.scrollLeft)
    assert(
      movedToSecond,
      `${label}: next arrow did not make dot 2 current`,
      findings
    )
    assert(
      afterNext > before + 20,
      `${label}: next arrow did not scroll the rail (${before} → ${afterNext})`,
      findings
    )

    await carousel.locator('[data-slot="card-carousel-prev"]').click()
    const backToFirst = await waitForCurrent(carousel, 0)
    const afterPrev = await track.evaluate((element) => element.scrollLeft)
    assert(
      backToFirst,
      `${label}: previous arrow did not return to dot 1`,
      findings
    )
    assert(
      afterPrev < afterNext - 20,
      `${label}: previous arrow did not scroll back`,
      findings
    )

    const last = slides - 1
    await carousel.locator('[data-slot="card-carousel-dot"]').nth(last).click()
    const atLast = await waitForCurrent(carousel, last)
    assert(atLast, `${label}: last dot did not become current`, findings)
    const nextAtEnd = await waitForDisabled(
      carousel.locator('[data-slot="card-carousel-next"]')
    )
    assert(
      nextAtEnd,
      `${label}: next arrow is not disabled at the last slide`,
      findings
    )

    await track.focus()
    await page.keyboard.press("Home")
    const atHome = await waitForCurrent(carousel, 0)
    assert(atHome, `${label}: Home key did not return to slide 1`, findings)
    await page.keyboard.press("End")
    const atEnd = await waitForCurrent(carousel, last)
    assert(atEnd, `${label}: End key did not reach the last slide`, findings)
    await page.keyboard.press("ArrowLeft")
    const beforeLast = await waitForCurrent(carousel, Math.max(0, last - 1))
    assert(
      beforeLast,
      `${label}: ArrowLeft did not step back one slide`,
      findings
    )
    await carousel.locator('[data-slot="card-carousel-dot"]').first().click()
    await waitForCurrent(carousel, 0)
  }
  record(`desktop carousel interactions — ${routeLabel}`, findings)
}

async function swipeMobile(context, page, routeLabel) {
  const findings = []
  const carousels = page.locator('[data-slot="card-carousel"]')
  const count = await carousels.count()
  let tested = false
  for (let index = 0; index < count; index += 1) {
    const carousel = carousels.nth(index)
    const label =
      (await carousel.getAttribute("aria-label")) ?? `carousel ${index + 1}`
    const slides = await carousel
      .locator('[data-slot="card-carousel-slide"]')
      .count()
    if (slides < 2) continue
    tested = true
    await carousel.scrollIntoViewIfNeeded()
    await page.waitForTimeout(250)
    const box = await carousel
      .locator('[data-slot="card-carousel-track"]')
      .boundingBox()
    const client = await context.newCDPSession(page)
    await client.send("Input.synthesizeScrollGesture", {
      x: Math.round((box?.x ?? 0) + (box?.width ?? 390) * 0.7),
      y: Math.round((box?.y ?? 0) + (box?.height ?? 480) * 0.42),
      xDistance: -190,
      yDistance: 0,
      speed: 500,
      gestureSourceType: "touch",
      preventFling: true,
    })
    const swiped = await waitForCurrent(carousel, 1)
    assert(swiped, `${label}: touch swipe did not move to slide 2`, findings)
    const arrowDisplay = await carousel
      .locator('[data-slot="card-carousel-next"]')
      .evaluate((element) => getComputedStyle(element).display)
    assert(
      arrowDisplay === "none",
      `${label}: arrows are visible at 390 px (${arrowDisplay})`,
      findings
    )
    await carousel.locator('[data-slot="card-carousel-dot"]').first().tap()
    await waitForCurrent(carousel, 0)
    break
  }
  if (!tested) {
    console.log(
      `[cards-audit] SKIP mobile touch swipe — ${routeLabel} (no multi-card rail)`
    )
    return
  }
  record(`mobile touch swipe — ${routeLabel}`, findings)
}

async function axePage(page) {
  await page.addScriptTag({ content: axeSource })
  return page.evaluate(async () => {
    const result = await window.axe.run()
    return {
      violations: result.violations.map((violation) => ({
        id: violation.id,
        impact: violation.impact,
        help: violation.help,
        nodes: violation.nodes.slice(0, 4).map((node) => node.target),
      })),
      passes: result.passes.length,
      incomplete: result.incomplete.length,
    }
  })
}

const browser = await chromium.launch({
  headless: true,
  executablePath: chromeBin,
  ...(process.getuid?.() === 0 ? { args: ["--no-sandbox"] } : {}),
})

try {
  for (const route of routes) {
    routeSummaries[route] = {}

    // Desktop: card metrics, interactions, axe.
    {
      const { context, page, errors } = await newPage(browser, {
        width: 1440,
        height: 1000,
      })
      const status = await load(page, route)
      const metrics = await cardMetrics(page)
      auditMetrics(`desktop metrics — ${route}`, metrics)
      const statusFindings = []
      assert(status === 200, `expected HTTP 200, got ${status}`, statusFindings)
      assert(
        errors.length === 0,
        `browser errors: ${errors.join(" | ")}`,
        statusFindings
      )
      record(`desktop load — ${route}`, statusFindings)
      await interactDesktop(page, route)
      const axe = await axePage(page)
      const axeFindings = axe.violations.map(
        (violation) =>
          `${violation.id} (${violation.impact}): ${violation.nodes.flat().join(", ")}`
      )
      record(`desktop axe — ${route}`, axeFindings)
      routeSummaries[route].desktop = {
        status,
        errors,
        cardCount: metrics.cards.length,
        carousels: metrics.carousels,
        cards: metrics.cards,
        axe: { ...axe, violations: axe.violations.length },
      }
      await context.close()
    }

    // Mobile: card metrics, touch swipe, axe.
    {
      const { context, page, errors } = await newPage(
        browser,
        { width: 390, height: 844 },
        true
      )
      const status = await load(page, route)
      const metrics = await cardMetrics(page)
      auditMetrics(`mobile metrics — ${route}`, metrics)
      const statusFindings = []
      assert(status === 200, `expected HTTP 200, got ${status}`, statusFindings)
      assert(
        errors.length === 0,
        `browser errors: ${errors.join(" | ")}`,
        statusFindings
      )
      record(`mobile load — ${route}`, statusFindings)
      await swipeMobile(context, page, route)
      const axe = await axePage(page)
      const axeFindings = axe.violations.map(
        (violation) =>
          `${violation.id} (${violation.impact}): ${violation.nodes.flat().join(", ")}`
      )
      record(`mobile axe — ${route}`, axeFindings)
      routeSummaries[route].mobile = {
        status,
        errors,
        cardCount: metrics.cards.length,
        carousels: metrics.carousels,
        cards: metrics.cards,
        axe: { ...axe, violations: axe.violations.length },
      }
      await context.close()
    }

    // Width sweep: overflow and card fit, no axe.
    {
      const findings = []
      for (const width of sweepWidths) {
        const mobile = width < 768
        const { context, page, errors } = await newPage(
          browser,
          { width, height: 1000 },
          mobile
        )
        const status = await load(page, route)
        const metrics = await cardMetrics(page)
        if (status !== 200) findings.push(`${width}px: HTTP ${status}`)
        if (errors.length > 0)
          findings.push(`${width}px: ${errors.join(" | ")}`)
        if (metrics.page.scrollWidth !== metrics.page.clientWidth) {
          findings.push(
            `${width}px: horizontal overflow ${metrics.page.scrollWidth} > ${metrics.page.clientWidth}`
          )
        }
        for (const card of metrics.cards) {
          if (!card.childrenWithinCard)
            findings.push(
              `${width}px: copy/actions overflow card « ${card.title} »`
            )
          if (!card.visual.fillsCard)
            findings.push(
              `${width}px: visual does not fill card « ${card.title} »`
            )
        }
        for (const carousel of metrics.carousels) {
          if (
            width < 768 &&
            carousel.slides > 1 &&
            carousel.nextDisplay !== "none"
          ) {
            findings.push(
              `${width}px: arrows visible below 768 px on « ${carousel.label} »`
            )
          }
          if (
            width >= 768 &&
            carousel.slides > 1 &&
            carousel.nextDisplay === "none"
          ) {
            findings.push(
              `${width}px: arrows hidden at ${width} px on « ${carousel.label} »`
            )
          }
        }
        await context.close()
      }
      record(`width sweep 320–1440 px — ${route}`, findings)
      routeSummaries[route].sweep = { widths: sweepWidths, findings }
    }
  }

  // Reduced motion on the first route.
  {
    const { context, page, errors } = await newPage(
      browser,
      { width: 1440, height: 1000 },
      false,
      "reduce"
    )
    const status = await load(page, routes[0])
    const findings = []
    if (status !== 200) findings.push(`HTTP ${status}`)
    if (errors.length > 0) findings.push(errors.join(" | "))
    const computed = await page.evaluate(() => {
      const track = document.querySelector('[data-slot="card-carousel-track"]')
      const media = document.querySelector('[data-slot="feature-card-media"]')
      return {
        trackBehavior: track ? getComputedStyle(track).scrollBehavior : null,
        mediaTransition: media
          ? getComputedStyle(media).transitionDuration
          : null,
      }
    })
    if (computed.trackBehavior !== "auto") {
      findings.push(
        `reduced motion track scroll-behavior is ${computed.trackBehavior}`
      )
    }
    if (computed.mediaTransition !== "0s") {
      findings.push(
        `reduced motion artwork transition-duration is ${computed.mediaTransition}`
      )
    }
    const next = page.locator('[data-slot="card-carousel-next"]').first()
    if (await next.count()) {
      await next.click()
      await page.waitForTimeout(60)
      const behavior = await page.evaluate(() => {
        const track = document.querySelector(
          '[data-slot="card-carousel-track"]'
        )
        return {
          scrollLeft: Math.round(track?.scrollLeft ?? 0),
          transform: getComputedStyle(
            document.querySelector('[data-slot="feature-card-media"]')
          ).transform,
        }
      })
      if (behavior.scrollLeft <= 20)
        findings.push("reduced-motion arrow click did not move immediately")
      await page.locator('[data-slot="feature-card"]').first().hover()
      const hovered = await page
        .locator('[data-slot="feature-card-media"]')
        .first()
        .evaluate((element) => getComputedStyle(element).transform)
      if (hovered !== "none")
        findings.push(`reduced-motion hover transform is ${hovered}`)
    }
    record(`reduced motion — ${routes[0]}`, findings)
    routeSummaries.reducedMotion = { ...computed, findings }
    await context.close()
  }
} finally {
  await browser.close()
}

const findingsCount = checks.reduce(
  (sum, check) => sum + check.findings.length,
  0
)
const report = {
  pass: findingsCount === 0,
  meta: {
    baseUrl,
    scenario,
    routes,
    sweepWidths,
    chrome: chromeBin,
    timestamp: new Date().toISOString(),
    playwrightCore: require("playwright-core/package.json").version,
    axeCore: require("axe-core/package.json").version,
  },
  checks,
  routes: routeSummaries,
}

if (outFile) {
  fs.mkdirSync(path.dirname(outFile), { recursive: true })
  fs.writeFileSync(outFile, `${JSON.stringify(report, null, 2)}\n`)
  console.log(`[cards-audit] evidence written to ${outFile}`)
}

console.log(
  `[cards-audit] ${checks.length - checks.filter((check) => check.findings.length > 0).length}/${checks.length} checks passed, ${findingsCount} findings`
)
process.exitCode = report.pass ? 0 : 1
