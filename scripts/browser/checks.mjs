/**
 * Behavioural checks of the card system, executed inside the real production
 * pages in Chromium and WebKit. They read the served DOM and its computed
 * styles only; the assertions are the same contract as the manual card audit
 * that this suite replaces, plus the gaps found during verification:
 * 200 % text resize, worst-case contrast, cleared/pending cover states, the
 * filter reset, multi-carousel isolation and the site-wide sitemap crawl.
 */
import {
  cardMetrics,
  auditAnatomy,
  auditPage,
  viewportOffenders,
} from "./dom.mjs"
import { worstCaseContrast, worstCaseHeroContrast } from "./contrast.mjs"
import { auditHeroResize } from "./hero.mjs"
import { runAxe } from "./axe.mjs"
import { cleanlinessFindings } from "./suite.mjs"
import { delay } from "./harness.mjs"

const RESIZE_ROOT_FONT = "32px"

/** States of every carousel: used for isolation and no-autoplay checks. */
async function carouselStates(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('[data-slot="card-carousel"]')].map(
      (carousel) => {
        const track = carousel.querySelector(
          '[data-slot="card-carousel-track"]'
        )
        const dots = [
          ...carousel.querySelectorAll('[data-slot="card-carousel-dot"]'),
        ]
        return {
          label: carousel.getAttribute("aria-label"),
          scrollLeft: Math.round(track?.scrollLeft ?? 0),
          activeDot: dots.findIndex(
            (dot) => dot.getAttribute("aria-current") === "true"
          ),
          slides: carousel.querySelectorAll(
            '[data-slot="card-carousel-slide"]'
          ).length,
        }
      }
    )
  )
}

/** Desktop pointer + keyboard pass over every multi-card rail. */
export async function interactDesktop(session, findings) {
  const { page } = session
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
    const movedToSecond = await waitForActive(carousel, 1)
    const afterNext = await track.evaluate((element) => element.scrollLeft)
    if (!movedToSecond) {
      findings.push(`${label}: next arrow did not make dot 2 current`)
    }
    if (!(afterNext > before + 20)) {
      findings.push(
        `${label}: next arrow did not scroll the rail (${before} → ${afterNext})`
      )
    }

    await carousel.locator('[data-slot="card-carousel-prev"]').click()
    const backToFirst = await waitForActive(carousel, 0)
    await waitForScrollBelow(track, afterNext - 20)
    const afterPrev = await track.evaluate((element) => element.scrollLeft)
    if (!backToFirst) {
      findings.push(`${label}: previous arrow did not return to dot 1`)
    }
    if (!(afterPrev < afterNext - 20)) {
      findings.push(`${label}: previous arrow did not scroll back`)
    }

    const last = slides - 1
    await carousel.locator('[data-slot="card-carousel-dot"]').nth(last).click()
    const atLast = await waitForActive(carousel, last)
    if (!atLast) findings.push(`${label}: last dot did not become current`)
    if (
      !(await waitForDisabled(
        carousel.locator('[data-slot="card-carousel-next"]')
      ))
    ) {
      findings.push(`${label}: next arrow is not disabled at the last slide`)
    }
    if (
      await carousel.locator('[data-slot="card-carousel-prev"]').isDisabled()
    ) {
      findings.push(`${label}: previous arrow is disabled at the last slide`)
    }

    await track.focus()
    await page.keyboard.press("Home")
    if (!(await waitForActive(carousel, 0))) {
      findings.push(`${label}: Home key did not return to slide 1`)
    }
    await waitForScrollAtStart(track)
    await page.keyboard.press("End")
    if (!(await waitForActive(carousel, last))) {
      findings.push(`${label}: End key did not reach the last slide`)
    }
    await waitForScrollSettle(track)
    await page.keyboard.press("ArrowLeft")
    if (!(await waitForActive(carousel, Math.max(0, last - 1)))) {
      findings.push(`${label}: ArrowLeft did not step back one slide`)
    }
    await page.keyboard.press("ArrowRight")
    if (!(await waitForActive(carousel, last))) {
      findings.push(`${label}: ArrowRight did not step forward one slide`)
    }

    await carousel.locator('[data-slot="card-carousel-dot"]').first().click()
    if (!(await waitForActive(carousel, 0))) {
      findings.push(`${label}: first dot did not return to slide 1`)
    }
    await waitForScrollAtStart(track)
    const finalScroll = await track.evaluate((element) => element.scrollLeft)
    if (Math.abs(finalScroll) > 2) {
      findings.push(`${label}: rail did not return to offset 0 (${finalScroll})`)
    }
  }
}

async function waitForScrollAtStart(track, timeoutMs = 3_500) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if ((await track.evaluate((element) => element.scrollLeft)) <= 2) return true
    await delay(40)
  }
  return false
}

/** Wait for a smooth scroll to come below (or reach) a position. */
async function waitForScrollBelow(track, threshold, timeoutMs = 3_500) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const left = await track.evaluate((element) => element.scrollLeft)
    if (Number.isFinite(threshold) ? left < threshold : true) return true
    await delay(40)
  }
  return false
}

/** Wait until a smooth scroll has stopped changing scrollLeft. */
async function waitForScrollSettle(track, timeoutMs = 3_500) {
  const deadline = Date.now() + timeoutMs
  let previous = await track.evaluate((element) => element.scrollLeft)
  while (Date.now() < deadline) {
    await delay(120)
    const current = await track.evaluate((element) => element.scrollLeft)
    if (Math.abs(current - previous) < 1) return true
    previous = current
  }
  return false
}

async function waitForActive(carousel, index, timeoutMs = 4_500) {
  const deadline = Date.now() + timeoutMs
  const dot = carousel.locator('[data-slot="card-carousel-dot"]').nth(index)
  while (Date.now() < deadline) {
    if ((await dot.getAttribute("aria-current")) === "true") return true
    await delay(40)
  }
  return false
}

