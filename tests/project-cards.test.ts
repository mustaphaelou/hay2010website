import { describe, expect, it } from "vitest"

import type { FeatureCardAction } from "../components/site/feature-card"
import type {
  CaseStudyDocument,
  DomainDocument,
  MediaId,
  MediaRecord,
} from "../lib/content/types"
import {
  createCaseStudyCardReader,
  type CaseStudyCardAction,
} from "../lib/site/project-cards"

function domain(
  slug: string,
  title: string,
  overrides: Partial<DomainDocument> = {}
): DomainDocument {
  return {
    slug,
    title,
    blocks: [],
    ...overrides,
  }
}

function caseStudy(
  slug: string,
  overrides: Partial<CaseStudyDocument> = {}
): CaseStudyDocument {
  return {
    slug,
    title: `Titre ${slug}`,
    service: "Service fallback",
    location: "Rabat",
    year: 2025,
    scope: `Périmètre ${slug}.`,
    ...overrides,
  }
}

function media(
  id: MediaId,
  overrides: Partial<MediaRecord> = {}
): MediaRecord {
  return {
    id,
    src: `/media/${id}.jpg`,
    alt: `Alt média ${id}`,
    width: 1200,
    height: 800,
    rights: {
      status: "cleared",
      basis: "company-owned",
      peoplePresent: false,
      releaseStatus: "not-required",
      clientMarks: false,
    },
    ...overrides,
  }
}

function createMemoryDeps(options: {
  projects?: readonly CaseStudyDocument[]
  domains?: readonly DomainDocument[]
  media?: Record<MediaId, MediaRecord | null>
  getMediaImpl?: (id: MediaId) => Promise<MediaRecord | null>
}) {
  const mediaCalls: MediaId[] = []
  const mediaMap = options.media ?? {}
  return {
    mediaCalls,
    deps: {
      getPublishedCaseStudies: async () => options.projects ?? [],
      getPublishedDomains: async () => options.domains ?? [],
      getMedia: async (id: MediaId) => {
        mediaCalls.push(id)
        if (options.getMediaImpl) return options.getMediaImpl(id)
        return mediaMap[id] ?? null
      },
    },
  }
}

describe("createCaseStudyCardReader — featured cards", () => {
  it("assembles completed Réalisation cards in seam order, excludes ongoing records, and applies the limit", async () => {
    const domains = [
      domain("eclairage-public", "Éclairage public"),
      domain("installations-electriques", "Installations électriques"),
    ]
    const projects = [
      caseStudy("first", {
        title: "Rénovation éclairage avenue",
        domains: ["closed-domain", "eclairage-public"],
        clientName: "Commune test",
        location: "Salé",
        year: 2024,
        scope: "Remplacement de luminaires LED.",
        cover: { mediaId: "m-1", alt: "  Vue de nuit  " },
      }),
      caseStudy("ongoing-skip", {
        status: "ongoing",
        publishedAt: "2026-06-01",
        domains: ["eclairage-public"],
        cover: { mediaId: "m-ongoing", alt: "Chantier" },
      }),
      caseStudy("second", {
        service: "Travaux électriques",
        domains: ["closed-only"],
        cover: { mediaId: "m-2", alt: "   " },
      }),
      caseStudy("third", {
        domains: ["installations-electriques"],
      }),
      caseStudy("fourth", {
        domains: ["eclairage-public"],
      }),
    ]
    const { deps, mediaCalls } = createMemoryDeps({
      projects,
      domains,
      media: {
        "m-1": media("m-1", {
          srcLarge: "  /media/m-1-large.jpg  ",
          width: 1920,
          height: 1080,
        }),
        "m-2": media("m-2", {
          src: "  /media/m-2.jpg  ",
          srcLarge: "   ",
          alt: "Alt source m-2",
          width: undefined,
          height: undefined,
        }),
      },
    })

    const reader = createCaseStudyCardReader(deps)
    const cards = await reader.getFeaturedCaseStudyCards(3)

    expect(cards.map((card) => card.slug)).toEqual(["first", "second", "third"])
    expect(mediaCalls).toEqual(["m-1", "m-2"])

    expect(cards[0]).toEqual({
      slug: "first",
      eyebrow: "Éclairage public · Commune test · Salé · 2024",
      title: "Rénovation éclairage avenue",
      description: "Remplacement de luminaires LED.",
      visual: {
        kind: "photo",
        src: "/media/m-1-large.jpg",
        alt: "Vue de nuit",
        width: 1920,
        height: 1080,
      },
      actions: [
        {
          label: "Voir la réalisation",
          href: "/realisations/first",
          emphasis: "primary",
          ariaLabel: "Voir la réalisation : Rénovation éclairage avenue",
        },
        {
          label: "Nous contacter",
          href: "/contact",
          emphasis: "secondary",
          ariaLabel: "Nous contacter : Rénovation éclairage avenue",
        },
      ],
    })

    expect(cards[1]?.eyebrow).toBe("Travaux électriques · Rabat · 2025")
    expect(cards[1]?.visual).toEqual({
      kind: "photo",
      src: "/media/m-2.jpg",
      alt: "Alt source m-2",
      width: 1600,
      height: 900,
    })

    expect(cards[2]?.eyebrow).toBe("Installations électriques · Rabat · 2025")
    expect(cards[2]?.visual).toEqual({
      kind: "domain-illustration",
      domainSlug: "installations-electriques",
    })
  })
})

