#!/usr/bin/env node
/**
 * `npm run verify:build-env` — red/green loop for the Coolify source-build bug.
 *
 * Coolify injects every application environment variable into the image build as
 * a build arg. That makes runtime-only values visible to `RUN npm run build`,
 * including `CONTENT_SOURCE=cms` while `DATABASE_URL` is intentionally unset
 * (Compose derives it only at container start). `next build` then tries to boot
 * the CMS provider while prerendering and fails.
 *
 * This script reproduces that exact build environment and asserts that the
 * production build is hermetic: it must succeed with no database available.
 * It uses only non-secret placeholder values.
 */
import { spawnSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

const hostileEnv = {
  ...process.env,
  NEXT_TELEMETRY_DISABLED: "1",
  NEXT_STANDALONE: "1",
  NEXT_PUBLIC_SERVER_URL: "https://build-env.invalid",
  APP_VERSION: "verify-build-env",
  // The exact combination that broke the 2026-11-29 Coolify deployment.
  CONTENT_SOURCE: "cms",
  DATABASE_URL: "",
  PAYLOAD_SECRET: "",
}

const result = spawnSync("npm", ["run", "build"], {
  cwd: projectRoot,
  env: hostileEnv,
  encoding: "utf8",
  stdio: ["ignore", "pipe", "pipe"],
})

if (result.error) {
  console.error("[verify:build-env] could not start the build:", result.error.message)
  process.exit(1)
}

const output = `${result.stdout ?? ""}${result.stderr ?? ""}`

if (result.status !== 0) {
  const signal = output
    .split("\n")
    .filter((line) => /error|failed|requires DATABASE_URL/i.test(line))
    .slice(-12)
    .join("\n")
  console.error(`[verify:build-env] FAIL — next build exited ${result.status}`)
  if (signal) console.error(signal)
  process.exit(1)
}

if (!/Generating static pages using \d+ workers \(\d+\/\d+\)/.test(output)) {
  console.error("[verify:build-env] FAIL — build succeeded without static generation")
  process.exit(1)
}

console.log("[verify:build-env] PASS — image build is hermetic with injected CMS env")
