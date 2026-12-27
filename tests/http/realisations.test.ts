import { describe, expect, it } from "vitest"
import type { HTMLElement } from "node-html-parser"

import {
  assertCanonicalDocument,
  assertNotFoundDocument,
  elementChildren,
  fetchPage,
  fetchSitemapPaths,
  fetchStylesheets,
  findAnalyticsSignals,
  findConsentBanners,
  findTrackingCookies,
  isFrench,
  mediaBlockBodies,
  textOf,
  type CanonicalDocument,
} from "./helpers"
import {
  GATED_CASE_STUDY_ROUTES,
  scenario,
  type ExpectedRealisation,
} from "./scenarios"

/**
 * Réalisations index and fiche on the Bloc Trame (#156/#158).
 *
 * One renderer serves both publication states from the seam: the zero-published
 * index renders the approved « Références sur demande. » fallback, from the
 * first published fiche the card carousel appears, and the server-side tab switch
 * exists only once two Domaines d'activité carry published Réalisations. The
 * fiche is the fixed #156 order: breadcrumb → header band with the meta spec
 * list → cleared cover → Contexte / Solution / Résultats as text-with-media →
 * cleared gallery → related published fiches → closing CTA.
 *
 * The suite reads only the served document and stylesheet. Expectations come
 * from `tests/http/scenarios.ts`, the independent fixture state matrix, never
 * from the renderer source.
 */

const REALISATIONS = "/realisations"

/** A member of the fiche family no scenario publishes. */
const UNKNOWN_CASE_STUDY = "/realisations/un-autre-projet"

/**
 * Every fixture project slug (content/fixtures/site.ts): the four completed
 * Réalisations and the three synthetic ongoing Chantiers en cours (#162).
 */
const ALL_PROJECT_SLUGS = [
  "eclairage-public-rabat-sale-2024",
  "postes-transformation-kenitra-2023",
  "cfo-cfa-casablanca-2024",
  "eclairage-public-temara-2022",
  "renovation-eclairage-public-rabat-en-cours",
  "distribution-electrique-batiment-en-cours",
  "renforcement-reseau-hta-kenitra-en-cours",
] as const

/** Fixed page metadata (docs/seo/seo-metadata.md §3.3). */
const TITLE = "Réalisations et références — HAY2010"
const DESCRIPTION =
  "Les réalisations de HAY2010 en électricité, éclairage et solutions énergétiques : des projets documentés, leur contexte et les interventions de l’entreprise."

/** Approved reference wording (facts register §2.2, strategy §2.1). */
const REFERENCES_STATEMENT = "Références sur demande."
const REFERENCES_BODY =
  "Nos références sont transmises sur demande, après accord des maîtres d’ouvrage."

/** The reference CTA: the cleared mailbox with the decided subject. */
const REFERENCES_MAILTO =
  "mailto:contact@hay2010.ma?subject=Demande%20de%20r%C3%A9f%C3%A9rences"

/** The closing band's approved claim; whitespace is collapsed by `textOf`. */
const CLOSING_TITLE = "Un projet d’électricité, d’éclairage ou d’énergie ?"

const BODY_LABELS = ["Contexte", "Solution", "Résultats"] as const

/** Full Domaine titles of the P1 registry (IA §Domaines d’activité). */
const DOMAIN_TITLES: Readonly<Record<string, string>> = {
  "electricite-reseaux": "Électricité & réseaux",
  "eclairage": "Éclairage",
  "energies-renouvelables": "Énergies renouvelables",
  "fourniture-integration-solutions-techniques":
    "Fourniture & intégration de solutions techniques",
  "froid-climatisation": "Froid & climatisation",
  "maintenance-renovation": "Maintenance & rénovation",
}

/** Gated claim wording that may never render while the gate is closed. */
const GATED_CLAIM =
  /ONEE|agrément|agrée|certifi|homologu|qualification ONEE|MHVP|HTA-BT0/i

/** Client names and figures that the evidence check leaves gated. */
const GATED_REFERENCE_EVIDENCE =
  /Al Omrane|CHU Mohammed|Bank Al-Maghrib|AMEE|Aïn Taoujdate|Khemisset|Sania|Ribat Al Fath|187\s?607|78[,.]66|14 marchés|attributaire|admissible|non retenu|marché remporté|losing bid/i

const PUBLISHED: readonly ExpectedRealisation[] =
  scenario.realisations.published
const TABS: readonly string[] = scenario.realisations.tabs
const STATE_B = scenario.hasPublishedRealisations
/** Ongoing Chantiers en cours, newest first (#156/#162); the index shows all. */
const ONGOING = scenario.realisations.ongoing
const ONGOING_TITLES = ONGOING.map((ongoing) => ongoing.title)
const HAS_ONGOING = ONGOING.length > 0
/** Header → [Chantiers en cours] → completed grid/fallback → closing CTA. */
const SECTION_COUNT = 3 + (HAS_ONGOING ? 1 : 0)
const COMPLETED_BAND_ID = STATE_B
  ? "realisations-liste"
  : "realisations-references"

/** Fetch /realisations and assert the shared shell; returns the observable parts. */
async function fetchOpen(): Promise<CanonicalDocument> {
  const page = await fetchPage(REALISATIONS)
  expect(page.status, "/realisations is a published P1 rubrique").toBe(200)
  expect(page.headers.get("content-type") ?? "").toMatch(/text\/html/)
  return assertCanonicalDocument(page)
}

/** Top-level sections of `<main>` in document order (the trame is flat). */
function sectionsOf(main: HTMLElement): HTMLElement[] {
  return elementChildren(main).filter(
    (element) => element.tagName === "SECTION"
  )
}

/** Anchors of a region, as raw href strings. */
function hrefsIn(region: HTMLElement): string[] {
  return region
    .querySelectorAll("a[href]")
    .map((anchor) => anchor.getAttribute("href") ?? "")
}

/** `class` tokens of an element, empty when it carries none. */
function tokensOf(element: HTMLElement): string[] {
  return (element.getAttribute("class") ?? "").split(/\s+/).filter(Boolean)
}

function hasToken(element: HTMLElement, token: string): boolean {
  return tokensOf(element).includes(token)
}

/** The `p` or `dd` elements whose role is body copy. */
function bodyCopy(main: HTMLElement): HTMLElement[] {
  const candidates = [
    ...main.querySelectorAll("p"),
    ...main.querySelectorAll("dd"),
  ]
  return candidates.filter((element) => {
    const tokens = tokensOf(element)
    return (
      tokens.includes("text-copy") ||
      tokens.includes("text-lead") ||
      element.getAttribute("data-slot") === "feature-card-description"
    )
  })
}

/** Expected related fiches from the same Domaine (at most three). */
function relatedTo(expected: ExpectedRealisation): ExpectedRealisation[] {
  return PUBLISHED.filter(
    (other) =>
      other.slug !== expected.slug && other.domaine === expected.domaine
  ).slice(0, 3)
}

/** The feature card whose primary action points at this fiche. */
function cardFor(main: HTMLElement, slug: string): HTMLElement | null {
  return (
    main
      .querySelectorAll('[data-slot="feature-card"]')
      .find(
        (card) =>
          card
            .querySelector(
              '[data-slot="feature-card-actions"] a[data-variant="primary"]'
            )
            ?.getAttribute("href") === `${REALISATIONS}/${slug}`
      ) ?? null
  )
}

/** Escape a utility class into the regular expression a compiled selector needs. */
function escapeClassToken(token: string): string {
  return [...token]
    .map((character) => {
      if (/[A-Za-z0-9_-]/.test(character)) return character
      const regexSafe = character.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&")
      return `\\\\${regexSafe}`
    })
    .join("")
}

/** The declaration blocks of one utility class in the served stylesheet. */
function declarationsFor(css: string, token: string, state = ""): string[] {
  const pattern = new RegExp(
    `\\.${escapeClassToken(token)}${state}\\{([^{}]*)\\}`,
    "g"
  )
  return [...css.matchAll(pattern)].map((match) => match[1])
}

/** CSS custom properties of the served stylesheet, last declaration wins. */
function cssVariables(css: string): Map<string, string> {
  const variables = new Map<string, string>()
  for (const match of css.matchAll(/--([A-Za-z0-9-]+)\s*:\s*([^;}]+)/g)) {
    variables.set(`--${match[1]}`, match[2].trim())
  }
  return variables
}

/** The lower bound of a font-size declaration in pixels. */
function fontSizePx(
  value: string,
  variables: ReadonlyMap<string, string>
): number | null {
  const trimmed = value.trim()
  const variable = /^var\((--[\w-]+)(?:\s*,[^)]*)?\)$/.exec(trimmed)
  if (variable) {
    return fontSizePx(variables.get(variable[1]) ?? "", variables)
  }
  const lowerBound = /^clamp\(\s*([^,]+),/.exec(trimmed)
  if (lowerBound) return fontSizePx(lowerBound[1], variables)
  const rem = /^(-?[\d.]+)rem$/.exec(trimmed)
  if (rem) return Number(rem[1]) * 16
  const px = /^(-?[\d.]+)px$/.exec(trimmed)
  if (px) return Number(px[1])
  return null
}

function fontSizesOf(
  element: HTMLElement,
  css: string,
  variables: ReadonlyMap<string, string>
): (number | null)[] {
  return tokensOf(element).flatMap((token) =>
    declarationsFor(css, token).flatMap((declarations) =>
      [...declarations.matchAll(/font-size\s*:\s*([^;}]+)/g)].map((match) =>
        fontSizePx(match[1], variables)
      )
    )
  )
}

