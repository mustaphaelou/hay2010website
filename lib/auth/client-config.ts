/**
 * Standalone Better Auth instance for the Espace client identity domain
 * (#182, ADR-0011).
 *
 * Completely independent from the staff `createBetterAuthPlugin()` instance in
 * `lib/auth/config.ts`:
 * - dedicated `basePath` (`/api/client-auth`);
 * - disjoint `cookiePrefix` (`hay2010-client`);
 * - custom singular `modelName`s (`client_user`, `client_session`,
 *   `client_account`, `client_verification`) mapped by `payloadAdapter`'s
 *   `usePlural: true` onto the five manual Payload `client_*` collections;
 * - cached in a module-level `WeakMap<BasePayload, ...>` — never touches
 *   `payload.betterAuth`;
 * - invite-only by construction (`disableSignUp: true`,
 *   `disableImplicitSignUp: true`, `validateUserInfo`, and
 *   `databaseHooks.user.create.before`);
 * - session creation requires an active contact bound to an active
 *   organisation;
 * - security parity with staff auth: 8h absolute session, no sliding refresh,
 *   `Secure`/`HttpOnly`/`SameSite=Lax` cookies, 5-attempt / 10-minute lockout,
 *   in-memory IP limiter disabled (handled by Cloudflare/WAF).
 */
import type { BetterAuthOptions } from "better-auth"
import { betterAuth } from "better-auth"
import { APIError, createAuthMiddleware, isAPIError } from "better-auth/api"
import { lastLoginMethod } from "better-auth/plugins"
import type { BasePayload } from "payload"
import { payloadAdapter } from "@delmaredigital/payload-better-auth"

import type { RuntimeConfig } from "../runtime-config"
import {
  CLIENT_AUTH_BASE_PATH,
  CLIENT_COOKIE_PREFIX,
  CLIENT_INACTIVE_ACCOUNT_MESSAGE,
  CLIENT_INVALID_CREDENTIALS_MESSAGE,
  CLIENT_INVITE_ONLY_MESSAGE,
  CLIENT_LAST_LOGIN_COOKIE,
  CLIENT_LOCK_TIME_MS,
  CLIENT_MAX_LOGIN_ATTEMPTS,
  CLIENT_MAX_PASSWORD_LENGTH,
  CLIENT_MIN_PASSWORD_LENGTH,
  CLIENT_ORGANIZATION_REQUIRED_MESSAGE,
  CLIENT_SESSION_LIFETIME_SECONDS,
  CLIENT_SOCIAL_PROVIDER_IDS,
  type ClientSocialProviderId,
} from "./client-policy"

/** Subset of Runtime Config consumed by the client auth instance. */
export type ClientAuthRuntime = Pick<
  RuntimeConfig,
  "oauth" | "serverUrl" | "clientAuthSecret"
>

/** Better Auth user fields read in client auth hooks. */
interface ClientAuthUserRecord {
  id?: string | number
  organisation?: number | string | { id?: number | string } | null
  active?: boolean | null
  loginAttempts?: number | null
  lockUntil?: Date | string | null
}

/** Optional server callback to confirm the referenced organisation is active. */
export type OrganizationActiveChecker = (
  organizationId: number | string
) => Promise<boolean>

/** Extract a scalar id from a Payload relationship value. */
export function extractOrganisationId(
  value: unknown
): number | string | null {
  if (typeof value === "number" || typeof value === "string") {
    return value === "" ? null : value
  }
  if (value && typeof value === "object" && "id" in value) {
    const id = (value as { id?: unknown }).id
    if (typeof id === "number" || typeof id === "string") {
      return id === "" ? null : id
    }
  }
  return null
}

function emailFromBody(body: unknown): string | null {
  if (!body || typeof body !== "object") return null
  const email = (body as { email?: unknown }).email
  return typeof email === "string" ? email.trim().toLowerCase() : null
}

function providerOptions(credentials: {
  clientId: string
  clientSecret: string
}) {
  return {
    clientId: credentials.clientId,
    clientSecret: credentials.clientSecret,
    disableSignUp: true,
    disableImplicitSignUp: true,
  }
}

function unifiedInvalidCredentialsError(): APIError {
  return new APIError("UNAUTHORIZED", {
    code: "INVALID_EMAIL_OR_PASSWORD",
    message: CLIENT_INVALID_CREDENTIALS_MESSAGE,
  })
}

