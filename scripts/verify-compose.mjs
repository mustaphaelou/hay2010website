#!/usr/bin/env node
/**
 * Verify the #76 production Compose stack at its highest external seam.
 *
 * Default mode needs only the Compose CLI (no daemon): it proves that
 * `docker compose config` rejects every missing core secret, resolves the
 * derived and overridden DATABASE_URL, propagates SOURCE_COMMIT into
 * APP_VERSION, keeps the migrator behind its profile and resolves the expected
 * ports, links, restart policies and volume.
 *
 * `--live` additionally builds both Dockerfile targets, boots an ephemeral
 * stack under an isolated project name, waits for Postgres and web readiness,
 * applies migrations once via the opt-in profile, checks /api/health and
 * /admin/login from inside the web container, then removes containers AND the
 * volume. It needs a running Docker daemon (GitHub's ARM64 runner has one).
 *
 * Every Compose invocation uses `--env-file`, not inline shell variables, so
 * the same command works from WSL with the Windows Docker Desktop CLI and in
 * CI. Test values are deliberately obvious non-secrets and never logged.
 *
 * The structural assertions intentionally mirror tests/architecture.test.ts:
 * that guard reads the YAML source in the Docker-free merge gate, while these
 * assertions read Compose's *resolved* config, which is a different contract.
 */
import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const composeFile = path.join(root, "docker-compose.yml")
const project = `hay2010-verify-${process.pid}`
const live = process.argv.includes("--live")
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hay2010-compose-"))
process.on("exit", () => fs.rmSync(tmp, { recursive: true, force: true }))

const CORE_SECRETS = [
  "POSTGRES_PASSWORD",
  "PAYLOAD_SECRET",
  "NEXT_SERVER_ACTIONS_ENCRYPTION_KEY",
  "NEXT_PUBLIC_SERVER_URL",
]
const BASE = {
  POSTGRES_USER: "hay2010",
  POSTGRES_DB: "hay2010",
  POSTGRES_PASSWORD: "verify-url-safe-password",
  PAYLOAD_SECRET: "verify-only-not-a-secret",
  NEXT_SERVER_ACTIONS_ENCRYPTION_KEY: "verify-only-not-a-secret",
  NEXT_PUBLIC_SERVER_URL: "https://staging.example.test",
}

/** @param {string} label */
function ok(label) {
  console.log(`ok — ${label}`)
}

/** @param {string} message */
function fail(message) {
  throw new Error(message)
}

/** @param {boolean} condition @param {string} message */
function check(condition, message) {
  if (!condition) fail(message)
  ok(message)
}

/**
 * @param {string} name
 * @param {Record<string, string>} [overrides]
 * @param {string[]} [omit]
 * @returns {string} path to a private env file for this scenario
 */
function envFile(name, overrides = {}, omit = []) {
  const values = { ...BASE, ...overrides }
  for (const key of omit) delete values[key]
  const file = path.join(tmp, `${name}.env`)
  fs.writeFileSync(
    file,
    Object.entries(values)
      .map(([key, value]) => `${key}=${value}`)
      .join("\n") + "\n",
    { mode: 0o600 }
  )
  return file
}

/**
 * @param {string} env
 * @param {string[]} args
 * @param {import("node:child_process").SpawnSyncOptions} [options]
 */
function compose(env, args, options = {}) {
  return spawnSync(
    "docker",
    ["compose", "-p", project, "--env-file", env, "-f", composeFile, ...args],
    { encoding: "utf8", ...options }
  )
}

/**
 * @param {string} env
 * @param {string[]} args
 * @param {string} label
 * @returns {string} stdout
 */
function mustPass(env, args, label, options = {}) {
  const result = compose(env, args, options)
  if (result.status !== 0) {
    fail(
      `${label} failed (exit ${result.status}):\n${result.stderr || result.stdout}`
    )
  }
  return (result.stdout ?? "").trim()
}

/**
 * @param {string} env
 * @param {string[]} args
 * @param {string} needle
 * @param {string} label
 */
