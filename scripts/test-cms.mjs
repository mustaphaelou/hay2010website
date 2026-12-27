#!/usr/bin/env node
/**
 * `npm run test:cms` — the CMS acceptance check for tickets #29 and #30.
 *
 * It proves, by running rather than by reading:
 *
 * 1. a clean database can be prepared with ONE documented command
 *    (`npm run migrate` applies the committed migrations from empty) and the
 *    seed is idempotent (a second run is a no-op);
 * 2. ONE production build made with no database is enough to serve both
 *    providers (#80): the fixture server and the PostgreSQL-backed CMS server
 *    boot from the identical build artifact by changing runtime variables.
 *    The parity phase captures the P1 route matrix from both servers and
 *    compares statuses, metadata, normalised structure/text, navigation/footer
 *    links and the sitemap (`scripts/parity.mjs`). This is the ticket #30
 *    acceptance check for "the seed reproduces the fixture corpus and the
 *    rendered site matches", and it directly proves zero fixture HTML is baked
 *    into the artifact the CMS server serves;
 * 3. that single build is hermetic: it is made with `CONTENT_SOURCE=cms` and
 *    no database, so a regression that reintroduces build-time content reads
 *    fails here;
 * 4. the embedded Payload admin serves on the same origin, in French, with the
 *    read-only gate/constants panels;
 * 5. the content-model, roles, gate-visibility, media-rights (including a
 *    revocation), revalidation and gated-families behaviour is asserted over
 *    HTTP by `tests/cms/**` through Vitest;
 * 6. the object-storage half (#86) is exercised against a tiny in-memory S3
 *    server, not the local-disk fallback: an upload really puts the original
 *    and every generated size into a bucket, a withdrawal really deletes them,
 *    deleting a record deletes them, and detaching an image from a page does
 *    not. The server is loopback-only and exists only for this run;
 * 7. everything disposable is removed afterwards: the Postgres container, the
 *    local-disk uploads, the object store, the builds and the servers.
 *
 * Requires: Docker with `postgres:16-alpine` (already cached on this host).
 * Uses container `hay2010-pg-30` on port 5530, the fixture server on 3129 and
 * the CMS server on 3130 (the ticket's dedicated, never-shared ports). Never
 * touches `eguidar-*` containers or 3000.
 *
 * `npm test` (the merge gate) stays database-free: this script is separate and
 * never runs in it.
 */
import { spawn, spawnSync } from "node:child_process"
import fs from "node:fs"
import { createServer } from "node:net"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { captureMatrix, compareMatrices } from "./parity.mjs"

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const hostname = "127.0.0.1"
const CMS_PORT = process.env.TEST_CMS_HTTP_PORT ?? "3130"
const FIXTURE_PORT = process.env.TEST_CMS_FIXTURE_HTTP_PORT ?? "3129"
const cmsBaseUrl = `http://${hostname}:${CMS_PORT}`
const fixtureBaseUrl = `http://${hostname}:${FIXTURE_PORT}`
/** Loopback-only S3 stand-in. The application only ever sees its endpoint. */
const S3_PORT = Number(process.env.TEST_CMS_S3_PORT ?? "5531")
const S3_BUCKET = "hay2010-test"
/**
 * The production custom domain the adapter must generate. It never resolves in
 * this harness; the suite rewrites it to the loopback server when it wants to
 * read the bytes back. Keeping the real origin here proves the URL is absolute
 * and built from the configured public origin, not from the request host.
 */
const S3_PUBLIC_URL = "https://media.hay2010.eguidar.com"
const PG_CONTAINER = "hay2010-pg-30"
const PG_PORT = process.env.TEST_CMS_PG_PORT ?? "5530"
const PG_IMAGE = "postgres:16-alpine"
const DATABASE_URL = `postgres://postgres:postgres@127.0.0.1:${PG_PORT}/hay2010`
const PAYLOAD_SECRET = "hay2010-test-cms-only-not-a-secret"
const BETTER_AUTH_SECRET = "hay2010-test-cms-better-auth-not-a-secret"
const CLIENT_AUTH_SECRET = "hay2010-test-cms-client-auth-distinct-secret-01"
const MEDIA_DIR = path.join(projectRoot, "media")
const NEXT_DIR = path.join(projectRoot, ".next")
const PARITY_DIR = path.join(NEXT_DIR, "parity")

