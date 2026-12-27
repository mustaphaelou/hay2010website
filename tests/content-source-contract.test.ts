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
import type { ContentSource } from "../lib/content/types"
import { paragraphsToRichText } from "../lib/payload/rich-text"
import { buildPresenceMapLocations } from "../lib/site/presence-map"
import { createFakePayload, type FakeDocument, type FakePayload } from "./cms-payload-fake"
import {
  runContentSourceContract,
  type ActualiteExpectation,
  type DomaineExpectation,
  type OffreExpectation,
  type RealisationExpectation,
  type RubriqueExpectation,
} from "./content-source.contract"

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

const FIXTURE_REALISATION_ORDER = [
  "eclairage-public-rabat-sale-2024",
  "postes-transformation-kenitra-2023",
  "renovation-eclairage-public-rabat-en-cours",
  "distribution-electrique-batiment-en-cours",
  "renforcement-reseau-hta-kenitra-en-cours",
  "cfo-cfa-casablanca-2024",
  "eclairage-public-temara-2022",
] as const

const FIXTURE_RUBRIQUES: readonly RubriqueExpectation[] = [
  { key: "accueil", hasPublishedRevision: true, hasDocument: true },
  { key: "a-propos", hasPublishedRevision: true, hasDocument: true },
  { key: "domaines-activite", hasPublishedRevision: true, hasDocument: true },
  { key: "realisations", hasPublishedRevision: true, hasDocument: true },
  {
    key: "moyens-et-competences",
    hasPublishedRevision: true,
    hasDocument: false,
  },
  {
    key: "references-et-partenaires",
    hasPublishedRevision: true,
    hasDocument: false,
  },
  { key: "actualites", hasPublishedRevision: true, hasDocument: false },
  { key: "contact", hasPublishedRevision: true, hasDocument: true },
  { key: "carrieres", hasPublishedRevision: true, hasDocument: true },
  { key: "mentions-legales", hasPublishedRevision: true, hasDocument: true },
  {
    key: "politique-de-confidentialite",
    hasPublishedRevision: true,
    hasDocument: true,
  },
]

const CMS_RUBRIQUES: readonly RubriqueExpectation[] = [
  { key: "accueil", hasPublishedRevision: true, hasDocument: true },
  { key: "a-propos", hasPublishedRevision: false, hasDocument: true },
  { key: "domaines-activite", hasPublishedRevision: true, hasDocument: true },
  { key: "realisations", hasPublishedRevision: true, hasDocument: true },
  {
    key: "moyens-et-competences",
    hasPublishedRevision: false,
    hasDocument: false,
  },
  {
    key: "references-et-partenaires",
    hasPublishedRevision: false,
    hasDocument: false,
  },
  { key: "actualites", hasPublishedRevision: false, hasDocument: false },
  { key: "contact", hasPublishedRevision: true, hasDocument: true },
  { key: "carrieres", hasPublishedRevision: true, hasDocument: true },
  { key: "mentions-legales", hasPublishedRevision: false, hasDocument: true },
  {
    key: "politique-de-confidentialite",
    hasPublishedRevision: false,
    hasDocument: true,
  },
]

const FIXTURE_DOMAINES: readonly DomaineExpectation[] = [
  { slug: "electricite-reseaux", hasPublishedRevision: true, hasDocument: true },
  { slug: "eclairage", hasPublishedRevision: true, hasDocument: true },
  { slug: "energies-renouvelables", hasPublishedRevision: true, hasDocument: true },
  {
    slug: "fourniture-integration-solutions-techniques",
    hasPublishedRevision: true,
    hasDocument: true,
  },
  { slug: "froid-climatisation", hasPublishedRevision: true, hasDocument: true },
  { slug: "maintenance-renovation", hasPublishedRevision: true, hasDocument: true },
]

const CMS_DOMAINES: readonly DomaineExpectation[] = [
  { slug: "electricite-reseaux", hasPublishedRevision: true, hasDocument: true },
  { slug: "eclairage", hasPublishedRevision: true, hasDocument: true },
  { slug: "energies-renouvelables", hasPublishedRevision: true, hasDocument: true },
  {
    slug: "fourniture-integration-solutions-techniques",
    hasPublishedRevision: true,
    hasDocument: true,
  },
  { slug: "froid-climatisation", hasPublishedRevision: true, hasDocument: true },
  { slug: "maintenance-renovation", hasPublishedRevision: true, hasDocument: true },
]