describe("createCaseStudyCardReader — ongoing cards (ADR-0012 §6)", () => {
  it("orders ongoing Chantiers en cours newest first, enforces ADR-0012 §6 wording, and excludes completed results, expectedCompletion, percentages, and progress copy", async () => {
    const domains = [domain("eclairage-public", "Éclairage public")]
    const projects = [
      caseStudy("completed-ignored", {
        status: "completed",
        publishedAt: "2026-12-31",
        domains: ["eclairage-public"],
      }),
      caseStudy("older", {
        status: "ongoing",
        title: "Extension réseau nord",
        publishedAt: "2026-01-10",
        expectedCompletion: 2028,
        domains: ["eclairage-public"],
        scope: "Pose de fourreaux et tirage de câbles.",
        body: {
          challenge: "Contexte de chantier.",
          solution: "Solution de chantier.",
          results: "100% livré avec 45% d'avancement",
        },
      }),
      caseStudy("newest", {
        status: "ongoing",
        title: "Mise à niveau poste électrique",
        publishedAt: "2026-09-01",
        expectedCompletion: 2027,
        domains: ["eclairage-public"],
        scope: "Modernisation des cellules HTA.",
        body: {
          results: "Résultat confidentiel interdit",
        },
      }),
      caseStudy("middle", {
        status: "ongoing",
        publishedAt: "2026-05-01",
        domains: ["closed-domain"],
        service: "Maintenance",
      }),
    ]
    const { deps } = createMemoryDeps({ projects, domains })
    const reader = createCaseStudyCardReader(deps)

    const allOngoing = await reader.getOngoingCaseStudyCards()
    expect(allOngoing.map((card) => card.slug)).toEqual([
      "newest",
      "middle",
      "older",
    ])

    const capped = await reader.getOngoingCaseStudyCards(2)
    expect(capped.map((card) => card.slug)).toEqual(["newest", "middle"])
    expect(await reader.getOngoingCaseStudyCards(0)).toEqual([])

    for (const card of allOngoing) {
      expect(card.eyebrow.startsWith("En cours · ")).toBe(true)
      expect(card.actions[0]?.label).toBe("Voir le chantier")
      expect(card.actions[0]?.label).not.toMatch(/réalisation/i)
      expect(card.actions[0]?.ariaLabel).not.toMatch(/réalisation/i)

      const serialized = JSON.stringify(card)
      expect(serialized).not.toContain("2027")
      expect(serialized).not.toContain("2028")
      expect(serialized).not.toContain("Résultat confidentiel interdit")
      expect(serialized).not.toContain("100%")
      expect(serialized).not.toContain("45%")
      expect(serialized).not.toMatch(/avancement|progression|expectedCompletion/i)
    }

    expect(allOngoing[0]?.eyebrow).toBe("En cours · Éclairage public · Rabat · 2025")
    expect(allOngoing[1]?.eyebrow).toBe("En cours · Maintenance · Rabat · 2025")
  })
})