function isCredentialFailureError(returned: unknown): boolean {
  if (!isAPIError(returned) || returned.statusCode !== 401) return false
  const code = (returned.body as { code?: unknown } | undefined)?.code
  return code === "INVALID_EMAIL_OR_PASSWORD" || code === "INVALID_PASSWORD"
}

/**
 * Per-account lockout (5 failures / 10 min) and unified non-enumerating 401
 * refusal on `/sign-in/email` for client contacts. Developer unlocks via
 * `POST /api/client_users/unlock`.
 */
function clientLockoutHooks(
  isOrganizationActive?: OrganizationActiveChecker
): NonNullable<BetterAuthOptions["hooks"]> {
  return {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-in/email") return
      const email = emailFromBody(ctx.body)
      if (!email) return

      const found = await ctx.context.internalAdapter.findUserByEmail(email)
      const user = found?.user as ClientAuthUserRecord | undefined
      if (!user) return

      if (user.active === false) {
        throw unifiedInvalidCredentialsError()
      }
      const orgId = extractOrganisationId(user.organisation)
      if (!orgId) {
        throw unifiedInvalidCredentialsError()
      }
      if (isOrganizationActive && !(await isOrganizationActive(orgId))) {
        throw unifiedInvalidCredentialsError()
      }
      if (user.lockUntil) {
        const lockUntil = new Date(user.lockUntil)
        if (lockUntil.getTime() > Date.now()) {
          throw unifiedInvalidCredentialsError()
        }
        await ctx.context.internalAdapter.updateUser(String(user.id), {
          loginAttempts: 0,
          lockUntil: null,
        })
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-in/email") return
      const email = emailFromBody(ctx.body)
      const returned = ctx.context.returned

      const signedIn =
        !isAPIError(returned) &&
        returned !== null &&
        returned !== undefined &&
        typeof returned === "object" &&
        "user" in returned &&
        Boolean((returned as { user?: unknown }).user)

      if (signedIn) {
        if (!email) return
        const found = await ctx.context.internalAdapter.findUserByEmail(email)
        const user = found?.user as ClientAuthUserRecord | undefined
        if (user && ((user.loginAttempts ?? 0) !== 0 || user.lockUntil)) {
          await ctx.context.internalAdapter.updateUser(String(user.id), {
            loginAttempts: 0,
            lockUntil: null,
          })
        }
        return
      }

      if (!isCredentialFailureError(returned)) return

      if (email) {
        const found = await ctx.context.internalAdapter.findUserByEmail(email)
        const user = found?.user as ClientAuthUserRecord | undefined
        if (user) {
          const attempts = (Number(user.loginAttempts ?? 0) || 0) + 1
          const lockUntil =
            attempts >= CLIENT_MAX_LOGIN_ATTEMPTS
              ? new Date(Date.now() + CLIENT_LOCK_TIME_MS)
              : null
          await ctx.context.internalAdapter.updateUser(String(user.id), {
            loginAttempts: attempts,
            lockUntil,
          })
        }
      }

      // Normalize unknown-e-mail and wrong-password failures to the exact
      // same French non-enumerating 401 message.
      throw unifiedInvalidCredentialsError()
    }),
  }
}

/**
 * Build the Better Auth options for the Espace client domain.
 * Database, secret, baseURL and org-active checker are attached by
 * `createClientAuth()`.
 */
