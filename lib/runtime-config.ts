/**
 * Runtime Config — the single door to the deployment environment.
 *
 * Every active `process.env` read in the running app goes through this module
 * (#79). It is pure: no I/O, no Next.js or Payload import, no cache and no
 * mutation of `process.env`. Callers either pass the ambient environment
 * (the default) or a plain record in tests, so the whole runtime contract is
 * exercisable in-process.
 *
 * Two entry points, deliberately:
 *
 * - `readRuntimeConfig()` is the strict reader for standard callers. Invalid
 *   configuration throws a secret-free `RuntimeConfigError` and the running
 *   server fails closed.
 * - `inspectRuntimeConfig()` is the non-throwing reader for resilient
 *   operational surfaces (the request proxy, `/api/health`, crawler files).
 *   It always reports the operational fields and every issue in one pass, so
 *   an unrelated misconfiguration cannot crash the probe or drop staging
 *   protection.
 *
 * Build-phase locality: Coolify exposes runtime variables to `next build`, so a
 * build can see `CONTENT_SOURCE=cms` with no database, secret or origin. The
 * build never renders content (`force-dynamic` route segments), but it does
 * construct Payload's configuration descriptor while collecting routes, so the
 * descriptor's runtime-only requirements are tolerated there. The running
 * server never sees `NEXT_PHASE` and fails closed. That `NEXT_PHASE` rule lives
 * here, not in the content seam or the Payload config — and it deliberately
 * never substitutes one content source for another (#80).
 *
 * Secret floor (#109): a running CMS deployment additionally needs a
 * `PAYLOAD_SECRET` that is long *and* varied enough to sign sessions. The rule
 * is two documented counts — at least 32 characters drawn from at least 12
 * different characters — not an entropy estimator: it rejects `"a".repeat(32)`
 * and a 32-character digit sequence, while accepting generated base64/hex
 * secrets and the harness placeholders. Like the database and the origin, the
 * check is runtime-only, so `next build` still visits with no secret at all.
 */

import { MEDIA_PUBLIC_ORIGIN } from "./payload/media-host"

/** A read-only environment record; `process.env` satisfies it. */
export type EnvSource = Readonly<Record<string, string | undefined>>

/** The deployment posture; anything but `staging` fails closed to production. */
export type SiteEnv = "production" | "staging"

/** The active content provider. */
export type ContentMode = "fixture" | "cms"

/** The active Espace client portal source (#182, ADR-0011). */
export type ClientPortalSourceMode = "disabled" | "fixture" | "odoo"

/** Every variable this module reads. */
export type RuntimeEnvVar =
  | "CONTENT_SOURCE"
  | "CONTENT_SCENARIO"
  | "CLIENT_PORTAL_SOURCE"
  | "CLIENT_AUTH_SECRET"
  | "ODOO_URL"
  | "ODOO_DATABASE"
  | "ODOO_API_KEY"
  | "SITE_ENV"
  | "FORMS_ENABLED"
  | "DATABASE_URL"
  | "PAYLOAD_SECRET"
  | "BETTER_AUTH_SECRET"
  | "GOOGLE_CLIENT_ID"
  | "GOOGLE_CLIENT_SECRET"
  | "LINKEDIN_CLIENT_ID"
  | "LINKEDIN_CLIENT_SECRET"
  | "FACEBOOK_CLIENT_ID"
  | "FACEBOOK_CLIENT_SECRET"
  | "NEXT_PUBLIC_SERVER_URL"
  | "APP_VERSION"
  | "S3_BUCKET"
  | "S3_ENDPOINT"
  | "S3_REGION"
  | "S3_ACCESS_KEY_ID"
  | "S3_SECRET_ACCESS_KEY"
  | "S3_PUBLIC_URL"
  | "MAP_PMTILES_URL"
  | "HSTS_MAX_AGE"
  | "HSTS_INCLUDE_SUBDOMAINS"
  | "NEXT_PHASE"

export type RuntimeConfigIssueCode =
  | "missing"
  | "invalid_enum"
  | "disallowed_mode"
  | "invalid_url"
  | "invalid_database_url"
  | "weak_secret"
  | "reused_secret"
  | "invalid_number"
  | "incomplete_credentials"
  | "unsafe_header_value"

