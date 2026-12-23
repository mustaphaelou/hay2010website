/**
 * The browser suite's session manager and check recorder.
 *
 * One check = one labelled finding list in the JSON report. A check runs in
 * its own browser context so cookies, scroll position, emulation and DOM state
 * can never leak between checks. In every context all non-local requests are
 * aborted and recorded: the public site must be self-hosted. A failing check
 * saves a screenshot, the page HTML, the network log, its axe result and (for
 * checks that opt into tracing) the Playwright trace under browser-artifacts/.
 */
import fs from "node:fs"
import path from "node:path"

import {
  DESKTOP_VIEWPORT,
  MEDIA_FIXTURES,
  delay,
  goto,
  safeKey,
  writeArtifact,
} from "./harness.mjs"

/**
 * @typedef {import("playwright-core").Browser} Browser
 * @typedef {import("playwright-core").BrowserContext} BrowserContext
 * @typedef {import("playwright-core").Page} Page
 */

export class Suite {
  /**
   * @param {{
   *   browserName: string,
   *   browser: Browser,
   *   scenario: string,
   *   baseUrl: string,
   *   artifactsDir: string,
   *   filter?: string[],
   * }} options
   */
  constructor({
    browserName,
    browser,
    scenario,
    baseUrl,
    artifactsDir,
    filter = [],
  }) {
    this.browserName = browserName
    this.browser = browser
    this.scenario = scenario
    this.baseUrl = baseUrl
    this.artifactsDir = artifactsDir
    this.filter = filter
    this.checks = []
    this.snapshots = []
    this.scenarioMeta = []
  }

  shouldRun(id) {
    if (this.filter.length === 0) return true
    return this.filter.some((part) => id.includes(part))
  }

  record(id, meta, findings, details = undefined) {
    if (!this.shouldRun(id)) return
    const entry = {
      id,
      scenario: this.scenario,
      browser: this.browserName,
      status: findings.length === 0 ? "pass" : "fail",
      ...meta,
      ...(details ? { details } : {}),
      findings,
    }
    this.checks.push(entry)
    const route = meta.route ? ` ${meta.route}` : ""
    const viewport = meta.viewport ? ` @${meta.viewport}` : ""
    console.log(
      `[cards-gate] ${entry.status === "pass" ? "PASS" : "FAIL"} ${this.browserName} ${this.scenario} ${id}${route}${viewport}`
    )
    for (const finding of findings) {
      console.log(`[cards-gate]   - ${finding}`)
    }
  }

  /** A check that needs no browser session (e.g. baseline bookkeeping). */
  async direct(id, meta, fn) {
    if (!this.shouldRun(id)) return []
    let findings = []
    try {
      findings = (await fn()) ?? []
    } catch (error) {
      findings = [`threw: ${formatError(error)}`]
    }
    this.record(id, meta, findings)
    return findings
  }