async function waitForDisabled(locator, timeoutMs = 3_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await locator.isDisabled()) return true
    await delay(40)
  }
  return false
}

/**
 * Dispatch one real touch drag through the DevTools protocol. On Linux the
 * `Input.synthesizeScrollGesture` helper is a no-op in headless Chromium, so
 * the gate sends touchStart/touchMove/touchEnd itself: the browser still does
 * the native scrolling, scroll-snap and momentum.
 */
async function touchDrag(context, page, { fromX, fromY, toX, toY, steps = 14 }) {
  const client = await context.newCDPSession(page)
  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: fromX, y: fromY }],
  })
  for (let step = 1; step <= steps; step += 1) {
    const t = step / steps
    await client.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [
        {
          x: Math.round(fromX + (toX - fromX) * t),
          y: Math.round(fromY + (toY - fromY) * t),
        },
      ],
    })
    await page.waitForTimeout(16)
  }
  await client.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  })
}

/** Mobile Chromium: real touch swipe and touch dots on the first rail. */
export async function interactMobileChromium(session, findings) {
  const { page, context } = session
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

    const nextDisplay = await carousel
      .locator('[data-slot="card-carousel-next"]')
      .evaluate((element) => getComputedStyle(element).display)
    if (nextDisplay !== "none") {
      findings.push(`${label}: arrows are visible at 390 px (${nextDisplay})`)
    }

    await carousel.scrollIntoViewIfNeeded()
    await page.waitForTimeout(250)
    const track = carousel.locator('[data-slot="card-carousel-track"]')
    const box = await track.boundingBox()
    const swipeFromX = Math.round((box?.x ?? 0) + (box?.width ?? 390) * 0.9)
    const swipeY = Math.round((box?.y ?? 0) + (box?.height ?? 480) * 0.42)
    await touchDrag(context, page, {
      fromX: swipeFromX,
      fromY: swipeY,
      toX: swipeFromX - 260,
      toY: swipeY,
    })
    await page.waitForTimeout(350)
    if (!(await waitForActive(carousel, 1, 3_500))) {
      findings.push(`${label}: touch swipe did not move to slide 2`)
    }
    await carousel.locator('[data-slot="card-carousel-dot"]').first().tap()
    if (!(await waitForActive(carousel, 0))) {
      findings.push(`${label}: tapping dot 1 did not return to slide 1`)
    }

    // A vertical gesture starting inside the rail must scroll the page, not
    // trap the pointer in the horizontal scroller.
    await pathScrollToTop(page)
    await carousel.scrollIntoViewIfNeeded()
    await page.waitForTimeout(150)
    const verticalBox = await track.boundingBox()
    const beforeY = await page.evaluate(() => window.scrollY)
    const gestureX = Math.round(
      (verticalBox?.x ?? 0) + (verticalBox?.width ?? 390) * 0.5
    )
    const gestureY = Math.round(
      (verticalBox?.y ?? 0) + (verticalBox?.height ?? 480) * 0.72
    )
    await touchDrag(context, page, {
      fromX: gestureX,
      fromY: gestureY,
      toX: gestureX,
      toY: gestureY - 260,
    })
    await page.waitForTimeout(400)
    const afterY = await page.evaluate(() => window.scrollY)
    if (!(afterY > beforeY + 40)) {
      findings.push(
        `${label}: vertical touch gesture inside the rail did not scroll the page (${beforeY} → ${afterY})`
      )
    }
    break
  }
  // A single-card or card-free route has no rail to swipe; its controls are
  // asserted absent by the metrics pass. Nothing to do here.
  if (!tested) return
}

async function pathScrollToTop(page) {
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }))
  await page.waitForTimeout(60)
}

/** Mobile WebKit: native scroll-snap state, dots and programmatic native scroll. */
export async function interactMobileWebKit(session, findings) {
  const { page } = session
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
    const nextDisplay = await carousel
      .locator('[data-slot="card-carousel-next"]')
      .evaluate((element) => getComputedStyle(element).display)
    if (nextDisplay !== "none") {
      findings.push(`${label}: arrows are visible at 390 px (${nextDisplay})`)
    }
    const track = carousel.locator('[data-slot="card-carousel-track"]')
    await carousel.scrollIntoViewIfNeeded()
    const snap = await track.evaluate((element) => {
      const style = getComputedStyle(element)
      return {
        scrollSnapType: style.scrollSnapType,
        overflowX: style.overflowX,
      }
    })
    if (!snap.scrollSnapType?.includes("x")) {
      findings.push(
        `${label}: WebKit scroll-snap-type is ${snap.scrollSnapType}`
      )
    }
    if (snap.overflowX !== "auto") {
      findings.push(`${label}: WebKit overflow-x is ${snap.overflowX}`)
    }
    await carousel.locator('[data-slot="card-carousel-dot"]').nth(1).tap()
    if (!(await waitForActive(carousel, 1))) {
      findings.push(`${label}: tapping dot 2 did not move to slide 2`)
    }
    await carousel.locator('[data-slot="card-carousel-dot"]').first().tap()
    if (!(await waitForActive(carousel, 0))) {
      findings.push(`${label}: tapping dot 1 did not return to slide 1`)
    }
    // A native scroller moved without React's buttons must still sync the dot.
    await track.evaluate((element) => {
      const slide = element.children.item(1)
      if (!(slide instanceof HTMLElement)) return
      const pad =
        Number.parseFloat(getComputedStyle(element).paddingInlineStart) || 0
      element.scrollTo({
        left: slide.offsetLeft - pad,
        behavior: "instant",
      })
    })
    if (!(await waitForActive(carousel, 1))) {
      findings.push(
        `${label}: native scroll inside the WebKit rail did not sync dot 2`
      )
    }
    await carousel.locator('[data-slot="card-carousel-dot"]').first().tap()
    await waitForActive(carousel, 0)
    break
  }
  if (!tested) return
}