const nextBin = path.join(projectRoot, "node_modules", "next", "dist", "bin", "next")
const vitestBin = path.join(projectRoot, "node_modules", "vitest", "vitest.mjs")
const npmBin = process.platform === "win32" ? "npm.cmd" : "npm"

/**
 * Every variable the running app reads. The harness owns the environment it
 * gives a build or a server, so a developer's shell cannot turn this check
 * into a different test.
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
  "MAP_PMTILES_URL",
  "NEXT_PHASE",
  "NEXT_STANDALONE",
]

/**
 * Explicit values for every runtime variable. `next start` loads the
 * developer's `.env`, and a defined variable (even empty) is not overwritten by
 * that file — so the harness, not a local `.env`, decides the environment.
 */
const RUNTIME_DEFAULTS = {
  CONTENT_SOURCE: "fixture",
  CONTENT_SCENARIO: "",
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
  NEXT_PUBLIC_SERVER_URL: "",
  SITE_ENV: "production",
  FORMS_ENABLED: "false",
  APP_VERSION: "",
  S3_BUCKET: "",
  S3_ENDPOINT: "",
  S3_REGION: "",
  S3_ACCESS_KEY_ID: "",
  S3_SECRET_ACCESS_KEY: "",
  S3_PUBLIC_URL: "",
  MAP_PMTILES_URL: "off",
}

/** Base environment of every app command: production, no inherited runtime vars. */
const baseEnv = (() => {
  const env = {
    ...process.env,
    NODE_ENV: "production",
    NODE_OPTIONS: process.env.NODE_OPTIONS ?? "--max-old-space-size=4096",
  }
  for (const key of RUNTIME_ENV_KEYS) delete env[key]
  return { ...env, ...RUNTIME_DEFAULTS }
})()

/**
 * The single hermetic build: Coolify's hostile combination (`CONTENT_SOURCE=cms`
 * with no database, secret or origin). Every route is request-time, so it must
 * build without ever reading content (#80).
 */
const buildEnv = {
  ...baseEnv,
  NEXT_TELEMETRY_DISABLED: "1",
  CONTENT_SOURCE: "cms",
  CONTENT_SCENARIO: "",
}

/** The fixture server — the merge-gate default, no database. */
const fixtureEnv = {
  ...baseEnv,
  CONTENT_SOURCE: "fixture",
  CONTENT_SCENARIO: "p1",
  NEXT_PUBLIC_SERVER_URL: fixtureBaseUrl,
}

/** The CMS server — disposable database, embedded admin. */
const cmsEnv = {
  ...baseEnv,
  DATABASE_URL,
  PAYLOAD_SECRET,
  BETTER_AUTH_SECRET,
  CONTENT_SOURCE: "cms",
  NEXT_PUBLIC_SERVER_URL: cmsBaseUrl,
  // #86: every upload goes through the real S3 adapter to the in-memory server.
  S3_BUCKET,
  S3_ENDPOINT: `http://${hostname}:${S3_PORT}`,
  S3_REGION: "auto",
  S3_ACCESS_KEY_ID: "hay2010-cms-test-access-key",
  S3_SECRET_ACCESS_KEY: "hay2010-cms-test-secret-key",
  S3_PUBLIC_URL,
}

const READINESS_TIMEOUT_MS = 120_000
const POSTGRES_TIMEOUT_MS = 60_000

/** @param {string} message */
function log(message) {
  console.log(`\n[cms-test] ${message}`)
}