export function buildClientBetterAuthOptions(
  runtime: Pick<ClientAuthRuntime, "oauth">,
  isOrganizationActive?: OrganizationActiveChecker
): BetterAuthOptions {
  const socialProviders: NonNullable<BetterAuthOptions["socialProviders"]> = {}
  for (const id of CLIENT_SOCIAL_PROVIDER_IDS) {
    const credentials = runtime.oauth[id as ClientSocialProviderId]
    if (!credentials) continue
    socialProviders[id] = providerOptions(credentials)
  }

  return {
    appName: "HAY2010 Espace client",
    basePath: CLIENT_AUTH_BASE_PATH,
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: CLIENT_MIN_PASSWORD_LENGTH,
      maxPasswordLength: CLIENT_MAX_PASSWORD_LENGTH,
    },
    socialProviders,
    user: {
      modelName: "client_user",
      additionalFields: {
        organisation: {
          type: "number",
          required: false,
          input: false,
        },
        active: {
          type: "boolean",
          defaultValue: true,
          input: false,
        },
        loginAttempts: {
          type: "number",
          defaultValue: 0,
          input: false,
        },
        lockUntil: {
          type: "date",
          required: false,
          input: false,
        },
      },
      validateUserInfo: ({ source }) => {
        if (source.action !== "create-user") return
        return {
          error: "client_signup_disabled",
          errorDescription: CLIENT_INVITE_ONLY_MESSAGE,
        }
      },
    },
    session: {
      modelName: "client_session",
      expiresIn: CLIENT_SESSION_LIFETIME_SECONDS,
      disableSessionRefresh: true,
    },
    account: {
      modelName: "client_account",
      accountLinking: {
        enabled: true,
        trustedProviders: [...CLIENT_SOCIAL_PROVIDER_IDS],
      },
    },
    verification: {
      modelName: "client_verification",
    },
    plugins: [
      lastLoginMethod({
        cookieName: CLIENT_LAST_LOGIN_COOKIE,
      }),
    ],
    advanced: {
      cookiePrefix: CLIENT_COOKIE_PREFIX,
      database: {
        generateId: "serial",
      },
      useSecureCookies: true,
      defaultCookieAttributes: {
        sameSite: "lax",
        httpOnly: true,
      },
    },
    rateLimit: { enabled: false },
    databaseHooks: {
      user: {
        create: {
          before: async () => {
            throw new APIError("FORBIDDEN", {
              message: CLIENT_INVITE_ONLY_MESSAGE,
            })
          },
        },
      },
      session: {
        create: {
          before: async (session, context) => {
            const user = context
              ? ((await context.context.internalAdapter.findUserById(
                  session.userId
                )) as ClientAuthUserRecord | null)
              : null
            if (!user) {
              throw new APIError("FORBIDDEN", {
                message: CLIENT_INVITE_ONLY_MESSAGE,
              })
            }
            if (user.active === false) {
              throw new APIError("FORBIDDEN", {
                message: CLIENT_INACTIVE_ACCOUNT_MESSAGE,
              })
            }
            const orgId = extractOrganisationId(user.organisation)
            if (!orgId) {
              throw new APIError("FORBIDDEN", {
                message: CLIENT_ORGANIZATION_REQUIRED_MESSAGE,
              })
            }
            if (isOrganizationActive) {
              const active = await isOrganizationActive(orgId)
              if (!active) {
                throw new APIError("FORBIDDEN", {
                  message: CLIENT_ORGANIZATION_REQUIRED_MESSAGE,
                })
              }
            }
          },
        },
      },
    },
    hooks: clientLockoutHooks(isOrganizationActive),
  }
}

export type ClientAuthInstance = ReturnType<typeof createClientAuthInstance>

function createClientAuthInstance(
  payload: BasePayload,
  runtime: ClientAuthRuntime
) {
  const options = buildClientBetterAuthOptions(runtime, async (orgId) => {
    try {
      const org = (await payload.findByID({
        collection: "client_organizations",
        id: orgId,
        depth: 0,
        overrideAccess: true,
      })) as { active?: boolean | null } | null
      return Boolean(org && org.active !== false)
    } catch {
      return false
    }
  })

  if (!runtime.clientAuthSecret) {
    throw new Error(
      "CLIENT_AUTH_SECRET is required to initialize client auth."
    )
  }

  return betterAuth({
    ...options,
    database: payloadAdapter({ payloadClient: payload }),
    secret: runtime.clientAuthSecret,
    baseURL: runtime.serverUrl,
    trustedOrigins: [runtime.serverUrl],
  })
}

const clientAuthInstances = new WeakMap<BasePayload, ClientAuthInstance>()

/**
 * Return the singleton client Better Auth instance attached to this Payload
 * instance via a `WeakMap` (never touches `payload.betterAuth`).
 */
export function getOrCreateClientAuth(
  payload: BasePayload,
  runtime: ClientAuthRuntime
): ClientAuthInstance {
  const existing = clientAuthInstances.get(payload)
  if (existing) return existing
  const created = createClientAuthInstance(payload, runtime)
  clientAuthInstances.set(payload, created)
  return created
}
