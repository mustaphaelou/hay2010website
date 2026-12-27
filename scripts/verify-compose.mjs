#!/usr/bin/env node
/**
 * Verify the #76 production Compose stack at its highest external seam.
 *
 * Default mode needs only the Compose CLI (no daemon): it proves that
 * `docker compose config` rejects every missing core secret, resolves the
 * derived and overridden DATABASE_URL, propagates SOURCE_COMMIT into
 * APP_VERSION, runs the one-shot migrator before web in the default stack,
 * keeps the public proxy behind its profile, and resolves the expected ports,
 * links, restart policies and volumes.
 *
 * `--live` additionally builds both Dockerfile targets, boots an ephemeral
 * stack under an isolated project name, proves that an empty database
 * (`schema: "missing"`) and a behind-schema database (`schema: "pending"`) are
 * both reported unhealthy, then runs `docker compose up -d` to prove `migrator`
 * runs automatically before `web`, validates the public proxy configuration,
 * checks /api/health and /admin/login from inside the web container, then
 * removes containers AND the volume. It needs a running Docker daemon (GitHub's
 * ARM64 runner has one).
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
  "BETTER_AUTH_SECRET",
  "NEXT_SERVER_ACTIONS_ENCRYPTION_KEY",
  "NEXT_PUBLIC_SERVER_URL",
]
const BASE = {
  POSTGRES_USER: "hay2010",
  POSTGRES_DB: "hay2010",
  POSTGRES_PASSWORD: "verify-url-safe-password",
  // The #109 runtime floor: 32+ characters from 12+ different characters.
  PAYLOAD_SECRET: "verify-compose-placeholder-not-a-secret",
  BETTER_AUTH_SECRET: "verify-compose-better-auth-placeholder-secret",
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
 *
 * `tolerateUnhealthy` is for the live stack's deliberate pre-migration boot:
 * `web` is *expected* to be unhealthy there, so a status that has already
 * flipped must not abort the wait once the migrator has run.
 * @param {string} service
 * @param {{ tolerateUnhealthy?: boolean }} [options]
 */
