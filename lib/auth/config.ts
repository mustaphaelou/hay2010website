/**
 * Better Auth options for the HAY2010 back office.
 *
 * Better Auth is the staff authentication layer; Payload remains the database
 * and the authorization layer (`req.user.role` / `req.user.active` in
 * `access/roles.ts`). The adapter (`@delmaredigital/payload-better-auth`)
 * stores Better Auth's records in Payload collections and resolves every
 * Payload request through `betterAuthStrategy()`.
 *
 * Staff-only by construction:
 * - self sign-up is disabled for e-mail/password and every social provider
 *   (`disableSignUp` + `disableImplicitSignUp`), so an OAuth callback can only
 *   link to a staff account the developer already created;
 * - `user.validateUserInfo` and `user.create.before` reject any new-user path
 *   as a second line of defence;
 * - the three social providers are trusted for implicit linking only because
 *   no one can create an account, the local staff row must already exist and
 *   carry `emailVerified` (see `collections/Users.ts`);
 * - session creation re-checks `active` and the staff role, and the Payload
 *   `afterChange` hook deletes the Better Auth sessions when an account is
 *   deactivated.
 *
 * Environment values arrive through `RuntimeConfig`; this module reads no
 * environment variables itself.
 */
import type { BetterAuthOptions } from "better-auth"
import { APIError, createAuthMiddleware, isAPIError } from "better-auth/api"
import { lastLoginMethod } from "better-auth/plugins"
import { betterAuth } from "better-auth"
import type { BasePayload } from "payload"
import { payloadAdapter } from "@delmaredigital/payload-better-auth"

import type { RuntimeConfig } from "../runtime-config"
import {
  INACTIVE_ACCOUNT_MESSAGE,
  LOCKED_ACCOUNT_MESSAGE,
  LOCK_TIME_MS,
  MAX_LOGIN_ATTEMPTS,
  SESSION_LIFETIME_SECONDS,
  SOCIAL_PROVIDER_IDS,
  STAFF_ONLY_MESSAGE,
  isStaffRole,
  type SocialProviderId,
} from "./policy"

/** The subset of the runtime configuration the auth layer consumes. */
export type StaffAuthRuntime = Pick<
  RuntimeConfig,
  "oauth" | "serverUrl" | "betterAuthSecret"
>

/** The Better Auth user fields this module reads in hooks. */
interface AuthUserRecord {
  id?: string | number
  role?: string | null
  active?: boolean | null
  loginAttempts?: number | null
  lockUntil?: Date | string | null
}

/** Read a normalized e-mail from a Better Auth endpoint body. */
function emailFromBody(body: unknown): string | null {
  if (!body || typeof body !== "object") return null
  const email = (body as { email?: unknown }).email
  return typeof email === "string" ? email.trim().toLowerCase() : null
}

/** The credentials of a social provider, refusing implicit sign-up on each. */
function providerOptions(credentials: {
  clientId: string
  clientSecret: string
}) {
  return {
    clientId: credentials.clientId,
    clientSecret: credentials.clientSecret,
    // Two independent gates: `disableSignUp` refuses new users outright, and
    // `disableImplicitSignUp` would refuse even an explicit sign-up request.
    disableSignUp: true,
    disableImplicitSignUp: true,
  }
}

/**
 * Per-account lockout (#109) on the credential endpoint.
 *
 * Better Auth has no built-in account lockout, so the former Payload rules
 * (`maxLoginAttempts: 5`, `lockTime: 10 minutes`) are reproduced on the
 * `users` row: the fifth failed e-mail/password attempt sets `lockUntil` ten
 * minutes ahead, later attempts are refused with the locked message before the
 * password is checked, a successful login resets the counters, and an expired
 * lock clears itself. The developer lifts a lock through `POST
 * /api/users/unlock` (see `collections/Users.ts`).
 */
function staffLockoutHooks(): NonNullable<BetterAuthOptions["hooks"]> {
  return {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-in/email") return
      const email = emailFromBody(ctx.body)
      if (!email) return

      const found = await ctx.context.internalAdapter.findUserByEmail(email)
      const user = found?.user as AuthUserRecord | undefined
      if (!user) return

      if (user.active === false) {
        throw new APIError("FORBIDDEN", { message: INACTIVE_ACCOUNT_MESSAGE })
      }
      if (!isStaffRole(user.role)) {
        throw new APIError("FORBIDDEN", { message: STAFF_ONLY_MESSAGE })
      }
      if (user.lockUntil) {
        const lockUntil = new Date(user.lockUntil)
        if (lockUntil.getTime() > Date.now()) {
          throw new APIError("UNAUTHORIZED", { message: LOCKED_ACCOUNT_MESSAGE })
        }
        // The lock expired: start a fresh attempt window.
        await ctx.context.internalAdapter.updateUser(String(user.id), {
          loginAttempts: 0,
          lockUntil: null,
        })
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-in/email") return
      const email = emailFromBody(ctx.body)
      if (!email) return

      // Re-read the row: the before hook may have just cleared an expired lock.
      const found = await ctx.context.internalAdapter.findUserByEmail(email)
      const user = found?.user as AuthUserRecord | undefined
      if (!user) return

      const returned = ctx.context.returned
      const signedIn =
        !isAPIError(returned) &&
        returned !== null &&
        returned !== undefined &&
        typeof returned === "object" &&
        "user" in returned &&
        Boolean((returned as { user?: unknown }).user)

      if (signedIn) {
        if ((user.loginAttempts ?? 0) !== 0 || user.lockUntil) {
          await ctx.context.internalAdapter.updateUser(String(user.id), {
            loginAttempts: 0,
            lockUntil: null,
          })
        }
        return
      }
      if (!isAPIError(returned)) return

      const attempts = (Number(user.loginAttempts ?? 0) || 0) + 1
      const lockUntil =
        attempts >= MAX_LOGIN_ATTEMPTS
          ? new Date(Date.now() + LOCK_TIME_MS)
          : null
      await ctx.context.internalAdapter.updateUser(String(user.id), {
        loginAttempts: attempts,
        lockUntil,
      })
    }),
  }
}