/** Desktop wheel inside the rail must scroll the page vertically. */
export async function verticalWheelScroll(session, findings) {
  const { page } = session
  const track = page.locator('[data-slot="card-carousel-track"]').first()
  if ((await track.count()) === 0) return
  await track.scrollIntoViewIfNeeded()
  const box = await track.boundingBox()
  if (!box) return
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5)
  const before = await page.evaluate(() => window.scrollY)
  await page.mouse.wheel(0, 320)
  await page.waitForTimeout(350)
  const after = await page.evaluate(() => window.scrollY)
  if (!(after > before + 40)) {
    findings.push(
      `vertical wheel over the rail did not scroll the page (${before} → ${after})`
    )
  }
}

/** Fine-pointer hover scales the artwork only under no-preference motion. */
export async function hoverFinePointer(session, findings) {
  const { page } = session
  const card = page.locator('[data-slot="feature-card"]').first()
  if ((await card.count()) === 0) return
  await card.scrollIntoViewIfNeeded()
  const capability = await page.evaluate(() =>
    matchMedia("(hover: hover) and (pointer: fine)").matches
  )
  if (!capability) {
    findings.push("desktop context does not report a fine hover pointer")
    return
  }
  await card.hover()
  await page.waitForTimeout(760)
  const scale = await card.evaluate((element) => {
    const media = element.querySelector('[data-slot="feature-card-media"]')
    const transform = media ? getComputedStyle(media).transform : "none"
    if (transform === "none") return 1
    try {
      return new DOMMatrixReadOnly(transform).a
    } catch {
      return Number.NaN
    }
  })
  if (!(Math.abs(scale - 1.025) < 0.004)) {
    findings.push(`fine-pointer hover artwork scale is ${scale}, expected 1.025`)
  }
  await page.mouse.move(1, 1)
  await page.waitForTimeout(760)
  const resting = await card.evaluate((element) => {
    const media = element.querySelector('[data-slot="feature-card-media"]')
    const transform = media ? getComputedStyle(media).transform : "none"
    if (transform === "none") return 1
    try {
      return new DOMMatrixReadOnly(transform).a
    } catch {
      return Number.NaN
    }
  })
  if (!(Math.abs(resting - 1) < 0.002)) {
    findings.push(`artwork did not return to rest after hover (${resting})`)
  }
}

/** A tap on a touch device must not leave a stuck hover scale behind. */
export async function touchHoverNoStick(session, findings) {
  const { page } = session
  const card = page.locator('[data-slot="feature-card"]').first()
  if ((await card.count()) === 0) return
  await card.scrollIntoViewIfNeeded()
  const eyebrow = card.locator('[data-slot="feature-card-eyebrow"]').first()
  const box = await (await eyebrow.count()
    ? eyebrow
    : card
  ).boundingBox()
  if (!box) return
  await page.touchscreen.tap(box.x + Math.min(24, box.width / 2), box.y + Math.min(12, box.height / 2))
  await page.waitForTimeout(300)
  const scale = await card.evaluate((element) => {
    const media = element.querySelector('[data-slot="feature-card-media"]')
    const transform = media ? getComputedStyle(media).transform : "none"
    if (transform === "none") return 1
    try {
      return new DOMMatrixReadOnly(transform).a
    } catch {
      return Number.NaN
    }
  })
  if (!(Math.abs(scale - 1) < 0.002)) {
    findings.push(`touch tap left the artwork scaled (${scale})`)
  }
}

/** Reduced motion: no smooth scroll, no artwork transition, no hover transform. */
export async function reducedMotionCheck(session, findings) {
  const { page } = session
  const computed = await page.evaluate(() => {
    const tracks = [
      ...document.querySelectorAll('[data-slot="card-carousel-track"]'),
    ]
    const medias = [
      ...document.querySelectorAll('[data-slot="feature-card-media"]'),
    ]
    const arrows = [
      ...document.querySelectorAll(".feature-carousel__arrow"),
    ]
    const dots = [...document.querySelectorAll(".feature-carousel__dot")]
    return {
      htmlScrollBehavior: getComputedStyle(document.documentElement)
        .scrollBehavior,
      trackBehaviors: tracks.map(
        (track) => getComputedStyle(track).scrollBehavior
      ),
      mediaTransitions: medias.map(
        (media) => getComputedStyle(media).transitionDuration
      ),
      arrowTransitions: arrows.map((arrow) =>
        getComputedStyle(arrow).transitionDuration.split(",").map((part) => part.trim())
      ),
      dotTransitions: dots.map((dot) =>
        getComputedStyle(dot).transitionDuration
      ),
    }
  })
  if (computed.htmlScrollBehavior !== "auto") {
    findings.push(
      `reduced motion html scroll-behavior is ${computed.htmlScrollBehavior}`
    )
  }
  for (const behavior of computed.trackBehaviors) {
    if (behavior !== "auto") {
      findings.push(`reduced motion track scroll-behavior is ${behavior}`)
    }
  }
  for (const duration of computed.mediaTransitions) {
    if (duration !== "0s") {
      findings.push(`reduced motion artwork transition-duration is ${duration}`)
    }
  }
  for (const durations of computed.arrowTransitions) {
    if (durations.some((duration) => duration !== "0s")) {
      findings.push(
        `reduced motion arrow transition-duration is ${durations.join(", ")}`
      )
    }
  }

  const carousel = page
    .locator('[data-slot="card-carousel"]')
    .filter({ has: page.locator('[data-slot="card-carousel-next"]') })
    .first()
  if ((await carousel.count()) > 0) {
    const track = carousel.locator('[data-slot="card-carousel-track"]')
    await carousel.scrollIntoViewIfNeeded()
    const before = await track.evaluate((element) => element.scrollLeft)
    await carousel.locator('[data-slot="card-carousel-next"]').click()
    await page.waitForTimeout(120)
    const state = await carousel.evaluate((element) => {
      const rail = element.querySelector('[data-slot="card-carousel-track"]')
      const dots = [
        ...element.querySelectorAll('[data-slot="card-carousel-dot"]'),
      ]
      return {
        scrollLeft: Math.round(rail?.scrollLeft ?? 0),
        activeDot: dots.findIndex(
          (dot) => dot.getAttribute("aria-current") === "true"
        ),
      }
    })
    if (!(state.scrollLeft > before + 20)) {
      findings.push("reduced motion arrow click did not move immediately")
    }
    if (state.activeDot !== 1) {
      findings.push(
        `reduced motion arrow click left active dot ${state.activeDot} after 120 ms`
      )
    }
  }

  const card = page.locator('[data-slot="feature-card"]').first()
  if ((await card.count()) > 0) {
    await card.scrollIntoViewIfNeeded()
    await card.hover()
    await page.waitForTimeout(700)
    const transform = await card.evaluate((element) => {
      const media = element.querySelector('[data-slot="feature-card-media"]')
      return media ? getComputedStyle(media).transform : "none"
    })
    if (transform !== "none") {
      findings.push(`reduced-motion hover transform is ${transform}`)
    }
  }
}

