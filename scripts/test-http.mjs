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
    "runtime CLIENT_PORTAL_SOURCE=fixture (staging) — client sign-in and shell"
  )
  const running = await startServer("p1", {
    SITE_ENV: "staging",
    CLIENT_PORTAL_SOURCE: "fixture",
    CLIENT_AUTH_SECRET: "hay2010-http-test-client-auth-secret-fixture-9f8e7d",
  })
  try {
    // 1. Anonymous landing redirects to sign-in
    const anonLanding = await fetch(`${baseUrl}/espace-client`, {
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    })
    assert(
      anonLanding.status === 307 &&
        (anonLanding.headers.get("location") ?? "").includes(
          "/espace-client/connexion"
        ),
      `anonymous /espace-client must redirect to /espace-client/connexion, got ${anonLanding.status} ${anonLanding.headers.get("location")}`
    )
    assert(
      (anonLanding.headers.get("cache-control") ?? "").includes("no-store"),
      "/espace-client must send Cache-Control: no-store"
    )
    assert(
      (anonLanding.headers.get("x-robots-tag") ?? "").includes("noindex"),
      "/espace-client must send X-Robots-Tag: noindex"
    )

    // 1b. Anonymous dossier detail redirects to sign-in with private headers
    const anonDetail = await fetch(
      `${baseUrl}/espace-client/dossiers/dos-a-projet-bt`,
      {
        redirect: "manual",
        signal: AbortSignal.timeout(10_000),
      }
    )
    assert(
      anonDetail.status === 307 &&
        (anonDetail.headers.get("location") ?? "").includes(
          "/espace-client/connexion"
        ),
      `anonymous dossier detail must redirect to /espace-client/connexion, got ${anonDetail.status} ${anonDetail.headers.get("location")}`
    )
    assert(
      (anonDetail.headers.get("cache-control") ?? "").includes("no-store"),
      "anonymous dossier detail must send Cache-Control: no-store"
    )
    assert(
      (anonDetail.headers.get("x-robots-tag") ?? "").includes("noindex"),
      "anonymous dossier detail must send X-Robots-Tag: noindex"
    )

    // 2. Sign-in page renders French form, no sign-up link, no-store + noindex
    const loginPage = await fetch(`${baseUrl}/espace-client/connexion`, {
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    })
    assert(
      loginPage.status === 200,
      `/espace-client/connexion must return 200, got ${loginPage.status}`
    )
    const loginHtml = await loginPage.text()
    assert(
      loginHtml.includes("Connexion à l’Espace client"),
      "sign-in page must render the French title"
    )
    assert(
      !loginHtml.includes("/inscription") &&
        !loginHtml.includes("Créer un compte"),
      "sign-in page must expose no sign-up link"
    )

    // 3. Sign-up refused
    const signUp = await fetch(`${baseUrl}/api/client-auth/sign-up/email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "outsider@exemple.test",
        password: "Hay2010Client!2026",
      }),
    })
    assert(signUp.status === 403, `sign-up must return 403, got ${signUp.status}`)

    // 4. Non-enumerating error for unknown email vs wrong password
    const unknown = await fetch(`${baseUrl}/api/client-auth/sign-in/email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "inconnu@exemple.test",
        password: "WrongPassword!123",
      }),
    })
    const wrongPw = await fetch(`${baseUrl}/api/client-auth/sign-in/email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "contact-a@exemple.test",
        password: "WrongPassword!123",
      }),
    })
    assert(
      unknown.status === 401 && wrongPw.status === 401,
      `unknown and wrong-password must both return 401, got ${unknown.status}/${wrongPw.status}`
    )
    const unknownJson = await unknown.json()
    const wrongPwJson = await wrongPw.json()
    assert(
      unknownJson.message === wrongPwJson.message,
      "unknown email and wrong password must return identical non-enumerating messages"
    )

    // 5. Inactive contact refused
    const inactive = await fetch(`${baseUrl}/api/client-auth/sign-in/email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "inactif@exemple.test",
        password: "Hay2010Client!2026",
      }),
    })
    assert(
      inactive.status === 403,
      `inactive contact must return 403, got ${inactive.status}`
    )

    // 6. Valid fixture contact signs in with exact hardened cookie attributes
    const login = await fetch(`${baseUrl}/api/client-auth/sign-in/email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "contact-a@exemple.test",
        password: "Hay2010Client!2026",
      }),
    })
    assert(login.status === 200, `fixture login must return 200, got ${login.status}`)
    const setCookies =
      typeof login.headers.getSetCookie === "function"
        ? login.headers.getSetCookie()
        : []
    const sessionHeader = setCookies.find((c) =>
      c.startsWith("__Secure-hay2010-client.session_token=")
    )
    assert(
      Boolean(sessionHeader),
      "fixture login must emit __Secure-hay2010-client.session_token"
    )
    for (const attr of [/HttpOnly/i, /Secure/i, /SameSite=Lax/i, /Max-Age=28800/i]) {
      assert(
        attr.test(sessionHeader),
        `client session cookie missing ${attr}: ${sessionHeader}`
      )
    }
    const lastLogin = setCookies.find((c) =>
      c.startsWith("hay2010-client.last_used_login_method=email")
    )
    assert(Boolean(lastLogin), "fixture login must emit last-used-method cookie")
    const sessionCookie = sessionHeader.split(";")[0]

    // 7. Protected landing renders organisation name, sorted dossiers & sign-out button
    const authedLanding = await fetch(`${baseUrl}/espace-client`, {
      redirect: "manual",
      headers: { Cookie: sessionCookie },
    })
    assert(
      authedLanding.status === 200,
      `authenticated /espace-client must return 200, got ${authedLanding.status}`
    )
    assert(
      (authedLanding.headers.get("cache-control") ?? "").includes("no-store"),
      "authenticated /espace-client must send Cache-Control: no-store"
    )
    assert(
      (authedLanding.headers.get("x-robots-tag") ?? "").includes("noindex"),
      "authenticated /espace-client must send X-Robots-Tag: noindex"
    )
    const authedHtml = await authedLanding.text()
    assert(
      authedHtml.includes("Société Exemple Alpha"),
      "authenticated landing must show organisation label"
    )
    assert(
      authedHtml.includes("Se déconnecter"),
      "authenticated landing must show sign-out button"
    )
    for (const ref of ["PRJ-2026-003", "DEV-2026-041", "DEM-2026-014"]) {
      assert(
        authedHtml.includes(ref),
        `Org A dossier list must include ${ref}`
      )
    }
    for (const label of ["Projet", "Devis", "Demande"]) {
      assert(
        authedHtml.includes(label),
        `Org A dossier list must include kind label ${label}`
      )
    }
    const tbodyStart = authedHtml.indexOf("<tbody")
    const tbodyEnd = authedHtml.indexOf("</tbody>")
    assert(
      tbodyStart !== -1 && tbodyEnd > tbodyStart,
      "authenticated /espace-client must render a dossier table"
    )
    const tbodyHtml = authedHtml.slice(tbodyStart, tbodyEnd)
    const prjIdx = tbodyHtml.indexOf("PRJ-2026-003")
    const devIdx = tbodyHtml.indexOf("DEV-2026-041")
    const demIdx = tbodyHtml.indexOf("DEM-2026-014")
    assert(
      prjIdx !== -1 && devIdx !== -1 && demIdx !== -1 && prjIdx < devIdx && devIdx < demIdx,
      `Org A dossiers must be sorted by updatedAt descending (got ${prjIdx}, ${devIdx}, ${demIdx})`
    )
    assert(
      !authedHtml.includes("DEV-2026-088") &&
        !authedHtml.includes("Atelier Bêta"),
      "Org A dossier list must never leak Org B dossiers"
    )
    assert(
      !authedHtml.includes("Documents partagés") &&
        !authedHtml.includes("Télécharger"),
      "dossier list must keep shared documents UI on the detail page"
    )

    // 7b. Org A dossier detail returns 200 with full details and Documents partagés
    const detailRes = await fetch(
      `${baseUrl}/espace-client/dossiers/dos-a-projet-bt`,
      {
        redirect: "manual",
        headers: { Cookie: sessionCookie },
      }
    )
    assert(
      detailRes.status === 200,
      `Org A dossier detail must return 200, got ${detailRes.status}`
    )
    assert(
      (detailRes.headers.get("cache-control") ?? "").includes("no-store"),
      "dossier detail must send Cache-Control: no-store"
    )
    assert(
      (detailRes.headers.get("x-robots-tag") ?? "").includes("noindex"),
      "dossier detail must send X-Robots-Tag: noindex"
    )
    const detailHtml = await detailRes.text()
    for (const needle of [
      "PRJ-2026-003",
      "Renforcement de la distribution basse tension",
      "En cours d’exécution",
      "Électricité &amp; réseaux",
      "Bâtiment Nord — Rabat (exemple)",
      "Documents partagés",
      "cctp-projet-prj-2026-003.pdf",
      "planning-intervention-prj-2026-003.txt",
      "compte-rendu-visite-2026-12-18.txt",
      "PDF",
      'data-media-type="application/pdf"',
      'dateTime="2026-12-18T15:10:00.000Z"',
      "/api/espace-client/dossiers/dos-a-projet-bt/documents/doc-a-cctp",
      'aria-label="Télécharger cctp-projet-prj-2026-003.pdf"',
    ]) {
      assert(
        detailHtml.includes(needle),
        `Org A dossier detail missing expected content: ${needle}`
      )
    }
    assert(
      /\d+(?:,\d+)?\s*(?:o|ko|Mo|Go)/.test(detailHtml),
      "Org A dossier detail must render formatted French file size"
    )
    assert(
      !detailHtml.includes("note-interne-non-partagee") &&
        !detailHtml.includes("CONFIDENTIEL INTERNE") &&
        !detailHtml.includes("doc-a-internal-note") &&
        !detailHtml.includes("ancien-bordereau-retire") &&
        !detailHtml.includes("ACCES RETIRE") &&
        !detailHtml.includes("doc-a-revoked-draft") &&
        !detailHtml.includes("doc-b-devis-pdf") &&
        !detailHtml.includes("proposition-dev-2026-088-beta") &&
        !detailHtml.includes("r2.cloudflarestorage") &&
        !detailHtml.includes("s3.amazonaws"),
      "dossier detail must never leak unshared, revoked, foreign or storage URLs"
    )

    // 7b-ii. Org A dossier with NO shared documents shows the clear empty state
    const emptyDocsDetailRes = await fetch(
      `${baseUrl}/espace-client/dossiers/dos-a-demande-eclairage`,
      { redirect: "manual", headers: { Cookie: sessionCookie } }
    )
    assert(
      emptyDocsDetailRes.status === 200,
      `Org A empty-docs dossier detail must return 200, got ${emptyDocsDetailRes.status}`
    )
    const emptyDocsHtml = await emptyDocsDetailRes.text()
    assert(
      emptyDocsHtml.includes("Documents partagés") &&
        emptyDocsHtml.includes("Aucun document partagé pour ce dossier.") &&
        !emptyDocsHtml.includes("/api/espace-client/dossiers/dos-a-demande-eclairage/documents/") &&
        !emptyDocsHtml.includes("Documents temporairement indisponibles"),
      "dossier with zero shared documents must render the distinct empty state"
    )

    // 7b-iii. Unauthenticated download must return 401 with private headers
    const anonDownload = await fetch(
      `${baseUrl}/api/espace-client/dossiers/dos-a-projet-bt/documents/doc-a-cctp`,
      { redirect: "manual" }
    )
    assert(
      anonDownload.status === 401,
      `unauthenticated document download must return 401, got ${anonDownload.status}`
    )
    assert(
      (anonDownload.headers.get("cache-control") ?? "").includes("no-store"),
      "unauthenticated download must send Cache-Control: no-store"
    )
    assert(
      (anonDownload.headers.get("x-robots-tag") ?? "").includes("noindex"),
      "unauthenticated download must send X-Robots-Tag: noindex"
    )
    assert(
      anonDownload.headers.get("x-content-type-options") === "nosniff",
      "unauthenticated download must send X-Content-Type-Options: nosniff"
    )

    // 7b-iv. Authenticated Org A downloads its shared PDF with exact headers & bytes
    const dlPdf = await fetch(
      `${baseUrl}/api/espace-client/dossiers/dos-a-projet-bt/documents/doc-a-cctp`,
      { redirect: "manual", headers: { Cookie: sessionCookie } }
    )
    assert(
      dlPdf.status === 200,
      `Org A PDF download must return 200, got ${dlPdf.status}`
    )
    assert(
      dlPdf.headers.get("content-type") === "application/pdf",
      `expected application/pdf, got ${dlPdf.headers.get("content-type")}`
    )
    const pdfDisposition = dlPdf.headers.get("content-disposition") ?? ""
    assert(
      pdfDisposition.startsWith("attachment;") &&
        pdfDisposition.includes("cctp-projet-prj-2026-003.pdf"),
      `expected attachment Content-Disposition, got ${pdfDisposition}`
    )
    assert(
      (dlPdf.headers.get("cache-control") ?? "").includes("no-store"),
      "download must send Cache-Control: no-store"
    )
    assert(
      dlPdf.headers.get("pragma") === "no-cache",
      "download must send Pragma: no-cache"
    )
    assert(
      dlPdf.headers.get("x-content-type-options") === "nosniff",
      "download must send X-Content-Type-Options: nosniff"
    )
    assert(
      (dlPdf.headers.get("x-robots-tag") ?? "").includes("noindex"),
      "download must send X-Robots-Tag: noindex"
    )
    const pdfBytes = new Uint8Array(await dlPdf.arrayBuffer())
    const pdfText = new TextDecoder().decode(pdfBytes)
    assert(
      pdfText.startsWith("%PDF-1.4") && pdfText.includes("PRJ-2026-003") && pdfText.trimEnd().endsWith("%%EOF"),
      "downloaded PDF bytes must be valid deterministic fixture PDF content"
    )
    const contentLengthHeader = dlPdf.headers.get("content-length")
    if (contentLengthHeader !== null) {
      assert(
        contentLengthHeader === String(pdfBytes.byteLength),
        `Content-Length mismatch: header=${contentLengthHeader} actual=${pdfBytes.byteLength}`
      )
    } else {
      assert(
        (dlPdf.headers.get("transfer-encoding") ?? "").includes("chunked"),
        "streaming PDF response without Content-Length must use chunked transfer encoding"
      )
    }

    // 7b-v. Download endpoint is strictly read-only (POST/DELETE refused)
    for (const method of ["POST", "PUT", "DELETE"]) {
      const writeRes = await fetch(
        `${baseUrl}/api/espace-client/dossiers/dos-a-projet-bt/documents/doc-a-cctp`,
        { method, headers: { Cookie: sessionCookie } }
      )
      assert(
        writeRes.status === 405,
        `${method} on document download endpoint must return 405, got ${writeRes.status}`
      )
    }

    // 7b-vi. Org A receives 404 for unshared, revoked, foreign, mismatched, unknown and malformed docs
    for (const badDocPath of [
      "/api/espace-client/dossiers/dos-a-projet-bt/documents/doc-a-internal-note",
      "/api/espace-client/dossiers/dos-a-projet-bt/documents/doc-a-revoked-draft",
      "/api/espace-client/dossiers/dos-b-devis-froid/documents/doc-b-devis-pdf",
      "/api/espace-client/dossiers/dos-a-projet-bt/documents/doc-b-devis-pdf",
      "/api/espace-client/dossiers/dos-b-devis-froid/documents/doc-a-cctp",
      "/api/espace-client/dossiers/dos-a-projet-bt/documents/inexistant-999",
      "/api/espace-client/dossiers/dos-a-projet-bt/documents/bad..id",
      "/api/espace-client/dossiers/dos-a-projet-bt/documents/foo%2Fbar",
      "/api/espace-client/dossiers/bad..id/documents/doc-a-cctp",
    ]) {
      const badDocRes = await fetch(`${baseUrl}${badDocPath}`, {
        redirect: "manual",
        headers: { Cookie: sessionCookie },
      })
      assert(
        badDocRes.status === 404,
        `${badDocPath} must return 404 for Org A, got ${badDocRes.status}`
      )
      assert(
        (badDocRes.headers.get("cache-control") ?? "").includes("no-store"),
        `${badDocPath} 404 must send Cache-Control: no-store`
      )
      assert(
        (badDocRes.headers.get("x-robots-tag") ?? "").includes("noindex"),
        `${badDocPath} 404 must send X-Robots-Tag: noindex`
      )
      const badDocBody = await badDocRes.text()
      assert(
        !badDocBody.includes("CONFIDENTIEL INTERNE") &&
          !badDocBody.includes("ACCES RETIRE") &&
          !badDocBody.includes("FIX-ORG-B") &&
          !badDocBody.includes("DEV-2026-088"),
        `${badDocPath} must never leak internal or foreign content`
      )
    }

    // 7c. Org A receives 404 for foreign, unknown and malformed dossier IDs
    for (const badPath of [
      "/espace-client/dossiers/dos-b-devis-froid",
      "/espace-client/dossiers/inexistant-999",
      "/espace-client/dossiers/bad..id",
      "/espace-client/dossiers/foo%2Fbar",
    ]) {
      const badRes = await fetch(`${baseUrl}${badPath}`, {
        redirect: "manual",
        headers: { Cookie: sessionCookie },
      })
      assert(
        badRes.status === 404,
        `${badPath} must return 404 for Org A, got ${badRes.status}`
      )
      const badBody = await badRes.text()
      assert(
        !badBody.includes("DEV-2026-088") &&
          !badBody.includes("Atelier Bêta") &&
          !badBody.includes("Karim Idrissi"),
        `${badPath} must never leak Org B data in 404 response`
      )
    }

    // 7d. Helper to sign in a fixture contact
    async function signInFixture(email) {
      const res = await fetch(`${baseUrl}/api/client-auth/sign-in/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password: "Hay2010Client!2026" }),
      })
      assert(res.status === 200, `fixture login for ${email} failed: ${res.status}`)
      const cookies =
        typeof res.headers.getSetCookie === "function"
          ? res.headers.getSetCookie()
          : []
      const header = cookies.find((c) =>
        c.startsWith("__Secure-hay2010-client.session_token=")
      )
      assert(Boolean(header), `missing session cookie for ${email}`)
      return header.split(";")[0]
    }

    // 7e. Org B sees only Org B dossiers and gets 404 on Org A dossier
    const orgBCookie = await signInFixture("contact-b@exemple.test")
    const orgBListRes = await fetch(`${baseUrl}/espace-client`, {
      redirect: "manual",
      headers: { Cookie: orgBCookie },
    })
    assert(orgBListRes.status === 200, "Org B list must return 200")
    const orgBListHtml = await orgBListRes.text()
    assert(
      orgBListHtml.includes("DEV-2026-088") &&
        !orgBListHtml.includes("PRJ-2026-003") &&
        !orgBListHtml.includes("DEV-2026-041"),
      "Org B list must show only Org B dossiers"
    )
    const orgBCrossDetail = await fetch(
      `${baseUrl}/espace-client/dossiers/dos-a-projet-bt`,
      { redirect: "manual", headers: { Cookie: orgBCookie } }
    )
    assert(
      orgBCrossDetail.status === 404,
      `Org B must receive 404 on Org A dossier, got ${orgBCrossDetail.status}`
    )

    // 7e-ii. Org B symmetric document access: sees and downloads own doc, 404 on Org A docs
    const orgBDetailRes = await fetch(
      `${baseUrl}/espace-client/dossiers/dos-b-devis-froid`,
      { redirect: "manual", headers: { Cookie: orgBCookie } }
    )
    assert(orgBDetailRes.status === 200, "Org B detail must return 200")
    const orgBDetailHtml = await orgBDetailRes.text()
    assert(
      orgBDetailHtml.includes("proposition-dev-2026-088-beta.txt") &&
        !orgBDetailHtml.includes("cctp-projet-prj-2026-003.pdf") &&
        !orgBDetailHtml.includes("doc-a-cctp"),
      "Org B detail must list only Org B shared documents"
    )
    const orgBOwnDoc = await fetch(
      `${baseUrl}/api/espace-client/dossiers/dos-b-devis-froid/documents/doc-b-devis-pdf`,
      { redirect: "manual", headers: { Cookie: orgBCookie } }
    )
    assert(
      orgBOwnDoc.status === 200 &&
        (await orgBOwnDoc.text()).includes("FIX-ORG-B"),
      `Org B must download its own shared document, got ${orgBOwnDoc.status}`
    )
    for (const crossPath of [
      "/api/espace-client/dossiers/dos-a-projet-bt/documents/doc-a-cctp",
      "/api/espace-client/dossiers/dos-b-devis-froid/documents/doc-a-cctp",
    ]) {
      const orgBCrossDoc = await fetch(`${baseUrl}${crossPath}`, {
        redirect: "manual",
        headers: { Cookie: orgBCookie },
      })
      assert(
        orgBCrossDoc.status === 404,
        `Org B must receive 404 on ${crossPath}, got ${orgBCrossDoc.status}`
      )
    }

    // 7f. Empty Org sees distinct empty state (not unavailable)
    const emptyCookie = await signInFixture("contact-vide@exemple.test")
    const emptyRes = await fetch(`${baseUrl}/espace-client`, {
      redirect: "manual",
      headers: { Cookie: emptyCookie },
    })
    assert(emptyRes.status === 200, "Empty Org list must return 200")
    const emptyHtml = await emptyRes.text()
    assert(
      emptyHtml.includes("Aucun dossier pour le moment") &&
        !emptyHtml.includes("Service temporairement indisponible") &&
        !emptyHtml.includes("PRJ-2026-003"),
      "Empty Org must render distinct empty state"
    )

    // 7g. Unavailable Org sees distinct unavailable state (never empty or fixture data)
    const unavailableCookie = await signInFixture(
      "contact-indisponible@exemple.test"
    )
    const unavailableRes = await fetch(`${baseUrl}/espace-client`, {
      redirect: "manual",
      headers: { Cookie: unavailableCookie },
    })
    assert(
      unavailableRes.status === 200,
      `Unavailable Org list must render safe 200 fallback page, got ${unavailableRes.status}`
    )
    const unavailableHtml = await unavailableRes.text()
    assert(
      unavailableHtml.includes("Service temporairement indisponible") &&
        !unavailableHtml.includes("Aucun dossier pour le moment") &&
        !unavailableHtml.includes("PRJ-2026-003") &&
        !unavailableHtml.includes("DEV-2026-088"),
      "Unavailable Org must render distinct unavailable state without leaking data"
    )
    const unavailableDetailRes = await fetch(
      `${baseUrl}/espace-client/dossiers/dos-a-projet-bt`,
      { redirect: "manual", headers: { Cookie: unavailableCookie } }
    )
    const unavailableDetailHtml = await unavailableDetailRes.text()
    assert(
      unavailableDetailRes.status === 200 &&
        unavailableDetailHtml.includes("Service temporairement indisponible") &&
        !unavailableDetailHtml.includes("Renforcement de la distribution"),
      "Unavailable Org detail must render distinct unavailable state"
    )
    const unavailableDocRes = await fetch(
      `${baseUrl}/api/espace-client/dossiers/dos-a-projet-bt/documents/doc-a-cctp`,
      { redirect: "manual", headers: { Cookie: unavailableCookie } }
    )
    assert(
      unavailableDocRes.status === 503,
      `Unavailable Org download must return 503, got ${unavailableDocRes.status}`
    )
    assert(
      (unavailableDocRes.headers.get("cache-control") ?? "").includes("no-store") &&
        (unavailableDocRes.headers.get("x-robots-tag") ?? "").includes("noindex"),
      "Unavailable Org 503 must send no-store and noindex"
    )
    const unavailableDocBody = await unavailableDocRes.text()
    assert(
      unavailableDocBody.includes("temporairement indisponible") &&
        !unavailableDocBody.includes("%PDF-") &&
        !unavailableDocBody.includes("Error:") &&
        !unavailableDocBody.includes("at "),
      "Unavailable Org 503 must return a safe error with no fixture fallback or stack trace"
    )

    // 8. Forged staff cookie is ignored by client session endpoint
    const staffOnly = await fetch(`${baseUrl}/api/client-auth/get-session`, {
      headers: { Cookie: "__Secure-better-auth.session_token=forged" },
    })
    assert(
      (await staffOnly.json()) === null,
      "staff cookie must never authenticate /api/client-auth/get-session"
    )

    // 9. Sign-out revokes session immediately
    const signOut = await fetch(`${baseUrl}/api/client-auth/sign-out`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: sessionCookie,
      },
      body: JSON.stringify({}),
    })
    assert(signOut.status === 200, `sign-out must return 200, got ${signOut.status}`)
    const afterSignOut = await fetch(`${baseUrl}/api/client-auth/get-session`, {
      headers: { Cookie: sessionCookie },
    })
    assert(
      (await afterSignOut.json()) === null,
      "revoked client session must return null after sign-out"
    )

    // 10. Five failed password attempts lock Org B contact
    for (let i = 1; i <= 5; i += 1) {
      const fail = await fetch(`${baseUrl}/api/client-auth/sign-in/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "contact-b@exemple.test",
          password: "WrongPassword!999",
        }),
      })
      assert(fail.status === 401, `lockout attempt ${i} must return 401`)
    }
    const locked = await fetch(`${baseUrl}/api/client-auth/sign-in/email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "contact-b@exemple.test",
        password: "Hay2010Client!2026",
      }),
    })
    assert(
      locked.status === 401,
      `locked account must reject even correct password, got ${locked.status}`
    )
  } finally {
    await running.stop()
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