describe("createCaseStudyCardReader — /realisations index cards", () => {
  it("exposes tabs only when at least two published Domaines carry completed Réalisations", async () => {
    const domains = [
      domain("eclairage-public", "Éclairage public"),
      domain("installations-electriques", "Installations électriques"),
    ]
    const projects = [
      caseStudy("comp-1", { domains: ["eclairage-public"] }),
      caseStudy("comp-2", { domains: ["eclairage-public"] }),
      caseStudy("ongoing-other", {
        status: "ongoing",
        publishedAt: "2026-04-01",
        domains: ["installations-electriques"],
      }),
    ]
    const reader = createCaseStudyCardReader(
      createMemoryDeps({ projects, domains }).deps
    )

    const result = await reader.getRealisationsIndexCards("eclairage-public")
    expect(result.tabs).toEqual([])
    expect(result.activeDomain).toBeNull()
    expect(result.completed.map((card) => card.slug)).toEqual(["comp-1", "comp-2"])
    expect(result.ongoing.map((card) => card.slug)).toEqual(["ongoing-other"])
  })

  it("keeps tabs stable under an active filter, trims valid requests, ignores invalid ones, keeps ongoing unfiltered, and dedupes covers across completed and ongoing", async () => {
    const domains = [
      domain("eclairage-public", "Éclairage public"),
      domain("installations-electriques", "Installations électriques"),
      domain("genie-climatique", "Génie climatique"),
    ]
    const projects = [
      caseStudy("comp-a", {
        domains: ["eclairage-public"],
        cover: { mediaId: "shared-cover", alt: "Couverture A" },
      }),
      caseStudy("comp-b", {
        domains: ["installations-electriques"],
        cover: { mediaId: "only-b", alt: "Couverture B" },
      }),
      caseStudy("ongoing-c", {
        status: "ongoing",
        publishedAt: "2026-08-01",
        domains: ["genie-climatique"],
        cover: { mediaId: "shared-cover", alt: "Couverture chantier" },
      }),
      caseStudy("ongoing-d", {
        status: "ongoing",
        publishedAt: "2026-09-01",
        domains: ["eclairage-public"],
      }),
    ]
    const { deps, mediaCalls } = createMemoryDeps({
      projects,
      domains,
      media: {
        "shared-cover": media("shared-cover"),
        "only-b": media("only-b"),
      },
    })
    const reader = createCaseStudyCardReader(deps)

    const filtered = await reader.getRealisationsIndexCards("  eclairage-public  ")
    expect(filtered.tabs.map((tab) => tab.slug)).toEqual([
      "eclairage-public",
      "installations-electriques",
    ])
    expect(filtered.activeDomain).toBe("eclairage-public")
    expect(filtered.completed.map((card) => card.slug)).toEqual(["comp-a"])
    expect(filtered.ongoing.map((card) => card.slug)).toEqual([
      "ongoing-d",
      "ongoing-c",
    ])
    expect(filtered.completed[0]?.eyebrow).toBe("Éclairage public · Rabat · 2025")
    expect(filtered.ongoing[0]?.eyebrow).toBe(
      "En cours · Éclairage public · Rabat · 2025"
    )
    expect(filtered.ongoing[1]?.eyebrow).toBe(
      "En cours · Génie climatique · Rabat · 2025"
    )
    expect(mediaCalls).toEqual(["shared-cover"])

    // Invalid / closed / empty domain query falls back to unfiltered completed cards.
    const invalid = await reader.getRealisationsIndexCards("genie-climatique")
    expect(invalid.activeDomain).toBeNull()
    expect(invalid.tabs.map((tab) => tab.slug)).toEqual([
      "eclairage-public",
      "installations-electriques",
    ])
    expect(invalid.completed.map((card) => card.slug)).toEqual(["comp-a", "comp-b"])
    expect(invalid.ongoing.map((card) => card.slug)).toEqual([
      "ongoing-d",
      "ongoing-c",
    ])

    const blank = await reader.getRealisationsIndexCards("   ")
    expect(blank.activeDomain).toBeNull()
    expect(blank.completed.map((card) => card.slug)).toEqual(["comp-a", "comp-b"])

    const unknown = await reader.getRealisationsIndexCards("domaine-inexistant")
    expect(unknown.activeDomain).toBeNull()
    expect(unknown.completed.map((card) => card.slug)).toEqual(["comp-a", "comp-b"])
  })
})