/** @param {number} ms */
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Run a command to completion, inheriting stdio.
 * @param {string} command
 * @param {string[]} args
 * @param {{ env?: NodeJS.ProcessEnv, capture?: boolean }} [options]
 */
function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: projectRoot,
    stdio: options.capture ? ["ignore", "pipe", "pipe"] : "inherit",
    encoding: "utf8",
    env: { ...baseEnv, ...options.env },
  })
  if (result.error) throw result.error
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  }
}

/**
 * Run an npm script; throw on failure with the script name.
 * @param {string} script
 * @param {{ env?: NodeJS.ProcessEnv, capture?: boolean }} [options]
 */
function runScript(script, options = {}) {
  log(`npm run ${script}`)
  const result = run(npmBin, ["run", script], options)
  if (result.status !== 0) throw new Error(`npm run ${script} failed with status ${result.status}`)
  return result
}

/** Is something already answering on one of the test HTTP ports? */
async function isPortServing(baseUrl) {
  try {
    await fetch(`${baseUrl}/`, { signal: AbortSignal.timeout(1_500) })
    return true
  } catch {
    return false
  }
}

/** An ephemeral loopback port nothing is listening on (the CMS refusal probe). */
async function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.unref()
    server.once("error", reject)
    server.listen(0, hostname, () => {
      const address = server.address()
      const port = typeof address === "object" && address ? address.port : 0
      server.close(() => (port ? resolve(port) : reject(new Error("no ephemeral port"))))
    })
  })
}

/** Start the disposable Postgres container. */
function startPostgres() {
  log(`starting ${PG_IMAGE} as ${PG_CONTAINER} on port ${PG_PORT}`)
  // A previous crashed run may have left the container behind; it is ours
  // (dedicated name) and disposable.
  run("docker", ["rm", "-f", PG_CONTAINER], { capture: true })
  const result = run("docker", [
    "run",
    "-d",
    "--rm",
    "--name",
    PG_CONTAINER,
    "-e",
    "POSTGRES_PASSWORD=postgres",
    "-e",
    "POSTGRES_USER=postgres",
    "-e",
    "POSTGRES_DB=hay2010",
    "-p",
    `${PG_PORT}:5432`,
    PG_IMAGE,
  ])
  if (result.status !== 0) throw new Error("could not start the disposable Postgres container")
}

/** Wait until Postgres accepts connections. */
async function waitForPostgres() {
  const deadline = Date.now() + POSTGRES_TIMEOUT_MS
  while (Date.now() < deadline) {
    const probe = run("docker", ["exec", PG_CONTAINER, "pg_isready", "-U", "postgres", "-d", "hay2010"], {
      capture: true,
    })
    if (probe.status === 0) return
    await delay(500)
  }
  throw new Error(`Postgres did not become ready within ${POSTGRES_TIMEOUT_MS}ms`)
}

/** Start the production server built for one content source. */
async function startServer(env, baseUrl, label) {
  log(`starting the production server on ${baseUrl} (${label})`)
  let stderr = ""
  const server = spawn(process.execPath, [nextBin, "start", "-p", new URL(baseUrl).port, "-H", hostname], {
    cwd: projectRoot,
    stdio: ["ignore", "ignore", "pipe"],
    env: { ...baseEnv, ...env },
  })
  server.stderr?.setEncoding("utf8")
  server.stderr?.on("data", (chunk) => {
    stderr = (stderr + chunk).slice(-20_000)
  })

  const deadline = Date.now() + READINESS_TIMEOUT_MS
  while (Date.now() < deadline) {
    if (server.exitCode !== null || server.signalCode !== null) {
      throw new Error(`the production server exited before answering (code ${server.exitCode})\n${stderr}`)
    }
    try {
      const response = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(2_000) })
      if (response.status > 0) return { server, stderr: () => stderr }
    } catch {
      // Not listening yet.
    }
    await delay(250)
  }
  server.kill("SIGKILL")
  throw new Error(`the production server did not answer within ${READINESS_TIMEOUT_MS}ms\n${stderr}`)
}

