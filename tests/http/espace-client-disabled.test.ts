import { describe, expect, it } from "vitest"

import { baseUrl, fetchPage } from "./helpers"
import { scenario } from "./scenarios"

function setCookieHeaders(headers: Headers): string[] {
  const withCookies = headers as Headers & { getSetCookie?: () => string[] }
  if (typeof withCookies.getSetCookie === "function") {
    return withCookies.getSetCookie()
  }
  const raw = headers.get("set-cookie")
  return raw ? raw.split(/,(?=\s*[^;,=]+=)/u) : []
}

describe(`Espace client disabled by default (${scenario.name})`, () => {
  it("answers 404 with no cookie on every Espace client route and auth API", async () => {
    for (const pathname of [
      "/espace-client",
      "/espace-client/connexion",
      "/espace-client/dossiers/dos-a-projet-bt",
      "/api/client-auth/get-session",
      "/api/espace-client/dossiers",
      "/api/espace-client/dossiers/dos-a-projet-bt/documents/doc-a-cctp",
    ]) {
      const response = await fetch(`${baseUrl}${pathname}`, {
        redirect: "manual",
      })
      expect(response.status, `${pathname} must return 404 when disabled`).toBe(
        404
      )
      expect(
        setCookieHeaders(response.headers),
        `${pathname} must set no cookie when disabled`
      ).toEqual([])
      expect(response.headers.get("x-robots-tag") ?? "").toContain("noindex")
    }
  })

  it("keeps /espace-client absent from the sitemap and homepage links", async () => {
    const sitemap = await fetchPage("/sitemap.xml")
    expect(sitemap.status).toBe(200)
    expect(sitemap.html).not.toContain("/espace-client")

    const home = await fetchPage("/")
    expect(home.status).toBe(200)
    expect(home.html).not.toContain("/espace-client")
  })
})
