import { describe, expect, it } from "vitest"

import { baseUrl } from "./helpers"

const FIXTURE_PASSWORD = "Hay2010Client!2026"
const IS_FIXTURE_PORTAL_SCENARIO =
  process.env.TEST_HTTP_SCENARIO === "espace-client-fixture"

function getSetCookies(headers: Headers): string[] {
  const withCookies = headers as Headers & { getSetCookie?: () => string[] }
  if (typeof withCookies.getSetCookie === "function") {
    return withCookies.getSetCookie()
  }
  const raw = headers.get("set-cookie")
  return raw ? raw.split(/,(?=\s*[^;,=]+=)/u) : []
}

async function signInFixture(email: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/client-auth/sign-in/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: FIXTURE_PASSWORD }),
  })
  expect(res.status, `fixture login for ${email} failed`).toBe(200)
  const header = getSetCookies(res.headers).find((c) =>
    c.startsWith("__Secure-hay2010-client.session_token=")
  )
  expect(header, `missing session cookie for ${email}`).toBeTruthy()
  return header!.split(";")[0]!
}

describe.skipIf(!IS_FIXTURE_PORTAL_SCENARIO)(
  "Espace client fixture HTTP suite (CLIENT_PORTAL_SOURCE=fixture)",
  () => {
    it("covers auth, unified 401, cookie hardening, sitemap exclusion, dossier isolation, downloads, sign-out and lockout", async () => {
      // 0. Sitemap still excludes /espace-client even when enabled
      const sitemap = await fetch(`${baseUrl}/sitemap.xml`, {
        signal: AbortSignal.timeout(10_000),
      })
      expect(sitemap.status).toBe(200)
      expect(await sitemap.text()).not.toContain("/espace-client")

      // 1. Anonymous landing redirects to sign-in with private headers
      const anonLanding = await fetch(`${baseUrl}/espace-client`, {
        redirect: "manual",
        signal: AbortSignal.timeout(10_000),
      })
      expect(anonLanding.status).toBe(307)
      expect(anonLanding.headers.get("location") ?? "").toContain(
        "/espace-client/connexion"
      )
      expect(anonLanding.headers.get("cache-control") ?? "").toContain(
        "no-store"
      )
      expect(anonLanding.headers.get("x-robots-tag") ?? "").toContain("noindex")

      // 1b. Anonymous dossier detail redirects to sign-in with private headers
      const anonDetail = await fetch(
        `${baseUrl}/espace-client/dossiers/dos-a-projet-bt`,
        {
          redirect: "manual",
          signal: AbortSignal.timeout(10_000),
        }
      )
      expect(anonDetail.status).toBe(307)
      expect(anonDetail.headers.get("location") ?? "").toContain(
        "/espace-client/connexion"
      )
      expect(anonDetail.headers.get("cache-control") ?? "").toContain(
        "no-store"
      )
      expect(anonDetail.headers.get("x-robots-tag") ?? "").toContain("noindex")

      // 2. Sign-in page renders French form, no sign-up link, no-store + noindex
      const loginPage = await fetch(`${baseUrl}/espace-client/connexion`, {
        redirect: "manual",
        signal: AbortSignal.timeout(10_000),
      })
      expect(loginPage.status).toBe(200)
      expect(loginPage.headers.get("cache-control") ?? "").toContain("no-store")
      expect(loginPage.headers.get("x-robots-tag") ?? "").toContain("noindex")
      const loginHtml = await loginPage.text()
      expect(loginHtml).toContain("Connexion à l’Espace client")
      expect(loginHtml).not.toContain("/inscription")
      expect(loginHtml).not.toContain("Créer un compte")

      // 2b. Sign-in page renders last-used-method highlight from cookie
      const loginWithLastMethod = await fetch(
        `${baseUrl}/espace-client/connexion`,
        {
          redirect: "manual",
          headers: {
            Cookie: "hay2010-client.last_used_login_method=email",
          },
          signal: AbortSignal.timeout(10_000),
        }
      )
      expect(loginWithLastMethod.status).toBe(200)
      const lastMethodHtml = await loginWithLastMethod.text()
      expect(lastMethodHtml).toContain("Dernière méthode utilisée")
      expect(lastMethodHtml).toContain("E-mail")

      // 3. Sign-up refused
      const signUp = await fetch(`${baseUrl}/api/client-auth/sign-up/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "outsider@exemple.test",
          password: FIXTURE_PASSWORD,
        }),
      })
      expect(signUp.status).toBe(403)

      // 4. Unified non-enumerating 401 across unknown email, wrong password and inactive contact
      const unknown = await fetch(`${baseUrl}/api/client-auth/sign-in/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "inconnu@exemple.test",
          password: "WrongPassword!123",
        }),
      })
      const wrongPw = await fetch(`${baseUrl}/api/client-auth/sign-in/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "contact-a@exemple.test",
          password: "WrongPassword!123",
        }),
      })
      const inactive = await fetch(`${baseUrl}/api/client-auth/sign-in/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "inactif@exemple.test",
          password: FIXTURE_PASSWORD,
        }),
      })
      expect(unknown.status).toBe(401)
      expect(wrongPw.status).toBe(401)
      expect(inactive.status).toBe(401)
      const unknownJson = (await unknown.json()) as { message?: string }
      const wrongPwJson = (await wrongPw.json()) as { message?: string }
      const inactiveJson = (await inactive.json()) as { message?: string }
      expect(wrongPwJson.message).toBe(unknownJson.message)
      expect(inactiveJson.message).toBe(unknownJson.message)

      // 5. Valid fixture contact signs in with exact hardened cookie attributes
      const login = await fetch(`${baseUrl}/api/client-auth/sign-in/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "contact-a@exemple.test",
          password: FIXTURE_PASSWORD,
        }),
      })
      expect(login.status).toBe(200)
      const setCookies = getSetCookies(login.headers)
      const sessionHeader = setCookies.find((c) =>
        c.startsWith("__Secure-hay2010-client.session_token=")
      )
      expect(sessionHeader).toBeTruthy()
      for (const attr of [
        /HttpOnly/i,
        /Secure/i,
        /SameSite=Lax/i,
        /Max-Age=28800/i,
      ]) {
        expect(sessionHeader).toMatch(attr)
      }
      const lastLogin = setCookies.find((c) =>
        c.startsWith("hay2010-client.last_used_login_method=email")
      )
      expect(lastLogin).toBeTruthy()
      expect(lastLogin).toMatch(/HttpOnly/i)
      expect(lastLogin).toMatch(/Secure/i)
      expect(lastLogin).toMatch(/SameSite=Lax/i)
      const sessionCookie = sessionHeader!.split(";")[0]!

      // 6. Protected landing renders organisation name, sorted dossiers & sign-out button
      const authedLanding = await fetch(`${baseUrl}/espace-client`, {
        redirect: "manual",
        headers: { Cookie: sessionCookie },
      })
      expect(authedLanding.status).toBe(200)
      expect(authedLanding.headers.get("cache-control") ?? "").toContain(
        "no-store"
      )
      expect(authedLanding.headers.get("x-robots-tag") ?? "").toContain(
        "noindex"
      )
      const authedHtml = await authedLanding.text()
      expect(authedHtml).toContain("Société Exemple Alpha")
      expect(authedHtml).toContain("Se déconnecter")
      for (const ref of ["PRJ-2026-003", "DEV-2026-041", "DEM-2026-014"]) {
        expect(authedHtml).toContain(ref)
      }
      for (const label of ["Projet", "Devis", "Demande"]) {
        expect(authedHtml).toContain(label)
      }
      const tbodyStart = authedHtml.indexOf("<tbody")
      const tbodyEnd = authedHtml.indexOf("</tbody>")
      expect(tbodyStart).not.toBe(-1)
      expect(tbodyEnd).toBeGreaterThan(tbodyStart)
      const tbodyHtml = authedHtml.slice(tbodyStart, tbodyEnd)
      const prjIdx = tbodyHtml.indexOf("PRJ-2026-003")
      const devIdx = tbodyHtml.indexOf("DEV-2026-041")
      const demIdx = tbodyHtml.indexOf("DEM-2026-014")
      expect(prjIdx).toBeGreaterThan(-1)
      expect(devIdx).toBeGreaterThan(prjIdx)
      expect(demIdx).toBeGreaterThan(devIdx)
      expect(authedHtml).not.toContain("DEV-2026-088")
      expect(authedHtml).not.toContain("Atelier Bêta")
      expect(authedHtml).not.toContain("Documents partagés")
      expect(authedHtml).not.toContain("Télécharger")

      // 6b. Org A dossier detail returns 200 with full details and Documents partagés
      const detailRes = await fetch(
        `${baseUrl}/espace-client/dossiers/dos-a-projet-bt`,
        {
          redirect: "manual",
          headers: { Cookie: sessionCookie },
        }
      )
      expect(detailRes.status).toBe(200)
      expect(detailRes.headers.get("cache-control") ?? "").toContain("no-store")
      expect(detailRes.headers.get("x-robots-tag") ?? "").toContain("noindex")
      const detailHtml = await detailRes.text()
      for (const needle of [
        "PRJ-2026-003",
        "Renforcement de la distribution basse tension",
        "En cours d’exécution",
        "Électricité &amp; réseaux",
        "Bâtiment Nord — Rabat (exemple)",
        "Documents partagés",
        "cctp-projet-prj-2026-003.pdf",
        "planning-intervention-prj-2026-003.txt",
        "compte-rendu-visite-2026-12-18.txt",
        "PDF",
        'data-media-type="application/pdf"',
        'dateTime="2026-12-18T15:10:00.000Z"',
        "/api/espace-client/dossiers/dos-a-projet-bt/documents/doc-a-cctp",
        'aria-label="Télécharger cctp-projet-prj-2026-003.pdf"',
      ]) {
        expect(detailHtml).toContain(needle)
      }
      expect(detailHtml).toMatch(/\d+(?:,\d+)?\s*(?:o|ko|Mo|Go)/)
      for (const leaked of [
        "note-interne-non-partagee",
        "CONFIDENTIEL INTERNE",
        "doc-a-internal-note",
        "ancien-bordereau-retire",
        "ACCES RETIRE",
        "doc-a-revoked-draft",
        "doc-b-devis-pdf",
        "proposition-dev-2026-088-beta",
        "r2.cloudflarestorage",
        "s3.amazonaws",
      ]) {
        expect(detailHtml).not.toContain(leaked)
      }

      // 6b-ii. Org A dossier with NO shared documents shows the clear empty state
      const emptyDocsDetailRes = await fetch(
        `${baseUrl}/espace-client/dossiers/dos-a-demande-eclairage`,
        { redirect: "manual", headers: { Cookie: sessionCookie } }
      )
      expect(emptyDocsDetailRes.status).toBe(200)
      const emptyDocsHtml = await emptyDocsDetailRes.text()
      expect(emptyDocsHtml).toContain("Documents partagés")
      expect(emptyDocsHtml).toContain("Aucun document partagé pour ce dossier.")
      expect(emptyDocsHtml).not.toContain(
        "/api/espace-client/dossiers/dos-a-demande-eclairage/documents/"
      )
      expect(emptyDocsHtml).not.toContain(
        "Documents temporairement indisponibles"
      )

      // 6b-iii. Unauthenticated download must return 401 with private headers
      const anonDownload = await fetch(
        `${baseUrl}/api/espace-client/dossiers/dos-a-projet-bt/documents/doc-a-cctp`,
        { redirect: "manual" }
      )
      expect(anonDownload.status).toBe(401)
      expect(anonDownload.headers.get("cache-control") ?? "").toContain(
        "no-store"
      )
      expect(anonDownload.headers.get("x-robots-tag") ?? "").toContain(
        "noindex"
      )
      expect(anonDownload.headers.get("x-content-type-options")).toBe("nosniff")

      // 6b-iv. Authenticated Org A downloads its shared PDF with exact headers & bytes
      const dlPdf = await fetch(
        `${baseUrl}/api/espace-client/dossiers/dos-a-projet-bt/documents/doc-a-cctp`,
        { redirect: "manual", headers: { Cookie: sessionCookie } }
      )
      expect(dlPdf.status).toBe(200)
      expect(dlPdf.headers.get("content-type")).toBe("application/pdf")
      const pdfDisposition = dlPdf.headers.get("content-disposition") ?? ""
      expect(pdfDisposition.startsWith("attachment;")).toBe(true)
      expect(pdfDisposition).toContain("cctp-projet-prj-2026-003.pdf")
      expect(dlPdf.headers.get("cache-control") ?? "").toContain("no-store")
      expect(dlPdf.headers.get("pragma")).toBe("no-cache")
      expect(dlPdf.headers.get("x-content-type-options")).toBe("nosniff")
      expect(dlPdf.headers.get("x-robots-tag") ?? "").toContain("noindex")
      const pdfBytes = new Uint8Array(await dlPdf.arrayBuffer())
      const pdfText = new TextDecoder().decode(pdfBytes)
      expect(pdfText.startsWith("%PDF-1.4")).toBe(true)
      expect(pdfText).toContain("PRJ-2026-003")
      expect(pdfText.trimEnd().endsWith("%%EOF")).toBe(true)
      const contentLengthHeader = dlPdf.headers.get("content-length")
      if (contentLengthHeader !== null) {
        expect(contentLengthHeader).toBe(String(pdfBytes.byteLength))
      } else {
        expect(dlPdf.headers.get("transfer-encoding") ?? "").toContain(
          "chunked"
        )
      }

      // 6b-v. Download endpoint is strictly read-only (POST/PUT/DELETE refused)
      for (const method of ["POST", "PUT", "DELETE"]) {
        const writeRes = await fetch(
          `${baseUrl}/api/espace-client/dossiers/dos-a-projet-bt/documents/doc-a-cctp`,
          { method, headers: { Cookie: sessionCookie } }
        )
        expect(writeRes.status, `${method} download`).toBe(405)
      }

      // 6b-vi. Org A receives 404 for unshared, revoked, foreign, mismatched, unknown and malformed docs
      for (const badDocPath of [
        "/api/espace-client/dossiers/dos-a-projet-bt/documents/doc-a-internal-note",
        "/api/espace-client/dossiers/dos-a-projet-bt/documents/doc-a-revoked-draft",
        "/api/espace-client/dossiers/dos-b-devis-froid/documents/doc-b-devis-pdf",
        "/api/espace-client/dossiers/dos-a-projet-bt/documents/doc-b-devis-pdf",
        "/api/espace-client/dossiers/dos-b-devis-froid/documents/doc-a-cctp",
        "/api/espace-client/dossiers/dos-a-projet-bt/documents/inexistant-999",
        "/api/espace-client/dossiers/dos-a-projet-bt/documents/bad..id",
        "/api/espace-client/dossiers/dos-a-projet-bt/documents/foo%2Fbar",
        "/api/espace-client/dossiers/bad..id/documents/doc-a-cctp",
      ]) {
        const badDocRes = await fetch(`${baseUrl}${badDocPath}`, {
          redirect: "manual",
          headers: { Cookie: sessionCookie },
        })
        expect(badDocRes.status, badDocPath).toBe(404)
        expect(badDocRes.headers.get("cache-control") ?? "").toContain(
          "no-store"
        )
        expect(badDocRes.headers.get("x-robots-tag") ?? "").toContain("noindex")
        const badDocBody = await badDocRes.text()
        expect(badDocBody).not.toContain("CONFIDENTIEL INTERNE")
        expect(badDocBody).not.toContain("ACCES RETIRE")
        expect(badDocBody).not.toContain("FIX-ORG-B")
        expect(badDocBody).not.toContain("DEV-2026-088")
      }

      // 6c. Org A receives 404 for foreign, unknown and malformed dossier IDs
      for (const badPath of [
        "/espace-client/dossiers/dos-b-devis-froid",
        "/espace-client/dossiers/inexistant-999",
        "/espace-client/dossiers/bad..id",
        "/espace-client/dossiers/foo%2Fbar",
      ]) {
        const badRes = await fetch(`${baseUrl}${badPath}`, {
          redirect: "manual",
          headers: { Cookie: sessionCookie },
        })
        expect(badRes.status, badPath).toBe(404)
        const badBody = await badRes.text()
        expect(badBody).not.toContain("DEV-2026-088")
        expect(badBody).not.toContain("Atelier Bêta")
        expect(badBody).not.toContain("Karim Idrissi")
      }

      // 7. Org B sees only Org B dossiers and gets 404 on Org A dossier
      const orgBCookie = await signInFixture("contact-b@exemple.test")
      const orgBListRes = await fetch(`${baseUrl}/espace-client`, {
        redirect: "manual",
        headers: { Cookie: orgBCookie },
      })
      expect(orgBListRes.status).toBe(200)
      const orgBListHtml = await orgBListRes.text()
      expect(orgBListHtml).toContain("DEV-2026-088")
      expect(orgBListHtml).not.toContain("PRJ-2026-003")
      expect(orgBListHtml).not.toContain("DEV-2026-041")

      const orgBCrossDetail = await fetch(
        `${baseUrl}/espace-client/dossiers/dos-a-projet-bt`,
        { redirect: "manual", headers: { Cookie: orgBCookie } }
      )
      expect(orgBCrossDetail.status).toBe(404)

      // 7b. Org B symmetric document access
      const orgBDetailRes = await fetch(
        `${baseUrl}/espace-client/dossiers/dos-b-devis-froid`,
        { redirect: "manual", headers: { Cookie: orgBCookie } }
      )
      expect(orgBDetailRes.status).toBe(200)
      const orgBDetailHtml = await orgBDetailRes.text()
      expect(orgBDetailHtml).toContain("proposition-dev-2026-088-beta.txt")
      expect(orgBDetailHtml).not.toContain("cctp-projet-prj-2026-003.pdf")
      expect(orgBDetailHtml).not.toContain("doc-a-cctp")

      const orgBOwnDoc = await fetch(
        `${baseUrl}/api/espace-client/dossiers/dos-b-devis-froid/documents/doc-b-devis-pdf`,
        { redirect: "manual", headers: { Cookie: orgBCookie } }
      )
      expect(orgBOwnDoc.status).toBe(200)
      expect(await orgBOwnDoc.text()).toContain("FIX-ORG-B")

      for (const crossPath of [
        "/api/espace-client/dossiers/dos-a-projet-bt/documents/doc-a-cctp",
        "/api/espace-client/dossiers/dos-b-devis-froid/documents/doc-a-cctp",
      ]) {
        const orgBCrossDoc = await fetch(`${baseUrl}${crossPath}`, {
          redirect: "manual",
          headers: { Cookie: orgBCookie },
        })
        expect(orgBCrossDoc.status, crossPath).toBe(404)
      }

      // 8. Empty Org sees distinct empty state
      const emptyCookie = await signInFixture("contact-vide@exemple.test")
      const emptyRes = await fetch(`${baseUrl}/espace-client`, {
        redirect: "manual",
        headers: { Cookie: emptyCookie },
      })
      expect(emptyRes.status).toBe(200)
      const emptyHtml = await emptyRes.text()
      expect(emptyHtml).toContain("Aucun dossier pour le moment")
      expect(emptyHtml).not.toContain("Service temporairement indisponible")
      expect(emptyHtml).not.toContain("PRJ-2026-003")

      // 9. Unavailable Org sees distinct unavailable state
      const unavailableCookie = await signInFixture(
        "contact-indisponible@exemple.test"
      )
      const unavailableRes = await fetch(`${baseUrl}/espace-client`, {
        redirect: "manual",
        headers: { Cookie: unavailableCookie },
      })
      expect(unavailableRes.status).toBe(200)
      const unavailableHtml = await unavailableRes.text()
      expect(unavailableHtml).toContain("Service temporairement indisponible")
      expect(unavailableHtml).not.toContain("Aucun dossier pour le moment")
      expect(unavailableHtml).not.toContain("PRJ-2026-003")
      expect(unavailableHtml).not.toContain("DEV-2026-088")

      const unavailableDetailRes = await fetch(
        `${baseUrl}/espace-client/dossiers/dos-a-projet-bt`,
        { redirect: "manual", headers: { Cookie: unavailableCookie } }
      )
      expect(unavailableDetailRes.status).toBe(200)
      const unavailableDetailHtml = await unavailableDetailRes.text()
      expect(unavailableDetailHtml).toContain(
        "Service temporairement indisponible"
      )
      expect(unavailableDetailHtml).not.toContain(
        "Renforcement de la distribution"
      )

      const unavailableDocRes = await fetch(
        `${baseUrl}/api/espace-client/dossiers/dos-a-projet-bt/documents/doc-a-cctp`,
        { redirect: "manual", headers: { Cookie: unavailableCookie } }
      )
      expect(unavailableDocRes.status).toBe(503)
      expect(unavailableDocRes.headers.get("cache-control") ?? "").toContain(
        "no-store"
      )
      expect(unavailableDocRes.headers.get("x-robots-tag") ?? "").toContain(
        "noindex"
      )
      const unavailableDocBody = await unavailableDocRes.text()
      expect(unavailableDocBody).toContain("temporairement indisponible")
      expect(unavailableDocBody).not.toContain("%PDF-")
      expect(unavailableDocBody).not.toContain("Error:")
      expect(unavailableDocBody).not.toContain("at ")

      // 10. Forged staff cookie is ignored by client session endpoint
      const staffOnly = await fetch(`${baseUrl}/api/client-auth/get-session`, {
        headers: { Cookie: "__Secure-better-auth.session_token=forged" },
      })
      expect(await staffOnly.json()).toBeNull()

      // 11. Sign-out revokes session immediately
      const signOut = await fetch(`${baseUrl}/api/client-auth/sign-out`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: sessionCookie,
        },
        body: JSON.stringify({}),
      })
      expect(signOut.status).toBe(200)
      const afterSignOut = await fetch(
        `${baseUrl}/api/client-auth/get-session`,
        { headers: { Cookie: sessionCookie } }
      )
      expect(await afterSignOut.json()).toBeNull()

      // 12. Five failed password attempts lock Org B contact with the same unified 401 message
      for (let i = 1; i <= 5; i += 1) {
        const fail = await fetch(`${baseUrl}/api/client-auth/sign-in/email`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: "contact-b@exemple.test",
            password: "WrongPassword!999",
          }),
        })
        expect(fail.status, `lockout attempt ${i}`).toBe(401)
      }
      const locked = await fetch(`${baseUrl}/api/client-auth/sign-in/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "contact-b@exemple.test",
          password: FIXTURE_PASSWORD,
        }),
      })
      expect(locked.status).toBe(401)
      const lockedJson = (await locked.json()) as { message?: string }
      expect(lockedJson.message).toBe(unknownJson.message)
    })
  }
)
