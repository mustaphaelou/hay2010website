/**
 * CMS verification suite for ticket #30 — runs only through `npm run test:cms`
 * against a disposable `postgres:16-alpine` (port 5530), a production build made
 * with `CONTENT_SOURCE=cms`, and the seeded fixture corpus.
 *
 * It asserts the observable surface over HTTP, the same seam the rest of the
 * suite uses: status codes, JSON bodies and rendered documents. No page or
 * server module is imported; the static admin policy rows are asserted as
 * independent expected literals over the served HTML, and the only other
 * non-HTTP checks live in `schema.test.ts` (static schema/migration guards),
 * `storage-config.test.ts` (pure object-storage configuration) and the single
 * lock-duration read in the #109 session block below (Payload hides
 * `lockUntil` from every REST response).
 *
 * The fixture-vs-CMS parity comparison runs in `scripts/test-cms.mjs` BEFORE
 * this suite (the suite mutates the seeded content on purpose), so the parity
 * phase always compares two pristine corpora.
 *
 * Mutation order matters: each `it` documents the state it leaves behind; later
 * tests restore what they changed so the suite stays re-runnable on one seed.
 */
import { parse } from "node-html-parser"
import type { HTMLElement } from "node-html-parser"
import { Client } from "pg"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { SEED_ACCOUNTS, seedPassword } from "../../lib/payload/seed-accounts"
import {
  authHeaders,
  cookieName,
  lastLoginMethodCookie,
  SESSION_COOKIE_NAME_SUFFIX,
  setCookieHeaders,
  signIn,
  type Session,
} from "./auth-helpers"

const BASE_URL = (
  process.env.CMS_TEST_BASE_URL ?? "http://127.0.0.1:3130"
).replace(/\/+$/, "")
const PASSWORD = seedPassword()

/** Guardian of the fixture corpus: the launch strings the seed must reproduce. */
const FIXTURE = {
  homepageTitle: "Éclairage public et électrification à Rabat",
  homepageHeadTitle: "HAY2010 — Éclairage public et électrification à Rabat",
  homepageHeroTagline:
    "Depuis plus de 10 ans, HAY2010 accompagne les collectivités et les entreprises dans leurs projets d’éclairage public et d’électrification.",
  aProposChapter: "Activité et périmètre",
  domainesIndexTitle: "Nos domaines d’activité",
  realisationsHeadline: "Références sur demande.",
  contactIntroFragment: "Le site ne comporte pas de formulaire.",
  careerEmptyState: "Aucune offre n’est ouverte pour le moment.",
  publishedDomains: [
    "eclairage-public",
    "installations-electriques",
    "infrastructures-reseaux-electriques",
  ],
  gatedDomains: ["energies-renouvelables", "fourniture-equipements"],
} as const

/** The six P1 rubrique pages: the CMS global that feeds each served route. */
const P1_RUBRIQUE_PAGES = [
  { global: "homepage", route: "/" },
  { global: "entreprise", route: "/a-propos" },
  { global: "metiers", route: "/domaines-activite" },
  { global: "realisations", route: "/realisations" },
  { global: "contact", route: "/contact" },
  { global: "carrieres", route: "/carrieres" },
] as const

const CLEARED_MEDIA_FILENAME = "media-droits-valides.png"
const PENDING_MEDIA_FILENAME = "media-droits-en-attente.png"

type Role = "developer" | "owner" | "editor"

interface RestList<T> {
  docs: T[]
  totalDocs: number
}

interface RestGlobal<T> {
  result?: T
}

interface GlobalHomepage {
  hero: {
    title: string
    subtitle?: string | null
    image?: (number | null) | { id: number } | null
  }
  seo: { title?: string | null; description?: string | null }
  _status?: string
}

/** The SEO group shape shared by all six P1 page globals. */
interface GlobalSeo {
  seo: { title?: string | null; description?: string | null }
}

/** A short phrase per route; the brand affix is added by the SEO resolver. */
function titleMarker(global: string): string {
  return `Titre SEO ${global} #42`
}

function expectedTitle(route: string, marker: string): string {
  return route === "/" ? `HAY2010 — ${marker}` : `${marker} — HAY2010`
}

interface RestDomaine {
  id: number
  slug: string
  title: string
  summary?: string | null
  _status?: string
  presentation?: { title?: string | null; body?: unknown }
  prestations?: {
    title?: string | null
    items?: Array<{ label: string; description?: string | null }> | null
  }
  methods?: {
    title?: string | null
    items?: Array<{ title: string; body?: string | null }> | null
  }
  contactCta?: { title?: string | null }
  seo?: { description?: string | null }
}

interface RestJob {
  id: number
  title: string
  slug: string
  openingStatus: string
  applicationEmail?: string | null
  summary?: string | null
  _status?: string
}

interface RestMedia {
  id: number
  filename: string
  rightsStatus: string
  rightsBasis?: string | null
  rightsReference?: string | null
  url?: string
  sizes?: Record<string, { url?: string }>
}

interface RestProject {
  id: number
}

interface RestCommunique {
  id: number
}

/** A minimal Lexical paragraph document, the shape the seed writes too. */
function richText(text: string): Record<string, unknown> {
  return {
    root: {
      type: "root",
      format: "",
      indent: 0,
      version: 1,
      direction: null,
      children: [
        {
          type: "paragraph",
          format: "",
          indent: 0,
          version: 1,
          direction: null,
          textFormat: 0,
          children: [
            {
              type: "text",
              text,
              detail: 0,
              format: 0,
              mode: "normal",
              style: "",
              version: 1,
            },
          ],
        },
      ],
    },
  }
}

function account(role: Role) {
  const found = SEED_ACCOUNTS.find((candidate) => candidate.role === role)
  if (!found) throw new Error(`No seed account for role ${role}`)
  return found
}

/** Log a staff account in through Better Auth and return its session cookie pair. */
async function login(role: Role): Promise<Session> {
  const { response, session } = await signIn(
    BASE_URL,
    account(role).email,
    PASSWORD
  )
  expect(response.status, `${role} login must succeed`).toBe(200)
  expect(
    session,
    `${role} login must return a Better Auth session cookie`
  ).toBeTruthy()
  return session as Session
}

function headers(
  session: Session | null,
  extra: Record<string, string> = {}
): Record<string, string> {
  return authHeaders(session, extra)
}

/** Authenticated JSON request against the Payload REST API. */
async function rest(
  session: Session | null,
  path: string,
  init: { method?: string; body?: unknown } = {}
): Promise<Response> {
  const requestHeaders = headers(session)
  if (init.body !== undefined)
    requestHeaders["Content-Type"] = "application/json"
  return fetch(`${BASE_URL}${path}`, {
    method: init.method ?? "GET",
    headers: requestHeaders,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
}

/**
 * Resolve a URL a visitor would receive.
 *
 * Local-disk uploads are root-relative and served by the CMS server. With
 * object storage (#86) an upload URL is the absolute public custom domain,
 * which does not resolve inside the harness; map that origin to the loopback
 * S3 test server when it is present.
 */
function servedUrl(url: string): string {
  const resolved = new URL(url, BASE_URL)
  const testOrigin = process.env.CMS_TEST_S3_PUBLIC_URL
  const testServer = process.env.CMS_TEST_S3_URL
  const testBucket = process.env.CMS_TEST_S3_BUCKET
  if (
    testOrigin &&
    testServer &&
    testBucket &&
    resolved.origin === new URL(testOrigin).origin
  ) {
    return `${testServer}/${testBucket}${resolved.pathname}`
  }
  return resolved.toString()
}

/** A public document request (what a visitor receives). */
async function page(path: string): Promise<{ status: number; html: string }> {
  const url = /^https?:\/\//u.test(path)
    ? servedUrl(path)
    : `${BASE_URL}${path}`
  const response = await fetch(url, { headers: { "Accept-Language": "fr" } })
  return { status: response.status, html: await response.text() }
}

/**
 * Head fields of a served document, read from the bytes a visitor receives.
 *
 * The metadata-title rule (#42) reaches the browser title, both share-card
 * titles and the JSON-LD WebPage name. The h1, description and canonical are
 * independent of it and must stay byte-identical.
 */
function headFields(html: string) {
  const document = parse(html)
  const metaContent = (selector: string): string =>
    document.querySelector(selector)?.getAttribute("content")?.trim() ?? ""
  const jsonLdText =
    document.querySelector('script[type="application/ld+json"]')?.text ?? ""
  let webPageName = ""
  if (jsonLdText.trim()) {
    const graph = JSON.parse(jsonLdText) as {
      "@graph": Array<{ "@type": string; name?: string }>
    }
    const webPage = graph["@graph"].find((node) =>
      ["WebPage", "AboutPage", "ContactPage", "CollectionPage"].includes(
        node["@type"]
      )
    )
    webPageName = webPage?.name ?? ""
  }
  return {
    title: document.querySelector("title")?.text.trim() ?? "",
    ogTitle: metaContent('meta[property="og:title"]'),
    twitterTitle: metaContent('meta[name="twitter:title"]'),
    webPageName,
    heading: document.querySelector("h1")?.text.trim() ?? "",
    description: metaContent('meta[name="description"]'),
    canonical:
      document
        .querySelector('link[rel="canonical"]')
        ?.getAttribute("href")
        ?.trim() ?? "",
  }
}

/**
 * Poll a public page until `predicate` holds.
 *
 * Payload's `afterChange` hooks revalidate Next's cached route asynchronously:
 * a PATCH can return before the re-render lands, so one immediate GET can race
 * the revalidation (observed once in 35 runs of the media-rights tests). A
 * bounded poll keeps the assertion strict — the expected state must appear
 * within the bound — instead of sleeping for a fixed delay or weakening it.
 */
async function waitForPage(
  path: string,
  predicate: (result: { status: number; html: string }) => boolean,
  { attempts = 20, delayMs = 250 }: { attempts?: number; delayMs?: number } = {}
): Promise<{ status: number; html: string }> {
  let result = await page(path)
  for (
    let attempt = 0;
    attempt < attempts && !predicate(result);
    attempt += 1
  ) {
    await new Promise((resolve) => setTimeout(resolve, delayMs))
    result = await page(path)
  }
  return result
}

async function restJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T
}

async function getGlobal<T>(session: Session | null, slug: string): Promise<T> {
  const response = await rest(session, `/api/globals/${slug}`)
  expect(response.status).toBe(200)
  // A global GET returns the document itself; a global POST wraps it in
  // `{ message, result }`.
  const body = await restJson<T & RestGlobal<T>>(response)
  return (body.result ?? body) as T
}

async function patchGlobal(
  session: Session,
  slug: string,
  body: unknown
): Promise<Response> {
  // Payload's REST surface updates a global with POST (not PATCH).
  return rest(session, `/api/globals/${slug}`, { method: "POST", body })
}

async function listCollection<T>(
  session: Session | null,
  collection: string,
  query = ""
): Promise<T[]> {
  const response = await rest(
    session,
    `/api/${collection}?limit=100&depth=0${query}`
  )
  expect(response.status, `${collection} list must answer 200`).toBe(200)
  const body = await restJson<RestList<T>>(response)
  return body.docs
}

async function findDomaine(slug: string): Promise<RestDomaine> {
  const domains = await listCollection<RestDomaine>(
    developer,
    "domaines",
    "&draft=true"
  )
  const found = domains.find((domain) => domain.slug === slug)
  if (!found) throw new Error(`Seeded domain ${slug} not found`)
  return found
}

async function findMedia(filename: string): Promise<RestMedia> {
  const media = await listCollection<RestMedia>(developer, "media")
  const found = media.find((record) => record.filename === filename)
  if (!found) throw new Error(`Seeded media ${filename} not found`)
  return found
}

/**
 * Upload a real image through the REST multipart contract the admin form uses
 * (`_payload` = JSON document data, `file` = the Blob). The rights tests need
 * actual bytes because `media` is an upload collection; the bytes are the valid
 * 1×1 PNG the Logo client suite already uses, so no binary fixture is checked in.
 */
async function uploadMediaAs(
  session: Session,
  filename: string,
  data: Record<string, unknown>
): Promise<Response> {
  const form = new FormData()
  form.set("_payload", JSON.stringify(data))
  const bytes = new Uint8Array(PNG_BYTES.byteLength)
  bytes.set(PNG_BYTES)
  form.set("file", new Blob([bytes], { type: "image/png" }), filename)
  return fetch(`${BASE_URL}/api/media`, {
    method: "POST",
    headers: headers(session),
    body: form,
  })
}

/* ------------------------------------------------------------------------- *
 * Logo client helpers (#68/#69, ADR-0003)
 * ------------------------------------------------------------------------- */

interface RestClientLogo {
  id: number
  name: string
  isActive?: boolean | null
  _order?: string | null
  url?: string | null
  filename?: string | null
  mimeType?: string | null
}


/**
 * Real, tiny uploads — no binary fixtures are checked in. The bytes are valid
 * images (a 1×1 PNG, a 1×1 WebP, a minimal SVG): #69 uploads them as-is, and
 * #70 owns the magic-byte and SVG-safety checks.
 */
const PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
)
const WEBP_BYTES = Buffer.from(
  "UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAUAmJaQAA3AA/vuUAAA=",
  "base64"
)
const SVG_TEXT =
  '<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 40"><text x="4" y="28" font-family="sans-serif" font-size="20">Acme</text></svg>'
const JPEG_BYTES = Buffer.from(
  "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AfwD/2Q==",
  "base64"
)

/** A Blob-safe copy of an upload payload (Node's Buffer is ArrayBufferLike). */
function blobPart(bytes: Uint8Array | string): BlobPart {
  if (typeof bytes === "string") return bytes
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy
}

/**
 * Upload a Logo client through the REST API exactly like the admin does:
 * `multipart/form-data` with the fields in `_payload` and the file in `file`.
 */
async function uploadClientLogo(
  session: Session,
  {
    name,
    filename,
    bytes,
    mimeType,
    isActive = true,
  }: {
    name: string
    filename: string
    bytes: Uint8Array | string
    mimeType: string
    isActive?: boolean
  }
): Promise<Response> {
  const form = new FormData()
  form.set("_payload", JSON.stringify({ name, isActive }))
  form.set("file", new Blob([blobPart(bytes)], { type: mimeType }), filename)
  return fetch(`${BASE_URL}/api/client-logos`, {
    method: "POST",
    headers: headers(session),
    body: form,
  })
}

/** Replace the file of an existing Logo client (multipart PATCH, like the admin). */
async function replaceClientLogoFile(
  session: Session,
  id: number,
  {
    filename,
    bytes,
    mimeType,
  }: { filename: string; bytes: Uint8Array | string; mimeType: string }
): Promise<Response> {
  const form = new FormData()
  // An explicit empty payload keeps the update a pure file replacement.
  form.set("_payload", JSON.stringify({}))
  form.set("file", new Blob([blobPart(bytes)], { type: mimeType }), filename)
  return fetch(`${BASE_URL}/api/client-logos/${id}`, {
    method: "PATCH",
    headers: headers(session),
    body: form,
  })
}

/** Payload's native drag-and-drop endpoint (config-level, `/api/reorder`). */
async function reorderClientLogos(
  session: Session | null,
  body: unknown
): Promise<Response> {
  return rest(session, "/api/reorder", { method: "POST", body })
}

/** Direct `section` children of the served `<main>` (the Accueil trame is flat). */
function sectionsOf(html: string): HTMLElement[] {
  const document = parse(html)
  const main = document.querySelector("main")
  if (!main) throw new Error("the served document has no <main>")
  return main.childNodes.filter(
    (node): node is HTMLElement =>
      node.nodeType === 1 && (node as HTMLElement).tagName === "SECTION"
  )
}

/**
 * The Accueil logo band (#157): a top-level section with no visible heading,
 * named by an aria-label and found through its data-slot.
 */
