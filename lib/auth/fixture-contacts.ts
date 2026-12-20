/**
 * Hermetic HTTP fixture auth seam for `CONTENT_SOURCE=fixture &&
 * CLIENT_PORTAL_SOURCE=fixture` (never used in production or CMS mode).
 *
 * Implements the exact `/api/client-auth/*` HTTP contract and HMAC-signed
 * `__Secure-hay2010-client.session_token` cookie semantics with deterministic
 * fixture contacts, per-account 5-attempt / 10-minute lockout, sign-out
 * revocation and uninvited/inactive refusal.
 */
import crypto from "node:crypto"

import {
  CLIENT_AUTH_BASE_PATH,
  CLIENT_INACTIVE_ACCOUNT_MESSAGE,
  CLIENT_INVALID_CREDENTIALS_MESSAGE,
  CLIENT_INVITE_ONLY_MESSAGE,
  CLIENT_LAST_LOGIN_COOKIE,
  CLIENT_LOCK_TIME_MS,
  CLIENT_LOCKED_ACCOUNT_MESSAGE,
  CLIENT_MAX_LOGIN_ATTEMPTS,
  CLIENT_SESSION_COOKIE_NAME,
  CLIENT_SESSION_LIFETIME_SECONDS,
  type ClientContactSession,
} from "./client-policy"

interface FixtureOrganization {
  readonly id: string
  readonly externalRef: string
  readonly label: string
  readonly active: boolean
}

interface FixtureContact {
  readonly id: string
  readonly email: string
  readonly name: string
  readonly password: string
  readonly organisationId: string
  readonly active: boolean
}

export const FIXTURE_CLIENT_PASSWORD = "Hay2010Client!2026"

export const FIXTURE_CLIENT_ORGANIZATIONS: readonly FixtureOrganization[] = [
  {
    id: "org-a",
    externalRef: "FIX-ORG-A",
    label: "Société Exemple Alpha",
    active: true,
  },
  {
    id: "org-b",
    externalRef: "FIX-ORG-B",
    label: "Société Exemple Bêta",
    active: true,
  },
  {
    id: "org-empty",
    externalRef: "FIX-ORG-EMPTY",
    label: "Société Exemple Vide",
    active: true,
  },
  {
    id: "org-unavailable",
    externalRef: "FIX-ORG-UNAVAILABLE",
    label: "Société Exemple Indisponible",
    active: true,
  },
] as const

export const FIXTURE_CLIENT_CONTACTS: readonly FixtureContact[] = [
  {
    id: "contact-a",
    email: "contact-a@exemple.test",
    name: "Nadia Benali",
    password: FIXTURE_CLIENT_PASSWORD,
    organisationId: "org-a",
    active: true,
  },
  {
    id: "contact-b",
    email: "contact-b@exemple.test",
    name: "Karim Idrissi",
    password: FIXTURE_CLIENT_PASSWORD,
    organisationId: "org-b",
    active: true,
  },
  {
    id: "contact-empty",
    email: "contact-vide@exemple.test",
    name: "Salma Tazi",
    password: FIXTURE_CLIENT_PASSWORD,
    organisationId: "org-empty",
    active: true,
  },
  {
    id: "contact-unavailable",
    email: "contact-indisponible@exemple.test",
    name: "Youssef Bennani",
    password: FIXTURE_CLIENT_PASSWORD,
    organisationId: "org-unavailable",
    active: true,
  },
  {
    id: "contact-inactive",
    email: "inactif@exemple.test",
    name: "Contact Inactif",
    password: FIXTURE_CLIENT_PASSWORD,
    organisationId: "org-a",
    active: false,
  },
] as const

interface LockState {
  attempts: number
  lockUntil: number | null
}

interface FixtureTokenPayload {
  sid: string
  uid: string
  exp: number
}

const lockStateByEmail = new Map<string, LockState>()
const revokedSessionIds = new Set<string>()
let ephemeralKey: string | null = null

