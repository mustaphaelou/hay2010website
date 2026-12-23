#!/usr/bin/env node
/**
 * One command that verifies the site the way a visitor or a crawler sees it.
 *
 *   1. builds the production app ONCE under a hostile, Coolify-like build
 *      environment (`CONTENT_SOURCE=cms` with blank `DATABASE_URL`,
 *      `PAYLOAD_SECRET` and `NEXT_PUBLIC_SERVER_URL`). The build must succeed
 *      with no database: every public route is request-time (#80), so `next
 *      build` never reads a content provider, a database or the site origin.
 *      A regression that reintroduces build-time coupling fails here;
 *   2. for each fixture scenario module (`content/fixtures/scenarios/`), starts that
 *      same build on TEST_HTTP_PORT with `CONTENT_SCENARIO=<scenario>` and runs
 *      the single HTTP suite (`vitest run`) with
 *      `TEST_HTTP_SCENARIO=<scenario>`;
 *   3. boots that same build under two distinct runtime
 *      `NEXT_PUBLIC_SERVER_URL` values and asserts the canonical link,
 *      `sitemap.xml` and `robots.txt` follow the runtime origin without a
 *      rebuild;
 *   4. boots it once with `CONTENT_SOURCE=cms` and no database, asserting the
 *      health probe fails closed instead of silently serving fixture content;
 *   5. stops at the first failure and exits with its status.
 *
 * One build, many runtime environments: that is what proves the artifact is
 * content- and origin-agnostic, instead of rebuilding six times and baking the
 * answer into the test. With SKIP_BUILD=1 the existing `.next` is reused and one
 * scenario runs (`TEST_HTTP_SCENARIO`, default p1) — fast iteration only, never
 * the gate.
 *
 * The Vitest suite owns the page assertions; this orchestrator owns the build,
 * the servers and the runtime environments. The origin-switching phase lives
 * here on purpose: proving one build serves two origins needs two server boots
 * with different environments, which a single-server Vitest run cannot express
 * (see docs/build/verification.md and docs/build/content-seam.md).
 */
import { spawn, spawnSync } from "node:child_process"
import { once } from "node:events"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
)
const port = process.env.TEST_HTTP_PORT ?? "3100"
const hostname = "127.0.0.1"
const baseUrl = `http://${hostname}:${port}`
const nextBin = path.join(
  projectRoot,
  "node_modules",
  "next",
  "dist",
  "bin",
  "next"
)
const vitestBin = path.join(projectRoot, "node_modules", "vitest", "vitest.mjs")

/**
 * The canonical origin the HTTP expectations are written against
 * (`tests/http/helpers.ts` SITEMAP_ORIGIN).
 */
const FIXTURE_ORIGIN = "https://hay2010.ma"

/**
 * Fixture scenarios to run. Each name is a file in
 * `content/fixtures/scenarios/<name>.ts`; the suite's expectations live in
 * `tests/http/scenarios.ts`.
 */
const SCENARIOS = [
  "p1",
  "p2",
  "p3",
  "p1-gates-closed",
  // F-113-granted simulation: the careers mailbox live and openings published.
  "p1-recrutement",
  // #23 hero image path: the launch state plus one cleared documentary image.
  "p1-hero-image",
  // #157 homepage state B: three sample Réalisations published, no image.
  "p1-portfolio",
  // #158 Réalisations states: one Domaine only, two records in one Domaine,
  // and a two-Domaine corpus with cleared + pending media.
  "p1-realisations-one",
  "p1-realisations-same-domaine",
  "p1-realisations-media",
  // #162 Chantiers en cours: one ongoing only (state A, no tabs) and one
  // completed plus three ongoing (state B, newest-first band capped at two).
  "p1-chantiers-en-cours",
  "p1-chantiers-mixte",
]

/**
 * Every variable the running app reads (plus the standalone build switch).
 * The harness owns the whole environment it gives a build or a server, so a
 * developer's shell can never turn the merge gate into a different test.
 */