/** Stop the server, escalating to SIGKILL. */
async function stopServer(server) {
  if (!server || server.exitCode !== null || server.signalCode !== null) return
  server.kill("SIGTERM")
  const stopped = await Promise.race([
    new Promise((resolve) => server.once("exit", () => resolve(true))),
    delay(5_000).then(() => false),
  ])
  if (!stopped && server.exitCode === null && server.signalCode === null) {
    server.kill("SIGKILL")
    await new Promise((resolve) => server.once("exit", resolve)).catch(() => {})
  }
}

/**
 * Start the loopback S3 stand-in as a **separate process**.
 *
 * It must not run in this process: the CMS orchestrator uses `spawnSync` for
 * `payload migrate` and the seed, which blocks the Node event loop. An
 * in-process server would stop answering the adapter's PUTs while the seed is
 * still uploading them.
 */
async function startS3Server() {
  const child = spawn(
    process.execPath,
    [path.join(projectRoot, "scripts", "s3-test-server.mjs")],
    {
      cwd: projectRoot,
      env: { ...baseEnv, S3_TEST_HOST: hostname, S3_TEST_PORT: String(S3_PORT) },
      stdio: ["ignore", "pipe", "pipe"],
    }
  )
  let stderr = ""
  child.stderr?.setEncoding("utf8")
  child.stderr?.on("data", (chunk) => {
    stderr = (stderr + chunk).slice(-20_000)
  })
  child.stdout?.setEncoding("utf8")

  const url = await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`the loopback S3 server did not start within 10s\n${stderr}`)),
      10_000
    )
    let stdout = ""
    child.stdout?.on("data", (chunk) => {
      stdout += chunk
      const match = /\[s3-test\] listening on (http:\/\/\S+)/u.exec(stdout)
      if (!match) return
      clearTimeout(timer)
      resolve(match[1])
    })
    child.once("exit", (code) => {
      clearTimeout(timer)
      reject(new Error(`the loopback S3 server exited (code ${code})\n${stderr}`))
    })
  })

  return { child, url }
}

/** Stop the loopback S3 process, escalating to SIGKILL. */
async function stopS3Server(s3Server) {
  if (!s3Server || s3Server.child.exitCode !== null || s3Server.child.signalCode !== null) return
  s3Server.child.kill("SIGTERM")
  const stopped = await Promise.race([
    new Promise((resolve) => s3Server.child.once("exit", () => resolve(true))),
    delay(3_000).then(() => false),
  ])
  if (!stopped && s3Server.child.exitCode === null && s3Server.child.signalCode === null) {
    s3Server.child.kill("SIGKILL")
    await new Promise((resolve) => s3Server.child.once("exit", resolve)).catch(() => {})
  }
}

/**
 * Build the app once, from a clean `.next`, in the hermetic build environment.
 * Both servers below boot from this one artifact.
 */
function buildOnce() {
  log("rm -rf .next && npm run build (hermetic: CONTENT_SOURCE=cms, no database)")
  fs.rmSync(NEXT_DIR, { recursive: true, force: true })
  runScript("build", { env: buildEnv })
}

/**
 * #109 — a weak `PAYLOAD_SECRET` must stop the CMS from initializing.
 *
 * The zero-argument `/api/health` route only *inspects* configuration, so it
 * answers while the CMS itself refuses to load; the admin/API surface is the
 * observable refusal: it never serves a session, and the server log carries the
 * secret-free rule text. The hermetic build just performed with no secret at
 * all is the build-phase half of the same contract.
 */
