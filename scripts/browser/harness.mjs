/**
 * Hermetic browser-gate infrastructure.
 *
 * The browser suite is a second required gate beside the browser-free HTTP
 * suite (docs/build/verification.md, ADR-0013). Like `scripts/test-http.mjs`
 * it builds the production app once under the hostile Coolify-like build
 * environment, refuses an unknown server on its port, and starts its own
 * `next start` per fixture scenario with an explicit runtime environment.
 * It never touches `next dev`.
 */
import { spawn, spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"

import { chromium, webkit } from "playwright-core"

import {
  HOSTILE_BUILD_OVERRIDES,
  runtimeEnv,
} from "../lib/hermetic-runtime-env.mjs"

const require = createRequire(import.meta.url)

/** Repository root of this worktree. */
export const PROJECT_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  ".."
)

export const NEXT_BIN = path.join(
  PROJECT_ROOT,
  "node_modules",
  "next",
  "dist",
  "bin",
  "next"
)

export const HOSTNAME = "127.0.0.1"
export const READINESS_TIMEOUT_MS = 60_000
export const SERVER_STOP_TIMEOUT_MS = 5_000

/** The two fixed check viewports (CSS pixels, DPR 1). */
export const DESKTOP_VIEWPORT = { width: 1440, height: 1000 }
export const MOBILE_VIEWPORT = { width: 390, height: 844 }

/** Viewports that exercise the compact fluid `--spacing-hero` clamp. */
export const HERO_VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
  { width: 1440, height: 1400 },
]

/** The 100 % width sweep of the card surface. */
export const SWEEP_WIDTHS = [320, 360, 390, 768, 1024, 1280, 1440]

/**
 * 200 % text resize: root font-size 32 px at every viewport that crosses a
 * card breakpoint (40 / 48 / 64 / 75 rem = 640 / 768 / 1024 / 1200 px).
 */
export const RESIZE_WIDTHS = [320, 390, 640, 768, 1024, 1200, 1440]

export const MEDIA_FIXTURE_DIR = path.join(
  PROJECT_ROOT,
  "tests",
  "browser",
  "fixtures"
)

/**
 * Test-only media interception for `p1-realisations-media`. The fixture
 * corpus deliberately points the cleared cover at `/media/...` URLs that do
 * not exist as public files (no licensed photograph exists at launch). The
 * browser harness serves a clearly labelled neutral test SVG under those URLs
 * so the DOM, layout and network assertions run without a 404. The pending
 * rights record is never mapped: a request for it is a real failure.
 */
export const MEDIA_FIXTURES = {
  "/media/chantier-cfo-cfa-test.jpg": {
    path: path.join(MEDIA_FIXTURE_DIR, "cleared-cover-test.svg"),
    contentType: "image/svg+xml",
  },
  "/media/chantier-cfo-cfa-tableaux-test.jpg": {
    path: path.join(MEDIA_FIXTURE_DIR, "cleared-gallery-test.svg"),
    contentType: "image/svg+xml",
  },
  "/media/hero-documentaire-test.jpg": {
    path: path.join(MEDIA_FIXTURE_DIR, "hero-documentaire-test.svg"),
    contentType: "image/svg+xml",
  },
  // Cleared media for `p1-presence-map` (Spec #224 / #232). Pending-rights
  // URLs (`map-ave-m6-pending.jpg`, `map-kenitra-pending.jpg`) are NEVER
  // mapped: requesting or rendering them is a real failure.
  "/media/map-ave-m6-cleared.jpg": {
    path: path.join(MEDIA_FIXTURE_DIR, "cleared-cover-test.svg"),
    contentType: "image/svg+xml",
  },
  "/media/map-rabat-cover-cleared.jpg": {
    path: path.join(MEDIA_FIXTURE_DIR, "cleared-cover-test.svg"),
    contentType: "image/svg+xml",
  },
  "/media/map-rabat-gallery-cleared.jpg": {
    path: path.join(MEDIA_FIXTURE_DIR, "cleared-gallery-test.svg"),
    contentType: "image/svg+xml",
  },
  "/media/map-casa-cover-cleared.jpg": {
    path: path.join(MEDIA_FIXTURE_DIR, "cleared-cover-test.svg"),
    contentType: "image/svg+xml",
  },
  "/media/map-casa-gallery-cleared.jpg": {
    path: path.join(MEDIA_FIXTURE_DIR, "cleared-gallery-test.svg"),
    contentType: "image/svg+xml",
  },
}

