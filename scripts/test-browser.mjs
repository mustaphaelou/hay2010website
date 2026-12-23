#!/usr/bin/env node
/**
 * The required browser gate for the card system (ADR-0013).
 *
 *   npm run test:browser
 *
 * Hermetic by construction: refuses to use an unknown server on its port,
 * removes `.next` and builds the production app once under the hostile,
 * Coolify-like build environment, starts its own `next start` per fixture
 * scenario with explicit runtime variables, drives Chromium and WebKit with
 * the installed playwright-core, blocks every non-local request and writes a
 * JSON report plus failure evidence under browser-artifacts/.
 *
 * Useful for local iteration only (never the gate):
 *   BROWSER_SKIP_BUILD=1 TEST_BROWSER_PORT=3140 BROWSER_SCENARIOS=p3 \
 *     BROWSER_ENGINES=chromium BROWSER_GREP=resize-200 npm run test:browser
 *
 * Update the Linux visual baselines (pinned Playwright image + Docker):
 *   npm run test:browser:baselines
 */
import fs from "node:fs"
import path from "node:path"
import { spawnSync } from "node:child_process"

import {
  DESKTOP_VIEWPORT,
  MOBILE_VIEWPORT,
  PROJECT_ROOT,
  RESIZE_WIDTHS,
  SWEEP_WIDTHS,
  buildProductionOnce,
  isPortServing,
  launchBrowsers,
  log,
  packageVersion,
  startServer,
} from "./browser/harness.mjs"
import {
  BROWSER_MATRIX,
  BROWSER_SCENARIOS,
  runScenarioSuite,
  visualsMode,
} from "./browser/run.mjs"

const port = process.env.TEST_BROWSER_PORT ?? "3140"
const hostname = "127.0.0.1"
const baseUrl = `http://${hostname}:${port}`
const artifactsDir = process.env.BROWSER_ARTIFACTS_DIR
  ? path.resolve(process.env.BROWSER_ARTIFACTS_DIR)
  : path.join(PROJECT_ROOT, "browser-artifacts")