function clientLogosBand(html: string): HTMLElement {
  const band = parse(html).querySelector('[data-slot="client-logos-band"]')
  if (!band) throw new Error("the homepage must render the client-logos band")
  return band as HTMLElement
}

/** The `<img alt>` values of the logo band, in document order. */
function logoAlts(html: string): string[] {
  return clientLogosBand(html)
    .querySelectorAll("img")
    .map((image) => image.getAttribute("alt") ?? "")
}

async function listClientLogos(
  session: Session | null
): Promise<RestClientLogo[]> {
  return listCollection<RestClientLogo>(session, "client-logos")
}

let developer: Session
let owner: Session
let editor: Session

beforeAll(async () => {
  developer = await login("developer")
  owner = await login("owner")
  editor = await login("editor")
})

describe("embedded admin and gate visibility", () => {
  it("serves the admin login page on the same origin, in French", async () => {
    const shell = await page("/admin")
    expect(shell.status).toBe(200)
    expect(shell.html).toContain("admin/login")

    const login = await page("/admin/login")
    expect(login.status).toBe(200)
    expect(login.html).toMatch(/<html[^>]*\blang="fr"/)
    expect(login.html).toContain("<title>Se connecter — HAY2010</title>")
  })

  it("renders the canonical publication policy rules and separates code-owned from state blockers", async () => {
    const response = await fetch(`${BASE_URL}/admin`, {
      headers: headers(developer),
    })
    expect(response.status).toBe(200)
    const html = await response.text()
    const document = parse(html)
    const text = document.text

    expect(html).toContain("<title>Tableau de bord — HAY2010</title>")
    // Panel 1 — the dashboard renders the production publication policies.
    // These are independent copies of the canonical codes and wording: the
    // suite asserts what the served HTML says, and never calls the policy
    // module as its own oracle.
    expect(text).toContain("Décision de publication — barrières et conditions")
    expect(text).toContain("Code-owned")
    expect(text).toContain("État de publication")

    const familyHeadings = {
      rubrique: "Rubriques et Pages utilitaires",
      domaine: "Domaines d’activité",
      realisation: "Réalisations",
      "offre-emploi": "Offres d’emploi",
      actualite: "Actualités",
    } as const
    type Family = keyof typeof familyHeadings
    const families = Object.keys(familyHeadings) as Family[]

    for (const familyName of families) {
      const family = document.querySelector(
        `[data-publication-family="${familyName}"]`
      )
      expect(family, `the dashboard renders the ${familyName} family`).not.toBeNull()
      expect(
        family?.querySelector("h3")?.text.trim(),
        `the ${familyName} family heading`
      ).toBe(familyHeadings[familyName])
      expect(
        family?.querySelector('[data-publication-source="state"]'),
        `${familyName} publication-state rows`
      ).not.toBeNull()
    }

    // Code-owned band — the three families with a code gate list only that
    // gate; the other two say explicitly there is none.
    const expectedCode = {
      rubrique: {
        codes: ["rubrique.tier-closed"],
        messages: [
          "Palier P2 — inventaire matériel, photographique et RH de l’owner requis (CDC §11).",
          "Palier P2 — autorisations clients, partenaires et certifications requises (CDC §11).",
          "Palier P3 — au moins une actualité approuvée requise ; barrière code-owned des Actualités (fermée au lancement).",
        ],
      },
      domaine: {
        codes: ["domaine.gate-closed"],
        messages: [
          "Périmètre réel à confirmer par écrit par l’owner (CDC §4.3). Barrière code-owned : le palier solaire ne s’ouvre pas depuis l’admin.",
          "Catalogue et autorisations de distribution et de marque manquants (CDC §4.5). Barrière code-owned : ne s’ouvre pas depuis l’admin.",
        ],
      },
      actualite: {
        codes: ["actualite.family-closed"],
        messages: [
          "Palier P3 — barrière code-owned des Actualités (fermée au lancement) : l’admin ne peut pas ouvrir cette famille.",
        ],
      },
    } as const

    for (const familyName of Object.keys(expectedCode) as (keyof typeof expectedCode)[]) {
      const family = document.querySelector(
        `[data-publication-family="${familyName}"]`
      )
      const codeTable = family?.querySelector('[data-publication-source="code"]')
      expect(codeTable, `${familyName} code-owned rows`).not.toBeNull()
      const codeText = codeTable?.text ?? ""
      for (const expected of [
        ...expectedCode[familyName].codes,
        ...expectedCode[familyName].messages,
      ]) {
        expect(codeText, `${familyName} code-owned row: ${expected}`).toContain(expected)
      }
    }

    for (const familyName of ["realisation", "offre-emploi"] as const) {
      const family = document.querySelector(
        `[data-publication-family="${familyName}"]`
      )
      expect(
        family?.querySelector('[data-publication-source="code"]'),
        `${familyName} has no code-owned table`
      ).toBeNull()
      expect(
        family?.text ?? "",
        `${familyName} says there is no code-owned gate`
      ).toContain("Aucune barrière code-owned pour cette famille.")
    }

    // Publication-state band — stable codes and canonical wording per family.
    const expectedState = {
      rubrique: {
        codes: [
          "rubrique.published-revision-missing",
          "rubrique.page-document-missing",
        ],
        messages: ["Page non publiée dans le CMS"],
      },
      domaine: {
        codes: [
          "domaine.published-revision-missing",
          "domaine.page-document-missing",
        ],
        messages: ["Domaine non publié dans le CMS"],
      },
      realisation: {
        codes: [
          "realisation.published-revision-missing",
          "realisation.page-document-missing",
          "realisation.family-closed",
        ],
        messages: [
          "Réalisation non publiée dans le CMS",
          "première Réalisation publiée",
          "ouvre la famille des fiches",
        ],
      },
      "offre-emploi": {
        codes: [
          "offre-emploi.published-revision-missing",
          "offre-emploi.opening-closed",
          "offre-emploi.closing-date-passed",
        ],
        messages: ["Offre d’emploi non publiée dans le CMS"],
      },
      actualite: {
        codes: [
          "actualite.published-revision-missing",
          "actualite.content-missing",
        ],
        messages: [
          "Actualité « exemple-actualite » non publiée dans le CMS",
          "L’actualité « exemple-actualite » est dépourvue du contenu requis",
        ],
      },
    } as const

    for (const familyName of families) {
      const family = document.querySelector(
        `[data-publication-family="${familyName}"]`
      )
      const stateTable = family?.querySelector('[data-publication-source="state"]')
      expect(stateTable, `${familyName} publication-state rows`).not.toBeNull()
      const stateText = stateTable?.text ?? ""
      for (const expected of [
        ...expectedState[familyName].codes,
        ...expectedState[familyName].messages,
      ]) {
        expect(
          stateText,
          `${familyName} publication-state row: ${expected}`
        ).toContain(expected)
      }
    }

    // The retired local copy must not come back in the served admin page.
    for (const retired of [
      "caseStudiesLive",
      "actualitesLive",
      "trois études",
      "trois projets",
      "Barrières et interrupteurs associés",
    ]) {
      expect(text, `retired local copy: ${retired}`).not.toContain(retired)
    }

    // Panel 2 — the code-owned constants are displayed read-only, never as fields.
    expect(html).toContain("Constantes code-owned")
    expect(html).toContain("SOCIETE HAY 2010")

    // Panel 2's conditioned elements come from the module audit, not from a
    // `live` flag: the derived state and the missing labels are rendered.
    expect(html).toContain(
      "Éléments conditionnés (registre des faits, ADR-0005)"
    )
    expect(html).toContain("Agréments ONEE")
    expect(html).toContain("inéligible")
    expect(html).toContain("Certificat ONEE EE HTA-BT")
    expect(html).toContain("Certificat ONEE HTA-BT3")
    expect(html).toContain("Aucune Preuve documentaire enregistrée.")
    // The F-113 careers row is derived by the channel adapter, with its missing
    // requirement labels, instead of a `recrutementMailboxLive` code-gate key.
    expect(html).toContain("Boîte de recrutement (F-113)")
    expect(html).toContain("Boîte recrutement@hay2010.ma ouverte (F-113)")
    expect(html).toContain("Autorisation CNDP F-113 (numéro et date)")
    // The frozen field is documented as no longer read, and the retired code
    // gate rows are gone: the dashboard derives the states instead.
    expect(html).toContain("n’est plus lu")
    expect(html).not.toContain("<code>agrementLive</code>")
    expect(html).not.toContain("<code>recrutementMailboxLive</code>")
  })

  it("does not advertise the framework on the public site", async () => {
    const response = await fetch(`${BASE_URL}/`, {
      headers: { "Accept-Language": "fr" },
    })
    expect(response.status).toBe(200)
    expect(response.headers.get("x-powered-by")).toBeNull()
  })
})

describe("anonymous access is denied where it must be", () => {
  it("rejects anonymous reads of accounts and anonymous writes", async () => {
    const users = await rest(null, "/api/users")
    expect(users.status).toBe(403)

    const writeDomain = await rest(null, "/api/domaines", {
      method: "POST",
      body: { slug: "eclairage-public", title: "x" },
    })
    expect(writeDomain.status).toBe(403)

    const writeGlobal = await rest(null, "/api/globals/homepage", {
      method: "POST",
      body: { hero: { title: "x" } },
    })
    expect(writeGlobal.status).toBe(403)
  })

  it("returns the published page corpus to anonymous readers only", async () => {
    const homepage = await rest(null, "/api/globals/homepage")
    expect(homepage.status).toBe(200)
    const homepageBody = await restJson<GlobalHomepage>(homepage)
    expect(homepageBody.hero.title).toBe(FIXTURE.homepageTitle)
    expect(homepageBody._status).toBe("published")

    const domains = await listCollection<RestDomaine>(null, "domaines")
    expect(domains.map((domain) => domain.slug).sort()).toEqual(
      [...FIXTURE.publishedDomains].sort()
    )

    const media = await listCollection<RestMedia>(null, "media")
    expect(media.map((record) => record.filename)).toEqual([
      CLEARED_MEDIA_FILENAME,
    ])

    // Every opening is a draft at launch: nothing leaks to the public API.
    const jobs = await listCollection<RestJob>(null, "jobs")
    expect(jobs).toEqual([])

    // Gated domains are invisible to anonymous readers even by slug lookup.
    for (const slug of FIXTURE.gatedDomains) {
      const response = await rest(
        null,
        `/api/domaines?where[slug][equals]=${encodeURIComponent(slug)}`
      )
      expect(response.status).toBe(200)
      const body = await restJson<RestList<RestDomaine>>(response)
      expect(body.docs, `${slug} must not leak`).toEqual([])
    }
  })
})

describe("the seeded corpus renders on the P1 route matrix", () => {
  it("renders the homepage copy, repères and réalisations teaser", async () => {
    const home = await page("/")
    expect(home.status).toBe(200)
    expect(home.html).toContain(FIXTURE.homepageTitle)
    expect(home.html).toContain(FIXTURE.homepageHeroTagline)
    // The repères band is code-owned (approved facts), printed by the provider.
    expect(home.html).toContain("Plus de 10 ans d’expérience")
    expect(home.html).toContain("Références sur demande.")
    // The CMS corpus carries no photography at launch: typographic hero fallback.
    expect(home.html).not.toContain(CLEARED_MEDIA_FILENAME)
  })

  it("renders À propos chapters and the domain index/list", async () => {
    const about = await page("/a-propos")
    expect(about.status).toBe(200)
    expect(about.html).toContain(FIXTURE.aProposChapter)
    expect(about.html).toContain("Mission, vision et valeurs")

    const index = await page("/domaines-activite")
    expect(index.status).toBe(200)
    expect(index.html).toContain(FIXTURE.domainesIndexTitle)
    for (const slug of FIXTURE.publishedDomains) {
      expect(index.html).toContain(`/domaines-activite/${slug}`)
    }
    for (const slug of FIXTURE.gatedDomains) {
      expect(index.html).not.toContain(`/domaines-activite/${slug}`)
    }

    const domain = await page("/domaines-activite/eclairage-public")
    expect(domain.status).toBe(200)
    expect(domain.html).toContain("Prestations confirmées")
    expect(domain.html).toContain("Études d’exécution")
  })

  it("renders Réalisations, Contact and Carrières from the seeded corpus", async () => {
    const realisations = await page("/realisations")
    expect(realisations.status).toBe(200)
    expect(realisations.html).toContain(FIXTURE.realisationsHeadline)
    expect(realisations.html).toContain("Références sur demande.")

    const contact = await page("/contact")
    expect(contact.status).toBe(200)
    expect(contact.html).toContain(FIXTURE.contactIntroFragment)
    expect(contact.html).toContain("contact@hay2010.ma")

    const carrieres = await page("/carrieres")
    expect(carrieres.status).toBe(200)
    expect(carrieres.html).toContain(FIXTURE.careerEmptyState)
    // F-113 stays closed: the gated mailbox is never published.
    expect(carrieres.html).not.toContain("recrutement@hay2010.ma")
  })

  it("keeps the legal pages code-owned and the gated routes closed", async () => {
    const mentions = await page("/mentions-legales")
    expect(mentions.status).toBe(200)
    expect(mentions.html).toContain("RC 87305")
    // No CMS global exists for the legal pages: the identity cannot be edited.
    expect(
      (await rest(developer, "/api/globals/mentions-legales")).status
    ).toBe(404)

    for (const route of [
      "/domaines-activite/energies-renouvelables",
      "/domaines-activite/fourniture-equipements",
      "/moyens-et-competences",
      "/references-et-partenaires",
      "/actualites",
    ]) {
      const gated = await page(route)
      expect(gated.status, `${route} must stay gated`).toBe(404)
      expect(gated.html).toContain("Page introuvable")
    }

    // An unknown Domaine slug is validated against the code-owned enum before
    // any CMS query: it answers the same 404, never a Postgres enum 500.
    const unknownDomain = await page("/domaines-activite/domaine-inexistant")
    expect(unknownDomain.status).toBe(404)
    expect(unknownDomain.html).toContain("Page introuvable")

    // #32 builds absolute URLs from the build-time origin; in this test that is
    // the disposable server origin (production bakes https://hay2010.ma).
    const sitemap = await page("/sitemap.xml")
    expect(sitemap.status).toBe(200)
    expect(sitemap.html).toContain(
      `${BASE_URL}/domaines-activite/eclairage-public`
    )
    expect(sitemap.html).not.toContain("energies-renouvelables")
  })
})