const RUNTIME_ENV_KEYS = [
  "CONTENT_SOURCE",
  "CONTENT_SCENARIO",
  "DATABASE_URL",
  "PAYLOAD_SECRET",
  "BETTER_AUTH_SECRET",
  "CLIENT_PORTAL_SOURCE",
  "CLIENT_AUTH_SECRET",
  "ODOO_URL",
  "ODOO_DATABASE",
  "ODOO_API_KEY",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "LINKEDIN_CLIENT_ID",
  "LINKEDIN_CLIENT_SECRET",
  "FACEBOOK_CLIENT_ID",
  "FACEBOOK_CLIENT_SECRET",
  "NEXT_PUBLIC_SERVER_URL",
  "SITE_ENV",
  "FORMS_ENABLED",
  "APP_VERSION",
  "S3_BUCKET",
  "S3_ENDPOINT",
  "S3_REGION",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
  "S3_PUBLIC_URL",
  "HSTS_MAX_AGE",
  "HSTS_INCLUDE_SUBDOMAINS",
  "NEXT_PHASE",
  "NEXT_STANDALONE",
]

const READINESS_TIMEOUT_MS = 60_000
const SERVER_STOP_TIMEOUT_MS = 5_000
/** Keep the last chunk of server stderr to explain a startup failure. */
const STDERR_KEEP = 20_000

/**
 * Baseline security header contract (#107, spec #104). Literals from the
 * specification: the served values are the contract, not this harness's
 * imports from the implementation.
 */
const DOCUMENT_SECURITY_HEADERS = [
  ["x-content-type-options", "nosniff"],
  ["referrer-policy", "strict-origin-when-cross-origin"],
  ["permissions-policy", "camera=(), microphone=(), geolocation=()"],
  ["cross-origin-opener-policy", "same-origin"],
  ["content-security-policy", "frame-ancestors 'none'"],
  ["strict-transport-security", "max-age=300"],
]

/** The subset `next.config.ts` applies to assets the proxy matcher skips. */
const STATIC_ASSET_SECURITY_HEADERS = DOCUMENT_SECURITY_HEADERS.filter(
  ([key]) => key !== "permissions-policy" && key !== "content-security-policy"
)

/** The report-only nonce (#108): base64 with at least 128 bits of material. */
const NONCE_PATTERN = /'nonce-([A-Za-z0-9+/]{32,}={0,2})'/

/**
 * Explicit values for every runtime variable. This matters beyond tidiness:
 * `next start` loads the developer's `.env`, and a variable that is *defined*
 * (even as an empty string) is not overwritten by that file. The harness — not
 * the shell or a local `.env` — decides what the merge gate tests.
 */
const RUNTIME_DEFAULTS = {
  CONTENT_SOURCE: "fixture",
  CONTENT_SCENARIO: "p1",
  DATABASE_URL: "",
  PAYLOAD_SECRET: "",
  BETTER_AUTH_SECRET: "",
  CLIENT_PORTAL_SOURCE: "disabled",
  CLIENT_AUTH_SECRET: "",
  ODOO_URL: "",
  ODOO_DATABASE: "",
  ODOO_API_KEY: "",
  GOOGLE_CLIENT_ID: "",
  GOOGLE_CLIENT_SECRET: "",
  LINKEDIN_CLIENT_ID: "",
  LINKEDIN_CLIENT_SECRET: "",
  FACEBOOK_CLIENT_ID: "",
  FACEBOOK_CLIENT_SECRET: "",
  NEXT_PUBLIC_SERVER_URL: FIXTURE_ORIGIN,
  SITE_ENV: "production",
  FORMS_ENABLED: "false",
  APP_VERSION: "",
  S3_BUCKET: "",
  S3_ENDPOINT: "",
  S3_REGION: "",
  S3_ACCESS_KEY_ID: "",
  S3_SECRET_ACCESS_KEY: "",
  S3_PUBLIC_URL: "",
  HSTS_MAX_AGE: "300",
  HSTS_INCLUDE_SUBDOMAINS: "false",
}

/** @param {string} message */
function log(message) {
  console.log(`\n[http-test] ${message}`)
}

/** @param {number} ms */
function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * The environment of one build or one server: the developer's PATH etc. with
 * every runtime variable defined by the harness, then the explicit overrides.
 * @param {Record<string, string>} overrides
 */
