/**
 * Worst-case card contrast, measured from the rendered pixels.
 *
 * axe cannot compute contrast over a gradient or an image and reports the card
 * copy as `incomplete` (docs/build/verification.md). This probe puts a pure
 * white artwork in the card's real full-bleed media slot, hides the copy
 * layer, screenshots the scrim composited over that white, and computes the
 * WCAG 2.x contrast for the worst pixel behind each eyebrow / title /
 * description / action label. Text colour is resolved through a canvas to
 * sRGB (including `color-mix(… transparent)` alpha), then composited over the
 * sampled background. A solid action button is compared with its own fill.
 */
import sharp from "sharp"

const WHITE_ARTWORK =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="#ffffff"/></svg>'
  )

function channelToLinear(value) {
  const s = value / 255
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

function luminance([r, g, b]) {
  return (
    0.2126 * channelToLinear(r) +
    0.7152 * channelToLinear(g) +
    0.0722 * channelToLinear(b)
  )
}

function contrastRatio(a, b) {
  const la = luminance(a)
  const lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

function composite(fg, bg) {
  const alpha = (fg[3] ?? 255) / 255
  return [0, 1, 2].map((i) => Math.round(fg[i] * alpha + bg[i] * (1 - alpha)))
}

function requiredRatio(fontSize, fontWeight) {
  const large =
    fontSize >= 24 || (fontWeight >= 700 && fontSize >= 18.66)
  return large ? 3 : 4.5
}

/**
 * Run the white-artwork probe over every FeatureCard on the page.
 * @param {import("playwright-core").Page} page
 */
export async function worstCaseContrast(page) {
  const cards = page.locator('[data-slot="feature-card"]')
  const count = await cards.count()
  const findings = []
  const perSlot = {}
  let elementsMeasured = 0

  for (let index = 0; index < count; index += 1) {
    const card = cards.nth(index)
    await card.scrollIntoViewIfNeeded()
    const prepared = await card.evaluate(async (el, whiteSrc) => {
      const media = el.querySelector('[data-slot="feature-card-media"]')
      if (!media) return { error: "missing feature-card media" }
      media.replaceChildren()
      const img = document.createElement("img")
      img.alt = ""
      img.src = whiteSrc
      media.appendChild(img)
      await img.decode().catch(() => {})
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      )

      const canvas = document.createElement("canvas")
      canvas.width = 1
      canvas.height = 1
      const ctx = canvas.getContext("2d", { willReadFrequently: true })
      const toRgba = (color) => {
        ctx.clearRect(0, 0, 1, 1)
        ctx.fillStyle = "#000000"
        ctx.fillStyle = color
        ctx.fillRect(0, 0, 1, 1)
        return [...ctx.getImageData(0, 0, 1, 1).data]
      }

      const cardRect = el.getBoundingClientRect()
      const items = []
      const push = (slot, node) => {
        if (!node) return
        const style = getComputedStyle(node)
        const rect = node.getBoundingClientRect()
        const item = {
          slot,
          text: (node.textContent ?? "").trim().slice(0, 60),
          fg: toRgba(style.color),
          bg: toRgba(style.backgroundColor),
          fontSize: Number.parseFloat(style.fontSize),
          fontWeight: Number.parseInt(style.fontWeight, 10) || 400,
          rect: {
            x: rect.left - cardRect.left,
            y: rect.top - cardRect.top,
            w: rect.width,
            h: rect.height,
          },
        }
        if (slot === "action") {
          item.rect.x += 3
          item.rect.y += 3
          item.rect.w -= 6
          item.rect.h -= 6
        }
        items.push(item)
      }
      push("eyebrow", el.querySelector('[data-slot="feature-card-eyebrow"]'))
      push("title", el.querySelector('[data-slot="feature-card-title"]'))
      push(
        "description",
        el.querySelector('[data-slot="feature-card-description"]')
      )
      for (const anchor of el.querySelectorAll(
        '[data-slot="feature-card-actions"] a'
      )) {
        push("action", anchor)
      }

      const content = el.querySelector('[data-slot="feature-card-content"]')
      const chrome = []
      for (const node of document.querySelectorAll("body *")) {
        if (node === el || el.contains(node)) continue
        const position = getComputedStyle(node).position
        if (position === "fixed" || position === "sticky") {
          chrome.push([node, node.style.visibility])
          node.style.visibility = "hidden"
        }
      }
      if (content) content.style.visibility = "hidden"
      window.__featureCardContrast = { chrome, content }
      return {
        title:
          el
            .querySelector('[data-slot="feature-card-title"]')
            ?.textContent?.trim()
            .slice(0, 90) ?? `card ${index + 1}`,
        items,
        box: { width: cardRect.width, height: cardRect.height },
        canvasError:
          items.length > 0 && items.every((item) => item.fg[3] === 0)
            ? "canvas could not resolve text colours"
            : null,
      }
    }, WHITE_ARTWORK)

    if (prepared.error) {
      findings.push(`card ${index + 1}: ${prepared.error}`)
      await restoreCard(card)
      continue
    }

    // Let the white replacement settle before the pixel capture.
    await new Promise((resolve) => setTimeout(resolve, 30))
    const png = await card.screenshot({
      animations: "disabled",
      caret: "hide",
      scale: "css",
    })
    await restoreCard(card)

    const { data, info } = await sharp(png)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    const scaleX = info.width / prepared.box.width
    const scaleY = info.height / prepared.box.height

    if (prepared.canvasError) {
      findings.push(`card ${index + 1}: ${prepared.canvasError}`)
    }

    for (const item of prepared.items) {
      elementsMeasured += 1
      const x0 = Math.max(0, Math.floor(item.rect.x * scaleX))
      const y0 = Math.max(0, Math.floor(item.rect.y * scaleY))
      const x1 = Math.min(
        info.width,
        Math.ceil((item.rect.x + item.rect.w) * scaleX)
      )
      const y1 = Math.min(
        info.height,
        Math.ceil((item.rect.y + item.rect.h) * scaleY)
      )
      const opaqueButton =
        item.slot === "action" && (item.bg[3] ?? 255) === 255
      let min = Number.POSITIVE_INFINITY
      let worstBackground = null
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          const offset = (y * info.width + x) * info.channels
          const background = opaqueButton
            ? item.bg.slice(0, 3)
            : [data[offset], data[offset + 1], data[offset + 2]]
          const effective = composite(item.fg, background)
          const ratio = contrastRatio(effective, background)
          if (ratio < min) {
            min = ratio
            worstBackground = background
          }
        }
      }
      if (!Number.isFinite(min)) continue
      const need = requiredRatio(item.fontSize, item.fontWeight)
      const slotSummary = (perSlot[item.slot] ??= {
        minimum: Number.POSITIVE_INFINITY,
        required: need,
      })
      if (min < slotSummary.minimum) slotSummary.minimum = min
      slotSummary.required = Math.min(slotSummary.required, need)
      if (min < need) {
        findings.push(
          `card ${index + 1} « ${prepared.title} » ${item.slot}: worst-case contrast ${min.toFixed(2)}:1 < ${need}:1 (${item.fontSize}px / weight ${item.fontWeight}; background rgb(${worstBackground.join(" ")}) behind « ${item.text} »)`
        )
      }
    }
  }

  return {
    findings,
    summary: {
      cards: count,
      elementsMeasured,
      perSlot: Object.fromEntries(
        Object.entries(perSlot).map(([slot, value]) => [
          slot,
          {
            minimum: Number(value.minimum.toFixed(2)),
            required: value.required,
          },
        ])
      ),
    },
  }
}