/** Shared tokens: what every band's inner shell agrees on. */
function commonTokens(elements: readonly HTMLElement[]): Set<string> {
  const [first, ...rest] = elements.map(tokensOf)
  if (!first) return new Set()
  return new Set(
    first.filter((token) => rest.every((tokens) => tokens.includes(token)))
  )
}

function bandShells(sections: readonly HTMLElement[]): HTMLElement[] {
  return sections
    .map((section) => elementChildren(section)[0])
    .filter((child): child is HTMLElement => Boolean(child))
}

/** The `<section>` labelled by an h2/h1 with this exact id. */
function sectionByLabel(main: HTMLElement, id: string): HTMLElement | null {
  return main.querySelector(`section[aria-labelledby="${id}"]`)
}

/** The completed grid or fallback band of the index. */
function completedBand(main: HTMLElement): HTMLElement {
  const band = sectionByLabel(main, COMPLETED_BAND_ID)
  if (!band)
    throw new Error(`the index must render the ${COMPLETED_BAND_ID} band`)
  return band
}

/** The conditional « Chantiers en cours » band, when the scenario has one. */
function ongoingBand(main: HTMLElement): HTMLElement | null {
  return sectionByLabel(main, "realisations-chantiers")
}

/** Index of an element in the document order of `<main>` (0-based). */
function orderIn(main: HTMLElement, selector: string): number {
  const all = main.querySelectorAll("*")
  const element = main.querySelector(selector)
  expect(element, `${selector} must render`).not.toBeNull()
  return all.indexOf(element as HTMLElement)
}

describe(`réalisations index — composition (${scenario.name})`, () => {
  it("serves one canonical French document with a single page heading", async () => {
    const canonical = await fetchOpen()

    expect(canonical.html.getAttribute("lang")).toBe("fr")
    expect(canonical.main.querySelectorAll("h1")).toHaveLength(1)
    const heading = canonical.main.querySelector("h1")
    expect(heading, "the page must carry a heading").not.toBeNull()
    expect(textOf(heading as HTMLElement)).toBe("Nos réalisations")
    expect(
      textOf(canonical.main).length,
      "the page must carry substantive copy"
    ).toBeGreaterThan(800)
  })

  it("opens on the section-band grammar: eyebrow, one h1 claim, proof line, at most one action", async () => {
    const { main } = await fetchOpen()
    const header = sectionsOf(main)[0]
    expect(header.getAttribute("data-tone")).toBe("surface")
    expect(header.getAttribute("aria-labelledby")).toBe("realisations-titre")

    const band = header.querySelector('[data-slot="section-band"]')
    expect(band, "the header band composes SectionBand").not.toBeNull()
    expect(
      textOf(
        band!.querySelector('[data-slot="section-band-eyebrow"]') as HTMLElement
      )
    ).toBe("Réalisations")

    const claim = band!.querySelector('[data-slot="section-band-claim"]')
    expect(claim?.tagName).toBe("H1")
    expect(textOf(claim as HTMLElement)).toBe("Nos réalisations")

    const proof = band!.querySelector('[data-slot="section-band-proof"]')
    expect(proof, "the header band carries one proof line").not.toBeNull()
    expect(textOf(proof as HTMLElement)).toContain(
      "À travers ses projets, HAY2010 met en œuvre ses compétences"
    )

    expect(
      band!.querySelectorAll('[data-slot="section-band-action"]')
    ).toHaveLength(1)
  })

  it("keeps the fixed Trame with the conditional Chantiers en cours band and drops the retired credentials-led bands", async () => {
    const { main } = await fetchOpen()
    const sections = sectionsOf(main)

    // #156 "Réalisations index" + #162: header band → « Chantiers en cours »
    // band only when an ongoing record is published → completed grid or the
    // approved fallback → closing call to action.
    expect(sections).toHaveLength(SECTION_COUNT)
    expect(sections[0].getAttribute("aria-labelledby")).toBe(
      "realisations-titre"
    )
    const contentIndex = HAS_ONGOING ? 2 : 1
    if (HAS_ONGOING) {
      expect(sections[1].getAttribute("aria-labelledby")).toBe(
        "realisations-chantiers"
      )
    }
    expect(sections[contentIndex].getAttribute("aria-labelledby")).toBe(
      COMPLETED_BAND_ID
    )
    const closing = sections[sections.length - 1]
    expect(closing.getAttribute("data-tone")).toBe("ink")
    expect(closing.getAttribute("aria-labelledby")).toBe("accueil-contact")

    const h2s = main.querySelectorAll("h2").map((heading) => textOf(heading))
    expect(h2s).toEqual([
      ...(HAS_ONGOING ? ["Chantiers en cours"] : []),
      ...(STATE_B ? ["Réalisations livrées"] : [REFERENCES_STATEMENT]),
      CLOSING_TITLE,
    ])

    for (const heading of main.querySelectorAll("h1, h2")) {
      const id = heading.getAttribute("id")
      expect(id, "every heading must carry an id").toBeTruthy()
      expect(heading.closest("section")?.getAttribute("aria-labelledby")).toBe(
        id
      )
    }

    // #156 "Réalisations index": the retired institutional bands do not
    // survive in the single Trame; the page document's old blocks are not a
    // second composition.
    const text = textOf(main)
    for (const retired of [
      "Ce que nous réalisons",
      "Nos qualifications",
      "Comment un projet est documenté",
      "De l’étude à la réception",
      "qualifications vérifiables",
    ]) {
      expect(text, `retired band « ${retired} » must not render`).not.toContain(
        retired
      )
    }

    // The closing band links only the published contact page.
    expect(hrefsIn(closing)).toEqual(["/contact"])
    expect(textOf(closing)).toContain("Contacter notre équipe")
  })

  it("stays form-free and uses buttons only for the shared carousel controls", async () => {
    const { main } = await fetchOpen()
    for (const selector of ["form", "input", "select", "textarea"]) {
      expect(
        main.querySelectorAll(selector),
        `unexpected <${selector}>`
      ).toHaveLength(0)
    }
    for (const button of main.querySelectorAll("button")) {
      expect(
        button.closest('[data-slot="card-carousel"]'),
        "no button competes with the carousel controls"
      ).not.toBeNull()
      expect(button.getAttribute("type")).toBe("button")
      expect(button.getAttribute("aria-label")).toBeTruthy()
    }
    expect(main.querySelectorAll("dialog, [role='dialog']")).toHaveLength(0)
    expect(hrefsIn(main).length).toBeGreaterThan(2)
  })

  it("stays free of analytics, consent banners and tracking cookies", async () => {
    const { page } = await fetchOpen()

    expect(findAnalyticsSignals(page)).toEqual([])
    expect(findConsentBanners(page)).toEqual([])
    expect(findTrackingCookies(page.headers)).toEqual([])
    expect(page.document.querySelectorAll("form")).toHaveLength(0)
  })

  it("renders no placeholder, coming-soon copy or project-count threshold", async () => {
    const { main } = await fetchOpen()
    const text = textOf(main)

    expect(text).not.toMatch(
      /lorem ipsum|à venir|coming soon|bientôt disponible|placeholder|TODO|en construction/i
    )
    // #156 retired the earlier publication threshold: the grid or fallback is
    // content-driven, never a count announcement.
    expect(text).not.toMatch(/\b\d+\s+(?:réalisations?|projets?|fiches?)\b/i)
  })

  it("renders no gated client evidence, testimonial or financial figure", async () => {
    const { main } = await fetchOpen()
    const text = textOf(main)

    expect(text).not.toMatch(GATED_REFERENCE_EVIDENCE)
    expect(text).not.toMatch(/\b(?:DH|MAD|dirhams?)\b|\bmontant\b/i)
    expect(text).not.toMatch(
      /ils nous font confiance|nos clients|portfolio|portefeuille de projets/i
    )
    expect(main.querySelectorAll("blockquote, q")).toHaveLength(0)
  })

  it("carries no ONEE or agrément wording on any page of the scenario", async () => {
    for (const route of scenario.openRoutes) {
      const page = await fetchPage(route)
      expect(page.status, `${route} must be served`).toBe(200)
      const mainText = textOf(assertCanonicalDocument(page).main)
      expect(mainText, `${route} leaks gated claim wording`).not.toMatch(
        /ONEE|agrément|entreprise agréée/i
      )
    }
  })
})

