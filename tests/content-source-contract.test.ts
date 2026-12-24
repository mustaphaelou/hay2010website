/**
 * Database-free ContentSource adapter contract (#204).
 *
 * Runs the shared contract against the fixture adapter (with a scenario that
 * carries cleared and pending media) and the CMS adapter over a minimal
 * in-memory Payload fake. The fake stores the main rows as the Published
 * revision; newer drafts never replace them.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { createCmsContentSource } from "../lib/content/providers/cms"
import { getFixtureContentSource } from "../lib/content/providers/fixture"
import type { ContentSource, RubriqueKey } from "../lib/content/types"
import { paragraphsToRichText } from "../lib/payload/rich-text"
import { DOMAINE_KEYS } from "../lib/site/domaine-registry"
import { RUBRIQUE_REGISTRY } from "../lib/site/rubrique-registry"
import { createFakePayload, type FakeDocument, type FakePayload } from "./cms-payload-fake"
import { runContentSourceContract } from "./content-source.contract"

let previousContentSource: string | undefined
let previousContentScenario: string | undefined

beforeAll(() => {
  previousContentSource = process.env.CONTENT_SOURCE
  previousContentScenario = process.env.CONTENT_SCENARIO
  process.env.CONTENT_SOURCE = "fixture"
  process.env.CONTENT_SCENARIO = "p1-realisations-media"
})

afterAll(() => {
  if (previousContentSource === undefined) delete process.env.CONTENT_SOURCE
  else process.env.CONTENT_SOURCE = previousContentSource
  if (previousContentScenario === undefined) delete process.env.CONTENT_SCENARIO
  else process.env.CONTENT_SCENARIO = previousContentScenario
})

const RICH = (text: string) => paragraphsToRichText([text])

const PAGE_GLOBAL_SLUGS = [
  "homepage",
  "entreprise",
  "metiers",
  "realisations",
  "contact",
  "carrieres",
] as const

const EXPECTED_RUBRIQUE_ORDER: readonly RubriqueKey[] = RUBRIQUE_REGISTRY.map(
  (entry) => entry.key
)
const EXPECTED_DOMAINE_ORDER = DOMAINE_KEYS.map((entry) => entry.slug)
const EXPECTED_OFFRE_ORDER = [
  "electricien-hta-bt",
  "chef-de-chantier-eclairage-public",
  "technicien-cfo-cfa",
]

function contractGlobals(): Record<string, FakeDocument> {
  return {
    homepage: {
      id: 1,
      _status: "published",
      hero: {
        title: "Accueil HAY2010",
        subtitle: "Sous-titre de test.",
        primaryCtaLabel: "Voir À propos",
        primaryCtaTarget: "a-propos",
        secondaryCtaLabel: "Nous contacter",
        secondaryCtaTarget: "contact",
      },
      intro: { body: RICH("Bienvenue sur le site.") },
      servicesBand: { title: "Nos domaines d’activité" },
      referencesTeaser: {
        fallbackText: RICH("Références sur demande."),
        body: "Nos références sont transmises sur demande.",
        linkLabel: "Voir nos réalisations",
        linkTarget: "realisations",
      },
      engagements: [{ title: "Qualité", body: "Engagement de test." }],
      contactCta: {
        title: "Un projet ?",
        body: RICH("Écrivez-nous."),
        ctaLabel: "Nous contacter",
        ctaTarget: "contact",
      },
      seo: { title: "Accueil", description: "Description de l’accueil." },
    },
    entreprise: {
      id: 2,
      _status: "draft",
      hero: { title: "À propos" },
      intro: { body: RICH("Présentation de l’entreprise.") },
      chapters: [
        { title: "Chapitre", items: [{ title: "Titre", body: "Texte" }] },
      ],
      seo: { title: "À propos", description: "Description." },
    },
    metiers: {
      id: 3,
      _status: "published",
      title: "Nos domaines d’activité",
      intro: { body: RICH("Domaines.") },
      seo: { description: "Description." },
    },
    realisations: {
      id: 4,
      _status: "published",
      title: "Réalisations",
      hero: { title: "Références sur demande." },
      intro: { body: RICH("Références.") },
      seo: { description: "Description." },
    },
    contact: {
      id: 5,
      _status: "published",
      title: "Contact",
      intro: { body: RICH("Contact.") },
      contactCta: { title: "Écrivez-nous", body: RICH("E-mail.") },
      sections: {
        title: "Sections",
        items: [{ title: "Titre", body: "Texte" }],
      },
      steps: { title: "Étapes", items: [{ title: "Étape", body: "Texte" }] },
      seo: { description: "Description." },
    },
    carrieres: {
      id: 6,
      _status: "published",
      hero: { title: "Carrières", subtitle: "Métiers" },
      intro: { body: RICH("Carrières.") },
      seo: { description: "Description." },
    },
  }
}

function contractDomains(): FakeDocument[] {
  const domain = (
    id: number,
    slug: string,
    title: string,
    status: "published" | "draft",
    createdAt: string
  ): FakeDocument => ({
    id,
    slug,
    title,
    summary: `Résumé ${title}.`,
    _status: status,
    createdAt,
    seo: { description: `Description ${title}.` },
    presentation: {
      title: "Présentation",
      body: RICH(`Présentation du domaine ${title}.`),
    },
    contactCta: {
      title: `Un projet ${title} ?`,
      ctaLabel: "Nous contacter",
      ctaTarget: "contact",
    },
  })

  // Deliberately not in CDC order, proving the adapter sorts by the registry.
  return [
    domain(
      5,
      "fourniture-equipements",
      "Fourniture d’équipements",
      "draft",
      "2026-01-05T00:00:00.000Z"
    ),
    domain(
      1,
      "eclairage-public",
      "Éclairage public",
      "published",
      "2026-01-01T00:00:00.000Z"
    ),
    domain(
      4,
      "energies-renouvelables",
      "Énergies renouvelables",
      "published",
      "2026-01-04T00:00:00.000Z"
    ),
    domain(
      2,
      "installations-electriques",
      "Installations électriques",
      "published",
      "2026-01-02T00:00:00.000Z"
    ),
    domain(
      3,
      "infrastructures-reseaux-electriques",
      "Infrastructures et réseaux",
      "draft",
      "2026-01-03T00:00:00.000Z"
    ),
  ]
}

function contractJobs(): FakeDocument[] {
  return [
    {
      id: 202,
      slug: "technicien-cfo-cfa",
      title: "Technicien CFO/CFA",
      contractType: "CDD",
      location: "Rabat",
      department: "CFO/CFA",
      experienceLevel: "2 ans",
      summary: "Installation et mise en service de tableaux.",
      openingStatus: "closed",
      postedAt: "2026-01-05T00:00:00.000Z",
      closingAt: "2026-02-28T00:00:00.000Z",
      featured: false,
      _status: "published",
    },
    {
      id: 200,
      slug: "electricien-hta-bt",
      title: "Électricien HTA-BT",
      contractType: "CDI",
      location: "Rabat",
      department: "Réseaux électriques",
      experienceLevel: "2 ans",
      summary: "Raccordement et mise en service de réseaux HTA-BT.",
      openingStatus: "open",
      postedAt: "2026-11-02T00:00:00.000Z",
      featured: true,
      _status: "published",
    },
    {
      id: 201,
      slug: "chef-de-chantier-eclairage-public",
      title: "Chef de chantier éclairage public",
      contractType: "CDI",
      location: "Rabat",
      summary: "Encadrement des équipes de pose.",
      openingStatus: "open",
      postedAt: "2026-11-10T00:00:00.000Z",
      featured: false,
      _status: "draft",
    },
  ]
}

function contractMedia(): FakeDocument[] {
  return [
    {
      id: 101,
      url: "/media/cleared-photo.png",
      alt: "Photo autorisée",
      caption: "Légende autorisée",
      credit: "Crédit",
      width: 1600,
      height: 1067,
      sizes: { hero: { url: "/media/cleared-photo-hero.png" } },
      rightsStatus: "cleared",
      rightsBasis: "company-owned",
      rightsReference: null,
      peoplePresent: false,
      releaseStatus: "not-required",
      clientMarks: false,
      clientPermission: false,
      trademarkPermission: false,
    },
    {
      id: 102,
      url: "/media/pending-photo.png",
      alt: "Photo en attente",
      rightsStatus: "pending",
      rightsBasis: "company-owned",
      peoplePresent: false,
      releaseStatus: "not-required",
      clientMarks: false,
    },
  ]
}

interface CmsContract {
  readonly fake: FakePayload
  readonly source: ContentSource
}

let cmsContractInstance: CmsContract | null = null

function cmsContract(): CmsContract {
  if (cmsContractInstance) return cmsContractInstance
  const fake = createFakePayload({
    globals: contractGlobals(),
    collections: {
      domaines: contractDomains(),
      jobs: contractJobs(),
      media: contractMedia(),
      "client-logos": [
        {
          id: 9,
          name: "Logo inactif",
          url: "/media/logo.svg",
          isActive: false,
          _order: 1,
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      ],
    },
  })
  cmsContractInstance = {
    fake,
    source: createCmsContentSource(fake.payload),
  }
  return cmsContractInstance
}

function saveNewerCmsDrafts(): void {
  const { fake } = cmsContract()
  fake.setGlobalDraft("homepage", {
    id: 1,
    _status: "draft",
    hero: {
      title: "Accueil — nouveau brouillon",
      primaryCtaLabel: "Brouillon À propos",
      primaryCtaTarget: "a-propos",
    },
    intro: { body: RICH("Brouillon.") },
    seo: { title: "Brouillon", description: "Brouillon." },
  })
  fake.setDocumentDraft("domaines", 1, {
    slug: "eclairage-public",
    title: "Brouillon domaine",
    _status: "draft",
  })
  fake.setDocumentDraft("jobs", 200, {
    slug: "electricien-hta-bt",
    title: "Brouillon offre",
    _status: "draft",
  })
}

runContentSourceContract(
  "fixture",
  () => getFixtureContentSource(),
  {
    expectedRubriqueOrder: EXPECTED_RUBRIQUE_ORDER,
    expectedDomaineOrder: EXPECTED_DOMAINE_ORDER,
    expectedOffreOrder: EXPECTED_OFFRE_ORDER,
    expectedRealisationOrder: [
      "eclairage-public-rabat-sale-2024",
      "postes-transformation-kenitra-2023",
      "renovation-eclairage-public-rabat-en-cours",
      "distribution-electrique-batiment-en-cours",
      "renforcement-reseau-hta-kenitra-en-cours",
      "cfo-cfa-casablanca-2024",
      "eclairage-public-temara-2022",
    ],
    rawLinks: {
      pageKey: "realisations",
      expectedSnapshotLinks: [
        {
          label: "Demander nos références",
          href: "mailto:contact@hay2010.ma?subject=Demande%20de%20r%C3%A9f%C3%A9rences",
        },
        {
          label: "Découvrir nos domaines d’activité",
          href: "/domaines-activite",
        },
        { label: "Nous contacter", href: "/contact" },
      ],
    },
    clearedMediaId: "chantier-cfo-cfa-test",
    pendingMediaId: "chantier-droits-en-attente-test",
    unknownMediaId: "media-inconnue",
    expectedClientLogos: [],
    expectedCareersChannel: { recruitmentMailboxLive: false },
  }
)

runContentSourceContract(
  "cms (in-memory Payload fake)",
  () => cmsContract().source,
  {
    expectedRubriqueOrder: EXPECTED_RUBRIQUE_ORDER,
    expectedDomaineOrder: EXPECTED_DOMAINE_ORDER,
    expectedOffreOrder: EXPECTED_OFFRE_ORDER,
    expectedRealisationOrder: [],
    rawLinks: {
      pageKey: "accueil",
      expectedSnapshotLinks: [
        { label: "Voir À propos", href: "/a-propos" },
        { label: "Nous contacter", href: "/contact" },
        { label: "Voir nos réalisations", href: "/realisations" },
      ],
      legacyDropsLink: { label: "Voir À propos", href: "/a-propos" },
    },
    clearedMediaId: "101",
    pendingMediaId: "102",
    unknownMediaId: "999999",
    expectedClientLogos: [],
    expectedCareersChannel: { recruitmentMailboxLive: false },
    readCallCount: () => cmsContract().fake.callCount(),
    resetReadCallCount: () => cmsContract().fake.resetCalls(),
    failReads: (error) => cmsContract().fake.failReads(error),
    clearReadFailure: () => cmsContract().fake.clearReadFailure(),
    saveNewerDrafts: saveNewerCmsDrafts,
  }
)

describe("CMS ContentSource snapshot reads — storage query contract", () => {
  it("batches rubrique snapshots over the six page globals once per family read", async () => {
    const { fake, source } = cmsContract()
    fake.resetCalls()
    const snapshots = await source.readRubriqueSnapshots()

    expect(snapshots).toHaveLength(EXPECTED_RUBRIQUE_ORDER.length)
    expect(fake.calls).toHaveLength(6)
    expect(fake.calls.every((call) => call.kind === "findGlobal")).toBe(true)
    expect(
      fake.calls
        .map((call) => call.args.slug)
        .sort()
    ).toEqual([...PAGE_GLOBAL_SLUGS].sort())
  })

  it("reads domain and job snapshots with one collection query per family", async () => {
    const { fake, source } = cmsContract()

    fake.resetCalls()
    await source.readDomaineSnapshots()
    expect(fake.calls).toHaveLength(1)
    expect(fake.calls[0]).toMatchObject({
      kind: "find",
      args: { collection: "domaines" },
    })

    fake.resetCalls()
    await source.readOffreEmploiSnapshots()
    expect(fake.calls).toHaveLength(1)
    expect(fake.calls[0]).toMatchObject({
      kind: "find",
      args: { collection: "jobs" },
    })

    fake.resetCalls()
    await source.readDomaineSnapshots("eclairage-public")
    expect(fake.calls).toHaveLength(1)
    expect(fake.calls[0]).toMatchObject({
      kind: "find",
      args: {
        collection: "domaines",
        where: { slug: { equals: "eclairage-public" } },
      },
    })

    fake.resetCalls()
    await source.readOffreEmploiSnapshots("electricien-hta-bt")
    expect(fake.calls).toHaveLength(1)
    expect(fake.calls[0]).toMatchObject({
      kind: "find",
      args: {
        collection: "jobs",
        where: { slug: { equals: "electricien-hta-bt" } },
      },
    })
  })

  it("keeps the réalisation and actualité stubs query-free", async () => {
    const { fake, source } = cmsContract()
    fake.resetCalls()
    expect(await source.readRealisationSnapshots("peu-importe")).toEqual({
      candidates: [],
      hasPublishedCaseStudy: false,
    })
    expect(await source.readActualiteSnapshots("peu-importe")).toEqual([])
    expect(fake.calls).toEqual([])
  })

  it("rejects unknown Domaine enum queries in the fake itself while the adapter guards first", async () => {
    const { fake, source } = cmsContract()
    await expect(
      fake.payload.find({
        collection: "domaines",
        where: { slug: { equals: "domaine-inconnu" } },
        depth: 0,
        limit: 1,
        pagination: false,
        overrideAccess: true,
      })
    ).rejects.toThrow(/invalid input value for enum/)

    fake.resetCalls()
    expect(await source.readDomaineSnapshots("domaine-inconnu")).toEqual([])
    expect(fake.calls).toEqual([])
  })

  it("keeps newer drafts returnable only with draft:true, never in snapshots", async () => {
    const { fake, source } = cmsContract()
    saveNewerCmsDrafts()

    const published = (await fake.payload.findGlobal({
      slug: "homepage",
      depth: 0,
      overrideAccess: true,
    })) as { hero?: { title?: string } }
    expect(published.hero?.title).toBe("Accueil HAY2010")

    const draft = (await fake.payload.findGlobal({
      slug: "homepage",
      draft: true,
      depth: 0,
      overrideAccess: true,
    })) as { hero?: { title?: string } }
    expect(draft.hero?.title).toBe("Accueil — nouveau brouillon")

    const home = (await source.readRubriqueSnapshots("accueil"))[0]
    expect(home?.document?.blocks[0]).toMatchObject({
      kind: "hero",
      headline: "Accueil HAY2010",
    })
  })
})