function mustFail(env, args, needle, label) {
  const result = compose(env, args)
  if (result.status === 0)
    fail(`${label}: Compose unexpectedly accepted the config`)
  if (!(result.stderr + result.stdout).includes(needle)) {
    fail(
      `${label}: expected the error to name "${needle}", got:\n${result.stderr}`
    )
  }
  ok(label)
}

/** @param {string} env */
function config(env) {
  return JSON.parse(
    mustPass(env, ["config", "--format", "json"], "resolve Compose config")
  )
}

/**
 * Wait until a container's Docker healthcheck reports healthy.
 * @param {string} service
 */
function waitHealthy(service) {
  const id = mustPass(
    path.join(tmp, "live.env"),
    ["ps", "-q", service],
    `locate the ${service} container`
  )
  if (!id) fail(`${service} has no running container`)
  const deadline = Date.now() + 180_000
  while (Date.now() < deadline) {
    const status = execFileSync(
      "docker",
      ["inspect", "--format", "{{.State.Health.Status}}", id],
      { encoding: "utf8" }
    ).trim()
    if (status === "healthy") return ok(`${service} is healthy`)
    if (status === "unhealthy") fail(`${service} became unhealthy`)
    execFileSync("sleep", ["2"])
  }
  fail(`${service} did not become healthy within 180s`)
}

/** Run a node probe inside the web container and return its stdout. */
function probeWeb(expression) {
  const result = compose(
    path.join(tmp, "live.env"),
    ["exec", "-T", "web", "node", "-e", expression],
    { stdio: ["ignore", "pipe", "pipe"] }
  )
  if (result.status !== 0)
    fail(`web probe failed:\n${result.stderr || result.stdout}`)
  return result.stdout.trim()
}

function verifyConfig() {
  const complete = envFile("complete")
  const resolved = config(complete)
  const all = JSON.parse(
    mustPass(
      complete,
      ["--profile", "migrate", "config", "--format", "json"],
      "resolve profiled Compose config"
    )
  )

  for (const variable of CORE_SECRETS) {
    mustFail(
      envFile(`missing-${variable}`, {}, [variable]),
      ["config"],
      variable,
      `missing ${variable} is rejected with a clear error`
    )
  }

  const services = all.services ?? {}
  check(
    Object.keys(resolved.services ?? {})
      .sort()
      .join(",") === "hay2010-postgres,web",
    "the default config excludes the profiled migrator"
  )
  check(
    Object.keys(services).sort().join(",") === "hay2010-postgres,migrator,web",
    "--profile migrate includes the one-shot migrator"
  )

  check(
    services.web.environment.DATABASE_URL ===
      "postgres://hay2010:verify-url-safe-password@hay2010-postgres:5432/hay2010",
    "DATABASE_URL is derived from the POSTGRES_* values when unset"
  )
  const custom = "postgres://custom:secret@db.example.test:5432/custom"
  const overridden = config(envFile("override", { DATABASE_URL: custom }))
  check(
    overridden.services.web.environment.DATABASE_URL === custom,
    "an explicit DATABASE_URL overrides the derived value"
  )

  const fromCommit = config(envFile("commit", { SOURCE_COMMIT: "abc123def" }))
  check(
    fromCommit.services.web.build.args.APP_VERSION === "abc123def" &&
      fromCommit.services.web.environment.APP_VERSION === "abc123def",
    "SOURCE_COMMIT becomes APP_VERSION at build time and runtime"
  )
  check(
    Object.keys(services.web.build.args ?? {}).join(",") === "APP_VERSION",
    "web passes only APP_VERSION as a build argument"
  )
  check(
    !("NEXT_PUBLIC_SERVER_URL" in (services.web.build.args ?? {})),
    "the site origin is never a build argument: one image serves every origin"
  )
  check(
    Object.keys(services.migrator.build.args ?? {}).length === 0,
    "the migrator target takes zero build arguments"
  )
  check(
    services.web.environment.NEXT_PUBLIC_SERVER_URL ===
      "https://staging.example.test",
    "the runtime environment anchor still requires NEXT_PUBLIC_SERVER_URL"
  )
  const fromOverride = config(
    envFile("version", { SOURCE_COMMIT: "abc123def", APP_VERSION: "v1.2.3" })
  )
  check(
    fromOverride.services.web.build.args.APP_VERSION === "v1.2.3",
    "an explicit APP_VERSION wins over SOURCE_COMMIT"
  )

  check(
    services["hay2010-postgres"].image === "postgres:17-alpine",
    "the production database is pinned to PostgreSQL 17 Alpine"
  )
  check(
    !("container_name" in services.web) &&
      !("container_name" in services["hay2010-postgres"]) &&
      !("container_name" in services.migrator),
    "no container name is hardcoded"
  )
  check(
    !("ports" in services.web) && !("ports" in services["hay2010-postgres"]),
    "web and Postgres publish no host port"
  )
  check(
    JSON.stringify(services.web.expose ?? []).includes("3000"),
    "web exposes only the internal port 3000"
  )
  check(
    services.web.depends_on?.["hay2010-postgres"]?.condition ===
      "service_healthy",
    "web waits for a healthy database"
  )
  check(
    services.web.healthcheck === undefined,
    "web inherits the Dockerfile HEALTHCHECK"
  )
  check(
    JSON.stringify(
      services["hay2010-postgres"].healthcheck?.test ?? ""
    ).includes("pg_isready"),
    "Postgres has a native readiness probe"
  )
  check(
    Object.keys(resolved.volumes ?? {}).join(",") === "postgres_data" &&
      !("volumes" in services.web),
    "only the Postgres data volume persists and web stays ephemeral"
  )
}