function runtimeEnv(overrides) {
  const env = { ...process.env, NODE_ENV: "production" }
  for (const key of RUNTIME_ENV_KEYS) delete env[key]
  return { ...env, ...RUNTIME_DEFAULTS, ...overrides }
}

/**
 * Run a child process to completion and return its exit status.
 * @param {string[]} args
 * @param {import("node:child_process").SpawnSyncOptionsWithStringEncoding} [options]
 */
function run(args, options = {}) {
  const result = spawnSync(process.execPath, args, {
    cwd: projectRoot,
    stdio: "inherit",
    ...options,
  })
  if (result.error) throw result.error
  return result.status ?? 1
}

/** Is something already answering on the test port? */
async function isPortServing() {
  try {
    await fetch(`${baseUrl}/`, { signal: AbortSignal.timeout(1_500) })
    return true
  } catch {
    return false
  }
}

/**
 * Wait until the production server answers any HTTP response.
 * @param {import("node:child_process").ChildProcess} server
 */
async function waitForServer(server) {
  const deadline = Date.now() + READINESS_TIMEOUT_MS
  while (Date.now() < deadline) {
    if (server.exitCode !== null || server.signalCode !== null) {
      throw new Error(
        `the production server exited before answering (code ${server.exitCode})`
      )
    }
    try {
      const response = await fetch(`${baseUrl}/`, {
        signal: AbortSignal.timeout(2_000),
      })
      if (response.status > 0) return
    } catch {
      // Not listening yet.
    }
    await delay(250)
  }
  throw new Error(
    `the production server did not answer within ${READINESS_TIMEOUT_MS}ms`
  )
}

/**
 * Stop the production server, escalating to SIGKILL if it ignores SIGTERM.
 * @param {import("node:child_process").ChildProcess} server
 */
async function stopServer(server) {
  if (server.exitCode !== null || server.signalCode !== null) return
  server.kill("SIGTERM")
  const stopped = await Promise.race([
    once(server, "exit").then(() => true),
    delay(SERVER_STOP_TIMEOUT_MS).then(() => false),
  ])
  if (!stopped && server.exitCode === null && server.signalCode === null) {
    server.kill("SIGKILL")
    await once(server, "exit").catch(() => {})
  }
}

/**
 * Start the production server from the single build for one fixture scenario,
 * with optional extra runtime variables (the origin-switching check uses this).
 * @param {string} scenario
 * @param {Record<string, string>} [extraEnv]
 */
async function startServer(scenario, extraEnv = {}) {
  const env = runtimeEnv({
    CONTENT_SOURCE: "fixture",
    CONTENT_SCENARIO: scenario,
    ...extraEnv,
  })
  log(
    `starting the production server on ${baseUrl} (CONTENT_SCENARIO=${scenario})`
  )
  let stderr = ""
  const server = spawn(
    process.execPath,
    [nextBin, "start", "-p", port, "-H", hostname],
    {
      cwd: projectRoot,
      stdio: ["ignore", "ignore", "pipe"],
      env,
    }
  )
  server.stderr?.setEncoding("utf8")
  server.stderr?.on("data", (chunk) => {
    stderr = (stderr + chunk).slice(-STDERR_KEEP)
  })

  const interrupt = (signal) => {
    server.kill(signal === "SIGINT" ? "SIGTERM" : signal)
    process.exit(signal === "SIGINT" ? 130 : 143)
  }
  process.once("SIGINT", interrupt)
  process.once("SIGTERM", interrupt)

  try {
    await waitForServer(server)
  } catch (error) {
    await stopServer(server)
    process.removeListener("SIGINT", interrupt)
    process.removeListener("SIGTERM", interrupt)
    if (stderr.trim())
      console.error(`[http-test] production server stderr:\n${stderr.trim()}`)
    throw error
  }

  return {
    server,
    stderr: () => stderr,
    /** Stop the server and unregister the signal handlers. */
    async stop() {
      process.removeListener("SIGINT", interrupt)
      process.removeListener("SIGTERM", interrupt)
      await stopServer(server)
    },
  }
}

/** Run the whole HTTP suite against the already-running server for a scenario. */
function runSuite(scenario) {
  return run([vitestBin, "run", "--config", "vitest.config.ts"], {
    env: {
      ...process.env,
      TEST_HTTP_BASE_URL: baseUrl,
      TEST_HTTP_PORT: port,
      TEST_HTTP_SCENARIO: scenario,
    },
  })
}