describe("the owner edits, publishes and unpublishes content", () => {
  it("edits page copy and it appears without a rebuild (revalidation)", async () => {
    const before = await getGlobal<GlobalHomepage>(owner, "homepage")
    const originalSubtitle = before.hero.subtitle ?? null
    const marker = "Texte réédité par le propriétaire (contrôle #30)."

    const update = await patchGlobal(owner, "homepage", {
      hero: { subtitle: marker },
      _status: "published",
    })
    expect(update.status).toBe(200)

    // No rebuild happened between the PATCH and this GET: the Payload
    // afterChange hook invalidated the route (revalidatePath/revalidateTag).
    // Revalidation is asynchronous (the hook fires before Next's re-render
    // lands), so poll with the shared bounded helper rather than race it.
    const home = await waitForPage("/", (result) =>
      result.html.includes(marker)
    )
    expect(home.status).toBe(200)
    expect(home.html).toContain(marker)

    // Restore the seeded copy for the rest of the suite.
    const restore = await patchGlobal(owner, "homepage", {
      hero: { subtitle: originalSubtitle },
      _status: "published",
    })
    expect(restore.status).toBe(200)
    const restored = await waitForPage(
      "/",
      (result) => !result.html.includes(marker)
    )
    expect(restored.html).not.toContain(marker)
  })

  it("uses the owner's metadata title in the head, not in the heading, on all six P1 rubriques (#42)", async () => {
    // The admin field was inert until #42. The only deliberate owner-visible
    // change of the spec: set it on each P1 page global, observe the served
    // head, clear it and observe the launch title again. Every other head field
    // and the h1 must stay byte-identical on every route.
    for (const { global, route } of P1_RUBRIQUE_PAGES) {
      const original = await getGlobal<GlobalSeo>(owner, global)
      const originalSeoTitle = original.seo?.title ?? null
      const baseline = headFields((await page(route)).html)
      expect(baseline.title, `${route} must serve a title`).toBeTruthy()
      expect(baseline.heading, `${route} must serve its h1`).toBeTruthy()
      if (route === "/") {
        expect(
          baseline.title,
          "the seeded homepage title must be the launch title"
        ).toBe(FIXTURE.homepageHeadTitle)
        expect(
          baseline.heading,
          "the h1 is the document heading, not the metadata title"
        ).toBe(FIXTURE.homepageTitle)
      }

      const marker = titleMarker(global)
      const expected = expectedTitle(route, marker)

      const update = await patchGlobal(owner, global, {
        seo: { title: marker },
        _status: "published",
      })
      expect(update.status, `${global} title update must succeed`).toBe(200)

      // Revalidation is asynchronous: poll for the new title rather than sleep.
      const edited = await waitForPage(
        route,
        (result) => headFields(result.html).title === expected
      )
      expect(edited.status).toBe(200)
      const withTitle = headFields(edited.html)
      expect(
        withTitle.title,
        `${route} browser title must follow the owner title`
      ).toBe(expected)
      expect(
        withTitle.ogTitle,
        `${route} share-card title must follow the browser title`
      ).toBe(expected)
      expect(
        withTitle.twitterTitle,
        `${route} Twitter title must follow the browser title`
      ).toBe(expected)
      expect(
        withTitle.webPageName,
        `${route} JSON-LD WebPage name must follow the title`
      ).toBe(expected)
      expect(
        withTitle.heading,
        `${route} visible heading must not change`
      ).toBe(baseline.heading)
      expect(
        withTitle.description,
        `${route} description is a separate head field`
      ).toBe(baseline.description)
      expect(
        withTitle.canonical,
        `${route} canonical is a separate head field`
      ).toBe(baseline.canonical)

      const clear = await patchGlobal(owner, global, {
        seo: { title: "" },
        _status: "published",
      })
      expect(clear.status, `${global} title clear must succeed`).toBe(200)
      const cleared = await waitForPage(
        route,
        (result) => headFields(result.html).title === baseline.title
      )
      expect(cleared.status).toBe(200)
      const restoredHead = headFields(cleared.html)
      for (const field of [
        "title",
        "ogTitle",
        "twitterTitle",
        "webPageName",
        "heading",
        "description",
        "canonical",
      ] as const) {
        expect(
          restoredHead[field],
          `${route} ${field} must return to its baseline`
        ).toBe(baseline[field])
      }

      // Leave the seed exactly as it was found (the launch corpus has no title).
      const restore = await patchGlobal(owner, global, {
        seo: { title: originalSeoTitle },
        _status: "published",
      })
      expect(restore.status, `${global} title restore must succeed`).toBe(200)
      const after = await getGlobal<GlobalSeo>(owner, global)
      expect(
        after.seo?.title ?? null,
        `${global} stored title must be restored`
      ).toBe(originalSeoTitle)
    }
  })

  it("edits a domaine and its prestations, then unpublishes without deleting", async () => {
    const domain = await findDomaine("installations-electriques")
    const marker = "Prestation rééditée (contrôle #30)."
    const originalPrestations = domain.prestations?.items ?? []
    const editedItems = [
      { label: marker, description: "Description de la prestation rééditée." },
      ...originalPrestations.slice(1).map((item) => ({
        label: item.label,
        description: item.description,
      })),
    ]

    const edit = await rest(owner, `/api/domaines/${domain.id}`, {
      method: "PATCH",
      body: { prestations: { items: editedItems }, _status: "published" },
    })
    expect(edit.status).toBe(200)
    const editedPage = await waitForPage(
      "/domaines-activite/installations-electriques",
      (result) => result.status === 200 && result.html.includes(marker)
    )
    expect(editedPage.status).toBe(200)
    expect(editedPage.html).toContain(marker)

    // Unpublish: the route 404s, the record stays in the database.
    const unpublish = await rest(owner, `/api/domaines/${domain.id}`, {
      method: "PATCH",
      body: { _status: "draft" },
    })
    expect(unpublish.status).toBe(200)
    const gated = await waitForPage(
      "/domaines-activite/installations-electriques",
      (result) => result.status === 404
    )
    expect(gated.status).toBe(404)

    // Republish and restore the seeded prestations.
    const restore = await rest(owner, `/api/domaines/${domain.id}`, {
      method: "PATCH",
      body: {
        prestations: {
          items: originalPrestations.map((item) => ({
            label: item.label,
            description: item.description,
          })),
        },
        _status: "published",
      },
    })
    expect(restore.status).toBe(200)
    const restored = await waitForPage(
      "/domaines-activite/installations-electriques",
      (result) => result.status === 200 && !result.html.includes(marker)
    )
    expect(restored.status).toBe(200)
    expect(restored.html).not.toContain(marker)
  })

  it("unpublishes a page and republishes it, keeping the record", async () => {
    const unpublish = await patchGlobal(owner, "homepage", { _status: "draft" })
    expect(unpublish.status).toBe(200)
    const gated = await waitForPage("/", (result) => result.status === 404)
    expect(gated.status).toBe(404)

    // The draft is still there (nothing was deleted) but is not public.
    const draft = await getGlobal<GlobalHomepage>(
      developer,
      "homepage?draft=true"
    )
    expect(draft.hero.title).toBe(FIXTURE.homepageTitle)

    const republish = await patchGlobal(owner, "homepage", {
      _status: "published",
    })
    expect(republish.status).toBe(200)
    const home = await waitForPage(
      "/",
      (result) =>
        result.status === 200 && result.html.includes(FIXTURE.homepageTitle)
    )
    expect(home.status).toBe(200)
    expect(home.html).toContain(FIXTURE.homepageTitle)
  })

  it("publishes and closes a job opening", async () => {
    const created = await rest(owner, "/api/jobs", {
      method: "POST",
      body: {
        title: "Contrôle #30 — offre publiée",
        slug: "controle-30-offre",
        openingStatus: "open",
        contractType: "CDI",
        location: "Rabat",
        summary: "Offre créée par la suite de vérification.",
        _status: "draft",
      },
    })
    expect([200, 201]).toContain(created.status)
    const { doc } = await restJson<{ doc: RestJob }>(created)

    const publish = await rest(owner, `/api/jobs/${doc.id}`, {
      method: "PATCH",
      body: { _status: "published" },
    })
    expect(publish.status).toBe(200)
    const carrieres = await waitForPage("/carrieres", (result) =>
      result.html.includes("Contrôle #30 — offre publiée")
    )
    expect(carrieres.html).toContain("Contrôle #30 — offre publiée")

    const unpublish = await rest(owner, `/api/jobs/${doc.id}`, {
      method: "PATCH",
      body: { _status: "draft" },
    })
    expect(unpublish.status).toBe(200)
    const closed = await waitForPage(
      "/carrieres",
      (result) => !result.html.includes("Contrôle #30 — offre publiée")
    )
    expect(closed.html).not.toContain("Contrôle #30 — offre publiée")

    // A published opening past its closing date is not an opening any more:
    // the content provider filters it even if the record stays published.
    const expired = await rest(owner, "/api/jobs", {
      method: "POST",
      body: {
        title: "Contrôle #30 — offre échue",
        slug: "controle-30-offre-echue",
        openingStatus: "open",
        contractType: "CDD",
        summary: "Offre échue.",
        postedAt: "2025-11-01",
        closingAt: "2026-01-31",
      },
    })
    expect([200, 201]).toContain(expired.status)
    const expiredDoc = (await restJson<{ doc: RestJob }>(expired)).doc
    const publishExpired = await rest(owner, `/api/jobs/${expiredDoc.id}`, {
      method: "PATCH",
      body: { _status: "published" },
    })
    expect(publishExpired.status).toBe(200)
    expect((await page("/carrieres")).html).not.toContain(
      "Contrôle #30 — offre échue"
    )

    // Cleanup: the developer can permanently delete what the owner created.
    expect(
      (
        await rest(developer, `/api/jobs/${expiredDoc.id}`, {
          method: "DELETE",
        })
      ).status
    ).toBe(200)
    const remove = await rest(developer, `/api/jobs/${doc.id}`, {
      method: "DELETE",
    })
    expect(remove.status).toBe(200)
  })

  it("denies the owner permanent deletion", async () => {
    const domain = await findDomaine("eclairage-public")
    expect(
      (await rest(owner, `/api/domaines/${domain.id}`, { method: "DELETE" }))
        .status
    ).toBe(403)

    const media = await findMedia(CLEARED_MEDIA_FILENAME)
    expect(
      (await rest(owner, `/api/media/${media.id}`, { method: "DELETE" })).status
    ).toBe(403)
  })

  it("keeps the editor draft-only", async () => {
    // A draft job the developer created: the editor may edit it, never publish it.
    const created = await rest(developer, "/api/jobs", {
      method: "POST",
      body: {
        title: "Contrôle #30 — brouillon contributeur",
        slug: "controle-30-brouillon",
        openingStatus: "open",
        contractType: "CDI",
        summary: "Brouillon.",
        _status: "draft",
      },
    })
    expect([200, 201]).toContain(created.status)
    const { doc } = await restJson<{ doc: RestJob }>(created)

    try {
      const edit = await rest(editor, `/api/jobs/${doc.id}`, {
        method: "PATCH",
        body: { summary: "Brouillon modifié par le contributeur." },
      })
      expect(edit.status).toBe(200)

      const publish = await rest(editor, `/api/jobs/${doc.id}`, {
        method: "PATCH",
        body: { _status: "published" },
      })
      expect(publish.status).toBe(403)

      // The same lock exists on the page globals (a global has no draft list of
      // its own, so publishing one is the risky operation).
      const publishGlobal = await patchGlobal(editor, "homepage", {
        _status: "published",
      })
      expect(publishGlobal.status).toBe(403)
    } finally {
      expect(
        (await rest(developer, `/api/jobs/${doc.id}`, { method: "DELETE" }))
          .status
      ).toBe(200)
    }
  })

  it("refuses an editor write that would unpublish a live document", async () => {
    // The dangerous state is routine: the main row is published while the newest
    // version is a draft, which is what an owner "Save draft" over a live page
    // leaves behind. Payload resolves the editor's update constraint against that
    // version, so a plain PATCH used to write the live row and turn it draft.
    const created = await rest(developer, "/api/jobs", {
      method: "POST",
      body: {
        title: "Contrôle sécurité — page publiée avec brouillon",
        slug: "controle-securite-page-publiee",
        openingStatus: "open",
        contractType: "CDI",
        summary: "Version publiée.",
        _status: "draft",
      },
    })
    expect([200, 201]).toContain(created.status)
    const { doc } = await restJson<{ doc: RestJob }>(created)

    try {
      const publish = await rest(developer, `/api/jobs/${doc.id}`, {
        method: "PATCH",
        body: { _status: "published" },
      })
      expect(publish.status).toBe(200)

      const draftOverPublished = await rest(
        owner,
        `/api/jobs/${doc.id}?draft=true`,
        {
          method: "PATCH",
          body: {
            summary: "Brouillon du propriétaire au-dessus de la page publiée.",
          },
        }
      )
      expect(draftOverPublished.status).toBe(200)

      const refused = await rest(editor, `/api/jobs/${doc.id}`, {
        method: "PATCH",
        body: { summary: "Édition contributeur interdite." },
      })
      expect(refused.status, "an editor may not write a live row").toBe(403)

      const stored = await rest(developer, `/api/jobs/${doc.id}`)
      const after = await restJson<RestJob>(stored)
      expect(after._status, "the live row must stay published").toBe(
        "published"
      )
      expect(after.summary).not.toBe("Édition contributeur interdite.")
    } finally {
      expect(
        (await rest(developer, `/api/jobs/${doc.id}`, { method: "DELETE" }))
          .status
      ).toBe(200)
    }
  })

  it("refuses an editor write on a published page global with a pending draft", async () => {
    // Same pattern on the publishable singletons: the stored global row is
    // published, the owner's newest version is a draft.
    const draft = await rest(owner, "/api/globals/contact?draft=true", {
      method: "POST",
      body: { seo: { title: "Brouillon propriétaire — page publiée" } },
    })
    expect([200, 201]).toContain(draft.status)

    const refused = await rest(editor, "/api/globals/contact", {
      method: "POST",
      body: { seo: { title: "Édition contributeur interdite" } },
    })
    expect(refused.status, "an editor may not write a live global").toBe(403)

    const stored = await getGlobal<GlobalSeo & { _status?: string }>(
      developer,
      "contact"
    )
    expect(stored._status, "the stored global must stay published").toBe(
      "published"
    )
    expect(stored.seo.title ?? "").not.toBe("Édition contributeur interdite")
  })

  it("serves the Published revision while a newer draft exists, then publishes that draft", async () => {
    // The previous test left the stored contact global published and a newer
    // owner draft pending ("Brouillon propriétaire — page publiée"). That is
    // the literal draft-over-published state of #164: the public page must
    // still serve the stored Published revision, not the draft and not 404.
    const original = await getGlobal<GlobalSeo>(developer, "contact")
    const originalTitle = original.seo?.title ?? ""
    const originalDescription = original.seo?.description ?? ""
    const draftMarker = "Brouillon propriétaire — page publiée"

    const publicWithDraft = await page("/contact")
    expect(
      publicWithDraft.status,
      "a newer draft must not close the Published revision"
    ).toBe(200)
    expect(
      publicWithDraft.html,
      "the draft must not leak into the public page"
    ).not.toContain(draftMarker)

    // The stored main row is still the Published revision (the defect was the
    // draft-mode read that replaced it with the newest draft version).
    const stored = await getGlobal<GlobalSeo & { _status?: string }>(
      developer,
      "contact"
    )
    expect(stored._status, "the stored global must stay published").toBe(
      "published"
    )
    expect(stored.seo?.title ?? "").toBe(originalTitle)

    // Publishing the pending draft is the cutover: the new revision becomes
    // public without a rebuild, and the page answers 200.
    const publishDraft = await rest(owner, "/api/globals/contact?draft=true", {
      method: "POST",
      body: { _status: "published" },
    })
    expect([200, 201]).toContain(publishDraft.status)
    const republished = await waitForPage(
      "/contact",
      (result) => result.status === 200 && result.html.includes(draftMarker)
    )
    expect(republished.status).toBe(200)
    expect(republished.html).toContain(draftMarker)

    // Restore the seeded contact SEO group so later tests see the launch corpus.
    const restore = await patchGlobal(owner, "contact", {
      seo: { title: originalTitle, description: originalDescription },
      _status: "published",
    })
    expect(restore.status).toBe(200)
    const restored = await waitForPage(
      "/contact",
      (result) => result.status === 200 && !result.html.includes(draftMarker)
    )
    expect(restored.status).toBe(200)
    expect(restored.html).not.toContain(draftMarker)
    const after = await getGlobal<GlobalSeo & { _status?: string }>(
      developer,
      "contact"
    )
    expect(after._status, "the restored global must be published").toBe(
      "published"
    )
    expect(after.seo?.title ?? "").toBe(originalTitle)
  })
})

