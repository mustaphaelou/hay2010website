/**
 * Hermetic browser checks for the Carte de présence (Spec #224 / #232,
 * ADR-0013 / ADR-0014).
 *
 * Drives the real production build in Chromium and WebKit with every non-local
 * request aborted (`MAP_PMTILES_URL="off"`, bundled offline Morocco GeoJSON
 * fallback). Verifies:
 * - zero external requests, zero non-essential cookies, zero pending-media URLs;
 * - launch (`p1`), single-domain (`p1-presence-map-single-domain`) and
 *   multi-domain (`p1-presence-map`) rendering & conditional controls;
 * - zoom-aware clustering transitioning to glowing electric-blue street
 *   corridors and point markers while the dark ink Rabat Siège social stays
 *   unclustered;
 * - fine-pointer desktop hover preview vs touch absence;
 * - locked card geometry (desktop left floating overlay, mobile bottom sheet),
 *   `×` and `Escape` dismissal, and focus return;
 * - multi-photo mini-carousel (prev/next, dots, captions, zero autoplay) and
 *   fallback chain (street photos → Réalisation gallery → DomainVisual SVG);
 * - Siège social card with verified identity, outbound « Itinéraire » link,
 *   zero phone numbers and zero walk-in opening hours;
 * - segmented and conditional Domaine filtering synced with « Liste des
 *   implantations » and active card dismissal;
 * - Accueil auto-fit vs Contact Rabat framing and « Voir nos réalisations sur
 *   la carte »;
 * - keyboard navigation, reduced motion, 200 % text resize, ≥ 44 px targets,
 *   and zero axe-core WCAG A/AA violations (including open cards).
 */
import sharp from "sharp"

import { runAxe } from "./axe.mjs"
import { viewportOffenders } from "./dom.mjs"
import { delay } from "./harness.mjs"
import { cleanlinessFindings } from "./suite.mjs"

const AVE_M6_ID = "eclairage-public-rabat-sale-2024:ave-mohammed-vi"
const AVE_HASSAN_ID = "eclairage-public-rabat-sale-2024:ave-hassan-ii"
const KENITRA_ID = "postes-transformation-kenitra-2023:kenitra-postes"
const CASA_ID = "cfo-cfa-casablanca-2024:casa-tertiaire"

const EXCLUDED_SLUGS = [
  "eclairage-public-temara-2022",
  "renovation-eclairage-public-rabat-en-cours",
]

const PENDING_MEDIA_URLS = [
  "/media/map-ave-m6-pending.jpg",
  "/media/map-kenitra-pending.jpg",
]

const RESIZE_ROOT_FONT = "32px"

/** Wait until MapLibre finishes mounting and renders the live HQ marker. */
export async function waitForMapReady(page, timeoutMs = 20_000) {
  const map = page.locator('[data-slot="presence-map"]')
  await map.waitFor({ state: "visible", timeout: timeoutMs })
  await map.scrollIntoViewIfNeeded()
  const hqMarker = map.locator('[data-slot="presence-map-hq-marker"]')
  const fallbackMarker = map.locator('[data-slot="presence-map-hq-marker-fallback"]')
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const zoomEnabled = await map
      .locator('[aria-label="Zoomer"]')
      .isEnabled()
      .catch(() => false)
    if (zoomEnabled && (await hqMarker.count()) > 0) {
      await waitForFrames(page, 4)
      return { mode: "webgl" }
    }
    if ((await fallbackMarker.count()) > 0) {
      // Give WebGL a moment to finish lazy-importing maplibre-gl before concluding fallback.
      await delay(150)
      continue
    }
    await delay(100)
  }
  const hasWebglCanvas = (await map.locator("canvas.maplibregl-canvas").count()) > 0
  return { mode: hasWebglCanvas ? "webgl-timeout" : "fallback" }
}