describe("createCaseStudyCardReader — related cards", () => {
  it("returns [] for unknown, non-public, or non-positive-limit domain requests, and uses full published domains for eyebrows", async () => {
    const domains = [
      domain("eclairage-public", "Éclairage public"),
      domain("installations-electriques", "Installations électriques"),
    ]
    const projects = [
      caseStudy("ongoing-match", {
        status: "ongoing",
        domains: ["eclairage-public"],
        cover: { mediaId: "m-ongoing", alt: "Chantier" },
      }),
      caseStudy("rel-1", {
        domains: ["installations-electriques", "eclairage-public"],
      }),
      caseStudy("rel-2", {
        domains: ["eclairage-public"],
      }),
      caseStudy("rel-3", {
        domains: ["eclairage-public"],
      }),
      caseStudy("rel-4", {
        domains: ["eclairage-public"],
      }),
    ]
    const { deps, mediaCalls } = createMemoryDeps({ projects, domains })
    const reader = createCaseStudyCardReader(deps)

    expect(await reader.getRelatedCaseStudyCardsForDomain("closed-domain")).toEqual([])
    expect(await reader.getRelatedCaseStudyCardsForDomain("unknown")).toEqual([])
    expect(
      await reader.getRelatedCaseStudyCardsForDomain("eclairage-public", 0)
    ).toEqual([])
    expect(mediaCalls).toEqual([])

    const cards = await reader.getRelatedCaseStudyCardsForDomain("eclairage-public")
    expect(cards.map((card) => card.slug)).toEqual(["rel-1", "rel-2", "rel-3"])
    expect(cards[0]?.eyebrow).toBe("Installations électriques · Rabat · 2025")
    expect(cards[1]?.eyebrow).toBe("Éclairage public · Rabat · 2025")
  })

  it("selects at most three other completed Réalisations sharing a Domaine for a fiche, using full published domains for eyebrows", async () => {
    const domains = [
      domain("eclairage-public", "Éclairage public"),
      domain("installations-electriques", "Installations électriques"),
    ]
    const current = caseStudy("current", {
      domains: ["eclairage-public", "closed-domain"],
    })
    const projects = [
      current,
      caseStudy("ongoing-same", {
        status: "ongoing",
        domains: ["eclairage-public"],
      }),
      caseStudy("other-1", {
        domains: ["installations-electriques", "eclairage-public"],
      }),
      caseStudy("other-2", {
        domains: ["eclairage-public"],
      }),
      caseStudy("other-3", {
        domains: ["closed-domain"],
        service: "Travaux spécialisés",
      }),
      caseStudy("other-4", {
        domains: ["eclairage-public"],
      }),
      caseStudy("other-5", {
        domains: ["eclairage-public"],
      }),
      caseStudy("unrelated", {
        domains: ["installations-electriques"],
      }),
    ]
    const { deps, mediaCalls } = createMemoryDeps({ projects, domains })
    const reader = createCaseStudyCardReader(deps)

    expect(
      await reader.getRelatedCaseStudyCardsForProject(
        caseStudy("no-domains", { domains: [] })
      )
    ).toEqual([])
    expect(
      await reader.getRelatedCaseStudyCardsForProject(caseStudy("undefined-domains"))
    ).toEqual([])
    expect(await reader.getRelatedCaseStudyCardsForProject(current, 0)).toEqual([])
    expect(mediaCalls).toEqual([])

    const cards = await reader.getRelatedCaseStudyCardsForProject(current)
    expect(cards.map((card) => card.slug)).toEqual([
      "other-1",
      "other-2",
      "other-3",
    ])
    expect(cards[0]?.eyebrow).toBe("Installations électriques · Rabat · 2025")
    expect(cards[1]?.eyebrow).toBe("Éclairage public · Rabat · 2025")
    expect(cards[2]?.eyebrow).toBe("Travaux spécialisés · Rabat · 2025")
  })
})

