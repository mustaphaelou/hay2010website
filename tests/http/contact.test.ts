import { describe, expect, it } from "vitest"
import type { HTMLElement } from "node-html-parser"

import {
  assertBandOpensMain,
  assertCanonicalDocument,
  assertSingleSectionBand,
  visibleTextOf,
  elementDeclarations,
  fetchPage,
  fetchStylesheets,
  findAnalyticsSignals,
  findConsentBanners,
  findTrackingCookies,
  getSetCookies,
  isFrench,
  mediaBlockBodies,
  resolveCssVars,
  textOf,
  type CanonicalDocument,
} from "./helpers"
import { scenario } from "./scenarios"
import { internalLinksIn } from "./surfaces"

/**
 * The Contact page over HTTP — ticket #26 acceptance.
 *
 * The page is verified the way a visitor, a screen reader and a crawler see it:
 * the served production document only. The suite is scenario-agnostic because
 * /contact is a P1 rubrique that stays published in every fixture state; the
 * gated-channel assertions are what will fail if a phone, hours, map or social
 * link leaks in before the facts register clears it.
 *
 * Decision sources:
 * - docs/spec/p1-website-build.md "Static rubriques" (Contact);
 * - docs/forms/contact-careers-forms.md §2.3–2.4, §3.1, §3.14;
 * - docs/company/facts-register.md §2.1/§2.3 (only contact@, address, no phone,
 *   no map, no social, no recruitment mailbox at P1);
 * - docs/legal/analytics-consent-legal-pages.md §4.5/§6 (the short notice and
 *   the no-CNDP-number rule).
 */

/** The cleared public mailbox (facts register §2.3). */
const PUBLIC_MAILBOX = "contact@hay2010.ma"
const PUBLIC_MAILTO = `mailto:${PUBLIC_MAILBOX}`

/** The cleared registered address, register wording (facts register §2.1). */
const REGISTERED_ADDRESS =
  "Local N° 21, Hay El Manzeh, Hay Er-Riad, Rabat — Maroc"

/** The contact page's approved metadata (docs/seo/seo-metadata.md §3.3). */
const CONTACT_TITLE = "Contact à Rabat — HAY2010"
const CONTACT_DESCRIPTION =
  "Contactez HAY2010 à Rabat : électricité, éclairage, énergies renouvelables, froid & climatisation et maintenance. Écrivez-nous par e-mail."

/** H2 section headings, in served order (generic content-blocks check). */
const SECTION_HEADINGS = [
  "Écrivez-nous",
  "Ce que votre e-mail doit contenir",
  "Ce qui se passe ensuite",
  "Siège social",
  "Données personnelles",
]

const GATED_CHANNEL_LINK =
  /(?:linkedin\.com|facebook\.com|instagram\.com|twitter\.com|x\.com|youtube\.com|tiktok\.com|wa\.me|google\.[a-z.]+\/maps|maps\.google|bing\.com\/maps|waze\.com|mapbox\.com|openfreemap\.org)/i

const AUTHORISED_MAP_LINKS = new Set([
  "https://www.openstreetmap.org/copyright",
  "https://www.openstreetmap.org/directions?to=33.9729412%2C-6.8954046#map=16/33.9729412/-6.8954046",
])

/** Match an OpenStreetMap link by parsed hostname, never by substring. */
function isOpenStreetMapHref(href: string): boolean {
  try {
    const url = new URL(href)
    return (
      url.protocol === "https:" &&
      (url.hostname === "openstreetmap.org" ||
        url.hostname === "www.openstreetmap.org")
    )
  } catch {
    return false
  }
}

/** Fetch /contact and assert the shared shell; returns the observable parts. */
async function fetchContact(): Promise<CanonicalDocument> {
  const page = await fetchPage("/contact")
  expect(page.status, "/contact is a published P1 rubrique").toBe(200)
  expect(page.headers.get("content-type") ?? "").toMatch(/text\/html/)
  return assertCanonicalDocument(page)
}

