/**
 * Deterministic visual baselines for the card system.
 *
 * Baselines are rendered by Chromium 161 in the pinned Playwright 1.66.1
 * Linux image (`scripts/browser/Dockerfile`, the same image the CI `browser`
 * job runs in). The page clock is fixed, motion is reduced, animations are
 * disabled for the capture, locale and timezone are fixed and deviceScaleFactor
 * is 1. Each snapshot is a small, focused region (one carousel or one card),
 * never a full page.
 *
 * Update policy: `npm run test:browser:baselines` rebuilds the baselines inside
 * the pinned Linux image. A non-Linux run only asserts behaviour and skips the
 * pixel comparison unless BROWSER_REQUIRE_VISUALS=1.
 */
import fs from "node:fs"
import path from "node:path"

import sharp from "sharp"

import { PROJECT_ROOT, DESKTOP_VIEWPORT, MOBILE_VIEWPORT } from "./harness.mjs"
import { waitForMapReady } from "./presence-map.mjs"

export const FIXED_TIME = "2026-01-15T12:00:00.000Z"

const desktop = DESKTOP_VIEWPORT
const mobile = MOBILE_VIEWPORT

/**
 * Focused visual states. `ariaLabel` selects one carousel region (the
 * component appends " — cartes"); `selector` + `hasText` selects one card.
 * `slide` moves a multi-card rail to that zero-based slide before capture.
 */
