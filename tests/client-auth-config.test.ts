/**
 * Static guarantees of the Espace client authentication configuration, policy
 * constants and runtime source validation (#182, ADR-0011).
 *
 * The CMS acceptance suite (`npm run test:cms`) and HTTP suite (`npm test`)
 * prove the live HTTP flows (cookies, lockout, deactivation, org-change
 * revocation, cross-domain isolation); these tests pin the configuration and
 * runtime rules that would otherwise drift silently.
 */
import { describe, expect, it } from "vitest"

import { buildClientBetterAuthOptions } from "../lib/auth/client-config"
import {
  CLIENT_AUTH_BASE_PATH,
  CLIENT_COOKIE_PREFIX,
  CLIENT_LAST_LOGIN_COOKIE,
  CLIENT_LOCK_TIME_MS,
  CLIENT_MAX_LOGIN_ATTEMPTS,
  CLIENT_SESSION_COOKIE_NAME,
  CLIENT_SESSION_LIFETIME_SECONDS,
  CLIENT_SOCIAL_PROVIDER_IDS,
  clientLoginMethodLabel,
  type ClientSocialProviderId,
} from "../lib/auth/client-policy"
import { inspectRuntimeConfig } from "../lib/runtime-config"

const CREDENTIALS: Record<
  ClientSocialProviderId,
  { clientId: string; clientSecret: string }
> = {
  google: { clientId: "google-client", clientSecret: "google-secret" },
  linkedin: { clientId: "linkedin-client", clientSecret: "linkedin-secret" },
  facebook: { clientId: "facebook-client", clientSecret: "facebook-secret" },
}

const STRONG_PAYLOAD_SECRET = "payload-secret-value-with-variety-123456"
const STRONG_STAFF_SECRET = "staff-better-auth-secret-variety-abcdef"
const STRONG_CLIENT_SECRET = "client-auth-secret-distinct-xyz-987654"

type ProviderEntry = {
  clientId?: string | string[]
  clientSecret?: string
  disableSignUp?: boolean
  disableImplicitSignUp?: boolean
}

describe("client authentication policy", () => {
  it("keeps a disjoint cookie namespace, eight-hour sessions and 5/10min lockout", () => {
    expect(CLIENT_AUTH_BASE_PATH).toBe("/api/client-auth")
    expect(CLIENT_COOKIE_PREFIX).toBe("hay2010-client")
    expect(CLIENT_SESSION_COOKIE_NAME).toBe(
      "__Secure-hay2010-client.session_token"
    )
    expect(CLIENT_LAST_LOGIN_COOKIE).toBe(
      "hay2010-client.last_used_login_method"
    )
    expect(CLIENT_SESSION_LIFETIME_SECONDS).toBe(8 * 60 * 60)
    expect(CLIENT_MAX_LOGIN_ATTEMPTS).toBe(5)
    expect(CLIENT_LOCK_TIME_MS).toBe(10 * 60 * 1000)
  })

  it("labels every client-facing sign-in method in French", () => {
    expect(clientLoginMethodLabel("email")).toBe("E-mail")
    expect(clientLoginMethodLabel("google")).toBe("Google")
    expect(clientLoginMethodLabel("linkedin")).toBe("LinkedIn")
    expect(clientLoginMethodLabel("facebook")).toBe("Facebook")
    expect(CLIENT_SOCIAL_PROVIDER_IDS).toEqual([
      "google",
      "linkedin",
      "facebook",
    ])
  })
})

