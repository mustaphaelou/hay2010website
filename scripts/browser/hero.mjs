/**
 * Rendered geometry, media containment, CTA layout and 200 % resize checks for
 * the compact showcase heroes (`HomeHero` and `DomaineHero`).
 */
import { cleanlinessFindings } from "./suite.mjs"

const TALL_PORTRAIT_SVG =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="2400"><rect width="400" height="2400" fill="#7d8a9c"/></svg>'
  )

const HERO_MIN_HEIGHT = 544 // 34rem @ 16px
const HERO_MAX_HEIGHT = 680 // 42.5rem @ 16px
const HERO_PREFERRED_RATIO = 0.68 // 68svh
const HERO_MIN_BUTTON_HEIGHT = 48 // [min-block-size:3rem]
const HERO_SINGLE_CTA_MAX_WIDTH = 256 // max-w-[16rem]

/** Expected computed height for `--spacing-hero: clamp(34rem, 68svh, 42.5rem)`. */
export function expectedHeroHeight(innerHeight) {
  return Math.min(
    HERO_MAX_HEIGHT,
    Math.max(HERO_MIN_HEIGHT, HERO_PREFERRED_RATIO * innerHeight)
  )
}

/** Collect hero geometry inside the active browser page. */
export async function heroMetrics(page) {
  return page.evaluate(() => {
    const stage = document.querySelector(
      '[data-slot="hero-stage"], [data-slot="domain-hero-stage"]'
    )
    if (!stage) return null
    const kind =
      stage.getAttribute("data-slot") === "hero-stage" ? "home" : "domaine"
    const copy = stage.querySelector(
      kind === "home"
        ? '[data-slot="hero-copy"]'
        : '[data-slot="domain-hero-copy"]'
    )
    const mediaLayer = stage.querySelector('[data-slot="hero-media"]')
    const visualLayer = stage.querySelector(
      kind === "home"
        ? '[data-slot="hero-visual"]'
        : '[data-slot="domain-hero-visual"]'
    )
    const backdropLayer = mediaLayer ?? visualLayer
    const img = mediaLayer?.querySelector("img") ?? null
    const header = document.querySelector("header")
    const buttons = [...stage.querySelectorAll('[data-slot="button"]')]
    const buttonGroup = buttons[0]?.parentElement ?? null

    const rectOf = (el) => {
      if (!el) return null
      const r = el.getBoundingClientRect()
      return {
        x: r.x,
        y: r.y,
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      }
    }

    const copyStyle = copy ? getComputedStyle(copy) : null
    const padInline = copyStyle
      ? (Number.parseFloat(copyStyle.paddingInlineStart) || 0) +
        (Number.parseFloat(copyStyle.paddingInlineEnd) || 0)
      : 0
    const copyRect = rectOf(copy)

    return {
      kind,
      viewport: {
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        clientWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
      },
      headerBottom: header ? header.getBoundingClientRect().bottom : 0,
      stage: rectOf(stage),
      copy: copyRect,
      copyJustifyContent: copyStyle?.justifyContent ?? null,
      copyContentWidth: copyRect ? copyRect.width - padInline : 0,
      backdrop: backdropLayer
        ? {
            slot: backdropLayer.getAttribute("data-slot"),
            position: getComputedStyle(backdropLayer).position,
            rect: rectOf(backdropLayer),
          }
        : null,
      image: img
        ? {
            src: img.getAttribute("src"),
            alt: img.getAttribute("alt"),
            complete: img.complete,
            naturalWidth: img.naturalWidth,
            naturalHeight: img.naturalHeight,
            objectFit: getComputedStyle(img).objectFit,
          }
        : null,
      buttonGroupRect: rectOf(buttonGroup),
      buttons: buttons.map((button) => ({
        label: button.textContent?.trim() ?? "",
        rect: rectOf(button),
        overflow: button.scrollWidth > button.clientWidth + 1,
      })),
    }
  })
}