describe(`réalisations index — publication states (${scenario.name})`, () => {
  it.runIf(!STATE_B)(
    "zero published: the approved « Références sur demande » fallback, no empty carousel, no placeholder card",
    async () => {
      const { main } = await fetchOpen()
      const text = textOf(main)

      expect(text).toContain(REFERENCES_STATEMENT)
      expect(text).toContain(REFERENCES_BODY)

      // #156/#162: the fallback sits below the conditional ongoing band when
      // one exists; read its own band, never assume a section index.
      const content = sectionByLabel(main, "realisations-references")
      expect(content, "the fallback band must render").not.toBeNull()
      const fallback = content as HTMLElement
      expect(fallback.querySelector('[data-slot="card-carousel"]')).toBeNull()
      expect(
        fallback.querySelectorAll('[data-slot="feature-card"], article')
      ).toHaveLength(0)
      expect(
        fallback.querySelectorAll(
          "img, picture, figure, video, [data-slot='card-carousel'], [data-slot='feature-card'], [data-slot='tab-switch']"
        ),
        "the fallback renders no cards, photography, carousel or tab switch"
      ).toHaveLength(0)
      expect(main.querySelector('[data-slot="tab-switch"]')).toBeNull()

      // The approved reference-request detail stays in the SpecList fallback.
      const specs = fallback.querySelector('[data-slot="spec-list"]')
      expect(specs, "the fallback renders its approved items").not.toBeNull()
      for (const label of [
        "Objet et domaine",
        "Localisation et année",
        "Contexte et interventions",
        "Résultat et données publiables",
      ]) {
        expect(textOf(specs as HTMLElement)).toContain(label)
      }
      expect(textOf(specs as HTMLElement)).toContain(
        "données techniques autorisées à la publication"
      )

      const mailtos = hrefsIn(fallback).filter((href) =>
        href.startsWith("mailto:")
      )
      expect(mailtos.length).toBeGreaterThan(0)
      for (const href of mailtos) {
        expect(href).toBe(REFERENCES_MAILTO)
      }
    }
  )

  it.runIf(STATE_B)(
    "from the first published fiche: one image-led card per record, in seam order",
    async () => {
      const { main } = await fetchOpen()
      // The completed band carries the completed Réalisations only; the
      // ongoing band is a separate carousel with its own records.
      const completed = completedBand(main)
      expect(completed.querySelector('[data-slot="tile-grid"]')).toBeNull()
      expect(completed.querySelector('[data-slot="tile"]')).toBeNull()
      const carousel = completed.querySelector('[data-slot="card-carousel"]')
      expect(
        carousel,
        "the completed band uses the shared CardCarousel"
      ).not.toBeNull()
      expect(carousel?.getAttribute("aria-label")).toBe(
        "Réalisations livrées — cartes"
      )
      expect(carousel?.getAttribute("role")).toBe("region")
      expect(carousel?.getAttribute("aria-roledescription")).toBe("carrousel")
      expect(
        carousel?.querySelector('[data-slot="card-carousel-track"]')?.tagName
      ).toBe("UL")

      const cards = [
        ...completed.querySelectorAll('[data-slot="feature-card"]'),
      ]
      expect(cards).toHaveLength(PUBLISHED.length)
      for (const expected of PUBLISHED) {
        expect(
          cardFor(completed, expected.slug),
          `${expected.slug} has a card in the completed band`
        ).not.toBeNull()
      }
      expect(
        cards.map((card) =>
          textOf(
            card.querySelector(
              '[data-slot="feature-card-title"]'
            ) as HTMLElement
          )
        ),
        "titles follow the seam order (featured first, then newest)"
      ).toEqual(PUBLISHED.map((realisation) => realisation.title))

      cards.forEach((card, index) => {
        const expected = PUBLISHED[index]
        expect(card.tagName).toBe("ARTICLE")
        expect(card.getAttribute("data-slot")).toBe("feature-card")
        expect(
          card.querySelector('[data-slot="feature-card-title"]')?.tagName
        ).toBe("H3")

        const eyebrow = textOf(
          card.querySelector(
            '[data-slot="feature-card-eyebrow"]'
          ) as HTMLElement
        )
        expect(eyebrow).toContain(expected.domaineTitre)
        if (expected.maitreOuvrage) {
          expect(eyebrow).toContain(expected.maitreOuvrage)
        }
        expect(eyebrow).toContain(expected.lieu)
        expect(eyebrow).toContain(String(expected.annee))
        expect(eyebrow).not.toContain("En cours")

        const description = card.querySelector(
          '[data-slot="feature-card-description"]'
        ) as HTMLElement | null
        expect(
          description,
          "a project card carries its approved scope"
        ).not.toBeNull()
        expect(textOf(description as HTMLElement)).toBe(expected.scope)
        expect(hasToken(description as HTMLElement, "text-copy")).toBe(true)
        expect(hasToken(description as HTMLElement, "md:text-lead")).toBe(true)

        const media = card.querySelector('[data-slot="feature-card-media"]')
        expect(media, "the full-bleed media layer exists").not.toBeNull()
        const images = media?.querySelectorAll("img") ?? []
        if (expected.media) {
          expect(images, "a cleared cover fills the card").toHaveLength(1)
          expect(images[0].getAttribute("alt")).toBeTruthy()
        } else {
          expect(images, "no cleared cover → no photograph").toHaveLength(0)
          expect(
            media?.querySelectorAll('svg[aria-hidden="true"]'),
            "the no-cover state uses original HAY2010 Domaine art"
          ).toHaveLength(1)
        }

        const actions = [
          ...card.querySelectorAll('[data-slot="feature-card-actions"] a'),
        ]
        expect(
          actions,
          "every project card pairs two real routes"
        ).toHaveLength(2)
        expect(textOf(actions[0])).toBe("Voir la réalisation")
        expect(actions[0].getAttribute("href")).toBe(
          `${REALISATIONS}/${expected.slug}`
        )
        expect(actions[0].getAttribute("data-variant")).toBe("primary")
        expect(actions[0].getAttribute("data-tone")).toBe("inverse")
        expect(actions[0].getAttribute("aria-label")).toBe(
          `Voir la réalisation : ${expected.title}`
        )
        expect(textOf(actions[1])).toBe("Nous contacter")
        expect(actions[1].getAttribute("href")).toBe("/contact")
        expect(actions[1].getAttribute("data-variant")).toBe("secondary")
        expect(actions[1].getAttribute("data-tone")).toBe("inverse")
        expect(actions[1].getAttribute("aria-label")).toBe(
          `Nous contacter : ${expected.title}`
        )
        expect(card.querySelectorAll('[data-icon="inline-end"]')).toHaveLength(
          0
        )
      })

      const dots = completed.querySelectorAll('[data-slot="card-carousel-dot"]')
      if (PUBLISHED.length > 1) {
        expect(dots).toHaveLength(PUBLISHED.length)
        expect(dots[0].getAttribute("aria-current")).toBe("true")
        expect(dots[0].getAttribute("aria-label")).toBe(
          `Afficher ${PUBLISHED[0].title}`
        )
        expect(
          completed
            .querySelector('[data-slot="card-carousel-prev"]')
            ?.hasAttribute("disabled")
        ).toBe(true)
        expect(
          completed
            .querySelector('[data-slot="card-carousel-next"]')
            ?.hasAttribute("disabled")
        ).toBe(false)
      } else {
        expect(dots).toHaveLength(0)
        expect(
          completed.querySelector('[data-slot="card-carousel-prev"]')
        ).toBeNull()
      }

      // The completed carousel never carries the ongoing status word; the
      // conditional band in its own section is where « En cours » belongs.
      expect(textOf(completed)).not.toContain("En cours")
      if (HAS_ONGOING) {
        expect(textOf(main)).toContain("En cours")
      }
    }
  )

  it.runIf(STATE_B)(
    "gives each completed card two focusable actions inside one shared article",
    async () => {
      const { main } = await fetchOpen()
      const cards = completedBand(main).querySelectorAll(
        '[data-slot="feature-card"]'
      )
      expect(cards.length).toBeGreaterThan(0)

      cards.forEach((card, index) => {
        const expected = PUBLISHED[index]
        const actions = [
          ...card.querySelectorAll('[data-slot="feature-card-actions"] a'),
        ]
        expect(
          actions,
          "the two actions are anchors styled by the shared Button"
        ).toHaveLength(2)
        for (const action of actions) {
          expect(action.getAttribute("data-slot")).toBe("button")
          expect(action.getAttribute("href")).toMatch(
            /^(?:\/contact|\/realisations\/)/u
          )
          expect(action.getAttribute("aria-label")).toBeTruthy()
        }
        expect(textOf(actions[0])).toBe("Voir la réalisation")
        expect(actions[0].getAttribute("href")).toBe(
          `${REALISATIONS}/${expected.slug}`
        )
        expect(textOf(actions[1])).toBe("Nous contacter")
        expect(actions[1].getAttribute("href")).toBe("/contact")
        expect(
          card.querySelectorAll("a, button, input, select, textarea"),
          "no third control or whole-card overlay link competes with the actions"
        ).toHaveLength(2)

        // The card owns the artwork and copy; the buttons own interaction, so
        // the card itself is not a link, border, shadow or lift.
        const cardTokens = tokensOf(card)
        expect(cardTokens).toContain("feature-card")
        expect(cardTokens.some((token) => /^border(?:-|$)/u.test(token))).toBe(
          false
        )
        expect(cardTokens.some((token) => /^shadow(?:-|$)/u.test(token))).toBe(
          false
        )
        expect(cardTokens).not.toContain("relative")
        expect(
          cardTokens.some((token) =>
            /^hover:.*(?:translate|scale)/u.test(token)
          )
        ).toBe(false)
      })
    }
  )

  it.runIf(STATE_B)(
    "links only published fiches from the index, never a gated or unpublished route",
    async () => {
      const { main } = await fetchOpen()
      const publishedRoutes = new Set(
        [...PUBLISHED, ...ONGOING].map(
          (realisation) => `${REALISATIONS}/${realisation.slug}`
        )
      )
      const ficheLinks = hrefsIn(main).filter((href) =>
        /^\/realisations\/.+/.test(href)
      )
      expect(new Set(ficheLinks)).toEqual(publishedRoutes)

      const gated = new Set(scenario.gatedRoutes)
      expect(hrefsIn(main).filter((href) => gated.has(href))).toEqual([])
    }
  )
})

