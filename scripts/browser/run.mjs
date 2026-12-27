/**
 * Scenario matrix and orchestration for the browser gate.
 *
 * Every card-bearing route is checked in Chromium and WebKit at desktop and
 * mobile, swept at seven widths at 100 % text, and resized to 200 % root text
 * at seven widths that cross every card breakpoint. Scenario-specific checks
 * cover the real filter tabs, several rails on one page, reduced motion,
 * cleared/pending cover provenance, the site-wide sitemap crawl and the Linux
 * visual baselines.
 */
import {
  DESKTOP_VIEWPORT,
  HERO_VIEWPORTS,
  MOBILE_VIEWPORT,
  RESIZE_WIDTHS,
  SWEEP_WIDTHS,
  log,
} from "./harness.mjs"
import { Suite, cleanlinessFindings } from "./suite.mjs"
import {
  desktopRouteCheck,
  mobileRouteCheck,
  sweepRouteAtWidth,
  resizeRouteAtWidth,
  filterResetCheck,
  multiCarouselIsolationCheck,
  reducedMotionCheck,
  noAutoplayCheck,
  mediaStateCheck,
  crawlRoutes,
} from "./checks.mjs"
import { heroGeometryCheck } from "./hero.mjs"
import {
  presenceMapLaunchCheck,
  presenceMapMultiDomainCheck,
  presenceMapReducedMotionCheck,
  presenceMapResize200Check,
  presenceMapSingleDomainCheck,
} from "./presence-map.mjs"
import { snapshotsFor, captureSnapshot, compareSnapshot } from "./visuals.mjs"

/** Routes of the browser matrix, per fixture scenario. */
export const BROWSER_MATRIX = {
  p1: ["/", "/contact"],
  "p1-presence-map-single-domain": ["/", "/contact"],
  "p1-presence-map": ["/", "/contact"],
  "p1-chantiers-mixte": [
    "/",
    "/domaines-activite",
    "/realisations",
    "/domaines-activite/eclairage-public",
    "/realisations/eclairage-public-rabat-sale-2024",
  ],
  "p1-hero-image": ["/"],
  "p1-realisations-same-domaine": [
    "/domaines-activite/eclairage-public",
    "/realisations/eclairage-public-rabat-sale-2024",
  ],
  p3: ["/", "/domaines-activite", "/realisations"],
  "p1-realisations-media": [
    "/realisations",
    "/realisations/cfo-cfa-casablanca-2024",
    "/realisations/postes-transformation-kenitra-2023",
  ],
  "p1-realisations-filter": [
    "/realisations",
    "/realisations?domaine=eclairage-public",
    "/realisations?domaine=installations-electriques",
    "/domaines-activite/eclairage-public",
  ],
}

export const BROWSER_SCENARIOS = Object.keys(BROWSER_MATRIX)

/** Resolve whether pixel baselines are enforced, updated or skipped. */
export function visualsMode() {
  if (process.env.BROWSER_SKIP_VISUALS === "1") return "skip"
  if (process.env.UPDATE_BROWSER_BASELINES === "1") {
    if (process.platform !== "linux" && process.env.BROWSER_ALLOW_NONLINUX_BASELINES !== "1") {
      throw new Error(
        "refusing to refresh Linux visual baselines on a non-Linux host; run `npm run test:browser:baselines` (pinned Playwright Linux image)"
      )
    }
    return "update"
  }
  if (process.platform === "linux") return "enforce"
  if (process.env.BROWSER_REQUIRE_VISUALS === "1") return "enforce"
  return "skip"
}

function sitemapPathsFromXml(xml) {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/gu)].map((match) => {
    const url = new URL(match[1].trim())
    return `${url.pathname}${url.search}`
  })
}

/**
 * Run every browser check for one scenario in one engine.
 * @returns {Promise<{ suite: Suite, skipped: Array<{name:string,reason:string}> }>}
 */
