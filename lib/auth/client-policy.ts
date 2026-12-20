/**
 * Espace client authentication policy — the single source of rules, cookie
 * names, lifetimes and French messages for the separate client identity domain
 * (#182, ADR-0011).
 *
 * Pure constants and types only: server auth configuration, Payload
 * `client_users` hooks, the client sign-in screen and the tests all import this
 * module without pulling in Better Auth or Payload.
 */

/** The social sign-in providers offered to invited client contacts. */
export const CLIENT_SOCIAL_PROVIDER_IDS = [
  "google",
  "linkedin",
  "facebook",
] as const

/** One configured client social sign-in provider. */
export type ClientSocialProviderId = (typeof CLIENT_SOCIAL_PROVIDER_IDS)[number]

/** All recognized client sign-in methods (password + social providers). */
export const CLIENT_LOGIN_METHOD_IDS = [
  "email",
  ...CLIENT_SOCIAL_PROVIDER_IDS,
] as const

/** One recognized client sign-in method. */
export type ClientLoginMethod = (typeof CLIENT_LOGIN_METHOD_IDS)[number]

/** Type guard confirming a cookie/string names a known client sign-in method. */
export function isKnownClientLoginMethod(
  value: string
): value is ClientLoginMethod {
  return (CLIENT_LOGIN_METHOD_IDS as readonly string[]).includes(value)
}

/** Human French label for a client sign-in method (never echoes untrusted values). */
export function clientLoginMethodLabel(method: string): string {
  switch (method) {
    case "email":
      return "E-mail"
    case "google":
      return "Google"
    case "linkedin":
      return "LinkedIn"
    case "facebook":
      return "Facebook"
    default:
      return "Autre méthode"
  }
}

/** Dedicated Better Auth basePath for the Espace client (disjoint from `/api/auth`). */
export const CLIENT_AUTH_BASE_PATH = "/api/client-auth"

/** Disjoint cookie prefix keeping client and staff cookies completely separate. */
export const CLIENT_COOKIE_PREFIX = "hay2010-client"

/** Predicate matching cookies belonging strictly to the client auth namespace. */
export function isClientAuthCookieName(name: string): boolean {
  return (
    name.startsWith(`${CLIENT_COOKIE_PREFIX}.`) ||
    name.startsWith(`__Secure-${CLIENT_COOKIE_PREFIX}.`) ||
    name.startsWith(`__Host-${CLIENT_COOKIE_PREFIX}.`)
  )
}

/** The full session cookie name written by the client auth domain. */
export const CLIENT_SESSION_COOKIE_NAME =
  `__Secure-${CLIENT_COOKIE_PREFIX}.session_token`

/** Suffix matched when locating the client session cookie regardless of scheme prefix. */
export const CLIENT_SESSION_COOKIE_SUFFIX = `${CLIENT_COOKIE_PREFIX}.session_token`

/**
 * Display-only cookie written on successful client sign-in to indicate the
 * last-used sign-in method (`email`, `google`, `linkedin`, `facebook`).
 */
export const CLIENT_LAST_LOGIN_COOKIE = `${CLIENT_COOKIE_PREFIX}.last_used_login_method`

/** Absolute eight-hour session lifetime (parity with staff ADR-0010). */
export const CLIENT_SESSION_LIFETIME_SECONDS = 8 * 60 * 60

/** Password-failure policy (parity with staff #109): 5 failures lock for 10 min. */
export const CLIENT_MAX_LOGIN_ATTEMPTS = 5
export const CLIENT_LOCK_TIME_MS = 10 * 60 * 1000

/** Password length bounds for operator-issued client credentials. */
export const CLIENT_MIN_PASSWORD_LENGTH = 12
export const CLIENT_MAX_PASSWORD_LENGTH = 128

/**
 * Unified non-enumerating refusal for `/api/client-auth/sign-in/email`:
 * unknown e-mail, wrong password, inactive account, missing/inactive
 * organisation and locked account all share the same HTTP 401 and message.
 */
export const CLIENT_INVALID_CREDENTIALS_MESSAGE =
  "Adresse e-mail ou mot de passe incorrect. Si le problème persiste ou si votre accès est désactivé, contactez HAY2010."

/** Refusal for any sign-up attempt or uninvited OAuth callback. */
export const CLIENT_INVITE_ONLY_MESSAGE =
  "Accès réservé aux contacts invités par HAY2010. Contactez HAY2010 pour activer votre accès."

/** Refusal when an invited contact account has been deactivated. */
export const CLIENT_INACTIVE_ACCOUNT_MESSAGE =
  "Accès désactivé\u00a0: la connexion est refusée. Contactez HAY2010."

/** Refusal once five failed password attempts locked the client account. */
export const CLIENT_LOCKED_ACCOUNT_MESSAGE =
  "Compte temporairement verrouillé après cinq échecs de connexion. Réessayez dans dix minutes ou contactez HAY2010."

/** Refusal when a contact has no active organisation bound to their account. */
export const CLIENT_ORGANIZATION_REQUIRED_MESSAGE =
  "Aucune organisation client active n’est associée à ce compte. Contactez HAY2010."

/** Resolved authenticated client contact returned by `getClientSession()`. */
export interface ClientContactSession {
  readonly id: string | number
  readonly email: string
  readonly name: string
  readonly organisationId: string | number
  readonly organisationRef: string
  readonly organisationLabel: string
}