function signingKey(configuredSecret: string | null): string {
  if (configuredSecret) return configuredSecret
  if (!ephemeralKey) {
    ephemeralKey = crypto.randomBytes(32).toString("base64url")
  }
  return ephemeralKey
}

function hmacSignature(encodedPayload: string, secret: string): string {
  return crypto
    .createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64url")
}

function signToken(payload: FixtureTokenPayload, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  )
  return `${encoded}.${hmacSignature(encoded, secret)}`
}

function verifyToken(
  token: string,
  secret: string
): FixtureTokenPayload | null {
  const parts = token.split(".")
  if (parts.length !== 2) return null
  const [encoded, signature] = parts
  if (!encoded || !signature) return null

  const expected = hmacSignature(encoded, secret)
  const actualBuf = Buffer.from(signature, "utf8")
  const expectedBuf = Buffer.from(expected, "utf8")
  if (
    actualBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(actualBuf, expectedBuf)
  ) {
    return null
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as Partial<FixtureTokenPayload>
    if (
      typeof parsed.sid !== "string" ||
      typeof parsed.uid !== "string" ||
      typeof parsed.exp !== "number"
    ) {
      return null
    }
    if (parsed.exp <= Date.now()) return null
    if (revokedSessionIds.has(parsed.sid)) return null
    return { sid: parsed.sid, uid: parsed.uid, exp: parsed.exp }
  } catch {
    return null
  }
}

/** Extract one named cookie value from a raw `Cookie` header. */
export function readCookieValue(
  cookieHeader: string | null,
  name: string
): string | null {
  if (!cookieHeader) return null
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim()
    const eq = trimmed.indexOf("=")
    if (eq === -1) continue
    if (trimmed.slice(0, eq).trim() === name) {
      return trimmed.slice(eq + 1).trim()
    }
  }
  return null
}

function toSession(contact: FixtureContact): ClientContactSession | null {
  if (!contact.active) return null
  const org = FIXTURE_CLIENT_ORGANIZATIONS.find(
    (item) => item.id === contact.organisationId && item.active
  )
  if (!org) return null
  return {
    id: contact.id,
    email: contact.email,
    name: contact.name,
    organisationId: org.id,
    organisationRef: org.externalRef,
    organisationLabel: org.label,
  }
}

function jsonResponse(
  body: unknown,
  status: number,
  cookies: readonly string[] = []
): Response {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, private",
    "X-Robots-Tag": "noindex, nofollow",
  })
  for (const cookie of cookies) {
    headers.append("Set-Cookie", cookie)
  }
  return new Response(JSON.stringify(body), { status, headers })
}

function buildSessionCookie(value: string, maxAge: number): string {
  return `${CLIENT_SESSION_COOKIE_NAME}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`
}

function buildLastLoginCookie(method: string): string {
  return `${CLIENT_LAST_LOGIN_COOKIE}=${method}; Path=/; Max-Age=2592000; Secure; SameSite=Lax`
}