/**
 * One validation issue. `message` is static rule text: it never interpolates
 * an environment value, credential, connection string or hostname.
 */
export interface RuntimeConfigIssue {
  readonly variable: RuntimeEnvVar
  readonly code: RuntimeConfigIssueCode
  readonly message: string
}

/**
 * Validated Cloudflare R2 configuration. The discriminated union makes a
 * half-configured bucket unrepresentable: either storage is off, or every
 * credential and URL is present.
 */
export type ObjectStorageConfig =
  | { readonly enabled: false }
  | {
      readonly enabled: true
      readonly bucket: string
      readonly endpoint: string
      readonly region: string
      readonly accessKeyId: string
      readonly secretAccessKey: string
      /** Validated HTTP(S) base URL with trailing slashes stripped. */
      readonly publicUrl: string
    }

/** What the health probe may do with `DATABASE_URL`. */
export type DatabaseProbeTarget =
  | { readonly status: "unconfigured"; readonly url: null }
  | { readonly status: "invalid"; readonly url: null }
  | { readonly status: "configured"; readonly url: string }

/** One configured social sign-in provider (Google, LinkedIn or Facebook). */
export interface OAuthProviderCredentials {
  readonly clientId: string
  readonly clientSecret: string
}

/**
 * The social providers employees may sign in with. Each is all-or-nothing:
 * absent credentials disable that button; a half-configured pair is a config
 * error, never a silently missing sign-in method.
 */
export interface OAuthProvidersConfig {
  readonly google: OAuthProviderCredentials | null
  readonly linkedin: OAuthProviderCredentials | null
  readonly facebook: OAuthProviderCredentials | null
}

/**
 * Validated read-only Odoo 19+/20 JSON-2 connection (#185, ADR-0011).
 * Only present when `CLIENT_PORTAL_SOURCE=odoo` validated completely. The API
 * key is a runtime-only secret: never log, serialise or expose it.
 */
export interface OdooClientPortalConfig {
  /** HTTP(S) base URL, trailing slash stripped, optional path preserved. */
  readonly url: string
  readonly database: string
  readonly apiKey: string
}

/** The validated, immutable runtime configuration. */
export interface RuntimeConfig {
  readonly isBuildPhase: boolean
  readonly siteEnv: SiteEnv
  readonly isStaging: boolean
  readonly appVersion: string
  /** Normalised bare HTTP(S) origin, no trailing slash. */
  readonly serverUrl: string
  readonly databaseUrl: string | null
  readonly payloadSecret: string | null
  readonly betterAuthSecret: string | null
  readonly clientAuthSecret: string | null
  readonly oauth: OAuthProvidersConfig
  readonly clientPortal: {
    readonly source: ClientPortalSourceMode
    readonly enabled: boolean
    readonly odoo: OdooClientPortalConfig | null
  }
  readonly forms: {
    readonly flagEnabled: boolean
    readonly enabled: boolean
  }
  readonly content: {
    /** The configured provider. A build never substitutes another one. */
    readonly mode: ContentMode
    readonly scenario: string
  }
  readonly storage: ObjectStorageConfig
  /** First-party PMTiles basemap URL, or `null` when explicitly disabled (`off`). */
  readonly map: {
    readonly pmtilesUrl: string | null
  }
  /** HSTS posture: five minutes by default, one year + subdomains on ramp. */
  readonly hsts: {
    readonly maxAge: number
    readonly includeSubDomains: boolean
  }
}

/**
 * The non-throwing result. Operational fields are always populated; `config`
 * is available only when the whole contract is valid.
 */
export type RuntimeConfigInspection = {
  readonly siteEnv: SiteEnv
  readonly isStaging: boolean
  readonly appVersion: string
  readonly clientPortal: {
    readonly source: ClientPortalSourceMode
    readonly enabled: boolean
  }
  /**
   * Portal-local validation issues. They disable the Espace client without
   * invalidating the rest of Runtime Config, so the public site and its 404
   * document keep rendering while the portal answers 404.
   */
  readonly clientPortalIssues: readonly RuntimeConfigIssue[]
  readonly forms: {
    readonly flagEnabled: boolean
    readonly enabled: boolean
  }
  readonly database: DatabaseProbeTarget
} & (
  | {
      readonly ok: true
      readonly config: RuntimeConfig
      readonly issues: readonly []
    }
  | {
      readonly ok: false
      readonly config: null
      readonly issues: readonly [RuntimeConfigIssue, ...RuntimeConfigIssue[]]
    }
)

