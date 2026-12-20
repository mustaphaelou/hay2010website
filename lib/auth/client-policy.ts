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

/** Human French label for a client sign-in method. */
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
      return method
  }
}

/** Dedicated Better Auth basePath for the Espace client (disjoint from `/api/auth`). */
export const CLIENT_AUTH_BASE_PATH = "/api/client-auth"

/** Disjoint cookie prefix keeping client and staff cookies completely separate. */
export const CLIENT_COOKIE_PREFIX = "hay2010-client"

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

/** Generic non-enumerating refusal for unknown e-mail or wrong password. */
export const CLIENT_INVALID_CREDENTIALS_MESSAGE =
  "Adresse e-mail ou mot de passe incorrect."

/** Refusal for any sign-up attempt or uninvited OAuth callback. */
export const CLIENT_INVITE_ONLY_MESSAGE =
  "Accès réservé aux contacts invités par HAY2010. Contactez HAY2010 pour activer votre accès."

/** Refusal when an invited contact account has been deactivated. */
export const CLIENT_INACTIVE_ACCOUNT_MESSAGE =
  "Accès désactivé : la connexion est refusée. Contactez HAY2010."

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