async function restoreCard(card) {
  await card.evaluate(() => {
    const state = window.__featureCardContrast
    if (!state) return
    for (const [node, visibility] of state.chrome) {
      node.style.visibility = visibility
    }
    if (state.content) state.content.style.visibility = ""
    delete window.__featureCardContrast
  })
}

/**
 * Run the white-backdrop pixel contrast probe on a hero stage that layers a
 * scrim over media (`HomeHero` in `p1-hero-image` or `DomaineHero`).
 * @param {import("playwright-core").Page} page
 */
export async function worstCaseHeroContrast(page) {
  const stage = page
    .locator(
      '[data-slot="hero-stage"]:has([data-slot="hero-media"]), [data-slot="domain-hero-stage"]'
    )
    .first()
  if ((await stage.count()) === 0) {
    return { findings: [], summary: { measured: false, elementsMeasured: 0 } }
  }

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }))
  await stage.scrollIntoViewIfNeeded()

  const prepared = await stage.evaluate(async (el, whiteSrc) => {
    const kind =
      el.getAttribute("data-slot") === "hero-stage" ? "home" : "domaine"
    const heroMedia = el.querySelector('[data-slot="hero-media"]')
    const domainVisual = el.querySelector('[data-slot="domain-hero-visual"]')

    let restoreBackdrop = null
    if (kind === "home" && heroMedia) {
      const img = heroMedia.querySelector("img")
      if (!img) return { error: "missing hero-media <img>" }
      const originalSrc = img.getAttribute("src")
      const originalSrcset = img.getAttribute("srcset")
      img.removeAttribute("srcset")
      img.setAttribute("src", whiteSrc)
      await img.decode().catch(() => {})
      restoreBackdrop = () => {
        if (originalSrcset) img.setAttribute("srcset", originalSrcset)
        if (originalSrc) img.setAttribute("src", originalSrc)
      }
    } else if (kind === "domaine" && domainVisual) {
      const svg = domainVisual.querySelector("svg")
      const prevBg = domainVisual.style.backgroundColor
      const prevSvgVisibility = svg ? svg.style.visibility : ""
      domainVisual.style.backgroundColor = "#ffffff"
      if (svg) svg.style.visibility = "hidden"
      restoreBackdrop = () => {
        domainVisual.style.backgroundColor = prevBg
        if (svg) svg.style.visibility = prevSvgVisibility
      }
    } else {
      return { error: `unsupported hero stage ${kind}` }
    }

    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))
    )

    const canvas = document.createElement("canvas")
    canvas.width = 1
    canvas.height = 1
    const ctx = canvas.getContext("2d", { willReadFrequently: true })
    const toRgba = (color) => {
      ctx.clearRect(0, 0, 1, 1)
      ctx.fillStyle = "#000000"
      ctx.fillStyle = color
      ctx.fillRect(0, 0, 1, 1)
      return [...ctx.getImageData(0, 0, 1, 1).data]
    }

    const stageRect = el.getBoundingClientRect()
    const items = []
    const push = (slot, node) => {
      if (!node) return
      const style = getComputedStyle(node)
      const rect = node.getBoundingClientRect()
      const item = {
        slot,
        text: (node.textContent ?? "").trim().slice(0, 60),
        fg: toRgba(style.color),
        bg: toRgba(style.backgroundColor),
        fontSize: Number.parseFloat(style.fontSize),
        fontWeight: Number.parseInt(style.fontWeight, 10) || 400,
        rect: {
          x: rect.left - stageRect.left,
          y: rect.top - stageRect.top,
          w: rect.width,
          h: rect.height,
        },
      }
      if (slot === "action") {
        item.rect.x += 3
        item.rect.y += 3
        item.rect.w -= 6
        item.rect.h -= 6
      }
      items.push(item)
    }

    if (kind === "home") {
      push("eyebrow", el.querySelector('[data-slot="hero-eyebrow"]'))
      push("title", el.querySelector("h1"))
      push("proof", el.querySelector('[data-slot="hero-proof"]'))
    } else {
      push("eyebrow", el.querySelector('[data-slot="section-band-eyebrow"]'))
      push("title", el.querySelector('[data-slot="section-band-claim"]'))
      push("proof", el.querySelector('[data-slot="section-band-proof"]'))
    }
    for (const btn of el.querySelectorAll('[data-slot="button"]')) {
      push("action", btn)
    }

    const copy = el.querySelector(
      kind === "home"
        ? '[data-slot="hero-copy"]'
        : '[data-slot="domain-hero-copy"]'
    )
    const chrome = []
    for (const node of document.querySelectorAll("body *")) {
      if (node === el || el.contains(node)) continue
      const position = getComputedStyle(node).position
      if (position === "fixed" || position === "sticky") {
        chrome.push([node, node.style.visibility])
        node.style.visibility = "hidden"
      }
    }
    if (copy) copy.style.visibility = "hidden"
    window.__heroContrastRestore = () => {
      for (const [node, visibility] of chrome) {
        node.style.visibility = visibility
      }
      if (copy) copy.style.visibility = ""
      restoreBackdrop?.()
    }

    return {
      kind,
      items,
      box: { width: stageRect.width, height: stageRect.height },
      canvasError:
        items.length > 0 && items.every((item) => item.fg[3] === 0)
          ? "canvas could not resolve text colours"
          : null,
    }
  }, WHITE_ARTWORK)

  if (prepared.error) {
    await restoreHero(stage)
    return {
      findings: [`hero contrast probe: ${prepared.error}`],
      summary: { measured: false, elementsMeasured: 0 },
    }
  }

  await new Promise((resolve) => setTimeout(resolve, 30))
  const png = await stage.screenshot({
    animations: "disabled",
    caret: "hide",
    scale: "css",
  })
  await restoreHero(stage)

  const { data, info } = await sharp(png)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const scaleX = info.width / prepared.box.width
  const scaleY = info.height / prepared.box.height

  const findings = []
  const perSlot = {}
  let elementsMeasured = 0

  if (prepared.canvasError) {
    findings.push(`${prepared.kind}-hero: ${prepared.canvasError}`)
  }

  for (const item of prepared.items) {
    elementsMeasured += 1
    const x0 = Math.max(0, Math.floor(item.rect.x * scaleX))
    const y0 = Math.max(0, Math.floor(item.rect.y * scaleY))
    const x1 = Math.min(
      info.width,
      Math.ceil((item.rect.x + item.rect.w) * scaleX)
    )
    const y1 = Math.min(
      info.height,
      Math.ceil((item.rect.y + item.rect.h) * scaleY)
    )
    const opaqueButton =
      item.slot === "action" && (item.bg[3] ?? 255) === 255
    let min = Number.POSITIVE_INFINITY
    let worstBackground = null
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        const offset = (y * info.width + x) * info.channels
        const background = opaqueButton
          ? item.bg.slice(0, 3)
          : [data[offset], data[offset + 1], data[offset + 2]]
        const effective = composite(item.fg, background)
        const ratio = contrastRatio(effective, background)
        if (ratio < min) {
          min = ratio
          worstBackground = background
        }
      }
    }
    if (!Number.isFinite(min)) continue
    const need = requiredRatio(item.fontSize, item.fontWeight)
    const slotSummary = (perSlot[item.slot] ??= {
      minimum: Number.POSITIVE_INFINITY,
      required: need,
    })
    if (min < slotSummary.minimum) slotSummary.minimum = min
    slotSummary.required = Math.min(slotSummary.required, need)
    if (min < need) {
      findings.push(
        `${prepared.kind}-hero ${item.slot}: worst-case contrast ${min.toFixed(2)}:1 < ${need}:1 (${item.fontSize}px / weight ${item.fontWeight}; background rgb(${worstBackground.join(" ")}) behind « ${item.text} »)`
      )
    }
  }

  return {
    findings,
    summary: {
      measured: true,
      kind: prepared.kind,
      elementsMeasured,
      perSlot: Object.fromEntries(
        Object.entries(perSlot).map(([slot, value]) => [
          slot,
          {
            minimum: Number(value.minimum.toFixed(2)),
            required: value.required,
          },
        ])
      ),
    },
  }
}

async function restoreHero(stage) {
  await stage.evaluate(() => {
    window.__heroContrastRestore?.()
    delete window.__heroContrastRestore
  })
}