/** Thrown by `readRuntimeConfig`; the message is static rule text only. */
export class RuntimeConfigError extends Error {
  readonly issues: readonly RuntimeConfigIssue[]

  constructor(issues: readonly RuntimeConfigIssue[]) {
    super(
      `Invalid runtime configuration: ${issues
        .map((issue) => issue.message)
        .join(" ")}`
    )
    this.name = "RuntimeConfigError"
    this.issues = [...issues]
  }
}

/** Production apex, used whenever the origin is not required or not set. */
const FALLBACK_ORIGIN = "https://hay2010.ma"
/** Default first-party PMTiles vector basemap archive on the R2 media origin. */
const DEFAULT_MAP_PMTILES_URL = `${MEDIA_PUBLIC_ORIGIN}/maps/morocco.pmtiles`
const BUILD_PHASE = "phase-production-build"
/** The only accepted database schemes (validated, never parsed further). */
const POSTGRES_URL = /^postgres(?:ql)?:\/\//i
/**
 * The runtime signing-secret floor (#109). Both counts are deliberately
 * documented contract values, not tuned constants: length alone accepts
 * `"a".repeat(32)` and `"12345678901234567890123456789012"`, and a
 * distinct-character floor rejects both without rejecting a generated
 * base64/hex secret (which carries far more than 12 distinct characters).
 */
const MIN_SECRET_LENGTH = 32
const MIN_SECRET_DISTINCT_CHARACTERS = 12
/** Phase 1 code floor: flipping `FORMS_ENABLED` alone never enables forms. */
const FORMS_IMPLEMENTED_IN_P1 = false

/** A trimmed, non-empty value; blank/whitespace counts as unset. */
function nonBlank(env: EnvSource, key: RuntimeEnvVar): string | undefined {
  const trimmed = env[key]?.trim()
  return trimmed ? trimmed : undefined
}

/** Static, value-free rule text for one issue. */
function message(
  variable: RuntimeEnvVar,
  code: RuntimeConfigIssueCode
): string {
  switch (code) {
    case "invalid_enum":
      return variable === "CLIENT_PORTAL_SOURCE"
        ? 'CLIENT_PORTAL_SOURCE must be "disabled", "fixture" or "odoo".'
        : 'CONTENT_SOURCE must be "fixture" or "cms".'
    case "disallowed_mode":
      return variable === "CLIENT_PORTAL_SOURCE"
        ? "CLIENT_PORTAL_SOURCE is not permitted in this deployment environment."
        : `${variable} is not permitted in this mode.`
    case "invalid_url":
      if (variable === "ODOO_URL") {
        return "ODOO_URL must be an http(s) base URL without userinfo, query or fragment."
      }
      if (variable === "MAP_PMTILES_URL") {
        return 'MAP_PMTILES_URL must be a valid http:// or https:// URL without userinfo, or "off".'
      }
      return `${variable} must be a valid http:// or https:// URL.`
    case "invalid_database_url":
      return "DATABASE_URL must use a postgres:// or postgresql:// scheme."
    case "weak_secret":
      return `${variable} must be at least 32 characters long and use at least 12 different characters.`
    case "reused_secret":
      return `${variable} must be distinct from PAYLOAD_SECRET and BETTER_AUTH_SECRET.`
    case "invalid_number":
      return `${variable} must be a positive integer.`
    case "incomplete_credentials":
      return `${variable} must be set together with its companion OAuth credential.`
    case "unsafe_header_value":
      return `${variable} must be a non-blank, single-line header-safe value (printable ASCII, no spaces).`
    case "missing":
      if (variable.startsWith("S3_")) {
        return `${variable} is required when S3_BUCKET is set.`
      }
      if (variable.startsWith("ODOO_")) {
        return `${variable} is required when CLIENT_PORTAL_SOURCE=odoo.`
      }
      if (variable === "CLIENT_AUTH_SECRET") {
        return "CLIENT_AUTH_SECRET is required when the Espace client is enabled in runtime CMS mode."
      }
      return `${variable} is required in runtime CMS mode.`
  }
}