/** @param {boolean} condition @param {string} message */
function assert(condition, message) {
  if (!condition) throw new Error(message)
}

/** @param {string} pathname */
async function fetchText(pathname) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    signal: AbortSignal.timeout(10_000),
  })
  assert(
    response.status === 200,
    `${pathname} must answer 200, got ${response.status}`
  )
  return response.text()
}

/** The `href` of the document's canonical link, or `undefined`. */
function canonicalHref(html) {
  const link = html
    .match(/<link\b[^>]*>/gi)
    ?.find((tag) => /\brel="canonical"/i.test(tag))
  return link?.match(/\bhref="([^"]*)"/i)?.[1]
}

/**
 * One build, two runtime origins: canonicals, sitemap and robots must follow
 * `NEXT_PUBLIC_SERVER_URL` with no rebuild (#80). Staging is not involved, so
 * the production robots rules and sitemap line are observable.
 */
async function verifyRuntimeOriginSwitching() {
  const originA = "https://origin-a.hay2010.test"
  const originB = "https://origin-b.hay2010.test"

  for (const origin of [originA, originB]) {
    log(`runtime origin ${origin} — booting the same build (no rebuild)`)
    const running = await startServer("p1", { NEXT_PUBLIC_SERVER_URL: origin })
    try {
      const home = await fetchText("/")
      assert(
        canonicalHref(home) === origin,
        `the canonical link must use the runtime origin ${origin}, got ${canonicalHref(home)}`
      )

      const sitemap = await fetchText("/sitemap.xml")
      const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
        (match) => match[1].trim()
      )
      assert(
        locations.length > 0,
        `the sitemap must list the published routes for ${origin}`
      )
      for (const location of locations) {
        assert(
          location === origin || location.startsWith(`${origin}/`),
          `sitemap URL ${location} must use the runtime origin ${origin}`
        )
      }

      const robots = await fetchText("/robots.txt")
      assert(
        robots.includes(`Sitemap: ${origin}/sitemap.xml`),
        `robots.txt must advertise ${origin}/sitemap.xml at runtime`
      )
    } finally {
      await running.stop()
    }
  }
}

/**
 * One build, a different runtime content source: `CONTENT_SOURCE=cms` without a
 * database must fail closed at request time, never silently fall back to the
 * fixture corpus (#80, user story 5). The CMS acceptance harness exercises the
 * working CMS source from the same kind of single build; this boot proves the
 * source is read at runtime on the merge gate's artifact too.
 */
async function verifyRuntimeContentSource() {
  log(
    "runtime CONTENT_SOURCE=cms without a database — the server must fail closed"
  )
  const running = await startServer("p1", {
    CONTENT_SOURCE: "cms",
    DATABASE_URL: "",
    PAYLOAD_SECRET: "",
    NEXT_PUBLIC_SERVER_URL: "",
  })
  try {
    const response = await fetch(`${baseUrl}/api/health`, {
      signal: AbortSignal.timeout(10_000),
    })
    const health = await response.json()
    assert(
      response.status === 503,
      `runtime CMS without a database must answer 503, got ${response.status}`
    )
    assert(
      health?.checks?.config === "error",
      "the health probe must report a configuration error"
    )
    assert(
      health?.checks?.database === "error",
      "a missing runtime CMS database must not be reported as skipped"
    )
  } finally {
    await running.stop()
  }
}

/**
 * One build, the other runtime posture: `SITE_ENV=staging` serves the same
 * baseline header set as production, HSTS stays at five minutes, and the
 * staging `X-Robots-Tag: noindex, nofollow` is added rather than replacing a
 * security header (#107 acceptance criterion).
 *
 * The static asset leg proves the framework configuration covers what the
 * proxy matcher excludes, in staging too.
 */
