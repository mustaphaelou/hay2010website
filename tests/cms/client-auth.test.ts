/**
 * CMS acceptance tests for the Espace client identity domain (#182, ADR-0011).
 *
 * Runs against the real PostgreSQL + Payload + standalone Better Auth stack
 * booted with `CONTENT_SOURCE=cms`, `SITE_ENV=staging`,
 * `CLIENT_PORTAL_SOURCE=fixture`, and a distinct `CLIENT_AUTH_SECRET`.
 */
import { beforeAll, describe, expect, it } from "vitest"

import { SEED_ACCOUNTS, seedPassword } from "../../lib/payload/seed-accounts"
import {
  authHeaders,
  cookieName,
  cookiePair,
  setCookieHeaders,
  signIn as staffSignIn,
  type Session,
} from "./auth-helpers"

const BASE_URL = process.env.CMS_TEST_BASE_URL ?? "http://127.0.0.1:3130"
const CLIENT_PASSWORD = "Hay2010Client!2026"
const CLIENT_SESSION_COOKIE_NAME = "__Secure-hay2010-client.session_token"
const CLIENT_LAST_LOGIN_COOKIE_NAME = "hay2010-client.last_used_login_method"

let developer: Session = ""
let owner: Session = ""
let editor: Session = ""

async function rest(
  session: Session | null,
  pathname: string,
  init: RequestInit = {}
): Promise<Response> {
  return fetch(`${BASE_URL}${pathname}`, {
    ...init,
    redirect: "manual",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(session),
      ...(init.headers as Record<string, string> | undefined),
    },
  })
}

function clientSessionHeaderFrom(headers: Headers): string | null {
  const header = setCookieHeaders(headers).find(
    (cookie) => cookieName(cookie) === CLIENT_SESSION_COOKIE_NAME
  )
  return header ?? null
}

function clientCookiePairFrom(headers: Headers): string | null {
  const header = clientSessionHeaderFrom(headers)
  return header ? cookiePair(header) : null
}

async function clientSignIn(email: string, password: string) {
  const response = await fetch(`${BASE_URL}/api/client-auth/sign-in/email`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept-Language": "fr",
      Origin: BASE_URL,
    },
    body: JSON.stringify({ email, password }),
  })
  const body = await response.json().catch(() => null)
  return {
    response,
    body,
    setCookie: clientSessionHeaderFrom(response.headers),
    cookie: clientCookiePairFrom(response.headers),
  }
}

async function createOrg(
  session: Session,
  externalRef: string,
  label: string
): Promise<{ id: number; externalRef: string; label: string }> {
  const res = await rest(session, "/api/client_organizations", {
    method: "POST",
    body: JSON.stringify({ externalRef, label, active: true }),
  })
  expect(res.status, await res.clone().text()).toBe(201)
  const json = (await res.json()) as {
    doc: { id: number; externalRef: string; label: string }
  }
  return json.doc
}

async function createClientContact(
  session: Session,
  data: {
    email: string
    name: string
    organisation: number
    password?: string
    active?: boolean
  }
): Promise<{ id: number; email: string; name: string }> {
  const res = await rest(session, "/api/client_users", {
    method: "POST",
    body: JSON.stringify({ active: true, ...data }),
  })
  expect(res.status, await res.clone().text()).toBe(201)
  const json = (await res.json()) as {
    doc: { id: number; email: string; name: string }
  }
  return json.doc
}