describe(`réalisations index — tab switch rules (${scenario.name})`, () => {
  it.runIf(TABS.length < 2)(
    "appears only at two Domaines: no tab switch at zero or one Domaine",
    async () => {
      const { main } = await fetchOpen()
      expect(
        main.querySelector('nav[aria-label="Filtrer par domaine"]'),
        "no filter tab at zero or one Domaine"
      ).toBeNull()
      expect(main.querySelector('[data-slot="tab-switch"]')).toBeNull()
      expect(hrefsIn(main).filter((href) => /[?&]domaine=/.test(href))).toEqual(
        []
      )

      // `?domaine=` is not a filter while the tab switch does not exist.
      const slug = PUBLISHED[0]?.domaine ?? "eclairage"
      const queried = await fetchPage(`${REALISATIONS}?domaine=${slug}`)
      expect(queried.status).toBe(200)
      const queriedMain = assertCanonicalDocument(queried).main
      expect(
        completedBand(queriedMain).querySelectorAll(
          '[data-slot="feature-card"]'
        ).length,
        "the query must not filter the completed carousel without tabs"
      ).toBe(PUBLISHED.length)
      expect(queriedMain.querySelector('[data-slot="tab-switch"]')).toBeNull()
      // #156/#162: the ongoing band is not filtered by ?domaine= either.
      expect(
        ongoingBand(queriedMain)?.querySelectorAll('[data-slot="feature-card"]')
          .length ?? 0,
        "the ongoing band stays unfiltered without tabs"
      ).toBe(ONGOING.length)
    }
  )

  it.runIf(TABS.length >= 2)(
    "renders real server-side links: Tous + each Domaine, one aria-current, ?domaine= filtering",
    async () => {
      const { main } = await fetchOpen()
      const nav = main.querySelector('nav[aria-label="Filtrer par domaine"]')
      expect(nav, "tabs must render at two Domaines").not.toBeNull()
      expect(nav!.getAttribute("data-slot")).toBe("tab-switch")

      const links = nav!.querySelectorAll("a[href]")
      expect(links.map((link) => textOf(link))).toEqual([
        "Tous",
        ...TABS.map((slug) => DOMAIN_TITLES[slug]),
      ])
      expect(links.map((link) => link.getAttribute("href"))).toEqual([
        REALISATIONS,
        ...TABS.map((slug) => `${REALISATIONS}?domaine=${slug}`),
      ])
      // #162: a Domaine that carries an ongoing record only never becomes a tab.
      for (const ongoing of ONGOING) {
        if (!TABS.includes(ongoing.domaine)) {
          expect(
            links.map((link) => textOf(link)),
            "tabs are generated from completed Réalisations only"
          ).not.toContain(ongoing.domaineTitre)
        }
      }

      // Exactly the current tab carries aria-current=page; the default is Tous.
      const current = links.filter(
        (link) => link.getAttribute("aria-current") === "page"
      )
      expect(current).toHaveLength(1)
      expect(textOf(current[0])).toBe("Tous")

      // The tab set is exactly the Domaines carrying a published Réalisation,
      // never a published Domaine without one and never a closed one.
      expect([...TABS].sort()).toEqual(
        [...new Set(PUBLISHED.map((realisation) => realisation.domaine))].sort()
      )
      expect(TABS.length).toBeLessThan(scenario.publishedDomains.length + 1)

      for (const slug of TABS) {
        const filtered = await fetchPage(`${REALISATIONS}?domaine=${slug}`)
        expect(filtered.status, `filter ${slug}`).toBe(200)
        const filteredMain = assertCanonicalDocument(filtered).main

        const filteredNav = filteredMain.querySelector(
          'nav[aria-label="Filtrer par domaine"]'
        )
        expect(filteredNav, "the tab switch survives filtering").not.toBeNull()
        expect(filteredNav!.querySelectorAll("a[href]")).toHaveLength(
          TABS.length + 1
        )

        const currentLinks = filteredNav!.querySelectorAll(
          'a[aria-current="page"]'
        )
        expect(currentLinks).toHaveLength(1)
        expect(currentLinks[0].getAttribute("href")).toBe(
          `${REALISATIONS}?domaine=${slug}`
        )

        const expected = PUBLISHED.filter(
          (realisation) => realisation.domaine === slug
        )
        expect(expected.length).toBeGreaterThan(0)
        const filteredCards = completedBand(filteredMain).querySelectorAll(
          '[data-slot="feature-card"]'
        )
        expect(filteredCards).toHaveLength(expected.length)
        expect(
          [...filteredCards].map((card) =>
            textOf(
              card.querySelector(
                '[data-slot="feature-card-title"]'
              ) as HTMLElement
            )
          )
        ).toEqual(expected.map((realisation) => realisation.title))

        // #156/#162: the domain query filters the completed carousel only; the
        // ongoing band above it stays complete and newest first.
        const ongoingCards =
          ongoingBand(filteredMain)?.querySelectorAll(
            '[data-slot="feature-card"]'
          ) ?? []
        expect(ongoingCards).toHaveLength(ONGOING.length)
        expect(
          [...ongoingCards].map((card) =>
            textOf(
              card.querySelector(
                '[data-slot="feature-card-title"]'
              ) as HTMLElement
            )
          )
        ).toEqual(ONGOING_TITLES)
      }

      // An unknown domaine is not a filter: the full set renders, Tous is current.
      const unknown = await fetchPage(`${REALISATIONS}?domaine=inconnu`)
      expect(unknown.status).toBe(200)
      const unknownMain = assertCanonicalDocument(unknown).main
      expect(
        completedBand(unknownMain).querySelectorAll(
          '[data-slot="feature-card"]'
        )
      ).toHaveLength(PUBLISHED.length)
      expect(
        ongoingBand(unknownMain)?.querySelectorAll('[data-slot="feature-card"]')
          .length ?? 0
      ).toBe(ONGOING.length)
      expect(
        textOf(
          unknownMain.querySelector(
            'nav[aria-label="Filtrer par domaine"] a[aria-current="page"]'
          ) as HTMLElement
        )
      ).toBe("Tous")
    }
  )

  it.runIf(TABS.length >= 2)(
    "styles the tab switch: 44 px targets, ink underline on aria-current, stacked full width below 640 px",
    async () => {
      const page = await fetchPage(REALISATIONS)
      const canonical = assertCanonicalDocument(page)
      const css = (await fetchStylesheets(page))
        .map((stylesheet) => stylesheet.text)
        .join("\n")
      const nav = canonical.main.querySelector('[data-slot="tab-switch"]')
      expect(nav).not.toBeNull()

      const list = nav!.querySelector("ul") as HTMLElement
      expect(tokensOf(list)).toEqual(
        expect.arrayContaining([
          "flex",
          "flex-col",
          "sm:flex-row",
          "sm:flex-wrap",
        ])
      )
      expect(tokensOf(nav as HTMLElement)).toContain("bg-paper")
      for (const link of nav!.querySelectorAll("a")) {
        const tokens = tokensOf(link)
        expect(link.getAttribute("data-slot")).not.toBe("button")
        expect(tokens).toContain("min-h-11")
        expect(tokens).toContain("w-full")
        expect(tokens).toContain("sm:w-auto")
        expect(tokens).toContain("rounded-[var(--radius-control)]")
        expect(tokens).toContain("aria-[current=page]:bg-surface")
        expect(tokens).toContain("aria-[current=page]:text-ink")
      }

      // Served CSS, not just class names: the base list is a column and each
      // link fills the width; from 40rem (640 px) the row turns horizontal.
      expect(declarationsFor(css, "flex-col").join(";")).toMatch(
        /flex-direction:\s*column/
      )
      expect(declarationsFor(css, "w-full").join(";")).toMatch(/width:\s*100%/)
      const sm = mediaBlockBodies(css, /min-width:\s*40rem/).join("\n")
      expect(sm).toMatch(/\.sm\\:flex-row\{[^}]*flex-direction:\s*row/)
      expect(sm).toMatch(/\.sm\\:w-auto\{[^}]*width:\s*auto/)

      // ADR-0009 §4: the active segment is a flat white field with ink text,
      // driven by aria-current in the served stylesheet.
      expect(css).toMatch(
        /\.aria-\\\[current\\=page\\\]\\:bg-surface\[aria-current=page\]\{[^}]*background-color:\s*var\(--color-surface\)/
      )
      expect(css).toMatch(
        /\.aria-\\\[current\\=page\\\]\\:text-ink\[aria-current=page\]\{[^}]*color:\s*var\(--color-ink\)/
      )
      // 44 px is 2.75rem: the min-height utility resolves to 11 × 0.25rem.
      expect(declarationsFor(css, "min-h-11").join(";")).toMatch(
        /min-height:\s*calc\(var\(--spacing\)\s*\*\s*11\)/
      )
    }
  )
})