describe("staff authentication surface (Better Auth)", () => {
  it("refuses public sign-up and creates no account", async () => {
    const email = "intrus-auth@hay2010.test"
    const response = await fetch(`${BASE_URL}/api/auth/sign-up/email`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: BASE_URL,
      },
      body: JSON.stringify({
        email,
        password: "MotDePasseTresLong-2010!",
        name: "Intrus",
      }),
    })
    expect(response.status).toBe(400)
    const body = (await response.json()) as { code?: string }
    expect(body.code).toBe("EMAIL_PASSWORD_SIGN_UP_DISABLED")

    const users = await rest(developer, "/api/users?limit=200&depth=0")
    expect(users.status).toBe(200)
    const { docs } = await restJson<{ docs: Array<{ email: string }> }>(users)
    expect(docs.map((doc) => doc.email)).not.toContain(email)
  })

  it("keeps the generated Better Auth collections behind the developer", async () => {
    for (const slug of ["sessions", "accounts", "verifications"]) {
      const anonymous = await fetch(`${BASE_URL}/api/${slug}`, {
        headers: { "Accept-Language": "fr" },
      })
      expect(anonymous.status, `${slug} anonymous read`).toBe(403)

      const write = await rest(developer, `/api/${slug}`, {
        method: "POST",
        body: {},
      })
      expect(write.status, `${slug} REST create is disabled`).toBe(403)
    }
  })

  it("creates a fresh server-side session on each sign-in", async () => {
    const first = await signIn(BASE_URL, account("developer").email, PASSWORD)
    const second = await signIn(BASE_URL, account("developer").email, PASSWORD)
    expect(first.response.status).toBe(200)
    expect(second.response.status).toBe(200)
    expect(first.session).toBeTruthy()
    expect(second.session).toBeTruthy()
    expect(first.session).not.toBe(second.session)

    for (const session of [first.session as Session, second.session as Session]) {
      const response = await fetch(`${BASE_URL}/api/users/me`, {
        headers: authHeaders(session),
      })
      expect(response.status).toBe(200)
      const body = (await response.json()) as {
        user?: { email?: string } | null
      }
      expect(body.user?.email).toBe(account("developer").email)
    }
  })
})

describe("a deactivated account loses sign-in and its live session", () => {
  const email = "compte-desactive@hay2010.test"
  const password = "Desactive-Test-2010!"

  interface RestUser {
    id: number
    active?: boolean | null
    role?: string
  }

  /** Local login with an arbitrary account (not one of the seed roles). */
  async function passwordLogin(): Promise<{
    status: number
    session: Session | null
  }> {
    const result = await signIn(BASE_URL, email, password)
    return { status: result.response.status, session: result.session }
  }

  async function me(session: Session): Promise<{
    status: number
    user?: RestUser | null
  }> {
    const response = await fetch(`${BASE_URL}/api/users/me`, {
      headers: authHeaders(session),
    })
    const body = (await response.json()) as { user?: RestUser | null }
    return { status: response.status, user: body.user }
  }

  it("rejects the login and invalidates the already-issued session", async () => {
    const created = await rest(developer, "/api/users", {
      method: "POST",
      body: {
        email,
        name: "Compte désactivé",
        password,
        role: "editor",
        active: true,
      },
    })
    expect([200, 201]).toContain(created.status)
    const { doc } = await restJson<{ doc: RestUser }>(created)

    try {
      const first = await passwordLogin()
      expect(first.status, "an active account must sign in").toBe(200)
      expect(
        first.session,
        "an active account must receive a session cookie"
      ).toBeTruthy()
      const session = first.session as Session
      expect((await me(session)).user?.role).toBe("editor")

      const deactivate = await rest(developer, `/api/users/${doc.id}`, {
        method: "PATCH",
        body: { active: false },
      })
      expect(deactivate.status).toBe(200)

      const second = await passwordLogin()
      expect(second.status, "an inactive account must not sign in").toBe(403)
      expect(second.session, "no session may be issued").toBeNull()

      const revoked = await me(session)
      expect(
        revoked.user,
        "the session issued before deactivation must stop working"
      ).toBeNull()
    } finally {
      expect(
        (await rest(developer, `/api/users/${doc.id}`, { method: "DELETE" }))
          .status
      ).toBe(200)
    }
  })
})

/**
 * #109 — the Administrateur session and the login lockout.
 *
 * The cookie attributes and the lockout are observed over HTTP on the
 * production server. The lock *duration* is the one fact no REST response
 * exposes (`loginAttempts` and `lockUntil` are Payload hidden fields), so it is
 * read from the `users` row the failed logins wrote — the same row the next
 * login consults. The account is dedicated to this block, then unlocked and
 * deleted, so the seeded roles the rest of the suite depends on can never be
 * locked out.
 */
describe("session hardening and the login lockout (#109)", () => {
  const LOCK_EMAIL = "compte-verrouille@hay2010.test"
  const LOCK_PASSWORD = "Verrou-Test-2010!"
  const MAX_LOGIN_ATTEMPTS = 5
  const LOCK_TIME_MS = 10 * 60 * 1000
  const SESSION_LIFETIME_MS = 8 * 60 * 60 * 1000

  interface RestUser {
    id: number
  }

  /** The request a browser makes, returning the raw response (Set-Cookie). */
  function loginRequest(email: string, password: string): Promise<Response> {
    return fetch(`${BASE_URL}/api/auth/sign-in/email`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept-Language": "fr",
        Origin: BASE_URL,
      },
      body: JSON.stringify({ email, password }),
    })
  }

  /** One cookie header's attributes, keyed by lower-case name. */
  function cookieAttributes(header: string): Map<string, string> {
    const attributes = new Map<string, string>()
    for (const part of header.split(";").slice(1)) {
      const trimmed = part.trim()
      const equals = trimmed.indexOf("=")
      const name = (
        equals === -1 ? trimmed : trimmed.slice(0, equals)
      ).toLowerCase()
      attributes.set(
        name,
        equals === -1 ? "" : trimmed.slice(equals + 1).trim()
      )
    }
    return attributes
  }

  /** The lock columns the failed logins wrote (Payload hides them from REST). */
  async function readLockState(
    email: string
  ): Promise<{ attempts: number; lockUntil: Date | null }> {
    const connectionString = process.env.DATABASE_URL
    if (!connectionString) {
      throw new Error("tests/cms needs DATABASE_URL; run `npm run test:cms`")
    }
    const client = new Client({ connectionString })
    await client.connect()
    try {
      const { rows } = await client.query<{
        login_attempts: string | number
        lock_until: string | Date | null
      }>("select login_attempts, lock_until from users where email = $1", [
        email,
      ])
      const row = rows[0]
      if (!row) throw new Error(`no users row for ${email}`)
      return {
        attempts: Number(row.login_attempts),
        lockUntil: row.lock_until ? new Date(row.lock_until) : null,
      }
    } finally {
      await client.end()
    }
  }

  it("sets a Secure, HttpOnly, SameSite=Lax cookie with an eight-hour lifetime", async () => {
    const response = await loginRequest(account("developer").email, PASSWORD)
    expect(response.status).toBe(200)

    const sessionCookie = setCookieHeaders(response.headers).find((cookie) =>
      cookieName(cookie).endsWith(SESSION_COOKIE_NAME_SUFFIX)
    )
    expect(
      sessionCookie,
      "the login response must set the Better Auth session cookie"
    ).toBeTruthy()

    const cookie = sessionCookie as string
    expect(
      cookieName(cookie),
      "secure cookies carry the __Secure- prefix"
    ).toBe(`__Secure-${SESSION_COOKIE_NAME_SUFFIX}`)
    const attributes = cookieAttributes(cookie)
    expect(attributes.has("secure"), `Secure missing from ${cookie}`).toBe(true)
    expect(attributes.has("httponly"), `HttpOnly missing from ${cookie}`).toBe(
      true
    )
    expect(attributes.get("samesite")?.toLowerCase()).toBe("lax")

    // The absolute eight-hour lifetime is the cookie Max-Age, matching
    // `session.expiresIn` (3600 × 8) on the Better Auth server.
    expect(attributes.get("max-age")).toBe(
      String(SESSION_LIFETIME_MS / 1000)
    )
    // The last-used-method cookie is readable by the login view (not HttpOnly).
    expect(
      lastLoginMethodCookie(response.headers),
      "the login response records the last used method"
    ).toBe("better-auth.last_used_login_method=email")
  })

  it("locks the account for ten minutes after five failed logins", async () => {
    const created = await rest(developer, "/api/users", {
      method: "POST",
      body: {
        email: LOCK_EMAIL,
        name: "Compte verrouillé",
        password: LOCK_PASSWORD,
        role: "editor",
        active: true,
      },
    })
    expect([200, 201]).toContain(created.status)
    const { doc } = await restJson<{ doc: RestUser }>(created)

    try {
      for (let attempt = 1; attempt <= MAX_LOGIN_ATTEMPTS; attempt += 1) {
        const failed = await loginRequest(LOCK_EMAIL, "mauvais-mot-de-passe")
        expect(failed.status, `failed login ${attempt}`).toBe(401)
      }

      // The real password is refused too: the account is locked, its
      // credentials are not merely rejected.
      const locked = await loginRequest(LOCK_EMAIL, LOCK_PASSWORD)
      expect(
        locked.status,
        "a locked account must refuse its real password"
      ).toBe(401)
      const lockedBody = (await locked.json()) as {
        message?: string
      }
      const lockedMessage = lockedBody.message ?? ""
      expect(lockedMessage).toMatch(/verrouill/iu)

      const state = await readLockState(LOCK_EMAIL)
      expect(state.attempts, "five failures must be counted").toBe(
        MAX_LOGIN_ATTEMPTS
      )
      expect(
        state.lockUntil,
        "the fifth failure must set the lock"
      ).not.toBeNull()
      const remaining = (state.lockUntil as Date).getTime() - Date.now()
      expect(remaining, "the lock must last ten minutes").toBeGreaterThan(
        LOCK_TIME_MS - 60_000
      )
      expect(remaining, "the lock must not outlast ten minutes").toBeLessThan(
        LOCK_TIME_MS + 60_000
      )

      // The developer lifts the lock and the real password works again: this
      // proves the refusal above was the lock, not a broken password.
      const unlock = await rest(developer, "/api/users/unlock", {
        method: "POST",
        body: { email: LOCK_EMAIL },
      })
      expect(unlock.status, "the developer may unlock the account").toBe(200)
      const restored = await loginRequest(LOCK_EMAIL, LOCK_PASSWORD)
      expect(restored.status, "an unlocked account must sign in again").toBe(
        200
      )
    } finally {
      expect(
        (await rest(developer, `/api/users/${doc.id}`, { method: "DELETE" }))
          .status
      ).toBe(200)
    }
  })
})

describe("code-owned constants cannot be edited from the admin", () => {
  it("drops a forbidden domain route key (developer-only field)", async () => {
    const domain = await findDomaine("eclairage-public")
    const attempt = await rest(owner, `/api/domaines/${domain.id}`, {
      method: "PATCH",
      body: { slug: "energies-renouvelables" },
    })
    // Field-level access drops the value silently on an update (200) or rejects
    // it (400); what must never happen is the stored key changing.
    expect([200, 400]).toContain(attempt.status)

    const after = await findDomaine("eclairage-public")
    expect(after.slug).toBe("eclairage-public")
    expect((await findDomaineById(after.id)).slug).toBe("eclairage-public")
  })

  it("refuses an owner-created domain (structural change is developer-only)", async () => {
    const attempt = await rest(owner, "/api/domaines", {
      method: "POST",
      body: { slug: "fourniture-equipements", title: "Tentative" },
    })
    expect(attempt.status).toBe(403)
  })

  it("drops a forbidden job application email (F-113 is code-owned)", async () => {
    const jobs = await listCollection<RestJob>(developer, "jobs", "&draft=true")
    const job = jobs[0]
    const attempt = await rest(owner, `/api/jobs/${job.id}`, {
      method: "PATCH",
      body: { applicationEmail: "candidature@exemple.test" },
    })
    expect([200, 400]).toContain(attempt.status)

    const after = await restJson<RestJob>(
      await rest(developer, `/api/jobs/${job.id}`)
    )
    expect(after.applicationEmail).toBe("contact@hay2010.ma")
  })

  it("ignores an unknown field (identity, navigation, gates and SEO are not modelled)", async () => {
    const attempt = await patchGlobal(owner, "homepage", {
      navLabel: "Libellé pirate",
      legalIdentity: "Identité pirate",
      agrementLive: true,
    })
    expect(attempt.status).toBe(200)
    const after = await getGlobal<Record<string, unknown>>(owner, "homepage")
    expect(after).not.toHaveProperty("navLabel")
    expect(after).not.toHaveProperty("legalIdentity")
    expect(after).not.toHaveProperty("agrementLive")
  })
})

async function findDomaineById(id: number): Promise<RestDomaine> {
  const response = await rest(developer, `/api/domaines/${id}?depth=0`)
  expect(response.status).toBe(200)
  return restJson<RestDomaine>(response)
}

describe("media without a recorded permission cannot reach published content", () => {
  it("blocks publishing a page whose image rights are pending", async () => {
    const pending = await findMedia(PENDING_MEDIA_FILENAME)
    const attempt = await patchGlobal(owner, "homepage", {
      hero: { image: pending.id },
      _status: "published",
    })
    expect(attempt.status).toBe(400)
    expect(JSON.stringify(await restJson(attempt))).toContain("hero.image")

    const homepage = await getGlobal<GlobalHomepage>(owner, "homepage")
    expect(homepage.hero.image ?? null).toBeNull()
  })

  it("does not let the owner clear restricted media (people present)", async () => {
    const pending = await findMedia(PENDING_MEDIA_FILENAME)
    const attempt = await rest(owner, `/api/media/${pending.id}`, {
      method: "PATCH",
      body: {
        rightsStatus: "cleared",
        releaseStatus: "cleared",
        releaseReference: "AUT-OWNER-INTERDIT",
      },
    })
    expect([200, 400]).toContain(attempt.status)

    const after = await findMedia(PENDING_MEDIA_FILENAME)
    expect(after.rightsStatus).toBe("pending")
  })

  it("publishes the image once the developer records the permission", async () => {
    const pending = await findMedia(PENDING_MEDIA_FILENAME)
    const clear = await rest(developer, `/api/media/${pending.id}`, {
      method: "PATCH",
      body: {
        rightsStatus: "cleared",
        rightsReference: "AUT-TEST-PROPRIETE-30",
        releaseStatus: "cleared",
        releaseReference: "AUT-TEST-AUTORISATION-30",
      },
    })
    expect(clear.status).toBe(200)

    const attach = await patchGlobal(owner, "homepage", {
      hero: { image: pending.id },
      _status: "published",
    })
    expect(attach.status).toBe(200)

    const home = await waitForPage("/", (result) =>
      result.html.includes(PENDING_MEDIA_FILENAME)
    )
    expect(home.status).toBe(200)
    expect(home.html).toContain(PENDING_MEDIA_FILENAME)
  })

  it("hides an already-published image when its rights are revoked", async () => {
    const media = await findMedia(PENDING_MEDIA_FILENAME)
    const revoke = await rest(developer, `/api/media/${media.id}`, {
      method: "PATCH",
      body: { rightsStatus: "revoked" },
    })
    expect(revoke.status).toBe(200)

    // Observable behaviour per the decided rule: the image disappears from the
    // published page (the hero falls back to the typographic treatment), without
    // any rebuild — the media afterChange hook invalidated the route.
    const home = await waitForPage(
      "/",
      (result) => !result.html.includes(PENDING_MEDIA_FILENAME)
    )
    expect(home.status).toBe(200)
    expect(home.html).not.toContain(PENDING_MEDIA_FILENAME)
    expect(home.html).toContain(FIXTURE.homepageTitle)
  })

  it("restores the launch state (cleared media, no hero image)", async () => {
    const media = await findMedia(PENDING_MEDIA_FILENAME)
    const restoreRights = await rest(developer, `/api/media/${media.id}`, {
      method: "PATCH",
      body: { rightsStatus: "cleared" },
    })
    expect(restoreRights.status).toBe(200)

    const detach = await patchGlobal(owner, "homepage", {
      hero: { image: null },
      _status: "published",
    })
    expect(detach.status).toBe(200)
    const restored = await waitForPage(
      "/",
      (result) => !result.html.includes(PENDING_MEDIA_FILENAME)
    )
    expect(restored.html).not.toContain(PENDING_MEDIA_FILENAME)
  })
})