describe("Espace client identity domain (CMS + Better Auth)", () => {
  beforeAll(async () => {
    const devAccount = SEED_ACCOUNTS.find((a) => a.role === "developer")!
    const ownerAccount = SEED_ACCOUNTS.find((a) => a.role === "owner")!
    const editorAccount = SEED_ACCOUNTS.find((a) => a.role === "editor")!
    const pw = seedPassword()
    const dev = await staffSignIn(BASE_URL, devAccount.email, pw)
    const own = await staffSignIn(BASE_URL, ownerAccount.email, pw)
    const ed = await staffSignIn(BASE_URL, editorAccount.email, pw)
    expect(dev.session, "developer sign-in").toBeTruthy()
    expect(own.session, "owner sign-in").toBeTruthy()
    expect(ed.session, "editor sign-in").toBeTruthy()
    developer = dev.session!
    owner = own.session!
    editor = ed.session!
  })

  it("enforces staff RBAC on client_organizations and client_users (owner/dev allowed, editor denied)", async () => {
    const org = await createOrg(owner, "CMS-RBAC-1", "Organisation RBAC")
    expect(org.label).toBe("Organisation RBAC")

    const contact = await createClientContact(owner, {
      email: "  Owner.Managed@Exemple.TEST  ",
      name: "Contact Owner",
      organisation: org.id,
    })
    // E-mail normalized lowercase
    expect(contact.email).toBe("owner.managed@exemple.test")

    // Duplicate email rejected (case-insensitive)
    const dup = await rest(developer, "/api/client_users", {
      method: "POST",
      body: JSON.stringify({
        email: "OWNER.MANAGED@EXEMPLE.TEST",
        name: "Doublon",
        organisation: org.id,
      }),
    })
    expect(dup.status).toBe(400)

    // Missing organisation rejected
    const orphan = await rest(developer, "/api/client_users", {
      method: "POST",
      body: JSON.stringify({
        email: "orphan@exemple.test",
        name: "Sans Organisation",
      }),
    })
    expect(orphan.status).toBe(400)

    // Editor (Contributeur) denied on both collections
    for (const pathname of [
      "/api/client_organizations",
      "/api/client_users",
    ]) {
      const readRes = await rest(editor, pathname)
      expect(readRes.status, `editor GET ${pathname}`).toBe(403)
    }
    const edCreateOrg = await rest(editor, "/api/client_organizations", {
      method: "POST",
      body: JSON.stringify({
        externalRef: "ED-DENIED",
        label: "Interdit",
      }),
    })
    expect(edCreateOrg.status).toBe(403)

    const edCreateUser = await rest(editor, "/api/client_users", {
      method: "POST",
      body: JSON.stringify({
        email: "ed-denied@exemple.test",
        name: "Interdit",
        organisation: org.id,
      }),
    })
    expect(edCreateUser.status).toBe(403)

    // Owner cannot set virtual password or read lockout counters on client_users
    const ownerWithPassword = await rest(owner, "/api/client_users", {
      method: "POST",
      body: JSON.stringify({
        email: "owner-pw@exemple.test",
        name: "Owner Password Attempt",
        organisation: org.id,
        password: CLIENT_PASSWORD,
      }),
    })
    expect(ownerWithPassword.status).toBe(201)
    const ownerCreated = (await ownerWithPassword.json()) as {
      doc: { id: number; email: string }
    }
    const ownerLoginAttempt = await clientSignIn(
      ownerCreated.doc.email,
      CLIENT_PASSWORD
    )
    expect(ownerLoginAttempt.response.status).toBe(401)
    expect(ownerLoginAttempt.cookie).toBeNull()

    const ownerReadContact = await rest(
      owner,
      `/api/client_users/${ownerCreated.doc.id}`
    )
    expect(ownerReadContact.status).toBe(200)
    const ownerReadBody = (await ownerReadContact.json()) as Record<
      string,
      unknown
    >
    expect(ownerReadBody.password).toBeUndefined()
    expect(ownerReadBody.loginAttempts).toBeUndefined()
    expect(ownerReadBody.lockUntil).toBeUndefined()

    // Owner and editor are denied read/create/update/delete on internal client auth collections
    for (const collection of [
      "client_sessions",
      "client_accounts",
      "client_verifications",
    ]) {
      for (const [roleName, session] of [
        ["owner", owner],
        ["editor", editor],
      ] as const) {
        const getRes = await rest(session, `/api/${collection}`)
        expect(getRes.status, `${roleName} GET /api/${collection}`).toBe(403)
        const postRes = await rest(session, `/api/${collection}`, {
          method: "POST",
          body: JSON.stringify({}),
        })
        expect(postRes.status, `${roleName} POST /api/${collection}`).toBe(403)
        const patchRes = await rest(session, `/api/${collection}/1`, {
          method: "PATCH",
          body: JSON.stringify({}),
        })
        expect(patchRes.status, `${roleName} PATCH /api/${collection}/1`).toBe(
          403
        )
        const delRes = await rest(session, `/api/${collection}/1`, {
          method: "DELETE",
        })
        expect(delRes.status, `${roleName} DELETE /api/${collection}/1`).toBe(
          403
        )
      }
    }
  })

  it("signs in a pre-provisioned contact with hardened disjoint cookies and isolates client/staff domains both ways", async () => {
    const org = await createOrg(developer, "CMS-AUTH-1", "Alpha Industrie")
    const contact = await createClientContact(developer, {
      email: "client.alpha@exemple.test",
      name: "Nadia Client",
      organisation: org.id,
      password: CLIENT_PASSWORD,
    })

    // Password never exposed in REST responses
    const readContact = await rest(developer, `/api/client_users/${contact.id}`)
    expect(readContact.status).toBe(200)
    const contactBody = (await readContact.json()) as Record<string, unknown>
    expect(contactBody.password).toBeUndefined()

    const accountsRes = await rest(
      developer,
      `/api/client_accounts?where[user][equals]=${contact.id}`
    )
    expect(accountsRes.status).toBe(200)
    const accountsBody = (await accountsRes.json()) as {
      docs: Array<Record<string, unknown>>
    }
    expect(accountsBody.docs.length).toBeGreaterThanOrEqual(1)
    expect(accountsBody.docs[0]?.password).toBeUndefined()

    // Public sign-up refused
    const signUp = await fetch(`${BASE_URL}/api/client-auth/sign-up/email`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: BASE_URL },
      body: JSON.stringify({
        email: "outsider@exemple.test",
        name: "Intrus",
        password: CLIENT_PASSWORD,
      }),
    })
    expect(signUp.status).toBeGreaterThanOrEqual(400)
    expect(clientCookiePairFrom(signUp.headers)).toBeNull()

    // Unknown e-mail refused with unified 401 and no account created
    const unknown = await clientSignIn("unknown.client@exemple.test", CLIENT_PASSWORD)
    expect(unknown.response.status).toBe(401)
    expect(unknown.cookie).toBeNull()
    const wrongPw = await clientSignIn(contact.email, "WrongPassword!999")
    expect(wrongPw.response.status).toBe(401)
    expect(wrongPw.body?.message).toBe(unknown.body?.message)
    const checkUnknown = await rest(
      developer,
      "/api/client_users?where[email][equals]=unknown.client@exemple.test"
    )
    const checkUnknownJson = (await checkUnknown.json()) as { totalDocs: number }
    expect(checkUnknownJson.totalDocs).toBe(0)

    // Valid sign-in succeeds with exact cookie contract
    const login = await clientSignIn(contact.email, CLIENT_PASSWORD)
    expect(login.response.status, JSON.stringify(login.body)).toBe(200)
    expect(login.setCookie).toBeTruthy()
    expect(login.setCookie).toMatch(/HttpOnly/i)
    expect(login.setCookie).toMatch(/Secure/i)
    expect(login.setCookie).toMatch(/SameSite=Lax/i)
    expect(login.setCookie).toMatch(/Max-Age=28800/i)

    const lastLogin = setCookieHeaders(login.response.headers).find(
      (c) => cookieName(c) === CLIENT_LAST_LOGIN_COOKIE_NAME
    )
    expect(lastLogin).toBeTruthy()
    expect(login.response.headers.get("cache-control")).toContain("no-store")
    expect(login.response.headers.get("x-robots-tag")).toContain("noindex")

    const clientCookie = login.cookie!

    // Client session works on /api/client-auth/get-session & /espace-client
    const getSession = await fetch(`${BASE_URL}/api/client-auth/get-session`, {
      headers: { Cookie: clientCookie },
    })
    expect(getSession.status).toBe(200)
    const sessionJson = (await getSession.json()) as {
      user?: { email?: string }
    } | null
    expect(sessionJson?.user?.email).toBe(contact.email)

    const landing = await fetch(`${BASE_URL}/espace-client`, {
      redirect: "manual",
      headers: { Cookie: clientCookie },
    })
    expect(landing.status).toBe(200)
    const landingHtml = await landing.text()
    expect(landingHtml).toContain("Alpha Industrie")
    expect(landingHtml).toContain("Se déconnecter")

    // Cross-domain isolation: client cookie -> staff surfaces REJECTED
    const meWithClient = await fetch(`${BASE_URL}/api/users/me`, {
      headers: { Cookie: clientCookie },
    })
    const meBody = (await meWithClient.json()) as { user?: unknown }
    expect(meBody.user ?? null).toBeNull()

    const listUsersWithClient = await fetch(`${BASE_URL}/api/client_users`, {
      headers: { Cookie: clientCookie },
    })
    expect(listUsersWithClient.status).toBe(403)

    // Cross-domain isolation: staff cookie -> client surfaces REJECTED
    const clientSessionWithStaff = await fetch(
      `${BASE_URL}/api/client-auth/get-session`,
      { headers: { Cookie: developer } }
    )
    expect(await clientSessionWithStaff.json()).toBeNull()

    const landingWithStaff = await fetch(`${BASE_URL}/espace-client`, {
      redirect: "manual",
      headers: { Cookie: developer },
    })
    expect(landingWithStaff.status).toBe(307)
    expect(landingWithStaff.headers.get("location")).toContain(
      "/espace-client/connexion"
    )
  })

  it("locks out after 5 failed attempts and unlocks via developer-only endpoint", async () => {
    const org = await createOrg(developer, "CMS-LOCK-1", "Beta Lockout")
    const contact = await createClientContact(developer, {
      email: "lockout@exemple.test",
      name: "Karim Lockout",
      organisation: org.id,
      password: CLIENT_PASSWORD,
    })

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const fail = await clientSignIn(contact.email, "WrongPassword!999")
      expect(fail.response.status, `attempt ${attempt}`).toBe(401)
    }

    // 6th attempt even with CORRECT password is locked out with the same unified 401
    const unknownBeforeLock = await clientSignIn(
      "nobody-lockout@exemple.test",
      "WrongPassword!999"
    )
    const locked = await clientSignIn(contact.email, CLIENT_PASSWORD)
    expect(locked.response.status).toBe(401)
    expect(locked.body?.message).toBe(unknownBeforeLock.body?.message)
    expect(locked.cookie).toBeNull()

    // Owner/editor cannot unlock
    const ownerUnlock = await rest(owner, "/api/client_users/unlock", {
      method: "POST",
      body: JSON.stringify({ email: contact.email }),
    })
    expect(ownerUnlock.status).toBe(403)

    // Developer unlocks
    const devUnlock = await rest(developer, "/api/client_users/unlock", {
      method: "POST",
      body: JSON.stringify({ email: contact.email }),
    })
    expect(devUnlock.status).toBe(200)

    // Now correct password signs in cleanly
    const afterUnlock = await clientSignIn(contact.email, CLIENT_PASSWORD)
    expect(afterUnlock.response.status).toBe(200)
    expect(afterUnlock.cookie).toBeTruthy()
  })

  it("immediately revokes live sessions on deactivation, organisation change, org deactivation and contact deletion", async () => {
    const org1 = await createOrg(developer, "CMS-REV-1", "Gamma Un")
    const org2 = await createOrg(developer, "CMS-REV-2", "Delta Deux")

    // 1. Deactivation
    const c1 = await createClientContact(developer, {
      email: "revoke.active@exemple.test",
      name: "Revoke Active",
      organisation: org1.id,
      password: CLIENT_PASSWORD,
    })
    const login1 = await clientSignIn(c1.email, CLIENT_PASSWORD)
    expect(login1.cookie).toBeTruthy()
    const deactivate = await rest(owner, `/api/client_users/${c1.id}`, {
      method: "PATCH",
      body: JSON.stringify({ active: false }),
    })
    expect(deactivate.status).toBe(200)
    const afterDeact = await fetch(`${BASE_URL}/api/client-auth/get-session`, {
      headers: { Cookie: login1.cookie! },
    })
    expect(await afterDeact.json()).toBeNull()

    // Deactivated contact sign-in returns the same unified 401 message as unknown e-mail
    const unknownRef = await clientSignIn("unknown-ref@exemple.test", CLIENT_PASSWORD)
    const inactiveSignIn = await clientSignIn(c1.email, CLIENT_PASSWORD)
    expect(inactiveSignIn.response.status).toBe(401)
    expect(inactiveSignIn.body?.message).toBe(unknownRef.body?.message)
    expect(inactiveSignIn.cookie).toBeNull()

    // 2. Organisation change
    const c2 = await createClientContact(developer, {
      email: "revoke.org@exemple.test",
      name: "Revoke Org",
      organisation: org1.id,
      password: CLIENT_PASSWORD,
    })
    const login2 = await clientSignIn(c2.email, CLIENT_PASSWORD)
    expect(login2.cookie).toBeTruthy()
    const changeOrg = await rest(owner, `/api/client_users/${c2.id}`, {
      method: "PATCH",
      body: JSON.stringify({ organisation: org2.id }),
    })
    expect(changeOrg.status).toBe(200)
    const afterOrgChange = await fetch(
      `${BASE_URL}/api/client-auth/get-session`,
      { headers: { Cookie: login2.cookie! } }
    )
    expect(await afterOrgChange.json()).toBeNull()

    // 3. Deactivating the organisation revokes its contacts' live sessions
    const login2Again = await clientSignIn(c2.email, CLIENT_PASSWORD)
    expect(login2Again.cookie).toBeTruthy()
    const deactivateOrg = await rest(
      developer,
      `/api/client_organizations/${org2.id}`,
      {
        method: "PATCH",
        body: JSON.stringify({ active: false }),
      }
    )
    expect(deactivateOrg.status).toBe(200)
    const afterOrgDeact = await fetch(
      `${BASE_URL}/api/client-auth/get-session`,
      { headers: { Cookie: login2Again.cookie! } }
    )
    expect(await afterOrgDeact.json()).toBeNull()

    // Contact of a deactivated org returns the same unified 401 message as unknown e-mail
    const inactiveOrgSignIn = await clientSignIn(c2.email, CLIENT_PASSWORD)
    expect(inactiveOrgSignIn.response.status).toBe(401)
    expect(inactiveOrgSignIn.body?.message).toBe(unknownRef.body?.message)
    expect(inactiveOrgSignIn.cookie).toBeNull()

    // 4. Deleting a contact deletes its sessions and accounts
    const c3 = await createClientContact(developer, {
      email: "revoke.delete@exemple.test",
      name: "Revoke Delete",
      organisation: org1.id,
      password: CLIENT_PASSWORD,
    })
    const login3 = await clientSignIn(c3.email, CLIENT_PASSWORD)
    expect(login3.cookie).toBeTruthy()
    const del = await rest(developer, `/api/client_users/${c3.id}`, {
      method: "DELETE",
    })
    expect(del.status).toBe(200)
    const afterDel = await fetch(`${BASE_URL}/api/client-auth/get-session`, {
      headers: { Cookie: login3.cookie! },
    })
    expect(await afterDel.json()).toBeNull()
  })
})