async function verifyStagingHeaders() {
  log("runtime SITE_ENV=staging — baseline headers and the noindex directive")
  const running = await startServer("p1", { SITE_ENV: "staging" })
  try {
    const nonces = []
    for (const pathname of [
      "/",
      "/a-propos",
      "/contact",
      "/carrieres",
      "/api/health",
    ]) {
      const response = await fetch(`${baseUrl}${pathname}`, {
        redirect: "manual",
        signal: AbortSignal.timeout(10_000),
      })
      await response.body?.cancel()
      assert(
        response.status > 0,
        `staging ${pathname} must answer, got ${response.status}`
      )
      for (const [key, value] of DOCUMENT_SECURITY_HEADERS) {
        assert(
          response.headers.get(key) === value,
          `staging ${pathname}: expected ${key}: ${value}, got ${JSON.stringify(response.headers.get(key))}`
        )
      }
      // #108: the report-only CSP travels with the same document responses,
      // staging included; the nonce is generated per request.
      const reportOnly = response.headers.get(
        "content-security-policy-report-only"
      )
      const nonce = reportOnly?.match(NONCE_PATTERN)?.[1]
      assert(
        nonce,
        `staging ${pathname}: expected a report-only CSP nonce, got ${JSON.stringify(reportOnly)}`
      )
      nonces.push(nonce)
      assert(
        (response.headers.get("x-robots-tag") ?? "")
          .replace(/\s+/g, " ")
          .trim() === "noindex, nofollow",
        `staging ${pathname}: expected "noindex, nofollow", got ${JSON.stringify(response.headers.get("x-robots-tag"))}`
      )
    }
    assert(
      new Set(nonces).size === nonces.length,
      "staging: two requests must not reuse a report-only CSP nonce"
    )

    const home = await fetchText("/")
    const stylesheet = [...home.matchAll(/<link\b[^>]*>/gi)]
      .find((tag) => /rel="stylesheet"/i.test(tag[0]))?.[0]
      .match(/href="([^"]+)"/i)?.[1]
    assert(
      Boolean(stylesheet) && stylesheet.startsWith("/_next/static/"),
      `staging home must reference a /_next/static stylesheet, got ${JSON.stringify(stylesheet)}`
    )
    const asset = await fetch(`${baseUrl}${stylesheet}`, {
      signal: AbortSignal.timeout(10_000),
    })
    await asset.body?.cancel()
    assert(asset.status === 200, `staging asset ${stylesheet} must answer 200`)
    for (const [key, value] of STATIC_ASSET_SECURITY_HEADERS) {
      assert(
        asset.headers.get(key) === value,
        `staging asset ${stylesheet}: expected ${key}: ${value}, got ${JSON.stringify(asset.headers.get(key))}`
      )
    }
  } finally {
    await running.stop()
  }
}

async function verifyClientPortalFixture() {
  log(
    "runtime CLIENT_PORTAL_SOURCE=fixture (staging) — running tests/http/espace-client-fixture.test.ts"
  )
  const running = await startServer("p1", {
    SITE_ENV: "staging",
    CLIENT_PORTAL_SOURCE: "fixture",
    CLIENT_AUTH_SECRET: "hay2010-http-test-client-auth-secret-fixture-9f8e7d",
  })
  try {
    const testStatus = run(
      [
        vitestBin,
        "run",
        "--config",
        "vitest.config.ts",
        "tests/http/espace-client-fixture.test.ts",
      ],
      {
        env: {
          ...process.env,
          TEST_HTTP_BASE_URL: baseUrl,
          TEST_HTTP_PORT: port,
          TEST_HTTP_SCENARIO: "espace-client-fixture",
        },
      }
    )
    if (testStatus !== 0) {
      const stderr = running.stderr()
      if (stderr.trim()) {
        console.error(
          `\n[http-test] production server stderr:\n${stderr.trim()}`
        )
      }
      throw new Error(
        `espace-client-fixture HTTP suite failed with status ${testStatus}`
      )
    }
  } finally {
    await running.stop()
  }
}

/**
 * The loopback JSON-2 Odoo stand-in for the #185 acceptance scenario. It is a
 * separate process because `run()` uses spawnSync (blocking this event loop).
 */
const ODOO_TEST_API_KEY = "hay2010-odoo-gate-api-key-7c2f4a1e-not-a-secret"
const ODOO_TEST_DATABASE = "hay2010_odoo_gate_test"

