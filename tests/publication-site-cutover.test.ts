import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { getContentSource } from "../lib/content"
import {
  DOMAINE_BLOCKER_CODES,
  REALISATION_BLOCKER_CODES,
  RUBRIQUE_BLOCKER_CODES,
  rubriqueSubject,
} from "../lib/content/publication-decision"
import { getPublicationReader } from "../lib/content/publication-reading"
import { RuntimeConfigError } from "../lib/runtime-config"
import {
  getDomaineDecision,
  getDomainePublicationView,
  getPublishedDomain,
  getPublishedDomains,
} from "../lib/site/domaines"
import {
  getPublishedCaseStudies,
  getPublishedCaseStudy,
  getRealisationPublicationView,
} from "../lib/site/projects"
import { resolveRouteGate } from "../lib/site/route-gate"
import {
  getPublishedNavigation,
  getPublishedRubriques,
  getPublishedUtilities,
  getRubrique,
  getRubriqueDecision,
  getRubriquePublicationView,
  rubriquePublicationSubject,
} from "../lib/site/rubriques"

const ENV_KEYS = [
  "CONTENT_SOURCE",
  "CONTENT_SCENARIO",
  "DATABASE_URL",
  "PAYLOAD_SECRET",
  "BETTER_AUTH_SECRET",
  "NEXT_PUBLIC_SERVER_URL",
] as const

let savedEnv: Record<string, string | undefined> = {}

beforeAll(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]))
  process.env.CONTENT_SOURCE = "fixture"
  process.env.CONTENT_SCENARIO = "p1-gates-closed"
})

afterAll(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key]
    else process.env[key] = savedEnv[key]
  }
})

describe("rubriques seam cutover (#205)", () => {
  it("returns a public filtered page for an open rubrique and null page for a closed one", async () => {
    const accueil = await getRubriquePublicationView("accueil")
    expect(accueil.decision).toEqual({ status: "public" })
    expect(accueil.page).not.toBeNull()
    expect(accueil.page?.title).toBeTruthy()
    const hero = accueil.page?.blocks.find((block) => block.kind === "hero")
    expect(hero?.kind).toBe("hero")
    if (hero?.kind === "hero") {
      const hrefs = hero.links.map((link) => link.href)
      expect(hrefs).toContain("/realisations")
      expect(hrefs).toContain("/contact")
      expect(hrefs).not.toContain("/references-et-partenaires")
    }

    const aPropos = await getRubriquePublicationView("a-propos")
    expect(aPropos.decision.status).toBe("not-public")
    if (aPropos.decision.status === "not-public") {
      expect(aPropos.decision.blockers.map((blocker) => blocker.code)).toContain(
        RUBRIQUE_BLOCKER_CODES.scenarioClosed
      )
    }
    expect(aPropos.page).toBeNull()
  })

  it("keeps decision, subject and registry lookup surfaces stable", async () => {
    expect(await getRubriqueDecision("accueil")).toEqual({ status: "public" })
    const closed = await getRubriqueDecision("a-propos")
    expect(closed.status).toBe("not-public")

    expect(rubriquePublicationSubject("contact")).toEqual(
      rubriqueSubject("contact")
    )
    expect(getRubrique("contact").href).toBe("/contact")
    expect(() => getRubrique("inconnue" as never)).toThrow(/Unknown rubrique key/)
  })

  it("derives published rubriques, navigation and utilities in registry order from the reader", async () => {
    expect((await getPublishedRubriques()).map((entry) => entry.key)).toEqual([
      "accueil",
      "domaines-activite",
      "realisations",
      "contact",
      "carrieres",
      "mentions-legales",
      "politique-de-confidentialite",
    ])

    expect(await getPublishedNavigation()).toEqual([
      { key: "accueil", label: "Accueil", href: "/" },
      {
        key: "domaines-activite",
        label: "Domaines d’activité",
        href: "/domaines-activite",
      },
      { key: "realisations", label: "Réalisations", href: "/realisations" },
      { key: "contact", label: "Contact", href: "/contact" },
    ])

    expect(await getPublishedUtilities()).toEqual([
      { key: "carrieres", label: "Carrières", href: "/carrieres" },
      {
        key: "mentions-legales",
        label: "Mentions légales",
        href: "/mentions-legales",
      },
      {
        key: "politique-de-confidentialite",
        label: "Politique de confidentialité",
        href: "/politique-de-confidentialite",
      },
    ])
  })

  it("binds a fresh runtime reader outside a render pass and reads the active fixture source", async () => {
    const first = getPublicationReader()
    const second = getPublicationReader()
    expect(first).not.toBe(second)

    const accueil = await first.read({ family: "rubrique", key: "accueil" })
    expect(accueil.status).toBe("public")
    if (accueil.status !== "public") throw new Error("expected public")
    const hero = accueil.document.blocks.find((block) => block.kind === "hero")
    expect(hero?.kind).toBe("hero")
    if (hero?.kind === "hero") {
      expect(hero.links.map((link) => link.href)).not.toContain(
        "/references-et-partenaires"
      )
    }

    const closed = await first.read({
      family: "rubrique",
      key: "references-et-partenaires",
    })
    expect(closed.status).toBe("not-public")
    expect("document" in closed).toBe(false)
  })
})