describe("createCaseStudyCardReader — cover media resolution", () => {
  it("fetches only cover.mediaId (never gallery IDs), deduplicates repeated IDs per batch, and fails closed to domain illustrations", async () => {
    const domains = [domain("eclairage-public", "Éclairage public")]
    const projects = [
      caseStudy("dup-1", {
        domains: ["eclairage-public"],
        cover: { mediaId: "cover-shared", alt: "Couverture 1" },
        gallery: [
          { mediaId: "gallery-1", alt: "Galerie 1" },
          { mediaId: "gallery-2", alt: "Galerie 2" },
        ],
      }),
      caseStudy("dup-2", {
        domains: ["eclairage-public"],
        cover: { mediaId: "cover-shared", alt: "Couverture 2" },
        gallery: [{ mediaId: "gallery-3", alt: "Galerie 3" }],
      }),
      caseStudy("pending-cover", {
        domains: ["eclairage-public"],
        cover: { mediaId: "cover-null", alt: "En attente" },
      }),
      caseStudy("blank-src", {
        domains: [],
        cover: { mediaId: "cover-blank-src", alt: "Sans source" },
      }),
      caseStudy("no-domains-no-cover", {
        gallery: [{ mediaId: "gallery-4", alt: "Galerie 4" }],
      }),
    ]
    const { deps, mediaCalls } = createMemoryDeps({
      projects,
      domains,
      media: {
        "cover-shared": media("cover-shared"),
        "cover-null": null,
        "cover-blank-src": media("cover-blank-src", {
          src: "   ",
          srcLarge: "/media/unused-large.jpg",
        }),
      },
    })
    const reader = createCaseStudyCardReader(deps)

    const cards = await reader.getFeaturedCaseStudyCards(10)
    expect(mediaCalls).toEqual(["cover-shared", "cover-null", "cover-blank-src"])
    expect(mediaCalls.some((id) => id.startsWith("gallery-"))).toBe(false)

    expect(cards[0]?.visual).toEqual({
      kind: "photo",
      src: "/media/cover-shared.jpg",
      alt: "Couverture 1",
      width: 1200,
      height: 800,
    })
    expect(cards[1]?.visual).toEqual({
      kind: "photo",
      src: "/media/cover-shared.jpg",
      alt: "Couverture 2",
      width: 1200,
      height: 800,
    })
    expect(cards[2]?.visual).toEqual({
      kind: "domain-illustration",
      domainSlug: "eclairage-public",
    })
    expect(cards[3]?.visual).toEqual({
      kind: "domain-illustration",
      domainSlug: "projet",
    })
    expect(cards[4]?.visual).toEqual({
      kind: "domain-illustration",
      domainSlug: "projet",
    })

    // Type-level compatibility check: CaseStudyCardAction is assignable to FeatureCardAction.
    const actionCheck: FeatureCardAction = cards[0]!.actions[0]
    const actionTypeCheck: CaseStudyCardAction = cards[0]!.actions[0]
    expect(actionCheck).toEqual(actionTypeCheck)
  })

  it("propagates thrown getMedia errors unhandled across all five queries instead of falling back", async () => {
    const boom = new Error("media store unavailable")
    const current = caseStudy("current", {
      domains: ["eclairage-public"],
    })
    const { deps } = createMemoryDeps({
      projects: [
        caseStudy("failing-completed", {
          domains: ["eclairage-public"],
          cover: { mediaId: "cover-boom-completed", alt: "Couverture" },
        }),
        current,
        caseStudy("failing-ongoing", {
          status: "ongoing",
          domains: ["eclairage-public"],
          cover: { mediaId: "cover-boom-ongoing", alt: "Chantier" },
        }),
      ],
      domains: [domain("eclairage-public", "Éclairage public")],
      getMediaImpl: async () => {
        throw boom
      },
    })
    const reader = createCaseStudyCardReader(deps)

    await expect(reader.getFeaturedCaseStudyCards(1)).rejects.toBe(boom)
    await expect(reader.getOngoingCaseStudyCards(1)).rejects.toBe(boom)
    await expect(reader.getRealisationsIndexCards()).rejects.toBe(boom)
    await expect(
      reader.getRelatedCaseStudyCardsForDomain("eclairage-public")
    ).rejects.toBe(boom)
    await expect(
      reader.getRelatedCaseStudyCardsForProject(current)
    ).rejects.toBe(boom)
  })

  it("skips media reads when a query selects zero cards", async () => {
    const { deps, mediaCalls } = createMemoryDeps({
      projects: [
        caseStudy("only-completed", {
          cover: { mediaId: "never-called", alt: "Couverture" },
        }),
      ],
      domains: [domain("eclairage-public", "Éclairage public")],
    })
    const reader = createCaseStudyCardReader(deps)

    expect(await reader.getFeaturedCaseStudyCards(0)).toEqual([])
    expect(await reader.getOngoingCaseStudyCards()).toEqual([])
    expect(mediaCalls).toEqual([])
  })
})

