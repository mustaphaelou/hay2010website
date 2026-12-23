import type { HTMLElement } from "node-html-parser"
import { describe, expect, it } from "vitest"

import { scenario, UNKNOWN_ROUTE } from "./scenarios"

import {
  assertBandOpensMain,
  assertCanonicalDocument,
  assertNotFoundDocument,
  assertSingleSectionBand,
  fetchPage,
  fetchStylesheets,
  elementDeclarations,
  findAnalyticsSignals,
  findTrackingCookies,
  resolveCssVars,
  textOf,
  type CanonicalDocument,
  type PageDocument,
} from "./helpers"

/**
 * Legal pages over HTTP — ticket #28 acceptance.
 *
 * The copy is a decision, not site content: the identity block and the approved
 * prose come from `lib/legal/` (code-owned, never from the content source, so
 * the admin cannot edit them — #30 verifies). The suite reads the served
 * document only: it never imports the legal modules, so a page that stops
 * rendering the decision is caught here.
 *
 * Expected values are copied from the decision documents, not from the code:
 * - docs/company/facts-register.md §2.1 (identity strings);
 * - docs/legal/analytics-consent-legal-pages.md §4.2 (mentions légales),
 *   §4.3 (politique de confidentialité), §4.4 (cookies), §5.3 (retention),
 *   §5.4 (rights procedure);
 * - docs/seo/seo-metadata.md §3.3 (title and description per route);
 * - docs/spec/p1-website-build.md "Static rubriques" (Legal).
 */

const MENTIONS_PATH = "/mentions-legales"
const POLICY_PATH = "/politique-de-confidentialite"

/** Visible text of the document main landmark, whitespace-collapsed. */
function mainTextOf(canonical: CanonicalDocument): string {
  return textOf(canonical.main)
}

/** All visible text of the document body, whitespace-collapsed. */
function bodyTextOf(canonical: CanonicalDocument): string {
  return textOf(canonical.body)
}

/** Canonical link href, if the document declares one. */
function canonicalHrefOf(canonical: CanonicalDocument): string {
  return (
    canonical.head
      .querySelector('link[rel="canonical"]')
      ?.getAttribute("href")
      ?.trim() ?? ""
  )
}

/**
 * Consent-banner signals on a legal page.
 *
 * The generic `findConsentBanners` helper matches any attribute carrying the
 * word “cookie”, which is right for the homepage but would flag the legitimate
 * `#cookies` section this ticket must publish. A real banner shows up as a
 * dialog/overlay, a consent-manager component, or accept/refuse copy — assert
 * those markers instead.
 */
function findBannerSignals(page: PageDocument): string[] {
  const signals: string[] = []
  for (const element of page.document.querySelectorAll("body *")) {
    const role = element.getAttribute("role")
    const modal = element.getAttribute("aria-modal")
    const markers = ["id", "class", "aria-label", "data-testid"]
      .map((attribute) => element.getAttribute(attribute))
      .filter((value): value is string => Boolean(value))
      .join(" ")
    if (role === "dialog" || role === "alertdialog" || modal === "true") {
      signals.push(`overlay <${element.tagName.toLowerCase()}>`)
    }
    if (
      /consent|gdpr|tarteaucitron|axeptio|didomi|onetrust|usercentrics|klaro|borlabs|cookiebot|cookie-banner|cookie-notice/i.test(
        markers
      )
    ) {
      signals.push(
        `consent component <${element.tagName.toLowerCase()} ${markers}>`
      )
    }
  }
  const body = page.document.querySelector("body")
  const text = body ? textOf(body as HTMLElement) : ""
  if (
    /gérer mes cookies|tout accepter|accepter tous les cookies|refuser les cookies|j’accepte les cookies/i.test(
      text
    )
  ) {
    signals.push("consent-banner copy")
  }
  return signals
}

/** Every heading text of the main landmark, in document order. */
function headingTexts(canonical: CanonicalDocument): string[] {
  return canonical.main.querySelectorAll("h2").map((heading) => textOf(heading))
}

/*
 * Compiled-CSS helpers for the #67 interaction and typography contracts.
 *
 * The seam stays the served document: a class only means something once the
 * stylesheet that ships with the page declares behaviour a browser acts on.
 * Each helper reads the class attribute of a served element and resolves the
 * rules Tailwind generated for it, so renaming a utility while keeping the
 * declaration keeps the test green — and a page that stops shipping the
 * declaration goes red.
 */

interface CssRule {
  readonly selector: string
  readonly body: string
}

/** Every flat rule of the served stylesheet. */
function cssRules(css: string): CssRule[] {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/gu)].map((match) => ({
    selector: match[1].replace(/\s+/gu, ""),
    body: match[2],
  }))
}

/** The class tokens of a served element. */
function classTokens(element: HTMLElement): string[] {
  return (element.getAttribute("class") ?? "").split(/\s+/u).filter(Boolean)
}

/** One class token escaped the way the compiled selector escapes it. */
function escapedClass(token: string): string {
  return token.replace(/[^a-zA-Z0-9_-]/gu, (character) => `\\${character}`)
}

/**
 * The served rules generated for any of `classes`. A variant class compiles to
 * a suffixed pseudo-class (`.active\:opacity-70:active`), so a rule matches the
 * class itself or a selector starting with the class and a `:`.
 */
function rulesForClasses(css: string, classes: readonly string[]): CssRule[] {
  const bases = classes.map((token) => `.${escapedClass(token)}`)
  return cssRules(css).filter((rule) =>
    rule.selector
      .split(/(?<!\\),/u)
      .map((selector) => selector.trim())
      .some((selector) =>
        bases.some(
          (base) => selector === base || selector.startsWith(`${base}:`)
        )
      )
  )
}