export const SNAPSHOTS = [
  {
    name: "accueil-domaines-desktop",
    scenario: "p1-chantiers-mixte",
    route: "/",
    viewport: desktop,
    ariaLabel: "Domaines d’activité",
  },
  {
    name: "accueil-realisations-desktop",
    scenario: "p1-chantiers-mixte",
    route: "/",
    viewport: desktop,
    ariaLabel: "Réalisations choisies",
  },
  {
    name: "accueil-chantiers-desktop",
    scenario: "p1-chantiers-mixte",
    route: "/",
    viewport: desktop,
    ariaLabel: "Chantiers en cours",
  },
  {
    name: "accueil-engagements-desktop",
    scenario: "p1-chantiers-mixte",
    route: "/",
    viewport: desktop,
    ariaLabel: "Engagements",
  },
  {
    name: "accueil-domaines-mobile",
    scenario: "p1-chantiers-mixte",
    route: "/",
    viewport: mobile,
    ariaLabel: "Domaines d’activité",
  },
  {
    name: "domaines-index-desktop",
    scenario: "p1-chantiers-mixte",
    route: "/domaines-activite",
    viewport: desktop,
    ariaLabel: "Domaines d’activité",
  },
  {
    name: "domaines-index-mobile",
    scenario: "p1-chantiers-mixte",
    route: "/domaines-activite",
    viewport: mobile,
    ariaLabel: "Domaines d’activité",
  },
  {
    name: "domaines-sans-resume-desktop",
    scenario: "p3",
    route: "/domaines-activite",
    viewport: desktop,
    selector: '[data-slot="feature-card"]',
    hasText: "Énergies renouvelables et solaire",
  },
  {
    name: "realisations-index-desktop",
    scenario: "p1-chantiers-mixte",
    route: "/realisations",
    viewport: desktop,
    ariaLabel: "Réalisations livrées",
  },
  {
    name: "realisations-index-mobile",
    scenario: "p1-chantiers-mixte",
    route: "/realisations",
    viewport: mobile,
    ariaLabel: "Réalisations livrées",
  },
  {
    name: "realisations-chantiers-desktop",
    scenario: "p1-chantiers-mixte",
    route: "/realisations",
    viewport: desktop,
    ariaLabel: "Chantiers en cours",
  },
  {
    name: "realisations-chantiers-mobile",
    scenario: "p1-chantiers-mixte",
    route: "/realisations",
    viewport: mobile,
    ariaLabel: "Chantiers en cours",
  },
  {
    name: "filtre-eclairage-desktop",
    scenario: "p1-realisations-filter",
    route: "/realisations?domaine=eclairage-public",
    viewport: desktop,
    ariaLabel: "Réalisations livrées",
  },
  {
    name: "domaine-liees-desktop",
    scenario: "p1-realisations-filter",
    route: "/domaines-activite/eclairage-public",
    viewport: desktop,
    ariaLabel: "Réalisations dans ce domaine",
  },
  {
    name: "fiche-liees-single-desktop",
    scenario: "p1-realisations-same-domaine",
    route: "/realisations/eclairage-public-rabat-sale-2024",
    viewport: desktop,
    ariaLabel: "Réalisations dans ce domaine",
  },
  {
    name: "media-cover-cleared-desktop",
    scenario: "p1-realisations-media",
    route: "/realisations",
    viewport: desktop,
    ariaLabel: "Réalisations livrées",
    slide: 1,
    waitForImages: true,
  },
  {
    name: "media-cover-cleared-mobile",
    scenario: "p1-realisations-media",
    route: "/realisations",
    viewport: mobile,
    ariaLabel: "Réalisations livrées",
    slide: 1,
    waitForImages: true,
  },
  {
    name: "media-fallback-pending-desktop",
    scenario: "p1-realisations-media",
    route: "/realisations",
    viewport: desktop,
    selector: '[data-slot="feature-card"]',
    hasText: "Deux postes de transformation à Kénitra",
  },
  {
    name: "media-fallback-pending-mobile",
    scenario: "p1-realisations-media",
    route: "/realisations",
    viewport: mobile,
    selector: '[data-slot="feature-card"]',
    hasText: "Deux postes de transformation à Kénitra",
  },
  {
    name: "hero-home-fallback-desktop",
    scenario: "p1-chantiers-mixte",
    route: "/",
    viewport: desktop,
    selector: '[data-slot="hero-stage"]',
  },
  {
    name: "hero-home-fallback-mobile",
    scenario: "p1-chantiers-mixte",
    route: "/",
    viewport: mobile,
    selector: '[data-slot="hero-stage"]',
  },
  {
    name: "hero-home-image-desktop",
    scenario: "p1-hero-image",
    route: "/",
    viewport: desktop,
    selector: '[data-slot="hero-stage"]',
    waitForImages: true,
  },
  {
    name: "hero-home-image-mobile",
    scenario: "p1-hero-image",
    route: "/",
    viewport: mobile,
    selector: '[data-slot="hero-stage"]',
    waitForImages: true,
  },
  {
    name: "hero-domaine-desktop",
    scenario: "p1-chantiers-mixte",
    route: "/domaines-activite/eclairage-public",
    viewport: desktop,
    selector: '[data-slot="domain-hero-stage"]',
  },
  {
    name: "hero-domaine-mobile",
    scenario: "p1-chantiers-mixte",
    route: "/domaines-activite/eclairage-public",
    viewport: mobile,
    selector: '[data-slot="domain-hero-stage"]',
  },
  {
    name: "carte-accueil-launch-desktop",
    scenario: "p1",
    route: "/",
    viewport: desktop,
    selector: '[data-slot="presence-map"]',
    waitForMap: true,
  },
  {
    name: "carte-accueil-launch-mobile",
    scenario: "p1",
    route: "/",
    viewport: mobile,
    selector: '[data-slot="presence-map"]',
    waitForMap: true,
  },
  {
    name: "carte-contact-launch-desktop",
    scenario: "p1",
    route: "/contact",
    viewport: desktop,
    selector: '[data-slot="presence-map"]',
    waitForMap: true,
  },
  {
    name: "carte-contact-launch-mobile",
    scenario: "p1",
    route: "/contact",
    viewport: mobile,
    selector: '[data-slot="presence-map"]',
    waitForMap: true,
  },
  {
    name: "carte-accueil-mapped-desktop",
    scenario: "p1-presence-map",
    route: "/",
    viewport: desktop,
    selector: '[data-slot="presence-map"]',
    waitForMap: true,
  },
  {
    name: "carte-accueil-mapped-mobile",
    scenario: "p1-presence-map",
    route: "/",
    viewport: mobile,
    selector: '[data-slot="presence-map"]',
    waitForMap: true,
  },
  {
    name: "carte-contact-mapped-desktop",
    scenario: "p1-presence-map",
    route: "/contact",
    viewport: desktop,
    selector: '[data-slot="presence-map"]',
    waitForMap: true,
  },
  {
    name: "carte-contact-mapped-mobile",
    scenario: "p1-presence-map",
    route: "/contact",
    viewport: mobile,
    selector: '[data-slot="presence-map"]',
    waitForMap: true,
  },
  {
    name: "carte-accueil-card-desktop",
    scenario: "p1-presence-map",
    route: "/",
    viewport: desktop,
    selector: ".presence-map__frame",
    waitForMap: true,
    openMapLocationId: "eclairage-public-rabat-sale-2024:ave-hassan-ii",
    waitForImages: true,
  },
  {
    name: "carte-accueil-card-mobile",
    scenario: "p1-presence-map",
    route: "/",
    viewport: mobile,
    selector: ".presence-map__frame",
    waitForMap: true,
    openMapLocationId: "eclairage-public-rabat-sale-2024:ave-hassan-ii",
    waitForImages: true,
  },
]