function issue(
  variable: RuntimeEnvVar,
  code: RuntimeConfigIssueCode
): RuntimeConfigIssue {
  return { variable, code, message: message(variable, code) }
}

/** Is this value long and varied enough to sign a running CMS's sessions? */
function isStrongSecret(secret: string): boolean {
  return (
    secret.length >= MIN_SECRET_LENGTH &&
    new Set(secret).size >= MIN_SECRET_DISTINCT_CHARACTERS
  )
}

/** A parsed HTTP(S) URL, or `undefined` when the value is not one. */
function httpUrl(raw: string): URL | undefined {
  try {
    const url = new URL(raw)
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return undefined
    }
    return url
  } catch {
    return undefined
  }
}

/** A bare HTTP(S) origin, or `undefined` when the value is not one. */
function normalizeOrigin(raw: string): string | undefined {
  // `origin` drops path, query, hash and trailing slash.
  return httpUrl(raw)?.origin
}

/**
 * A validated HTTP(S) base URL with trailing slashes stripped. The path is
 * preserved (a bucket may be served under a prefix); query and fragment are
 * not part of a public base URL and are dropped.
 */
function normalizeBaseUrl(raw: string): string | undefined {
  const url = httpUrl(raw)
  return url ? `${url.origin}${url.pathname.replace(/\/+$/, "")}` : undefined
}

/** A single line of printable, space-free ASCII: safe as an HTTP header value. */
function isHeaderSafeValue(value: string): boolean {
  return /^[\x21-\x7e]+$/.test(value)
}

/**
 * A validated Odoo base URL (#185): HTTP(S), no userinfo/query/fragment,
 * optional path preserved, trailing slashes stripped.
 */
function normalizeOdooBaseUrl(raw: string): string | undefined {
  if (/[\s\u0000-\u001f\u007f]/.test(raw)) return undefined
  const url = httpUrl(raw)
  if (!url) return undefined
  if (url.username || url.password || url.search || url.hash) return undefined
  return `${url.origin}${url.pathname.replace(/\/+$/, "")}`
}

/**
 * Resolve the configuration without throwing.
 *
 * Every issue is collected in one pass, in variable order, so an operator can
 * fix every missing or malformed value at once.
 */