describe("media rights evidence cannot be supplied by the caller", () => {
  it("rejects a JSON external-source create that would bypass the upload gates", async () => {
    // Payload 3.94 also accepts `{ filename, url }` as an upload source and
    // fetches it server-side; `req.file` is never set on that path, so every
    // beforeOperation gate (size, EXIF strip, logo validation) would be skipped.
    // The collection now disables that transport, so the create must be refused
    // before any fetch — the URL never resolves, so only the policy can answer.
    const response = await rest(developer, "/api/media", {
      method: "POST",
      body: {
        filename: "media-source-externe.png",
        url: "https://source-externe.invalid/image.png",
        alt: "Source externe refusée.",
        rightsBasis: "company-owned",
        rightsStatus: "pending",
      },
    })
    expect(response.status, "the external-source transport is disabled").toBe(
      400
    )
    expect(JSON.stringify(await restJson(response))).toMatch(
      /disabled for this collection/i
    )
  })

  it("ignores a rights basis and clearance the owner supplies for a licensed image", async () => {
    const created = await uploadMediaAs(
      developer,
      "media-licence-de-test.png",
      {
        alt: "Visuel sous licence, en attente de validation des droits.",
        rightsBasis: "licensed",
        rightsStatus: "pending",
        rightsReference: "LIC-CONTRAT-TEST",
      }
    )
    expect([200, 201]).toContain(created.status)
    const { doc } = await restJson<{ doc: RestMedia }>(created)

    try {
      // The attack: re-classify the image and declare it cleared in one write.
      // The owner may not write the basis, and clearance is judged on the stored
      // record, so neither field may change.
      const attempt = await rest(owner, `/api/media/${doc.id}`, {
        method: "PATCH",
        body: {
          rightsBasis: "company-owned",
          rightsStatus: "cleared",
          rightsReference: "AUTO-DECLARATION-PROPRIETAIRE",
        },
      })
      expect([200, 400]).toContain(attempt.status)

      const stored = await findMedia("media-licence-de-test.png")
      expect(stored.rightsBasis, "the basis stays the developer's").toBe(
        "licensed"
      )
      expect(stored.rightsStatus, "the image stays pending").toBe("pending")
      // The reference itself is routine provenance the owner may write (it is
      // `ownerOrDeveloperField`), which is exactly why it cannot double as the
      // evidence that permits the clearance: the stored basis and status are.
      expect(stored.rightsReference).toBe("AUTO-DECLARATION-PROPRIETAIRE")

      // A basis-only write is stripped too: classification is the developer's.
      const basisOnly = await rest(owner, `/api/media/${doc.id}`, {
        method: "PATCH",
        body: { rightsBasis: "company-owned" },
      })
      expect([200, 400]).toContain(basisOnly.status)
      expect(
        (await findMedia("media-licence-de-test.png")).rightsBasis,
        "an owner may not reclassify a licensed image"
      ).toBe("licensed")
    } finally {
      expect(
        (await rest(developer, `/api/media/${doc.id}`, { method: "DELETE" }))
          .status
      ).toBe(200)
    }
  })

  it("stores an owner upload as pending with an unknown basis", async () => {
    // The owner can upload, but cannot classify the upload: on create the denied
    // basis falls back to its default and the denied clearance to `pending`.
    const created = await uploadMediaAs(
      owner,
      "media-auto-validation-proprietaire.png",
      {
        alt: "Visuel auto-déclaré par le propriétaire.",
        rightsBasis: "company-owned",
        rightsStatus: "cleared",
        rightsReference: "AUTO-AUTORISATION-PROPRIETAIRE",
      }
    )
    expect([200, 201]).toContain(created.status)
    const { doc } = await restJson<{ doc: RestMedia }>(created)

    try {
      const stored = await findMedia("media-auto-validation-proprietaire.png")
      expect(stored.rightsBasis, "no self-declared basis").toBe("unknown")
      expect(stored.rightsStatus, "no self-declared clearance").toBe("pending")
    } finally {
      expect(
        (await rest(developer, `/api/media/${doc.id}`, { method: "DELETE" }))
          .status
      ).toBe(200)
    }
  })

  it("still lets the owner clear a company-owned image the developer classified", async () => {
    // The legitimate capability must survive the fix: the developer classifies
    // the basis, the owner records the clearance and its evidence.
    const created = await uploadMediaAs(
      developer,
      "media-propriete-a-valider.png",
      {
        alt: "Visuel interne en attente de validation par l’éditeur.",
        rightsBasis: "company-owned",
        rightsStatus: "pending",
      }
    )
    expect([200, 201]).toContain(created.status)
    const { doc } = await restJson<{ doc: RestMedia }>(created)

    try {
      const clear = await rest(owner, `/api/media/${doc.id}`, {
        method: "PATCH",
        body: {
          rightsStatus: "cleared",
          rightsReference: "AUT-PROPRIETAIRE-VALIDATION",
        },
      })
      expect(clear.status).toBe(200)

      const stored = await findMedia("media-propriete-a-valider.png")
      expect(stored.rightsStatus).toBe("cleared")
      expect(stored.rightsReference).toBe("AUT-PROPRIETAIRE-VALIDATION")
    } finally {
      expect(
        (await rest(developer, `/api/media/${doc.id}`, { method: "DELETE" }))
          .status
      ).toBe(200)
    }
  })
})

describe("gated families cannot be opened from the admin", () => {
  it("keeps a published code-gated domain hidden from the public site", async () => {
    const domain = await findDomaine("energies-renouvelables")

    // The owner fills the draft trame and publishes it: the CMS write succeeds,
    // but the code-owned gate keeps the record out of every public surface.
    const fill = await rest(owner, `/api/domaines/${domain.id}`, {
      method: "PATCH",
      body: {
        title: "Énergies renouvelables",
        summary: "Fiche préparée par l’éditeur.",
        presentation: {
          title: "Présentation et besoins",
          body: richText("Copie préparée pour le contrôle #30."),
        },
        prestations: {
          title: "Prestations confirmées",
          items: [{ label: "Solaire" }],
        },
        methods: {
          title: "Méthode",
          items: [{ title: "Étude", body: "Étude technique." }],
        },
        contactCta: { title: "Un projet solaire ?" },
        seo: { description: "Description préparée pour le contrôle #30." },
      },
    })
    expect(fill.status).toBe(200)

    const publish = await rest(owner, `/api/domaines/${domain.id}`, {
      method: "PATCH",
      body: { _status: "published" },
    })
    expect(publish.status).toBe(200)

    // It is published in Payload…
    const staffView = await findDomaine("energies-renouvelables")
    expect(staffView._status).toBe("published")

    // …but the code-owned gate hides it from the site, the index and the sitemap.
    expect(
      (await page("/domaines-activite/energies-renouvelables")).status
    ).toBe(404)
    expect((await page("/domaines-activite")).html).not.toContain(
      "energies-renouvelables"
    )
    expect((await page("/sitemap.xml")).html).not.toContain(
      "energies-renouvelables"
    )

    // Restore the launch state: unpublished draft.
    const restore = await rest(owner, `/api/domaines/${domain.id}`, {
      method: "PATCH",
      body: { _status: "draft" },
    })
    expect(restore.status).toBe(200)
  })

  it("exposes the actualités model while its route stays gated", async () => {
    // The global exists (staff can read it) but has no public route (#30).
    const actualites = await rest(developer, "/api/globals/actualites")
    expect(actualites.status).toBe(200)

    const publish = await patchGlobal(developer, "actualites", {
      hero: { title: "Actualités" },
      intro: { body: richText("Introduction de la page actualités.") },
      _status: "published",
    })
    expect(publish.status).toBe(200)

    // Code-owned P3 gate: publishing the global cannot create the route.
    expect((await page("/actualites")).status).toBe(404)
    expect((await page("/sitemap.xml")).html).not.toContain("/actualites")

    const restore = await patchGlobal(developer, "actualites", {
      _status: "draft",
    })
    expect(restore.status).toBe(200)
  })

  it("publishes a communiqué only with the legal review, and keeps /actualites closed", async () => {
    const created = await rest(developer, "/api/communiques", {
      method: "POST",
      body: {
        title: "Contrôle #30 — communiqué",
        slug: "controle-30-communique",
        _status: "draft",
      },
    })
    expect([200, 201]).toContain(created.status)
    const { doc } = await restJson<{ doc: RestCommunique }>(created)

    try {
      const withoutReview = await rest(
        developer,
        `/api/communiques/${doc.id}`,
        {
          method: "PATCH",
          body: { _status: "published" },
        }
      )
      expect(withoutReview.status).toBe(400)

      const reviewed = await rest(developer, `/api/communiques/${doc.id}`, {
        method: "PATCH",
        body: {
          legalReviewed: true,
          legalReviewRef: "REVUE-CONTROLE-30",
          _status: "published",
        },
      })
      expect(reviewed.status).toBe(200)

      // Even a published, legally reviewed communiqué cannot reach the public
      // site while the production Actualités family policy stays closed
      // (code-owned gate).
      expect((await page("/actualites")).status).toBe(404)

      // The annual cap is six: fill the year, then assert the seventh publish
      // is refused by the validation hook (content model §5.2). The already
      // published communiqué is dated first so the calendar-year count is exact.
      const dated = await rest(developer, `/api/communiques/${doc.id}`, {
        method: "PATCH",
        body: { publishedAt: "2026-05-01" },
      })
      expect(dated.status).toBe(200)
      const createdIds: number[] = [doc.id]
      for (let index = 0; index < 5; index += 1) {
        const extra = await rest(developer, "/api/communiques", {
          method: "POST",
          body: {
            title: `Contrôle #30 — communiqué ${index + 2}`,
            slug: `controle-30-communique-${index + 2}`,
            publishedAt: "2026-06-01",
            legalReviewed: true,
            legalReviewRef: "REVUE-CONTROLE-30",
            _status: "published",
          },
        })
        expect([200, 201]).toContain(extra.status)
        createdIds.push((await restJson<{ doc: RestCommunique }>(extra)).doc.id)
      }

      const seventh = await rest(developer, "/api/communiques", {
        method: "POST",
        body: {
          title: "Contrôle #30 — septième communiqué",
          slug: "controle-30-communique-7",
          publishedAt: "2026-07-01",
          legalReviewed: true,
          legalReviewRef: "REVUE-CONTROLE-30",
          _status: "published",
        },
      })
      expect(seventh.status).toBe(400)

      // Cleanup every created communiqué (developer-only permanent delete).
      for (const createdId of createdIds) {
        expect(
          (
            await rest(developer, `/api/communiques/${createdId}`, {
              method: "DELETE",
            })
          ).status
        ).toBe(200)
      }
    } catch (error) {
      // Best-effort cleanup on failure so the suite is re-runnable.
      await rest(developer, `/api/communiques/${doc.id}`, { method: "DELETE" })
      throw error
    }
  })

  it("refuses to publish a named case study without the recorded permissions", async () => {
    const domain = await findDomaine("eclairage-public")
    const created = await rest(developer, "/api/projects", {
      method: "POST",
      body: {
        title: "Contrôle #30 — étude de cas",
        slug: "controle-30-etude",
        services: [domain.id],
        _status: "draft",
      },
    })
    expect([200, 201]).toContain(created.status)
    const { doc } = await restJson<{ doc: RestProject }>(created)

    try {
      // An anonymized card requires its evidence reference.
      const anonymous = await rest(developer, `/api/projects/${doc.id}`, {
        method: "PATCH",
        body: { _status: "published" },
      })
      expect(anonymous.status).toBe(400)

      // A named card requires the written client authorisation and reference.
      const named = await rest(developer, `/api/projects/${doc.id}`, {
        method: "PATCH",
        body: { clientName: "Client de contrôle" },
      })
      expect(named.status).toBe(200)

      const blocked = await rest(developer, `/api/projects/${doc.id}`, {
        method: "PATCH",
        body: { _status: "published" },
      })
      expect(blocked.status).toBe(400)

      const permission = await rest(developer, `/api/projects/${doc.id}`, {
        method: "PATCH",
        body: {
          clientPermission: true,
          clientPermissionRef: "AUT-CONTROLE-30",
        },
      })
      expect(permission.status).toBe(200)

      const published = await rest(developer, `/api/projects/${doc.id}`, {
        method: "PATCH",
        body: { _status: "published" },
      })
      expect(published.status).toBe(200)

      // #230 implements the CMS `projects` read: once published with recorded
      // permissions, the fiche route answers 200.
      const fiche = await waitForPage(
        "/realisations/controle-30-etude",
        (result) => result.status === 200
      )
      expect(fiche.status).toBe(200)
    } finally {
      expect(
        (await rest(developer, `/api/projects/${doc.id}`, { method: "DELETE" }))
          .status
      ).toBe(200)
    }
  })

  it("requires the people release when a project image shows identifiable people", async () => {
    // The media gate can already accept this image (its own release is
    // recorded), while the project-level `peopleRelease` is the separate
    // permission to diffuse the photograph in this case study. The check needs
    // the asynchronous upload read, so it lives in the hook, not in
    // `projectEligibility`; this test proves the branch end to end.
    const domain = await findDomaine("eclairage-public")
    let mediaId: number | undefined
    let projectId: number | undefined

    try {
      const createdMedia = await uploadMediaAs(
        developer,
        "media-personnes-identifiables.png",
        {
          alt: "Visuel de contrôle avec des personnes identifiables.",
          rightsBasis: "company-owned",
          rightsStatus: "cleared",
          rightsReference: "AUT-CONTROLE-99-PROPRIETE",
          peoplePresent: true,
          releaseStatus: "cleared",
          releaseReference: "AUT-CONTROLE-99-PERSONNES",
        }
      )
      expect([200, 201]).toContain(createdMedia.status)
      mediaId = (await restJson<{ doc: RestMedia }>(createdMedia)).doc.id

      const createdProject = await rest(developer, "/api/projects", {
        method: "POST",
        body: {
          title: "Contrôle #99 — personnes identifiables",
          slug: "controle-99-personnes",
          services: [domain.id],
          evidenceReference: "CONTRAT-CONTROLE-99",
          cover: mediaId,
          _status: "draft",
        },
      })
      expect([200, 201]).toContain(createdProject.status)
      projectId = (await restJson<{ doc: RestProject }>(createdProject)).doc.id

      const refused = await rest(developer, `/api/projects/${projectId}`, {
        method: "PATCH",
        body: { _status: "published" },
      })
      expect(refused.status).toBe(400)
      expect(
        JSON.stringify(await restJson(refused)),
        "the refusal names the media-derived peopleRelease field"
      ).toContain("peopleRelease")

      const release = await rest(developer, `/api/projects/${projectId}`, {
        method: "PATCH",
        body: { peopleRelease: true },
      })
      expect(release.status).toBe(200)

      const published = await rest(developer, `/api/projects/${projectId}`, {
        method: "PATCH",
        body: { _status: "published" },
      })
      expect(published.status).toBe(200)
    } finally {
      if (projectId !== undefined) {
        expect(
          (
            await rest(developer, `/api/projects/${projectId}`, {
              method: "DELETE",
            })
          ).status
        ).toBe(200)
      }
      if (mediaId !== undefined) {
        expect(
          (await rest(developer, `/api/media/${mediaId}`, { method: "DELETE" }))
            .status
        ).toBe(200)
      }
    }
  })

  it("requires the testimonial permission and its reference before publication", async () => {
    const domain = await findDomaine("eclairage-public")
    let projectId: number | undefined

    try {
      const created = await rest(developer, "/api/projects", {
        method: "POST",
        body: {
          title: "Contrôle #99 — témoignage",
          slug: "controle-99-temoignage",
          services: [domain.id],
          evidenceReference: "CONTRAT-CONTROLE-99",
          testimonial: "Témoignage de contrôle #99.",
          _status: "draft",
        },
      })
      expect([200, 201]).toContain(created.status)
      projectId = (await restJson<{ doc: RestProject }>(created)).doc.id

      const refused = await rest(developer, `/api/projects/${projectId}`, {
        method: "PATCH",
        body: { _status: "published" },
      })
      expect(refused.status).toBe(400)
      expect(JSON.stringify(await restJson(refused))).toContain(
        "testimonialPermission"
      )

      // The permission and its reference are one requirement: both are needed.
      const permission = await rest(developer, `/api/projects/${projectId}`, {
        method: "PATCH",
        body: {
          testimonialPermission: true,
          testimonialPermissionRef: "TEMOIN-CONTROLE-99",
        },
      })
      expect(permission.status).toBe(200)

      const published = await rest(developer, `/api/projects/${projectId}`, {
        method: "PATCH",
        body: { _status: "published" },
      })
      expect(published.status).toBe(200)
    } finally {
      if (projectId !== undefined) {
        expect(
          (
            await rest(developer, `/api/projects/${projectId}`, {
              method: "DELETE",
            })
          ).status
        ).toBe(200)
      }
    }
  })

  it("refuses to publish a named client with a blank authorisation reference", async () => {
    const domain = await findDomaine("eclairage-public")
    let projectId: number | undefined

    try {
      const created = await rest(developer, "/api/projects", {
        method: "POST",
        body: {
          title: "Contrôle #99 — référence client vide",
          slug: "controle-99-reference-client",
          services: [domain.id],
          clientName: "Client de contrôle #99",
          clientPermission: true,
          clientPermissionRef: "   ",
          _status: "draft",
        },
      })
      expect([200, 201]).toContain(created.status)
      projectId = (await restJson<{ doc: RestProject }>(created)).doc.id

      const refused = await rest(developer, `/api/projects/${projectId}`, {
        method: "PATCH",
        body: { _status: "published" },
      })
      expect(refused.status).toBe(400)
      expect(JSON.stringify(await restJson(refused))).toContain(
        "la référence de l’autorisation écrite est requise"
      )

      const reference = await rest(developer, `/api/projects/${projectId}`, {
        method: "PATCH",
        body: { clientPermissionRef: "AUT-CONTROLE-99" },
      })
      expect(reference.status).toBe(200)

      const published = await rest(developer, `/api/projects/${projectId}`, {
        method: "PATCH",
        body: { _status: "published" },
      })
      expect(published.status).toBe(200)
    } finally {
      if (projectId !== undefined) {
        expect(
          (
            await rest(developer, `/api/projects/${projectId}`, {
              method: "DELETE",
            })
          ).status
        ).toBe(200)
      }
    }
  })
})