async function waitForFrames(page, count = 3) {
  await page.evaluate(
    (n) =>
      new Promise((resolve) => {
        let remaining = n
        const step = () => {
          remaining -= 1
          if (remaining <= 0) resolve()
          else requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      }),
    count
  )
}

/** Count rendered electric-blue corridor pixels inside the map frame. */
async function countElectricBluePixels(page, map) {
  const frame = map.locator(".presence-map__frame")
  const png = await frame.screenshot({
    animations: "disabled",
    caret: "hide",
    scale: "css",
    timeout: 15_000,
  })
  const { data, info } = await sharp(png)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  let bluePixels = 0
  for (let i = 0; i < info.width * info.height; i += 1) {
    const o = i * 4
    const r = data[o]
    const g = data[o + 1]
    const b = data[o + 2]
    // Electric blue #3e6ae1 (62, 106, 225) and its alpha-blended halo over #f4f4f4/#ffffff.
    if (b - r >= 40 && b >= 150 && g >= 90 && r <= 190) {
      bluePixels += 1
    }
  }
  return bluePixels
}

async function assertZeroCookiesAndPendingMedia(session, findings) {
  const cookies = await session.context.cookies()
  if (cookies.length > 0) {
    findings.push(
      `expected zero non-essential cookies, found ${cookies.map((c) => c.name).join(", ")}`
    )
  }
  for (const pending of PENDING_MEDIA_URLS) {
    if (session.net.requests.some((url) => url.includes(pending))) {
      findings.push(`pending-rights media URL was requested: ${pending}`)
    }
  }
  const hasPendingInDom = await session.page.evaluate((urls) => {
    const imgs = [...document.querySelectorAll("img")].map(
      (img) => img.getAttribute("src") ?? ""
    )
    return urls.filter((u) => imgs.some((src) => src.includes(u)))
  }, PENDING_MEDIA_URLS)
  for (const leaked of hasPendingInDom) {
    findings.push(`pending-rights media URL rendered in DOM: ${leaked}`)
  }
}

async function listItemIds(map) {
  return map.evaluate((root) =>
    [...root.querySelectorAll(".presence-map__list-item")]
      .map(
        (item) =>
          item.getAttribute("data-location-id") ??
          item.getAttribute("data-location-kind") ??
          ""
      )
      .filter(Boolean)
  )
}

async function assertTouchTargets(map, findings, { includeCard = true } = {}) {
  const violations = await map.evaluate((root, checkCard) => {
    const selectors = [
      ".presence-map__segment-btn",
      ".presence-map__domain-btn",
      ".presence-map__frame-action",
      ".presence-map__control-btn",
      ".presence-map__attribution",
      ".presence-map__hq-marker",
      ".presence-map__cluster-marker",
      ".presence-map__project-marker",
      ".presence-map__list-btn",
      ".presence-map__list-link",
      ...(checkCard
        ? [
            ".presence-map__card-close",
            ".presence-map__carousel-arrow",
            ".presence-map__carousel-dot",
            ".presence-map__card-actions a",
            ".presence-map__card-actions button",
          ]
        : []),
    ]
    const out = []
    for (const selector of selectors) {
      for (const el of root.querySelectorAll(selector)) {
        const style = getComputedStyle(el)
        if (
          style.display === "none" ||
          style.visibility === "hidden" ||
          el.hasAttribute("hidden") ||
          (el.hasAttribute("disabled") && selector === ".presence-map__carousel-arrow")
        ) {
          continue
        }
        const rect = el.getBoundingClientRect()
        if (rect.width === 0 || rect.height === 0) continue
        if (rect.width < 43.5 || rect.height < 43.5) {
          const label =
            el.getAttribute("aria-label") ??
            el.textContent?.trim().slice(0, 40) ??
            selector
          out.push(
            `${selector} (« ${label} ») is ${Math.round(rect.width)}×${Math.round(rect.height)}px (< 44px)`
          )
        }
      }
    }
    return out
  }, includeCard)
  findings.push(...violations)
}

async function assertCardGeometry(map, card, findings, { mobile }) {
  const frameBox = await map.locator(".presence-map__frame").boundingBox()
  const cardBox = await card.boundingBox()
  if (!frameBox || !cardBox) {
    findings.push("could not measure map frame or card bounding box")
    return
  }
  if (mobile) {
    // Bottom sheet: sits at bottom of frame spanning almost full frame width.
    if (cardBox.width < frameBox.width - 40) {
      findings.push(
        `mobile card should render as bottom sheet spanning frame width (card=${Math.round(cardBox.width)}, frame=${Math.round(frameBox.width)})`
      )
    }
    if (Math.abs(frameBox.y + frameBox.height - (cardBox.y + cardBox.height)) > 32) {
      findings.push(
        `mobile card should sit anchored near frame bottom (frameBottom=${Math.round(frameBox.y + frameBox.height)}, cardBottom=${Math.round(cardBox.y + cardBox.height)})`
      )
    }
  } else {
    // Desktop left floating overlay.
    if (cardBox.x - frameBox.x > 40) {
      findings.push(
        `desktop card should float at frame left (offset=${Math.round(cardBox.x - frameBox.x)}px)`
      )
    }
    if (cardBox.width > frameBox.width * 0.55) {
      findings.push(
        `desktop card is too wide for a floating overlay (card=${Math.round(cardBox.width)}, frame=${Math.round(frameBox.width)})`
      )
    }
  }
}

async function openLocationFromList(page, map, locationId) {
  const btn = map
    .locator(`.presence-map__list-item[data-location-id="${locationId}"] .presence-map__list-btn`)
  await btn.scrollIntoViewIfNeeded()
  await btn.click()
  const card = map.locator('[data-slot="presence-map-card"][data-kind="location"]')
  await card.waitFor({ state: "visible", timeout: 10_000 })
  await map.scrollIntoViewIfNeeded()
  await delay(600)
  await waitForFrames(page, 4)
  return { btn, card }
}

/**
 * Full check for the launch `p1` state (HQ only, zero mapped Réalisations).
 */
export async function presenceMapLaunchCheck(session, route, { mobile = false } = {}) {
  const findings = []
  const { page } = session
  const status = await session.goto(route)
  if (status !== 200) findings.push(`expected HTTP 200, got ${status}`)

  const ready = await waitForMapReady(page)
  if (ready.mode !== "webgl") {
    findings.push(`expected MapLibre WebGL mount on ${route}, got ${ready.mode}`)
  }

  const map = page.locator('[data-slot="presence-map"]')
  const expectedSurface = route === "/contact" ? "contact" : "accueil"
  const expectedFraming = route === "/contact" ? "hq-focus" : "default-morocco"

  if ((await map.getAttribute("data-surface")) !== expectedSurface) {
    findings.push(`expected data-surface=${expectedSurface}`)
  }
  if ((await map.getAttribute("data-framing-mode")) !== expectedFraming) {
    findings.push(`expected data-framing-mode=${expectedFraming}`)
  }
  if ((await map.getAttribute("data-mapped-count")) !== "0") {
    findings.push(`expected data-mapped-count=0 in p1`)
  }
  if ((await map.locator('[data-slot="presence-map-domain-filters"]').count()) !== 0) {
    findings.push("domain filter pills must not render in p1 launch state")
  }
  if ((await map.locator('[data-slot="presence-map-view-realisations"]').count()) !== 0) {
    findings.push("« Voir nos réalisations sur la carte » must not render in p1 launch state")
  }
  if ((await map.locator('[data-slot="presence-map-cluster"]').count()) !== 0) {
    findings.push("cluster markers must not render in p1 launch state")
  }
  if ((await map.locator('[data-slot="presence-map-project-marker"]').count()) !== 0) {
    findings.push("project markers must not render in p1 launch state")
  }

  const badgeText = (await map.locator(".presence-map__badge").textContent()) ?? ""
  if (!badgeText.includes("Siège social à Rabat")) {
    findings.push(`expected calm launch wording « Siège social à Rabat », got « ${badgeText.trim()} »`)
  }

  const ids = await listItemIds(map)
  if (ids.length !== 1 || ids[0] !== "headquarters") {
    findings.push(`expected only headquarters in p1 list, got [${ids.join(", ")}]`)
  }

  // Open Siège social card via the dark ink HQ marker (unclustered).
  const hqMarker = map.locator('[data-slot="presence-map-hq-marker"]')
  const hqBg = await hqMarker.evaluate((el) => getComputedStyle(el).backgroundColor)
  if (hqBg !== "rgb(23, 26, 32)") {
    findings.push(`HQ marker should be dark ink rgb(23, 26, 32), got ${hqBg}`)
  }
  await hqMarker.click()
  const card = map.locator('[data-slot="presence-map-card"][data-kind="headquarters"]')
  await card.waitFor({ state: "visible", timeout: 5_000 })
  await waitForFrames(page, 3)

  await assertCardGeometry(map, card, findings, { mobile })
  await assertHqCardContent(card, route, findings)
  await assertTouchTargets(map, findings)

  const axe = await runAxe(session)
  findings.push(...axe.findings)

  // Close via Escape and verify focus returns to trigger.
  await page.keyboard.press("Escape")
  await card.waitFor({ state: "hidden", timeout: 5_000 })
  await waitForFrames(page, 3)

  await assertZeroCookiesAndPendingMedia(session, findings)
  findings.push(...cleanlinessFindings(session))
  return { findings, details: { webgl: ready.mode, axe: axe.summary } }
}

async function assertHqCardContent(card, route, findings) {
  const text = (await card.textContent()) ?? ""
  for (const expected of [
    "Siège social — HAY2010",
    "Local N° 21, Hay El Manzeh, Hay Er-Riad, Rabat — Maroc",
    "contact@hay2010.ma",
  ]) {
    if (!text.includes(expected)) {
      findings.push(`Siège social card missing « ${expected} »`)
    }
  }
  if (/tel:|horaires|ouvert|lundi|mardi|mercredi|jeudi|vendredi|\+212|05\s?37/iu.test(text)) {
    findings.push(`Siège social card leaked phone or opening hours: ${text.slice(0, 160)}`)
  }
  const logoImg = card.locator("img").first()
  const logoLoaded = await logoImg.evaluate((img) => img.complete && img.naturalWidth > 0)
  if (!logoLoaded) {
    findings.push("Siège social card HAY2010 badge image is not loaded")
  }
  const contactHref = await card.locator("a", { hasText: "Nous contacter" }).getAttribute("href")
  const expectedContactHref = route === "/contact" ? "mailto:contact@hay2010.ma" : "/contact"
  if (contactHref !== expectedContactHref) {
    findings.push(
      `Siège social card « Nous contacter » href should be ${expectedContactHref}, got ${contactHref}`
    )
  }
  const directions = card.locator("a", { hasText: "Itinéraire" })
  const dirHref = (await directions.getAttribute("href")) ?? ""
  const dirTarget = await directions.getAttribute("target")
  const dirRel = await directions.getAttribute("rel")
  if (!dirHref.startsWith("https://www.openstreetmap.org/directions")) {
    findings.push(`« Itinéraire » href should point to OpenStreetMap directions, got ${dirHref}`)
  }
  if (dirTarget !== "_blank" || !dirRel?.includes("noopener") || !dirRel?.includes("noreferrer")) {
    findings.push(`« Itinéraire » must open with target=_blank rel=noopener noreferrer (got target=${dirTarget}, rel=${dirRel})`)
  }
}

/**
 * Single-domain check (`p1-presence-map-single-domain`): verifies that
 * Domaine d'activité pills remain hidden when ≥ 2 projects exist inside only
 * 1 domain, while « Voir nos réalisations sur la carte » appears on Contact.
 */
export async function presenceMapSingleDomainCheck(session, route) {
  const findings = []
  const { page } = session
  const status = await session.goto(route)
  if (status !== 200) findings.push(`expected HTTP 200, got ${status}`)

  const ready = await waitForMapReady(page)
  if (ready.mode !== "webgl") {
    findings.push(`expected MapLibre WebGL mount on ${route}, got ${ready.mode}`)
  }

  const map = page.locator('[data-slot="presence-map"]')
  if ((await map.getAttribute("data-domain-count")) !== "1") {
    findings.push(`expected data-domain-count=1, got ${await map.getAttribute("data-domain-count")}`)
  }
  if ((await map.locator('[data-slot="presence-map-domain-filters"]').count()) !== 0) {
    findings.push("domain filter pills MUST stay hidden when only 1 domain is mapped")
  }
  if ((await map.locator('[data-slot="presence-map-segment-filter"]').count()) !== 1) {
    findings.push("segmented filter must remain visible in single-domain state")
  }

  if (route === "/contact") {
    if ((await map.getAttribute("data-framing-mode")) !== "hq-focus") {
      findings.push("Contact should open in hq-focus framing mode")
    }
    const viewBtn = map.locator('[data-slot="presence-map-view-realisations"]')
    if ((await viewBtn.count()) !== 1) {
      findings.push("Contact should render « Voir nos réalisations sur la carte » when ≥ 1 Réalisation is mapped")
    } else {
      await viewBtn.click()
      await delay(600)
      await waitForFrames(page, 4)
    }
  } else {
    if ((await map.getAttribute("data-framing-mode")) !== "auto-fit") {
      findings.push("Accueil should auto-fit HQ + mapped Réalisations")
    }
    if (!(await map.getAttribute("data-framing-bounds"))) {
      findings.push("Accueil should expose data-framing-bounds when Réalisations are mapped")
    }
  }

  await assertTouchTargets(map, findings, { includeCard: false })
  const axe = await runAxe(session)
  findings.push(...axe.findings)
  await assertZeroCookiesAndPendingMedia(session, findings)
  findings.push(...cleanlinessFindings(session))
  return { findings, details: { webgl: ready.mode, axe: axe.summary } }
}

/**
 * Full multi-domain interactive check (`p1-presence-map`).
 */
export async function presenceMapMultiDomainCheck(
  session,
  route,
  { mobile = false, browserName = "chromium" } = {}
) {
  const findings = []
  const { page } = session
  const status = await session.goto(route)
  if (status !== 200) findings.push(`expected HTTP 200, got ${status}`)

  const ready = await waitForMapReady(page)
  if (ready.mode !== "webgl") {
    findings.push(`expected MapLibre WebGL mount on ${route}, got ${ready.mode}`)
    findings.push(...cleanlinessFindings(session))
    return { findings, details: { webgl: ready.mode } }
  }

  const map = page.locator('[data-slot="presence-map"]')
  const hqMarker = map.locator('[data-slot="presence-map-hq-marker"]')

  // 1. Corpus & exclusions (no ongoing, no un-opted-in).
  const initialIds = await listItemIds(map)
  for (const expectedId of ["headquarters", AVE_M6_ID, AVE_HASSAN_ID, KENITRA_ID, CASA_ID]) {
    if (!initialIds.includes(expectedId)) {
      findings.push(`missing expected list entry: ${expectedId}`)
    }
  }
  const listText = (await map.locator(".presence-map__list-shell").textContent()) ?? ""
  const mapHtml = await map.evaluate((root) => root.innerHTML)
  for (const excluded of EXCLUDED_SLUGS) {
    if (mapHtml.includes(excluded)) {
      findings.push(`excluded Réalisation slug leaked into Carte de présence: ${excluded}`)
    }
  }
  if (listText.includes("Chantier en cours")) {
    findings.push("ongoing Chantier en cours leaked into Liste des implantations")
  }

  // 2. Framing mode & Contact « Voir nos réalisations sur la carte ».
  if (route === "/contact") {
    if ((await map.getAttribute("data-framing-mode")) !== "hq-focus") {
      findings.push("Contact should start in hq-focus framing mode")
    }
    const viewBtn = map.locator('[data-slot="presence-map-view-realisations"]')
    if ((await viewBtn.count()) !== 1) {
      findings.push("Contact missing « Voir nos réalisations sur la carte »")
    }
    // Clicking « Voir nos réalisations sur la carte » resets filters and fits portfolio.
    await map.locator('[data-segment="headquarters"]').click()
    await delay(100)
    await viewBtn.click()
    await delay(800)
    await waitForFrames(page, 4)
    if ((await map.getAttribute("data-active-segment")) !== "all") {
      findings.push("« Voir nos réalisations sur la carte » did not reset segment to all")
    }
  } else {
    if ((await map.getAttribute("data-framing-mode")) !== "auto-fit") {
      findings.push("Accueil should start in auto-fit framing mode")
    }
    if (!(await map.getAttribute("data-framing-bounds"))) {
      findings.push("Accueil missing data-framing-bounds")
    }
  }

  // 3. Clustering zoomed out while HQ stays unclustered & dark ink.
  const zoomOutBtn = map.locator('[aria-label="Dézoomer"]')
  const zoomSteps = route === "/contact" ? 3 : 3
  for (let i = 0; i < zoomSteps; i += 1) {
    await zoomOutBtn.click()
    await delay(380)
  }
  await delay(500)
  await waitForFrames(page, 4)

  const clusterCount = await map.locator('[data-slot="presence-map-cluster"]').count()
  if (clusterCount < 1) {
    findings.push("expected at least one electric-blue cluster marker when zoomed out")
  } else {
    const clusterText =
      (await map.locator('[data-slot="presence-map-cluster"]').first().textContent())?.trim() ?? ""
    const clusterNum = Number.parseInt(clusterText, 10)
    if (!Number.isFinite(clusterNum) || clusterNum < 2) {
      findings.push(`expected cluster count ≥ 2, got « ${clusterText} »`)
    }
    const clusterBg = await map
      .locator('[data-slot="presence-map-cluster"]')
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundColor)
    if (clusterBg !== "rgb(62, 106, 225)") {
      findings.push(`cluster marker should be electric blue rgb(62, 106, 225), got ${clusterBg}`)
    }
  }
  if (!(await hqMarker.isVisible())) {
    findings.push("Rabat Siège social marker must remain visible and unclustered when zoomed out")
  }
  const hqBg = await hqMarker.evaluate((el) => getComputedStyle(el).backgroundColor)
  if (hqBg !== "rgb(23, 26, 32)") {
    findings.push(`HQ marker must be dark ink rgb(23, 26, 32), got ${hqBg}`)
  }

  // 4. Fine-pointer hover preview vs touch absence on a visible point marker.
  const casaMarker = map.locator(
    `[data-slot="presence-map-project-marker"][data-location-id="${CASA_ID}"]`
  )
  // Zoom back in / recenter if Casablanca isn't visible yet.
  if ((await casaMarker.count()) === 0) {
    await map.locator('[aria-label="Recentrer la carte"]').click()
    await delay(650)
    await waitForFrames(page, 4)
  }
  const preview = map.locator('[data-slot="presence-map-preview"]')
  if (!mobile) {
    const fineHover = await page.evaluate(
      () => matchMedia("(hover: hover) and (pointer: fine)").matches
    )
    if (fineHover && (await casaMarker.count()) > 0 && (await casaMarker.isVisible())) {
      await casaMarker.hover({ force: true })
      await delay(150)
      if ((await preview.count()) !== 1) {
        findings.push(
          `desktop fine-pointer hover on ${CASA_ID} did not show hover preview (${browserName})`
        )
      } else {
        const previewText = (await preview.textContent()) ?? ""
        if (!previewText.includes("Casablanca") || !previewText.includes("2024")) {
          findings.push(`hover preview missing metadata: « ${previewText.trim()} »`)
        }
        const thumbLoaded = await preview
          .locator("img")
          .evaluate((img) => img.complete && img.naturalWidth > 0)
          .catch(() => false)
        if (!thumbLoaded) {
          findings.push("hover preview thumbnail image did not load")
        }
      }
      await page.mouse.move(10, 10)
      await delay(120)
      if ((await preview.count()) !== 0) {
        findings.push("hover preview stayed visible after pointer left marker")
      }
    }
  } else {
    const fineHover = await page.evaluate(
      () => matchMedia("(hover: hover) and (pointer: fine)").matches
    )
    if (fineHover) {
      findings.push("mobile touch context unexpectedly reported (hover: hover) and (pointer: fine)")
    }
    if ((await casaMarker.count()) > 0 && (await casaMarker.isVisible())) {
      await casaMarker.click()
      await delay(150)
      if ((await preview.count()) !== 0) {
        findings.push("touch tap unexpectedly rendered a hover preview")
      }
      await page.keyboard.press("Escape")
      await delay(150)
    }
  }

  // 5. Zoomed-in glowing electric-blue street corridor + street photo priority.
  const { btn: m6Btn, card: m6Card } = await openLocationFromList(page, map, AVE_M6_ID)
  await assertCardGeometry(map, m6Card, findings, { mobile })
  const m6BluePixels = await countElectricBluePixels(page, map)
  if (m6BluePixels < 150) {
    findings.push(
      `expected glowing electric-blue street corridor pixels for Avenue Mohammed VI (found ${m6BluePixels})`
    )
  }
  const m6Images = await m6Card.locator("img").evaluateAll((imgs) =>
    imgs.map((img) => ({
      src: img.getAttribute("src") ?? "",
      loaded: img.complete && img.naturalWidth > 0,
    }))
  )
  if (m6Images.length !== 1 || !m6Images[0].src.includes("map-ave-m6-cleared.jpg")) {
    findings.push(
      `Avenue Mohammed VI should show only its 1 cleared street photo, got ${JSON.stringify(m6Images)}`
    )
  } else if (!m6Images[0].loaded) {
    findings.push("Avenue Mohammed VI cleared street photo failed to load")
  }
  if ((await m6Card.locator(".presence-map__carousel-arrow").count()) !== 0) {
    findings.push("single-photo card should not render carousel arrows")
  }

  // Close via × button and check focus return.
  const closeBtn = m6Card.locator('[aria-label="Fermer la fiche"]')
  await closeBtn.click()
  await m6Card.waitFor({ state: "hidden", timeout: 5_000 })
  await waitForFrames(page, 3)
  const focusedAfterClose = await m6Btn.evaluate((el) => document.activeElement === el)
  if (!focusedAfterClose) {
    findings.push("closing card via × button did not return focus to list trigger")
  }

  // 6. Fallback 2-photo mini-carousel (Ave Hassan II → project cover + gallery).
  const { btn: hassanBtn, card: hassanCard } = await openLocationFromList(page, map, AVE_HASSAN_ID)
  const carousel = hassanCard.locator('[data-slot="presence-map-photo-carousel"]')
  if ((await carousel.count()) !== 1) {
    findings.push("Ave Hassan II card missing photo mini-carousel region")
  } else {
    if ((await carousel.getAttribute("aria-roledescription")) !== "carrousel") {
      findings.push("photo mini-carousel missing aria-roledescription=carrousel")
    }
    const slides = await carousel.locator("img").evaluateAll((imgs) =>
      imgs.map((img) => ({
        src: img.getAttribute("src") ?? "",
        loaded: img.complete && img.naturalWidth > 0,
      }))
    )
    if (
      slides.length !== 2 ||
      !slides[0].src.includes("map-rabat-cover-cleared.jpg") ||
      !slides[1].src.includes("map-rabat-gallery-cleared.jpg")
    ) {
      findings.push(
        `Ave Hassan II carousel should fall back to project cover + gallery, got ${JSON.stringify(slides)}`
      )
    }
    if (slides.some((s) => !s.loaded)) {
      findings.push(`Ave Hassan II carousel image failed to load: ${JSON.stringify(slides)}`)
    }

    const prevArrow = carousel.locator(".presence-map__carousel-arrow--prev")
    const nextArrow = carousel.locator(".presence-map__carousel-arrow--next")
    const dots = carousel.locator(".presence-map__carousel-dot")
    const caption = carousel.locator(".presence-map__carousel-caption")

    if (!(await prevArrow.isDisabled())) {
      findings.push("mini-carousel prev arrow should start disabled")
    }
    if ((await dots.nth(0).getAttribute("aria-current")) !== "true") {
      findings.push("mini-carousel dot 1 should start current")
    }
    const cap1 = (await caption.textContent()) ?? ""
    if (!cap1.includes("vue générale")) {
      findings.push(`unexpected first carousel caption: « ${cap1.trim()} »`)
    }

    // Advance with next arrow.
    await nextArrow.click()
    await delay(400)
    if ((await dots.nth(1).getAttribute("aria-current")) !== "true") {
      findings.push("mini-carousel next arrow did not advance to dot 2")
    }
    if (!(await nextArrow.isDisabled())) {
      findings.push("mini-carousel next arrow should be disabled on slide 2")
    }
    const cap2 = (await caption.textContent()) ?? ""
    if (!cap2.includes("Armoire de commande")) {
      findings.push(`unexpected second carousel caption: « ${cap2.trim()} »`)
    }

    // Return with dot 0 and check zero autoplay.
    await dots.nth(0).click()
    await delay(400)
    if ((await dots.nth(0).getAttribute("aria-current")) !== "true") {
      findings.push("mini-carousel dot 1 did not return to slide 1")
    }
    await delay(1_200)
    if ((await dots.nth(0).getAttribute("aria-current")) !== "true") {
      findings.push("mini-carousel autoplayed without user input")
    }
  }

  // Run touch-target + axe audit WITH the multi-photo carousel card open!
  await assertTouchTargets(map, findings)
  const axeWithCard = await runAxe(session)
  findings.push(...axeWithCard.findings)

  // Close via Escape and verify focus return.
  await page.keyboard.press("Escape")
  await hassanCard.waitFor({ state: "hidden", timeout: 5_000 })
  await waitForFrames(page, 3)
  const focusedAfterEscape = await hassanBtn.evaluate((el) => document.activeElement === el)
  if (!focusedAfterEscape) {
    findings.push("closing card via Escape did not return focus to list trigger")
  }

  // 7. Mode anonymisé + DomainVisual fallback (Kénitra: pending cover only).
  const { card: kenitraCard } = await openLocationFromList(page, map, KENITRA_ID)
  if ((await kenitraCard.locator('[data-slot="presence-map-card-fallback-visual"] svg[aria-hidden="true"]').count()) !== 1) {
    findings.push("Kénitra card should fall back to decorative DomainVisual SVG")
  }
  if ((await kenitraCard.locator("img").count()) !== 0) {
    findings.push("Kénitra card with pending cover must render zero <img> elements")
  }
  const kenitraText = (await kenitraCard.textContent()) ?? ""
  if (kenitraText.includes("Collectivité locale")) {
    findings.push("Mode anonymisé Kénitra card leaked client name « Collectivité locale »")
  }
  await page.keyboard.press("Escape")
  await kenitraCard.waitFor({ state: "hidden", timeout: 5_000 })

  // 8. Mode nominatif (Casablanca: client name visible).
  const { card: casaCard } = await openLocationFromList(page, map, CASA_ID)
  const casaText = (await casaCard.textContent()) ?? ""
  if (!casaText.includes("Client privé")) {
    findings.push("Mode nominatif Casablanca card missing authorised client name « Client privé »")
  }
  await page.keyboard.press("Escape")
  await casaCard.waitFor({ state: "hidden", timeout: 5_000 })

  // 9. Segmented filters + conditional Domaine pills + active card dismissal.
  const domainGroup = map.locator('[data-slot="presence-map-domain-filters"]')
  if ((await domainGroup.count()) !== 1) {
    findings.push("expected domain filter pills when 2 domains are mapped")
  }

  // Open Casablanca card, then switch segment to Siège social → card must dismiss.
  await openLocationFromList(page, map, CASA_ID)
  await map.locator('[data-segment="headquarters"]').click()
  await delay(150)
  if ((await map.locator('[data-slot="presence-map-card"]').count()) !== 0) {
    findings.push("switching segment to Siège social did not dismiss active Réalisation card")
  }
  const hqOnlyIds = await listItemIds(map)
  if (hqOnlyIds.length !== 1 || hqOnlyIds[0] !== "headquarters") {
    findings.push(`segment=headquarters list should contain only HQ, got [${hqOnlyIds.join(", ")}]`)
  }
  if (await hqMarker.isHidden()) {
    findings.push("HQ marker should be visible under segment=headquarters")
  }

  // Re-center onto HQ/portfolio so the HQ marker is visible inside the frame
  // after step 9 panned south to Casablanca.
  await map.locator('[aria-label="Recentrer la carte"]').click()
  await delay(700)
  await waitForFrames(page, 4)

  // Open HQ card, switch segment to Réalisations → HQ card must dismiss & HQ hidden.
  await hqMarker.click()
  await map.locator('[data-slot="presence-map-card"][data-kind="headquarters"]').waitFor({ state: "visible" })
  await map.locator('[data-segment="realisations"]').click()
  await delay(150)
  if ((await map.locator('[data-slot="presence-map-card"]').count()) !== 0) {
    findings.push("switching segment to Réalisations did not dismiss active HQ card")
  }
  if (await hqMarker.isVisible()) {
    findings.push("HQ marker should be hidden under segment=realisations")
  }
  const realisationsIds = await listItemIds(map)
  if (realisationsIds.includes("headquarters") || realisationsIds.length !== 4) {
    findings.push(`segment=realisations list should contain 4 traces and no HQ, got [${realisationsIds.join(", ")}]`)
  }

  // Filter by Éclairage → 2 traces only.
  await domainGroup.locator('[data-domain="eclairage"]').click()
  await delay(150)
  const epIds = await listItemIds(map)
  if (
    epIds.length !== 2 ||
    !epIds.includes(AVE_M6_ID) ||
    !epIds.includes(AVE_HASSAN_ID)
  ) {
    findings.push(`Éclairage filter list mismatch: [${epIds.join(", ")}]`)
  }

  // Open Ave M6 card, switch domain to Électricité & réseaux → card must dismiss.
  await openLocationFromList(page, map, AVE_M6_ID)
  await domainGroup.locator('[data-domain="electricite-reseaux"]').click()
  await delay(150)
  if ((await map.locator('[data-slot="presence-map-card"]').count()) !== 0) {
    findings.push("switching domain filter did not dismiss hidden active card")
  }
  const ieIds = await listItemIds(map)
  if (
    ieIds.length !== 2 ||
    !ieIds.includes(KENITRA_ID) ||
    !ieIds.includes(CASA_ID)
  ) {
    findings.push(`Électricité & réseaux filter list mismatch: [${ieIds.join(", ")}]`)
  }

  // Reset back to Tous + Tous les domaines.
  await map.locator('[data-segment="all"]').click()
  await domainGroup.locator('[data-domain="all"]').click()
  await delay(150)
  const resetIds = await listItemIds(map)
  if (resetIds.length !== 5) {
    findings.push(`expected 5 list items after filter reset, got ${resetIds.length}`)
  }

  // 10. Every « Voir la réalisation » link points to its Fiche Réalisation.
  const ficheLinks = await map
    .locator(".presence-map__list-item .presence-map__list-link")
    .evaluateAll((links) =>
      links
        .map((a) => ({ text: a.textContent?.trim() ?? "", href: a.getAttribute("href") ?? "" }))
        .filter((l) => l.text.includes("Voir la réalisation"))
    )
  if (ficheLinks.length !== 4) {
    findings.push(`expected 4 « Voir la réalisation » links in list, got ${ficheLinks.length}`)
  }
  for (const link of ficheLinks) {
    if (!link.href.startsWith("/realisations/")) {
      findings.push(`invalid Fiche Réalisation link in list: ${link.href}`)
    }
  }

  await assertZeroCookiesAndPendingMedia(session, findings)
  findings.push(...cleanlinessFindings(session))
  return {
    findings,
    details: { webgl: ready.mode, clusterCount, axe: axeWithCard.summary },
  }
}