describe(`fiche Réalisation on the Trame (${scenario.name})`, () => {
  it.runIf(PUBLISHED.length > 0)(
    "renders breadcrumb → header band → meta spec list → three text-with-media bodies for every published fiche",
    async () => {
      for (const expected of PUBLISHED) {
        const page = await fetchPage(`${REALISATIONS}/${expected.slug}`)
        expect(page.status, `${expected.slug} must be served`).toBe(200)
        const canonical = assertCanonicalDocument(page)
        const main = canonical.main

        expect(main.querySelectorAll("h1")).toHaveLength(1)
        expect(textOf(main.querySelector("h1") as HTMLElement)).toBe(
          expected.title
        )

        const breadcrumb = main.querySelector(
          '[data-slot="breadcrumb"]'
        ) as HTMLElement | null
        expect(breadcrumb, "the fiche opens on its breadcrumb").not.toBeNull()
        const crumbs = breadcrumb!
          .querySelectorAll("li")
          .filter((item) => item.getAttribute("aria-hidden") !== "true")
        expect(crumbs).toHaveLength(3)
        expect(crumbs[0].querySelector("a")?.getAttribute("href")).toBe("/")
        expect(textOf(crumbs[0])).toBe("Accueil")
        expect(crumbs[1].querySelector("a")?.getAttribute("href")).toBe(
          "/realisations"
        )
        expect(textOf(crumbs[1])).toBe("Réalisations")
        expect(crumbs[2].getAttribute("aria-current")).toBe("page")
        expect(textOf(crumbs[2])).toBe(expected.title)

        const header = sectionByLabel(main, "fiche-titre")
        expect(
          header,
          "the fiche carries the section-band header"
        ).not.toBeNull()
        const band = header!.querySelector('[data-slot="section-band"]')
        expect(
          textOf(
            band!.querySelector(
              '[data-slot="section-band-eyebrow"]'
            ) as HTMLElement
          )
        ).toBe(expected.domaineTitre)
        expect(textOf(header!.querySelector("h1") as HTMLElement)).toBe(
          expected.title
        )

        // Meta spec list: maître d'ouvrage, lieu, année, domaines.
        const specs = header!.querySelector('[data-slot="spec-list"]')
        expect(
          specs,
          "the header band carries the meta spec list"
        ).not.toBeNull()
        const specItems = specs!.querySelectorAll('[data-slot="spec-item"]')
        expect(specItems).toHaveLength(4)
        expect(
          specItems.map((item) =>
            textOf(item.querySelector("dt") as HTMLElement)
          )
        ).toEqual(["Maître d’ouvrage", "Lieu", "Année", "Domaines"])
        const specText = textOf(specs as HTMLElement)
        expect(specText).toContain(
          expected.maitreOuvrage || "Communicable sur demande"
        )
        expect(specText).toContain(expected.lieu)
        expect(specText).toContain(String(expected.annee))
        expect(specText).toContain(expected.domaineTitre)

        const bodies = main.querySelectorAll('[data-slot="text-with-media"]')
        expect(bodies).toHaveLength(3)
        expect(
          bodies.map((body) => textOf(body.querySelector("h2") as HTMLElement))
        ).toEqual([...BODY_LABELS])
        expect(textOf(bodies[0])).toContain(expected.contexte)
        expect(textOf(bodies[1])).toContain(expected.solution)
        expect(textOf(bodies[2])).toContain(expected.resultats)
        for (const body of bodies) {
          const heading = body.querySelector("h2") as HTMLElement
          expect(heading.getAttribute("id")).toBeTruthy()
          expect(
            heading.closest("section")?.getAttribute("aria-labelledby")
          ).toBe(heading.getAttribute("id"))
        }

        // #162 is later: no En cours status word yet.
        expect(textOf(main)).not.toMatch(/\bEn cours\b/)
      }
    }
  )

  it.runIf(PUBLISHED.length > 0)(
    "keeps the fixed order: breadcrumb → header/meta → cover → bodies → gallery → related → closing CTA",
    async () => {
      for (const expected of PUBLISHED) {
        const canonical = assertCanonicalDocument(
          await fetchPage(`${REALISATIONS}/${expected.slug}`)
        )
        const main = canonical.main
        const related = relatedTo(expected)
        // The fiche wraps its bands in the page `<article>`, so read every
        // `<section>` of `<main>` rather than the direct children only.
        const sections = main.querySelectorAll("section")

        expect(sections[0].getAttribute("aria-labelledby")).toBe("fiche-titre")
        expect(sections[sections.length - 1].getAttribute("data-tone")).toBe(
          "ink"
        )

        expect(orderIn(main, '[data-slot="breadcrumb"]')).toBeLessThan(
          orderIn(main, "#fiche-titre")
        )
        expect(orderIn(main, "#fiche-titre")).toBeLessThan(
          orderIn(main, '[data-slot="spec-list"]')
        )
        if (expected.media) {
          expect(orderIn(main, '[data-slot="spec-list"]')).toBeLessThan(
            orderIn(main, '[data-slot="fiche-cover"]')
          )
          expect(orderIn(main, '[data-slot="fiche-cover"]')).toBeLessThan(
            orderIn(main, '[data-slot="text-with-media"]')
          )
        } else {
          expect(main.querySelector('[data-slot="fiche-cover"]')).toBeNull()
        }
        expect(orderIn(main, '[data-slot="text-with-media"]')).toBeLessThan(
          orderIn(main, "#accueil-contact")
        )

        if (expected.gallery > 0) {
          expect(orderIn(main, '[data-slot="text-with-media"]')).toBeLessThan(
            orderIn(main, '[data-slot="gallery"]')
          )
          expect(orderIn(main, '[data-slot="gallery"]')).toBeLessThan(
            orderIn(main, "#accueil-contact")
          )
        } else {
          expect(main.querySelector('[data-slot="gallery"]')).toBeNull()
          expect(main.querySelector("#fiche-galerie")).toBeNull()
        }

        if (related.length > 0) {
          if (expected.gallery > 0) {
            expect(orderIn(main, '[data-slot="gallery"]')).toBeLessThan(
              orderIn(main, "#fiche-liees")
            )
          }
          expect(orderIn(main, "#fiche-liees")).toBeLessThan(
            orderIn(main, "#accueil-contact")
          )
        } else {
          expect(main.querySelector("#fiche-liees")).toBeNull()
          expect(main.querySelector('[data-slot="card-carousel"]')).toBeNull()
          expect(main.querySelector('[data-slot="feature-card"]')).toBeNull()
        }
      }
    }
  )

  it.runIf(PUBLISHED.length > 0 && PUBLISHED.every((r) => r.gallery === 0))(
    "omits the gallery band when there is no rights-cleared gallery image",
    async () => {
      const first = PUBLISHED[0]
      const canonical = assertCanonicalDocument(
        await fetchPage(`${REALISATIONS}/${first.slug}`)
      )
      expect(canonical.main.querySelector("#fiche-galerie")).toBeNull()
      expect(canonical.main.querySelector('[data-slot="gallery"]')).toBeNull()
    }
  )

  it.runIf(PUBLISHED.length > 0)(
    "renders cleared gallery photos only, 2-up at md, with captions, credits and no lightbox",
    async () => {
      for (const expected of PUBLISHED.filter((item) => item.gallery > 0)) {
        const page = await fetchPage(`${REALISATIONS}/${expected.slug}`)
        const canonical = assertCanonicalDocument(page)
        const main = canonical.main
        const gallery = main.querySelector('[data-slot="gallery"]')
        expect(gallery, "the cleared gallery renders").not.toBeNull()
        expect(
          tokensOf(gallery as HTMLElement),
          "gallery is one-up below 768 px and two-up from md"
        ).toEqual(
          expect.arrayContaining(["grid", "grid-cols-1", "md:grid-cols-2"])
        )

        const figures = gallery!.querySelectorAll("figure")
        expect(figures).toHaveLength(expected.gallery)
        for (const figure of figures) {
          const image = figure.querySelector("img") as HTMLElement | null
          expect(image, "a gallery item carries an image").not.toBeNull()
          expect(image!.getAttribute("alt")?.length ?? 0).toBeGreaterThan(0)
          expect(image!.getAttribute("width")).toBeTruthy()
          expect(image!.getAttribute("height")).toBeTruthy()
          expect(
            figure.querySelector('[data-slot="gallery-caption"]'),
            "every gallery image has a caption"
          ).not.toBeNull()
          expect(
            textOf(
              figure.querySelector(
                '[data-slot="gallery-credit"]'
              ) as HTMLElement
            ).length
          ).toBeGreaterThan(0)
          expect(
            image!.closest("a"),
            "the gallery is not a lightbox link"
          ).toBeNull()
        }

        // No lightbox surface exists (and no script-driven modal in <main>).
        expect(main.querySelectorAll("dialog, [role='dialog']")).toHaveLength(0)

        // 2-up at ≥768 px is a real served-CSS breakpoint rule.
        const css = (await fetchStylesheets(page))
          .map((stylesheet) => stylesheet.text)
          .join("\n")
        const md = mediaBlockBodies(css, /min-width:\s*48rem/).join("\n")
        expect(md).toMatch(
          /\.md\\:grid-cols-2\{[^}]*grid-template-columns:\s*repeat\(2/
        )
      }
    }
  )

  it.runIf(PUBLISHED.length > 0)(
    "renders a cleared cover only where the media right is cleared; an uncleared cover stays unseen",
    async () => {
      for (const expected of PUBLISHED) {
        const canonical = assertCanonicalDocument(
          await fetchPage(`${REALISATIONS}/${expected.slug}`)
        )
        const main = canonical.main
        const cover = main.querySelector('[data-slot="fiche-cover"]')
        if (expected.media) {
          expect(cover, "cleared cover renders").not.toBeNull()
          expect(cover!.querySelectorAll("img")).toHaveLength(1)
          expect(cover!.querySelector("img")?.getAttribute("alt")).toBeTruthy()
        } else {
          expect(cover, "no cleared cover → no cover band").toBeNull()
        }
        // A related fiche of the same Domaine may legitimately carry its own
        // cleared cover inside the related band; this assertion scopes the
        // media gate to the fiche's own surface.
        const relatedBand = main.querySelector(
          'section[aria-labelledby="fiche-liees"]'
        )
        const relatedImages = new Set(relatedBand?.querySelectorAll("img") ?? [])
        const ownImages = [...main.querySelectorAll("img")].filter(
          (image) => !relatedImages.has(image)
        )
        expect(
          ownImages.length,
          "no image renders except a cleared cover and the cleared gallery"
        ).toBe((expected.media ? 1 : 0) + expected.gallery)
      }

      // The media scenario's other fiche carries a pending-right cover id; the
      // seam must withhold it everywhere (its alt text and src never render).
      if (scenario.name === "p1-realisations-media") {
        const pending = assertCanonicalDocument(
          await fetchPage(`${REALISATIONS}/postes-transformation-kenitra-2023`)
        )
        const pendingRelatedBand = pending.main.querySelector(
          'section[aria-labelledby="fiche-liees"]'
        )
        const pendingRelatedImages = new Set(
          pendingRelatedBand?.querySelectorAll("img") ?? []
        )
        const pendingOwnImages = [
          ...pending.main.querySelectorAll("img"),
        ].filter((image) => !pendingRelatedImages.has(image))
        expect(pendingOwnImages).toHaveLength(0)
        for (const forbidden of [
          "chantier-droits-en-attente-test",
          "Deux postes de transformation installés sur un chantier.",
        ]) {
          expect(pending.main.outerHTML).not.toContain(forbidden)
        }
      }
    }
  )

  it.runIf(PUBLISHED.length > 0 && PUBLISHED.every((r) => !r.media))(
    "stays text-only without a cleared cover (no placeholder image)",
    async () => {
      for (const expected of PUBLISHED) {
        const canonical = assertCanonicalDocument(
          await fetchPage(`${REALISATIONS}/${expected.slug}`)
        )
        expect(
          canonical.main.querySelectorAll("img, picture, figure"),
          "no photograph renders without a cleared right"
        ).toHaveLength(0)
        expect(
          canonical.main.querySelector('[data-slot="fiche-cover"]')
        ).toBeNull()
      }
    }
  )

  it.runIf(PUBLISHED.length > 0)(
    "shows related fiches only from the published set of the same Domaine, never a placeholder",
    async () => {
      for (const expected of PUBLISHED) {
        const canonical = assertCanonicalDocument(
          await fetchPage(`${REALISATIONS}/${expected.slug}`)
        )
        const main = canonical.main
        const related = relatedTo(expected)
        const relatedBand = main.querySelector(
          'section[aria-labelledby="fiche-liees"]'
        )

        if (related.length === 0) {
          expect(relatedBand, "no related band without a match").toBeNull()
          expect(main.querySelector('[data-slot="card-carousel"]')).toBeNull()
          expect(main.querySelector('[data-slot="feature-card"]')).toBeNull()
          continue
        }

        expect(relatedBand).not.toBeNull()
        expect(textOf(relatedBand as HTMLElement)).toContain(
          "Réalisations dans ce domaine"
        )
        const carousel = relatedBand!.querySelector(
          '[data-slot="card-carousel"]'
        )
        expect(
          carousel,
          "the related band uses the shared CardCarousel"
        ).not.toBeNull()
        expect(carousel?.getAttribute("aria-label")).toBe(
          "Réalisations dans ce domaine — cartes"
        )
        expect(relatedBand!.querySelector('[data-slot="tile-grid"]')).toBeNull()
        const cards = relatedBand!.querySelectorAll(
          '[data-slot="feature-card"]'
        )
        expect(cards).toHaveLength(related.length)
        expect(
          [...cards].map((card) =>
            textOf(
              card.querySelector(
                '[data-slot="feature-card-title"]'
              ) as HTMLElement
            )
          )
        ).toEqual(related.map((item) => item.title))
        expect(
          [...cards].map((card) =>
            card
              .querySelector(
                '[data-slot="feature-card-actions"] a[data-variant="primary"]'
              )
              ?.getAttribute("href")
          )
        ).toEqual(related.map((item) => `${REALISATIONS}/${item.slug}`))
        for (const card of cards) {
          expect([
            ...card.querySelectorAll('[data-slot="feature-card-actions"] a'),
          ]).toHaveLength(2)
        }

        // Every related link points at a published fiche of this scenario.
        for (const href of hrefsIn(main).filter((link) =>
          /^\/realisations\/.+/.test(link)
        )) {
          expect(
            scenario.sitemapPaths.includes(href) ||
              scenario.openRoutes.includes(href),
            `${href} must be a published fiche`
          ).toBe(true)
        }
        for (const slug of ALL_PROJECT_SLUGS) {
          if (!PUBLISHED.some((item) => item.slug === slug)) {
            expect(
              hrefsIn(main).includes(`${REALISATIONS}/${slug}`),
              `unpublished fiche ${slug} must not be linked`
            ).toBe(false)
          }
        }
      }
    }
  )

  it.runIf(PUBLISHED.length > 0)(
    "serves the branded 404 for every unpublished or unknown fiche",
    async () => {
      const unpublished = ALL_PROJECT_SLUGS.filter(
        (slug) =>
          !PUBLISHED.some((item) => item.slug === slug) &&
          !ONGOING.some((item) => item.slug === slug)
      )
      const routes = [
        ...new Set([
          ...GATED_CASE_STUDY_ROUTES,
          UNKNOWN_CASE_STUDY,
          ...unpublished.map((slug) => `${REALISATIONS}/${slug}`),
        ]),
      ]
      for (const route of routes) {
        const page = await fetchPage(route)
        const signature = assertNotFoundDocument(page)
        expect(page.status, `${route} must be a 404`).toBe(404)
        expect(
          signature.heading,
          `${route} must serve the branded 404`
        ).toMatch(/introuvable/i)
      }
    }
  )

  it("keeps every unpublished or unknown fiche out of reach, including before the first published member", async () => {
    const publicSlugs = new Set(
      [...PUBLISHED, ...ONGOING].map((item) => item.slug)
    )
    const unpublished = ALL_PROJECT_SLUGS.filter(
      (slug) => !publicSlugs.has(slug)
    )
    const routes = [
      ...new Set([
        ...GATED_CASE_STUDY_ROUTES,
        UNKNOWN_CASE_STUDY,
        ...unpublished.map((slug) => `${REALISATIONS}/${slug}`),
      ]),
    ]
    for (const route of routes) {
      const page = await fetchPage(route)
      const signature = assertNotFoundDocument(page)
      expect(page.status, `${route} must be a 404`).toBe(404)
      expect(signature.heading, `${route} must serve the branded 404`).toMatch(
        /introuvable/i
      )
    }
  })

  it.runIf(PUBLISHED.length === 1)(
    "opens the detail family at exactly ONE published member",
    async () => {
      const page = await fetchPage(`${REALISATIONS}/${PUBLISHED[0].slug}`)
      expect(page.status, "the single published fiche is public").toBe(200)
      assertCanonicalDocument(page)
    }
  )
})

/**
 * /realisations and the fiche — the conditional « Chantiers en cours » band
 * and the ongoing fiche (#156/#162).
 *
 * The band sits above the completed grid (or fallback), shows every ongoing
 * record newest first, and is never filtered by ?domaine=. The fiche shows
 * « En cours » as a word in its metadata, omits Résultats, and links related
 * completed Réalisations only.
 */
describe(`réalisations — Chantiers en cours (#156/#162) (${scenario.name})`, () => {
  it("renders the ongoing band above the completed grid or fallback only when an ongoing record is published", async () => {
    const { main } = await fetchOpen()
    const band = ongoingBand(main)

    if (!HAS_ONGOING) {
      expect(
        band,
        "no ongoing record published → no Chantiers en cours band"
      ).toBeNull()
      expect(textOf(main)).not.toContain("Chantiers en cours")
      return
    }

    expect(band, "the index renders the conditional band").not.toBeNull()
    const ongoing = band as HTMLElement
    const sections = sectionsOf(main)
    expect(
      sections[1],
      "the band sits above the completed grid or fallback"
    ).toBe(ongoing)
    expect(sections.indexOf(ongoing)).toBeLessThan(
      sections.indexOf(completedBand(main))
    )

    expect(ongoing.getAttribute("data-tone")).toBe("surface")
    expect(ongoing.getAttribute("aria-labelledby")).toBe(
      "realisations-chantiers"
    )
    const eyebrow = ongoing.querySelector('[data-slot="section-band-eyebrow"]')
    expect(textOf(eyebrow as HTMLElement)).toBe("Réalisations")
    const claim = ongoing.querySelector('[data-slot="section-band-claim"]')
    expect(claim?.tagName).toBe("H2")
    expect(textOf(claim as HTMLElement)).toBe("Chantiers en cours")
    expect(claim?.getAttribute("id")).toBe("realisations-chantiers")

    expect(ongoing.querySelector('[data-slot="tile-grid"]')).toBeNull()
    const carousel = ongoing.querySelector('[data-slot="card-carousel"]')
    expect(carousel, "the band uses the shared CardCarousel").not.toBeNull()
    expect(carousel?.getAttribute("aria-label")).toBe(
      "Chantiers en cours — cartes"
    )
    expect(carousel?.getAttribute("role")).toBe("region")
    expect(carousel?.getAttribute("aria-roledescription")).toBe("carrousel")
    const cards = ongoing.querySelectorAll('[data-slot="feature-card"]')
    expect(cards).toHaveLength(ONGOING.length)
    expect(
      [...cards].map((card) =>
        textOf(
          card.querySelector('[data-slot="feature-card-title"]') as HTMLElement
        )
      ),
      "the index shows every ongoing record, newest first"
    ).toEqual(ONGOING_TITLES)

    cards.forEach((card, index) => {
      const expected = ONGOING[index]
      const eyebrowText = textOf(
        card.querySelector('[data-slot="feature-card-eyebrow"]') as HTMLElement
      )
      expect(eyebrowText).toContain("En cours")
      expect(eyebrowText).toContain(expected.domaineTitre)
      expect(eyebrowText).toContain(expected.lieu)
      expect(eyebrowText).toContain(String(expected.annee))

      const actions = [
        ...card.querySelectorAll('[data-slot="feature-card-actions"] a'),
      ]
      expect(actions, "an ongoing card exposes two real routes").toHaveLength(2)
      expect(textOf(actions[0])).toBe("Voir le chantier")
      expect(textOf(actions[0])).not.toContain("Voir la réalisation")
      expect(actions[0].getAttribute("href")).toBe(
        `${REALISATIONS}/${expected.slug}`
      )
      expect(actions[0].getAttribute("data-variant")).toBe("primary")
      expect(actions[0].getAttribute("aria-label")).toBe(
        `Voir le chantier : ${expected.title}`
      )
      expect(textOf(actions[1])).toBe("Nous contacter")
      expect(actions[1].getAttribute("href")).toBe("/contact")
      expect(actions[1].getAttribute("data-variant")).toBe("secondary")
      expect(card.querySelector("progress, meter")).toBeNull()
      expect(textOf(card)).not.toMatch(/\d+\s*%|progression|avancement/i)
      expect(
        card.querySelector(
          '[data-slot="feature-card-media"] svg[aria-hidden="true"]'
        )
      ).not.toBeNull()
    })

    const dots = ongoing.querySelectorAll('[data-slot="card-carousel-dot"]')
    if (ONGOING.length > 1) {
      expect(dots).toHaveLength(ONGOING.length)
      expect(dots[0].getAttribute("aria-current")).toBe("true")
      expect(
        ongoing
          .querySelector('[data-slot="card-carousel-prev"]')
          ?.hasAttribute("disabled")
      ).toBe(true)
    } else {
      expect(dots).toHaveLength(0)
    }

    // No progress bar, percentage, unverified completion date, result or
    // testimonial renders in the band.
    expect(ongoing.querySelectorAll("progress, meter")).toHaveLength(0)
    expect(textOf(ongoing)).not.toMatch(/\d+\s*%/)
    expect(textOf(ongoing)).not.toContain("Livraison prévue")
    expect(ongoing.querySelectorAll("blockquote, q")).toHaveLength(0)
    expect(textOf(ongoing)).not.toContain("Résultats")
    for (const expected of ONGOING) {
      if (expected.expectedCompletion !== undefined) {
        expect(
          textOf(ongoing),
          "expectedCompletion is never rendered as a public date"
        ).not.toContain(String(expected.expectedCompletion))
      }
    }
  })

  it("keeps ?domaine= filtering on completed Réalisations only", async () => {
    const { main } = await fetchOpen()
    const nav = main.querySelector('nav[aria-label="Filtrer par domaine"]')

    for (const ongoing of ONGOING) {
      if (TABS.length < 2 || TABS.includes(ongoing.domaine)) continue
      const filtered = assertCanonicalDocument(
        await fetchPage(`${REALISATIONS}?domaine=${ongoing.domaine}`)
      )
      expect(
        completedBand(filtered.main).querySelectorAll(
          '[data-slot="feature-card"]'
        ),
        "an ongoing-only Domaine is not a filter: the completed set stays full"
      ).toHaveLength(PUBLISHED.length)
      expect(
        textOf(
          filtered.main.querySelector(
            'nav[aria-label="Filtrer par domaine"] a[aria-current="page"]'
          ) as HTMLElement
        )
      ).toBe("Tous")
      expect(
        ongoingBand(filtered.main)?.querySelectorAll(
          '[data-slot="feature-card"]'
        )
      ).toHaveLength(ONGOING.length)
    }

    if (TABS.length < 2) {
      for (const ongoing of ONGOING) {
        const filtered = assertCanonicalDocument(
          await fetchPage(`${REALISATIONS}?domaine=${ongoing.domaine}`)
        )
        expect(
          ongoingBand(filtered.main)?.querySelectorAll(
            '[data-slot="feature-card"]'
          )
        ).toHaveLength(ONGOING.length)
      }
      expect(nav).toBeNull()
    }
  })

  it.runIf(HAS_ONGOING)(
    "renders the ongoing fiche with Statut En cours, a start year, no Résultats, no progress figure and completed-only related fiches",
    async () => {
      for (const expected of ONGOING) {
        const page = await fetchPage(`${REALISATIONS}/${expected.slug}`)
        expect(page.status, `${expected.slug} must be served`).toBe(200)
        const canonical = assertCanonicalDocument(page)
        const main = canonical.main

        expect(main.querySelectorAll("h1")).toHaveLength(1)
        expect(textOf(main.querySelector("h1") as HTMLElement)).toBe(
          expected.title
        )
        const breadcrumb = main.querySelector('[data-slot="breadcrumb"]')
        expect(
          breadcrumb,
          "the ongoing fiche opens on its breadcrumb"
        ).not.toBeNull()

        const header = sectionByLabel(main, "fiche-titre")
        expect(
          header,
          "the fiche carries the section-band header"
        ).not.toBeNull()
        expect(
          textOf(
            header!.querySelector(
              '[data-slot="section-band-eyebrow"]'
            ) as HTMLElement
          )
        ).toBe(expected.domaineTitre)

        // Meta spec list: the four completed labels plus Statut → En cours,
        // and the start-year label for an ongoing record.
        const specs = header!.querySelector(
          '[data-slot="spec-list"]'
        ) as HTMLElement
        expect(
          specs,
          "the header band carries the meta spec list"
        ).not.toBeNull()
        const specItems = specs.querySelectorAll('[data-slot="spec-item"]')
        expect(specItems).toHaveLength(5)
        expect(
          specItems.map((item) =>
            textOf(item.querySelector("dt") as HTMLElement)
          )
        ).toEqual([
          "Maître d’ouvrage",
          "Lieu",
          "Année de démarrage",
          "Statut",
          "Domaines",
        ])
        const specText = textOf(specs)
        expect(specText).toContain("Communicable sur demande")
        expect(specText).toContain(expected.lieu)
        expect(specText).toContain(String(expected.annee))
        expect(specText).toContain("En cours")
        expect(specText).toContain(expected.domaineTitre)

        // Body: Contexte and Solution only; the Résultats body never renders
        // for an ongoing record, even though the fiche has body sections.
        const bodies = main.querySelectorAll('[data-slot="text-with-media"]')
        expect(
          [...bodies].map((body) =>
            textOf(body.querySelector("h2") as HTMLElement)
          )
        ).toEqual(["Contexte", "Solution"])
        expect(main.querySelector("#fiche-resultats")).toBeNull()
        expect(main.querySelector("#fiche-contexte")).not.toBeNull()
        expect(main.querySelector("#fiche-solution")).not.toBeNull()

        // No progress bar, percentage, unverified completion date, result or
        // testimonial ever renders for an en-cours record.
        expect(
          main.querySelectorAll("progress, meter, blockquote, q")
        ).toHaveLength(0)
        const text = textOf(main)
        expect(text).not.toMatch(/\d+\s*%|progression|avancement/i)
        expect(text).not.toContain("Livraison prévue")
        expect(text).not.toContain("Résultats")
        if (expected.expectedCompletion !== undefined) {
          expect(
            text,
            "expectedCompletion stays out of the public copy"
          ).not.toContain(String(expected.expectedCompletion))
        }

        // SEO description names a Chantier en cours, never a Réalisation.
        expect(canonical.description).toContain("Chantier en cours HAY2010")
        expect(canonical.description).not.toContain("Réalisation HAY2010")

        // Related fiches are completed Réalisations only.
        const expectedRelated = PUBLISHED.filter(
          (other) => other.domaine === expected.domaine
        ).slice(0, 3)
        const relatedBand = sectionByLabel(main, "fiche-liees")
        if (expectedRelated.length === 0) {
          expect(relatedBand, "no completed match → no related band").toBeNull()
          expect(main.querySelector('[data-slot="card-carousel"]')).toBeNull()
          expect(main.querySelector('[data-slot="feature-card"]')).toBeNull()
        } else {
          expect(relatedBand).not.toBeNull()
          const relatedCards = relatedBand!.querySelectorAll(
            '[data-slot="feature-card"]'
          )
          expect(
            [...relatedCards].map((card) =>
              textOf(
                card.querySelector(
                  '[data-slot="feature-card-title"]'
                ) as HTMLElement
              )
            )
          ).toEqual(expectedRelated.map((item) => item.title))
          expect(
            [...relatedCards].map((card) =>
              card
                .querySelector(
                  '[data-slot="feature-card-actions"] a[data-variant="primary"]'
                )
                ?.getAttribute("href")
            )
          ).toEqual(
            expectedRelated.map((item) => `${REALISATIONS}/${item.slug}`)
          )
          for (const other of ONGOING) {
            expect(
              textOf(relatedBand as HTMLElement),
              "an ongoing record never appears as a related Réalisation"
            ).not.toContain(other.title)
          }
        }
      }
    }
  )

  it("serves the branded 404 for /realisations/en-cours: no new route exists", async () => {
    const page = await fetchPage("/realisations/en-cours")
    expect(page.status, "/realisations/en-cours must not exist").toBe(404)
    assertNotFoundDocument(page)
  })
})

describe(`réalisations — metadata, sitemap and data (${scenario.name})`, () => {
  it("exposes the decided index metadata, one canonical URL and no excluded structured data", async () => {
    const canonical = await fetchOpen()
    const page = canonical.page

    expect(canonical.title).toBe(TITLE)
    expect(canonical.description).toBe(DESCRIPTION)
    expect(page.document.querySelectorAll("title")).toHaveLength(1)
    expect(canonical.description.length).toBeGreaterThanOrEqual(120)
    expect(canonical.description.length).toBeLessThanOrEqual(170)
    expect(isFrench(canonical.title)).toBe(true)
    expect(isFrench(canonical.description)).toBe(true)
    expect(canonical.title).not.toMatch(/HAY2010 — HAY2010/)
    expect(canonical.description).not.toMatch(GATED_CLAIM)

    const robots =
      page.document
        .querySelector('meta[name="robots"]')
        ?.getAttribute("content") ?? ""
    expect(robots.toLowerCase()).not.toContain("noindex")

    const canonicalHref = page.document
      .querySelector('link[rel="canonical"]')
      ?.getAttribute("href")
    expect(canonicalHref, "the index declares its canonical URL").toBe(
      "https://hay2010.ma/realisations"
    )

    const graphs = page.document.querySelectorAll(
      'script[type="application/ld+json"]'
    )
    expect(graphs, "exactly one @graph block").toHaveLength(1)
    // #158 adds no structured-data type (SEO §9: no ItemList/CreativeWork/
    // Review without evidenced catalogue data).
    expect(graphs[0].text).not.toMatch(
      /"@type"\s*:\s*"(?:ItemList|CreativeWork|Review|AggregateRating|LocalBusiness|JobPosting|BreadcrumbList)"/
    )

    for (const route of scenario.openRoutes) {
      if (route === REALISATIONS) continue
      const other = await fetchPage(route)
      expect(other.status, `${route} must be served`).toBe(200)
      const otherTitle =
        other.document.querySelector("title")?.text.trim() ?? ""
      const otherDescription =
        other.document
          .querySelector('meta[name="description"]')
          ?.getAttribute("content")
          ?.trim() ?? ""
      expect(
        otherTitle,
        `title of ${route} collides with Réalisations`
      ).not.toBe(canonical.title)
      expect(
        otherDescription,
        `description of ${route} collides with Réalisations`
      ).not.toBe(canonical.description)
    }
  })

  it("lists only the published fiches in the sitemap and never links a gated one from the shell", async () => {
    const paths = await fetchSitemapPaths()
    const expectedFiches = scenario.sitemapPaths
      .filter((path) => path.startsWith("/realisations/"))
      .sort()
    expect(
      paths.filter((path) => path.startsWith("/realisations/")).sort(),
      "the sitemap lists exactly the published fiche routes"
    ).toEqual(expectedFiches)
    expect(expectedFiches).toEqual(
      [...PUBLISHED, ...ONGOING]
        .map((item) => `${REALISATIONS}/${item.slug}`)
        .sort()
    )

    for (const route of scenario.openRoutes) {
      const page = await fetchPage(route)
      expect(page.status, `${route} must be served`).toBe(200)
      const { header, footer } = assertCanonicalDocument(page)
      for (const surface of [header, footer]) {
        expect(
          hrefsIn(surface).filter((href) => /^\/realisations\/.+/u.test(href)),
          `no fiche link from the shell of ${route}`
        ).toEqual([])
      }
    }
  })

  it("keeps the case-study family out of the shell navigation/footer in every scenario", async () => {
    const page = await fetchPage("/")
    const { header, footer } = assertCanonicalDocument(page)
    for (const surface of [header, footer]) {
      expect(
        hrefsIn(surface).filter((href) => /^\/realisations\/.+/u.test(href))
      ).toEqual([])
    }
  })
})

describe(`réalisations — call to action primitive (${scenario.name})`, () => {
  it("renders its actions as text-only anchor Buttons", async () => {
    const { main } = await fetchOpen()
    const ctas = main.querySelectorAll("a[data-slot='button']")
    expect(
      ctas.length,
      "the Trame must keep its calls to action"
    ).toBeGreaterThan(0)

    for (const cta of ctas) {
      const label = textOf(cta)
      expect(label.length).toBeGreaterThan(0)
      // ADR-0009 §4: filled/outline CTAs are text-only; the trailing vector
      // arrow belongs to text links, rows and tiles.
      expect(
        cta.querySelector('svg[data-icon="inline-end"]'),
        `« ${label} » is a text-only CTA`
      ).toBeNull()
    }

    // The tab switch is typographic: those links never take the Button chrome.
    for (const tab of main.querySelectorAll('[data-slot="tab-switch"] a')) {
      expect(tab.getAttribute("data-slot")).not.toBe("button")
    }
  })

  it("puts the inverse primary on the near-black closing band", async () => {
    const { main } = await fetchOpen()
    const closing = sectionsOf(main)[sectionsOf(main).length - 1]
    const closingCta = closing.querySelector("a[data-slot='button']")
    expect(closingCta, "the closing CTA renders").not.toBeNull()
    expect(closingCta?.getAttribute("href")).toBe("/contact")
    expect(closingCta?.getAttribute("data-variant")).toBe("primary")
    expect(closingCta?.getAttribute("data-tone")).toBe("inverse")
  })
})

describe(`réalisations — fluid layout and type (${scenario.name})`, () => {
  it("shares the Accueil page shell across every band and keeps rules on the block axis", async () => {
    const page = await fetchPage(REALISATIONS)
    const canonical = assertCanonicalDocument(page)
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")
    const sections = sectionsOf(canonical.main)
    const shells = bandShells(sections)

    expect(
      sections,
      "the Trame keeps its three fixed bands plus the conditional Chantiers en cours band (#156/#162)"
    ).toHaveLength(SECTION_COUNT)
    expect(shells, "every band renders one inner shell").toHaveLength(
      sections.length
    )

    const common = commonTokens(shells)
    const declarationsOf = (token: string) =>
      declarationsFor(css, token).join(";")

    const container = [...common].find((token) =>
      /(?:max-width|max-inline-size)\s*:\s*var\(--container-page\)/.test(
        declarationsOf(token)
      )
    )
    expect(
      container,
      "every band is capped by the 1440 px page width"
    ).toBeDefined()

    const gutter = [...common].find((token) =>
      /padding-inline\s*:\s*var\(--spacing-gutter\)/.test(declarationsOf(token))
    )
    expect(gutter, "every band uses the fluid horizontal gutter").toBeDefined()

    const rhythm = [...common].find((token) =>
      /padding-block\s*:\s*var\(--spacing-section\)/.test(declarationsOf(token))
    )
    expect(rhythm, "every band uses the shared section rhythm").toBeDefined()

    const centered = [...common].find((token) =>
      /margin-inline\s*:\s*auto/.test(declarationsOf(token))
    )
    expect(centered, "the shell is centred on the page").toBeDefined()

    // Accueil is the reference: the same container and gutter utilities are in
    // use there, so the pages align horizontally at every viewport.
    const homePage = await fetchPage("/")
    const homeMain = assertCanonicalDocument(homePage).main
    const homeShells = homeMain
      .querySelectorAll("section")
      .filter((section) => section.querySelector("h2") !== null)
      .map((section) => elementChildren(section)[0])
      .filter((child): child is HTMLElement => Boolean(child))
    const homeCommon = commonTokens(homeShells)
    for (const token of [container, gutter, centered] as string[]) {
      expect(
        homeCommon.has(token),
        `Accueil must share the « ${token} » shell`
      ).toBe(true)
    }

    for (const token of sections.flatMap((section) => tokensOf(section))) {
      expect(token, "a band must use a logical block-axis rule").not.toMatch(
        /^border-(?:t|b|l|r)(?:-|$)/
      )
    }
  })

  it("keeps body copy on the fluid type scale, never below the 15 px floor", async () => {
    const page = await fetchPage(REALISATIONS)
    const canonical = assertCanonicalDocument(page)
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")
    const variables = cssVariables(css)
    const prose = bodyCopy(canonical.main)

    expect(prose.length, "the page must keep its prose").toBeGreaterThanOrEqual(
      3
    )
    for (const element of prose) {
      const sizes = fontSizesOf(element, css, variables)
      expect(
        sizes.length,
        "body copy must declare its size role"
      ).toBeGreaterThan(0)
      for (const size of sizes) {
        expect(size, "a body font size must resolve to a length").not.toBeNull()
        expect(
          size,
          `${element.tagName} body copy renders below the 15 px floor`
        ).toBeGreaterThanOrEqual(15)
      }
    }
  })

  it("keeps the type scale rem-bounded so it grows with the reader's font size", async () => {
    const page = await fetchPage(REALISATIONS)
    const css = (await fetchStylesheets(page))
      .map((stylesheet) => stylesheet.text)
      .join("\n")
    const variables = cssVariables(css)

    for (const name of [
      "--text-display",
      "--text-title",
      "--text-title-sm",
      "--text-lead",
      "--text-copy",
      "--text-heading",
    ]) {
      const value = variables.get(name)
      expect(value, `${name} must be part of the served theme`).toBeDefined()
      const parts = /^clamp\(\s*([^,]+),\s*([^,]+),\s*([^)]+)\)$/.exec(
        value ?? ""
      )
      expect(parts, `${name} must interpolate`).not.toBeNull()
      expect(parts?.[1].trim(), `${name} lower bound must be rem`).toMatch(
        /rem$/
      )
      expect(parts?.[3].trim(), `${name} upper bound must be rem`).toMatch(
        /rem$/
      )
      expect(
        parts?.[2].trim(),
        `${name} preferred value must mix rem with vw`
      ).toMatch(/rem/)
    }
  })

  it("does not bring back the retired decorative section indexes", async () => {
    const canonical = await fetchOpen()
    const numbers = canonical.main
      .querySelectorAll("[aria-hidden]")
      .filter(
        (element) =>
          element.getAttribute("aria-hidden") === "true" &&
          /^\d{2}$/.test(textOf(element))
      )
    expect(
      numbers,
      "#156 replaces the numbered credentials bands with the fixed Trame"
    ).toHaveLength(0)
  })
})