/**
 * Build the Better Auth options shared by `betterAuthCollections()` (schema
 * generation at config load) and `createStaffAuth()` (the live instance).
 * Database, secret and base URL are attached by `createStaffAuth`.
 */
export function buildBetterAuthOptions(
  runtime: Pick<StaffAuthRuntime, "oauth">
): BetterAuthOptions {
  const socialProviders: NonNullable<
    BetterAuthOptions["socialProviders"]
  > = {}
  for (const id of SOCIAL_PROVIDER_IDS) {
    const credentials = runtime.oauth[id as SocialProviderId]
    if (!credentials) continue
    socialProviders[id] = providerOptions(credentials)
  }

  return {
    appName: "HAY2010",
    basePath: "/api/auth",
    emailAndPassword: {
      enabled: true,
      // No public registration and no self-service sign-up: the developer
      // creates staff accounts in the admin. The credential endpoint stays for
      // pre-provisioned accounts (seed, operator script).
      disableSignUp: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
    },
    socialProviders,
    user: {
      additionalFields: {
        // Server-only: mirrors the Payload `role` field; clients cannot set it.
        role: {
          type: "string",
          required: true,
          defaultValue: "editor",
          input: false,
        },
        // Server-only revocation switch, mirrored from the Payload `active` field.
        active: {
          type: "boolean",
          defaultValue: true,
          input: false,
        },
        // Lockout counters mirrored on the Payload `users` row (hidden fields).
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
      /**
       * Second line of defence against provisioning through Better Auth: no
       * authentication flow may ever create a user row. Staff rows are created
       * by the developer (Payload Local API / admin), never by sign-in.
       */
      validateUserInfo: ({ source }) => {
        if (source.action !== "create-user") return
        return {
          error: "staff_signup_disabled",
          errorDescription: STAFF_ONLY_MESSAGE,
        }
      },
    },
    session: {
      // Absolute eight-hour session: no sliding refresh (ASVS SESS-2, #109).
      expiresIn: SESSION_LIFETIME_SECONDS,
      disableSessionRefresh: true,
    },
    account: {
      accountLinking: {
        // The only linking path: an OAuth identity whose e-mail matches an
        // existing, e-mail-verified staff row. No sign-up is possible, so this
        // cannot enroll an outsider. Facebook is listed as trusted because its
        // provider adapter reports emailVerified: false even for confirmed
        // e-mail addresses.
        enabled: true,
        trustedProviders: [...SOCIAL_PROVIDER_IDS],
      },
    },
    plugins: [
      // Remembers the last successful method in a readable cookie; the admin
      // login view shows "Dernière connexion : Google" (etc.).
      lastLoginMethod(),
    ],
    advanced: {
      database: {
        // Payload's default users.id is a SERIAL integer.
        generateId: "serial",
      },
      // The back office is HTTPS-only in staging and production, and the login
      // cookie carries Secure in every environment (same contract as #109).
      useSecureCookies: true,
      defaultCookieAttributes: {
        sameSite: "lax",
      },
    },
    /**
     * Per-IP throttling is deliberately left to Cloudflare in front of the back
     * office (WAF rate limit, #31). Better Auth's default in-memory limiter is
     * 3 sign-ins / 10 s per IP, which a shared office address — or this repo's
     * CMS test suite — trips immediately; the per-account lockout above is the
     * in-app control (#109, AUTH-3).
     */
    rateLimit: { enabled: false },
    databaseHooks: {
      user: {
        create: {
          before: async () => {
            throw new APIError("FORBIDDEN", { message: STAFF_ONLY_MESSAGE })
          },
        },
      },
      session: {
        create: {
          before: async (session, context) => {
            const user = context
              ? ((await context.context.internalAdapter.findUserById(
                  session.userId
                )) as AuthUserRecord | null)
              : null
            if (!user) {
              throw new APIError("FORBIDDEN", { message: STAFF_ONLY_MESSAGE })
            }
            if (user.active === false) {
              throw new APIError("FORBIDDEN", {
                message: INACTIVE_ACCOUNT_MESSAGE,
              })
            }
            if (!isStaffRole(user.role)) {
              throw new APIError("FORBIDDEN", { message: STAFF_ONLY_MESSAGE })
            }
          },
        },
      },
    },
    hooks: staffLockoutHooks(),
  }
}

/**
 * Instantiate Better Auth against the current Payload instance. The database
 * adapter, signing secret and canonical origin are attached here; the plugin
 * calls this once from `onInit` and exposes the instance as `payload.betterAuth`.
 */
export function createStaffAuth(
  payload: BasePayload,
  options: BetterAuthOptions,
  runtime: StaffAuthRuntime
) {
  return betterAuth({
    ...options,
    database: payloadAdapter({ payloadClient: payload }),
    secret: runtime.betterAuthSecret ?? "",
    baseURL: runtime.serverUrl,
    trustedOrigins: [runtime.serverUrl],
  })
}