describe("Better Auth client options (ADR-0011)", () => {
  const options = buildClientBetterAuthOptions({ oauth: CREDENTIALS })
  const social = options.socialProviders as Record<string, ProviderEntry>

  it("uses singular custom model names and a disjoint basePath and cookiePrefix", () => {
    expect(options.basePath).toBe("/api/client-auth")
    expect(options.user?.modelName).toBe("client_user")
    expect(options.session?.modelName).toBe("client_session")
    expect(options.account?.modelName).toBe("client_account")
    expect(options.verification?.modelName).toBe("client_verification")
    expect(options.advanced?.cookiePrefix).toBe("hay2010-client")
  })

  it("disables every self-registration and implicit sign-up path", async () => {
    expect(options.emailAndPassword?.enabled).toBe(true)
    expect(options.emailAndPassword?.disableSignUp).toBe(true)

    for (const id of CLIENT_SOCIAL_PROVIDER_IDS) {
      expect(social[id], id).toBeDefined()
      expect(social[id]?.disableSignUp, id).toBe(true)
      expect(social[id]?.disableImplicitSignUp, id).toBe(true)
    }

    const validate = options.user?.validateUserInfo
    expect(validate).toBeTypeOf("function")
    const rejected = await validate?.(
      {
        user: { email: "intrus@example.test" },
        source: {
          method: "oauth",
          action: "create-user",
          oauth: { providerId: "google" },
        },
      } as Parameters<NonNullable<typeof validate>>[0],
      {} as Parameters<NonNullable<typeof validate>>[1]
    )
    expect(rejected).toMatchObject({ error: "client_signup_disabled" })

    const allowed = await validate?.(
      {
        user: { email: "contact@exemple.test" },
        source: { method: "oauth", action: "sign-in" },
      } as Parameters<NonNullable<typeof validate>>[0],
      {} as Parameters<NonNullable<typeof validate>>[1]
    )
    expect(allowed).toBeUndefined()

    const createBefore = options.databaseHooks?.user?.create?.before
    expect(createBefore).toBeTypeOf("function")
    await expect(
      createBefore?.(
        { email: "intrus@example.test", name: "Intrus" } as Parameters<
          NonNullable<typeof createBefore>
        >[0],
        null
      )
    ).rejects.toMatchObject({ statusCode: 403 })
  })

  it("keeps organisation, active and lockout fields server-only", () => {
    const fields = options.user?.additionalFields ?? {}
    for (const name of [
      "organisation",
      "active",
      "loginAttempts",
      "lockUntil",
    ] as const) {
      expect(fields[name]?.input, `${name} must be input: false`).toBe(false)
    }
    expect(options.account?.accountLinking?.enabled).toBe(true)
    expect(options.account?.accountLinking?.trustedProviders).toEqual([
      ...CLIENT_SOCIAL_PROVIDER_IDS,
    ])
  })

  it("enforces eight-hour absolute secure cookies, serial IDs, disabled IP limiter and client lastLoginMethod cookie", () => {
    expect(options.session?.expiresIn).toBe(8 * 60 * 60)
    expect(options.session?.disableSessionRefresh).toBe(true)
    expect(options.advanced?.useSecureCookies).toBe(true)
    expect(options.advanced?.defaultCookieAttributes?.sameSite).toBe("lax")
    expect(options.advanced?.database?.generateId).toBe("serial")
    expect(options.rateLimit?.enabled).toBe(false)
    expect(options.plugins?.map((plugin) => plugin.id)).toContain(
      "last-login-method"
    )
    expect(options.hooks?.before).toBeTypeOf("function")
    expect(options.hooks?.after).toBeTypeOf("function")
    expect(options.databaseHooks?.session?.create?.before).toBeTypeOf(
      "function"
    )
  })
})