function waitHealthy(service, { tolerateUnhealthy = false } = {}) {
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
    if (status === "unhealthy" && !tolerateUnhealthy)
      fail(`${service} became unhealthy`)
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

/**
 * Read the effective HostConfig of a running service container (#112).
 *
 * `docker compose config` proves the YAML resolves; `docker inspect` proves the
 * daemon actually applied the drop and the limits to the booted container.
 * @param {string} service
 */
function inspectHostConfig(service) {
  const id = mustPass(
    path.join(tmp, "live.env"),
    ["ps", "-q", service],
    `locate the ${service} container`
  )
  if (!id) fail(`${service} has no running container`)
  return JSON.parse(
    execFileSync(
      "docker",
      ["inspect", "--format", "{{json .HostConfig}}", id],
      { encoding: "utf8" }
    )
  )
}

/**
 * Poll a node probe inside the web container until it answers.
 *
 * The live stack starts `web` *before* migrations on purpose, so the first
 * answers are expected to be 503 — or connection refusals while Next boots.
 * @param {string} env
 * @param {string} expression
 * @param {string} label
 */
function probeWebEventually(env, expression, label) {
  const deadline = Date.now() + 120_000
  let last = ""
  while (Date.now() < deadline) {
    const result = compose(
      env,
      ["exec", "-T", "web", "node", "-e", expression],
      { stdio: ["ignore", "pipe", "pipe"] }
    )
    if (result.status === 0 && result.stdout.trim()) return result.stdout.trim()
    last = (result.stderr || result.stdout || "").trim().split("\n").pop() ?? ""
    execFileSync("sleep", ["2"])
  }
  fail(`${label}: web never answered the probe (${last})`)
}

/** A probe that prints the health JSON and exits 0 whenever it got an answer. */
const HEALTH_PROBE =
  "fetch('http://127.0.0.1:3000/api/health').then(r=>r.json())" +
  ".then(b=>console.log(JSON.stringify(b)))"

function verifyConfig() {
  const complete = envFile("complete")
  const resolved = config(complete)
  const publicProfiled = JSON.parse(
    mustPass(
      complete,
      ["--profile", "public", "config", "--format", "json"],
      "resolve public-profile Compose config"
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

  const services = resolved.services ?? {}
  check(
    Object.keys(services)
      .sort()
      .join(",") === "hay2010-postgres,migrator,web",
    "the default config includes the one-shot migrator and excludes the profiled proxy"
  )
  check(
    Object.keys(publicProfiled.services ?? {})
      .sort()
      .join(",") === "hay2010-postgres,migrator,proxy,web",
    "--profile public resolves the complete bare-VPS stack"
  )
  check(
    services.migrator.profiles === undefined &&
      services.migrator.restart === "no",
    "migrator runs in the default stack, one-shot and non-restarting"
  )
  check(
    services.web.depends_on?.migrator?.condition ===
      "service_completed_successfully",
    "web waits for migrator to complete successfully"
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
  check(
    services.web.environment.CLIENT_PORTAL_SOURCE === "disabled",
    "the Espace client defaults to disabled when CLIENT_PORTAL_SOURCE is unset"
  )
  check(
    services.web.environment.CLIENT_AUTH_SECRET === "" &&
      services.web.environment.ODOO_URL === "" &&
      services.web.environment.ODOO_DATABASE === "" &&
      services.web.environment.ODOO_API_KEY === "",
    "the Espace client secret and Odoo connection stay optional pass-throughs"
  )
  const portalEnv = envFile("client-portal", {
    CLIENT_PORTAL_SOURCE: "odoo",
    CLIENT_AUTH_SECRET: "verify-only-client-auth-secret",
    ODOO_URL: "https://odoo.internal.example",
    ODOO_DATABASE: "hay2010_portal",
    ODOO_API_KEY: "verify-only-odoo-key",
  })
  const portal = config(portalEnv)
  check(
    portal.services.web.environment.CLIENT_PORTAL_SOURCE === "odoo" &&
      portal.services.web.environment.CLIENT_AUTH_SECRET ===
        "verify-only-client-auth-secret" &&
      portal.services.web.environment.ODOO_URL ===
        "https://odoo.internal.example" &&
      portal.services.web.environment.ODOO_DATABASE === "hay2010_portal" &&
      portal.services.web.environment.ODOO_API_KEY === "verify-only-odoo-key",
    "CLIENT_PORTAL_SOURCE=odoo and its Odoo connection pass through to web"
  )
  check(
    JSON.stringify(portal.services.migrator.environment) ===
      JSON.stringify(portal.services.web.environment),
    "the migrator receives the same Espace client environment as web"
  )
  const fromOverride = config(
    envFile("version", { SOURCE_COMMIT: "abc123def", APP_VERSION: "v1.2.3" })
  )
  check(
    fromOverride.services.web.build.args.APP_VERSION === "v1.2.3",
    "an explicit APP_VERSION wins over SOURCE_COMMIT"
  )

  check(
    /^postgres:17-alpine@sha256:[0-9a-f]{64}$/.test(
      services["hay2010-postgres"].image ?? ""
    ),
    "the production database is pinned to a PostgreSQL 17 Alpine digest"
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

  // #112: hardening must survive Compose resolution, not just exist in the
  // YAML. `config --format json` reports the effective values (memory in bytes,
  // CPU as a number), which is what the daemon receives on the Compose path.
  for (const name of ["web", "migrator"]) {
    const service = services[name]
    check(
      JSON.stringify(service.cap_drop ?? []) === '["ALL"]',
      `${name} resolves with every Linux capability dropped`
    )
    check(
      (service.security_opt ?? []).includes("no-new-privileges:true"),
      `${name} resolves with no-new-privileges:true`
    )
    check(
      Number(service.cpus) >= 0.25 && Number(service.cpus) <= 2,
      `${name} resolves a CPU limit between 0.25 and 2 cores`
    )
    check(
      Number(service.mem_limit) >= 256 * 1024 ** 2 &&
        Number(service.mem_limit) <= 2 * 1024 ** 3,
      `${name} resolves a memory limit between 256 MiB and 2 GiB`
    )
  }

  const proxyPorts = publicProfiled.services?.proxy?.ports ?? []
  const publishes = (published, target, protocol = "tcp") =>
    proxyPorts.some(
      (port) =>
        String(port.published) === String(published) &&
        port.target === target &&
        (port.protocol ?? "tcp") === protocol
    )
  check(
    publishes(80, 80) && publishes(443, 443) && publishes(443, 443, "udp"),
    "the public proxy publishes HTTP and HTTPS (TCP + HTTP/3 UDP)"
  )
  check(
    publicProfiled.services.proxy.environment?.SITE_DOMAIN === "",
    "SITE_DOMAIN stays optional so the default Coolify config still resolves"
  )
  const caddyfile = fs.readFileSync(
    path.join(root, "deploy", "Caddyfile"),
    "utf8"
  )
  check(
    /reverse_proxy\s+web:3000/.test(caddyfile),
    "the proxy forwards to web:3000 over the Compose network"
  )
  check(
    /health_uri\s+\/api\/health/.test(caddyfile),
    "the proxy takes an unhealthy web out of rotation"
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
    "the default stack persists only Postgres data; web stays ephemeral"
  )
  check(
    Object.keys(publicProfiled.volumes ?? {})
      .sort()
      .join(",") === "caddy_config,caddy_data,postgres_data",
    "the public profile adds only the Caddy state volumes"
  )
}

function verifyLive(env) {
  console.log("\n[live] building and booting the ephemeral stack…")
  const foreground = { stdio: "inherit" }
  mustPass(
    env,
    ["build", "web", "migrator"],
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

    // Boot web BEFORE it is migrated: the half-ready guard must report it
    // unhealthy instead of letting a healthy container serve 404s.
    mustPass(
      env,
      ["up", "-d", "--no-deps", "web"],
      "start web before migrations",
      foreground
    )
    const unmigrated = JSON.parse(
      probeWebEventually(env, HEALTH_PROBE, "unmigrated stack")
    )
    check(
      unmigrated.status === "error" &&
        unmigrated.checks?.database === "ok" &&
        unmigrated.checks?.schema === "missing",
      "an unmigrated database is reported unhealthy, not silently ready"
    )

    // Seed all but the last committed migration to prove a behind-schema DB
    // fails closed with `checks.schema: "pending"` rather than false 200.
    const indexSource = fs.readFileSync(
      path.join(root, "migrations", "index.ts"),
      "utf8"
    )
    const allMigrations = [
      ...indexSource.matchAll(/\bname:\s*['"]([^'"]+)['"]/g),
    ].map((match) => match[1])
    const pendingSql = [
      "CREATE TABLE public.payload_migrations (id serial PRIMARY KEY, name varchar, batch numeric, updated_at timestamptz DEFAULT now() NOT NULL, created_at timestamptz DEFAULT now() NOT NULL);",
      "CREATE TABLE public.users (id serial PRIMARY KEY);",
      ...allMigrations
        .slice(0, -1)
        .map(
          (name) =>
            `INSERT INTO public.payload_migrations (name, batch) VALUES ('${name}', 1);`
        ),
    ].join("\n")
    const seedResult = compose(
      env,
      [
        "exec",
        "-T",
        "hay2010-postgres",
        "psql",
        "-U",
        "hay2010",
        "-d",
        "hay2010",
        "-v",
        "ON_ERROR_STOP=1",
      ],
      { input: `${pendingSql}\n` }
    )
    if (seedResult.status !== 0) {
      fail(`seed pending schema failed:\n${seedResult.stderr || seedResult.stdout}`)
    }
    const pending = JSON.parse(
      probeWebEventually(env, HEALTH_PROBE, "behind-schema stack")
    )
    check(
      pending.status === "error" &&
        pending.checks?.database === "ok" &&
        pending.checks?.schema === "pending",
      "a behind-schema database is reported unhealthy with checks.schema=pending"
    )

    const resetResult = compose(env, [
      "exec",
      "-T",
      "hay2010-postgres",
      "psql",
      "-U",
      "hay2010",
      "-d",
      "hay2010",
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      "DROP TABLE public.users, public.payload_migrations;",
    ])
    if (resetResult.status !== 0) {
      fail(`reset temp schema failed:\n${resetResult.stderr || resetResult.stdout}`)
    }
    mustPass(env, ["rm", "-sf", "web"], "stop pre-migration web", foreground)

    // Normal `docker compose up -d` must run `migrator` before starting `web`.
    mustPass(env, ["up", "-d"], "boot default stack with automatic migrator", foreground)
    ok("migrations applied automatically before web started")

    waitHealthy("web", { tolerateUnhealthy: true })

    // #112: prove the daemon applied the hardening to the booted container, not
    // merely that Compose resolved it.
    const webHost = inspectHostConfig("web")
    check(
      (webHost.CapDrop ?? []).join(",") === "ALL",
      "the running web container drops every Linux capability"
    )
    check(
      (webHost.SecurityOpt ?? []).includes("no-new-privileges:true"),
      "the running web container forbids privilege escalation"
    )
    check(
      webHost.Memory >= 256 * 1024 ** 2 && webHost.Memory <= 2 * 1024 ** 3,
      "the running web container carries a memory limit"
    )
    check(
      webHost.NanoCpus >= 0.25e9 && webHost.NanoCpus <= 2e9,
      "the running web container carries a CPU limit"
    )

    const health = JSON.parse(
      probeWebEventually(env, HEALTH_PROBE, "migrated stack")
    )
    check(
      health.status === "ok" &&
        health.checks?.database === "ok" &&
        health.checks?.schema === "ok",
      "/api/health reports an ok app, a live database and a migrated schema"
    )
    check(
      health.version === "verify-sha",
      "/api/health reports the APP_VERSION build arg of the deployed release"
    )

    // The public profile is opt-in, so its configuration is validated rather
    // than booted: binding 80/443 is the operator's call, syntax is not.
    mustPass(
      env,
      [
        "--profile",
        "public",
        "run",
        "--rm",
        "--no-deps",
        "--entrypoint",
        "caddy",
        "proxy",
        "validate",
        "--config",
        "/etc/caddy/Caddyfile",
      ],
      "validate the public proxy configuration",
      foreground
    )
    ok("the public proxy configuration validates")

    // The migrator derives from the `deps` stage (#80): its image must carry no
    // Next.js build output at all, which proves `next build` never ran for it.
    mustPass(
      path.join(tmp, "live.env"),
      [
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
    // SITE_DOMAIN is required by the public profile and by `caddy validate`;
    // `localhost` keeps the validation offline (Caddy's internal CA).
    envFile("live", { APP_VERSION: "verify-sha", SITE_DOMAIN: "localhost" })
    verifyLive(path.join(tmp, "live.env"))
  }
  console.log("\nCompose verification passed.")
}

main().catch((error) => {
  console.error(`\n[verify-compose] ${error.message}`)
  process.exitCode = 1
})