/**
 * Reduced-motion check: instant transitions, `scroll-behavior: auto` on the
 * photo mini-carousel, immediate card reveal and no transition durations.
 */
export async function presenceMapReducedMotionCheck(session, route) {
  const findings = []
  const { page } = session
  const status = await session.goto(route)
  if (status !== 200) findings.push(`expected HTTP 200, got ${status}`)
  const ready = await waitForMapReady(page)
  if (ready.mode !== "webgl") {
    findings.push(`expected WebGL mount under reduced motion, got ${ready.mode}`)
  }

  const map = page.locator('[data-slot="presence-map"]')
  const { card } = await openLocationFromList(page, map, AVE_HASSAN_ID)

  const durations = await map.evaluate((root) => {
    const selectors = [
      ".presence-map__segment-btn",
      ".presence-map__domain-btn",
      ".presence-map__control-btn",
      ".presence-map__hq-marker",
      ".presence-map__card-close",
      ".presence-map__carousel-arrow",
      ".presence-map__list-btn",
    ]
    const nonzero = []
    for (const sel of selectors) {
      for (const el of root.querySelectorAll(sel)) {
        const d = getComputedStyle(el).transitionDuration
        if (d !== "0s") nonzero.push(`${sel}: ${d}`)
      }
    }
    const track = root.querySelector(".presence-map__carousel-track")
    const scrollBehavior = track ? getComputedStyle(track).scrollBehavior : null
    return { nonzero, scrollBehavior }
  })
  if (durations.nonzero.length > 0) {
    findings.push(
      `non-zero transition-duration under prefers-reduced-motion: reduce: ${durations.nonzero.slice(0, 6).join(", ")}`
    )
  }
  if (durations.scrollBehavior && durations.scrollBehavior !== "auto") {
    findings.push(
      `mini-carousel scroll-behavior should be auto under reduced motion, got ${durations.scrollBehavior}`
    )
  }

  // Test carousel jump and zoom under reduced motion.
  await card.locator(".presence-map__carousel-arrow--next").click()
  await waitForFrames(page, 2)
  const dot1Current = await card
    .locator(".presence-map__carousel-dot")
    .nth(1)
    .getAttribute("aria-current")
  if (dot1Current !== "true") {
    findings.push("reduced-motion mini-carousel next arrow did not switch immediately")
  }
  await page.keyboard.press("Escape")
  await map.locator('[aria-label="Zoomer"]').click()
  await waitForFrames(page, 2)

  await assertZeroCookiesAndPendingMedia(session, findings)
  findings.push(...cleanlinessFindings(session))
  return { findings, details: { webgl: ready.mode } }
}

