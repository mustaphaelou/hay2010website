import { beforeAll, describe, expect, it } from "vitest"

import {
  PDF_101,
  PLAN_101,
  PROPOSAL_201,
} from "../../scripts/odoo-test-fixtures.mjs"
import {
  expectStickyPortalTable,
  signInFixture,
  toPageDocument,
} from "./espace-client-helpers"
import { baseUrl, fetchPage, getSetCookies, textOf } from "./helpers"

/**
 * Production-build HTTP acceptance for `CLIENT_PORTAL_SOURCE=odoo` against the
 * loopback JSON-2 Odoo fake (#185, ADR-0011). Only runs in the dedicated
 * scenario started by `scripts/test-http.mjs`.
 */
const IS_ODOO_PORTAL_SCENARIO =
  process.env.TEST_HTTP_SCENARIO === "espace-client-odoo"

const ODOO_BASE_URL = (process.env.TEST_ODOO_BASE_URL ?? "").replace(/\/+$/, "")
const ODOO_API_KEY = process.env.TEST_ODOO_API_KEY ?? ""
const ODOO_DATABASE = process.env.TEST_ODOO_DATABASE ?? ""

function expectPrivateHeaders(
  response: Pick<Response, "headers">,
  label: string
): void {
  expect(
    response.headers.get("cache-control") ?? "",
    `${label}: cache-control must be no-store`
  ).toContain("no-store")
  expect(
    response.headers.get("x-robots-tag") ?? "",
    `${label}: x-robots-tag must be noindex`
  ).toContain("noindex")
}

function expectNoOdooLeak(response: Response, body: string): void {
  for (const marker of [ODOO_BASE_URL, ODOO_API_KEY, ODOO_DATABASE]) {
    if (!marker) continue
    expect(body, `response body leaked ${marker}`).not.toContain(marker)
    for (const [name, value] of response.headers) {
      expect(value, `response header ${name} leaked ${marker}`).not.toContain(
        marker
      )
    }
  }
  expect(body).not.toContain("/json/2/")
  expect(body).not.toContain("attachment_id")
}