/**
 * Audit hero geometry, below-the-fold peek, upper-center copy stack, CTA grid
 * and media containment at one viewport (100 % text).
 */
export async function heroGeometryCheck(
  session,
  route,
  viewport,
  { expectImage = false, expectActions = null, checkPortraitStretch = false } = {}
) {
  const findings = []
  const { page, net } = session
  const status = await session.goto(route)
  if (status !== 200) findings.push(`expected HTTP 200, got ${status}`)

  if (expectImage) {
    await page
      .waitForFunction(() => {
        const img = document.querySelector('[data-slot="hero-media"] img')
        return Boolean(img && img.complete && img.naturalWidth > 0)
      }, undefined, { timeout: 10_000 })
      .catch(() => undefined)
  }

  const m = await heroMetrics(page)
  if (!m) {
    findings.push(`no hero stage rendered on ${route}`)
    return { findings, details: { route } }
  }

  const prefix = `${m.kind}-hero ${viewport.width}x${viewport.height}`
  const expectedH = expectedHeroHeight(m.viewport.innerHeight)

  if (viewport.width >= 1024) {
    if (Math.abs(m.stage.height - expectedH) > 2) {
      findings.push(
        `${prefix}: stage height is ${m.stage.height.toFixed(1)}px, expected ${expectedH.toFixed(1)}px (±2px)`
      )
    }
  } else if (m.stage.height < expectedH - 2) {
    findings.push(
      `${prefix}: stage height is ${m.stage.height.toFixed(1)}px, expected >= ${expectedH.toFixed(1)}px`
    )
  } else if (m.stage.bottom >= m.viewport.innerHeight) {
    findings.push(
      `${prefix}: hero exceeds mobile viewport (stage.bottom=${m.stage.bottom.toFixed(1)} >= innerHeight=${m.viewport.innerHeight})`
    )
  }
  if (Math.abs(m.stage.top - m.headerBottom) > 1) {
    findings.push(
      `${prefix}: stage top (${m.stage.top.toFixed(1)}px) does not meet header bottom (${m.headerBottom.toFixed(1)}px)`
    )
  }
  if (viewport.width >= 1024 && !(m.stage.bottom < m.viewport.innerHeight)) {
    findings.push(
      `${prefix}: expected next band to peek below the fold (stage.bottom=${m.stage.bottom.toFixed(1)} >= innerHeight=${m.viewport.innerHeight})`
    )
  }

  if (m.viewport.scrollWidth > m.viewport.clientWidth) {
    findings.push(
      `${prefix}: horizontal overflow ${m.viewport.scrollWidth} > ${m.viewport.clientWidth}`
    )
  }

  if (!m.copy) {
    findings.push(`${prefix}: missing hero copy container`)
  } else {
    if (!["flex-start", "start", "flow-start"].includes(m.copyJustifyContent)) {
      findings.push(
        `${prefix}: copy justify-content is ${m.copyJustifyContent}, expected flex-start/start/flow-start (upper-center stack)`
      )
    }
    if (m.copy.top < m.stage.top - 1 || m.copy.bottom > m.stage.bottom + 1) {
      findings.push(
        `${prefix}: copy overflows stage vertically (copy ${m.copy.top.toFixed(1)}..${m.copy.bottom.toFixed(1)}, stage ${m.stage.top.toFixed(1)}..${m.stage.bottom.toFixed(1)})`
      )
    }
  }

  if (!m.backdrop) {
    findings.push(`${prefix}: missing hero media/visual layer`)
  } else {
    if (m.backdrop.position !== "absolute") {
      findings.push(
        `${prefix}: ${m.backdrop.slot} position is ${m.backdrop.position}, expected absolute`
      )
    }
    if (Math.abs(m.backdrop.rect.height - m.stage.height) > 1) {
      findings.push(
        `${prefix}: ${m.backdrop.slot} height (${m.backdrop.rect.height.toFixed(1)}px) differs from stage height (${m.stage.height.toFixed(1)}px)`
      )
    }
    if (Math.abs(m.backdrop.rect.width - m.stage.width) > 1) {
      findings.push(
        `${prefix}: ${m.backdrop.slot} width (${m.backdrop.rect.width.toFixed(1)}px) differs from stage width (${m.stage.width.toFixed(1)}px)`
      )
    }
  }

  if (expectImage) {
    if (!m.image) {
      findings.push(`${prefix}: expected hero <img> in hero-media`)
    } else {
      if (!m.image.alt?.trim()) {
        findings.push(`${prefix}: hero <img> is missing alt text`)
      }
      if (!m.image.complete || m.image.naturalWidth <= 0) {
        findings.push(`${prefix}: hero <img> did not decode (${m.image.src})`)
      }
      if (m.image.objectFit !== "cover") {
        findings.push(
          `${prefix}: hero <img> object-fit is ${m.image.objectFit}, expected cover`
        )
      }
    }
    if (!net.fixtureServes.includes("/media/hero-documentaire-test.jpg")) {
      findings.push(
        `${prefix}: hero image fixture was not served from /media/hero-documentaire-test.jpg`
      )
    }
    if (checkPortraitStretch && m.image) {
      const stretch = await page.evaluate(async (portraitSrc) => {
        const stage = document.querySelector('[data-slot="hero-stage"]')
        const media = stage?.querySelector('[data-slot="hero-media"]')
        const img = media?.querySelector("img")
        if (!stage || !media || !img) return { error: "missing hero media" }
        const beforeStageH = stage.getBoundingClientRect().height
        const originalSrc = img.getAttribute("src")
        const originalSrcset = img.getAttribute("srcset")
        img.removeAttribute("srcset")
        img.setAttribute("src", portraitSrc)
        await img.decode().catch(() => undefined)
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve))
        )
        const afterStageH = stage.getBoundingClientRect().height
        const afterMediaH = media.getBoundingClientRect().height
        const natural = { w: img.naturalWidth, h: img.naturalHeight }
        if (originalSrcset) img.setAttribute("srcset", originalSrcset)
        if (originalSrc) img.setAttribute("src", originalSrc)
        return { beforeStageH, afterStageH, afterMediaH, natural }
      }, TALL_PORTRAIT_SVG)

      if (stretch.error) {
        findings.push(`${prefix}: portrait stretch check failed: ${stretch.error}`)
      } else {
        if (Math.abs(stretch.afterStageH - stretch.beforeStageH) > 1) {
          findings.push(
            `${prefix}: tall portrait image stretched hero-stage (${stretch.beforeStageH.toFixed(1)}px → ${stretch.afterStageH.toFixed(1)}px)`
          )
        }
        if (Math.abs(stretch.afterMediaH - stretch.afterStageH) > 1) {
          findings.push(
            `${prefix}: tall portrait hero-media height (${stretch.afterMediaH.toFixed(1)}px) differs from stage (${stretch.afterStageH.toFixed(1)}px)`
          )
        }
      }
    }
  } else if (m.kind === "home" && m.image) {
    findings.push(`${prefix}: fallback hero unexpectedly rendered an <img>`)
  }

  if (expectActions !== null && m.buttons.length !== expectActions) {
    findings.push(
      `${prefix}: expected ${expectActions} hero button(s), found ${m.buttons.length}`
    )
  }

  for (const button of m.buttons) {
    if (button.rect.height < HERO_MIN_BUTTON_HEIGHT - 0.5) {
      findings.push(
        `${prefix}: button « ${button.label} » height is ${button.rect.height.toFixed(1)}px, expected >= ${HERO_MIN_BUTTON_HEIGHT}px`
      )
    }
    if (button.overflow) {
      findings.push(
        `${prefix}: button « ${button.label} » label overflows its box`
      )
    }
  }

  if (m.buttons.length === 2) {
    const [a, b] = m.buttons
    if (viewport.width >= 768) {
      if (Math.abs(a.rect.top - b.rect.top) > 2 || b.rect.left < a.rect.right - 1) {
        findings.push(
          `${prefix}: expected 2 hero buttons side-by-side at ${viewport.width}px`
        )
      }
      if (Math.abs(a.rect.width - b.rect.width) > 2) {
        findings.push(
          `${prefix}: expected equal-width hero buttons (${a.rect.width.toFixed(1)}px vs ${b.rect.width.toFixed(1)}px)`
        )
      }
    } else if (viewport.width <= 390) {
      if (b.rect.top < a.rect.bottom - 1) {
        findings.push(
          `${prefix}: expected 2 hero buttons stacked at ${viewport.width}px`
        )
      }
      if (Math.abs(a.rect.width - m.copyContentWidth) > 2) {
        findings.push(
          `${prefix}: stacked mobile button width (${a.rect.width.toFixed(1)}px) does not fill copy width (${m.copyContentWidth.toFixed(1)}px)`
        )
      }
      if (Math.abs(a.rect.width - b.rect.width) > 2) {
        findings.push(
          `${prefix}: stacked mobile buttons differ in width (${a.rect.width.toFixed(1)}px vs ${b.rect.width.toFixed(1)}px)`
        )
      }
    }
  } else if (m.buttons.length === 1 && m.buttonGroupRect) {
    if (m.buttonGroupRect.width > HERO_SINGLE_CTA_MAX_WIDTH + 1) {
      findings.push(
        `${prefix}: single-CTA button group is ${m.buttonGroupRect.width.toFixed(1)}px wide, expected <= ${HERO_SINGLE_CTA_MAX_WIDTH}px`
      )
    }
  }

  findings.push(...cleanlinessFindings(session))
  return {
    findings,
    details: {
      kind: m.kind,
      stageHeight: Math.round(m.stage.height),
      expectedHeight: Math.round(expectedH),
      buttons: m.buttons.length,
    },
  }
}