describe("domaines and réalisations seam cutover (#206)", () => {
  it("lists public domaines in canonical CDC order from one family snapshot read", async () => {
    const source = await getContentSource()
    const domainsSpy = vi.spyOn(source, "readDomaineSnapshots")
    const rubriquesSpy = vi.spyOn(source, "readRubriqueSnapshots")
    const legacySpies = [
      vi.spyOn(source, "listPublishedDomains"),
      vi.spyOn(source, "getDomain"),
      vi.spyOn(source, "getDomainPublishState"),
    ]
    try {
      const domains = await getPublishedDomains()

      expect(domains.map((domain) => domain.slug)).toEqual([
        "installations-electriques",
        "infrastructures-reseaux-electriques",
      ])
      expect(
        domainsSpy,
        "the domain listing reads the whole family snapshot once"
      ).toHaveBeenCalledTimes(1)
      expect(
        rubriquesSpy,
        "hidden-link filtering shares one rubrique snapshot read"
      ).toHaveBeenCalledTimes(1)
      for (const spy of legacySpies) {
        expect(
          spy,
          "the domain listing must not read legacy per-item methods"
        ).not.toHaveBeenCalled()
      }
    } finally {
      for (const spy of [domainsSpy, rubriquesSpy, ...legacySpies]) {
        spy.mockRestore()
      }
    }
  })

  it("filters raw fixture DomainDocument block links through the reader", async () => {
    const source = await getContentSource()
    const rawInstallations = await source.readDomaineSnapshots(
      "installations-electriques"
    )
    const rawHero = rawInstallations[0]?.document?.blocks.find(
      (block) => block.kind === "hero"
    )
    expect(rawHero?.kind).toBe("hero")
    if (rawHero?.kind === "hero") {
      expect(rawHero.links.map((link) => link.href)).toContain(
        "/references-et-partenaires"
      )
    }

    const view = await getDomainePublicationView("installations-electriques")
    expect(view.decision).toEqual({ status: "public" })
    expect(view.domain).not.toBeNull()
    const hero = view.domain?.blocks.find((block) => block.kind === "hero")
    expect(hero?.kind).toBe("hero")
    if (hero?.kind === "hero") {
      expect(hero.links.map((link) => link.href)).toEqual(["/contact"])
    }
    const contactCta = view.domain?.blocks.find(
      (block) => block.kind === "contact-cta"
    )
    expect(contactCta?.kind).toBe("contact-cta")
    if (contactCta?.kind === "contact-cta") {
      expect(contactCta.link?.href).toBe("/contact")
    }
  })

  it("returns blockers without a domain document for a not-public Domaine and throws for unknown slugs", async () => {
    const closed = await getDomainePublicationView("eclairage-public")
    expect(closed.decision.status).toBe("not-public")
    if (closed.decision.status === "not-public") {
      expect(closed.decision.blockers.map((blocker) => blocker.code)).toEqual([
        DOMAINE_BLOCKER_CODES.scenarioClosed,
      ])
    }
    expect(closed.domain).toBeNull()
    expect(await getPublishedDomain("eclairage-public")).toBeNull()
    expect(await getPublishedDomain("inconnu")).toBeNull()
    expect(await getDomaineDecision("eclairage-public")).toEqual(closed.decision)

    await expect(getDomainePublicationView("inconnu")).rejects.toThrow(
      /Unknown domaine slug/
    )
  })

  it("delegates Réalisation listings to one family snapshot read and keeps not-public views document-free", async () => {
    const source = await getContentSource()
    const realisationsSpy = vi.spyOn(source, "readRealisationSnapshots")
    const legacySpies = [
      vi.spyOn(source, "listCaseStudies"),
      vi.spyOn(source, "getCaseStudy"),
      vi.spyOn(source, "getCaseStudyPublishState"),
      vi.spyOn(source, "hasPublishedCaseStudy"),
    ]
    try {
      expect(await getPublishedCaseStudies()).toEqual([])
      expect(
        realisationsSpy,
        "the Réalisation listing reads the whole family snapshot once"
      ).toHaveBeenCalledTimes(1)
      for (const spy of legacySpies) {
        expect(
          spy,
          "the Réalisation listing must not read legacy per-item methods"
        ).not.toHaveBeenCalled()
      }
    } finally {
      realisationsSpy.mockRestore()
      for (const spy of legacySpies) spy.mockRestore()
    }

    const closed = await getRealisationPublicationView(
      "eclairage-public-rabat-sale-2024"
    )
    expect(closed?.decision.status).toBe("not-public")
    if (closed?.decision.status === "not-public") {
      expect(closed.decision.blockers.map((blocker) => blocker.code)).toEqual([
        REALISATION_BLOCKER_CODES.scenarioClosed,
      ])
    }
    expect(closed?.project).toBeNull()
    expect(
      await getRealisationPublicationView("eclairage-public-rabat-sale-2024")
        .then((view) => view?.project ?? null)
    ).toBeNull()
    expect(await getPublishedCaseStudy("eclairage-public-rabat-sale-2024")).toBeNull()
    expect(await getRealisationPublicationView("slug-inconnu")).toBeNull()
    expect(await getRealisationPublicationView("malformed slug")).toBeNull()
  })
})