/**
 * Logo client — the operational Accueil trust strip (#68/#69, ADR-0003).
 *
 * The fixture corpus and the seed publish **zero** Logo client on purpose, so
 * this suite is where the presence side is proven: an Administrateur (`owner`)
 * or `developer` uploads SVG/PNG/WebP marks, names them, replaces a file,
 * reorders through Payload's native endpoint, hides and deletes them; the
 * editor has no access at all; anonymous REST reads return active records in
 * display order only; and the served `/` document reflects every change without
 * a rebuild (the afterChange/afterDelete hooks invalidate the route).
 *
 * Records are removed in `afterAll`, so the suite stays re-runnable on one seed
 * and a failed assertion never leaves a demo mark in the corpus.
 */
describe("the Administrateur manages Logos client (#68/#69)", () => {
  const ALPHA = "Alpha Énergie"
  const ALPHA_RENAMED = "Alpha Énergie Renouvelée"
  const BETA = "Bêta Réseaux"
  const GAMMA = "Gamma Travaux"

  let alpha: RestClientLogo
  let beta: RestClientLogo
  let gamma: RestClientLogo
  let alphaOrder = ""
  const createdIds: number[] = []

  afterAll(async () => {
    for (const id of createdIds) {
      await rest(developer, `/api/client-logos/${id}`, { method: "DELETE" })
    }
  })

  it("serves the Logos client admin view to the owner and the developer, never the editor", async () => {
    for (const [role, session] of [
      ["owner", owner],
      ["developer", developer],
    ] as const) {
      const response = await fetch(
        `${BASE_URL}/admin/collections/client-logos`,
        {
          headers: headers(session),
        }
      )
      expect(
        response.status,
        `${role} must open the Logos client admin view`
      ).toBe(200)
      expect(
        await response.text(),
        "the admin view must use the French collection label"
      ).toContain("Logos client")
    }

    const denied = await fetch(`${BASE_URL}/admin/collections/client-logos`, {
      headers: headers(editor),
    })
    expect(
      denied.status,
      "the editor must not open the Logos client admin view"
    ).toBe(404)
  })

  it("uploads a PNG and renders the paper band directly beneath the hero immediately", async () => {
    // Fail closed: the seeded corpus has no Logo client at all.
    expect(await listClientLogos(null)).toEqual([])
    expect(
      parse((await page("/")).html).querySelector(
        '[data-slot="client-logos-band"]'
      )
    ).toBeNull()

    const created = await uploadClientLogo(owner, {
      name: ALPHA,
      filename: "client-logo-alpha.png",
      bytes: PNG_BYTES,
      mimeType: "image/png",
    })
    expect(
      [200, 201],
      "the owner must be able to upload a Logo client"
    ).toContain(created.status)
    const { doc } = await restJson<{ doc: RestClientLogo }>(created)
    alpha = doc
    alphaOrder = doc._order ?? ""
    createdIds.push(doc.id)
    expect(doc.isActive, "a Logo client defaults to active").toBe(true)
    expect(doc.filename).toBe("client-logo-alpha.png")

    // Anonymous REST: active records only.
    expect((await listClientLogos(null)).map((logo) => logo.name)).toEqual([
      ALPHA,
    ])
    // Staff read sees the same active record.
    expect((await listClientLogos(developer)).map((logo) => logo.name)).toEqual(
      [ALPHA]
    )

    // No rebuild happened between the POST and this GET: the afterChange hook
    // invalidated `/`, and the band must be there within the bounded poll.
    const home = await waitForPage("/", (result) =>
      result.html.includes('data-slot="client-logos-band"')
    )
    expect(home.status).toBe(200)

    // Directly beneath the hero (index 1, before « Qui sommes-nous »).
    const sections = sectionsOf(home.html)
    expect(sections[0].querySelector("h1"), "the hero is index 0").not.toBeNull()
    const section = sections[1]
    expect(
      section.getAttribute("data-slot"),
      "the logo band sits directly beneath the hero (#156)"
    ).toBe("client-logos-band")
    expect(
      sections[2]
        .querySelector('[data-slot="section-band-eyebrow"]')
        ?.text.trim(),
      "the intro follows the band"
    ).toBe("Qui sommes-nous")

    // #156: the band is on paper, has no visible heading, and is named for
    // assistive technology by aria-label alone.
    expect(section.getAttribute("class") ?? "").toContain("bg-paper")
    expect(section.getAttribute("class") ?? "").not.toContain("bg-navy-deep")
    expect(section.getAttribute("aria-label")).toBe("Logos client")
    expect(section.querySelectorAll("h1, h2, h3, h4, h5, h6")).toHaveLength(0)

    // One non-clickable mark, exact company name as alt, uniform box.
    expect(section.querySelectorAll("a")).toHaveLength(0)
    expect(section.querySelectorAll("svg")).toHaveLength(0)
    const images = section.querySelectorAll("img")
    expect(images).toHaveLength(1)
    const image = images[0]
    expect(image.getAttribute("alt")).toBe(ALPHA)
    const imageClasses = (image.getAttribute("class") ?? "").split(/\s+/)
    for (const token of [
      "h-8",
      "md:h-10",
      "max-w-[140px]",
      "object-contain",
      "brightness-0",
      "opacity-70",
      "hover:opacity-100",
    ]) {
      expect(
        imageClasses,
        `the mark must carry the shared sizing/style token ${token}`
      ).toContain(token)
    }
    // #156: the paper band no longer inverts the mark to white.
    expect(imageClasses).not.toContain("invert")

    // The uploaded file is publicly served (the mark is active).
    const src = image.getAttribute("src") ?? ""
    expect(src).toContain("client-logo-alpha.png")
    expect((await page(src)).status).toBe(200)

    // The editor is denied read and every write.
    expect((await rest(editor, "/api/client-logos")).status).toBe(403)
    expect(
      (
        await uploadClientLogo(editor, {
          name: "Pirate",
          filename: "client-logo-pirate.png",
          bytes: PNG_BYTES,
          mimeType: "image/png",
        })
      ).status
    ).toBe(403)
    expect(
      (
        await rest(editor, `/api/client-logos/${alpha.id}`, {
          method: "PATCH",
          body: { name: "Logo piraté" },
        })
      ).status
    ).toBe(403)
    expect(
      (
        await rest(editor, `/api/client-logos/${alpha.id}`, {
          method: "DELETE",
        })
      ).status
    ).toBe(403)
    expect(
      (
        await reorderClientLogos(editor, {
          collectionSlug: "client-logos",
          docsToMove: [alpha.id],
          newKeyWillBe: "greater",
          orderableFieldName: "_order",
          target: { id: alpha.id, key: alphaOrder },
        })
      ).status
    ).toBe(403)
    // Anonymous callers cannot write either.
    expect(
      (
        await rest(null, "/api/client-logos", {
          method: "POST",
          body: { name: "Anonyme" },
        })
      ).status
    ).toBe(403)
  })

  it("accepts SVG and WebP marks, refuses other formats, and renders each once", async () => {
    // The developer uploads this one: both roles own the collection.
    const webp = await uploadClientLogo(developer, {
      name: BETA,
      filename: "client-logo-beta.webp",
      bytes: WEBP_BYTES,
      mimeType: "image/webp",
    })
    expect([200, 201], "a WebP mark must upload").toContain(webp.status)
    beta = (await restJson<{ doc: RestClientLogo }>(webp)).doc
    createdIds.push(beta.id)

    const svg = await uploadClientLogo(owner, {
      name: GAMMA,
      filename: "client-logo-gamma.svg",
      bytes: SVG_TEXT,
      mimeType: "image/svg+xml",
    })
    expect([200, 201], "an SVG mark must upload").toContain(svg.status)
    gamma = (await restJson<{ doc: RestClientLogo }>(svg)).doc
    createdIds.push(gamma.id)
    expect(gamma.mimeType).toBe("image/svg+xml")

    // One static list renders every active mark once, in display order (#157).
    const home = await waitForPage("/", (result) => result.html.includes(GAMMA))
    expect(logoAlts(home.html)).toEqual([ALPHA, BETA, GAMMA])
    const section = clientLogosBand(home.html)
    expect(section.querySelectorAll('[data-slot="client-logo"]')).toHaveLength(
      3
    )
    expect(section.querySelectorAll("img")).toHaveLength(3)

    // The allow-list is SVG/PNG/WebP: a real JPG is refused by the collection.
    const jpg = await uploadClientLogo(owner, {
      name: "Photo JPG",
      filename: "client-logo.jpg",
      bytes: JPEG_BYTES,
      mimeType: "image/jpeg",
    })
    expect(jpg.status, "a JPG must be rejected by the upload allow-list").toBe(
      400
    )
    expect(await listClientLogos(null)).toHaveLength(3)
  })

  it("renames, replaces the file, reorders through Payload's endpoint and hides a mark", async () => {
    // Rename: the alt text follows the exact company name.
    const rename = await rest(owner, `/api/client-logos/${alpha.id}`, {
      method: "PATCH",
      body: { name: ALPHA_RENAMED },
    })
    expect(rename.status).toBe(200)
    const renamed = await waitForPage("/", (result) =>
      result.html.includes(ALPHA_RENAMED)
    )
    expect(logoAlts(renamed.html)).toEqual([ALPHA_RENAMED, BETA, GAMMA])

    // Replace the uploaded file: the served mark points at the new file.
    const replace = await replaceClientLogoFile(owner, alpha.id, {
      filename: "client-logo-alpha.svg",
      bytes: SVG_TEXT,
      mimeType: "image/svg+xml",
    })
    expect(replace.status).toBe(200)
    const replaced = await waitForPage("/", (result) =>
      (
        clientLogosBand(result.html)
          .querySelector("img")
          ?.getAttribute("src") ?? ""
      ).includes("client-logo-alpha.svg")
    )
    expect(logoAlts(replaced.html)[0]).toBe(ALPHA_RENAMED)

    // Reorder through Payload's native endpoint: Gamma moves before Alpha.
    const order = await reorderClientLogos(owner, {
      collectionSlug: "client-logos",
      docsToMove: [gamma.id],
      newKeyWillBe: "less",
      orderableFieldName: "_order",
      target: { id: alpha.id, key: alpha._order },
    })
    expect(order.status, "the owner must be able to reorder").toBe(200)
    expect((await listClientLogos(null)).map((logo) => logo.name)).toEqual([
      GAMMA,
      ALPHA_RENAMED,
      BETA,
    ])
    const reordered = await waitForPage("/", (result) => {
      const alts = clientLogosBand(result.html)
        .querySelectorAll("img")
        .map((image) => image.getAttribute("alt") ?? "")
      return alts[0] === GAMMA
    })
    expect(logoAlts(reordered.html)).toEqual([GAMMA, ALPHA_RENAMED, BETA])

    // Hide: the developer toggles it off — gone from the anonymous API and
    // from `/`, without a rebuild.
    const hide = await rest(developer, `/api/client-logos/${beta.id}`, {
      method: "PATCH",
      body: { isActive: false },
    })
    expect(hide.status).toBe(200)
    const hidden = await waitForPage(
      "/",
      (result) => !result.html.includes(BETA)
    )
    expect(logoAlts(hidden.html)).toEqual([GAMMA, ALPHA_RENAMED])
    expect((await listClientLogos(null)).map((logo) => logo.name)).toEqual([
      GAMMA,
      ALPHA_RENAMED,
    ])
    expect(
      (await listClientLogos(developer)).map((logo) => logo.name)
    ).toContain(BETA)

    // Show it again: the band returns immediately.
    const show = await rest(owner, `/api/client-logos/${beta.id}`, {
      method: "PATCH",
      body: { isActive: true },
    })
    expect(show.status).toBe(200)
    const shown = await waitForPage("/", (result) => result.html.includes(BETA))
    expect(logoAlts(shown.html)).toEqual([GAMMA, ALPHA_RENAMED, BETA])
  })

  it("deletes permanently (owner and developer) and hides the band when the last mark is gone", async () => {
    expect(
      (
        await rest(developer, `/api/client-logos/${gamma.id}`, {
          method: "DELETE",
        })
      ).status,
      "the developer may delete a Logo client"
    ).toBe(200)
    for (const logo of [alpha, beta]) {
      expect(
        (
          await rest(owner, `/api/client-logos/${logo.id}`, {
            method: "DELETE",
          })
        ).status,
        `the owner may delete ${logo.name}`
      ).toBe(200)
    }
    createdIds.length = 0

    expect(await listClientLogos(null)).toEqual([])

    // The band is omitted completely: no section, no orphan mark, no label.
    const home = await waitForPage("/", (result) =>
      result.html.includes('data-slot="client-logos-band"') === false
    )
    expect(home.status).toBe(200)
    expect(
      parse(home.html).querySelector('[data-slot="client-logos-band"]')
    ).toBeNull()
    expect(home.html).not.toContain("Ils nous font confiance")

    // The hero now runs straight into the state-A intro band (#157).
    const sections = sectionsOf(home.html)
    expect(sections[0].querySelector("h1")).not.toBeNull()
    expect(
      sections[1]
        .querySelector('[data-slot="section-band-eyebrow"]')
        ?.text.trim()
    ).toBe("Qui sommes-nous")
  })
})