describe.skipIf(!IS_ODOO_PORTAL_SCENARIO)(
  "Espace client Odoo HTTP suite (CLIENT_PORTAL_SOURCE=odoo)",
  () => {
    let orgACookie = ""

    beforeAll(async () => {
      expect(ODOO_BASE_URL, "TEST_ODOO_BASE_URL must be set").toBeTruthy()
      expect(ODOO_API_KEY, "TEST_ODOO_API_KEY must be set").toBeTruthy()
      expect(ODOO_DATABASE, "TEST_ODOO_DATABASE must be set").toBeTruthy()
      orgACookie = await signInFixture("contact-a@exemple.test")
    })

    it("keeps the portal out of the sitemap and answers anonymous reads with private redirects/401", async () => {
      const sitemap = await fetch(`${baseUrl}/sitemap.xml`, {
        signal: AbortSignal.timeout(10_000),
      })
      expect(sitemap.status).toBe(200)
      expect(await sitemap.text()).not.toContain("/espace-client")

      for (const pathname of [
        "/espace-client",
        "/espace-client/dossiers/101",
      ]) {
        const response = await fetch(`${baseUrl}${pathname}`, {
          redirect: "manual",
          signal: AbortSignal.timeout(10_000),
        })
        expect(response.status, pathname).toBe(307)
        expect(response.headers.get("location") ?? "").toContain(
          "/espace-client/connexion"
        )
        expectPrivateHeaders(response, pathname)
      }

      const anonDownload = await fetch(
        `${baseUrl}/api/espace-client/dossiers/101/documents/9001`,
        { redirect: "manual", signal: AbortSignal.timeout(10_000) }
      )
      expect(anonDownload.status).toBe(401)
      expectPrivateHeaders(anonDownload, "anonymous download")
      expect(anonDownload.headers.get("x-content-type-options")).toBe("nosniff")
    })

    it("keeps the enabled portal out of public navigation and refuses uninvited sign-in (#186)", async () => {
      // No public link when the portal is enabled: the sitemap test above
      // proves the crawler surface; this proves the visible navigation/footer.
      for (const pathname of ["/", "/contact", "/mentions-legales"]) {
        const response = await fetch(`${baseUrl}${pathname}`, {
          redirect: "manual",
          signal: AbortSignal.timeout(10_000),
        })
        expect(response.status, pathname).toBe(200)
        const html = await response.text()
        expect(
          html,
          `${pathname} must not link or mention /espace-client when enabled`
        ).not.toContain("/espace-client")
      }

      // The sign-in page renders for an enabled portal, never cached or
      // indexed, and offers no public registration path.
      const signInPage = await fetchPage("/espace-client/connexion")
      expect(signInPage.status).toBe(200)
      expectPrivateHeaders(signInPage, "/espace-client/connexion")
      const signInHtml = signInPage.html
      expect(signInHtml).toContain("Connexion à l’Espace client")
      expect(signInHtml).not.toContain("/inscription")
      expect(signInHtml).not.toContain("Créer un compte")
      expect(signInHtml).not.toContain("Accès sur invitation")
      const signInMain = signInPage.document.querySelector("main")
      const signInFooter = signInPage.document.querySelector("footer")
      expect(signInMain?.querySelectorAll('[data-slot="card"]')).toHaveLength(0)
      for (const name of ["email", "password"] as const) {
        const input = signInMain?.querySelector(`input[name="${name}"]`)
        expect(input?.getAttribute("data-slot")).toBe("input")
        expect(input?.getAttribute("data-surface")).toBe("paper")
      }
      expect(textOf(signInFooter!)).toContain(
        "Aucune inscription publique n’est disponible."
      )
      expect(textOf(signInMain!)).not.toContain("Aucune inscription publique")
      expect(textOf(signInMain!)).toContain(
        "Mot de passe oublié ou accès bloqué"
      )

      // Public sign-up is refused outright, without a client cookie.
      const signUp = await fetch(`${baseUrl}/api/client-auth/sign-up/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "invite-inconnu@exemple.test",
          password: "Uninvited!Pass2026",
        }),
      })
      expect(signUp.status).toBe(403)
      expect(
        getSetCookies(signUp.headers).filter((cookie) =>
          cookie.includes("hay2010-client")
        ),
        "a refused sign-up must set no client cookie"
      ).toEqual([])
      expect(await signUp.text()).not.toContain("invite-inconnu@exemple.test")

      // An e-mail that no HAY2010 contact registered is refused with the same
      // generic French 401 as a wrong password: no session, no client cookie,
      // no echo of the address, no fixture fallback.
      const uninvited = await fetch(
        `${baseUrl}/api/client-auth/sign-in/email`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: "invite-inconnu@exemple.test",
            password: "Uninvited!Pass2026",
          }),
        }
      )
      expect(uninvited.status).toBe(401)
      expectPrivateHeaders(uninvited, "uninvited sign-in")
      expect(
        getSetCookies(uninvited.headers).filter((cookie) =>
          cookie.includes("hay2010-client")
        ),
        "an uninvited sign-in must set no client cookie"
      ).toEqual([])
      const uninvitedBody = await uninvited.text()
      expect(uninvitedBody).toContain(
        "Adresse e-mail ou mot de passe incorrect"
      )
      expect(uninvitedBody).not.toContain("invite-inconnu@exemple.test")
      expect(uninvitedBody).not.toContain("FIX-ORG")
    })

    it("lists Org A dossiers from Odoo only, in updatedAt order, with no fixture fallback or Odoo leak", async () => {
      const res = await fetch(`${baseUrl}/espace-client`, {
        redirect: "manual",
        headers: { Cookie: orgACookie },
      })
      expect(res.status).toBe(200)
      expectPrivateHeaders(res, "/espace-client")
      const html = await res.text()

      expect(html).toContain("Société Exemple Alpha")
      expect(html).toContain("Se déconnecter")
      for (const needle of [
        "ODOO-PRJ-101",
        "ODOO-DEV-103",
        "ODOO-DEM-102",
        "Projet Odoo - Renforcement de la distribution basse tension",
        "Devis Odoo - Maintenance préventive des groupes de froid",
        "Demande Odoo - Étude de l’éclairage extérieur",
        "Projet",
        "Devis",
        "Demande",
      ]) {
        expect(html).toContain(needle)
      }

      const tbodyStart = html.indexOf("<tbody")
      const tbodyEnd = html.indexOf("</tbody>")
      expect(tbodyStart).not.toBe(-1)
      expect(tbodyEnd).toBeGreaterThan(tbodyStart)
      const tbody = html.slice(tbodyStart, tbodyEnd)
      const prjIdx = tbody.indexOf("ODOO-PRJ-101")
      const devIdx = tbody.indexOf("ODOO-DEV-103")
      const demIdx = tbody.indexOf("ODOO-DEM-102")
      expect(prjIdx).toBeGreaterThan(-1)
      expect(devIdx).toBeGreaterThan(prjIdx)
      expect(demIdx).toBeGreaterThan(devIdx)

      // Odoo data only: the fixture provider corpus must never leak in.
      for (const fixtureOnly of [
        "PRJ-2026-003",
        "DEV-2026-041",
        "DEM-2026-014",
        "Renforcement de la distribution basse tension — Bâtiment Nord",
        "Atelier Bêta",
        "DEV-2026-088",
        "ODOO-DEV-201",
      ]) {
        expect(html).not.toContain(fixtureOnly)
      }
      expect(html).not.toContain("Documents partagés")
      expect(html).not.toContain("Télécharger")
      await expectStickyPortalTable(toPageDocument(res, html), {
        label: "odoo /espace-client Dossiers client",
        mobileListLabel: "Dossiers de Société Exemple Alpha",
        expectedMobileItems: ["ODOO-PRJ-101", "ODOO-DEV-103", "ODOO-DEM-102"],
      })
      expectNoOdooLeak(res, html)
    })

    it("renders an Odoo dossier detail with its details and shared documents only", async () => {
      const res = await fetch(`${baseUrl}/espace-client/dossiers/101`, {
        redirect: "manual",
        headers: { Cookie: orgACookie },
      })
      expect(res.status).toBe(200)
      expectPrivateHeaders(res, "/espace-client/dossiers/101")
      const html = await res.text()

      for (const needle of [
        "ODOO-PRJ-101",
        "Projet Odoo - Renforcement de la distribution basse tension",
        "En cours d’exécution",
        "Résumé",
        "Projet Odoo de réorganisation des tableaux divisionnaires du Bâtiment Nord.",
        "Électricité &amp; réseaux",
        "Bâtiment Nord — Rabat",
        "Consultation seule",
        "Documents partagés",
        "cahier-des-charges-prj-101.pdf",
        "planning-intervention-prj-101.txt",
        "PDF",
        'data-media-type="application/pdf"',
        'dateTime="2026-12-18T15:10:00.000Z"',
        'dateTime="2026-12-17T11:00:00.000Z"',
        "/api/espace-client/dossiers/101/documents/9001",
        "/api/espace-client/dossiers/101/documents/9002",
        'aria-label="Télécharger cahier-des-charges-prj-101.pdf"',
      ]) {
        expect(html).toContain(needle)
      }
      expect(html).toMatch(/\d+(?:,\d+)?\s*(?:o|ko|Mo|Go)/)
      await expectStickyPortalTable(toPageDocument(res, html), {
        label: "odoo /espace-client/dossiers/101 Documents partagés",
        mobileListLabel: "Documents partagés pour le dossier ODOO-PRJ-101",
        expectedMobileItems: [
          "cahier-des-charges-prj-101.pdf",
          "planning-intervention-prj-101.txt",
        ],
      })

      for (const hidden of [
        "note-interne-non-partagee-odoo",
        "CONFIDENTIEL INTERNE ODOO",
        "ancien-bordereau-retire-odoo",
        "ACCES RETIRE ODOO",
        "note-interne-demande-102",
        "FIX-ORG-B",
        "ODOO-DEV-201",
        "proposition-dev-201-beta.txt",
      ]) {
        expect(html).not.toContain(hidden)
      }
      expectNoOdooLeak(res, html)

      const emptyDocs = await fetch(`${baseUrl}/espace-client/dossiers/102`, {
        redirect: "manual",
        headers: { Cookie: orgACookie },
      })
      expect(emptyDocs.status).toBe(200)
      const emptyHtml = await emptyDocs.text()
      expect(emptyHtml).toContain("Documents partagés")
      expect(emptyHtml).toContain("Aucun document partagé pour ce dossier.")
      expect(emptyHtml).not.toContain(
        "/api/espace-client/dossiers/102/documents/"
      )
      expect(emptyHtml).not.toContain("Documents temporairement indisponibles")
      expectNoOdooLeak(emptyDocs, emptyHtml)
    })

    it("downloads Odoo shared documents with exact bytes and safe headers", async () => {
      const pdf = await fetch(
        `${baseUrl}/api/espace-client/dossiers/101/documents/9001`,
        { redirect: "manual", headers: { Cookie: orgACookie } }
      )
      expect(pdf.status).toBe(200)
      expect(pdf.headers.get("content-type")).toBe("application/pdf")
      const disposition = pdf.headers.get("content-disposition") ?? ""
      expect(disposition.startsWith("attachment;")).toBe(true)
      expect(disposition).toContain("cahier-des-charges-prj-101.pdf")
      expect(pdf.headers.get("pragma")).toBe("no-cache")
      expect(pdf.headers.get("x-content-type-options")).toBe("nosniff")
      expectPrivateHeaders(pdf, "Odoo PDF download")
      const pdfBytes = new Uint8Array(await pdf.arrayBuffer())
      expect(new TextDecoder().decode(pdfBytes)).toBe(PDF_101)
      expect(pdfBytes.byteLength).toBe(Buffer.byteLength(PDF_101, "utf8"))
      const contentLength = pdf.headers.get("content-length")
      if (contentLength !== null) {
        expect(contentLength).toBe(String(pdfBytes.byteLength))
      }
      expectNoOdooLeak(pdf, "")

      const text = await fetch(
        `${baseUrl}/api/espace-client/dossiers/101/documents/9002`,
        { redirect: "manual", headers: { Cookie: orgACookie } }
      )
      expect(text.status).toBe(200)
      expect(text.headers.get("content-type")).toBe("text/plain; charset=utf-8")
      const textBody = await text.text()
      expect(textBody).toBe(PLAN_101)
      expect(text.headers.get("content-disposition") ?? "").toContain(
        "planning-intervention-prj-101.txt"
      )
      expectPrivateHeaders(text, "Odoo text download")
      expectNoOdooLeak(text, textBody)

      for (const method of ["POST", "PUT", "DELETE"]) {
        const write = await fetch(
          `${baseUrl}/api/espace-client/dossiers/101/documents/9001`,
          { method, headers: { Cookie: orgACookie } }
        )
        expect(write.status, `${method} download`).toBe(405)
      }
    })

    it("answers unshared, revoked, foreign and malformed dossier/document identifiers with 404", async () => {
      const badDownloadPaths = [
        "/api/espace-client/dossiers/101/documents/9003",
        "/api/espace-client/dossiers/101/documents/9004",
        "/api/espace-client/dossiers/201/documents/9101",
        "/api/espace-client/dossiers/101/documents/9101",
        "/api/espace-client/dossiers/201/documents/9001",
        "/api/espace-client/dossiers/101/documents/99999",
        "/api/espace-client/dossiers/101/documents/abc",
        "/api/espace-client/dossiers/101/documents/00101",
        "/api/espace-client/dossiers/abc/documents/9001",
        "/api/espace-client/dossiers/0/documents/9001",
        "/api/espace-client/dossiers/101/documents/bad..id",
        "/api/espace-client/dossiers/101/documents/foo%2Fbar",
      ]
      for (const pathname of badDownloadPaths) {
        const res = await fetch(`${baseUrl}${pathname}`, {
          redirect: "manual",
          headers: { Cookie: orgACookie },
        })
        expect(res.status, pathname).toBe(404)
        expectPrivateHeaders(res, pathname)
        const body = await res.text()
        for (const hidden of [
          "CONFIDENTIEL INTERNE ODOO",
          "ACCES RETIRE ODOO",
          "FIX-ORG-B",
          "ODOO-DEV-201",
          "%PDF-",
        ]) {
          expect(body, pathname).not.toContain(hidden)
        }
        expectNoOdooLeak(res, body)
      }

      for (const pathname of [
        "/espace-client/dossiers/201",
        "/espace-client/dossiers/99999",
        "/espace-client/dossiers/abc",
        "/espace-client/dossiers/0",
        "/espace-client/dossiers/00101",
        "/espace-client/dossiers/bad..id",
        "/espace-client/dossiers/foo%2Fbar",
      ]) {
        const res = await fetch(`${baseUrl}${pathname}`, {
          redirect: "manual",
          headers: { Cookie: orgACookie },
        })
        expect(res.status, pathname).toBe(404)
        const body = await res.text()
        expect(body).not.toContain("ODOO-DEV-201")
        expect(body).not.toContain("Atelier Bêta")
        expect(body).not.toContain("Karim Idrissi")
        expectNoOdooLeak(res, body)
      }
    })

    it("answers 404 when Odoo returns a different dossier id than the one requested (#179 review)", async () => {
      const misreport = async () => {
        const response = await fetch(
          `${ODOO_BASE_URL}/__test/misreport-next-dossier-id`,
          { method: "POST" }
        )
        expect(response.status).toBe(204)
      }

      await misreport()
      const detail = await fetch(`${baseUrl}/espace-client/dossiers/101`, {
        redirect: "manual",
        headers: { Cookie: orgACookie },
      })
      expect(detail.status).toBe(404)
      expectPrivateHeaders(detail, "/espace-client/dossiers/101 mismatched id")
      const detailHtml = await detail.text()
      expect(detailHtml).not.toContain("ODOO-PRJ-101")
      expect(detailHtml).not.toContain(
        "Renforcement de la distribution basse tension"
      )
      expectNoOdooLeak(detail, detailHtml)

      await misreport()
      const download = await fetch(
        `${baseUrl}/api/espace-client/dossiers/101/documents/9001`,
        { redirect: "manual", headers: { Cookie: orgACookie } }
      )
      expect(download.status).toBe(404)
      expectPrivateHeaders(
        download,
        "/api/espace-client/dossiers/101/documents/9001 mismatched id"
      )
      const downloadBody = await download.text()
      expect(downloadBody).not.toContain("%PDF-")
      expectNoOdooLeak(download, downloadBody)
    })

    it("scopes Org B symmetrically and streams only its own shared document", async () => {
      const orgBCookie = await signInFixture("contact-b@exemple.test")
      const list = await fetch(`${baseUrl}/espace-client`, {
        redirect: "manual",
        headers: { Cookie: orgBCookie },
      })
      expect(list.status).toBe(200)
      const listHtml = await list.text()
      expect(listHtml).toContain("Société Exemple Bêta")
      expect(listHtml).toContain("ODOO-DEV-201")
      for (const hidden of [
        "ODOO-PRJ-101",
        "ODOO-DEV-103",
        "ODOO-DEM-102",
        "cahier-des-charges-prj-101.pdf",
      ]) {
        expect(listHtml).not.toContain(hidden)
      }

      const foreignDetail = await fetch(
        `${baseUrl}/espace-client/dossiers/101`,
        { redirect: "manual", headers: { Cookie: orgBCookie } }
      )
      expect(foreignDetail.status).toBe(404)

      const detail = await fetch(`${baseUrl}/espace-client/dossiers/201`, {
        redirect: "manual",
        headers: { Cookie: orgBCookie },
      })
      expect(detail.status).toBe(200)
      const detailHtml = await detail.text()
      expect(detailHtml).toContain("proposition-dev-201-beta.txt")
      expect(detailHtml).not.toContain("cahier-des-charges-prj-101.pdf")
      expect(detailHtml).not.toContain("9001")

      const ownDoc = await fetch(
        `${baseUrl}/api/espace-client/dossiers/201/documents/9101`,
        { redirect: "manual", headers: { Cookie: orgBCookie } }
      )
      expect(ownDoc.status).toBe(200)
      const ownBytes = await ownDoc.text()
      expect(ownBytes).toBe(PROPOSAL_201)
      expectPrivateHeaders(ownDoc, "Org B download")
      expectNoOdooLeak(ownDoc, ownBytes)

      for (const crossPath of [
        "/api/espace-client/dossiers/101/documents/9001",
        "/api/espace-client/dossiers/201/documents/9001",
        "/api/espace-client/dossiers/101/documents/9101",
      ]) {
        const cross = await fetch(`${baseUrl}${crossPath}`, {
          redirect: "manual",
          headers: { Cookie: orgBCookie },
        })
        expect(cross.status, crossPath).toBe(404)
      }
    })

    it("distinguishes an empty organisation from an upstream Odoo failure", async () => {
      const emptyCookie = await signInFixture("contact-vide@exemple.test")
      const empty = await fetch(`${baseUrl}/espace-client`, {
        redirect: "manual",
        headers: { Cookie: emptyCookie },
      })
      expect(empty.status).toBe(200)
      const emptyHtml = await empty.text()
      expect(emptyHtml).toContain("Aucun dossier pour le moment")
      expect(emptyHtml).not.toContain("Service temporairement indisponible")
      expect(emptyHtml).not.toContain("ODOO-PRJ-101")
      expectNoOdooLeak(empty, emptyHtml)

      const unavailableCookie = await signInFixture(
        "contact-indisponible@exemple.test"
      )
      const unavailable = await fetch(`${baseUrl}/espace-client`, {
        redirect: "manual",
        headers: { Cookie: unavailableCookie },
      })
      expect(unavailable.status).toBe(200)
      const unavailableHtml = await unavailable.text()
      expect(unavailableHtml).toContain("Service temporairement indisponible")
      expect(unavailableHtml).not.toContain("Aucun dossier pour le moment")
      expect(unavailableHtml).not.toContain("ODOO-PRJ-101")
      expect(unavailableHtml).not.toContain("ODOO-DEV-201")
      expectNoOdooLeak(unavailable, unavailableHtml)

      const unavailableDetail = await fetch(
        `${baseUrl}/espace-client/dossiers/101`,
        { redirect: "manual", headers: { Cookie: unavailableCookie } }
      )
      expect(unavailableDetail.status).toBe(200)
      const unavailableDetailHtml = await unavailableDetail.text()
      expect(unavailableDetailHtml).toContain(
        "Service temporairement indisponible"
      )
      expect(unavailableDetailHtml).not.toContain(
        "Renforcement de la distribution basse tension"
      )
      expectNoOdooLeak(unavailableDetail, unavailableDetailHtml)

      const unavailableDownload = await fetch(
        `${baseUrl}/api/espace-client/dossiers/101/documents/9001`,
        { redirect: "manual", headers: { Cookie: unavailableCookie } }
      )
      expect(unavailableDownload.status).toBe(503)
      expectPrivateHeaders(unavailableDownload, "unavailable Odoo download")
      const unavailableBody = await unavailableDownload.text()
      expect(unavailableBody).toContain("temporairement indisponible")
      expect(unavailableBody).not.toContain("%PDF-")
      expect(unavailableBody).not.toContain("Error:")
      expect(unavailableBody).not.toContain(" at ")
      expectNoOdooLeak(unavailableDownload, unavailableBody)
    })
  }
)