export function snapshotsFor(scenario) {
  return SNAPSHOTS.filter((snapshot) => snapshot.scenario === scenario)
}

export function baselineDir() {
  return (
    process.env.BROWSER_BASELINE_DIR ??
    path.join(PROJECT_ROOT, "tests", "browser", "baselines")
  )
}

function locatorFor(page, snapshot) {
  if (snapshot.ariaLabel) {
    return page.locator(
      `[data-slot="card-carousel"][aria-label=${JSON.stringify(`${snapshot.ariaLabel} — cartes`)}]`
    )
  }
  return page
    .locator(snapshot.selector, snapshot.hasText ? { hasText: snapshot.hasText } : {})
    .nth(0)
}

/**
 * Capture one snapshot region in an already-open session.
 * @returns {Promise<Buffer>}
 */
export async function captureSnapshot(session, snapshot) {
  const page = session.page
  const status = await session.goto(snapshot.route)
  if (status !== 200) {
    throw new Error(`snapshot ${snapshot.name}: expected HTTP 200, got ${status}`)
  }
  // Freeze Date.now()/new Date() but keep timers and rAF running.
  await page.clock.setFixedTime(new Date(FIXED_TIME))
  const locator = locatorFor(page, snapshot)
  await locator.waitFor({ state: "visible", timeout: 15_000 })
  if (snapshot.waitForMap) {
    await waitForMapReady(page)
    if (snapshot.openMapLocationId) {
      const trigger = page.locator(
        `.presence-map__list-item[data-location-id="${snapshot.openMapLocationId}"] .presence-map__list-btn`
      )
      await trigger.scrollIntoViewIfNeeded()
      await trigger.click()
      await page
        .locator('[data-slot="presence-map-card"][data-kind="location"]')
        .waitFor({ state: "visible", timeout: 10_000 })
      await page.waitForTimeout(600)
    }
    // Position the map cleanly below the sticky 56 px header before capture.
    await page.evaluate((sel) => {
      const el = document.querySelector(sel)
      if (!el) return
      const header = document.querySelector("header")
      const offset = (header ? header.getBoundingClientRect().height : 56) + 8
      const top = el.getBoundingClientRect().top + window.scrollY - offset
      window.scrollTo({ top: Math.max(0, top), behavior: "instant" })
    }, snapshot.selector)
    await page.waitForTimeout(150)
  }
  if (typeof snapshot.slide === "number" && snapshot.slide > 0) {
    const carousel = locator
    const dot = carousel.locator('[data-slot="card-carousel-dot"]').nth(snapshot.slide)
    await dot.click()
    await page.waitForFunction(
      ([element, index]) =>
        element
          .querySelectorAll('[data-slot="card-carousel-dot"]')
          [index]?.getAttribute("aria-current") === "true",
      [await carousel.elementHandle(), snapshot.slide],
      { timeout: 8_000 }
    )
    await page.waitForTimeout(700)
  }
  if (snapshot.waitForImages) {
    await page.waitForFunction(
      (selector) => {
        const region = document.querySelector(selector)
        if (!region) return false
        const images = [...region.querySelectorAll("img")]
        return (
          images.length > 0 &&
          images.every((image) => image.complete && image.naturalWidth > 0)
        )
      },
      snapshot.ariaLabel
        ? `[data-slot="card-carousel"][aria-label=${JSON.stringify(`${snapshot.ariaLabel} — cartes`)}]`
        : snapshot.selector
    )
  }
  if (!snapshot.waitForMap) {
    await locator.scrollIntoViewIfNeeded()
  }
  await page.mouse.move(0, 0)
  await page.evaluate(async () => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
    window.scrollTo(0, window.scrollY)
    await document.fonts.ready
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))
    )
  })
  await page.waitForTimeout(80)
  return locator.screenshot({
    animations: "disabled",
    caret: "hide",
    scale: "css",
    timeout: 30_000,
  })
}