async function startOdooFake() {
  const script = path.join(projectRoot, "scripts", "odoo-test-server.mjs")
  const fake = spawn(process.execPath, [script], {
    cwd: projectRoot,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      ODOO_TEST_HOST: "127.0.0.1",
      ODOO_TEST_PORT: "0",
      ODOO_TEST_API_KEY,
      ODOO_TEST_DATABASE,
    },
  })
  let stdout = ""
  let stderr = ""
  fake.stdout?.setEncoding("utf8")
  fake.stderr?.setEncoding("utf8")
  fake.stdout?.on("data", (chunk) => {
    stdout += chunk
  })
  fake.stderr?.on("data", (chunk) => {
    stderr = (stderr + chunk).slice(-STDERR_KEEP)
  })

  let url
  try {
    url = await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () =>
          reject(
            new Error(
              `the Odoo test server did not report a URL within 15000ms. stderr: ${stderr}`
            )
          ),
        15_000
      )
      const onData = () => {
        const match = /\[odoo-test\] listening on (http:\/\/\S+)/.exec(stdout)
        if (match) {
          clearTimeout(timer)
          resolve(match[1])
        }
      }
      fake.stdout?.on("data", onData)
      fake.once("exit", (code) => {
        clearTimeout(timer)
        reject(
          new Error(
            `the Odoo test server exited before reporting its URL (code ${code}). stderr: ${stderr}`
          )
        )
      })
      fake.once("error", (error) => {
        clearTimeout(timer)
        reject(error)
      })
    })
  } catch (error) {
    await stopServer(fake)
    throw error
  }

  return {
    url,
    async stop() {
      await stopServer(fake)
    },
  }
}

async function verifyClientPortalOdoo() {
  log(
    "runtime CLIENT_PORTAL_SOURCE=odoo (production) — loopback JSON-2 fake + tests/http/espace-client-odoo.test.ts"
  )
  const fake = await startOdooFake()
  let running
  try {
    running = await startServer("p1", {
      CLIENT_PORTAL_SOURCE: "odoo",
      ODOO_URL: fake.url,
      ODOO_DATABASE: ODOO_TEST_DATABASE,
      ODOO_API_KEY: ODOO_TEST_API_KEY,
      CLIENT_AUTH_SECRET:
        "hay2010-http-test-client-auth-secret-odoo-4b8d2e6f9a1c",
    })
    const testStatus = run(
      [
        vitestBin,
        "run",
        "--config",
        "vitest.config.ts",
        "tests/http/espace-client-odoo.test.ts",
      ],
      {
        env: {
          ...process.env,
          TEST_HTTP_BASE_URL: baseUrl,
          TEST_HTTP_PORT: port,
          TEST_HTTP_SCENARIO: "espace-client-odoo",
          TEST_ODOO_BASE_URL: fake.url,
          TEST_ODOO_API_KEY: ODOO_TEST_API_KEY,
          TEST_ODOO_DATABASE: ODOO_TEST_DATABASE,
        },
      }
    )
    if (testStatus !== 0) {
      const stderr = running.stderr()
      if (stderr.trim()) {
        console.error(
          `\n[http-test] production server stderr:\n${stderr.trim()}`
        )
      }
      throw new Error(
        `espace-client-odoo HTTP suite failed with status ${testStatus}`
      )
    }
  } finally {
    if (running) await running.stop()
    await fake.stop()
  }
}

/**
 * `CLIENT_PORTAL_SOURCE=odoo` without `ODOO_API_KEY` must fail closed at the
 * runtime configuration gate: 404, no client cookie, no public link.
 */