/**
 * Accueil logo band, static wrap (#156/#157, superseding #71's marquee).
 *
 * At most eight marks, no heading, no duplicated track, no animation. The band
 * follows the back-office order and visibility like every other seam read.
 */
describe("the Accueil logo band is a heading-free static wrap of at most eight marks (#157)", () => {
  const MARKS = [
    "Alpha Deux Éclairage",
    "Bêta Deux Réseaux",
    "Gamma Deux Travaux",
    "Delta Éclairage",
    "Epsilon Réseaux",
    "Zeta Infrastructures",
    "Êta Signalisation",
    "Theta Électricité",
    "Iota Énergie",
  ] as const

  const createdIds: number[] = []

  afterAll(async () => {
    for (const id of createdIds) {
      await rest(developer, `/api/client-logos/${id}`, { method: "DELETE" })
    }
  })

  async function upload(name: string, index: number): Promise<RestClientLogo> {
    const response = await uploadClientLogo(owner, {
      name,
      filename: `client-logo-static-${index}.png`,
      bytes: PNG_BYTES,
      mimeType: "image/png",
    })
    expect([200, 201], `uploading ${name}`).toContain(response.status)
    const { doc } = await restJson<{ doc: RestClientLogo }>(response)
    createdIds.push(doc.id)
    return doc
  }

  it("renders eight marks in one static list and never a ninth", async () => {
    for (const [index, name] of MARKS.entries()) {
      await upload(name, index)
    }

    const home = await waitForPage("/", (result) =>
      result.html.includes(MARKS[7])
    )
    expect(home.status).toBe(200)
    const band = clientLogosBand(home.html)

    expect(band.querySelectorAll('[data-slot="client-logo"]')).toHaveLength(8)
    expect(logoAlts(home.html)).toEqual([...MARKS.slice(0, 8)])
    expect(logoAlts(home.html)).not.toContain(MARKS[8])

    // The wrap is a single static <ul>: no marquee track, cloned DOM entry,
    // edge fade, animation class or heading.
    expect(band.querySelectorAll("[data-marquee-track]")).toHaveLength(0)
    expect(band.querySelectorAll('[data-slot="client-logos-fade"]')).toHaveLength(
      0
    )
    expect(band.querySelectorAll("h1, h2, h3, h4, h5, h6")).toHaveLength(0)
    const list = band.querySelector('[data-slot="client-logos"]')
    expect(list?.tagName).toBe("UL")
    expect(list?.getAttribute("class") ?? "").toContain("flex-wrap")
    expect(band.querySelectorAll("a, svg")).toHaveLength(0)
    expect(band.getAttribute("aria-label")).toBe("Logos client")
  })

  it("follows the back-office order and visibility, still at most eight, without a rebuild", async () => {
    const all = await listClientLogos(developer)
    expect(all).toHaveLength(9)
    const first = all.find((logo) => logo.name === MARKS[0]) as RestClientLogo
    const ninth = all.find((logo) => logo.name === MARKS[8]) as RestClientLogo

    const order = await reorderClientLogos(owner, {
      collectionSlug: "client-logos",
      docsToMove: [ninth.id],
      newKeyWillBe: "less",
      orderableFieldName: "_order",
      target: { id: first.id, key: first._order },
    })
    expect(order.status, "the owner must reorder the logo band").toBe(200)

    const reordered = await waitForPage("/", (result) => {
      const alts = clientLogosBand(result.html)
        .querySelectorAll("img")
        .map((image) => image.getAttribute("alt") ?? "")
      return alts[0] === MARKS[8]
    })
    expect(logoAlts(reordered.html)).toEqual([
      MARKS[8],
      MARKS[0],
      MARKS[1],
      MARKS[2],
      MARKS[3],
      MARKS[4],
      MARKS[5],
      MARKS[6],
    ])

    const second = (await listClientLogos(developer)).find(
      (logo) => logo.name === MARKS[1]
    ) as RestClientLogo
    const hide = await rest(developer, `/api/client-logos/${second.id}`, {
      method: "PATCH",
      body: { isActive: false },
    })
    expect(hide.status).toBe(200)
    const hidden = await waitForPage(
      "/",
      (result) => !result.html.includes(MARKS[1])
    )
    expect(logoAlts(hidden.html)).toEqual([
      MARKS[8],
      MARKS[0],
      MARKS[2],
      MARKS[3],
      MARKS[4],
      MARKS[5],
      MARKS[6],
      MARKS[7],
    ])
    expect(
      clientLogosBand(hidden.html).querySelectorAll('[data-slot="client-logo"]')
    ).toHaveLength(8)

    const show = await rest(owner, `/api/client-logos/${second.id}`, {
      method: "PATCH",
      body: { isActive: true },
    })
    expect(show.status).toBe(200)
    const shown = await waitForPage("/", (result) =>
      result.html.includes(MARKS[1])
    )
    expect(logoAlts(shown.html)).toContain(MARKS[1])
    expect(
      clientLogosBand(shown.html).querySelectorAll('[data-slot="client-logo"]')
    ).toHaveLength(8)
  })

  it("deletes marks and finally hides the whole band", async () => {
    for (const logo of await listClientLogos(owner)) {
      expect(
        (
          await rest(owner, `/api/client-logos/${logo.id}`, {
            method: "DELETE",
          })
        ).status
      ).toBe(200)
    }
    createdIds.length = 0

    const home = await waitForPage("/", (result) =>
      result.html.includes('data-slot="client-logos-band"') === false
    )
    expect(home.status).toBe(200)
    expect(
      parse(home.html).querySelector('[data-slot="client-logos-band"]')
    ).toBeNull()
  })
})

/* ------------------------------------------------------------------------- *
 * Logo client admin form — bilingual guidelines and live preview (#72)
 * ------------------------------------------------------------------------- */

/** The admin document as one authenticated role, in the requested admin language. */
async function adminDocument(
  path: string,
  session: Session,
  language: "fr" | "en"
): Promise<{ status: number; html: string }> {
  const response = await fetch(`${BASE_URL}${path}`, {
    // Payload resolves the admin language from the `payload-lng` cookie first,
    // then Accept-Language, then its floor (`fr`). No cookie here, so the
    // header is the mechanism to exercise.
    headers: headers(session, { "Accept-Language": language }),
  })
  return { status: response.status, html: await response.text() }
}

/** The concatenated CSS of every stylesheet the admin document links. */
async function linkedStyles(html: string): Promise<string> {
  const document = parse(html)
  const hrefs = document
    .querySelectorAll('link[rel="stylesheet"]')
    .map((link) => link.getAttribute("href") ?? "")
    .filter((href) => href.length > 0)
  let css = ""
  for (const href of hrefs) {
    const response = await fetch(new URL(href, BASE_URL).toString())
    if (response.ok) css += await response.text()
  }
  return css
}

/**
 * The two custom field components of the Logo client Add/Edit form (#72):
 * the always-visible bilingual guidelines box and the live Accueil preview.
 *
 * Everything is observed on the server-rendered admin document, the same seam
 * the rest of this suite uses: the guidelines copy must be in the HTML for the
 * language Payload resolved, the preview must render the stored mark on the
 * exact `#f7f6f1` paper band surface (#157) with its default/hover references,
 * and the editor must never reach the form.
 */
describe("the Logo client admin form guides and previews the mark (#72)", () => {
  const CREATE_ROUTE = "/admin/collections/client-logos/create"
  const PREVIEW_NAME = "Delta Éclairage"
  const PREVIEW_FILENAME = "client-logo-preview.png"
  let preview: RestClientLogo | null = null

  afterAll(async () => {
    if (preview) {
      await rest(developer, `/api/client-logos/${preview.id}`, {
        method: "DELETE",
      })
    }
  })

  it("renders the French Logo Guidelines box in the create form for the owner and the developer", async () => {
    for (const [role, session] of [
      ["owner", owner],
      ["developer", developer],
    ] as const) {
      const create = await adminDocument(CREATE_ROUTE, session, "fr")
      expect(
        create.status,
        `${role} must open the Logo client create form`
      ).toBe(200)
      expect(
        create.html,
        `the ${role} admin document defaults to French`
      ).toMatch(/<html[^>]*\blang="fr"/)

      const box = parse(create.html).querySelector("[data-hay-logo-guidelines]")
      expect(
        box,
        "the Logo Guidelines box must be server-rendered inside the form"
      ).toBeTruthy()
      expect(box!.getAttribute("data-language")).toBe("fr")

      // Exactly the four rules the ticket requires, under stable markers.
      for (const rule of ["format", "dimensions", "color", "naming"]) {
        expect(
          box!.querySelector(`[data-guideline="${rule}"]`),
          `the ${rule} rule must be present`
        ).toBeTruthy()
      }

      const text = box!.text
      expect(text).toContain("Guide des logos")
      expect(text).toContain("Format")
      expect(text).toContain("Dimensions")
      expect(text).toContain("Couleur")
      expect(text).toContain("Nommage")
      // The four meanings of the required copy.
      expect(text).toContain("SVG")
      expect(text).toContain("PNG/WebP")
      expect(text).toContain("3:1")
      expect(text).toContain("monochrome")
      expect(text).toContain("nom exact de l’entreprise")
    }
  })

  it("switches the guidelines box to English with the admin language", async () => {
    const french = await adminDocument(CREATE_ROUTE, owner, "fr")
    const english = await adminDocument(CREATE_ROUTE, owner, "en")
    expect(french.html, "the default admin language is French").toMatch(
      /<html[^>]*\blang="fr"/
    )
    expect(english.html, "the admin document follows Accept-Language").toMatch(
      /<html[^>]*\blang="en"/
    )

    const frenchBox = parse(french.html).querySelector(
      "[data-hay-logo-guidelines]"
    )
    const englishBox = parse(english.html).querySelector(
      "[data-hay-logo-guidelines]"
    )
    expect(frenchBox!.getAttribute("data-language")).toBe("fr")
    expect(englishBox!.getAttribute("data-language")).toBe("en")

    const text = englishBox!.text
    expect(text).toContain("Logo guidelines")
    for (const rule of ["Format", "Dimensions", "Color", "Naming"]) {
      expect(text, `the English guidelines must cover ${rule}`).toContain(rule)
    }
    expect(text).toContain("transparent PNG/WebP")
    expect(text).toContain("3:1")
    expect(text).toContain("white silhouette")
    expect(text).toContain("exact company name")
    // Only the resolved language is rendered: no French copy alongside it.
    expect(text).not.toContain("Guide des logos")
    expect(text).not.toContain("Nommage")
    expect(text).not.toContain("Couleur")

    // The live preview labels switch with the same admin language.
    const frenchPreview = parse(french.html).querySelector(
      "[data-hay-logo-preview]"
    )
    const englishPreview = parse(english.html).querySelector(
      "[data-hay-logo-preview]"
    )
    expect(frenchPreview!.getAttribute("data-language")).toBe("fr")
    expect(frenchPreview!.text).toContain("Aperçu sur l’Accueil")
    expect(englishPreview!.getAttribute("data-language")).toBe("en")
    expect(englishPreview!.text).toContain("Homepage preview")
  })

  it("keeps the Logo client form out of the editor's reach", async () => {
    const denied = await adminDocument(CREATE_ROUTE, editor, "fr")
    expect(
      denied.status,
      "the editor must not open the Logo client create form"
    ).toBe(404)
    expect(denied.html).not.toContain("data-hay-logo-guidelines")
  })

  it("shows the empty preview on the create form", async () => {
    const create = await adminDocument(CREATE_ROUTE, owner, "fr")
    expect(create.status).toBe(200)
    const box = parse(create.html).querySelector("[data-hay-logo-preview]")
    expect(
      box,
      "the live homepage preview must be server-rendered inside the form"
    ).toBeTruthy()
    expect(box!.getAttribute("data-state")).toBe("empty")
    expect(
      box!.querySelector("[data-hay-logo-preview-empty]"),
      "an empty form shows the guidance instead of a broken image"
    ).toBeTruthy()
    expect(box!.querySelectorAll("img")).toHaveLength(0)
    expect(box!.text).toContain("Sélectionnez un fichier")
  })

  it("previews the stored mark on the exact #f7f6f1 Accueil paper tone, default and hover", async () => {
    const upload = await uploadClientLogo(owner, {
      name: PREVIEW_NAME,
      filename: PREVIEW_FILENAME,
      bytes: PNG_BYTES,
      mimeType: "image/png",
    })
    expect([200, 201], "the owner must upload the previewed logo").toContain(
      upload.status
    )
    preview = (await restJson<{ doc: RestClientLogo }>(upload)).doc

    for (const [role, session] of [
      ["owner", owner],
      ["developer", developer],
    ] as const) {
      const edit = await adminDocument(
        `/admin/collections/client-logos/${preview!.id}`,
        session,
        "fr"
      )
      expect(edit.status, `${role} must open the Logo client edit form`).toBe(
        200
      )

      const box = parse(edit.html).querySelector("[data-hay-logo-preview]")
      expect(
        box,
        "the live homepage preview must be server-rendered inside the edit form"
      ).toBeTruthy()
      expect(box!.getAttribute("data-state")).toBe("ready")
      expect(box!.querySelectorAll("svg")).toHaveLength(0)

      // The exact Accueil paper tone (#157), not an admin theme colour.
      const surface = box!.querySelector("[data-hay-logo-preview-surface]")
      expect(surface, "the preview needs the Accueil surface").toBeTruthy()
      expect(
        (surface!.getAttribute("style") ?? "")
          .replace(/\s+/gu, "")
          .toLowerCase()
      ).toContain("background:#f7f6f1")

      // Both references: default 70 % opacity and the full-opacity hover.
      const defaultState = box!.querySelector(
        '[data-hay-logo-preview-state="default"]'
      )
      const hoverState = box!.querySelector(
        '[data-hay-logo-preview-state="hover"]'
      )
      expect(
        defaultState,
        "the default 70 % reference must render"
      ).toBeTruthy()
      expect(
        hoverState,
        "the full-opacity hover reference must render"
      ).toBeTruthy()

      const image = defaultState!.querySelector("img")
      expect(image, "the preview must use a standard <img>").toBeTruthy()
      expect(image!.getAttribute("src")).toContain(PREVIEW_FILENAME)
      expect(image!.getAttribute("alt")).toBe(PREVIEW_NAME)
      expect(image!.getAttribute("class")).toContain("hay-logo-preview__mark")
      const hoverImage = hoverState!.querySelector("img")
      expect(hoverImage!.getAttribute("src")).toContain(PREVIEW_FILENAME)
      expect(hoverImage!.getAttribute("class")).toContain(
        "hay-logo-preview__mark--hover"
      )

      // The mark box metrics are served by the admin stylesheet.
      const css = await linkedStyles(edit.html)
      expect(
        css,
        "the admin stylesheet must ship the preview mark classes"
      ).toContain(".hay-logo-preview__mark")
    }
  })
})

/**
 * F-113 — the stored application address (#98).
 *
 * `jobs.applicationEmail` no longer carries a default: a `beforeChange` hook
 * rewrites it on every write from the same channel decision the careers page
 * uses. The check is over HTTP like the rest of this suite: submit a forbidden
 * address as the developer (the field's only writer) and read back the stored
 * document on create and on update.
 */
