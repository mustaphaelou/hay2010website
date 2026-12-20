/**
 * Static guarantees of the Better Auth staff configuration and the shared
 * policy constants. The HTTP acceptance suite (`npm run test:cms`) proves the
 * observable flows (cookie, lockout, deactivation, sign-up refusal); these
 * tests pin the configuration decisions that would otherwise be silently
 * dropped in a refactor.
 */
import { describe, expect, it } from "vitest"

import { buildBetterAuthOptions } from "../lib/auth/config"
import {
  LAST_LOGIN_COOKIE,
  LOCK_TIME_MS,
  MAX_LOGIN_ATTEMPTS,
  SESSION_LIFETIME_SECONDS,
  SOCIAL_PROVIDER_IDS,
  STAFF_ROLES,
  isStaffRole,
  loginMethodLabel,
  type SocialProviderId,
} from "../lib/auth/policy"

const CREDENTIALS: Record<
  SocialProviderId,
  { clientId: string; clientSecret: string }
> = {
  google: { clientId: "google-client", clientSecret: "google-secret" },
  linkedin: { clientId: "linkedin-client", clientSecret: "linkedin-secret" },
  facebook: { clientId: "facebook-client", clientSecret: "facebook-secret" },
}

type ProviderEntry = {
  clientId?: string | string[]
  clientSecret?: string
  disableSignUp?: boolean
  disableImplicitSignUp?: boolean
}

describe("staff authentication policy", () => {
  it("keeps the three roles, eight-hour sessions and #109 lockout constants", () => {
    expect([...STAFF_ROLES]).toEqual(["developer", "owner", "editor"])
    for (const role of STAFF_ROLES) expect(isStaffRole(role)).toBe(true)
    for (const value of ["admin", "Developer", "", null, undefined, 1]) {
      expect(isStaffRole(value), String(value)).toBe(false)
    }
    expect(SESSION_LIFETIME_SECONDS).toBe(8 * 60 * 60)
    expect(MAX_LOGIN_ATTEMPTS).toBe(5)
    expect(LOCK_TIME_MS).toBe(10 * 60 * 1000)
    expect(LAST_LOGIN_COOKIE).toBe("better-auth.last_used_login_method")
  })

  it("labels every employee-facing sign-in method in French", () => {
    expect(loginMethodLabel("email")).toBe("E-mail")
    expect(loginMethodLabel("google")).toBe("Google")
    expect(loginMethodLabel("linkedin")).toBe("LinkedIn")
    expect(loginMethodLabel("facebook")).toBe("Facebook")
    expect(SOCIAL_PROVIDER_IDS).toEqual(["google", "linkedin", "facebook"])
  })
})

describe("Better Auth staff options", () => {
  const options = buildBetterAuthOptions({ oauth: CREDENTIALS })
  const social = options.socialProviders as Record<string, ProviderEntry>

  it("disables every self-registration path", async () => {
    expect(options.emailAndPassword?.enabled).toBe(true)
    expect(options.emailAndPassword?.disableSignUp).toBe(true)

    for (const id of SOCIAL_PROVIDER_IDS) {
      expect(social[id], id).toBeDefined()
      expect(social[id]?.clientId, id).toBe(CREDENTIALS[id].clientId)
      expect(social[id]?.clientSecret, id).toBe(CREDENTIALS[id].clientSecret)
      expect(social[id]?.disableSignUp, id).toBe(true)
      expect(social[id]?.disableImplicitSignUp, id).toBe(true)
    }

    const validate = options.user?.validateUserInfo
    expect(validate, "user.validateUserInfo must exist").toBeTypeOf("function")
    const rejected = await validate?.(
      {
        user: { email: "intrus@example.test" },
        source: {
          method: "oauth",
          action: "create-user",
          oauth: { providerId: "facebook" },
        },
      } as Parameters<NonNullable<typeof validate>>[0],
      {} as Parameters<NonNullable<typeof validate>>[1]
    )
    expect(rejected).toMatchObject({ error: "staff_signup_disabled" })

    const allowed = await validate?.(
      {
        user: { email: "employe@hay2010.ma" },
        source: { method: "oauth", action: "sign-in" },
      } as Parameters<NonNullable<typeof validate>>[0],
      {} as Parameters<NonNullable<typeof validate>>[1]
    )
    expect(allowed).toBeUndefined()

    const createBefore = options.databaseHooks?.user?.create?.before
    expect(createBefore, "user.create.before must refuse creation").toBeTypeOf(
      "function"
    )
    await expect(
      createBefore?.(
        { email: "intrus@example.test", name: "Intrus" } as Parameters<
          NonNullable<typeof createBefore>
        >[0],
        null
      )
    ).rejects.toMatchObject({ statusCode: 403 })
  })

  it("keeps role, active and lockout fields server-only", () => {
    const fields = options.user?.additionalFields ?? {}
    for (const name of [
      "role",
      "active",
      "loginAttempts",
      "lockUntil",
    ] as const) {
      expect(fields[name]?.input, `${name} must be input: false`).toBe(false)
    }
    expect(options.account?.accountLinking?.enabled).toBe(true)
    expect(options.account?.accountLinking?.trustedProviders).toEqual([
      ...SOCIAL_PROVIDER_IDS,
    ])
  })

  it("uses absolute eight-hour secure sessions and disables the in-memory IP limiter", () => {
    expect(options.session?.expiresIn).toBe(SESSION_LIFETIME_SECONDS)
    expect(options.session?.disableSessionRefresh).toBe(true)
    expect(options.advanced?.useSecureCookies).toBe(true)
    expect(options.advanced?.defaultCookieAttributes?.sameSite).toBe("lax")
    expect(options.advanced?.database?.generateId).toBe("serial")
    expect(options.rateLimit?.enabled).toBe(false)
    expect(options.plugins?.map((plugin) => plugin.id)).toContain(
      "last-login-method"
    )
  })

  it("registers only the configured providers", () => {
    const configured = buildBetterAuthOptions({
      oauth: {
        google: CREDENTIALS.google,
        linkedin: null,
        facebook: CREDENTIALS.facebook,
      },
    })
    expect(
      Object.keys(configured.socialProviders as Record<string, unknown>).sort()
    ).toEqual(["facebook", "google"])
    expect(
      buildBetterAuthOptions({
        oauth: { google: null, linkedin: null, facebook: null },
      }).socialProviders
    ).toEqual({})
  })

  it("runs the per-account lockout hooks and the session staff-only gate", () => {
    expect(options.hooks?.before).toBeTypeOf("function")
    expect(options.hooks?.after).toBeTypeOf("function")
    expect(options.databaseHooks?.session?.create?.before).toBeTypeOf(
      "function"
    )
  })
})