/** Anchors matching a predicate inside the page's main landmark. */
function mainAnchors(
  canonical: CanonicalDocument,
  predicate: (href: string) => boolean
): HTMLElement[] {
  return canonical.main
    .querySelectorAll("a[href]")
    .filter((anchor) => predicate(anchor.getAttribute("href") ?? ""))
}

function expectLedeText(main: HTMLElement, expected: string) {
  expect(textOf(main), `the contact page must state: ${expected}`).toContain(
    expected
  )
}

describe(`contact page: email-first (${scenario.name})`, () => {
  it("serves the gate-guarded page as one canonical French document", async () => {
    const canonical = await fetchContact()

    expect(canonical.html.getAttribute("lang")).toBe("fr")
    expect(
      isFrench(canonical.title),
      `title is not French: ${canonical.title}`
    ).toBe(true)

    const headings = canonical.main.querySelectorAll("h1")
    expect(headings, "the contact page must carry exactly one h1").toHaveLength(
      1
    )
    expect(textOf(headings[0])).toBe("Contact")
  })

  it("makes the cleared mailbox the primary action, as a working mailto", async () => {
    const canonical = await fetchContact()

    const mailtos = mainAnchors(canonical, (href) => href.startsWith("mailto:"))
    expect(
      mailtos.length,
      "the email action must be in the page content, not only in the footer"
    ).toBe(1)
    expect(mailtos[0].getAttribute("href")).toBe(PUBLIC_MAILTO)
    expect(textOf(mailtos[0])).toBe(PUBLIC_MAILBOX)

    // A mailto is "working" when it is the bare cleared mailbox: no subject,
    // body or recipient list that could change the destination silently.
    const href = mailtos[0].getAttribute("href") ?? ""
    expect(href.split("?")).toHaveLength(1)
    expect(href.slice("mailto:".length)).toBe(PUBLIC_MAILBOX)
  })

  it("never links a gated or private mailbox from the page", async () => {
    const canonical = await fetchContact()
    const hrefs = mainAnchors(canonical, (href) =>
      href.startsWith("mailto:")
    ).map((anchor) => anchor.getAttribute("href") ?? "")

    for (const href of hrefs) {
      expect(href, "only the cleared public mailbox may be linked").toBe(
        PUBLIC_MAILTO
      )
    }

    // Private fallback, rights mailbox and careers mailbox are not contact
    // channels on this page (facts register §2.3, §3).
    const text = textOf(canonical.body)
    expect(text).not.toMatch(/ste\.hay2010@gmail\.com/i)
    expect(text).not.toMatch(/recrutement@/i)
  })

  it("renders the cleared registered address as postal text", async () => {
    const canonical = await fetchContact()
    const text = textOf(canonical.main)

    expect(text).toContain("Siège social")
    expect(text, "the registered address must render verbatim").toContain(
      REGISTERED_ADDRESS
    )
    expect(
      canonical.main.querySelectorAll("address"),
      "the address must be marked up as postal text"
    ).toHaveLength(1)
  })

  it("renders no gated contact channel at P1", async () => {
    const canonical = await fetchContact()
    const text = textOf(canonical.main)
    const hrefs = mainAnchors(canonical, () => true).map(
      (anchor) => anchor.getAttribute("href") ?? ""
    )

    // Phone number (facts register §2.3: gated). The guidance may invite the
    // visitor to give a phone number in their e-mail; no number is published.
    expect(hrefs.filter((href) => href.startsWith("tel:"))).toEqual([])
    expect(text).not.toMatch(/\+212|\(\s*0\d|\btél\.|\b0[5-7]\d{8}\b/i)

    // Opening hours (gated): no hours claim may render.
    expect(text).not.toMatch(/horaires?|ouvert\s+(?:du|le|de)/i)

    // First-party Carte de présence (ADR-0014, #227): zero third-party iframes
    // or embeds, only the two declared outbound OpenStreetMap links.
    expect(canonical.main.querySelectorAll("iframe")).toHaveLength(0)
    expect(hrefs.filter((href) => GATED_CHANNEL_LINK.test(href))).toEqual([])
    const osmHrefs = hrefs.filter(isOpenStreetMapHref)
    expect(osmHrefs.length).toBeGreaterThanOrEqual(2)
    for (const href of osmHrefs) {
      expect(AUTHORISED_MAP_LINKS.has(href), `undeclared OSM link: ${href}`).toBe(
        true
      )
    }
    expect(
      canonical.main.querySelector('[data-slot="presence-map"]'),
      "the authorised first-party Carte de présence renders on /contact"
    ).not.toBeNull()
    expect(text).toContain("© OpenStreetMap")
    expect(text).toContain("Liste des implantations")
    expect(text).not.toMatch(/plan d’accès|carte interactive|nous trouver/i)
    for (const anchor of mainAnchors(canonical, (href) =>
      AUTHORISED_MAP_LINKS.has(href)
    )) {
      expect(anchor.getAttribute("target")).toBe("_blank")
      expect(anchor.getAttribute("rel")).toBe("noopener noreferrer")
    }

    // Social profiles (gated: no official account confirmed).
    expect(text).not.toMatch(
      /linkedin|facebook|instagram|twitter|youtube|tiktok/i
    )
    expect(
      hrefs.filter((href) => /social|profile|share/i.test(href)),
      "no social or share link may render"
    ).toEqual([])
  })

  it("renders no form element and stores nothing in the browser", async () => {
    const canonical = await fetchContact()
    const page = canonical.page

    for (const selector of ["form", "input", "textarea", "select"]) {
      expect(
        page.document.querySelectorAll(selector),
        `the email-first page must render no <${selector}>`
      ).toHaveLength(0)
    }
    expect(
      page.document.querySelectorAll('button[type="submit"]'),
      "no submit button may render"
    ).toHaveLength(0)

    // No client-side store is wired from this document (no form state to keep).
    expect(page.html).not.toMatch(
      /\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b/i
    )
  })

  it("loads no analytics, sets no tracking cookie and shows no consent banner", async () => {
    const canonical = await fetchContact()
    const page = canonical.page

    expect(findAnalyticsSignals(page)).toEqual([])
    expect(findConsentBanners(page)).toEqual([])
    expect(findTrackingCookies(page.headers)).toEqual([])
    // A plain server-rendered page must not need any cookie at all.
    expect(getSetCookies(page.headers)).toEqual([])
  })

  it("links the privacy policy and carries the short data notice", async () => {
    const canonical = await fetchContact()
    const text = textOf(canonical.main)

    const privacyLinks = mainAnchors(
      canonical,
      (href) => href === "/politique-de-confidentialite"
    )
    expect(
      privacyLinks,
      "the privacy policy must be linked from the page"
    ).toHaveLength(1)
    expect(textOf(privacyLinks[0])).toContain("Politique de confidentialité")

    // The approved short contact notice (legal decision §4.5), minus the CNDP
    // sentence: no receipt exists, so no declaration may be claimed.
    expect(text).toContain("Vos données sont traitées par SOCIETE HAY 2010")
    expect(text).toContain("conservées 12 mois après le dernier échange")
    expect(text).toContain("donnees@hay2010.ma")
    expect(text).not.toMatch(/CNDP/i)
    expect(text).not.toMatch(/n°\s*…|\[●\]/)
  })

  it("states plainly what is and is not collected", async () => {
    const canonical = await fetchContact()
    const text = textOf(canonical.main)

    // What is not collected: the site has no form, no message store and no
    // audience measurement. This is the honesty criterion of the ticket.
    expect(text).toMatch(/ne comporte pas de formulaire/i)
    expect(text).toMatch(/aucun cookie de suivi/i)
    expect(text).toMatch(/n’est pas (?:enregistré|stocké) par le site/i)

    // What is collected: the email correspondence itself, with the reason.
    expect(text).toMatch(/pour répondre à votre demande/i)
  })

  it("explains what to include in an email and what happens next", async () => {
    const canonical = await fetchContact()
    const text = textOf(canonical.main)

    // A genuine contact page helps a visitor write a useful first email.
    for (const expected of [
      "Ce que votre e-mail doit contenir",
      "Nom et prénom",
      "société ou organisme",
      "fonction",
      "adresse e-mail",
      "numéro de téléphone",
      "Objet de la demande",
      "domaine d’activité concerné",
      "Localisation du projet",
      "description du besoin",
      "cahier des charges, plans ou document technique",
      "Ce qui se passe ensuite",
      "Nous vous répondons par e-mail",
    ]) {
      expectLedeText(canonical.main, expected)
    }

    // "What happens next" is an ordered sequence, not a bullet salad.
    const orderedLists = canonical.main.querySelectorAll("ol")
    expect(
      orderedLists.length,
      "the next-steps block must render as an ordered list"
    ).toBeGreaterThan(0)
    expect(text).not.toMatch(/formulaire bientôt|en construction|à venir/i)
  })

  it("renders the content blocks in the designed order", async () => {
    const canonical = await fetchContact()
    const headings = canonical.main
      .querySelectorAll("h2")
      .map((heading) => textOf(heading))

    expect(headings).toEqual(SECTION_HEADINGS)
  })

  it("keeps every gated claim out of the page", async () => {
    const canonical = await fetchContact()
    // Visible copy only: the JSON-LD graph legitimately carries the cleared
    // RC/ICE identifiers and the Organization entity (SEO §5.2).
    const text = visibleTextOf(canonical.body)

    // Facts register §2.2/§3: these may never render while their gates are
    // closed, and none of them belongs on a contact page.
    expect(text).not.toMatch(
      /agrément|ONEE|\bISO\b|certifié|entreprise agréée|leader|n°\s*1|meilleur/i
    )
    expect(text).not.toMatch(
      /depuis\s+(?:2004|2011)|créée en\s+2004|plus de 20 ans/i
    )
    expect(text).not.toMatch(/\bRC\s*\d+|\bICE\b|capital social/i)

    // No invented response time, quote or intervention promise.
    expect(text).not.toMatch(
      /(?:sous|dans|en)\s+(?:\d+|deux|trois|quarante-huit)\s*(?:heures?|h\b|jours?\s+ouvrés?)/i
    )
    expect(text).not.toMatch(/délai de réponse|réponse garantie|devis gratuit/i)

    // No client name, logo or testimonial surface.
    expect(text).not.toMatch(/témoignage|client\s*:|nos clients/i)
  })

  it("exposes unique, honest metadata for the route", async () => {
    const canonical = await fetchContact()
    const page = canonical.page

    expect(canonical.title).toBe(CONTACT_TITLE)
    expect(canonical.description).toBe(CONTACT_DESCRIPTION)
    expect(canonical.description.length).toBeGreaterThanOrEqual(120)
    expect(canonical.description.length).toBeLessThanOrEqual(170)
    expect(page.document.querySelectorAll("title")).toHaveLength(1)
    expect(canonical.title).not.toMatch(/HAY2010 — HAY2010|— —/)

    // Unique against the layout default and the other pages actually built in
    // this scenario (a scenario may close one of them, e.g. p1-gates-closed).
    const comparableRoutes = [
      "/",
      ...scenario.openRoutes.filter(
        (route) => route !== "/" && route !== "/contact"
      ),
    ].slice(0, 3)
    for (const route of comparableRoutes) {
      const other = await fetchPage(route)
      expect(other.status, `${route} must be served`).toBe(200)
      const otherTitle =
        other.document.querySelector("title")?.text.trim() ?? ""
      const otherDescription =
        other.document
          .querySelector('meta[name="description"]')
          ?.getAttribute("content")
          ?.trim() ?? ""
      expect(otherTitle, `title must be unique (${route})`).not.toBe(
        canonical.title
      )
      expect(
        otherDescription,
        `description must be unique (${route})`
      ).not.toBe(canonical.description)
    }
  })

  it("links no gated route from the page", async () => {
    const canonical = await fetchContact()
    const hrefs = internalLinksIn(canonical.main).map((link) => link.href)
    const gated = new Set(scenario.gatedRoutes)

    expect(hrefs.filter((href) => gated.has(href))).toEqual([])
  })
})

/** The compiled CSS the Contact page ships, as one document. */
async function contactCss(): Promise<string> {
  const page = await fetchPage("/contact")
  return (await fetchStylesheets(page))
    .map((stylesheet) => stylesheet.text)
    .join("\n")
}

/** Visible text of one label layer inside the copy button. */
function copyLayerText(button: HTMLElement, layer: "idle" | "copied"): string {
  const element = button.querySelector(`[data-copy-layer="${layer}"]`)
  expect(element, `the ${layer} copy label layer must render`).not.toBeNull()
  return element ? textOf(element) : ""
}

/**
 * Contact interaction polish and fluid tokens — ticket #65 acceptance.
 *
 * The copy-address state machine itself is verified in the browser audit; over
 * HTTP we assert what the served production document and its compiled
 * stylesheet promise: the primary action is still a bare `mailto:` anchor on
 * the shared Button primitive, the secondary copy control is a non-submit
 * button with a polite live region, the crossfade is blur/opacity only under
 * `prefers-reduced-motion: no-preference`, and every band reads the shared
 * layout/type tokens instead of per-page clamps.
 */
describe(`contact page: copy-address micro-interaction (${scenario.name})`, () => {
  it("renders the primary mailbox action as a bare mailto through the shared Button", async () => {
    const canonical = await fetchContact()
    const mailtos = mainAnchors(canonical, (href) => href.startsWith("mailto:"))
    expect(mailtos, "exactly one mailbox action must render").toHaveLength(1)

    const action = mailtos[0]
    expect(
      action.tagName,
      "the mailbox action must stay an anchor, never a form control"
    ).toBe("A")
    expect(action.getAttribute("href")).toBe(PUBLIC_MAILTO)
    expect(textOf(action), "the visible text must be the mailbox alone").toBe(
      PUBLIC_MAILBOX
    )
    // Bare and native: no tracking, no script interception, no new tab.
    expect(
      action.getAttribute("target"),
      "never open a new tab"
    ).toBeUndefined()
    expect(
      action.getAttribute("onclick"),
      "never intercept the mailto with a script"
    ).toBeUndefined()
    expect(action.getAttribute("rel")).toBeUndefined()

    // The site's one Button primitive, rendered as an anchor. Its 44 px
    // height, named 150 ms ease-out transition and press scale come from
    // components/ui/button.tsx; the rendered target is measured by the browser
    // audit, so this suite keeps only the primitive's semantic hook.
    expect(action.getAttribute("data-slot")).toBe("button")
    // ADR-0009 §4: the contact band is the primary variant in its inverse
    // tone — electric blue with a white label.
    expect(action.getAttribute("data-variant")).toBe("primary")
    expect(action.getAttribute("data-tone")).toBe("inverse")
  })

  it("offers a non-submit copy button beside it with a polite live region", async () => {
    const canonical = await fetchContact()
    const emailBand = canonical.main.querySelector(
      'section[aria-labelledby="contact-email-title"]'
    )
    expect(emailBand, "the email band must render").not.toBeNull()
    const buttons = emailBand?.querySelectorAll("button") ?? []
    expect(
      buttons,
      "the copy action is the email band's only button"
    ).toHaveLength(1)

    const button = buttons[0]
    expect(button.getAttribute("type"), "never a submit button").toBe("button")
    expect(button.getAttribute("data-slot")).toBe("button")
    // ADR-0009 §4: the ink band's high-contrast white button is the secondary
    // variant in its inverse tone.
    expect(
      button.getAttribute("data-variant"),
      "the ink band needs the secondary inverse treatment"
    ).toBe("secondary")
    expect(
      button.getAttribute("data-tone"),
      "the ink band needs the inverse tone"
    ).toBe("inverse")
    expect(button.getAttribute("data-copy-state")).toBe("idle")

    // The accessible name is stable and says both the action and the mailbox;
    // it must never flip to the confirmation copy, which would make the button
    // announce success a second time, alongside the polite status region.
    const accessibleName = button.getAttribute("aria-label") ?? ""
    expect(accessibleName, "the copy button names its action").toContain(
      "Copier l’adresse"
    )
    expect(
      accessibleName,
      "the copy button names the mailbox it copies"
    ).toContain(PUBLIC_MAILBOX)
    expect(
      accessibleName,
      "the confirmation must live in the status region, not the button name"
    ).not.toContain("Adresse copiée")

    // Both labels are pre-rendered so the confirmation can crossfade in place;
    // only the idle layer is visible at rest, and the copied layer carries the
    // exact confirmation copy.
    expect(copyLayerText(button, "idle")).toBe("Copier l’adresse")
    expect(copyLayerText(button, "copied")).toBe("Adresse copiée")

    const statuses = emailBand?.querySelectorAll("[aria-live]") ?? []
    expect(
      statuses,
      "one live region in the email band must announce the copy state"
    ).toHaveLength(1)
    expect(statuses[0].getAttribute("aria-live")).toBe("polite")
    expect(statuses[0].getAttribute("role")).toBe("status")
    expect(statuses[0].getAttribute("aria-atomic")).toBe("true")
    expect(statuses[0].getAttribute("data-copy-status")).toBe("true")
    expect(
      textOf(statuses[0]),
      "the live region starts silent and only speaks after a copy"
    ).toBe("")
  })

  it("keeps the copy action form-free, storage-free and cookie-free", async () => {
    const page = await fetchPage("/contact")

    for (const selector of ["form", "input", "textarea", "select"]) {
      expect(
        page.document.querySelectorAll(selector),
        `the copy action must not introduce a <${selector}>`
      ).toHaveLength(0)
    }
    expect(
      page.document.querySelectorAll('button[type="submit"]'),
      "no submit button may render"
    ).toHaveLength(0)

    // Clipboard state is ephemeral React state: nothing is persisted and no
    // cookie is written by the page or by the copy interaction.
    expect(page.html).not.toMatch(
      /\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b|document\.cookie/i
    )
  })

  it("compiles a 2 px blur crossfade that is motion-safe and reduced-motion safe", async () => {
    const css = await contactCss()

    expect(css, "no transition may name `all`").not.toMatch(
      /transition-property:\s*all\b/i
    )

    // The crossfade moves opacity and a 2 px blur, at 200 ms on the brand
    // ease-out curve, and only for visitors who accept motion.
    const motionSafe = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*no-preference\)/
    ).join("\n")
    expect(
      motionSafe,
      "the copy labels must crossfade opacity and filter on the brand curve"
    ).toMatch(
      /\[data-copy-button\][^{]*\[data-copy-layer\][^{]*\{[^}]*transition:[^}]*opacity[^}]*filter[^}]*var\(--ease-out\)/
    )
    expect(motionSafe, "the crossfade must run at 200 ms").toMatch(
      /\[data-copy-button\][^{]*\[data-copy-layer\][^{]*\{[^}]*transition:[^}]*\.2s/
    )
    expect(motionSafe, "the hidden label must blur 2 px").toMatch(
      /\[data-copy-button\][^{]*\[data-copy-layer\][^{]*\{[^}]*filter:\s*blur\(2px\)/
    )

    // Reduced motion keeps a clean text/opacity change: no blur, no transform.
    const reduced = mediaBlockBodies(
      css,
      /\(prefers-reduced-motion:\s*reduce\)/
    ).join("\n")
    expect(
      reduced,
      "reduced motion must switch the copy blur off explicitly"
    ).toMatch(
      /\[data-copy-button\][^{]*\[data-copy-layer\][^{]*\{[^}]*filter:\s*none/
    )
    expect(
      /\[data-copy-button\][^{]*\[data-copy-layer\][^{]*\{[^}]*transform:/.test(
        reduced
      ),
      "the copy confirmation must not transform under reduced motion"
    ).toBe(false)
  })
})

describe(`contact page: fluid layout and typography (${scenario.name})`, () => {
  it("adopts the shared page width, gutters, rhythm and type scale", async () => {
    const canonical = await fetchContact()
    const css = await contactCss()
    const markup = canonical.main.outerHTML

    // No per-page fluid maths survives: one token per role, in one place.
    expect(markup, "Contact must not carry its own vw clamps").not.toMatch(
      /\[clamp\(/
    )

    // The type scale and the layout rhythm are compiled contracts: the 15 px
    // body floor and one token per role. (The rendered sizes themselves are
    // measured by the browser audit, so this suite does not read class names.)
    expect(css, "the type scale must keep a 15 px body floor").toMatch(
      /--text-copy:\s*clamp\(0?\.9375rem/
    )
    expect(css, "the page width must be a token").toMatch(
      /\.max-w-page\s*\{[^}]*max-width:\s*var\(--container-page\)/
    )
    expect(css, "the gutter must be a token").toMatch(
      /\.px-gutter\s*\{[^}]*padding-inline:\s*var\(--spacing-gutter\)/
    )
    expect(css, "the section rhythm must be a token").toMatch(
      /\.py-section\s*\{[^}]*padding-block:\s*var\(--spacing-section\)/
    )
  })

  it("renders the ordered next steps with tabular numerals", async () => {
    const canonical = await fetchContact()
    const css = await contactCss()
    const numerals = canonical.main.querySelectorAll("[data-step-number]")

    expect(
      numerals.length,
      "the next-steps block must expose its step numerals"
    ).toBeGreaterThan(0)
    for (const numeral of numerals) {
      expect(textOf(numeral), "step indices stay two-digit").toMatch(/^\d{2}$/)
      const declarations = elementDeclarations(css, numeral)
      const declared = declarations.get("font-variant-numeric")
      expect(
        declared,
        "step numerals must declare a numeric variant"
      ).toBeDefined()
      expect(
        resolveCssVars(css, declared ?? "", declarations),
        "step numerals must not shift when their digits change"
      ).toContain("tabular-nums")
    }
  })

  it("keeps `pretty` wrapping on the e-mail heading", async () => {
    const canonical = await fetchContact()
    const css = await contactCss()
    const heading = canonical.main
      .querySelectorAll("h2")
      .find((element) => textOf(element).includes("e-mail"))

    expect(heading, "the e-mail guidance heading must render").toBeDefined()
    // `text-balance` would break "e-mail" at its hyphen; the page keeps the
    // global `pretty` wrapping for headings that contain a French compound.
    // The assertion reads the compiled declaration, not the utility name.
    expect(
      elementDeclarations(css, heading as HTMLElement).get("text-wrap"),
      "the e-mail heading must not opt into balanced wrapping"
    ).not.toBe("balance")

    expect(css, "the document must keep wrapping prose as pretty").toMatch(
      /text-wrap:\s*pretty/
    )
  })
})

/**
 * The trame header band — ticket #161 (trame §4, ADR-0007, #156).
 *
 * Contact opens with the shared one-band grammar — eyebrow, one claim, one
 * proof line, at most one CTA — then the content it already had: the email
 * band (its only call to action), the guidance, the next steps, the cleared
 * contact details as a spec list and the law 09-08 notice. No tile, no new
 * module and no new claim.
 */
describe(`contact page: trame header band (${scenario.name})`, () => {
  it("opens with the shared SectionBand and then the existing contact content", async () => {
    const canonical = await fetchContact()
    const band = assertSingleSectionBand(canonical.main)
    assertBandOpensMain(canonical.main, band)

    // Every string is existing approved copy: the brand eyebrow, page.title as
    // the claim, the intro lede as the one proof line.
    expect(textOf(band.eyebrow)).toBe("HAY2010")
    expect(textOf(band.claim)).toBe("Contact")
    expect(band.proof, "the band carries a proof line").not.toBeNull()
    expect(textOf(band.proof as HTMLElement)).toContain(
      "Vous avez un projet ou souhaitez obtenir des informations sur nos prestations ?"
    )
    // The email band below is Contact's call to action; the header band adds
    // no second control (trame §4: at most one CTA).
    expect(band.action).toBeNull()

    // The remaining intro paragraph stays after the band: the intro is not
    // moved into the band and no content is dropped.
    expect(textOf(canonical.main)).toContain(
      "Le site ne comporte pas de formulaire"
    )

    // #156: no tile and no invented module on a utility page.
    expect(
      canonical.main.querySelectorAll(
        '[data-slot="feature-card"], [data-slot="card-carousel"], [data-slot="tile"], [data-slot="tile-grid"], [data-slot="info-card-group"]'
      ),
      "contact gains no tile or card module"
    ).toHaveLength(0)
  })

  it("serves the band through the shared type tokens and claim cap", async () => {
    const canonical = await fetchContact()
    const css = await contactCss()
    const band = assertSingleSectionBand(canonical.main)

    const eyebrow = elementDeclarations(css, band.eyebrow)
    expect(eyebrow.get("font-size"), "the eyebrow keeps the label token").toBe(
      "var(--text-label)"
    )
    expect(
      eyebrow.get("text-transform"),
      "ADR-0009 §2: the label is sentence case"
    ).toBeUndefined()

    const claim = elementDeclarations(css, band.claim)
    expect(
      claim.get("font-size"),
      "the page h1 uses the shared display token (ADR-0009 §2)"
    ).toBe("var(--text-display)")
    expect(
      claim.get("-webkit-line-clamp"),
      "the claim holds the trame §4 two-line cap at 1440 px"
    ).toBe("2")

    expect(band.proof).not.toBeNull()
    if (band.proof) {
      expect(
        elementDeclarations(css, band.proof).get("font-size"),
        "the proof line uses the shared lead token"
      ).toBe("var(--text-lead)")
    }
  })

  it("renders the address and cleared contact details as the shared spec list", async () => {
    const canonical = await fetchContact()

    const addressSection = canonical.main
      .querySelectorAll("section")
      .find(
        (section) =>
          section.querySelector("h2") !== null &&
          textOf(section.querySelector("h2") as HTMLElement) === "Siège social"
      )
    expect(
      addressSection,
      "the address keeps its own labelled section"
    ).toBeDefined()

    const specList = addressSection?.querySelector('[data-slot="spec-list"]')
    expect(
      specList,
      "the address and contact details use the shared specs Bloc (#156)"
    ).not.toBeNull()
    expect(specList?.tagName, "a spec list is a definition list").toBe("DL")

    const items = specList?.querySelectorAll('[data-slot="spec-item"]') ?? []
    expect(items, "one row per cleared contact detail").toHaveLength(3)
    expect(
      items.map((item) => textOf(item.querySelector("dt") as HTMLElement))
    ).toEqual(["Adresse", "Base", "Courriel"])
    expect(
      items.map((item) => textOf(item.querySelector("dd") as HTMLElement))
    ).toEqual([REGISTERED_ADDRESS, "Rabat — Maroc", PUBLIC_MAILBOX])
    expect(specList?.querySelectorAll("dt")).toHaveLength(3)
    expect(specList?.querySelectorAll("dd")).toHaveLength(3)

    // The cleared address stays postal `<address>` markup inside the value.
    const address = specList?.querySelectorAll("address") ?? []
    expect(
      address,
      "the registered address stays a postal address"
    ).toHaveLength(1)
    expect(textOf(address[0])).toBe(REGISTERED_ADDRESS)

    // The spec list repeats no mailbox as a second primary action: the one
    // mailto is the Button in the email band.
    expect(
      specList?.querySelectorAll('a[href^="mailto:"]'),
      "the spec list adds no second mailto action"
    ).toHaveLength(0)
  })
})