/** @param {string} message */
export function log(message) {
  console.log(`[browser-test] ${message}`)
}

/** @param {number} ms */
export function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Installed package version for the report metadata. */
export function packageVersion(name) {
  return require(`${name}/package.json`).version
}

/** Is something already answering on the base URL? */
export async function isPortServing(baseUrl) {
  try {
    await fetch(`${baseUrl}/`, { signal: AbortSignal.timeout(1_500) })
    return true
  } catch {
    return false
  }
}

/**
 * Build the production app once, from a clean `.next`, with every runtime
 * value hostile or blank — the same build the HTTP gate proves.
 * @returns {number} exit status
 */
export function buildProductionOnce() {
  log(
    "building the production app once (hermetic build: CONTENT_SOURCE=cms, no database)"
  )
  fs.rmSync(path.join(PROJECT_ROOT, ".next"), { recursive: true, force: true })
  const result = spawnSync(process.execPath, [NEXT_BIN, "build"], {
    cwd: PROJECT_ROOT,
    stdio: "inherit",
    env: runtimeEnv(HOSTILE_BUILD_OVERRIDES),
  })
  if (result.error) throw result.error
  return result.status ?? 1
}

/**
 * Start `next start` from the single build for one fixture scenario.
 * @param {{ port: string, scenario: string }} options
 */
export async function startServer({ port, scenario }) {
  const baseUrl = `http://${HOSTNAME}:${port}`
  const env = runtimeEnv({
    CONTENT_SOURCE: "fixture",
    CONTENT_SCENARIO: scenario,
  })
  log(`starting production server on ${baseUrl} (CONTENT_SCENARIO=${scenario})`)
  /** @type {string} */
  let stderr = ""
  const child = spawn(
    process.execPath,
    [NEXT_BIN, "start", "-p", port, "-H", HOSTNAME],
    {
      cwd: PROJECT_ROOT,
      stdio: ["ignore", "ignore", "pipe"],
      env,
    }
  )
  child.stderr?.setEncoding("utf8")
  child.stderr?.on("data", (chunk) => {
    stderr = (stderr + chunk).slice(-20_000)
  })

  /** Stop the server, escalating to SIGKILL; idempotent. */
  async function stop() {
    if (child.exitCode !== null || child.signalCode !== null) return
    child.kill("SIGTERM")
    const exited = await Promise.race([
      new Promise((resolve) => child.once("exit", () => resolve(true))),
      delay(SERVER_STOP_TIMEOUT_MS).then(() => false),
    ])
    if (!exited && child.exitCode === null && child.signalCode === null) {
      child.kill("SIGKILL")
      await new Promise((resolve) => child.once("exit", resolve))
    }
  }

  const deadline = Date.now() + READINESS_TIMEOUT_MS
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(
        `the production server exited before answering (code ${child.exitCode})\n${stderr}`
      )
    }
    try {
      const response = await fetch(`${baseUrl}/`, {
        signal: AbortSignal.timeout(2_000),
      })
      if (response.status > 0) return { child, stop, stderr: () => stderr }
    } catch {
      // Not listening yet.
    }
    await delay(200)
  }
  await stop()
  throw new Error(
    `the production server did not answer within ${READINESS_TIMEOUT_MS}ms\n${stderr}`
  )
}

/**
 * Launch the requested browser engines once. In the pinned Playwright Linux
 * container the process runs as root, where Chromium needs --no-sandbox.
 * @param {readonly string[]} engineNames
 */
export async function launchBrowsers(engineNames) {
  const launched = new Map()
  for (const name of engineNames) {
    if (!["chromium", "webkit"].includes(name)) {
      throw new Error(`unknown browser engine "${name}"`)
    }
    const type = name === "chromium" ? chromium : webkit
    const browser = await type.launch({
      headless: true,
      ...(name === "chromium" && process.getuid?.() === 0
        ? { args: ["--no-sandbox"] }
        : {}),
    })
    launched.set(name, browser)
  }
  return launched
}

/** Navigate and wait for the page to settle (fonts, hydration, two frames). */
export async function goto(page, url) {
  const response = await page.goto(url, {
    waitUntil: "networkidle",
    timeout: 60_000,
  })
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))
    )
  })
  return response?.status() ?? 0
}

/** Filesystem-safe key for one check or snapshot. */
export function safeKey(label) {
  return label.replace(/[^A-Za-z0-9_.-]+/gu, "--").slice(0, 180)
}

/** Write UTF-8 or binary content, creating parent directories. */
export function writeArtifact(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, data)
}