/** No card moves or changes position without user input. */
export async function noAutoplayCheck(session, findings) {
  const { page } = session
  const before = await carouselStates(page)
  await page.waitForTimeout(1300)
  const after = await carouselStates(page)
  if (JSON.stringify(before) !== JSON.stringify(after)) {
    findings.push(
      `a carousel moved without input: ${JSON.stringify(before)} → ${JSON.stringify(after)}`
    )
  }
  if (before.length === 0) findings.push("no carousel on the route")
}

/**
 * Filter reset: scroll the full completed rail, click the real Éclairage
 * public tab, verify the filtered two-card rail starts at card 1, then switch
 * tabs again and return. Runs on `p1-realisations-filter`.
 */
export async function filterResetCheck(session, findings) {
  const { page } = session
  const completed = page.locator(
    '[data-slot="card-carousel"][aria-label="Réalisations livrées — cartes"]'
  )
  const tabSwitch = page.locator('[data-slot="tab-switch"]')
  if ((await completed.count()) !== 1) {
    findings.push(
      `expected one completed carousel, found ${await completed.count()}`
    )
    return
  }
  const slideCount = () => completed.locator('[data-slot="card-carousel-slide"]').count()
  if ((await slideCount()) !== 3) {
    findings.push(`full completed rail has ${await slideCount()} slides, expected 3`)
  }
  if ((await tabSwitch.count()) !== 1) {
    findings.push("filter tab switch is missing")
    return
  }

  const track = completed.locator('[data-slot="card-carousel-track"]')
  const next = completed.locator('[data-slot="card-carousel-next"]')
  await completed.scrollIntoViewIfNeeded()
  await next.click()
  await waitForActive(completed, 1)
  await completed.locator('[data-slot="card-carousel-next"]').click()
  if (!(await waitForActive(completed, 2))) {
    findings.push("full rail did not advance to slide 3 before filtering")
  }
  const scrolled = await track.evaluate((element) => element.scrollLeft)
  if (!(scrolled > 100)) {
    findings.push(`full rail scrollLeft is ${scrolled} before filtering`)
  }

  const tab = (label) =>
    tabSwitch.locator("a").filter({ hasText: new RegExp(`^\\s*${label}\\s*$`, "u") })

  await tab("Éclairage public").click()
  await page.waitForURL("**/realisations?domaine=eclairage-public", {
    timeout: 20_000,
  })
  await page.waitForFunction(
    () =>
      document.querySelectorAll(
        '[data-slot="card-carousel"][aria-label="Réalisations livrées — cartes"] [data-slot="card-carousel-slide"]'
      ).length === 2,
    undefined,
    { timeout: 15_000 }
  )
  await page.waitForTimeout(120)
  if ((await slideCount()) !== 2) {
    findings.push(
      `filtered Éclairage public rail has ${await slideCount()} slides, expected 2`
    )
  }
  const afterFilter = await carouselStates(page)
  const completedState = afterFilter.find((state) =>
    state.label?.startsWith("Réalisations livrées")
  )
  if (!completedState || completedState.activeDot !== 0) {
    findings.push(
      `filtered rail did not reset to card 1 (active dot ${completedState?.activeDot})`
    )
  }
  if (completedState && completedState.scrollLeft > 2) {
    findings.push(
      `filtered rail inherited scroll offset ${completedState.scrollLeft}`
    )
  }
  if (
    (await tab("Éclairage public").getAttribute("aria-current")) !== "page"
  ) {
    findings.push("Éclairage public tab is not aria-current after navigation")
  }

  await tab("Installations électriques").click()
  await page.waitForURL("**/realisations?domaine=installations-electriques", {
    timeout: 20_000,
  })
  await page.waitForFunction(
    () =>
      document.querySelectorAll(
        '[data-slot="card-carousel"][aria-label="Réalisations livrées — cartes"] [data-slot="card-carousel-slide"]'
      ).length === 1,
    undefined,
    { timeout: 15_000 }
  )
  const singleState = await page.evaluate(() => {
    const carousel = document.querySelector(
      '[data-slot="card-carousel"][aria-label="Réalisations livrées — cartes"]'
    )
    return {
      slides: carousel?.querySelectorAll('[data-slot="card-carousel-slide"]').length,
      dots: carousel?.querySelectorAll('[data-slot="card-carousel-dot"]').length,
      arrows: carousel?.querySelectorAll(".feature-carousel__arrow").length,
    }
  })
  if (
    singleState.slides !== 1 ||
    singleState.dots !== 0 ||
    singleState.arrows !== 0
  ) {
    findings.push(
      `single-card filter result should render one rail without controls (${JSON.stringify(singleState)})`
    )
  }

  await tab("Tous").click()
  await page.waitForURL("**/realisations", { timeout: 20_000 })
  await page.waitForFunction(
    () =>
      document.querySelectorAll(
        '[data-slot="card-carousel"][aria-label="Réalisations livrées — cartes"] [data-slot="card-carousel-slide"]'
      ).length === 3,
    undefined,
    { timeout: 15_000 }
  )
  await page.waitForTimeout(120)
  const returned = (await carouselStates(page)).find((state) =>
    state.label?.startsWith("Réalisations livrées")
  )
  if (!returned || returned.activeDot !== 0 || returned.scrollLeft > 2) {
    findings.push(
      `returning to Tous did not reset the rail (active ${returned?.activeDot}, scroll ${returned?.scrollLeft})`
    )
  }

  await tab("Éclairage public").click()
  await page.waitForURL("**/realisations?domaine=eclairage-public", {
    timeout: 20_000,
  })
  await page.waitForFunction(
    () =>
      document.querySelectorAll(
        '[data-slot="card-carousel"][aria-label="Réalisations livrées — cartes"] [data-slot="card-carousel-slide"]'
      ).length === 2,
    undefined,
    { timeout: 15_000 }
  )
  await page.waitForTimeout(120)
  const secondPass = (await carouselStates(page)).find((state) =>
    state.label?.startsWith("Réalisations livrées")
  )
  if (!secondPass || secondPass.activeDot !== 0 || secondPass.scrollLeft > 2) {
    findings.push(
      `second filtered pass did not start at card 1 (active ${secondPass?.activeDot}, scroll ${secondPass?.scrollLeft})`
    )
  }
}