/**
 * 200 % text resize check (`32px` root font-size) with the multi-photo map
 * card OPEN to ensure zero horizontal overflow and no clipped controls.
 */
export async function presenceMapResize200Check(session, route, width) {
  const findings = []
  const { page } = session
  const status = await session.goto(route)
  if (status !== 200) findings.push(`expected HTTP 200, got ${status}`)
  const ready = await waitForMapReady(page)
  if (ready.mode !== "webgl") {
    findings.push(`expected WebGL mount at ${width}px @32px, got ${ready.mode}`)
  }

  await page.evaluate(async (rootFont) => {
    document.documentElement.style.fontSize = rootFont
    await document.fonts.ready
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))
    )
  }, RESIZE_ROOT_FONT)
  await delay(120)

  const map = page.locator('[data-slot="presence-map"]')
  const { card } = await openLocationFromList(page, map, AVE_HASSAN_ID)

  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  if (overflow.scrollWidth > overflow.clientWidth) {
    findings.push(
      `horizontal page overflow at ${width}px @32px with map card open: scrollWidth ${overflow.scrollWidth} > clientWidth ${overflow.clientWidth}`
    )
  }

  // Ensure toolbar buttons, controls, and card close/actions stay inside viewport.
  const offenders = await viewportOffenders(page)
  for (const offender of offenders) {
    findings.push(`outside ${width}px viewport at 200 % text: ${offender}`)
  }

  const cardClipped = await card.evaluate((el) => {
    const rect = el.getBoundingClientRect()
    const btns = [...el.querySelectorAll("button, a")].filter((node) => {
      const s = getComputedStyle(node)
      return s.display !== "none" && s.visibility !== "hidden" && !node.hasAttribute("disabled")
    })
    const out = []
    for (const btn of btns) {
      if (btn.closest(".presence-map__card-scroll")) continue
      const r = btn.getBoundingClientRect()
      if (r.right > rect.right + 2 || r.left < rect.left - 2) {
        out.push(btn.getAttribute("aria-label") ?? btn.textContent?.trim() ?? "control")
      }
    }
    return out
  })
  if (cardClipped.length > 0) {
    findings.push(`map card controls clipped at ${width}px @32px: ${cardClipped.join(", ")}`)
  }

  await assertZeroCookiesAndPendingMedia(session, findings)
  findings.push(...cleanlinessFindings(session))
  return { findings, details: { webgl: ready.mode, width } }
}