const PIXEL_THRESHOLD = 12 // max per-channel delta treated as antialiasing noise
const MAX_DIFF_RATIO = 0.0005 // 0.05 % of pixels

/**
 * Compare one actual PNG with its committed baseline; write the actual and a
 * red-marked diff on mismatch. In update mode, writes the baseline instead.
 */
export async function compareSnapshot(snapshot, actual, { update = false } = {}) {
  const dir = baselineDir()
  const baselinePath = path.join(dir, `${snapshot.name}.png`)
  const artifactDir = path.join(
    process.env.BROWSER_ARTIFACTS_DIR ??
      path.join(PROJECT_ROOT, "browser-artifacts"),
    "snapshots"
  )
  if (update) {
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(baselinePath, actual)
    return { status: "updated", baselinePath }
  }
  if (!fs.existsSync(baselinePath)) {
    fs.mkdirSync(artifactDir, { recursive: true })
    fs.writeFileSync(path.join(artifactDir, `${snapshot.name}.actual.png`), actual)
    return {
      status: "missing",
      message: `missing baseline ${path.relative(PROJECT_ROOT, baselinePath)} — run npm run test:browser:baselines in the pinned Linux image`,
    }
  }
  const baseline = fs.readFileSync(baselinePath)
  const [expectedRaw, actualRaw] = await Promise.all(
    [baseline, actual].map((buffer) =>
      sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    )
  )
  const width = expectedRaw.info.width
  const height = expectedRaw.info.height
  if (
    actualRaw.info.width !== width ||
    actualRaw.info.height !== height
  ) {
    fs.mkdirSync(artifactDir, { recursive: true })
    fs.writeFileSync(path.join(artifactDir, `${snapshot.name}.actual.png`), actual)
    return {
      status: "fail",
      message: `snapshot ${snapshot.name}: dimensions ${actualRaw.info.width}×${actualRaw.info.height} differ from baseline ${width}×${height}`,
    }
  }
  const expected = expectedRaw.data
  const observed = actualRaw.data
  const diffPixels = new Uint8ClampedArray(width * height * 4)
  let differing = 0
  for (let pixel = 0; pixel < width * height; pixel += 1) {
    const offset = pixel * 4
    let delta = 0
    for (let channel = 0; channel < 4; channel += 1) {
      delta = Math.max(
        delta,
        Math.abs(expected[offset + channel] - observed[offset + channel])
      )
    }
    const differs = delta > PIXEL_THRESHOLD
    if (differs) differing += 1
    if (differs) {
      diffPixels[offset] = 255
      diffPixels[offset + 1] = 32
      diffPixels[offset + 2] = 32
      diffPixels[offset + 3] = 255
    } else {
      const gray =
        0.2126 * observed[offset] +
        0.7152 * observed[offset + 1] +
        0.0722 * observed[offset + 2]
      const dimmed = Math.round(120 + gray * 0.45)
      diffPixels[offset] = dimmed
      diffPixels[offset + 1] = dimmed
      diffPixels[offset + 2] = dimmed
      diffPixels[offset + 3] = 255
    }
  }
  const ratio = differing / (width * height)
  if (ratio <= MAX_DIFF_RATIO) {
    return { status: "pass", diffRatio: ratio, diffPixels: differing }
  }
  fs.mkdirSync(artifactDir, { recursive: true })
  fs.writeFileSync(path.join(artifactDir, `${snapshot.name}.actual.png`), actual)
  fs.writeFileSync(path.join(artifactDir, `${snapshot.name}.diff.png`), baseline)
  await sharp(Buffer.from(diffPixels), {
    raw: { width, height, channels: 4 },
  })
    .png()
    .toFile(path.join(artifactDir, `${snapshot.name}.diff.png`))
  return {
    status: "fail",
    message: `snapshot ${snapshot.name}: ${differing} pixels (${(ratio * 100).toFixed(3)} %) differ from baseline beyond ±${PIXEL_THRESHOLD}/255`,
    diffRatio: ratio,
    diffPixels: differing,
  }
}
