import { describe, expect, it } from "vitest"

import { assertCanonicalDocument, fetchPage, textOf } from "./helpers"
import { scenario } from "./scenarios"

/**
 * Carte de présence mapped Réalisations over HTTP (#228, ADR-0014).
 *
 * Verifies the rendered HTML & accessible « Liste des implantations » on both
 * Accueil (`/`) and Contact (`/contact`):
 * - on `p1` (and other unmapped scenarios): only the Rabat Siège social row
 *   renders, with calm wording and zero project links inside the map;
 * - on `p1-presence-map`: every opted-in completed Tracé d'intervention renders
 *   with its Fiche Réalisation link, Mode nominatif shows the client name,
 *   Mode anonymisé omits it, pending media URLs never leak, and both the
 *   un-opted-in Réalisation and the Chantier en cours stay strictly excluded.
 */

const MAPPED_ROUTES = ["/", "/contact"] as const

describe(`Carte de présence over HTTP (${scenario.name})`, () => {
  for (const route of MAPPED_ROUTES) {
    it(`keeps Liste des implantations truthful and privacy-safe on ${route}`, async () => {
      const page = await fetchPage(route)
      expect(page.status).toBe(200)
      const { main } = assertCanonicalDocument(page)

      const mapRoot = main.querySelector('[data-slot="presence-map"]')
      expect(mapRoot, `presence map must render on ${route}`).not.toBeNull()

      // Zero forms, zero iframes, zero retired feature-card slots inside the map.
      for (const forbidden of [
        "form",
        "input",
        "textarea",
        "select",
        "iframe",
        '[data-slot="feature-card"]',
      ]) {
        expect(
          mapRoot!.querySelectorAll(forbidden),
          `unexpected ${forbidden} inside presence map`
        ).toHaveLength(0)
      }

      // Segmented filter (Tous · Siège social · Réalisations) is always available.
      const segmentFilter = mapRoot!.querySelector(
        '[data-slot="presence-map-segment-filter"]'
      )
      expect(segmentFilter, "segmented filter must render").not.toBeNull()
      const segmentButtons = segmentFilter!.querySelectorAll("button")
      expect(segmentButtons).toHaveLength(3)
      expect(segmentButtons.map((btn) => textOf(btn))).toEqual([
        "Tous",
        "Siège social",
        "Réalisations",
      ])
      expect(segmentButtons.map((btn) => btn.getAttribute("type"))).toEqual([
        "button",
        "button",
        "button",
      ])
      expect(
        segmentButtons.map((btn) => btn.getAttribute("aria-pressed"))
      ).toEqual(["true", "false", "false"])

      const domainFilters = mapRoot!.querySelector(
        '[data-slot="presence-map-domain-filters"]'
      )
      const viewRealisationsBtn = mapRoot!.querySelector(
        '[data-slot="presence-map-view-realisations"]'
      )
      const listItems = mapRoot!.querySelectorAll(".presence-map__list-item")
      const mapText = textOf(mapRoot!)
      const mapHtml = mapRoot!.innerHTML

      if (scenario.name === "p1-presence-map-single-domain") {
        // 2 mapped completed Réalisations (3 traces) in ONE domain:
        // - Domaine filter pills MUST stay hidden (requires >= 2 domains).
        // - Accueil auto-fits bounds; Contact opens on HQ + shows CTA.
        expect(domainFilters).toBeNull()
        expect(mapRoot!.getAttribute("data-mapped-count")).toBe("3")
        expect(mapRoot!.getAttribute("data-domain-count")).toBe("1")
        expect(mapRoot!.getAttribute("data-framing-mode")).toBe(
          route === "/contact" ? "hq-focus" : "auto-fit"
        )
        expect(mapRoot!.getAttribute("data-framing-bounds")).toBe(
          "-6.912,33.926,-6.834,34.021"
        )

        if (route === "/contact") {
          expect(viewRealisationsBtn).not.toBeNull()
          expect(textOf(viewRealisationsBtn!)).toBe(
            "Voir nos réalisations sur la carte"
          )
          expect(viewRealisationsBtn!.getAttribute("type")).toBe("button")
        } else {
          expect(viewRealisationsBtn).toBeNull()
        }

        expect(listItems).toHaveLength(4)
        expect(mapText).toContain("Siège social · 2 réalisations · 3 tracés")
        const traceIds = listItems
          .map((item) => item.getAttribute("data-location-id"))
          .filter((id): id is string => Boolean(id))
        expect(traceIds).toEqual([
          "eclairage-public-rabat-sale-2024:ave-mohammed-vi",
          "eclairage-public-rabat-sale-2024:ave-hassan-ii",
          "eclairage-public-temara-2022:temara-zone",
        ])
        expect(mapText).not.toMatch(/\+212|\btéléphone\b|\btél\.|horaires?/i)
        return
      }

      if (scenario.name !== "p1-presence-map") {
        // Zero mapped Réalisations (0 domains):
        // - Domaine filter pills hidden; Contact CTA hidden.
        // - Accueil defaults to Morocco view; Contact focuses HQ.
        expect(domainFilters).toBeNull()
        expect(viewRealisationsBtn).toBeNull()
        expect(mapRoot!.getAttribute("data-mapped-count")).toBe("0")
        expect(mapRoot!.getAttribute("data-domain-count")).toBe("0")
        expect(mapRoot!.getAttribute("data-framing-mode")).toBe(
          route === "/contact" ? "hq-focus" : "default-morocco"
        )
        expect(mapRoot!.getAttribute("data-framing-bounds")).toBeUndefined()
        expect(listItems).toHaveLength(1)
        expect(mapText).toContain("Siège social à Rabat")
        expect(mapText).toContain("Siège social — HAY2010")
        expect(
          mapRoot!.querySelectorAll('a[href^="/realisations/"]')
        ).toHaveLength(0)
        return
      }

      // Multi-domain (`p1-presence-map`): 3 domains, 4 traces.
      expect(domainFilters, "domain filter pills must render at >= 2 domains").not.toBeNull()
      const domainButtons = domainFilters!.querySelectorAll("button")
      expect(domainButtons.map((btn) => textOf(btn))).toEqual([
        "Tous les domaines",
        "Éclairage public",
        "Infrastructures et réseaux électriques",
        "Installations électriques",
      ])
      expect(
        domainButtons.map((btn) => btn.getAttribute("aria-pressed"))
      ).toEqual(["true", "false", "false", "false"])

      expect(mapRoot!.getAttribute("data-mapped-count")).toBe("4")
      expect(mapRoot!.getAttribute("data-domain-count")).toBe("3")
      expect(mapRoot!.getAttribute("data-framing-mode")).toBe(
        route === "/contact" ? "hq-focus" : "auto-fit"
      )
      expect(mapRoot!.getAttribute("data-framing-bounds")).toBe(
        "-7.619,33.588,-6.589,34.261"
      )

      if (route === "/contact") {
        expect(viewRealisationsBtn).not.toBeNull()
        expect(textOf(viewRealisationsBtn!)).toBe(
          "Voir nos réalisations sur la carte"
        )
        expect(viewRealisationsBtn!.getAttribute("type")).toBe("button")
      } else {
        expect(viewRealisationsBtn).toBeNull()
      }

      // 1 Siège social + 4 opted-in completed Tracés d'intervention:
      // - Avenue Mohammed VI (line, Rabat)
      // - Avenue Hassan II (line, Rabat)
      // - Postes MT/BT — Secteur nord (point, Kénitra, Mode anonymisé)
      // - Immeuble tertiaire — Casablanca (point, Casablanca, Mode nominatif)
      expect(listItems).toHaveLength(5)
      expect(mapText).toContain("Siège social · 3 réalisations · 4 tracés")

      const traceIds = listItems
        .map((item) => item.getAttribute("data-location-id"))
        .filter((id): id is string => Boolean(id))
      expect(traceIds).toEqual([
        "eclairage-public-rabat-sale-2024:ave-mohammed-vi",
        "eclairage-public-rabat-sale-2024:ave-hassan-ii",
        "postes-transformation-kenitra-2023:kenitra-postes",
        "cfo-cfa-casablanca-2024:casa-tertiaire",
      ])

      expect(mapText).toContain("Avenue Mohammed VI")
      expect(mapText).toContain("Avenue Hassan II")
      expect(mapText).toContain("Postes MT/BT — Secteur nord")
      expect(mapText).toContain("Immeuble tertiaire — Casablanca")

      // Mode nominatif displays authorised client name on the Rabat entry.
      expect(mapText).toContain("Maître d’ouvrage public")
      expect(mapText).toContain("Client privé")

      // Mode anonymisé entry (Kénitra) must NOT leak a client name.
      const kenitraItem = listItems.find(
        (item) =>
          item.getAttribute("data-location-id") ===
          "postes-transformation-kenitra-2023:kenitra-postes"
      )
      expect(kenitraItem).toBeDefined()
      expect(textOf(kenitraItem!)).not.toContain("Collectivité locale")

      // Direct Fiche Réalisation links in the accessible list.
      const ficheHrefs = mapRoot!
        .querySelectorAll('a[href^="/realisations/"]')
        .map((anchor) => anchor.getAttribute("href"))
      expect(ficheHrefs).toContain(
        "/realisations/eclairage-public-rabat-sale-2024"
      )
      expect(ficheHrefs).toContain(
        "/realisations/postes-transformation-kenitra-2023"
      )
      expect(ficheHrefs).toContain("/realisations/cfo-cfa-casablanca-2024")

      // Strictly exclude un-opted-in Réalisation and Chantier en cours.
      expect(ficheHrefs).not.toContain(
        "/realisations/eclairage-public-temara-2022"
      )
      expect(ficheHrefs).not.toContain(
        "/realisations/renovation-eclairage-public-rabat-en-cours"
      )
      expect(mapText).not.toContain("Secteur Témara (non affiché)")
      expect(mapText).not.toContain("Chantier en cours (exclu)")

      // Pending media filenames must never leak anywhere inside the map HTML.
      expect(mapHtml).not.toContain("map-ave-m6-pending")
      expect(mapHtml).not.toContain("map-kenitra-pending")
      expect(mapText).not.toMatch(/\+212|\btéléphone\b|\btél\.|horaires?/i)
    })
  }
})