const FIXTURE_REALISATIONS: readonly RealisationExpectation[] =
  FIXTURE_REALISATION_ORDER.map((slug) => ({
    slug,
    hasPublishedRevision: true,
    hasDocument: true,
  }))

const CMS_REALISATIONS: readonly RealisationExpectation[] = [
  {
    slug: "rabat-avenue-mohammed-vi",
    hasPublishedRevision: true,
    hasDocument: true,
  },
  {
    slug: "kenitra-chantier-en-cours",
    hasPublishedRevision: true,
    hasDocument: true,
  },
  {
    slug: "temara-non-carte",
    hasPublishedRevision: true,
    hasDocument: true,
  },
  {
    slug: "sale-brouillon",
    hasPublishedRevision: false,
    hasDocument: true,
  },
]
const NO_ACTUALITES: readonly ActualiteExpectation[] = []

const FIXTURE_OFFRES: readonly OffreExpectation[] = [
  {
    slug: "electricien-hta-bt",
    hasPublishedRevision: true,
    hasDocument: true,
    openingStatus: "open",
  },
  {
    slug: "chef-de-chantier-eclairage-public",
    hasPublishedRevision: true,
    hasDocument: true,
    openingStatus: "open",
  },
  {
    slug: "technicien-cfo-cfa",
    hasPublishedRevision: true,
    hasDocument: true,
    openingStatus: "open",
    closingAt: "2026-02-28",
  },
]