export function inspectRuntimeConfig(
  env: EnvSource = process.env
): RuntimeConfigInspection {
  const issues: RuntimeConfigIssue[] = []

  const isBuildPhase = nonBlank(env, "NEXT_PHASE") === BUILD_PHASE
  const siteEnv: SiteEnv =
    nonBlank(env, "SITE_ENV")?.toLowerCase() === "staging"
      ? "staging"
      : "production"
  const appVersion = nonBlank(env, "APP_VERSION") ?? "dev"
  const flagEnabled = nonBlank(env, "FORMS_ENABLED")?.toLowerCase() === "true"
  const forms = {
    flagEnabled,
    enabled: FORMS_IMPLEMENTED_IN_P1 && flagEnabled,
  } as const

  const requestedSourceValue = nonBlank(env, "CONTENT_SOURCE")
  let requestedSource: ContentMode = "fixture"
  if (requestedSourceValue !== undefined) {
    if (requestedSourceValue === "fixture" || requestedSourceValue === "cms") {
      requestedSource = requestedSourceValue
    } else {
      issues.push(issue("CONTENT_SOURCE", "invalid_enum"))
    }
  }

  const scenario = nonBlank(env, "CONTENT_SCENARIO") ?? "p1"
  /**
   * Runtime CMS is the only mode that requires a database, a signing secret
   * and a canonical origin. During `next build` those runtime-only values are
   * not available: the build constructs Payload's configuration descriptor but
   * renders no content, so it resolves hermetic defaults instead of failing.
   * A running server (no `NEXT_PHASE`) enforces the full contract below.
   */
  const runtimeCms = !isBuildPhase && requestedSource === "cms"

  const databaseUrl = nonBlank(env, "DATABASE_URL")
  const databaseIsPostgres =
    databaseUrl !== undefined && POSTGRES_URL.test(databaseUrl)
  if (databaseUrl !== undefined && !databaseIsPostgres) {
    issues.push(issue("DATABASE_URL", "invalid_database_url"))
  }
  if (runtimeCms && databaseUrl === undefined) {
    issues.push(issue("DATABASE_URL", "missing"))
  }

  const payloadSecret = nonBlank(env, "PAYLOAD_SECRET") ?? null
  if (runtimeCms) {
    if (payloadSecret === null) {
      issues.push(issue("PAYLOAD_SECRET", "missing"))
    } else if (!isStrongSecret(payloadSecret)) {
      issues.push(issue("PAYLOAD_SECRET", "weak_secret"))
    }
  }

  const betterAuthSecret = nonBlank(env, "BETTER_AUTH_SECRET") ?? null
  if (runtimeCms) {
    if (betterAuthSecret === null) {
      issues.push(issue("BETTER_AUTH_SECRET", "missing"))
    } else if (!isStrongSecret(betterAuthSecret)) {
      issues.push(issue("BETTER_AUTH_SECRET", "weak_secret"))
    }
  }

  /**
   * Espace client source (#182, ADR-0011). Default is `"disabled"`.
   * - Unknown values fail closed.
   * - `"fixture"` is refused when `SITE_ENV === "production"`.
   * - `"odoo"` (#185) requires the full validated read-only JSON-2
   *   connection (`ODOO_URL`, `ODOO_DATABASE`, `ODOO_API_KEY`) together; a
   *   partial or invalid connection fails closed and never falls back.
   */
  const requestedClientPortalValue = nonBlank(env, "CLIENT_PORTAL_SOURCE")
  let clientPortalSource: ClientPortalSourceMode = "disabled"
  let clientPortalEnabled = false
  let odooConnection: OdooClientPortalConfig | null = null
  /**
   * Odoo connection issues are portal-local: an incomplete connection must
   * disable the portal (404) without invalidating the whole Runtime Config —
   * otherwise every public page (and the 404 document itself) would throw.
   */
  const clientPortalIssues: RuntimeConfigIssue[] = []
  if (requestedClientPortalValue !== undefined) {
    if (requestedClientPortalValue === "disabled") {
      clientPortalSource = "disabled"
      clientPortalEnabled = false
    } else if (requestedClientPortalValue === "fixture") {
      clientPortalSource = "fixture"
      if (siteEnv === "production") {
        issues.push(issue("CLIENT_PORTAL_SOURCE", "disallowed_mode"))
        clientPortalEnabled = false
      } else {
        clientPortalEnabled = true
      }
    } else if (requestedClientPortalValue === "odoo") {
      clientPortalSource = "odoo"
      const odooUrlValue = nonBlank(env, "ODOO_URL")
      const odooDatabase = nonBlank(env, "ODOO_DATABASE")
      const odooApiKey = nonBlank(env, "ODOO_API_KEY")

      let odooUrl: string | undefined
      if (odooUrlValue === undefined) {
        clientPortalIssues.push(issue("ODOO_URL", "missing"))
      } else {
        odooUrl = normalizeOdooBaseUrl(odooUrlValue)
        if (odooUrl === undefined) {
          clientPortalIssues.push(issue("ODOO_URL", "invalid_url"))
        }
      }

      let databaseIsSafe = false
      if (odooDatabase === undefined) {
        clientPortalIssues.push(issue("ODOO_DATABASE", "missing"))
      } else if (!isHeaderSafeValue(odooDatabase)) {
        clientPortalIssues.push(issue("ODOO_DATABASE", "unsafe_header_value"))
      } else {
        databaseIsSafe = true
      }

      let apiKeyIsSafe = false
      if (odooApiKey === undefined) {
        clientPortalIssues.push(issue("ODOO_API_KEY", "missing"))
      } else if (!isHeaderSafeValue(odooApiKey)) {
        clientPortalIssues.push(issue("ODOO_API_KEY", "unsafe_header_value"))
      } else {
        apiKeyIsSafe = true
      }

      if (
        odooUrl !== undefined &&
        odooDatabase !== undefined &&
        databaseIsSafe &&
        odooApiKey !== undefined &&
        apiKeyIsSafe
      ) {
        odooConnection = {
          url: odooUrl,
          database: odooDatabase,
          apiKey: odooApiKey,
        }
        clientPortalEnabled = true
      } else {
        clientPortalEnabled = false
      }
    } else {
      issues.push(issue("CLIENT_PORTAL_SOURCE", "invalid_enum"))
      clientPortalEnabled = false
    }
  }
  const clientPortal = {
    source: clientPortalSource,
    enabled: clientPortalEnabled,
    odoo: odooConnection,
  } as const
  /** Operational, credential-free slice for inspections and health output. */
  const clientPortalOperational = {
    source: clientPortalSource,
    enabled: clientPortalEnabled,
  } as const

  const clientAuthSecret = nonBlank(env, "CLIENT_AUTH_SECRET") ?? null
  if (clientPortalEnabled) {
    if (clientAuthSecret === null) {
      if (runtimeCms) {
        issues.push(issue("CLIENT_AUTH_SECRET", "missing"))
      }
    } else if (!isStrongSecret(clientAuthSecret)) {
      issues.push(issue("CLIENT_AUTH_SECRET", "weak_secret"))
    } else if (
      clientAuthSecret === betterAuthSecret ||
      clientAuthSecret === payloadSecret
    ) {
      issues.push(issue("CLIENT_AUTH_SECRET", "reused_secret"))
    }
  }

  /**
   * Social providers are optional, but one half of a client pair is never a
   * usable provider: both values or neither. Setting them in any mode is
   * validated here, because a half-configured sign-in button is a support call.
   */
  const readProvider = (
    idVar: RuntimeEnvVar,
    secretVar: RuntimeEnvVar
  ): OAuthProviderCredentials | null => {
    const clientId = nonBlank(env, idVar)
    const clientSecret = nonBlank(env, secretVar)
    if (clientId === undefined && clientSecret === undefined) return null
    if (clientId === undefined) {
      issues.push(issue(idVar, "incomplete_credentials"))
      return null
    }
    if (clientSecret === undefined) {
      issues.push(issue(secretVar, "incomplete_credentials"))
      return null
    }
    return { clientId, clientSecret }
  }
  const oauth: OAuthProvidersConfig = {
    google: readProvider("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"),
    linkedin: readProvider("LINKEDIN_CLIENT_ID", "LINKEDIN_CLIENT_SECRET"),
    facebook: readProvider("FACEBOOK_CLIENT_ID", "FACEBOOK_CLIENT_SECRET"),
  }

  const serverUrlValue = nonBlank(env, "NEXT_PUBLIC_SERVER_URL")
  let serverUrl = FALLBACK_ORIGIN
  if (serverUrlValue !== undefined) {
    const normalized = normalizeOrigin(serverUrlValue)
    if (normalized === undefined) {
      issues.push(issue("NEXT_PUBLIC_SERVER_URL", "invalid_url"))
    } else {
      serverUrl = normalized
    }
  } else if (runtimeCms) {
    issues.push(issue("NEXT_PUBLIC_SERVER_URL", "missing"))
  }

  const database: DatabaseProbeTarget =
    databaseUrl === undefined
      ? runtimeCms
        ? { status: "invalid", url: null }
        : { status: "unconfigured", url: null }
      : databaseIsPostgres
        ? { status: "configured", url: databaseUrl }
        : { status: "invalid", url: null }

  // HSTS posture (spec #104): five minutes by default; the intentional ramp is
  // `HSTS_MAX_AGE=31536000` plus `HSTS_INCLUDE_SUBDOMAINS=true`. An invalid
  // number fails the contract instead of silently serving something unexpected.
  const hstsMaxAgeValue = nonBlank(env, "HSTS_MAX_AGE")
  let hstsMaxAge = 300
  if (hstsMaxAgeValue !== undefined) {
    if (!/^\d+$/.test(hstsMaxAgeValue) || Number(hstsMaxAgeValue) <= 0) {
      issues.push(issue("HSTS_MAX_AGE", "invalid_number"))
    } else {
      hstsMaxAge = Number(hstsMaxAgeValue)
    }
  }
  const hstsIncludeSubDomains =
    nonBlank(env, "HSTS_INCLUDE_SUBDOMAINS")?.toLowerCase() === "true"

  /**
   * Object storage is all-or-nothing: a blank `S3_BUCKET` disables it (and its
   * companion placeholders are ignored), while a set bucket requires every
   * credential, the endpoint and a valid public URL.
   */
  let storage: ObjectStorageConfig = { enabled: false }
  const bucket = nonBlank(env, "S3_BUCKET")
  if (bucket !== undefined) {
    const endpoint = nonBlank(env, "S3_ENDPOINT")
    if (endpoint === undefined) {
      issues.push(issue("S3_ENDPOINT", "missing"))
    }

    const accessKeyId = nonBlank(env, "S3_ACCESS_KEY_ID")
    if (accessKeyId === undefined) {
      issues.push(issue("S3_ACCESS_KEY_ID", "missing"))
    }

    const secretAccessKey = nonBlank(env, "S3_SECRET_ACCESS_KEY")
    if (secretAccessKey === undefined) {
      issues.push(issue("S3_SECRET_ACCESS_KEY", "missing"))
    }

    const publicUrlValue = nonBlank(env, "S3_PUBLIC_URL")
    const publicUrl =
      publicUrlValue === undefined
        ? undefined
        : normalizeBaseUrl(publicUrlValue)
    if (publicUrlValue === undefined) {
      issues.push(issue("S3_PUBLIC_URL", "missing"))
    } else if (publicUrl === undefined) {
      issues.push(issue("S3_PUBLIC_URL", "invalid_url"))
    }

    if (
      endpoint !== undefined &&
      accessKeyId !== undefined &&
      secretAccessKey !== undefined &&
      publicUrl !== undefined
    ) {
      storage = {
        enabled: true,
        bucket,
        endpoint,
        region: nonBlank(env, "S3_REGION") ?? "auto",
        accessKeyId,
        secretAccessKey,
        publicUrl,
      }
    }
  }

  const rawMapPmtilesUrl = nonBlank(env, "MAP_PMTILES_URL")
  let mapPmtilesUrl: string | null = DEFAULT_MAP_PMTILES_URL
  if (rawMapPmtilesUrl !== undefined) {
    if (rawMapPmtilesUrl.toLowerCase() === "off") {
      mapPmtilesUrl = null
    } else {
      const parsedMapUrl = httpUrl(rawMapPmtilesUrl)
      if (!parsedMapUrl || parsedMapUrl.username || parsedMapUrl.password) {
        issues.push(issue("MAP_PMTILES_URL", "invalid_url"))
        mapPmtilesUrl = null
      } else {
        mapPmtilesUrl = parsedMapUrl.href
      }
    }
  }

  const config: RuntimeConfig = {
    isBuildPhase,
    siteEnv,
    isStaging: siteEnv === "staging",
    appVersion,
    serverUrl,
    databaseUrl: databaseIsPostgres ? databaseUrl : null,
    payloadSecret,
    betterAuthSecret,
    clientAuthSecret,
    oauth,
    clientPortal,
    forms,
    /**
     * The configured source is the effective source. There is deliberately no
     * build-phase downgrade (#80): a build renders no content at all, so the
     * dangerous "CMS silently becomes fixture" path no longer exists.
     */
    content: { mode: requestedSource, scenario },
    storage,
    map: {
      pmtilesUrl: mapPmtilesUrl,
    },
    hsts: {
      maxAge: hstsMaxAge,
      includeSubDomains: hstsIncludeSubDomains,
    },
  }

  const operational = {
    siteEnv,
    isStaging: config.isStaging,
    appVersion,
    clientPortal: clientPortalOperational,
    clientPortalIssues,
    forms,
    database,
  } as const

  if (issues.length === 0) {
    return { ...operational, ok: true, config, issues: [] }
  }

  return {
    ...operational,
    ok: false,
    config: null,
    issues: [issues[0], ...issues.slice(1)],
  }
}

/**
 * Strict reader: the validated configuration, or a `RuntimeConfigError`
 * carrying every issue found in one pass.
 */
export function readRuntimeConfig(env: EnvSource = process.env): RuntimeConfig {
  const inspection = inspectRuntimeConfig(env)
  if (!inspection.ok) throw new RuntimeConfigError(inspection.issues)
  return inspection.config
}