/** Two or more rails on one page must navigate independently. */
export async function multiCarouselIsolationCheck(session, findings) {
  const { page } = session
  const statesBefore = await carouselStates(page)
  if (statesBefore.length < 3) {
    findings.push(
      `expected at least three carousels on the homepage, found ${statesBefore.length}`
    )
    return
  }
  const ids = await page.evaluate(() =>
    [...document.querySelectorAll('[data-slot="card-carousel"]')].map(
      (carousel) => ({
        label: carousel.getAttribute("aria-label"),
        trackId: carousel.querySelector(
          '[data-slot="card-carousel-track"]'
        )?.id,
        controls: [
          ...carousel.querySelectorAll(
            '[data-slot="card-carousel-prev"], [data-slot="card-carousel-next"], [data-slot="card-carousel-dot"]'
          ),
        ].map((control) => control.getAttribute("aria-controls")),
      })
    )
  )
  ids.forEach((entry) => {
    if (!entry.trackId || entry.controls.some((id) => id !== entry.trackId)) {
      findings.push(
        `carousel « ${entry.label} » controls are not all wired to its own track`
      )
    }
  })
  if (new Set(ids.map((entry) => entry.trackId)).size !== ids.length) {
    findings.push("carousel track ids are not unique across the page")
  }

  const carousels = page.locator('[data-slot="card-carousel"]')
  const first = carousels.nth(0)
  await first.scrollIntoViewIfNeeded()
  await first.locator('[data-slot="card-carousel-next"]').click()
  if (!(await waitForActive(first, 1))) {
    findings.push("first carousel next arrow did not advance it")
  }
  const afterFirst = await carouselStates(page)
  const changedFirst = afterFirst.filter(
    (state, index) => JSON.stringify(state) !== JSON.stringify(statesBefore[index])
  )
  if (
    changedFirst.length !== 1 ||
    afterFirst[0].activeDot !== 1 ||
    afterFirst.slice(1).some((state) => state.activeDot !== 0 || state.scrollLeft !== 0)
  ) {
    findings.push(
      `moving carousel 1 changed another rail: ${JSON.stringify(afterFirst)}`
    )
  }

  const second = carousels.nth(1)
  await second.scrollIntoViewIfNeeded()
  await second.locator('[data-slot="card-carousel-next"]').click()
  if (!(await waitForActive(second, 1))) {
    findings.push("second carousel next arrow did not advance it")
  }
  const afterSecond = await carouselStates(page)
  if (
    afterSecond[0].activeDot !== 1 ||
    afterSecond[1].activeDot !== 1 ||
    afterSecond.slice(2).some((state) => state.activeDot !== 0)
  ) {
    findings.push(
      `moving carousel 2 interfered with another rail: ${JSON.stringify(afterSecond)}`
    )
  }

  const last = carousels.nth((await carousels.count()) - 1)
  const lastTrack = last.locator('[data-slot="card-carousel-track"]')
  await lastTrack.focus()
  await page.keyboard.press("End")
  if (!(await waitForActive(last, statesBefore[statesBefore.length - 1].slides - 1))) {
    findings.push("keyboard End on the last carousel did not move only it")
  }
  const afterKeyboard = await carouselStates(page)
  if (
    afterKeyboard[0].activeDot !== 1 ||
    afterKeyboard[1].activeDot !== 1 ||
    afterKeyboard.slice(2, -1).some((state) => state.activeDot !== 0)
  ) {
    findings.push(
      `keyboard navigation on one rail changed another: ${JSON.stringify(afterKeyboard)}`
    )
  }
}

/**
 * Route-level 100 % pass: metrics, interactions, pointer behaviour, axe and
 * the white-artwork contrast probe. The caller decides which pieces run for
 * the engine/viewport (see suite.mjs).
 */
