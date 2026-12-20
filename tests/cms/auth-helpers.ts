/**
 * Shared auth helpers for the CMS HTTP suites.
 *
 * Staff sign-in moved from Payload's local strategy (`/api/users/login`,
 * `Authorization: JWT …`) to Better Auth (`/api/auth/sign-in/email`, session
 * cookie). The CMS suites keep exercising the real production server over
 * HTTP: `signIn` captures the `Set-Cookie` pair and every subsequent request
 * sends it as a `Cookie` header, exactly like a browser holding the session.
 */
export type Session = string

/** The session cookie name carries this suffix (a `__Secure-` prefix on HTTPS). */
export const SESSION_COOKIE_NAME_SUFFIX = "better-auth.session_token"

/** Every `Set-Cookie` header value (Node exposes them through getSetCookie). */
export function setCookieHeaders(headers: Headers): string[] {
  const withCookies = headers as Headers & { getSetCookie?: () => string[] }
  if (typeof withCookies.getSetCookie === "function") {
    return withCookies.getSetCookie()
  }
  const raw = headers.get("set-cookie")
  return raw ? raw.split(/,(?=\s*[^;,=]+=)/u) : []
}

/** The `name=value` pair of a `Set-Cookie` header. */
export function cookiePair(header: string): string {
  return header.split(";")[0]?.trim() ?? ""
}

/** The cookie name of a `Set-Cookie` header. */
export function cookieName(header: string): string {
  return cookiePair(header).split("=")[0] ?? ""
}

/**
 * The Better Auth session cookie pair from a response, or null when no
 * session was issued. `__Secure-` is part of the name when Secure cookies are
 * on, so match the suffix rather than a hard-coded full name.
 */
export function sessionCookieFrom(headers: Headers): Session | null {
  const header = setCookieHeaders(headers).find((cookie) =>
    cookieName(cookie).endsWith(SESSION_COOKIE_NAME_SUFFIX)
  )
  return header ? cookiePair(header) : null
}

/** The cookie pair of the last-used sign-in method, from a response. */
export function lastLoginMethodCookie(headers: Headers): string | null {
  const header = setCookieHeaders(headers).find(
    (cookie) => cookieName(cookie) === "better-auth.last_used_login_method"
  )
  return header ? cookiePair(header) : null
}

/** One Better Auth credential sign-in response. */
export interface SignInResult {
  response: Response
  session: Session | null
  body: unknown
}

/**
 * Sign in with e-mail/password through Better Auth, returning the raw
 * response, the session cookie pair and the parsed body.
 */
export async function signIn(
  baseUrl: string,
  email: string,
  password: string
): Promise<SignInResult> {
  const response = await fetch(`${baseUrl}/api/auth/sign-in/email`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept-Language": "fr",
      Origin: baseUrl,
    },
    body: JSON.stringify({ email, password }),
  })
  let body: unknown = null
  try {
    body = await response.json()
  } catch {
    body = null
  }
  return { response, session: sessionCookieFrom(response.headers), body }
}

/** Headers for a JSON request authenticated by a Better Auth session cookie. */
export function authHeaders(
  session: Session | null,
  extra: Record<string, string> = {}
): Record<string, string> {
  return {
    "Accept-Language": "fr",
    ...(session ? { Cookie: session } : {}),
    ...extra,
  }
}
