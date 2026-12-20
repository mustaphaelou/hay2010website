/**
 * Staff authentication policy — the single place the sign-in rules, messages
 * and lifetimes live.
 *
 * Pure constants only: the Better Auth server options, the Payload `users`
 * hooks, the admin login view and the tests all import this module, so a
 * client component can read the labels and role list without pulling in
 * Better Auth or Payload.
 */

/** The three back-office roles (docs/content/content-model.md §4). */
export const STAFF_ROLES = ["developer", "owner", "editor"] as const

/** One back-office role. */
export type StaffRole = (typeof STAFF_ROLES)[number]

/** Is this value one of the three staff roles? */
export function isStaffRole(value: unknown): value is StaffRole {
  return (
    typeof value === "string" &&
    (STAFF_ROLES as readonly string[]).includes(value)
  )
}

/** The social sign-in providers offered to staff, in display order. */
export const SOCIAL_PROVIDER_IDS = ["google", "linkedin", "facebook"] as const

/** One configured social sign-in provider. */
export type SocialProviderId = (typeof SOCIAL_PROVIDER_IDS)[number]

/** Human label for a sign-in method (provider id, `email` or `passkey`). */
export function loginMethodLabel(method: string): string {
  switch (method) {
    case "email":
      return "E-mail"
    case "google":
      return "Google"
    case "linkedin":
      return "LinkedIn"
    case "facebook":
      return "Facebook"
    case "passkey":
      return "Clé d’accès"
    default:
      return method
  }
}

/**
 * Refusal for a sign-in attempt whose e-mail belongs to no pre-provisioned
 * staff account. Deliberately generic: it is shown after an OAuth callback,
 * never as an account-existence oracle on the password form.
 */
export const STAFF_ONLY_MESSAGE =
  "Accès réservé aux comptes du personnel HAY2010. Contactez le développeur pour créer votre compte."

/** The message an operator sees when a deactivated account tries to sign in. */
export const INACTIVE_ACCOUNT_MESSAGE =
  "Compte désactivé : la connexion est refusée. Demandez au développeur de réactiver ce compte."

/** Refusal once five failed password attempts locked the account. */
export const LOCKED_ACCOUNT_MESSAGE =
  "Compte verrouillé après cinq échecs de connexion. Réessayez dans dix minutes ou demandez au développeur de déverrouiller le compte."

/** Message when an authenticated user has no staff role. */
export const ACCESS_DENIED_MESSAGE =
  "Ce compte n’a pas accès au back-office HAY2010. Contactez le développeur."

/** Password-failure policy (#109): the fifth failure locks for ten minutes. */
export const MAX_LOGIN_ATTEMPTS = 5
export const LOCK_TIME_MS = 10 * 60 * 1000

/**
 * Session lifetime: eight hours, matching the former Payload `tokenExpiration`
 * and the ASVS SESS-2 evidence. No sliding refresh: the absolute lifetime is
 * the bound.
 */
export const SESSION_LIFETIME_SECONDS = 8 * 60 * 60

/**
 * Cookie written by Better Auth's `lastLoginMethod()` plugin on every
 * successful sign-in. Readable by the admin login view (not httpOnly); holds
 * the method id only (`email`, `google`, `linkedin`, `facebook`).
 */
export const LAST_LOGIN_COOKIE = "better-auth.last_used_login_method"

/** The marker Better Auth appends to a session cookie name. */
export const SESSION_COOKIE_MARKER = "better-auth.session_token"