export async function desktopRouteCheck(suite, id, session, route, options = {}) {
  const findings = []
  const { page } = session
  const status = await session.goto(route)
  if (status !== 200) findings.push(`expected HTTP 200, got ${status}`)
  const metrics = await cardMetrics(page)
  findings.push(...auditPage(metrics), ...auditAnatomy(metrics))
  const details = {
    cards: metrics.cards.length,
    carousels: metrics.carousels.length,
  }

  if (options.wheel !== false) {
    await verticalWheelScroll(session, findings)
  }
  if (options.interactions !== false) {
    await interactDesktop(session, findings)
  }
  if (options.hover !== false) {
    await hoverFinePointer(session, findings)
  }
  if (options.axe !== false) {
    const axe = await runAxe(session)
    findings.push(...axe.findings)
    details.axe = axe.summary
  }
  if (options.contrast !== false) {
    const contrast = await worstCaseContrast(page)
    findings.push(...contrast.findings)
    details.contrast = contrast.summary
    const heroContrast = await worstCaseHeroContrast(page)
    findings.push(...heroContrast.findings)
    if (heroContrast.summary.measured) {
      details.heroContrast = heroContrast.summary
    }
  }
  findings.push(...cleanlinessFindings(session))
  return { findings, details }
}

/** Mobile route pass for Chromium (CDP touch) or WebKit (dots + native scroll). */
export async function mobileRouteCheck(suite, session, route, browserName, options = {}) {
  const findings = []
  const { page } = session
  const status = await session.goto(route)
  if (status !== 200) findings.push(`expected HTTP 200, got ${status}`)
  const metrics = await cardMetrics(page)
  findings.push(...auditPage(metrics), ...auditAnatomy(metrics))
  const details = {
    cards: metrics.cards.length,
    carousels: metrics.carousels.length,
  }
  if (options.touch !== false) {
    if (browserName === "chromium") {
      await interactMobileChromium(session, findings)
    } else {
      await interactMobileWebKit(session, findings)
    }
  }
  if (options.noHoverStick !== false) {
    await touchHoverNoStick(session, findings)
  }
  if (options.axe !== false) {
    const axe = await runAxe(session)
    findings.push(...axe.findings)
    details.axe = axe.summary
  }
  if (options.contrast !== false) {
    const contrast = await worstCaseContrast(page)
    findings.push(...contrast.findings)
    details.contrast = contrast.summary
    const heroContrast = await worstCaseHeroContrast(page)
    findings.push(...heroContrast.findings)
    if (heroContrast.summary.measured) {
      details.heroContrast = heroContrast.summary
    }
  }
  findings.push(...cleanlinessFindings(session))
  return { findings, details }
}

/** Width sweep at 100 % text (one context per width). */
export async function sweepRouteAtWidth(suite, session, route, width) {
  const findings = []
  const status = await session.goto(route)
  if (status !== 200) findings.push(`expected HTTP 200, got ${status}`)
  const metrics = await cardMetrics(session.page)
  findings.push(...auditPage(metrics), ...auditAnatomy(metrics))
  for (const carousel of metrics.carousels) {
    if (carousel.slides <= 1) continue
    if (width < 768 && carousel.nextDisplay !== "none") {
      findings.push(
        `arrows visible below 768 px on « ${carousel.label} » (${carousel.nextDisplay})`
      )
    }
    if (width >= 768 && carousel.nextDisplay === "none") {
      findings.push(
        `arrows hidden at ${width} px on « ${carousel.label} »`
      )
    }
  }
  findings.push(...cleanlinessFindings(session))
  return { findings, details: { cards: metrics.cards.length } }
}

/**
 * 200 % text resize: root font-size 32 px, the page must reflow without a
 * horizontal scrollbar, clipped controls/copy, or clipped card content.
 */
export async function resizeRouteAtWidth(suite, session, route, width) {
  const findings = []
  const { page } = session
  const status = await session.goto(route)
  if (status !== 200) findings.push(`expected HTTP 200, got ${status}`)
  await page.evaluate(async (rootFont) => {
    document.documentElement.style.fontSize = rootFont
    await document.fonts.ready
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))
    )
  }, RESIZE_ROOT_FONT)
  await page.waitForTimeout(80)
  const metrics = await cardMetrics(page)
  findings.push(...auditPage(metrics), ...auditAnatomy(metrics))
  const rootFont = metrics.page.rootFontSize
  if (Math.abs(rootFont - 32) > 0.5) {
    findings.push(`root font-size is ${rootFont}px, expected 32px`)
  }
  const offenders = await viewportOffenders(page)
  for (const offender of offenders) {
    findings.push(`outside the ${width}px viewport at 200 % text: ${offender}`)
  }
  findings.push(...(await auditHeroResize(page, width)))
  findings.push(...cleanlinessFindings(session))
  return {
    findings,
    details: { cards: metrics.cards.length, rootFontSize: rootFont },
  }
}

/**
 * Provenance by construction: the pending-rights cover never rendered as an
 * image and was never requested; the cleared cover and the two gallery images
 * came through the committed test-only media route and rendered with alt text.
 */