async function assertWeakSecretRefused({ label, value }) {
  const port = await freePort()
  const baseUrl = `http://${hostname}:${port}`
  log(
    `booting the CMS with a ${label} PAYLOAD_SECRET on ${baseUrl} (the CMS must refuse)`
  )
  let stderr = ""
  const server = spawn(
    process.execPath,
    [nextBin, "start", "-p", String(port), "-H", hostname],
    {
      cwd: projectRoot,
      stdio: ["ignore", "ignore", "pipe"],
      env: {
        ...baseEnv,
        ...cmsEnv,
        PAYLOAD_SECRET: value,
        NEXT_PUBLIC_SERVER_URL: baseUrl,
      },
    }
  )
  server.stderr?.setEncoding("utf8")
  server.stderr?.on("data", (chunk) => {
    stderr = (stderr + chunk).slice(-40_000)
  })

  try {
    const deadline = Date.now() + READINESS_TIMEOUT_MS
    let health = null
    while (Date.now() < deadline) {
      if (server.exitCode !== null || server.signalCode !== null) {
        throw new Error(
          `the weak-secret server exited before answering (code ${server.exitCode})\n${stderr}`
        )
      }
      try {
        const response = await fetch(`${baseUrl}/api/health`, {
          signal: AbortSignal.timeout(2_000),
        })
        health = { status: response.status, body: await response.json() }
        break
      } catch {
        await delay(250)
      }
    }
    if (!health) {
      throw new Error(`the weak-secret server never answered /api/health\n${stderr}`)
    }
    if (health.status !== 503 || health.body?.checks?.config !== "error") {
      throw new Error(
        `a weak PAYLOAD_SECRET must fail the health config check, got ${health.status} ${JSON.stringify(health.body)}`
      )
    }

    // Better Auth owns staff credentials now: the sign-in endpoint must be
    // unreachable while the configuration refuses to initialize.
    const login = await fetch(`${baseUrl}/api/auth/sign-in/email`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept-Language": "fr",
        Origin: baseUrl,
      },
      body: JSON.stringify({
        email: "developpeur@hay2010.test",
        password: "not-the-password",
      }),
    })
    if (login.status < 500) {
      throw new Error(
        `the CMS served a login route with a weak PAYLOAD_SECRET (status ${login.status})`
      )
    }

    const rule =
      "PAYLOAD_SECRET must be at least 32 characters long and use at least 12 different characters."
    const logDeadline = Date.now() + 10_000
    while (Date.now() < logDeadline && !stderr.includes(rule)) await delay(100)
    if (!stderr.includes(rule)) {
      throw new Error(`the refusal log did not carry the rule text\n${stderr}`)
    }
    if (stderr.includes(value)) {
      throw new Error("the refusal log echoed the rejected secret")
    }
    log(
      `ok — ${label} PAYLOAD_SECRET refused: login ${login.status}, health config error, rule logged`
    )
  } finally {
    await stopServer(server)
  }
}

/** Remove the disposable database, uploads and (on success) the builds. */
function cleanup({ keepBuild }) {
  run("docker", ["rm", "-f", PG_CONTAINER], { capture: true })
  fs.rmSync(MEDIA_DIR, { recursive: true, force: true })
  if (!keepBuild) fs.rmSync(NEXT_DIR, { recursive: true, force: true })
}

/**
 * The committed migration must be environment-independent: `_objectkey` is in
 * the schema even though CI/dev without R2 sets no `S3_BUCKET` (the storage
 * plugin's `alwaysInsertFields`). A database migrated without that column
 * fails at the first upload once S3 is enabled.
 */
function assertSchemaIsStorageIndependent() {
  log("checking the committed migration keeps the storage column in every environment")
  const migrationsDir = path.join(projectRoot, "migrations")
  const files = fs.existsSync(migrationsDir)
    ? fs.readdirSync(migrationsDir).filter((file) => file.endsWith(".ts"))
    : []
  if (!files.length) throw new Error("no committed migration found in migrations/")
  const sql = files.map((file) => fs.readFileSync(path.join(migrationsDir, file), "utf8")).join("\n")
  if (!sql.includes("_objectkey")) {
    throw new Error(
      "the committed migration does not create media._objectkey — regenerate it with the S3 plugin fields enabled"
    )
  }
}