/** Every declaration of the rules generated for `classes`, joined. */
function declarationsForClasses(
  css: string,
  classes: readonly string[]
): string {
  return rulesForClasses(css, classes)
    .map((rule) => rule.body)
    .join(";")
}

/** Every value a property takes inside a declaration block. */
function declarations(block: string, property: string): string[] {
  const pattern = new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`, "gu")
  return [...block.matchAll(pattern)].map((match) => match[1].trim())
}

/** The value a CSS custom property is declared with. */
function cssVariable(css: string, name: string): string {
  const pattern = new RegExp(`(?:^|[{;])\\s*${name}\\s*:\\s*([^;}]+)`, "u")
  const value = pattern.exec(css)?.[1]?.trim()
  if (!value) throw new Error(`the served stylesheet does not declare ${name}`)
  return value
}

/**
 * Resolve a length to pixels: `px`, `rem`, a `var()` token, one edge of a
 * `clamp()` token, or Tailwind's `calc(var(--spacing) * n)` scale.
 */
function lengthPx(
  value: string,
  css: string,
  edge: "min" | "max" = "min"
): number {
  const trimmed = value.trim()
  const variable = /^var\((--[a-z0-9-]+)\)$/iu.exec(trimmed)
  if (variable) return lengthPx(cssVariable(css, variable[1]), css, edge)
  const spacing = /^calc\(var\(--spacing\)\s*\*\s*([0-9.]+)\)$/u.exec(trimmed)
  if (spacing) {
    return Number(spacing[1]) * lengthPx(cssVariable(css, "--spacing"), css)
  }
  const clamp = /^clamp\(([\s\S]+)\)$/u.exec(trimmed)
  if (clamp) {
    const parts = clamp[1].split(",").map((part) => part.trim())
    if (parts.length !== 3) throw new Error(`unexpected clamp(): ${value}`)
    return lengthPx(edge === "max" ? parts[2] : parts[0], css)
  }
  const length = /^(-?[0-9.]+)(rem|px)$/u.exec(trimmed)
  if (!length) throw new Error(`cannot resolve a CSS length: ${value}`)
  return Number(length[1]) * (length[2] === "rem" ? 16 : 1)
}

/**
 * The type role of a served element. The font size must come from the shared
 * `--text-*` scale, and the token must be a `rem`-bounded clamp with a
 * `rem + vw` preferred value (WCAG 1.4.4, audit F6).
 */
function typeRoleOf(
  element: HTMLElement,
  css: string
): { token: string; min: number; max: number } {
  const block = declarationsForClasses(css, classTokens(element))
  const [fontSize] = declarations(block, "font-size")
  if (!fontSize) {
    throw new Error(
      `the served element declares no font size: ${element.toString().slice(0, 120)}`
    )
  }
  const token = /^var\((--text-[a-z-]+)\)$/u.exec(fontSize)
  if (!token) {
    throw new Error(
      `the font size must come from the shared --text-* scale, got ${fontSize}`
    )
  }
  const value = cssVariable(css, token[1])
  const clamp = /^clamp\(([^,]+),\s*([^,]+),\s*([^)]+)\)$/u.exec(value)
  if (!clamp) throw new Error(`${token[1]} is not a clamp(): ${value}`)
  const [, min, preferred, max] = clamp.map((part) => part.trim())
  expect(min, `${token[1]} must bound its minimum in rem`).toMatch(/rem$/)
  expect(max, `${token[1]} must bound its maximum in rem`).toMatch(/rem$/)
  expect(
    preferred,
    `${token[1]} must carry a rem term so zoom and the reader font size scale it`
  ).toMatch(/rem/)
  return {
    token: token[1],
    min: lengthPx(min, css),
    max: lengthPx(max, css),
  }
}

/**
 * The identity block exactly as docs/company/facts-register.md §2.1 publishes
 * it. These strings are the register's `Value to publish` column, character
 * for character — a typo here is a legal defect, so they are asserted whole.
 */
const IDENTITY_VALUES = [
  "SOCIETE HAY 2010",
  "Société à responsabilité limitée (SARL)",
  "15 000 000 MAD",
  "Local N° 21, Hay El Manzeh, Hay Er-Riad, Rabat — Maroc",
  "RC 87305 — Tribunal de commerce de Rabat",
  "001459327000056",
] as const

const IDENTITY_LABELS = [
  "Capital social",
  "Siège social",
  "Registre du commerce",
  "ICE",
] as const

/**
 * Content that must never render on a legal page: an unfilled identity line, a
 * host line on the mentions légales, and the CNDP placeholder family. The
 * decision rules are explicit: blank fields are omitted, not printed (§4.2).
 */
const FORBIDDEN_ON_MENTIONS = [
  /directeur\s+(?:de\s+la\s+)?publication/i,
  /\bhébergeur\b/i,
  /\bhébergement\b/i,
  /\b(?:ovh|hetzner|coolify|scaleway|vps)\b/i,
  /\bRahhal\b|\bEssamlali\b|\bgérant\b|représentant\s+légal/i,
  /\+212|\btéléphone\b|\btél\./i,
  /\[●\]|à confirmer|à compléter|en cours de déclaration/i,
  /\bCNDP\b/i,
  /n°\s*(?:…|\.{3}|\[)/,
  /lorem ipsum|à venir|coming soon/i,
] as const

describe("/mentions-legales — ticket #28", () => {
  it("serves the page as a canonical French document", async () => {
    const page = await fetchPage(MENTIONS_PATH)
    expect(page.status, "the mentions légales must be published at P1").toBe(
      200
    )

    const canonical = assertCanonicalDocument(page)
    expect(canonical.html.getAttribute("lang")).toBe("fr")

    const headings = canonical.main.querySelectorAll("h1")
    expect(headings, "exactly one h1 per legal page").toHaveLength(1)
    expect(textOf(headings[0])).toMatch(/mentions légales/i)
  })

  it("carries the exact identity block from the facts register", async () => {
    const canonical = assertCanonicalDocument(await fetchPage(MENTIONS_PATH))
    const text = mainTextOf(canonical)

    for (const value of IDENTITY_VALUES) {
      expect(
        text,
        `the identity block must publish exactly "${value}"`
      ).toContain(value)
    }

    for (const label of IDENTITY_LABELS) {
      expect(text, `the identity block must label "${label}"`).toContain(label)
    }
  })

  it("publishes no publication director, host line, filing placeholder, phone or legal representative", async () => {
    const canonical = assertCanonicalDocument(await fetchPage(MENTIONS_PATH))
    // body, not only main: a forbidden line must not hide in the footer either
    const text = bodyTextOf(canonical)

    for (const forbidden of FORBIDDEN_ON_MENTIONS) {
      expect(
        text,
        `the mentions légales must not render ${forbidden}`
      ).not.toMatch(forbidden)
    }
  })

  it("labels the publisher section with the site and the editor's mailbox", async () => {
    const page = await fetchPage(MENTIONS_PATH)
    const canonical = assertCanonicalDocument(page)

    const policyLinks = canonical.main.querySelectorAll('a[href^="/"]')
    const hrefs = policyLinks.map((link) => link.getAttribute("href"))
    expect(hrefs, "mentions légales must link the policy").toContain(
      POLICY_PATH
    )

    const mailtos = canonical.main
      .querySelectorAll('a[href^="mailto:"]')
      .map((link) => link.getAttribute("href"))
    expect(
      mailtos,
      "mentions légales must publish the cleared general mailbox"
    ).toContain("mailto:contact@hay2010.ma")
    expect(
      mailtos,
      "mentions légales must publish the law 09-08 rights mailbox"
    ).toContain("mailto:donnees@hay2010.ma")
  })

  it("renders the approved sections in order and shows the last-reviewed date", async () => {
    const canonical = assertCanonicalDocument(await fetchPage(MENTIONS_PATH))
    const headings = headingTexts(canonical)

    const expectedSections = [
      /éditeur du site/i,
      /propriété intellectuelle/i,
      /données personnelles/i,
      /cookies/i,
      /responsabilité/i,
      /droit applicable/i,
      /mise à jour/i,
    ]
    expect(
      headings,
      "the approved mentions légales sections must render, numbered, in order"
    ).toHaveLength(expectedSections.length)
    expectedSections.forEach((pattern, index) => {
      expect(headings[index], `section ${index + 1} heading`).toMatch(pattern)
    })

    const text = bodyTextOf(canonical)
    expect(text).toMatch(/dernière mise à jour\s*:\s*\d{1,2}\s+\S+\s+\d{4}/i)
    expect(text, "the last-reviewed date is the legal review date").toContain(
      "23 décembre 2026"
    )
  })

  it("declares its own canonical metadata", async () => {
    const canonical = assertCanonicalDocument(await fetchPage(MENTIONS_PATH))
    const { title, description } = canonical

    expect(title).toBe("Mentions légales — HAY2010")
    expect(description.length).toBeGreaterThanOrEqual(120)
    expect(description.length).toBeLessThanOrEqual(160)
    expect(description).toContain("SOCIETE HAY 2010")
    expect(
      canonicalHrefOf(canonical),
      "the canonical must be absolute on the apex origin, no trailing slash"
    ).toBe("https://hay2010.ma/mentions-legales")
  })

  it("renders no cookie table, consent banner, form or analytics", async () => {
    const page = await fetchPage(MENTIONS_PATH)
    const canonical = assertCanonicalDocument(page)
    const text = bodyTextOf(canonical)

    // Cookies are a section of the policy, not a second detailed notice here;
    // the mentions légales only summarise and link to it (§4.2).
    for (const cookie of [
      "__cf_bm",
      "cf_clearance",
      "_cfuvid",
      "__Secure-better-auth.session_token",
      "better-auth.last_used_login_method",
    ]) {
      expect(
        text,
        `the cookie table belongs to the policy, not here`
      ).not.toContain(cookie)
    }

    expect(findBannerSignals(page)).toEqual([])
    expect(findAnalyticsSignals(page)).toEqual([])
    expect(findTrackingCookies(page.headers)).toEqual([])
    for (const selector of ["form", "input", "textarea", "select"]) {
      expect(
        canonical.body.querySelectorAll(selector),
        `a legal page carries no <${selector}> anywhere`
      ).toHaveLength(0)
    }
    expect(
      canonical.main.querySelectorAll("button"),
      "the legal copy offers no form control"
    ).toHaveLength(0)
  })
})

/**
 * Placeholders that must never ship on a public legal page: an unfilled CNDP
 * reference, a pending provider country, a publication director, a host line.
 * Publication rules, decision §4.3: empty fields are omitted, not printed.
 */
const FORBIDDEN_ON_POLICY = [
  /\[●\]|à confirmer|à compléter|en cours de déclaration/i,
  /directeur\s+(?:de\s+la\s+)?publication/i,
  /\[Hébergeur|Hébergeur du VPS/i,
  /récépissé n°|autorisation n°|CNDP n°/i,
  /\bF-\d{3}\b|D-\d{3}-\d{4}/,
  /n°\s*(?:…|\.{3}|\[)/,
  /lorem ipsum|à venir|coming soon/i,
] as const

describe("/politique-de-confidentialite — ticket #28", () => {
  it("serves the page as a canonical French document", async () => {
    const page = await fetchPage(POLICY_PATH)
    expect(page.status, "the privacy policy must be published at P1").toBe(200)

    const canonical = assertCanonicalDocument(page)
    expect(canonical.html.getAttribute("lang")).toBe("fr")

    const headings = canonical.main.querySelectorAll("h1")
    expect(headings, "exactly one h1 per legal page").toHaveLength(1)
    expect(textOf(headings[0])).toMatch(/politique de confidentialité/i)
  })

  it("carries the code-owned controller identity block", async () => {
    const canonical = assertCanonicalDocument(await fetchPage(POLICY_PATH))
    const text = mainTextOf(canonical)

    for (const value of IDENTITY_VALUES) {
      expect(
        text,
        `the controller block must publish exactly "${value}"`
      ).toContain(value)
    }

    const mailtos = canonical.main
      .querySelectorAll('a[href^="mailto:"]')
      .map((link) => link.getAttribute("href"))
    expect(
      mailtos,
      "the policy must publish the cleared general mailbox"
    ).toContain("mailto:contact@hay2010.ma")
    expect(
      mailtos,
      "the rights procedure must publish donnees@hay2010.ma"
    ).toContain("mailto:donnees@hay2010.ma")
  })

  it("renders the approved sections in the approved order", async () => {
    const canonical = assertCanonicalDocument(await fetchPage(POLICY_PATH))
    const headings = headingTexts(canonical)

    const expectedSections = [
      /responsable du traitement/i,
      /quelles données, pour quelles finalités et sur quelle base/i,
      /qui reçoit vos données/i,
      /transférées hors du maroc/i,
      /combien de temps conservons-nous/i,
      /quels sont vos droits/i,
      /cookies/i,
      /sécurité/i,
      /modifications/i,
      /contact/i,
    ]
    expect(
      headings,
      "the approved policy sections must render, numbered, in order"
    ).toHaveLength(expectedSections.length)
    expectedSections.forEach((pattern, index) => {
      expect(headings[index], `section ${index + 1} heading`).toMatch(pattern)
    })

    // §2 is the processing register: 2.1 … 2.6, numbered by the renderer.
    const subsections = canonical.main
      .querySelectorAll("h3")
      .map((heading) => textOf(heading))
    expect(subsections.length).toBeGreaterThanOrEqual(7)
    expect(subsections[0]).toMatch(/^2\.1\s+demandes de contact et de devis/i)
    expect(subsections[1]).toMatch(/^2\.2\s+candidatures/i)
    expect(subsections[2]).toMatch(/^2\.3\s+sécurité et journaux serveur/i)
    expect(subsections[3]).toMatch(/^2\.4\s+mesure d’audience/i)
    expect(subsections[4]).toMatch(/^2\.5\s+administration du site/i)
    expect(subsections[5]).toMatch(/^2\.6\s+espace client/i)
    expect(subsections[6]).toMatch(/^2\.7\s+cookies/i)

    expect(bodyTextOf(canonical)).toMatch(
      /dernière mise à jour\s*:\s*\d{1,2}\s+\S+\s+\d{4}/i
    )
  })

  it("carries cookies as a section of this page, with the launch-state table", async () => {
    const page = await fetchPage(POLICY_PATH)
    const canonical = assertCanonicalDocument(page)

    // §4.1: the anchor `/politique-de-confidentialite#cookies` must resolve.
    const cookiesSection = canonical.main.querySelector("#cookies")
    expect(
      cookiesSection,
      "the cookies section must carry its anchor"
    ).not.toBeNull()
    if (!cookiesSection) return

    expect(textOf(cookiesSection)).toMatch(/^7\.\s*cookies/i)

    const cookiesText = textOf(cookiesSection)
    for (const cookie of [
      "__cf_bm",
      "cf_clearance",
      "_cfuvid",
      "__Secure-better-auth.session_token",
      "better-auth.last_used_login_method",
      "__Secure-hay2010-client.session_token",
      "hay2010-client.last_used_login_method",
    ]) {
      expect(
        cookiesText,
        `the launch cookie table must list ${cookie}`
      ).toContain(cookie)
    }

    // The two Espace client cookies (#186): name, issuer, purpose and
    // lifetime are copied from the decision record, not from the code.
    const cookieRows = cookiesSection
      .querySelectorAll("tr")
      .map((row) => row.querySelectorAll("td").map((cell) => textOf(cell)))
      .filter((cells) => cells.length === 4)
    const clientCookies = [
      {
        name: "__Secure-hay2010-client.session_token",
        purpose: /session authentifiée de l’espace client/i,
        hardening: /HttpOnly, Secure, SameSite=Lax/i,
        lifetime: "8 heures",
      },
      {
        name: "hay2010-client.last_used_login_method",
        purpose:
          /mémorise le dernier moyen de connexion du client \(Google, LinkedIn, Facebook ou e-mail\) pour l’afficher sur la page de connexion de l’espace client/i,
        hardening: null,
        lifetime: "30 jours",
      },
    ] as const
    for (const expected of clientCookies) {
      const row = cookieRows.find((cells) => cells[0] === expected.name)
      expect(
        row,
        `the cookie table must have a row for ${expected.name}`
      ).toBeTruthy()
      if (!row) continue
      expect(row[1], `${expected.name} issuer`).toBe("HAY2010 (Better Auth)")
      expect(row[2], `${expected.name} purpose`).toMatch(expected.purpose)
      if (expected.hardening) {
        expect(row[2], `${expected.name} cookie attributes`).toMatch(
          expected.hardening
        )
      }
      expect(row[3], `${expected.name} lifetime`).toBe(expected.lifetime)
    }

    expect(cookiesText).toMatch(/aucun cookie de mesure d’audience/i)
    expect(cookiesText).toMatch(/ne requièrent pas de consentement/i)
    expect(cookiesText).toMatch(/ne bloque pas l’accès/i)

    // The analytics activation paragraph is state 2 of §4.4: not at launch.
    expect(cookiesText).not.toMatch(
      /lorsque cloudflare web analytics est activé/i
    )

    // No separate cookie page: the page tree fixes cookies inside the policy.
    assertNotFoundDocument(await fetchPage("/cookies"))
  })

  it("publishes the Espace client processing: invite-only, read-only, no dossier copy (#186)", async () => {
    const canonical = assertCanonicalDocument(await fetchPage(POLICY_PATH))
    const text = mainTextOf(canonical)

    // The processing subsection sits inside §2 and is anchored by its heading.
    const espace = text.match(
      /2\.6\s+espace client([\s\S]*?)2\.7\s+cookies/i
    )?.[1]
    expect(
      espace,
      "the policy must describe the Espace client processing before Cookies"
    ).toBeTruthy()
    if (!espace) return

    for (const required of [
      /nom, adresse e-mail, organisation client de rattachement/i,
      /mot de passe conservé uniquement sous forme de condensat/i,
      /comptes liés \(jetons d’accès, de rafraîchissement et d’identité fournis par Google, LinkedIn ou Facebook\)/i,
      /sessions actives \(identifiant de session, adresse IP, agent utilisateur et dates d’expiration\)/i,
      /tentatives de connexion/i,
      /sécuriser les sessions et prévenir les accès non autorisés/i,
      /adresse IP et l’agent utilisateur associés à une session servent uniquement à sécuriser la connexion/i,
      /jetons d’accès, de rafraîchissement et d’identité fournis par le fournisseur de connexion sociale sont conservés dans le compte lié par Better Auth/i,
      /l’Espace client ne les utilise pas pour accéder à des services tiers/i,
      /contacts client invités par HAY2010/i,
      /lecture seule les dossiers et documents partagés/i,
      /article 4-b de la loi n° 09-08/i,
      /pendant la durée de l’accès accordé par HAY2010/i,
      /les données du compte et les jetons du compte lié sont conservés pendant la durée de l’accès accordé/i,
      /sessions expirent après 8 heures au maximum/i,
      /supprimées à la déconnexion ou lors de la révocation de l’accès/i,
      /rôles Administrateur et Développeur/i,
      /Odoo reste la source de référence des dossiers et documents partagés/i,
      /le portail ne conserve aucune copie de ces dossiers ou documents/i,
      /aucune inscription publique n’est possible/i,
      /aucune mesure d’audience, aucune publicité et aucun traceur/i,
    ]) {
      expect(
        espace,
        `the Espace client processing must state ${required}`
      ).toMatch(required)
    }

    // No CNDP receipt/authorization number is invented for this new processing.
    expect(espace).not.toMatch(/CNDP|récépissé|autorisation n°/i)
    expect(bodyTextOf(canonical)).not.toMatch(/CNDP n°/i)
  })

  it("publishes the retention periods and the rights procedure", async () => {
    const canonical = assertCanonicalDocument(await fetchPage(POLICY_PATH))
    const text = bodyTextOf(canonical)

    for (const period of [
      "12 mois après le dernier échange",
      "6 mois après la décision",
      "12 mois maximum dans la CVthèque",
      "Journaux serveur et sécurité",
      "Compte d’administration",
      "Durée légale de conservation applicable",
      "Espace client (contact, organisation, comptes liés, sessions)",
      "Durée de l’accès accordé",
      "jetons du compte lié supprimés avec le compte",
    ]) {
      expect(text, `the retention table must state "${period}"`).toContain(
        period
      )
    }

    const mailtos = canonical.main
      .querySelectorAll('a[href^="mailto:"]')
      .map((link) => link.getAttribute("href"))
    expect(mailtos, "rights are exercised at donnees@hay2010.ma").toContain(
      "mailto:donnees@hay2010.ma"
    )

    for (const right of [
      /accès à vos données/i,
      /rectification des données inexactes ou incomplètes, dans un délai de 10 jours/i,
      /effacement et verrouillage/i,
      /opposition, pour des raisons légitimes/i,
      /retrait de votre consentement/i,
    ]) {
      expect(text, `the rights list must state ${right}`).toMatch(right)
    }
    expect(text).toMatch(/10 jours pour les rectifications/i)
    expect(text).toContain("www.cndp.ma")
    expect(text, "analytics is explicitly off at launch").toMatch(
      /mesure d’audience est désactivée à la mise en ligne/i
    )
  })

  it("publishes no placeholder, blank CNDP reference or internal filing code", async () => {
    const canonical = assertCanonicalDocument(await fetchPage(POLICY_PATH))
    const text = bodyTextOf(canonical)

    for (const forbidden of FORBIDDEN_ON_POLICY) {
      expect(text, `the policy must not render ${forbidden}`).not.toMatch(
        forbidden
      )
    }
  })

  it("declares its own canonical metadata, unique across the legal pages", async () => {
    const policy = assertCanonicalDocument(await fetchPage(POLICY_PATH))
    const mentions = assertCanonicalDocument(await fetchPage(MENTIONS_PATH))

    expect(policy.title).toBe("Politique de confidentialité — HAY2010")
    expect(policy.description.length).toBeGreaterThanOrEqual(120)
    expect(policy.description.length).toBeLessThanOrEqual(160)
    expect(policy.description).toContain("SOCIETE HAY 2010")
    expect(canonicalHrefOf(policy)).toBe(
      "https://hay2010.ma/politique-de-confidentialite"
    )

    expect(policy.title, "titles must be unique").not.toBe(mentions.title)
    expect(policy.description, "descriptions must be unique").not.toBe(
      mentions.description
    )
    expect(canonicalHrefOf(policy)).not.toBe(canonicalHrefOf(mentions))
  })

  it("renders no consent banner, form or analytics", async () => {
    const page = await fetchPage(POLICY_PATH)
    const canonical = assertCanonicalDocument(page)

    expect(findBannerSignals(page)).toEqual([])
    expect(findAnalyticsSignals(page)).toEqual([])
    expect(findTrackingCookies(page.headers)).toEqual([])
    for (const selector of ["form", "input", "textarea", "select"]) {
      expect(
        canonical.body.querySelectorAll(selector),
        `the policy carries no <${selector}> anywhere`
      ).toHaveLength(0)
    }
    expect(
      canonical.main.querySelectorAll("button"),
      "the policy offers no form control"
    ).toHaveLength(0)
  })
})