  /** Open a browser session for one check. */
  async openSession(options = {}) {
    const context = await this.browser.newContext({
      viewport: options.viewport ?? DESKTOP_VIEWPORT,
      isMobile: Boolean(options.mobile),
      hasTouch: Boolean(options.mobile) || options.hasTouch === true,
      deviceScaleFactor: 1,
      locale: "fr-FR",
      timezoneId: "Africa/Casablanca",
      colorScheme: "light",
      reducedMotion: options.reducedMotion ?? "no-preference",
      serviceWorkers: "block",
    })
    const baseOrigin = new URL(this.baseUrl).origin
    /** @type {string[]} */
    const net = {
      requests: [],
      external: [],
      fixtureServes: [],
      requestFailed: [],
      badResponses: [],
      consoleErrors: [],
      pageErrors: [],
      cspReportOnly: [],
    }
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url())
      if (url.protocol === "data:" || url.protocol === "blob:") {
        return route.continue()
      }
      net.requests.push(url.href)
      if (url.origin !== baseOrigin) {
        net.external.push(url.href)
        return route.abort("blockedbyclient")
      }
      const fixture = MEDIA_FIXTURES[url.pathname]
      if (fixture) {
        net.fixtureServes.push(url.pathname)
        return route.fulfill({
          status: 200,
          contentType: fixture.contentType,
          body: fs.readFileSync(fixture.path),
        })
      }
      return route.continue()
    })

    const tracing = options.trace !== false
    if (tracing) {
      await context.tracing.start({
        screenshots: true,
        snapshots: true,
        sources: false,
      })
    }
    if (options.clockTime) {
      await context.addInitScript(() => {
        // Nothing: Playwright's clock is installed per page below.
      })
    }
    const page = await context.newPage()
    page.on("console", (message) => {
      if (message.type() === "error") {
        const text = message.text()
        // WebKit reports violations of the site's report-only CSP header as
        // console errors. They are pre-existing, site-wide and non-blocking;
        // keep them counted for the report instead of treating them as a card
        // regression (the HTTP gate owns the CSP header contract).
        if (
          text.includes("[Report Only]") ||
          text.startsWith("The Content Security Policy '")
        ) {
          net.cspReportOnly.push(text.slice(0, 300))
        } else {
          net.consoleErrors.push(text.slice(0, 300))
        }
      }
    })
    page.on("pageerror", (error) => {
      net.pageErrors.push(String(error.message ?? error).slice(0, 500))
    })
    page.on("requestfailed", (request) => {
      const url = request.url()
      if (url.startsWith("data:") || url.startsWith("blob:")) return
      let sameOrigin = false
      try {
        sameOrigin = new URL(url).origin === baseOrigin
      } catch {
        sameOrigin = true
      }
      if (!sameOrigin) return
      net.requestFailed.push(
        `${request.method()} ${url} — ${request.failure()?.errorText ?? "failed"}`
      )
    })
    page.on("response", (response) => {
      if (response.status() >= 400) {
        net.badResponses.push(
          `${response.status()} ${response.request().method()} ${response.url()}`
        )
      }
    })
    if (options.clockTime) {
      await page.clock.install({ time: new Date(options.clockTime) })
    }
    return {
      context,
      page,
      net,
      tracing,
      axeResult: null,
      goto: (routePath) => goto(page, `${this.baseUrl}${routePath}`),
      setTimeout: (ms) => page.waitForTimeout(ms),
    }
  }

  async closeSession(session, tracePath = undefined) {
    try {
      if (session.tracing) {
        await session.context.tracing.stop(
          tracePath ? { path: tracePath } : undefined
        )
      }
    } catch {
      // Tracing must never mask the original failure.
    }
    try {
      await session.context.close()
    } catch {
      // Context may already be gone after a browser crash.
    }
  }

  async saveEvidence(session, sanitized, summary = undefined) {
    const dir = path.join(this.artifactsDir, "failures")
    const written = []
    const write = (suffix, data) => {
      const file = path.join(dir, `${sanitized}${suffix}`)
      writeArtifact(file, data)
      written.push(file)
    }
    try {
      const png = await session.page.screenshot({
        fullPage: true,
        animations: "disabled",
        caret: "hide",
        timeout: 20_000,
      })
      write(".png", png)
    } catch {
      // The page may be closed.
    }
    try {
      write(".html", await session.page.content())
    } catch {
      // The page may be closed.
    }
    write(".network.json", JSON.stringify(session.net, null, 2))
    if (session.axeResult) {
      write(".axe.json", JSON.stringify(session.axeResult, null, 2))
    }
    if (summary) {
      write(
        ".details.json",
        JSON.stringify({ scenario: this.scenario, browser: this.browserName, ...summary }, null, 2)
      )
    }
    return written
  }

  /**
   * One check in one fresh session. `body(session)` returns an array of
   * findings (empty = pass) and may call `session.goto(route)`.
   */
  async case(id, meta, sessionOptions, body) {
    if (!this.shouldRun(id)) return []
    const sanitized = safeKey(`${this.browserName}-${this.scenario}-${id}`)
    let session
    let findings = []
    let result = undefined
    try {
      session = await this.openSession(sessionOptions)
      result = await body(session)
      if (Array.isArray(result)) findings = result
      else if (typeof result === "string") findings = [result]
      else if (result && Array.isArray(result.findings)) {
        findings = result.findings
      }
    } catch (error) {
      findings = [`threw: ${formatError(error)}`]
    }
    if (session) {
      if (findings.length > 0) {
        await this.saveEvidence(
          session,
          sanitized,
          result && !Array.isArray(result) ? { id, ...meta } : { id, ...meta }
        )
      }
      await this.closeSession(
        session,
        findings.length > 0 && session.tracing
          ? path.join(this.artifactsDir, "failures", `${sanitized}.trace.zip`)
          : undefined
      )
    }
    let details =
      result && !Array.isArray(result) && result.details
        ? result.details
        : undefined
    if (session && session.net.cspReportOnly.length > 0) {
      details = {
        ...(details ?? {}),
        cspReportOnlyConsoleMessages: session.net.cspReportOnly.length,
      }
    }
    this.record(id, meta, findings, details)
    return findings
  }

  /**
   * One labelled check over many short sessions (width sweep, 200 % resize,
   * crawl). Each item opens its own context; findings are prefixed with the
   * item label; failing items each save their own evidence.
   */
  async each(id, meta, items, optionsFor, body) {
    if (!this.shouldRun(id)) return []
    const allFindings = []
    const details = []
    for (const item of items) {
      const sessionOptions = {
        trace: false,
        ...(optionsFor ? optionsFor(item) : {}),
      }
      const sanitized = safeKey(
        `${this.browserName}-${this.scenario}-${id}-${item.key}`
      )
      let session
      let itemFindings = []
      let itemDetails = undefined
      try {
        session = await this.openSession(sessionOptions)
        const result = await body(session, item)
        if (Array.isArray(result)) itemFindings = result
        else if (result && Array.isArray(result.findings)) {
          itemFindings = result.findings
          itemDetails = result.details
        }
        if (itemDetails) details.push({ [item.label]: itemDetails })
      } catch (error) {
        itemFindings = [`threw: ${formatError(error)}`]
      }
      if (session) {
        if (itemFindings.length > 0) {
          await this.saveEvidence(session, sanitized, {
            id,
            ...meta,
            item: item.label,
          })
        }
        await this.closeSession(session)
      }
      for (const finding of itemFindings) {
        allFindings.push(`[${item.label}] ${finding}`)
      }
    }
    this.record(id, meta, allFindings, details.length > 0 ? details : undefined)
    return allFindings
  }
}