/**
 * Audit hero expansion and backdrop coverage under 200 % root text resize.
 * Called from `resizeRouteAtWidth` whenever a route contains a hero stage.
 */
export async function auditHeroResize(page, width) {
  const m = await heroMetrics(page)
  if (!m) return []
  const findings = []
  const prefix = `${m.kind}-hero ${width}px @32px`
  if (m.copy) {
    if (m.copy.bottom > m.stage.bottom + 1 || m.copy.top < m.stage.top - 1) {
      findings.push(
        `${prefix}: hero copy clipped vertically (copy ${m.copy.top.toFixed(1)}..${m.copy.bottom.toFixed(1)}, stage ${m.stage.top.toFixed(1)}..${m.stage.bottom.toFixed(1)})`
      )
    }
    if (m.copy.left < m.stage.left - 1 || m.copy.right > m.stage.right + 1) {
      findings.push(
        `${prefix}: hero copy overflows horizontally (copy ${m.copy.left.toFixed(1)}..${m.copy.right.toFixed(1)}, stage ${m.stage.left.toFixed(1)}..${m.stage.right.toFixed(1)})`
      )
    }
  }
  if (m.backdrop) {
    if (
      Math.abs(m.backdrop.rect.width - m.stage.width) > 1 ||
      Math.abs(m.backdrop.rect.height - m.stage.height) > 1
    ) {
      findings.push(
        `${prefix}: ${m.backdrop.slot} (${m.backdrop.rect.width.toFixed(1)}×${m.backdrop.rect.height.toFixed(1)}) does not cover expanded stage (${m.stage.width.toFixed(1)}×${m.stage.height.toFixed(1)})`
      )
    }
  }
  for (const button of m.buttons) {
    if (button.overflow) {
      findings.push(`${prefix}: button « ${button.label} » overflows its box`)
    }
    if (button.rect.bottom > m.stage.bottom + 1) {
      findings.push(`${prefix}: button « ${button.label} » overflows stage bottom`)
    }
  }
  return findings
}