describe("F-113 job application address is derived on write (#98)", () => {
  it("replaces a submitted address on create and on update", async () => {
    const created = await rest(developer, "/api/jobs", {
      method: "POST",
      body: {
        title: "Contrôle #98 — adresse dérivée",
        slug: "controle-98-adresse-derivee",
        openingStatus: "open",
        contractType: "CDI",
        summary: "Adresse dérivée par le hook F-113.",
        applicationEmail: "candidature@exemple.test",
        _status: "draft",
      },
    })
    expect([200, 201]).toContain(created.status)
    const { doc } = await restJson<{ doc: RestJob }>(created)

    try {
      const afterCreate = await restJson<RestJob>(
        await rest(developer, `/api/jobs/${doc.id}`)
      )
      expect(
        afterCreate.applicationEmail,
        "a submitted address must be replaced by the derived one on create"
      ).toBe("contact@hay2010.ma")

      const update = await rest(developer, `/api/jobs/${doc.id}`, {
        method: "PATCH",
        body: { applicationEmail: "candidature@exemple.test" },
      })
      expect(update.status).toBe(200)

      const afterUpdate = await restJson<RestJob>(
        await rest(developer, `/api/jobs/${doc.id}`)
      )
      expect(
        afterUpdate.applicationEmail,
        "a submitted address must be replaced by the derived one on update"
      ).toBe("contact@hay2010.ma")
    } finally {
      expect(
        (await rest(developer, `/api/jobs/${doc.id}`, { method: "DELETE" }))
          .status
      ).toBe(200)
    }
  })
})

/**
 * Carte de présence CMS acceptance suite (#230, ADR-0014).
 *
 * Covers real Payload + Postgres persistence for `projects` map fields,
 * derived centroids, GeoJSON validation, publish blocking on un-cleared street
 * photos and missing `peopleRelease`, non-blocking Mode anonymisé coordinates,
 * `contact.hqCoordinates` override and fallback, and end-to-end projection
 * parity on `/` and `/contact` (strictly excluding `en-cours` and un-opted-in
 * projects). Every record created here is cleaned up in `finally`.
 */
describe("Carte de présence CMS locations, rights hooks and projection parity (#230)", () => {
  interface RestMapItem {
    id?: string
    label?: string | null
    geometryType: "line" | "point"
    geometry: Record<string, unknown>
    centroid?: { lat?: number | null; lng?: number | null } | null
    precision?: "exact" | "zone" | null
    photos?: Array<{ image: number | { id: number }; caption?: string | null }> | null
  }

  interface RestMapProject {
    id: number
    slug: string
    showOnMap?: boolean | null
    mapItems?: RestMapItem[] | null
  }

  it("validates GeoJSON geometries, computes derived centroids and rejects mismatches", async () => {
    const domain = await findDomaine("eclairage-public")
    let projectId: number | undefined

    try {
      // Mismatched geometryType ("point" with LineString) is refused (400).
      const mismatch = await rest(developer, "/api/projects", {
        method: "POST",
        body: {
          title: "Contrôle #230 — géométrie incompatible",
          slug: "controle-230-mismatch",
          services: [domain.id],
          evidenceReference: "CONTRAT-230-MISMATCH",
          showOnMap: true,
          mapItems: [
            {
              geometryType: "point",
              geometry: {
                type: "LineString",
                coordinates: [
                  [-6.86, 33.97],
                  [-6.82, 34.01],
                ],
              },
            },
          ],
          _status: "draft",
        },
      })
      expect(mismatch.status).toBe(400)

      // Out-of-range coordinates are refused (400).
      const invalidCoords = await rest(developer, "/api/projects", {
        method: "POST",
        body: {
          title: "Contrôle #230 — coordonnées invalides",
          slug: "controle-230-invalid-coords",
          services: [domain.id],
          evidenceReference: "CONTRAT-230-COORDS",
          showOnMap: true,
          mapItems: [
            {
              geometryType: "point",
              geometry: { type: "Point", coordinates: [190, 34] },
            },
          ],
          _status: "draft",
        },
      })
      expect(invalidCoords.status).toBe(400)

      // Valid LineString + MultiLineString + Point succeed and overwrite any
      // stale client-supplied centroid with the deterministic derived value.
      const created = await rest(developer, "/api/projects", {
        method: "POST",
        body: {
          title: "Contrôle #230 — centroïdes dérivés",
          slug: "controle-230-centroides",
          services: [domain.id],
          evidenceReference: "CONTRAT-230-CENTROID",
          showOnMap: true,
          mapItems: [
            {
              label: "Avenue Mohammed VI",
              geometryType: "line",
              geometry: {
                type: "LineString",
                coordinates: [
                  [-6.9, 34.0],
                  [-6.8, 34.0],
                ],
              },
              centroid: { lat: 0, lng: 0 },
              precision: "exact",
            },
            {
              label: "Corridor double",
              geometryType: "line",
              geometry: {
                type: "MultiLineString",
                coordinates: [
                  [
                    [-6.9, 34.0],
                    [-6.8, 34.0],
                  ],
                  [
                    [-6.9, 34.1],
                    [-6.8, 34.1],
                  ],
                ],
              },
              precision: "zone",
            },
            {
              label: "Poste Rabat",
              geometryType: "point",
              geometry: { type: "Point", coordinates: [-6.845, 34.012] },
              centroid: { lat: 99, lng: 99 },
            },
          ],
          _status: "draft",
        },
      })
      expect([200, 201]).toContain(created.status)
      const { doc } = await restJson<{ doc: RestMapProject }>(created)
      projectId = doc.id

      expect(doc.showOnMap).toBe(true)
      expect(doc.mapItems).toHaveLength(3)
      expect(doc.mapItems?.[0]?.centroid).toMatchObject({
        lat: 34,
        lng: -6.85,
      })
      expect(doc.mapItems?.[1]?.centroid).toMatchObject({
        lat: 34.05,
        lng: -6.85,
      })
      expect(doc.mapItems?.[2]?.centroid).toMatchObject({
        lat: 34.012,
        lng: -6.845,
      })
    } finally {
      if (projectId !== undefined) {
        expect(
          (await rest(developer, `/api/projects/${projectId}`, { method: "DELETE" })).status
        ).toBe(200)
      }
    }
  })

  it("blocks publication when street-specific photos lack cleared rights or peopleRelease", async () => {
    const domain = await findDomaine("eclairage-public")
    let pendingMediaId: number | undefined
    let peopleMediaId: number | undefined
    let projectId: number | undefined

    try {
      const pendingUpload = await uploadMediaAs(
        developer,
        "media-rue-en-attente-230.png",
        {
          alt: "Photo de rue en attente de droits.",
          rightsBasis: "company-owned",
          rightsStatus: "pending",
          peoplePresent: false,
          releaseStatus: "not-required",
        }
      )
      expect([200, 201]).toContain(pendingUpload.status)
      pendingMediaId = (await restJson<{ doc: RestMedia }>(pendingUpload)).doc.id

      const peopleUpload = await uploadMediaAs(
        developer,
        "media-rue-personnes-230.png",
        {
          alt: "Photo de rue avec personnes identifiables.",
          rightsBasis: "company-owned",
          rightsStatus: "cleared",
          rightsReference: "AUT-230-STREET-PROP",
          peoplePresent: true,
          releaseStatus: "cleared",
          releaseReference: "AUT-230-STREET-PERS",
        }
      )
      expect([200, 201]).toContain(peopleUpload.status)
      peopleMediaId = (await restJson<{ doc: RestMedia }>(peopleUpload)).doc.id

      // 1. Draft with un-cleared street photo saves, publish is refused (400).
      const created = await rest(developer, "/api/projects", {
        method: "POST",
        body: {
          title: "Contrôle #230 — droits photo de rue",
          slug: "controle-230-droits-rue",
          services: [domain.id],
          evidenceReference: "CONTRAT-230-DROITS",
          showOnMap: true,
          mapItems: [
            {
              label: "Boulevard test",
              geometryType: "line",
              geometry: {
                type: "LineString",
                coordinates: [
                  [-6.86, 33.98],
                  [-6.84, 33.99],
                ],
              },
              photos: [{ image: pendingMediaId, caption: "En attente" }],
            },
          ],
          _status: "draft",
        },
      })
      expect([200, 201]).toContain(created.status)
      projectId = (await restJson<{ doc: RestProject }>(created)).doc.id

      const blockedPending = await rest(developer, `/api/projects/${projectId}`, {
        method: "PATCH",
        body: { _status: "published" },
      })
      expect(blockedPending.status).toBe(400)
      expect(JSON.stringify(await restJson(blockedPending))).toContain(
        "mapItems.*.photos.*.image"
      )

      // 2. Replace with cleared media carrying identifiable people: still
      // blocked until project-level peopleRelease is checked.
      const swapMedia = await rest(developer, `/api/projects/${projectId}`, {
        method: "PATCH",
        body: {
          mapItems: [
            {
              label: "Boulevard test",
              geometryType: "line",
              geometry: {
                type: "LineString",
                coordinates: [
                  [-6.86, 33.98],
                  [-6.84, 33.99],
                ],
              },
              photos: [{ image: peopleMediaId, caption: "Personnes présentes" }],
            },
          ],
        },
      })
      expect(swapMedia.status).toBe(200)

      const blockedPeople = await rest(developer, `/api/projects/${projectId}`, {
        method: "PATCH",
        body: { _status: "published" },
      })
      expect(blockedPeople.status).toBe(400)
      expect(JSON.stringify(await restJson(blockedPeople))).toContain(
        "peopleRelease"
      )

      // 3. Once peopleRelease is set, publication succeeds.
      const released = await rest(developer, `/api/projects/${projectId}`, {
        method: "PATCH",
        body: { peopleRelease: true, _status: "published" },
      })
      expect(released.status).toBe(200)
    } finally {
      if (projectId !== undefined) {
        expect(
          (await rest(developer, `/api/projects/${projectId}`, { method: "DELETE" })).status
        ).toBe(200)
      }
      if (pendingMediaId !== undefined) {
        expect(
          (await rest(developer, `/api/media/${pendingMediaId}`, { method: "DELETE" })).status
        ).toBe(200)
      }
      if (peopleMediaId !== undefined) {
        expect(
          (await rest(developer, `/api/media/${peopleMediaId}`, { method: "DELETE" })).status
        ).toBe(200)
      }
    }
  })

  it("overrides the Rabat Siège social via contact.hqCoordinates and falls back when cleared", async () => {
    const original = await getGlobal<{
      hqCoordinates?: { lat?: number | null; lng?: number | null } | null
    }>(developer, "contact")

    try {
      // Supplying only one coordinate must fail (400).
      const partial = await patchGlobal(developer, "contact", {
        hqCoordinates: { lat: 33.96 },
      })
      expect(partial.status).toBe(400)

      // Out-of-range coordinate must fail (400).
      const outOfRange = await patchGlobal(developer, "contact", {
        hqCoordinates: { lat: 95, lng: -6.87 },
      })
      expect(outOfRange.status).toBe(400)

      // Valid override propagates to BOTH /contact and / without rebuild.
      const updated = await patchGlobal(developer, "contact", {
        hqCoordinates: { lat: 33.9581, lng: -6.8712 },
      })
      expect(updated.status).toBe(200)

      const contactOverridden = await waitForPage("/contact", (res) =>
        res.html.includes("to=33.9581%2C-6.8712")
      )
      expect(contactOverridden.html).toContain("to=33.9581%2C-6.8712")

      const homeOverridden = await waitForPage("/", (res) =>
        res.html.includes("to=33.9581%2C-6.8712")
      )
      expect(homeOverridden.html).toContain("to=33.9581%2C-6.8712")

      // Clearing both reverts to code-seeded Hay Er-Riad, Rabat coordinates.
      const cleared = await patchGlobal(developer, "contact", {
        hqCoordinates: { lat: null, lng: null },
      })
      expect(cleared.status).toBe(200)

      const contactFallback = await waitForPage("/contact", (res) =>
        res.html.includes("to=33.955946%2C-6.87263")
      )
      expect(contactFallback.html).toContain("to=33.955946%2C-6.87263")
    } finally {
      await patchGlobal(developer, "contact", {
        hqCoordinates: {
          lat: original.hqCoordinates?.lat ?? null,
          lng: original.hqCoordinates?.lng ?? null,
        },
      })
    }
  })

  it("projects opted-in Mode anonymisé completed Réalisations on / and /contact while excluding en-cours and un-opted-in records", async () => {
    const domain = await findDomaine("eclairage-public")
    const clearedMedia = await findMedia(CLEARED_MEDIA_FILENAME)
    const createdIds: number[] = []

    try {
      // 1. Completed Mode anonymisé Réalisation opted in to the map (non-blocking).
      const mappedRes = await rest(developer, "/api/projects", {
        method: "POST",
        body: {
          title: "Éclairage anonymisé #230",
          slug: "controle-230-anonymise-carte",
          services: [domain.id],
          location: "Rabat",
          year: 2025,
          projectStatus: "livre",
          scope: "Modernisation LED sur axe urbain.",
          evidenceReference: "CONTRAT-230-ANON",
          showOnMap: true,
          mapItems: [
            {
              label: "Avenue de France Test",
              geometryType: "line",
              geometry: {
                type: "LineString",
                coordinates: [
                  [-6.86, 33.98],
                  [-6.84, 33.99],
                ],
              },
              precision: "zone",
              photos: [{ image: clearedMedia.id, caption: "Luminaire LED" }],
            },
          ],
          _status: "published",
        },
      })
      expect([200, 201]).toContain(mappedRes.status)
      createdIds.push((await restJson<{ doc: RestProject }>(mappedRes)).doc.id)

      // 2. Chantier en cours opted in to the map: MUST remain excluded from map.
      const ongoingRes = await rest(developer, "/api/projects", {
        method: "POST",
        body: {
          title: "Chantier en cours exclu #230",
          slug: "controle-230-en-cours-carte",
          services: [domain.id],
          location: "Kénitra",
          year: 2026,
          projectStatus: "en-cours",
          expectedCompletion: 2027,
          scope: "Travaux en cours.",
          evidenceReference: "BC-230-ENCOURS",
          showOnMap: true,
          mapItems: [
            {
              label: "Rue en cours interdite",
              geometryType: "point",
              geometry: { type: "Point", coordinates: [-6.589, 34.261] },
            },
          ],
          _status: "published",
        },
      })
      expect([200, 201]).toContain(ongoingRes.status)
      createdIds.push((await restJson<{ doc: RestProject }>(ongoingRes)).doc.id)

      // 3. Completed Réalisation NOT opted in (`showOnMap: false`): excluded from map.
      const unoptedRes = await rest(developer, "/api/projects", {
        method: "POST",
        body: {
          title: "Réalisation hors carte #230",
          slug: "controle-230-hors-carte",
          services: [domain.id],
          location: "Salé",
          year: 2024,
          projectStatus: "livre",
          scope: "Hors carte.",
          evidenceReference: "CONTRAT-230-HORS",
          showOnMap: false,
          mapItems: [
            {
              label: "Rue hors carte interdite",
              geometryType: "point",
              geometry: { type: "Point", coordinates: [-6.798, 34.053] },
            },
          ],
          _status: "published",
        },
      })
      expect([200, 201]).toContain(unoptedRes.status)
      createdIds.push((await restJson<{ doc: RestProject }>(unoptedRes)).doc.id)

      const home = await waitForPage("/", (res) =>
        res.html.includes("Avenue de France Test")
      )
      expect(home.html).toContain("/realisations/controle-230-anonymise-carte")
      expect(home.html).toContain("Avenue de France Test")
      expect(home.html).not.toContain("Rue en cours interdite")
      expect(home.html).not.toContain("Rue hors carte interdite")

      const contact = await waitForPage("/contact", (res) =>
        res.html.includes("Avenue de France Test")
      )
      expect(contact.html).toContain("/realisations/controle-230-anonymise-carte")
      expect(contact.html).toContain("Avenue de France Test")
      expect(contact.html).not.toContain("Rue en cours interdite")
      expect(contact.html).not.toContain("Rue hors carte interdite")
    } finally {
      for (const id of createdIds) {
        expect(
          (await rest(developer, `/api/projects/${id}`, { method: "DELETE" })).status
        ).toBe(200)
      }
    }
  })
})