function passwordsMatch(supplied: string, expected: string): boolean {
  const a = Buffer.from(supplied, "utf8")
  const b = Buffer.from(expected, "utf8")
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

/** Verify the fixture session cookie from incoming request headers. */
export function resolveFixtureClientSession(
  requestHeaders: Headers,
  configuredSecret: string | null
): { session: ClientContactSession; expiresAt: string; sid: string } | null {
  const token = readCookieValue(
    requestHeaders.get("cookie"),
    CLIENT_SESSION_COOKIE_NAME
  )
  if (!token) return null
  const payload = verifyToken(token, signingKey(configuredSecret))
  if (!payload) return null
  const contact = FIXTURE_CLIENT_CONTACTS.find(
    (item) => item.id === payload.uid
  )
  if (!contact) return null
  const session = toSession(contact)
  if (!session) return null
  return {
    session,
    expiresAt: new Date(payload.exp).toISOString(),
    sid: payload.sid,
  }
}

/** Handle a request to `/api/client-auth/*` in hermetic fixture mode. */
export async function handleFixtureClientAuth(
  request: Request,
  configuredSecret: string | null
): Promise<Response> {
  const url = new URL(request.url)
  const subpath = url.pathname.startsWith(CLIENT_AUTH_BASE_PATH)
    ? url.pathname.slice(CLIENT_AUTH_BASE_PATH.length)
    : ""
  const method = request.method.toUpperCase()

  if (method === "GET" && subpath === "/get-session") {
    const resolved = resolveFixtureClientSession(
      request.headers,
      configuredSecret
    )
    if (!resolved) return jsonResponse(null, 200)
    return jsonResponse(
      {
        session: { expiresAt: resolved.expiresAt },
        user: resolved.session,
      },
      200
    )
  }

  if (method === "POST" && subpath === "/sign-up/email") {
    return jsonResponse(
      { code: "SIGNUP_DISABLED", message: CLIENT_INVITE_ONLY_MESSAGE },
      403
    )
  }

  if (method === "POST" && subpath === "/sign-out") {
    const resolved = resolveFixtureClientSession(
      request.headers,
      configuredSecret
    )
    if (resolved) {
      revokedSessionIds.add(resolved.sid)
    }
    return jsonResponse({ success: true }, 200, [buildSessionCookie("", 0)])
  }

  if (method === "POST" && subpath === "/sign-in/social") {
    return jsonResponse(
      { code: "SIGNUP_DISABLED", message: CLIENT_INVITE_ONLY_MESSAGE },
      403
    )
  }

  if (method === "POST" && subpath === "/sign-in/email") {
    let body: { email?: unknown; password?: unknown } | null = null
    try {
      body = (await request.json()) as { email?: unknown; password?: unknown }
    } catch {
      body = null
    }
    const email =
      typeof body?.email === "string" ? body.email.trim().toLowerCase() : ""
    const password = typeof body?.password === "string" ? body.password : ""

    const contact = FIXTURE_CLIENT_CONTACTS.find(
      (item) => item.email === email
    )
    if (!contact) {
      return jsonResponse(
        {
          code: "INVALID_EMAIL_OR_PASSWORD",
          message: CLIENT_INVALID_CREDENTIALS_MESSAGE,
        },
        401
      )
    }
    if (!contact.active) {
      return jsonResponse(
        { code: "CLIENT_INACTIVE", message: CLIENT_INACTIVE_ACCOUNT_MESSAGE },
        403
      )
    }

    const now = Date.now()
    const lock = lockStateByEmail.get(email) ?? {
      attempts: 0,
      lockUntil: null,
    }
    if (lock.lockUntil !== null) {
      if (lock.lockUntil > now) {
        return jsonResponse(
          { code: "ACCOUNT_LOCKED", message: CLIENT_LOCKED_ACCOUNT_MESSAGE },
          401
        )
      }
      lock.attempts = 0
      lock.lockUntil = null
    }

    if (!passwordsMatch(password, contact.password)) {
      lock.attempts += 1
      if (lock.attempts >= CLIENT_MAX_LOGIN_ATTEMPTS) {
        lock.lockUntil = now + CLIENT_LOCK_TIME_MS
      }
      lockStateByEmail.set(email, lock)
      return jsonResponse(
        {
          code: "INVALID_EMAIL_OR_PASSWORD",
          message: CLIENT_INVALID_CREDENTIALS_MESSAGE,
        },
        401
      )
    }

    lockStateByEmail.delete(email)
    const session = toSession(contact)
    if (!session) {
      return jsonResponse(
        { code: "CLIENT_INACTIVE", message: CLIENT_INACTIVE_ACCOUNT_MESSAGE },
        403
      )
    }

    const exp = now + CLIENT_SESSION_LIFETIME_SECONDS * 1000
    const token = signToken(
      { sid: crypto.randomUUID(), uid: contact.id, exp },
      signingKey(configuredSecret)
    )
    return jsonResponse(
      {
        session: { expiresAt: new Date(exp).toISOString() },
        user: session,
      },
      200,
      [
        buildSessionCookie(token, CLIENT_SESSION_LIFETIME_SECONDS),
        buildLastLoginCookie("email"),
      ]
    )
  }

  return jsonResponse({ error: "Not found" }, 404)
}