describe("route gate cutover (#205)", () => {
  it("delegates fixture scenario rules to the rules seam", async () => {
    expect(await resolveRouteGate("/contact")).toBe("deferred")
    expect(await resolveRouteGate("/a-propos")).toBe("closed")
    expect(await resolveRouteGate("/references-et-partenaires")).toBe("closed")
    expect(await resolveRouteGate("/actualites")).toBe("closed")
    expect(await resolveRouteGate("/domaines-activite/installations-electriques")).toBe(
      "deferred"
    )
    expect(await resolveRouteGate("/domaines-activite/eclairage-public")).toBe(
      "closed"
    )
    expect(await resolveRouteGate("/domaines-activite/inconnu")).toBe("closed")
    expect(await resolveRouteGate("/realisations/projet-a")).toBe("closed")
    expect(await resolveRouteGate("/realisations/a b")).toBe("unknown")
    expect(await resolveRouteGate("/inconnu")).toBe("unknown")
  })

  it("uses the production rules set in CMS mode without reading publication state", async () => {
    process.env.CONTENT_SOURCE = "cms"
    process.env.DATABASE_URL = "postgres://user:password@127.0.0.1:5432/hay2010"
    process.env.PAYLOAD_SECRET =
      "payload-secret-0123456789-abcdefghijklmnopqrstuvwxyz"
    process.env.BETTER_AUTH_SECRET =
      "better-auth-secret-9876543210-zyxwvutsrqponmlkjihgfedcba"
    process.env.NEXT_PUBLIC_SERVER_URL = "https://hay2010.ma"

    expect(await resolveRouteGate("/contact")).toBe("deferred")
    expect(await resolveRouteGate("/references-et-partenaires")).toBe("closed")
    expect(await resolveRouteGate("/actualites")).toBe("closed")
    expect(await resolveRouteGate("/mentions-legales")).toBe("deferred")
    expect(await resolveRouteGate("/domaines-activite/eclairage-public")).toBe(
      "deferred"
    )
    expect(await resolveRouteGate("/domaines-activite/energies-renouvelables")).toBe(
      "closed"
    )
    expect(await resolveRouteGate("/domaines-activite/inconnu")).toBe("closed")
    expect(await resolveRouteGate("/realisations/projet-a")).toBe("deferred")
    expect(await resolveRouteGate("/realisations/a b")).toBe("unknown")
    expect(await resolveRouteGate("/realisations/x?y")).toBe("unknown")
  })

  it("propagates RuntimeConfigError from policy resolution and closes unknown domains first", async () => {
    process.env.CONTENT_SOURCE = "inconnu"

    await expect(resolveRouteGate("/contact")).rejects.toBeInstanceOf(
      RuntimeConfigError
    )
    // Unknown Domaine slugs close before the decision and never read config.
    expect(await resolveRouteGate("/domaines-activite/inconnu")).toBe("closed")
    // Malformed Réalisation slugs stay unknown before the decision.
    expect(await resolveRouteGate("/realisations/a b")).toBe("unknown")
  })
})