/**
 * Capture the P1 route matrix under one provider.
 * @param {NodeJS.ProcessEnv} env
 * @param {string} baseUrl
 * @param {string} label
 * @param {string} captureFile
 */
async function captureProviderMatrix(env, baseUrl, label, captureFile) {
  const running = await startServer(env, baseUrl, label)
  try {
    log(`capturing the P1 route matrix from ${baseUrl} (${label})`)
    const matrix = await captureMatrix(baseUrl)
    fs.mkdirSync(path.dirname(captureFile), { recursive: true })
    fs.writeFileSync(captureFile, JSON.stringify(matrix, null, 2))
    return matrix
  } finally {
    await stopServer(running.server)
  }
}

async function main() {
  for (const baseUrl of [fixtureBaseUrl, cmsBaseUrl]) {
    if (await isPortServing(baseUrl)) {
      throw new Error(
        `something is already serving ${baseUrl}; stop it or set the TEST_CMS_*_PORT variables to other 31xx ports`
      )
    }
  }
  const docker = run("docker", ["version", "--format", "{{.Server.Version}}"], { capture: true })
  if (docker.status !== 0) throw new Error("Docker is not available; `npm run test:cms` needs a disposable Postgres")

  /** @type {Awaited<ReturnType<typeof startS3Server>> | null} */
  let s3Server = null
  /** @type {import("node:child_process").ChildProcess | null} */
  let server = null
  let failed = false

  try {
    try {
      s3Server = await startS3Server()
    } catch (error) {
      throw new Error(
        `could not start the loopback S3 test server on ${hostname}:${S3_PORT}; ` +
          `stop whatever is using it or set TEST_CMS_S3_PORT. ${error instanceof Error ? error.message : error}`
      )
    }
    log(`started the loopback S3 test server on ${s3Server.url} (bucket ${S3_BUCKET})`)

    assertSchemaIsStorageIndependent()

    // A previous crashed run can leave the local uploads behind; the seed names
    // its files deterministically, so Payload would suffix them (-1) and the
    // filename assertions would no longer match. Start from an empty upload dir.
    fs.rmSync(MEDIA_DIR, { recursive: true, force: true })

    // 0. One hermetic build, before any database exists. Both servers below boot
    //    from this exact artifact, so a fixture page baked into it would fail the
    //    CMS half of the parity comparison.
    buildOnce()

    // 0b. The build above proves `next build` runs with no secret at all; these
    //     prove a running CMS refuses both sides of the #109 floor.
    for (const weak of [
      // 32 characters, one distinct character.
      { label: "low-variety", value: "a".repeat(32) },
      // Enough variety, one character too short.
      { label: "too-short", value: "runtime-cms-unit-secret-4f8a1c0" },
    ]) {
      await assertWeakSecretRefused(weak)
    }

    startPostgres()

    await waitForPostgres()

    // 1. migrations from an empty database — the documented one-command setup.
    runScript("migrate", { env: cmsEnv })
    const status = runScript("migrate:status", { env: cmsEnv, capture: true })
    const statusOutput = `${status.stdout}${status.stderr}`
    if (!/Ran[\s\S]*Yes|Yes[\s\S]*Ran/u.test(statusOutput.replace(/\u001b\[[0-9;]*m/gu, ""))) {
      throw new Error(`migrate:status did not report a ran migration:\n${statusOutput}`)
    }
    // Re-running must be a no-op: migrations are forward-only and applied once.
    runScript("migrate", { env: cmsEnv })

    // 2. idempotent seed — the fixture corpus; a second run must be a no-op.
    runScript("seed", { env: cmsEnv })
    const secondSeed = runScript("seed", { env: cmsEnv, capture: true })
    if (!`${secondSeed.stdout}${secondSeed.stderr}`.includes("déjà")) {
      throw new Error("the seed is not idempotent: the second run did not report existing records")
    }

    // 3. fixture-vs-CMS parity on the P1 route matrix, from the single build.
    // The parity captures are kept under `.next/parity/` so a failure can be
    // diffed, and removed with the build on success.
    const fixtureMatrix = await captureProviderMatrix(
      fixtureEnv,
      fixtureBaseUrl,
      "fixture provider, p1 scenario",
      path.join(PARITY_DIR, "fixture-matrix.json")
    )

    fs.mkdirSync(PARITY_DIR, { recursive: true })
    const running = await startServer(cmsEnv, cmsBaseUrl, "CMS provider, seeded database")
    server = running.server

    log(`capturing the P1 route matrix from ${cmsBaseUrl} (CMS provider)`)
    const cmsMatrix = await captureMatrix(cmsBaseUrl)
    fs.writeFileSync(path.join(PARITY_DIR, "cms-matrix.json"), JSON.stringify(cmsMatrix, null, 2))

    log("comparing fixture and CMS route matrices")
    const parity = compareMatrices(fixtureMatrix, cmsMatrix)
    console.log(
      `[cms-test] parity OK — ${parity.routes} routes (${parity.openRoutes} published, ${parity.gatedRoutes} gated), ` +
        `${parity.sitemapPaths.length} sitemap URLs identical under both providers`
    )

    // 4. HTTP assertions against the CMS server (they mutate the seeded corpus,
    // which is why the parity phase runs first).
    log(`running tests/cms against ${cmsBaseUrl}`)
    const tests = run(
      process.execPath,
      [
        vitestBin,
        "run",
        "--config",
        "vitest.cms.config.ts",
        "--exclude",
        "tests/cms/client-auth.test.ts",
      ],
      {
        env: {
          ...cmsEnv,
          CMS_TEST_BASE_URL: cmsBaseUrl,
          CMS_TEST_S3_URL: s3Server.url,
          CMS_TEST_S3_BUCKET: S3_BUCKET,
          CMS_TEST_S3_PUBLIC_URL: S3_PUBLIC_URL,
        },
      }
    )
    if (tests.status !== 0) throw new Error("tests/cms failed")

    // 5. Espace client CMS acceptance tests (#182): boot the same build with
    //    SITE_ENV=staging, CLIENT_PORTAL_SOURCE=fixture and a distinct
    //    CLIENT_AUTH_SECRET against the same Postgres container.
    await stopServer(server)
    server = null
    const clientCmsEnv = {
      ...cmsEnv,
      SITE_ENV: "staging",
      CLIENT_PORTAL_SOURCE: "fixture",
      CLIENT_AUTH_SECRET,
    }
    const clientRunning = await startServer(
      clientCmsEnv,
      cmsBaseUrl,
      "CMS provider, Espace client enabled (staging)"
    )
    server = clientRunning.server
    log(`running tests/cms/client-auth.test.ts against ${cmsBaseUrl}`)
    const clientTests = run(
      process.execPath,
      [
        vitestBin,
        "run",
        "--config",
        "vitest.cms.config.ts",
        "tests/cms/client-auth.test.ts",
      ],
      {
        env: {
          ...clientCmsEnv,
          CMS_TEST_BASE_URL: cmsBaseUrl,
          CMS_TEST_S3_URL: s3Server.url,
          CMS_TEST_S3_BUCKET: S3_BUCKET,
          CMS_TEST_S3_PUBLIC_URL: S3_PUBLIC_URL,
        },
      }
    )
    if (clientTests.status !== 0)
      throw new Error("tests/cms/client-auth.test.ts failed")
  } catch (error) {
    failed = true
    throw error
  } finally {
    await stopServer(server)
    cleanup({ keepBuild: failed })
    await stopS3Server(s3Server)
  }
}

main()
  .then(() => {
    log("CMS verification passed — parity, HTTP suite, disposable container and uploads removed")
    process.exitCode = 0
  })
  .catch((error) => {
    log("CMS verification FAILED")
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