async function verifyClientPortalOdooInvalidConfig() {
  log(
    "runtime CLIENT_PORTAL_SOURCE=odoo with missing ODOO_API_KEY — the portal must fail closed"
  )
  const running = await startServer("p1", {
    CLIENT_PORTAL_SOURCE: "odoo",
    ODOO_URL: "http://127.0.0.1:9",
    ODOO_DATABASE: "hay2010_odoo_gate_invalid",
    ODOO_API_KEY: "",
    CLIENT_AUTH_SECRET:
      "hay2010-http-test-client-auth-secret-odoo-invalid-6a1c",
  })
  try {
    for (const pathname of [
      "/espace-client",
      "/espace-client/connexion",
      "/espace-client/dossiers/101",
      "/api/client-auth/get-session",
      "/api/espace-client/dossiers/101/documents/9001",
    ]) {
      const response = await fetch(`${baseUrl}${pathname}`, {
        redirect: "manual",
        signal: AbortSignal.timeout(10_000),
      })
      await response.body?.cancel()
      assert(
        response.status === 404,
        `${pathname} must answer 404 when the Odoo config is incomplete, got ${response.status}`
      )
      assert(
        !(response.headers.get("set-cookie") ?? "").includes("hay2010-client"),
        `${pathname} must set no client cookie when the Odoo config is incomplete`
      )
    }

    const login = await fetch(`${baseUrl}/api/client-auth/sign-in/email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "contact-a@exemple.test",
        password: "Hay2010Client!2026",
      }),
    })
    await login.body?.cancel()
    assert(
      login.status === 404,
      `client sign-in must answer 404 when the Odoo config is incomplete, got ${login.status}`
    )
    assert(
      !(login.headers.get("set-cookie") ?? "").includes("hay2010-client"),
      "client sign-in must set no cookie when the Odoo config is incomplete"
    )

    const home = await fetchText("/")
    assert(
      !home.includes("/espace-client"),
      "the homepage must not link /espace-client when the Odoo config is incomplete"
    )
    const sitemap = await fetchText("/sitemap.xml")
    assert(
      !sitemap.includes("/espace-client"),
      "the sitemap must not list /espace-client when the Odoo config is incomplete"
    )
  } finally {
    await running.stop()
  }
}

/**
 * Unknown or fixture-in-production `CLIENT_PORTAL_SOURCE` must fail closed:
 * Runtime Config is invalid, the portal and its auth API answer 404 with no
 * client cookie, the public site never links `/espace-client`, and `/api/health`
 * reports the configuration error instead of pretending to be healthy.
 */
async function verifyClientPortalFailClosedSources() {
  const cases = [
    { label: "unknown source", extraEnv: { CLIENT_PORTAL_SOURCE: "unknown" } },
    {
      label: "fixture source in production",
      extraEnv: { CLIENT_PORTAL_SOURCE: "fixture", SITE_ENV: "production" },
    },
  ]
  for (const testCase of cases) {
    log(
      `runtime CLIENT_PORTAL_SOURCE=${testCase.extraEnv.CLIENT_PORTAL_SOURCE} (${testCase.label}) — fail-closed portal checks`
    )
    const running = await startServer("p1", testCase.extraEnv)
    try {
      // Unknown/fixture-in-production values invalidate Runtime Config
      // outright, so a portal page render fails closed through the app error
      // boundary (not a 404 document); the API routes are cut off by the
      // proxy. In both cases the portal is never served (no 200, no portal
      // content, no client cookie).
      for (const pathname of [
        "/espace-client",
        "/espace-client/connexion",
        "/espace-client/dossiers/101",
      ]) {
        const response = await fetch(`${baseUrl}${pathname}`, {
          redirect: "manual",
          signal: AbortSignal.timeout(10_000),
        })
        const body = await response.text()
        assert(
          response.status !== 200,
          `${testCase.label}: ${pathname} must not serve a portal page (got 200)`
        )
        assert(
          !body.includes("Connexion à l’Espace client") &&
            !body.includes("FIX-ORG"),
          `${testCase.label}: ${pathname} must not render portal content`
        )
        assert(
          !(response.headers.get("set-cookie") ?? "").includes(
            "hay2010-client"
          ),
          `${testCase.label}: ${pathname} must set no client cookie`
        )
      }

      for (const pathname of [
        "/api/client-auth/get-session",
        "/api/espace-client/dossiers/101/documents/9001",
      ]) {
        const response = await fetch(`${baseUrl}${pathname}`, {
          redirect: "manual",
          signal: AbortSignal.timeout(10_000),
        })
        await response.body?.cancel()
        assert(
          response.status === 404,
          `${testCase.label}: ${pathname} must answer 404, got ${response.status}`
        )
        assert(
          !(response.headers.get("set-cookie") ?? "").includes(
            "hay2010-client"
          ),
          `${testCase.label}: ${pathname} must set no client cookie`
        )
      }

      const signIn = await fetch(`${baseUrl}/api/client-auth/sign-in/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "contact-a@exemple.test",
          password: "Hay2010Client!2026",
        }),
      })
      await signIn.body?.cancel()
      assert(
        signIn.status === 404,
        `${testCase.label}: client sign-in must answer 404, got ${signIn.status}`
      )
      assert(
        !(signIn.headers.get("set-cookie") ?? "").includes("hay2010-client"),
        `${testCase.label}: client sign-in must set no client cookie`
      )

      const home = await fetch(`${baseUrl}/`, {
        redirect: "manual",
        signal: AbortSignal.timeout(10_000),
      })
      const homeHtml = await home.text()
      assert(
        home.status !== 200,
        `${testCase.label}: the public site must fail closed, not answer 200`
      )
      assert(
        !homeHtml.includes("/espace-client"),
        `${testCase.label}: the homepage must not link /espace-client`
      )

      const health = await fetch(`${baseUrl}/api/health`, {
        redirect: "manual",
        signal: AbortSignal.timeout(10_000),
      })
      const healthBody = await health.json().catch(() => null)
      assert(
        health.status === 503 && healthBody?.checks?.config === "error",
        `${testCase.label}: /api/health must report the configuration error (status ${health.status})`
      )
    } finally {
      await running.stop()
    }
  }
}