export function formatError(error) {
  if (error && typeof error === "object" && "stack" in error) {
    return String(error.stack).split("\n").slice(0, 8).join("\n    ")
  }
  return String(error)
}

/** Network, console and response failures collected by a session. */
export function cleanlinessFindings(session) {
  const { net } = session
  const findings = []
  const list = (items, limit = 4) =>
    items
      .slice(0, limit)
      .map((item) => item.trim().slice(0, 240))
      .join(" | ") + (items.length > limit ? ` … (+${items.length - limit})` : "")
  if (net.pageErrors.length > 0) {
    findings.push(`page errors: ${list(net.pageErrors)}`)
  }
  if (net.consoleErrors.length > 0) {
    findings.push(`console errors: ${list(net.consoleErrors)}`)
  }
  if (net.requestFailed.length > 0) {
    findings.push(`failed requests: ${list(net.requestFailed)}`)
  }
  if (net.badResponses.length > 0) {
    findings.push(`HTTP ≥ 400 responses: ${list(net.badResponses)}`)
  }
  if (net.external.length > 0) {
    findings.push(
      `external requests blocked (the site must be self-hosted): ${list(net.external)}`
    )
  }
  return findings
}

/** Wait until a carousel dot reports aria-current="true". */
export async function waitForActiveDot(carousel, index, timeoutMs = 4_000) {
  const deadline = Date.now() + timeoutMs
  const dot = carousel.locator('[data-slot="card-carousel-dot"]').nth(index)
  while (Date.now() < deadline) {
    if ((await dot.getAttribute("aria-current")) === "true") return true
    await delay(40)
  }
  return false
}

/** Wait until a button is disabled (boundary reached). */
export async function waitForDisabled(locator, timeoutMs = 3_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await locator.isDisabled()) return true
    await delay(40)
  }
  return false
}

export { goto }