function verifyLive(env) {
  console.log("\n[live] building and booting the ephemeral stack…")
  const foreground = { stdio: "inherit" }
  mustPass(
    env,
    ["--profile", "migrate", "build", "web", "migrator"],
    "build both Dockerfile targets",
    foreground
  )
  ok("both Dockerfile targets built")

  try {
    mustPass(
      env,
      ["up", "-d", "hay2010-postgres"],
      "start Postgres",
      foreground
    )
    waitHealthy("hay2010-postgres")

    mustPass(
      env,
      ["--profile", "migrate", "run", "--rm", "migrator"],
      "apply migrations once",
      foreground
    )
    ok("migrations applied once through the opt-in profile")

    mustPass(env, ["up", "-d", "web"], "start web", foreground)
    waitHealthy("web")

    const health = JSON.parse(
      probeWeb(
        "fetch('http://127.0.0.1:3000/api/health').then(r=>r.text()).then(t=>{console.log(t)})" +
          ".catch(e=>{console.error(e);process.exit(1)})"
      )
    )
    check(
      health.status === "ok" && health.checks?.database === "ok",
      "/api/health reports an ok app and a live database check"
    )
    check(
      health.version === "verify-sha",
      "/api/health reports the APP_VERSION build arg of the deployed release"
    )

    // The migrator derives from the `deps` stage (#80): its image must carry no
    // Next.js build output at all, which proves `next build` never ran for it.
    mustPass(
      path.join(tmp, "live.env"),
      [
        "--profile",
        "migrate",
        "run",
        "--rm",
        "--no-deps",
        "--entrypoint",
        "sh",
        "migrator",
        "-c",
        "test ! -e /app/.next && test ! -e /app/server.js",
      ],
      "the migrator image carries no Next.js build output",
      { stdio: "inherit" }
    )

    const login = probeWeb(
      "fetch('http://127.0.0.1:3000/admin/login').then(r=>{console.log(r.status);process.exit(r.ok?0:1)})" +
        ".catch(e=>{console.error(e);process.exit(1)})"
    )
    check(login === "200", "the Payload back-office login route answers 200")
  } finally {
    mustPass(env, ["down", "-v", "--remove-orphans"], "teardown", foreground)
    ok("ephemeral stack and its volume removed")
  }
}

async function main() {
  verifyConfig()
  if (live) {
    // A stable env path lets the live helpers reuse the exact config tested above.
    // A fixed APP_VERSION proves the build arg reaches /api/health at runtime.
    envFile("live", { APP_VERSION: "verify-sha" })
    verifyLive(path.join(tmp, "live.env"))
  }
  console.log("\nCompose verification passed.")
}

main().catch((error) => {
  console.error(`\n[verify-compose] ${error.message}`)
  process.exitCode = 1
})
