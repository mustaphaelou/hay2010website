import { expect } from "vitest"

import { baseUrl, getSetCookies } from "./helpers"

/**
 * Shared Espace client HTTP helpers (#185/#186): the fixture and Odoo suites
 * sign in against the same separate client identity domain with the same
 * password and expect the same hardened session cookie.
 */
export const FIXTURE_PASSWORD = "Hay2010Client!2026"

export async function signInFixture(email: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/client-auth/sign-in/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: FIXTURE_PASSWORD }),
  })
  expect(res.status, `client login for ${email} failed`).toBe(200)
  const header = getSetCookies(res.headers).find((cookie) =>
    cookie.startsWith("__Secure-hay2010-client.session_token=")
  )
  expect(header, `missing session cookie for ${email}`).toBeTruthy()
  return header!.split(";")[0]!
}