describe("legal pages across the P1 site — ticket #28", () => {
  it("links both legal pages from the footer of every published page", async () => {
    const routes = [
      "/",
      ...scenario.openRoutes.filter((route) => route !== "/"),
    ]

    for (const route of routes) {
      const page = await fetchPage(route)
      expect(page.status, `${route} must be served`).toBe(200)
      const canonical = assertCanonicalDocument(page)
      const footerHrefs = canonical.footer
        .querySelectorAll("a[href]")
        .map((anchor) => anchor.getAttribute("href") ?? "")

      expect(
        footerHrefs,
        `${route} must link the mentions légales from its footer`
      ).toContain(MENTIONS_PATH)
      expect(
        footerHrefs,
        `${route} must link the policy from its footer`
      ).toContain(POLICY_PATH)
    }
  })

  it("keeps the legal links in the 404 document footer", async () => {
    const notFound = await fetchPage(UNKNOWN_ROUTE)
    expect(notFound.status).toBe(404)
    const footer = notFound.document.querySelector("footer")
    expect(footer, "the 404 document keeps the site footer").not.toBeNull()
    if (!footer) return

    const footerHrefs = footer
      .querySelectorAll("a[href]")
      .map((anchor) => anchor.getAttribute("href") ?? "")
    expect(footerHrefs).toContain(MENTIONS_PATH)
    expect(footerHrefs).toContain(POLICY_PATH)
  })

  it("keeps titles, descriptions and canonicals unique across the published site", async () => {
    const home = assertCanonicalDocument(await fetchPage("/"))
    const mentions = assertCanonicalDocument(await fetchPage(MENTIONS_PATH))
    const policy = assertCanonicalDocument(await fetchPage(POLICY_PATH))

    const titles = [home.title, mentions.title, policy.title]
    expect(new Set(titles).size, "titles must be unique").toBe(titles.length)

    const descriptions = [
      home.description,
      mentions.description,
      policy.description,
    ]
    expect(new Set(descriptions).size, "descriptions must be unique").toBe(
      descriptions.length
    )

    for (const canonical of [mentions, policy]) {
      const href = canonicalHrefOf(canonical)
      expect(href, "canonical must be absolute on the apex origin").toMatch(
        /^https:\/\/hay2010\.ma\/[a-z-]+$/
      )
      const count = canonical.head.querySelectorAll(
        'link[rel="canonical"]'
      ).length
      expect(count, "exactly one canonical per legal page").toBe(1)
    }
  })

  it("lists both legal pages in the sitemap exactly once", async () => {
    const sitemap = await fetchPage("/sitemap.xml")
    expect(sitemap.status).toBe(200)
    const locations = [...sitemap.html.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
      (match) => match[1].trim()
    )
    for (const path of [MENTIONS_PATH, POLICY_PATH]) {
      const matches = locations.filter(
        (location) => new URL(location).pathname === path
      )
      expect(matches, `${path} must appear once in the sitemap`).toHaveLength(1)
    }
  })
})