describe("CLIENT_PORTAL_SOURCE and CLIENT_AUTH_SECRET runtime validation", () => {
  const cmsBase = {
    CONTENT_SOURCE: "cms",
    SITE_ENV: "staging",
    DATABASE_URL: "postgres://u:p@127.0.0.1:5432/hay2010",
    PAYLOAD_SECRET: STRONG_PAYLOAD_SECRET,
    BETTER_AUTH_SECRET: STRONG_STAFF_SECRET,
    NEXT_PUBLIC_SERVER_URL: "https://staging.hay2010.ma",
  }

  it("defaults CLIENT_PORTAL_SOURCE to disabled with no secret required", () => {
    const result = inspectRuntimeConfig({ CONTENT_SOURCE: "fixture" })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.config.clientPortal).toEqual({
        source: "disabled",
        enabled: false,
      })
      expect(result.config.clientAuthSecret).toBeNull()
    }
  })

  it("rejects unknown CLIENT_PORTAL_SOURCE values and fails closed", () => {
    const result = inspectRuntimeConfig({
      CONTENT_SOURCE: "fixture",
      CLIENT_PORTAL_SOURCE: "magic",
    })
    expect(result.ok).toBe(false)
    expect(result.clientPortal.enabled).toBe(false)
    if (!result.ok) {
      expect(
        result.issues.some((i) => i.variable === "CLIENT_PORTAL_SOURCE")
      ).toBe(true)
    }
  })

  it("refuses CLIENT_PORTAL_SOURCE=fixture when SITE_ENV=production", () => {
    const result = inspectRuntimeConfig({
      CONTENT_SOURCE: "fixture",
      SITE_ENV: "production",
      CLIENT_PORTAL_SOURCE: "fixture",
      CLIENT_AUTH_SECRET: STRONG_CLIENT_SECRET,
    })
    expect(result.ok).toBe(false)
    expect(result.clientPortal.enabled).toBe(false)
    if (!result.ok) {
      expect(
        result.issues.some((i) => i.variable === "CLIENT_PORTAL_SOURCE")
      ).toBe(true)
    }
  })

  it("refuses CLIENT_PORTAL_SOURCE=odoo as reserved until #185", () => {
    const result = inspectRuntimeConfig({
      ...cmsBase,
      CLIENT_PORTAL_SOURCE: "odoo",
      CLIENT_AUTH_SECRET: STRONG_CLIENT_SECRET,
    })
    expect(result.ok).toBe(false)
    expect(result.clientPortal.enabled).toBe(false)
    if (!result.ok) {
      expect(
        result.issues.some((i) => i.variable === "CLIENT_PORTAL_SOURCE")
      ).toBe(true)
    }
  })

  it("accepts CLIENT_PORTAL_SOURCE=fixture in staging with or without secret in fixture content mode", () => {
    const withoutSecret = inspectRuntimeConfig({
      CONTENT_SOURCE: "fixture",
      SITE_ENV: "staging",
      CLIENT_PORTAL_SOURCE: "fixture",
    })
    expect(withoutSecret.ok).toBe(true)
    if (withoutSecret.ok) {
      expect(withoutSecret.config.clientPortal).toEqual({
        source: "fixture",
        enabled: true,
      })
    }

    const withSecret = inspectRuntimeConfig({
      CONTENT_SOURCE: "fixture",
      SITE_ENV: "staging",
      CLIENT_PORTAL_SOURCE: "fixture",
      CLIENT_AUTH_SECRET: STRONG_CLIENT_SECRET,
    })
    expect(withSecret.ok).toBe(true)
    if (withSecret.ok) {
      expect(withSecret.config.clientAuthSecret).toBe(STRONG_CLIENT_SECRET)
    }
  })

  it("requires a strong, distinct CLIENT_AUTH_SECRET when enabled in runtime CMS mode", () => {
    const missing = inspectRuntimeConfig({
      ...cmsBase,
      CLIENT_PORTAL_SOURCE: "fixture",
    })
    expect(missing.ok).toBe(false)
    if (!missing.ok) {
      expect(
        missing.issues.some(
          (i) => i.variable === "CLIENT_AUTH_SECRET" && i.code === "missing"
        )
      ).toBe(true)
    }

    const weak = inspectRuntimeConfig({
      ...cmsBase,
      CLIENT_PORTAL_SOURCE: "fixture",
      CLIENT_AUTH_SECRET: "a".repeat(32),
    })
    expect(weak.ok).toBe(false)
    if (!weak.ok) {
      expect(
        weak.issues.some(
          (i) => i.variable === "CLIENT_AUTH_SECRET" && i.code === "weak_secret"
        )
      ).toBe(true)
    }

    const reusedStaff = inspectRuntimeConfig({
      ...cmsBase,
      CLIENT_PORTAL_SOURCE: "fixture",
      CLIENT_AUTH_SECRET: STRONG_STAFF_SECRET,
    })
    expect(reusedStaff.ok).toBe(false)
    if (!reusedStaff.ok) {
      expect(
        reusedStaff.issues.some(
          (i) =>
            i.variable === "CLIENT_AUTH_SECRET" && i.code === "reused_secret"
        )
      ).toBe(true)
    }

    const reusedPayload = inspectRuntimeConfig({
      ...cmsBase,
      CLIENT_PORTAL_SOURCE: "fixture",
      CLIENT_AUTH_SECRET: STRONG_PAYLOAD_SECRET,
    })
    expect(reusedPayload.ok).toBe(false)
    if (!reusedPayload.ok) {
      expect(
        reusedPayload.issues.some(
          (i) =>
            i.variable === "CLIENT_AUTH_SECRET" && i.code === "reused_secret"
        )
      ).toBe(true)
    }

    const valid = inspectRuntimeConfig({
      ...cmsBase,
      CLIENT_PORTAL_SOURCE: "fixture",
      CLIENT_AUTH_SECRET: STRONG_CLIENT_SECRET,
    })
    expect(valid.ok).toBe(true)
    if (valid.ok) {
      expect(valid.config.clientPortal).toEqual({
        source: "fixture",
        enabled: true,
      })
      expect(valid.config.clientAuthSecret).toBe(STRONG_CLIENT_SECRET)
    }
  })

  it("tolerates missing CLIENT_AUTH_SECRET during next build phase", () => {
    const buildResult = inspectRuntimeConfig({
      CONTENT_SOURCE: "cms",
      NEXT_PHASE: "phase-production-build",
      CLIENT_PORTAL_SOURCE: "disabled",
    })
    expect(buildResult.ok).toBe(true)
  })
})