/**
 * Build the production app once, in a hostile build environment.
 *
 * This is the regression gate for the Coolify source-build failure: the image
 * build sees `CONTENT_SOURCE=cms` with no database, secret or origin (#80). It
 * must succeed because no route reads content at build time. The previous
 * `.next` is removed so a stale prerender cannot mask a regression.
 */
function buildOnce() {
  log(
    "building the production app once (hermetic build: CONTENT_SOURCE=cms, no database)"
  )
  fs.rmSync(path.join(projectRoot, ".next"), { recursive: true, force: true })
  return run([nextBin, "build"], {
    env: runtimeEnv({
      NEXT_TELEMETRY_DISABLED: "1",
      // The exact combination Coolify injected into the image build. Every
      // runtime value is blank or hostile, so a build-time content read fails.
      CONTENT_SOURCE: "cms",
      CONTENT_SCENARIO: "",
      DATABASE_URL: "",
      PAYLOAD_SECRET: "",
      NEXT_PUBLIC_SERVER_URL: "",
      SITE_ENV: "",
      FORMS_ENABLED: "",
      APP_VERSION: "",
    }),
  })
}

async function main() {
  const skipBuild = process.env.SKIP_BUILD === "1"
  const scenarios = skipBuild
    ? [(process.env.TEST_HTTP_SCENARIO ?? "p1").trim() || "p1"]
    : SCENARIOS

  if (skipBuild) {
    log(
      `SKIP_BUILD=1 — reusing the existing .next build for scenario "${scenarios[0]}"`
    )
  }

  if (await isPortServing()) {
    console.error(
      `[http-test] something is already serving ${baseUrl}; refusing to test against an unknown server.\n` +
        `[http-test] stop it or pick another TEST_HTTP_PORT.`
    )
    return 1
  }

  if (!skipBuild) {
    const buildStatus = buildOnce()
    if (buildStatus !== 0) return buildStatus
  }

  for (const scenario of scenarios) {
    log(`scenario "${scenario}" — starting the production server`)
    const running = await startServer(scenario)
    try {
      log(`scenario "${scenario}" — running the HTTP suite (vitest run)`)
      const testStatus = runSuite(scenario)
      if (testStatus !== 0) {
        const stderr = running.stderr()
        if (stderr.trim()) {
          console.error(
            `\n[http-test] production server stderr:\n${stderr.trim()}`
          )
        }
        return testStatus
      }
    } finally {
      await running.stop()
    }
  }

  await verifyRuntimeOriginSwitching()
  await verifyRuntimeContentSource()
  await verifyStagingHeaders()
  await verifyClientPortalFixture()
  await verifyClientPortalOdoo()
  await verifyClientPortalOdooInvalidConfig()
  await verifyClientPortalFailClosedSources()

  log(
    `all ${scenarios.length} scenario group(s) passed from one build: ${scenarios.join(", ")}`
  )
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