const CMS_OFFRES: readonly OffreExpectation[] = [
  {
    slug: "electricien-hta-bt",
    hasPublishedRevision: true,
    hasDocument: true,
    openingStatus: "open",
  },
  {
    slug: "chef-de-chantier-eclairage-public",
    hasPublishedRevision: false,
    hasDocument: true,
    openingStatus: "open",
  },
  {
    slug: "technicien-cfo-cfa",
    hasPublishedRevision: true,
    hasDocument: true,
    openingStatus: "closed",
    closingAt: "2026-02-28",
  },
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
      hqCoordinates: { lat: 33.9562, lng: -6.8719 },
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
      "fourniture-integration-solutions-techniques",
      "Fourniture & intégration",
      "published",
      "2026-01-05T00:00:00.000Z"
    ),
    domain(
      1,
      "electricite-reseaux",
      "Électricité & réseaux",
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
      "eclairage",
      "Éclairage",
      "published",
      "2026-01-02T00:00:00.000Z"
    ),
    domain(
      3,
      "maintenance-renovation",
      "Maintenance & rénovation",
      "published",
      "2026-01-03T00:00:00.000Z"
    ),
    domain(
      6,
      "froid-climatisation",
      "Froid & climatisation",
      "published",
      "2026-01-06T00:00:00.000Z"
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
      rightsReference: "TEST-CONTRACT-REF-101",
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

function contractProjects(): FakeDocument[] {
  return [
    {
      id: 304,
      slug: "temara-non-carte",
      title: "Postes à Témara",
      services: [1],
      location: "Témara",
      year: 2022,
      projectStatus: "livre",
      clientName: "Client non autorisé",
      clientPermission: false,
      scope: "Maintenance MT/BT.",
      evidenceReference: "CONTRAT-304",
      featured: false,
      publishedAt: "2026-01-10T00:00:00.000Z",
      showOnMap: false,
      _status: "published",
    },
    {
      id: 301,
      slug: "rabat-avenue-mohammed-vi",
      title: "Éclairage Avenue Mohammed VI",
      services: [
        { id: 1, slug: "eclairage", title: "Éclairage" },
      ],
      location: "Rabat",
      year: 2024,
      projectStatus: "livre",
      clientName: "Maître d’ouvrage autorisé",
      clientPermission: true,
      clientPermissionRef: "AUT-301",
      scope: "320 luminaires LED.",
      challenge: RICH("Modernisation de l’axe."),
      solution: RICH("Déploiement LED."),
      results: RICH("Baisse de consommation."),
      cover: 101,
      gallery: [
        { image: 101, caption: "Galerie autorisée" },
        { image: 102, caption: "Galerie en attente" },
      ],
      featured: true,
      publishedAt: "2026-03-01T00:00:00.000Z",
      showOnMap: true,
      mapItems: [
        {
          id: "trace-ave",
          label: "Avenue Mohammed VI",
          geometryType: "line",
          geometry: {
            type: "LineString",
            coordinates: [
              [-6.86, 33.97],
              [-6.82, 34.01],
            ],
          },
          precision: "exact",
          photos: [
            { image: 101, caption: "Rue éclairée" },
            { image: 102, caption: "Photo bloquée" },
          ],
        },
        {
          id: "trace-bad-type",
          label: "Invalide",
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
      _status: "published",
    },
    {
      id: 302,
      slug: "kenitra-chantier-en-cours",
      title: "Chantier en cours Kénitra",
      services: [1],
      location: "Kénitra",
      year: 2026,
      projectStatus: "en-cours",
      expectedCompletion: 2027,
      scope: "Travaux en cours.",
      evidenceReference: "BC-302",
      featured: false,
      publishedAt: "2026-05-01T00:00:00.000Z",
      showOnMap: true,
      mapItems: [
        {
          id: "trace-en-cours",
          geometryType: "point",
          geometry: { type: "Point", coordinates: [-6.589, 34.261] },
        },
      ],
      _status: "published",
    },
    {
      id: 303,
      slug: "sale-brouillon",
      title: "Projet brouillon Salé",
      services: [1],
      location: "Salé",
      year: 2025,
      projectStatus: "livre",
      scope: "Brouillon.",
      featured: false,
      publishedAt: "2025-06-01T00:00:00.000Z",
      showOnMap: true,
      mapItems: [
        {
          id: "trace-draft",
          geometryType: "point",
          geometry: { type: "Point", coordinates: [-6.798, 34.053] },
        },
      ],
      _status: "draft",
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
      projects: contractProjects(),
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
    slug: "electricite-reseaux",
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
    expectedRubriques: FIXTURE_RUBRIQUES,
    expectedDomaines: FIXTURE_DOMAINES,
    expectedRealisations: FIXTURE_REALISATIONS,
    expectedActualites: NO_ACTUALITES,
    expectedOffres: FIXTURE_OFFRES,
    expectedRealisationFamilyFact: true,
    rawLinks: {
      pageKey: "accueil",
      expectedSnapshotLinks: [
        { label: "Découvrir nos réalisations", href: "/realisations" },
        { label: "Contacter notre équipe", href: "/contact" },
        // Closed in every fixture scenario: the raw snapshot keeps it.
        {
          label: "Références et partenaires",
          href: "/references-et-partenaires",
        },
      ],
      domainSlug: "electricite-reseaux",
      expectedDomainLinks: [
        { label: "Nous contacter", href: "/contact" },
        {
          label: "Références et partenaires",
          href: "/references-et-partenaires",
        },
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
    expectedRubriques: CMS_RUBRIQUES,
    expectedDomaines: CMS_DOMAINES,
    expectedRealisations: CMS_REALISATIONS,
    expectedActualites: NO_ACTUALITES,
    expectedOffres: CMS_OFFRES,
    expectedRealisationFamilyFact: true,
    rawLinks: {
      pageKey: "accueil",
      expectedSnapshotLinks: [
        // The a-propos global is a draft: the raw snapshot keeps its link.
        { label: "Voir À propos", href: "/a-propos" },
        { label: "Nous contacter", href: "/contact" },
        { label: "Voir nos réalisations", href: "/realisations" },
      ],
      domainSlug: "electricite-reseaux",
      expectedDomainLinks: [{ label: "Nous contacter", href: "/contact" }],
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

describe("fixture ContentSource corpus expectations", () => {
  it("exposes the raw fixture pages, domains, projects and jobs independently of removed getters", async () => {
    const source = getFixtureContentSource()
    const [rubriques, domaines, realisations, offres, actualites] =
      await Promise.all([
        source.readRubriqueSnapshots(),
        source.readDomaineSnapshots(),
        source.readRealisationSnapshots(),
        source.readOffreEmploiSnapshots(),
        source.readActualiteSnapshots(),
      ])

    expect(
      rubriques
        .filter((snapshot) => snapshot.document !== null)
        .map((snapshot) => snapshot.key)
    ).toEqual([
      "accueil",
      "a-propos",
      "domaines-activite",
      "realisations",
      "contact",
      "carrieres",
      "mentions-legales",
      "politique-de-confidentialite",
    ])
    expect(
      rubriques.find((snapshot) => snapshot.key === "accueil")?.document?.title
    ).toBe("Éclairage, énergie & électrotechnique")
    expect(
      rubriques
        .filter((snapshot) => snapshot.document === null)
        .map((snapshot) => snapshot.key)
    ).toEqual([
      "moyens-et-competences",
      "references-et-partenaires",
      "actualites",
    ])

    expect(domaines.map((snapshot) => snapshot.document?.title)).toEqual([
      "Électricité & réseaux",
      "Éclairage",
      "Énergies renouvelables",
      "Fourniture & intégration de solutions techniques",
      "Froid & climatisation",
      "Maintenance & rénovation",
    ])
    expect(realisations.candidates.map((candidate) => candidate.slug)).toEqual(
      [...FIXTURE_REALISATION_ORDER]
    )
    expect(realisations.candidates[0]?.document?.title).toBe(
      "Rénovation de l’éclairage public"
    )
    expect(offres.map((snapshot) => snapshot.document?.title)).toEqual([
      "Électricien HTA-BT",
      "Chef de chantier éclairage public",
      "Technicien CFO/CFA",
    ])
    expect(actualites).toEqual([])
  })
})

describe("CMS ContentSource snapshot reads — storage query contract", () => {
  it("batches rubrique snapshots over the six page globals once per family read", async () => {
    const { fake, source } = cmsContract()
    fake.resetCalls()
    const snapshots = await source.readRubriqueSnapshots()

    expect(snapshots).toHaveLength(11)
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
    await source.readDomaineSnapshots("eclairage")
    expect(fake.calls).toHaveLength(1)
    expect(fake.calls[0]).toMatchObject({
      kind: "find",
      args: {
        collection: "domaines",
        where: { slug: { equals: "eclairage" } },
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

  it("reads project snapshots from Payload, strips un-cleared media and carries contact hqCoordinates (#230)", async () => {
    const { fake, source } = cmsContract()

    fake.resetCalls()
    const family = await source.readRealisationSnapshots()
    expect(family.hasPublishedCaseStudy).toBe(true)
    expect(family.candidates.map((c) => c.slug)).toEqual([
      "rabat-avenue-mohammed-vi",
      "kenitra-chantier-en-cours",
      "temara-non-carte",
      "sale-brouillon",
    ])
    expect(fake.calls.some((c) => c.kind === "find" && c.args.collection === "projects")).toBe(true)

    const mapped = family.candidates[0]?.document
    expect(mapped).toBeTruthy()
    expect(mapped?.showOnMap).toBe(true)
    expect(mapped?.clientName).toBe("Maître d’ouvrage autorisé")
    expect(mapped?.domains).toEqual(["eclairage"])
    expect(mapped?.service).toBe("Éclairage")
    expect(mapped?.cover?.mediaId).toBe("101")
    expect(mapped?.gallery?.map((g) => g.mediaId)).toEqual(["101"])
    expect(mapped?.mapItems).toHaveLength(1)
    expect(mapped?.mapItems?.[0]).toMatchObject({
      id: "trace-ave",
      label: "Avenue Mohammed VI",
      type: "line",
      precision: "exact",
      centroid: { lng: -6.84, lat: 33.99 },
    })
    expect(mapped?.mapItems?.[0]?.photos?.map((p) => p.mediaId)).toEqual(["101"])

    // Unauthorised client name must not leave the CMS provider.
    const unauth = family.candidates.find((c) => c.slug === "temara-non-carte")
    expect(unauth?.document?.clientName).toBeUndefined()

    // End-to-end projection through buildPresenceMapLocations excludes ongoing,
    // draft and un-opted-in records cleanly.
    const publishedDocs = family.candidates
      .filter((c) => c.hasPublishedRevision && c.document !== null)
      .map((c) => c.document!)
    const domainDocs = (await source.readDomaineSnapshots())
      .filter((d) => d.document !== null)
      .map((d) => d.document!)
    const projected = await buildPresenceMapLocations(publishedDocs, domainDocs, (id) =>
      source.getMedia(id)
    )
    expect(projected.map((loc) => loc.id)).toEqual([
      "rabat-avenue-mohammed-vi:trace-ave",
    ])
    expect(projected[0]?.photos.map((p) => p.id)).toEqual(["101"])

    // Contact global carries optional hqCoordinates override.
    const [contactSnapshot] = await source.readRubriqueSnapshots("contact")
    expect(contactSnapshot?.document?.hqCoordinates).toEqual({
      lat: 33.9562,
      lng: -6.8719,
    })

    // Actualité stub stays query-free.
    fake.resetCalls()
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