export async function mediaStateCheck(session, route) {
  const findings = []
  const { page, net } = session
  const status = await session.goto(route)
  if (status !== 200) findings.push(`expected HTTP 200, got ${status}`)
  const pendingUrl = "/media/chantier-droits-en-attente-test.jpg"
  if (net.requests.some((url) => url.includes(pendingUrl))) {
    findings.push(`pending-rights media URL was requested: ${pendingUrl}`)
  }
  // Below-the-fold media is lazy in every engine, but WebKit's load threshold
  // is stricter than Chromium's. Scroll the real media into view and wait for
  // the browser to finish decoding before asserting it rendered.
  if (route === "/realisations") {
    const clearedCard = page
      .locator('[data-slot="feature-card"]', {
        hasText: "Distribution CFO/CFA",
      })
      .first()
    if ((await clearedCard.count()) > 0) {
      await clearedCard.scrollIntoViewIfNeeded()
      await page
        .waitForFunction(
          () => {
            const img = document.querySelector(
              '[data-slot="feature-card"] img[src*="chantier-cfo-cfa-test.jpg"]'
            )
            return Boolean(img && img.complete && img.naturalWidth > 0)
          },
          undefined,
          { timeout: 8_000 }
        )
        .catch(() => undefined)
    }
  }
  if (route === "/realisations/cfo-cfa-casablanca-2024") {
    const cover = page.locator('[data-slot="fiche-cover"]')
    if ((await cover.count()) > 0) {
      await cover.scrollIntoViewIfNeeded()
    }
    const gallery = page.locator('[data-slot="gallery"]')
    if ((await gallery.count()) > 0) {
      await gallery.scrollIntoViewIfNeeded()
      await page
        .waitForFunction(
          () => {
            const images = [
              ...document.querySelectorAll('[data-slot="gallery"] img'),
            ]
            return (
              images.length > 0 &&
              images.every((image) => image.complete && image.naturalWidth > 0)
            )
          },
          undefined,
          { timeout: 8_000 }
        )
        .catch(() => undefined)
    }
  }
  const dom = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('[data-slot="feature-card"]')].map(
      (card) => ({
        title:
          card
            .querySelector('[data-slot="feature-card-title"]')
            ?.textContent?.trim() ?? "",
        hasImage: Boolean(
          card.querySelector('[data-slot="feature-card-media"] img')
        ),
        hasSvg: Boolean(
          card.querySelector('[data-slot="feature-card-media"] svg[aria-hidden="true"]')
        ),
        imageSrc:
          card
            .querySelector('[data-slot="feature-card-media"] img')
            ?.getAttribute("src") ?? null,
        imageAlt:
          card
            .querySelector('[data-slot="feature-card-media"] img')
            ?.getAttribute("alt") ?? null,
      })
    )
    return {
      cards,
      cover: document.querySelector('[data-slot="fiche-cover"]')?.innerHTML ?? null,
      coverImage: document
        .querySelector('[data-slot="fiche-cover"] img')
        ?.getAttribute("src"),
      coverAlt: document
        .querySelector('[data-slot="fiche-cover"] img')
        ?.getAttribute("alt"),
      gallery: [
        ...document.querySelectorAll('[data-slot="gallery"] img'),
      ].map((img) => ({
        src: img.getAttribute("src"),
        alt: img.getAttribute("alt"),
        complete: img.complete,
        naturalWidth: img.naturalWidth,
      })),
      mediaImgs: [
        ...document.querySelectorAll("main img"),
      ].map((img) => ({
        src: img.getAttribute("src"),
        naturalWidth: img.naturalWidth,
      })),
      pendingBackground: [...document.querySelectorAll("main *")]
        .map((element) => getComputedStyle(element).backgroundImage)
        .some((value) => value.includes("chantier-droits-en-attente-test")),
    }
  })

  if (route === "/realisations") {
    const cleared = dom.cards.find((card) =>
      card.title.startsWith("Distribution CFO/CFA")
    )
    const pending = dom.cards.find((card) =>
      card.title.startsWith("Deux postes de transformation")
    )
    if (!cleared) findings.push("cleared-cover card is missing from the index")
    else {
      if (!cleared.hasImage) findings.push("cleared-cover card renders no <img>")
      if (!cleared.imageAlt?.trim()) {
        findings.push("cleared-cover card image has no alt")
      }
      if (!cleared.imageSrc?.includes("chantier-cfo-cfa-test.jpg")) {
        findings.push(
          `cleared-cover card image src is ${cleared.imageSrc}, expected the cleared media URL`
        )
      }
    }
    if (!pending) findings.push("pending-cover card is missing from the index")
    else {
      if (!pending.hasSvg) {
        findings.push("pending-cover card does not render the original vector art")
      }
      if (pending.hasImage) {
        findings.push("pending-cover card rendered an <img> (rights leak)")
      }
    }
    if (!net.fixtureServes.includes("/media/chantier-cfo-cfa-test.jpg")) {
      findings.push("the cleared cover was not requested from the test media route")
    }
  }

  if (route === "/realisations/cfo-cfa-casablanca-2024") {
    if (!dom.coverImage?.includes("chantier-cfo-cfa-test.jpg")) {
      findings.push(`fiche cleared cover image src is ${dom.coverImage}`)
    }
    if (!dom.coverAlt?.trim()) findings.push("fiche cleared cover has no alt")
    if (dom.gallery.length !== 2) {
      findings.push(`fiche gallery has ${dom.gallery.length} images, expected 2`)
    }
    for (const image of dom.gallery) {
      if (!image.alt?.trim() || !image.complete || image.naturalWidth === 0) {
        findings.push(`gallery image failed to load or has no alt: ${image.src}`)
      }
    }
    if (!net.fixtureServes.includes("/media/chantier-cfo-cfa-test.jpg")) {
      findings.push("fiche did not request the cleared cover fixture")
    }
  }

  if (route === "/realisations/postes-transformation-kenitra-2023") {
    if (dom.cover || dom.coverImage) {
      findings.push("pending-rights fiche rendered a cover block")
    }
    if (dom.gallery.length !== 0) {
      findings.push("pending-rights fiche rendered gallery images")
    }
    if (dom.pendingBackground) {
      findings.push("pending-rights media appears in a computed background-image")
    }
  }

  for (const image of dom.mediaImgs) {
    if (!image.src || image.naturalWidth === 0) {
      findings.push(`broken image on ${route}: ${image.src}`)
    }
  }
  const first = dom.mediaImgs[0]
  if (
    route === "/realisations" &&
    first &&
    first.naturalWidth === 0
  ) {
    findings.push("cleared cover image is not decoded")
  }
  findings.push(...cleanlinessFindings(session))
  return { findings, details: { cards: dom.cards.length } }
}

/**
 * Site-wide sitemap crawl on `p3`: every published page answers 200, loads
 * only same-origin assets, keeps every card inside the one FeatureCard/
 * CardCarousel grammar, and carries no retired tile/info-card markup.
 */