function csv(name) {
  return (process.env[name] ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
}

function currentCommit() {
  // The pinned Playwright image has no git binary (the checkout arrives as
  // plain files), so CI passes the commit in GITHUB_SHA. Locally, ask git.
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA
  try {
    const result = spawnSync("git", ["rev-parse", "HEAD"], {
      cwd: PROJECT_ROOT,
      encoding: "utf8",
    })
    return result.status === 0 ? result.stdout.trim() : null
  } catch {
    return null
  }
}

const requestedScenarios = csv("BROWSER_SCENARIOS")
const scenarios =
  requestedScenarios.length > 0 ? requestedScenarios : BROWSER_SCENARIOS
for (const scenario of scenarios) {
  if (!BROWSER_MATRIX[scenario]) {
    console.error(
      `[browser-test] unknown browser scenario "${scenario}". Known: ${BROWSER_SCENARIOS.join(", ")}`
    )
    process.exit(1)
  }
}
const engines = csv("BROWSER_ENGINES").length > 0 ? csv("BROWSER_ENGINES") : ["chromium", "webkit"]
for (const engine of engines) {
  if (!["chromium", "webkit"].includes(engine)) {
    console.error(`[browser-test] unknown browser engine "${engine}"`)
    process.exit(1)
  }
}
const filter = csv("BROWSER_GREP")
const mode = visualsMode()
const skipBuild = process.env.BROWSER_SKIP_BUILD === "1"

async function main() {
  if (await isPortServing(baseUrl)) {
    console.error(
      `[browser-test] something is already serving ${baseUrl}; refusing to test against an unknown server. Stop it or set TEST_BROWSER_PORT.`
    )
    return 1
  }

  if (!skipBuild) {
    const status = buildProductionOnce()
    if (status !== 0) return status
  } else {
    log(
      "BROWSER_SKIP_BUILD=1 — reusing the existing .next build (fast iteration only, never the gate)"
    )
  }

  // Each run starts with fresh failure evidence.
  for (const sub of ["failures", "snapshots"]) {
    fs.rmSync(path.join(artifactsDir, sub), { recursive: true, force: true })
  }
  fs.mkdirSync(artifactsDir, { recursive: true })

  const browsers = await launchBrowsers(engines)
  /** @type {import("node:child_process").ChildProcess | null} */
  let activeServerChild = null
  let shuttingDown = false
  const shutdown = async (signal) => {
    if (shuttingDown) return
    shuttingDown = true
    log(`received ${signal}; stopping the server and browsers`)
    if (activeServerChild && activeServerChild.exitCode === null) {
      activeServerChild.kill("SIGTERM")
      setTimeout(() => activeServerChild?.kill("SIGKILL"), 2_000).unref()
    }
    for (const browser of browsers.values()) {
      await browser.close().catch(() => undefined)
    }
    process.exit(signal === "SIGINT" ? 130 : 143)
  }
  process.once("SIGINT", () => void shutdown("SIGINT"))
  process.once("SIGTERM", () => void shutdown("SIGTERM"))

  const report = {
    meta: {
      gate: "browser",
      generatedAt: new Date().toISOString(),
      commit: currentCommit(),
      node: process.version,
      platform: process.platform,
      arch: process.arch,
      playwrightCore: packageVersion("playwright-core"),
      axeCore: packageVersion("axe-core"),
      next: packageVersion("next"),
      engines: Object.fromEntries(
        [...browsers].map(([name, browser]) => [name, browser.version()])
      ),
      baseUrl,
      scenarios,
      enginesRequested: engines,
      filter,
      visualsMode: mode,
      widths: { sweep: SWEEP_WIDTHS, resize: RESIZE_WIDTHS },
      viewports: { desktop: DESKTOP_VIEWPORT, mobile: MOBILE_VIEWPORT },
      buildSkipped: skipBuild,
    },
    checks: [],
    skipped: [],
  }

  try {
    for (const scenario of scenarios) {
      log(`scenario "${scenario}" — starting the production server`)
      const running = await startServer({ port, scenario })
      activeServerChild = running.child
      try {
        for (const [browserName, browser] of browsers) {
          log(`scenario "${scenario}" — ${browserName}`)
          const { suite, skipped } = await runScenarioSuite({
            scenario,
            browserName,
            browser,
            baseUrl,
            artifactsDir,
            filter,
            mode,
          })
          report.checks.push(...suite.checks)
          report.skipped.push(...skipped)
        }
      } catch (error) {
        report.checks.push({
          id: "scenario-orchestration",
          scenario,
          status: "fail",
          findings: [String(error?.stack ?? error)],
        })
        console.error(error)
      } finally {
        await running.stop()
        activeServerChild = null
      }
    }
  } finally {
    for (const browser of browsers.values()) {
      await browser.close().catch(() => undefined)
    }
  }

  const passed = report.checks.filter((check) => check.status === "pass").length
  const failed = report.checks.filter((check) => check.status !== "pass")
  report.summary = {
    checks: report.checks.length,
    passed,
    failed: failed.length,
    skippedSnapshots: report.skipped.length,
    pagesChecked: new Set(
      report.checks
        .filter((check) => check.route)
        .map((check) => `${check.scenario}:${check.browser}:${check.route}`)
    ).size,
  }
  fs.writeFileSync(
    path.join(artifactsDir, "report.json"),
    `${JSON.stringify(report, null, 2)}\n`
  )

  log(
    `${passed}/${report.checks.length} checks passed, ${failed.length} failed, ${report.skipped.length} skipped snapshot(s)`
  )
  if (failed.length > 0) {
    for (const check of failed) {
      console.error(
        `[browser-test] FAIL ${check.browser ?? ""} ${check.scenario ?? ""} ${check.id} ${check.route ?? ""}`
      )
    }
    log(`failure evidence and report: ${path.relative(PROJECT_ROOT, artifactsDir)}/`)
    return 1
  }
  log(`report: ${path.relative(PROJECT_ROOT, artifactsDir)}/report.json`)
  return 0
}

main()
  .then((status) => {
    process.exitCode = status
  })
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