describe("legal pages — interaction and typography (#67)", () => {
  it("shares one electric link style with a 150 ms ease-out response", async () => {
    const mentions = assertCanonicalDocument(await fetchPage(MENTIONS_PATH))
    const policy = assertCanonicalDocument(await fetchPage(POLICY_PATH))

    // One link from each surface the ticket names: an inline body link and the
    // identity block's mailboxes on both pages.
    const policyLink = mentions.main.querySelector(`a[href="${POLICY_PATH}"]`)
    const mentionsMailbox = mentions.main.querySelector('a[href^="mailto:"]')
    const policyMailbox = policy.main.querySelector('a[href^="mailto:"]')
    if (!policyLink || !mentionsMailbox || !policyMailbox) {
      throw new Error("both legal pages must render their electric links")
    }

    const classes = classTokens(policyLink)
    expect(classes.length, "the legal link must be styled").toBeGreaterThan(0)
    expect(
      classTokens(mentionsMailbox),
      "one shared electric-link style across both legal pages"
    ).toEqual(classes)
    expect(classTokens(policyMailbox)).toEqual(classes)

    const css = (await fetchStylesheets(mentions.page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")
    const block = declarationsForClasses(css, classes)

    const namedTransition = declarations(block, "transition-property").find(
      (value) =>
        value.includes("color") && value.includes("text-decoration-color")
    )
    expect(
      namedTransition,
      "the link must transition its colour and its rule, as a named list"
    ).toBeDefined()
    expect(
      namedTransition,
      "a transition must name its properties, never `all`"
    ).not.toMatch(/\ball\b/)

    expect(
      declarations(block, "transition-duration"),
      "the brand 150 ms budget"
    ).toContain(".15s")
    expect(
      declarations(block, "transition-timing-function"),
      "the brand ease-out curve drives it"
    ).toContain("var(--ease-out)")
    expect(
      declarations(block, "-webkit-tap-highlight-color"),
      "a tap on a phone must not flash the browser highlight"
    ).toContain("transparent")

    const hoverRule = rulesForClasses(css, classes).find((rule) =>
      rule.selector
        .split(/(?<!\\),/u)
        .some((selector) => selector.trim().endsWith(":hover"))
    )
    expect(hoverRule, "the underline must answer a fine pointer").toBeDefined()
    expect(
      declarations(hoverRule?.body ?? "", "text-decoration-color"),
      "hover deepens the rule to the full electric accent"
    ).toContain("var(--color-electric)")

    const activeRule = rulesForClasses(css, classes).find((rule) =>
      rule.selector
        .split(/(?<!\\),/u)
        .some((selector) => selector.trim().endsWith(":active"))
    )
    expect(activeRule, "the link must answer a press").toBeDefined()
    const pressed = Number(declarations(activeRule?.body ?? "", "opacity")[0])
    expect(pressed, "press feedback is a tactile opacity").toBeGreaterThan(0)
    expect(pressed).toBeLessThan(1)
  })

  it("keeps the legal tables scrollable, focusable and framed away from the ring", async () => {
    const policy = assertCanonicalDocument(await fetchPage(POLICY_PATH))
    const css = (await fetchStylesheets(policy.page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")

    // The retention table and the cookie table are the two scrollable regions.
    const regions = policy.main.querySelectorAll(
      '[role="region"][tabindex="0"]'
    )
    expect(
      regions,
      "each legal table is a keyboard-reachable scroll region"
    ).toHaveLength(2)

    const table = policy.main.querySelector("table")
    const region = table?.parentNode as HTMLElement | null
    if (!table || !region) throw new Error("the policy must render its tables")

    const caption = table.querySelector("caption")
    expect(region.getAttribute("role")).toBe("region")
    expect(region.getAttribute("tabindex")).toBe("0")
    expect(
      region.getAttribute("aria-label"),
      "the region is named by its caption"
    ).toBe(textOf(caption as HTMLElement))

    const regionBlock = declarationsForClasses(css, classTokens(region))
    expect(
      declarations(regionBlock, "overflow-x"),
      "the table scrolls sideways instead of clipping"
    ).toContain("auto")
    expect(
      declarations(regionBlock, "overflow-x"),
      "a scroll region must not hide its overflow"
    ).not.toContain("hidden")

    // The one ring is 2 px at a 2 px offset (globals.css, audit F1); the
    // region's padding must clear it so the outline frames the table, not the
    // first letters. 8 px is the design value on both axes.
    // `outline: 2px solid` is the brand ring: the minifier drops the explicit
    // `currentColor`, which is the initial outline colour anyway.
    expect(css, "the site focus ring is the brand 2 px ring").toMatch(
      /:focus-visible\{[^}]*outline:\s*2px solid\b/
    )
    expect(css).toMatch(/:focus-visible\{[^}]*outline-offset:\s*2px/)
    const padding = lengthPx(declarations(regionBlock, "padding")[0] ?? "", css)
    expect(
      padding,
      "the focus ring must frame the scroll region, not hug the text"
    ).toBeGreaterThanOrEqual(8)

    const tableBlock = declarationsForClasses(css, classTokens(table))
    expect(
      declarations(tableBlock, "min-width"),
      "the table keeps its minimum width and scroll contract"
    ).toContain("34rem")
    expect(declarations(tableBlock, "width")).toContain("100%")
  })

  it("adopts the fluid shell, the rem-bounded type scale and tabular section numbers", async () => {
    const mentions = assertCanonicalDocument(await fetchPage(MENTIONS_PATH))
    const policy = assertCanonicalDocument(await fetchPage(POLICY_PATH))
    const css = (await fetchStylesheets(mentions.page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")

    for (const canonical of [mentions, policy]) {
      const article = canonical.main.querySelector("article")
      if (!article) throw new Error("the legal copy must sit in one article")

      const shell = declarationsForClasses(css, classTokens(article))
      const maxWidth = declarations(shell, "max-width")[0] ?? ""
      expect(maxWidth, "the shared page width token").toBe(
        "var(--container-page)"
      )
      expect(lengthPx(maxWidth, css), "1060 px page (ADR-0009 §3)").toBe(1060)

      const gutter = declarations(shell, "padding-inline")[0] ?? ""
      expect(
        lengthPx(gutter, css, "min"),
        "20 px gutter at 390 px (§2.4)"
      ).toBe(20)
      expect(
        lengthPx(gutter, css, "max"),
        "36 px gutter at 1440 px (ADR-0009 §1)"
      ).toBe(36)

      const rhythm = declarations(shell, "padding-block")[0] ?? ""
      expect(
        lengthPx(rhythm, css, "min"),
        "48 px section rhythm (ADR-0009 §1)"
      ).toBe(48)
      expect(
        lengthPx(rhythm, css, "max"),
        "80 px section rhythm (ADR-0009 §1)"
      ).toBe(80)

      const h1 = canonical.main.querySelector("h1")
      if (!h1) throw new Error("a legal page carries one h1")
      const title = typeRoleOf(h1, css)
      expect(title.token).toBe("--text-display")
      expect(title.min, "ADR-0009 display floor").toBe(48)
      expect(title.max, "ADR-0009 display ceiling").toBe(64)

      // Body prose: every real paragraph clears the 15 px floor (audit F6) and
      // reads through the shared type tokens. The eyebrow label is short and
      // intentionally uses the small --text-label role.
      for (const paragraph of canonical.main.querySelectorAll("p")) {
        if (textOf(paragraph).length <= 25) continue
        const role = typeRoleOf(paragraph, css)
        expect(
          role.min,
          `body copy must meet the 15 px floor: ${textOf(paragraph).slice(0, 48)}`
        ).toBeGreaterThanOrEqual(15)
      }
    }

    // The policy's tables are body copy too, not a 14 px annexe.
    for (const table of policy.main.querySelectorAll("table")) {
      const role = typeRoleOf(table, css)
      expect(role.token).toBe("--text-copy")
      expect(role.min).toBeGreaterThanOrEqual(15)
      expect(role.max).toBe(16)
    }

    // Section numbers are derived in code; tabular figures keep them aligned
    // with the heading text instead of shifting with the numeral width.
    for (const canonical of [mentions, policy]) {
      const numbered = canonical.main
        .querySelectorAll("h2, h3")
        .filter((heading) => /^\d+\./u.test(textOf(heading)))
      expect(
        numbered.length,
        "the renderer numbers sections in code"
      ).toBeGreaterThan(0)
      for (const heading of numbered) {
        const declarations = elementDeclarations(css, heading)
        const numeric = declarations.get("font-variant-numeric")
        expect(
          numeric,
          `numbered headings declare a numeric variant: ${textOf(heading)}`
        ).toBeDefined()
        expect(
          resolveCssVars(css, numeric ?? "", declarations),
          `numbered headings keep their figures on one grid: ${textOf(heading)}`
        ).toContain("tabular-nums")
      }
    }
  })
})

/**
 * The trame header band on both legal pages — ticket #161 (trame §4,
 * ADR-0007, #156). The band adds the grammar only: the approved title is the
 * claim, the existing review date is the proof line, "Informations légales"
 * the eyebrow. The numbered prose underneath, the identity block, the law
 * 09-08 copy and the focusable table region are untouched; no call to action
 * is invented.
 */
describe("legal pages — trame header band (#161)", () => {
  const pages = [
    { path: MENTIONS_PATH, title: "Mentions légales", sectionCount: 7 },
    {
      path: POLICY_PATH,
      title: "Politique de confidentialité",
      sectionCount: 10,
    },
  ] as const

  it("opens both legal pages with one SectionBand and no invented action", async () => {
    for (const page of pages) {
      const canonical = assertCanonicalDocument(await fetchPage(page.path))
      const band = assertSingleSectionBand(canonical.main)
      assertBandOpensMain(canonical.main, band)

      expect(textOf(band.eyebrow)).toBe("Informations légales")
      expect(textOf(band.claim)).toBe(page.title)
      expect(
        band.proof,
        "the existing review date is the one proof line"
      ).not.toBeNull()
      expect(textOf(band.proof as HTMLElement)).toMatch(
        /^Dernière mise à jour\s*:\s*23 décembre 2026$/
      )
      expect(band.action, "a legal page carries no call to action").toBeNull()
      // (The approved mentions copy repeats the date in its last section;
      // this band line is the same approved string, not new wording.)
    }
  })

  it("keeps the numbered sections and the focusable table region after the band", async () => {
    for (const page of pages) {
      const canonical = assertCanonicalDocument(await fetchPage(page.path))
      const css = (await fetchStylesheets(canonical.page))
        .map((stylesheet) => stylesheet.text)
        .join("\n")

      const headings = canonical.main.querySelectorAll("h2").map(textOf)
      expect(
        headings,
        "the approved sections stay after the band"
      ).toHaveLength(page.sectionCount)
      headings.forEach((heading, index) => {
        expect(
          heading,
          `section ${index + 1} keeps its derived number`
        ).toMatch(new RegExp(`^${index + 1}\\.\\s`))
      })

      // #156: the legal prose column keeps the 52–62 ch trame copy measure.
      const column = canonical.main.querySelector("article > div")
      if (!column) throw new Error("the legal copy sits in one column")
      const columnBlock = declarationsForClasses(css, classTokens(column))
      expect(
        declarations(columnBlock, "max-width")[0],
        "the legal prose stays within the trame copy measure"
      ).toBe("62ch")

      // #156: the legal pages stay prose only — no tile and no spec list.
      expect(
        canonical.main.querySelectorAll(
          '[data-slot="feature-card"], [data-slot="card-carousel"], [data-slot="tile"], [data-slot="tile-grid"], [data-slot="spec-list"]'
        )
      ).toHaveLength(0)

      // The policy's tables keep the named, keyboard-reachable scroll region
      // the decision requires (WCAG 2.1.1, axe `scrollable-region-focusable`).
      if (page.path === POLICY_PATH) {
        const regions = canonical.main.querySelectorAll(
          '[role="region"][tabindex="0"]'
        )
        expect(
          regions.length,
          "the cookie table keeps its focusable scroll region"
        ).toBeGreaterThan(0)
        for (const region of regions) {
          expect(region.getAttribute("aria-label")).toBeTruthy()
          expect(region.querySelector("table")).not.toBeNull()
        }
      }
    }
  })
})