export async function runScenarioSuite({
  scenario,
  browserName,
  browser,
  baseUrl,
  artifactsDir,
  filter = [],
  mode = visualsMode(),
}) {
  const suite = new Suite({
    browserName,
    browser,
    scenario,
    baseUrl,
    artifactsDir,
    filter,
  })
  /** @type {Array<{name:string,reason:string}>} */
  const skipped = []
  const routes = BROWSER_MATRIX[scenario]

  for (const route of routes) {
    const routeMeta = (viewport) => ({
      route,
      viewport: `${viewport.width}x${viewport.height}`,
    })
    const desktopMeta = routeMeta(DESKTOP_VIEWPORT)
    const mobileMeta = routeMeta(MOBILE_VIEWPORT)

    await suite.case(
      "core-desktop",
      desktopMeta,
      { viewport: DESKTOP_VIEWPORT, trace: browserName === "chromium" },
      (session) =>
        desktopRouteCheck(suite, "core-desktop", session, route, {
          wheel: browserName === "chromium",
          interactions: true,
          hover: true,
          axe: true,
          contrast: true,
        })
    )

    await suite.case(
      "core-mobile",
      mobileMeta,
      {
        viewport: MOBILE_VIEWPORT,
        mobile: true,
        trace: browserName === "chromium",
      },
      (session) =>
        mobileRouteCheck(suite, session, route, browserName, {
          touch: true,
          noHoverStick: true,
          axe: true,
          contrast: true,
        })
    )

    await suite.each(
      "sweep",
      { route },
      SWEEP_WIDTHS.map((width) => ({
        key: `${width}`,
        label: `${width}px`,
        width,
      })),
      (item) => ({
        viewport: { width: item.width, height: 1000 },
        mobile: item.width < 768,
        trace: false,
      }),
      (session, item) => sweepRouteAtWidth(suite, session, route, item.width)
    )

    await suite.each(
      "resize-200",
      { route, rootFontSize: "32px" },
      RESIZE_WIDTHS.map((width) => ({
        key: `${width}`,
        label: `${width}px @32px`,
        width,
      })),
      (item) => ({
        viewport: { width: item.width, height: 1000 },
        mobile: item.width < 768,
        trace: false,
      }),
      (session, item) => resizeRouteAtWidth(suite, session, route, item.width)
    )
  }

  // WebKit 200 % subset: proves container units and the arrow clamp in Safari's
  // engine at the two most different layouts.
  if (browserName === "webkit" && scenario === "p1-chantiers-mixte") {
    for (const route of ["/", "/realisations"]) {
      await suite.each(
        "resize-200-webkit",
        { route, rootFontSize: "32px" },
        [1440, 1024, 768, 390, 320].map((width) => ({
          key: `${width}`,
          label: `${width}px @32px`,
          width,
        })),
        (item) => ({
          viewport: { width: item.width, height: 1000 },
          mobile: item.width < 768,
          trace: false,
        }),
        (session, item) => resizeRouteAtWidth(suite, session, route, item.width)
      )
    }
  }

  if (scenario === "p1-chantiers-mixte") {
    for (const [heroRoute, expectActions] of [
      ["/", 2],
      ["/domaines-activite/eclairage-public", 2],
    ]) {
      await suite.each(
        "hero-geometry",
        { route: heroRoute },
        HERO_VIEWPORTS.map((viewport) => ({
          key: `${viewport.width}x${viewport.height}`,
          label: `${viewport.width}x${viewport.height}`,
          viewport,
        })),
        (item) => ({
          viewport: item.viewport,
          mobile: item.viewport.width < 768,
          trace: false,
        }),
        (session, item) =>
          heroGeometryCheck(session, heroRoute, item.viewport, {
            expectImage: false,
            expectActions,
          })
      )
    }

    await suite.case(
      "isolation",
      { route: "/", viewport: "1440x1000" },
      { viewport: DESKTOP_VIEWPORT, trace: browserName === "chromium" },
      async (session) => {
        const findings = []
        const status = await session.goto("/")
        if (status !== 200) findings.push(`expected HTTP 200, got ${status}`)
        await multiCarouselIsolationCheck(session, findings)
        findings.push(...cleanlinessFindings(session))
        return findings
      }
    )

    for (const engine of ["chromium", "webkit"]) {
      if (browserName !== engine) continue
      await suite.case(
        "motion-reduced",
        { route: "/", viewport: "1440x1000" },
        {
          viewport: DESKTOP_VIEWPORT,
          reducedMotion: "reduce",
          trace: false,
        },
        async (session) => {
          const findings = []
          const status = await session.goto("/")
          if (status !== 200) findings.push(`expected HTTP 200, got ${status}`)
          await reducedMotionCheck(session, findings)
          findings.push(...cleanlinessFindings(session))
          return findings
        }
      )
    }

    await suite.case(
      "no-autoplay",
      { route: "/", viewport: "1440x1000" },
      { viewport: DESKTOP_VIEWPORT, trace: false },
      async (session) => {
        const findings = []
        const status = await session.goto("/")
        if (status !== 200) findings.push(`expected HTTP 200, got ${status}`)
        await noAutoplayCheck(session, findings)
        findings.push(...cleanlinessFindings(session))
        return findings
      }
    )
  }

  if (scenario === "p1-hero-image") {
    await suite.each(
      "hero-geometry",
      { route: "/" },
      HERO_VIEWPORTS.map((viewport) => ({
        key: `${viewport.width}x${viewport.height}`,
        label: `${viewport.width}x${viewport.height}`,
        viewport,
      })),
      (item) => ({
        viewport: item.viewport,
        mobile: item.viewport.width < 768,
        trace: false,
      }),
      (session, item) =>
        heroGeometryCheck(session, "/", item.viewport, {
          expectImage: true,
          expectActions: 2,
          checkPortraitStretch:
            item.viewport.width === 1440 && item.viewport.height === 900,
        })
    )
  }

  if (scenario === "p3") {
    await suite.each(
      "hero-geometry",
      { route: "/domaines-activite/eclairage-public" },
      HERO_VIEWPORTS.map((viewport) => ({
        key: `${viewport.width}x${viewport.height}`,
        label: `${viewport.width}x${viewport.height}`,
        viewport,
      })),
      (item) => ({
        viewport: item.viewport,
        mobile: item.viewport.width < 768,
        trace: false,
      }),
      (session, item) =>
        heroGeometryCheck(
          session,
          "/domaines-activite/eclairage-public",
          item.viewport,
          { expectImage: false, expectActions: 1 }
        )
    )
    await suite.each(
      "hero-resize-200",
      { route: "/domaines-activite/eclairage-public", rootFontSize: "32px" },
      [390, 1440].map((width) => ({
        key: `${width}`,
        label: `${width}px @32px`,
        width,
      })),
      (item) => ({
        viewport: { width: item.width, height: 1000 },
        mobile: item.width < 768,
        trace: false,
      }),
      (session, item) =>
        resizeRouteAtWidth(
          suite,
          session,
          "/domaines-activite/eclairage-public",
          item.width
        )
    )
  }

  if (scenario === "p1-realisations-media") {
    await suite.each(
      "media-states",
      {},
      routes.map((route) => ({
        key: route,
        label: route,
        route,
      })),
      () => ({ viewport: DESKTOP_VIEWPORT, trace: false }),
      (session, item) => mediaStateCheck(session, item.route)
    )
  }

  if (scenario === "p1-realisations-filter") {
    await suite.case(
      "filter-reset",
      { route: "/realisations", viewport: "1440x1000" },
      { viewport: DESKTOP_VIEWPORT, trace: browserName === "chromium" },
      async (session) => {
        const findings = []
        const status = await session.goto("/realisations")
        if (status !== 200) findings.push(`expected HTTP 200, got ${status}`)
        await filterResetCheck(session, findings)
        findings.push(...cleanlinessFindings(session))
        return findings
      }
    )
  }

  if (scenario === "p1") {
    for (const route of ["/", "/contact"]) {
      await suite.case(
        "presence-map-launch-desktop",
        { route, viewport: "1440x1000" },
        { viewport: DESKTOP_VIEWPORT, trace: browserName === "chromium" },
        (session) => presenceMapLaunchCheck(session, route, { mobile: false })
      )
      await suite.case(
        "presence-map-launch-mobile",
        { route, viewport: "390x844" },
        { viewport: MOBILE_VIEWPORT, mobile: true, trace: browserName === "chromium" },
        (session) => presenceMapLaunchCheck(session, route, { mobile: true })
      )
    }
  }

  if (scenario === "p1-presence-map-single-domain") {
    for (const route of ["/", "/contact"]) {
      await suite.case(
        "presence-map-single-domain-desktop",
        { route, viewport: "1440x1000" },
        { viewport: DESKTOP_VIEWPORT, trace: browserName === "chromium" },
        (session) => presenceMapSingleDomainCheck(session, route)
      )
      await suite.case(
        "presence-map-single-domain-mobile",
        { route, viewport: "390x844" },
        { viewport: MOBILE_VIEWPORT, mobile: true, trace: browserName === "chromium" },
        (session) => presenceMapSingleDomainCheck(session, route)
      )
    }
  }

  if (scenario === "p1-presence-map") {
    for (const route of ["/", "/contact"]) {
      await suite.case(
        "presence-map-desktop",
        { route, viewport: "1440x1000" },
        { viewport: DESKTOP_VIEWPORT, trace: browserName === "chromium" },
        (session) =>
          presenceMapMultiDomainCheck(session, route, {
            mobile: false,
            browserName,
          })
      )
      await suite.case(
        "presence-map-mobile",
        { route, viewport: "390x844" },
        { viewport: MOBILE_VIEWPORT, mobile: true, trace: browserName === "chromium" },
        (session) =>
          presenceMapMultiDomainCheck(session, route, {
            mobile: true,
            browserName,
          })
      )
      await suite.case(
        "presence-map-motion-reduced",
        { route, viewport: "1440x1000" },
        { viewport: DESKTOP_VIEWPORT, reducedMotion: "reduce", trace: false },
        (session) => presenceMapReducedMotionCheck(session, route)
      )
      await suite.each(
        "presence-map-resize-200",
        { route, rootFontSize: "32px" },
        [390, 1440].map((width) => ({
          key: `${width}`,
          label: `${width}px @32px`,
          width,
        })),
        (item) => ({
          viewport: { width: item.width, height: 1000 },
          mobile: item.width < 768,
          trace: false,
        }),
        (session, item) => presenceMapResize200Check(session, route, item.width)
      )
    }
  }

  if (scenario === "p3" && browserName === "chromium") {
    const response = await fetch(`${baseUrl}/sitemap.xml`)
    if (response.status !== 200) {
      await suite.direct(
        "site-crawl",
        { route: "/sitemap.xml" },
        async () => [`sitemap answered ${response.status}`]
      )
    } else {
      const paths = sitemapPathsFromXml(await response.text())
      for (const [label, viewport, mobile] of [
        ["1440x1000", DESKTOP_VIEWPORT, false],
        ["390x844", MOBILE_VIEWPORT, true],
      ]) {
        await suite.case(
          `site-crawl-${label}`,
          { route: "sitemap", viewport: label },
          { viewport, mobile, trace: false },
          (session) => crawlRoutes(suite, session, paths, label)
        )
      }
    }
  }

  // Visual baselines compare only inside the pinned Linux Chromium image.
  if (browserName === "chromium") {
    const snapshots = snapshotsFor(scenario)
    if (mode === "skip" && snapshots.length > 0) {
      for (const snapshot of snapshots) {
        skipped.push({
          name: snapshot.name,
          reason:
            "Linux-rendered baseline; run inside the pinned image (npm run test:browser:baselines) or set BROWSER_REQUIRE_VISUALS=1",
        })
      }
      if (filter.length === 0) {
        log(
          `SKIP ${snapshots.length} visual snapshot(s) for ${scenario}: baselines are Linux-rendered (use npm run test:browser:baselines or BROWSER_REQUIRE_VISUALS=1)`
        )
      }
    } else if (mode === "enforce" || mode === "update") {
      for (const snapshot of snapshots) {
        const mobile = snapshot.viewport.width < 768
        await suite.case(
          `visual:${snapshot.name}`,
          {
            route: snapshot.route,
            viewport: `${snapshot.viewport.width}x${snapshot.viewport.height}`,
          },
          {
            viewport: snapshot.viewport,
            mobile,
            reducedMotion: "reduce",
            trace: false,
          },
          async (session) => {
            const png = await captureSnapshot(session, snapshot)
            const comparison = await compareSnapshot(snapshot, png, {
              update: mode === "update",
            })
            const findings = []
            if (comparison.status === "fail" || comparison.status === "missing") {
              findings.push(comparison.message)
            }
            return { findings, details: comparison }
          }
        )
      }
    }
  }

  return { suite, skipped }
}
