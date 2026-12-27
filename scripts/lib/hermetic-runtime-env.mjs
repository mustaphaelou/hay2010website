/**
 * The runtime environment contract shared by the two hermetic gates.
 *
 * `scripts/test-http.mjs` and `scripts/test-browser.mjs` both build the app
 * once under a hostile, Coolify-like build environment and then run it with
 * only explicit runtime variables. Next loads a developer's `.env`, and a
 * variable that is *defined* (even as an empty string) is not overwritten by
 * that file — so the harness — not the shell — decides what the gate tests.
 * Keep this list authoritative for both runners.
 */

/** The canonical origin the HTTP expectations are written against. */
export const FIXTURE_ORIGIN = "https://hay2010.ma"

/**
 * Every variable the running app reads (plus the standalone build switch).
 */
export const RUNTIME_ENV_KEYS = [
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
  "HSTS_MAX_AGE",
  "HSTS_INCLUDE_SUBDOMAINS",
  "NEXT_PHASE",
  "NEXT_STANDALONE",
]

/**
 * Explicit values for every runtime variable. This matters beyond tidiness:
 * `next start` loads the developer's `.env`, and a variable that is *defined*
 * (even as an empty string) is not overwritten by that file.
 */
export const RUNTIME_DEFAULTS = {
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
  MAP_PMTILES_URL: "off",
  HSTS_MAX_AGE: "300",
  HSTS_INCLUDE_SUBDOMAINS: "false",
}

/**
 * The environment of one build or one server: the developer's PATH etc. with
 * every runtime variable defined by the harness, then the explicit overrides.
 * @param {Record<string, string>} overrides
 */
export function runtimeEnv(overrides = {}) {
  const env = { ...process.env, NODE_ENV: "production" }
  for (const key of RUNTIME_ENV_KEYS) delete env[key]
  return { ...env, ...RUNTIME_DEFAULTS, ...overrides }
}

/**
 * The hostile build environment: the exact combination Coolify injected into
 * the image build. Every runtime value is blank or hostile, so a build-time
 * content read fails. The build must succeed because every public route is
 * request-time (#80).
 */
export const HOSTILE_BUILD_OVERRIDES = {
  NEXT_TELEMETRY_DISABLED: "1",
  CONTENT_SOURCE: "cms",
  CONTENT_SCENARIO: "",
  DATABASE_URL: "",
  PAYLOAD_SECRET: "",
  NEXT_PUBLIC_SERVER_URL: "",
  SITE_ENV: "",
  FORMS_ENABLED: "",
  APP_VERSION: "",
}
