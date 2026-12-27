/**
 * Browser-evaluated measurements of the card system. No imports from app code:
 * the metrics read the served DOM, its ARIA wiring and computed styles, exactly
 * as a visitor's browser sees them.
 */

/** Collect card, carousel and page geometry on the current page. */
export async function cardMetrics(page) {
  return page.evaluate(() => {
    /** @param {Element | null} el */
    const rectOf = (el) => {
      if (!el) return null
      const rect = el.getBoundingClientRect()
      return {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
      }
    }
    const cards = [...document.querySelectorAll('[data-slot="feature-card"]')]
    const carousels = [
      ...document.querySelectorAll('[data-slot="card-carousel"]'),
    ]
    return {
      page: {
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        innerWidth: window.innerWidth,
        h1s: document.querySelectorAll("h1").length,
        rootFontSize: parseFloat(
          getComputedStyle(document.documentElement).fontSize
        ),
        hoverFine: matchMedia("(hover: hover) and (pointer: fine)").matches,
      },
      cards: cards.map((card) => {
        const cardRect = card.getBoundingClientRect()
        const title = card.querySelector('[data-slot="feature-card-title"]')
        const eyebrow = card.querySelector('[data-slot="feature-card-eyebrow"]')
        const description = card.querySelector(
          '[data-slot="feature-card-description"]'
        )
        const visual = card.querySelector('[data-slot="feature-card-media"]')
        const content = card.querySelector('[data-slot="feature-card-content"]')
        const actions = [
          ...card.querySelectorAll('[data-slot="feature-card-actions"] a'),
        ]
        const within = (rect) =>
          rect.x >= cardRect.x - 1 &&
          rect.y >= cardRect.y - 1 &&
          rect.x + rect.width <= cardRect.x + cardRect.width + 1 &&
          rect.y + rect.height <= cardRect.y + cardRect.height + 1
        const copyTargets = [
          eyebrow,
          title,
          description,
          card.querySelector('[data-slot="feature-card-actions"]'),
          ...actions,
        ].filter(Boolean)
        const style = getComputedStyle(card)
        const svg = visual?.querySelector("svg")
        const img = visual?.querySelector("img")
        return {
          title: title?.textContent?.trim().slice(0, 100) ?? null,
          headingTag: title?.tagName ?? null,
          eyebrow: eyebrow?.textContent?.trim().slice(0, 140) ?? null,
          descriptionLength: description?.textContent?.trim().length ?? 0,
          actions: actions.map((action) => {
            const rect = action.getBoundingClientRect()
            const s = getComputedStyle(action)
            return {
              label: action.textContent?.trim() ?? "",
              href: action.getAttribute("href"),
              variant: action.getAttribute("data-variant"),
              tone: action.getAttribute("data-tone"),
              ariaLabel: action.getAttribute("aria-label"),
              height: Math.round(rect.height),
              width: Math.round(rect.width),
              within: within(rect),
              textOverflow: action.scrollWidth > action.clientWidth + 1,
              whiteSpace: s.whiteSpace,
            }
          }),
          visual: {
            hasSvg: Boolean(svg),
            svgDecorative: svg?.getAttribute("aria-hidden") === "true",
            hasImage: Boolean(img),
            imageAlt: img?.getAttribute("alt") ?? null,
            imageSrc: img?.getAttribute("src") ?? null,
            fillsCard:
              Boolean(visual) &&
              Math.abs(visual.getBoundingClientRect().width - cardRect.width) <=
                1 &&
              Math.abs(
                visual.getBoundingClientRect().height - cardRect.height
              ) <= 1,
            backgroundImage: visual
              ? getComputedStyle(visual).backgroundImage
              : null,
          },
          card: {
            width: Math.round(cardRect.width),
            height: Math.round(cardRect.height),
            borderRadius: style.borderRadius,
            boxShadow: style.boxShadow,
            borderTopWidth: style.borderTopWidth,
            overflow: style.overflow,
          },
          childrenWithinCard: copyTargets.every((child) =>
            within(child.getBoundingClientRect())
          ),
          contentClipped: Boolean(
            content &&
              (content.scrollHeight > Math.ceil(cardRect.height) + 1 ||
                copyTargets.some(
                  (child) =>
                    child.getBoundingClientRect().bottom >
                    cardRect.bottom + 1
                ))
          ),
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
        const slides = [
          ...carousel.querySelectorAll('[data-slot="card-carousel-slide"]'),
        ]
        const style = track ? getComputedStyle(track) : null
        const controls = [prev, next, ...dots].filter(Boolean)
        const dotRects = dots.map((dot) => {
          const rect = dot.getBoundingClientRect()
          return { width: rect.width, height: rect.height }
        })
        return {
          label: carousel.getAttribute("aria-label"),
          role: carousel.getAttribute("role"),
          roleDescription: carousel.getAttribute("aria-roledescription"),
          slides: slides.length,
          slidesWithOneCard: slides.filter(
            (slide) =>
              slide.querySelectorAll('[data-slot="feature-card"]').length === 1
          ).length,
          cardsInSlides: slides.reduce(
            (sum, slide) =>
              sum +
              slide.querySelectorAll('[data-slot="feature-card"]').length,
            0
          ),
          dots: dots.length,
          dotRects,
          activeDot: dots.findIndex(
            (dot) => dot.getAttribute("aria-current") === "true"
          ),
          prevLabel: prev?.getAttribute("aria-label") ?? null,
          nextLabel: next?.getAttribute("aria-label") ?? null,
          prevDisplay: prev ? getComputedStyle(prev).display : null,
          nextDisplay: next ? getComputedStyle(next).display : null,
          prevDisabled: prev?.hasAttribute("disabled") ?? null,
          nextDisabled: next?.hasAttribute("disabled") ?? null,
          prevRect: rectOf(prev),
          nextRect: rectOf(next),
          controlsWired: Boolean(track)
            ? controls.every(
                (control) => control.getAttribute("aria-controls") === track.id
              )
            : false,
          trackId: track?.id ?? null,
          trackLabel: track?.getAttribute("aria-label") ?? null,
          trackTabIndex: track?.getAttribute("tabindex") ?? null,
          scrollSnapType: style?.scrollSnapType ?? null,
          overflowX: style?.overflowX ?? null,
          scrollBehavior: style?.scrollBehavior ?? null,
          scrollLeft: track?.scrollLeft ?? null,
          scrollWidth: track?.scrollWidth ?? null,
          clientWidth: track?.clientWidth ?? null,
        }
      }),
    }
  })
}

/**
 * Audit the 100 % (or 200 %) card anatomy. The same checks apply to every
 * measured viewport; target-size checks use the project's contract (44 px
 * actions, 32 × 44 px dots, 44 px arrows).
 */
export function auditAnatomy(metrics, { checkTargetSizes = true } = {}) {
  const findings = []
  const assert = (condition, message) => {
    if (!condition) findings.push(message)
  }

  metrics.cards.forEach((card, index) => {
    const prefix = `card ${index + 1} (${card.title ?? "untitled"})`
    assert(card.title !== null, `${prefix}: missing title`)
    assert(
      ["H2", "H3"].includes(card.headingTag ?? ""),
      `${prefix}: heading is ${card.headingTag}`
    )
    assert(card.childrenWithinCard, `${prefix}: copy or actions overflow the card`)
    assert(!card.contentClipped, `${prefix}: card content is clipped by the card`)
    assert(
      card.visual.hasSvg || card.visual.hasImage,
      `${prefix}: missing artwork or image`
    )
    if (card.visual.hasSvg) {
      assert(
        card.visual.svgDecorative,
        `${prefix}: decorative SVG is not aria-hidden`
      )
    }
    if (card.visual.hasImage) {
      assert(
        Boolean(card.visual.imageAlt?.trim()),
        `${prefix}: cleared cover image has no alt text`
      )
    }
    assert(card.visual.fillsCard, `${prefix}: visual does not fill the card`)
    assert(
      card.actions.length >= 1 && card.actions.length <= 2,
      `${prefix}: expected 1–2 actions, got ${card.actions.length}`
    )
    card.actions.forEach((action) => {
      assert(
        action.within,
        `${prefix}: action « ${action.label} » overflows the card`
      )
      assert(
        Boolean(action.href),
        `${prefix}: action « ${action.label} » has no href`
      )
      assert(
        Boolean(action.ariaLabel),
        `${prefix}: action « ${action.label} » has no aria-label`
      )
      assert(
        !action.textOverflow,
        `${prefix}: action label « ${action.label} » overflows its button`
      )
      if (checkTargetSizes) {
        assert(
          action.height >= 44,
          `${prefix}: action « ${action.label} » is ${action.height}px tall`
        )
      }
    })
    if (card.actions.length === 2) {
      assert(
        card.actions[0].variant === "primary",
        `${prefix}: first action is not primary`
      )
      assert(
        card.actions[1].variant === "secondary",
        `${prefix}: second action is not secondary`
      )
    }
    assert(card.card.boxShadow === "none", `${prefix}: card has a shadow`)
    assert(
      card.card.borderTopWidth === "0px",
      `${prefix}: card has a border (${card.card.borderTopWidth})`
    )
    assert(
      card.card.borderRadius !== "0px",
      `${prefix}: card has no rounded corner`
    )
  })

  const trackIds = metrics.carousels.map((c) => c.trackId).filter(Boolean)
  assert(
    new Set(trackIds).size === trackIds.length,
    `carousel track ids are not unique: ${trackIds.join(", ")}`
  )

  metrics.carousels.forEach((carousel, index) => {
    const prefix = `carousel ${index + 1} (${carousel.label ?? "no label"})`
    assert(carousel.role === "region", `${prefix}: role is not region`)
    assert(
      carousel.roleDescription === "carrousel",
      `${prefix}: wrong role description`
    )
    assert(
      (carousel.label ?? "").endsWith(" — cartes"),
      `${prefix}: region label lacks the « — cartes » suffix`
    )
    assert(
      (carousel.trackLabel ?? "").endsWith(" — diapositives"),
      `${prefix}: track label lacks the « — diapositives » suffix`
    )
    assert(
      carousel.slides === carousel.slidesWithOneCard &&
        carousel.cardsInSlides === carousel.slides,
      `${prefix}: every slide must hold exactly one FeatureCard`
    )
    assert(
      (carousel.scrollSnapType ?? "").includes("mandatory"),
      `${prefix}: missing mandatory scroll-snap`
    )
    assert(
      carousel.overflowX === "auto",
      `${prefix}: track is not a native scroller`
    )
    assert(carousel.controlsWired, `${prefix}: aria-controls is not wired to its track`)
    if (carousel.slides > 1) {
      const context = (carousel.label ?? "").replace(/ — cartes$/u, "")
      assert(
        carousel.dots === carousel.slides,
        `${prefix}: ${carousel.dots} dots for ${carousel.slides} slides`
      )
      assert(
        carousel.trackTabIndex === "0",
        `${prefix}: multi-card track is not keyboard focusable`
      )
      assert(
        carousel.prevLabel?.includes(context),
        `${prefix}: previous label lacks carousel context`
      )
      assert(
        carousel.nextLabel?.includes(context),
        `${prefix}: next label lacks carousel context`
      )
      assert(
        carousel.activeDot === 0,
        `${prefix}: initial active dot is ${carousel.activeDot}`
      )
      assert(
        carousel.prevDisabled === true,
        `${prefix}: previous should start disabled`
      )
      if (checkTargetSizes) {
        carousel.dotRects.forEach((rect, dotIndex) => {
          assert(
            rect.width >= 32 && rect.height >= 44,
            `${prefix}: dot ${dotIndex + 1} is ${Math.round(rect.width)}×${Math.round(rect.height)} px`
          )
        })
        if (carousel.prevRect && carousel.prevDisplay !== "none") {
          assert(
            carousel.prevRect.width >= 44 && carousel.prevRect.height >= 44,
            `${prefix}: previous arrow is smaller than 44 px`
          )
        }
      }
    } else {
      assert(
        carousel.dots === 0,
        `${prefix}: single-card rail renders dots`
      )
      assert(
        carousel.trackTabIndex === null,
        `${prefix}: single-card track should not be a tab stop`
      )
      assert(
        carousel.prevDisplay === null && carousel.nextDisplay === null,
        `${prefix}: single-card rail renders arrows`
      )
    }
  })

  return findings
}

/** Page-level checks shared by every route/viewport. */
export function auditPage(metrics) {
  const findings = []
  if (metrics.page.scrollWidth > metrics.page.clientWidth) {
    findings.push(
      `horizontal page overflow: scrollWidth ${metrics.page.scrollWidth} > clientWidth ${metrics.page.clientWidth}`
    )
  }
  if (metrics.page.h1s !== 1) {
    findings.push(`expected one h1, found ${metrics.page.h1s}`)
  }
  return findings
}

/**
 * Visible elements whose box leaves the layout viewport. Descendants of the
 * horizontal carousel track are excluded: slides past the first are meant to
 * sit offscreen inside their own scroll container. SVG internals are excluded
 * because a vector scene is clipped by its own card. At 200 % text this catches
 * clipped headings and button groups even when `overflow-clip` hides the page
 * scrollbar symptom.
 */
export async function viewportOffenders(page) {
  return page.evaluate(() => {
    const viewportWidth = document.documentElement.clientWidth
    const offenders = []
    for (const el of document.querySelectorAll("body *")) {
      if (el.closest('[data-slot="card-carousel-track"]')) continue
      if (el.closest(".presence-map__carousel-track")) continue
      if (el.closest(".presence-map__canvas")) continue
      if (el.closest("svg")) continue
      const style = getComputedStyle(el)
      if (style.display === "none" || style.visibility === "hidden") continue
      const rect = el.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) continue
      if (rect.right > viewportWidth + 1 || rect.left < -1) {
        const slot = el.getAttribute("data-slot")
        const cls =
          typeof el.className === "string" ? el.className.slice(0, 60) : ""
        offenders.push(
          `${el.tagName.toLowerCase()}[${slot ?? cls}] left=${Math.round(rect.left)} right=${Math.round(rect.right)} width=${Math.round(rect.width)}`
        )
      }
    }
    return [...new Set(offenders)].slice(0, 12)
  })
}