export async function crawlRoutes(suite, session, paths, viewportLabel) {
  const findings = []
  const { page } = session
  const retired =
    '[data-slot="tile"], [data-slot="tile-grid"], [data-slot="project-tile"], [data-slot="info-card"], [data-slot="info-card-group"], [data-slot="domain-tiles"], .tile, .tile-grid, .project-tile, .info-card-group, .domain-tiles'
  for (const route of paths) {
    const requestStart = session.net.requests.length
    const status = await session.goto(route)
    if (status !== 200) findings.push(`${route}: expected HTTP 200, got ${status}`)
    const audit = await page.evaluate((retiredSelector) => {
      const cards = [...document.querySelectorAll('[data-slot="feature-card"]')]
      const orphanCards = cards.filter(
        (card) =>
          !card.closest('[data-slot="card-carousel-slide"]') ||
          !card.closest('[data-slot="card-carousel-track"]') ||
          !card.closest('[data-slot="card-carousel"]')
      ).length
      const cardsInSlidesWithoutCarousel = [
        ...document.querySelectorAll('[data-slot="card-carousel-slide"]'),
      ].filter(
        (slide) => !slide.closest('[data-slot="card-carousel-track"]')
      ).length
      const images = [...document.querySelectorAll("img")].map((img) => ({
        src: img.getAttribute("src") ?? "",
        alt: img.getAttribute("alt") ?? "",
        complete: img.complete,
        naturalWidth: img.naturalWidth,
        loading: img.getAttribute("loading") ?? "eager",
      }))
      const badImages = images.filter((image) => {
        if (image.src.startsWith("data:")) return false
        try {
          return new URL(image.src, location.href).origin !== location.origin
        } catch {
          return true
        }
      })
      const resources = performance
        .getEntriesByType("resource")
        .map((entry) => entry.name)
      const externalResources = resources.filter((url) => {
        try {
          const parsed = new URL(url)
          return (
            (parsed.protocol === "http:" || parsed.protocol === "https:") &&
            parsed.origin !== location.origin
          )
        } catch {
          return false
        }
      })
      const loadedFonts = [...document.fonts].filter(
        (font) => font.status === "loaded"
      ).length
      const cardBackgroundsWithUrl = cards
        .map((card) =>
          getComputedStyle(
            card.querySelector('[data-slot="feature-card-media"]')
          ).backgroundImage
        )
        .filter((value) => value.includes("url("))
      const slides = document.querySelectorAll(
        '[data-slot="card-carousel-slide"]'
      ).length
      return {
        cards: cards.length,
        slides,
        orphanCards,
        cardsInSlidesWithoutCarousel,
        retiredCount: document.querySelectorAll(retiredSelector).length,
        badImages: badImages.map((image) => image.src),
        externalResources,
        loadedFonts,
        cardBackgroundsWithUrl,
        brokenImages: images
          .filter((image) =>
            image.complete
              ? image.naturalWidth === 0
              : image.loading !== "lazy"
          )
          .map((image) => image.src),
        externalLinksInHead: [
          ...document.querySelectorAll(
            'link[rel="stylesheet"], link[rel="preload"], script[src], img[src]'
          ),
        ]
          .map((element) => element.getAttribute("href") ?? element.getAttribute("src") ?? "")
          .filter((url) => /^https?:\/\//u.test(url) && new URL(url).origin !== location.origin),
      }
    }, retired)

    if (audit.orphanCards > 0) {
      findings.push(`${route}: ${audit.orphanCards} FeatureCard(s) outside a card carousel`)
    }
    if (audit.cardsInSlidesWithoutCarousel > 0) {
      findings.push(`${route}: ${audit.cardsInSlidesWithoutCarousel} slide(s) outside a track`)
    }
    if (audit.retiredCount > 0) {
      findings.push(`${route}: ${audit.retiredCount} retired card selector(s) present`)
    }
    if (audit.slides !== audit.cards) {
      findings.push(`${route}: ${audit.cards} cards but ${audit.slides} carousel slides`)
    }
    if (audit.badImages.length > 0) {
      findings.push(`${route}: non-local image sources ${audit.badImages.join(", ")}`)
    }
    if (audit.externalResources.length > 0) {
      findings.push(
        `${route}: external browser resources ${audit.externalResources.slice(0, 4).join(", ")}`
      )
    }
    if (audit.externalLinksInHead.length > 0) {
      findings.push(
        `${route}: external head/script/image URLs ${audit.externalLinksInHead.slice(0, 4).join(", ")}`
      )
    }
    if (audit.loadedFonts === 0) {
      findings.push(`${route}: no self-hosted font face is loaded`)
    }
    if (audit.cardBackgroundsWithUrl.length > 0) {
      findings.push(`${route}: card media paints a background-image url()`)
    }
    if (audit.brokenImages.length > 0) {
      findings.push(`${route}: broken images ${audit.brokenImages.join(", ")}`)
    }

    // Expected card surfaces for p3: five domain cards on the index and the
    // homepage, plus the three engagement cards on the homepage. Zero
    // projects are published, so every other route carries no cards.
    const expectedCards =
      route === "/" ? 8 : route === "/domaines-activite" ? 5 : 0
    if (audit.cards !== expectedCards) {
      findings.push(
        `${route}: expected ${expectedCards} card(s) in p3, found ${audit.cards}`
      )
    }

    const newRequests = session.net.requests.slice(requestStart)
    const routeExternal = newRequests.filter((url) => {
      try {
        return new URL(url).origin !== new URL(suite.baseUrl).origin
      } catch {
        return true
      }
    })
    if (routeExternal.length > 0) {
      findings.push(
        `${route}: non-local requests ${routeExternal.slice(0, 4).join(", ")}`
      )
    }
    const routeBad = session.net.badResponses.filter((entry) => entry.includes(route))
    if (routeBad.length > 0) {
      findings.push(`${route}: HTTP ≥ 400 ${routeBad.slice(0, 3).join(" | ")}`)
    }
  }
  findings.push(...cleanlinessFindings(session))
  return {
    findings,
    details: { viewport: viewportLabel, routes: paths.length },
  }
}
