/**
 * Scenario expectations — the independent source of truth for the HTTP suite.
 *
 * These lists are derived from the decided documents, not from the code under
 * test: CDC tier composition and navigation order
 * (docs/spec/p1-website-build.md "Rubriques, gates and navigation",
 * docs/content/information-architecture.md §Navigation), the published domain
 * set (IA §Domaines d'activité), the careers page model and F-113 gate
 * (docs/forms/contact-careers-forms.md §4.4/§4.9), the approved metadata
 * (docs/seo/seo-metadata.md §3.3) and the sitemap rule (SEO §6.2). The fixture
 * corpus in `content/fixtures/` encodes the same intent as data; if fixture and
 * docs drift, this suite goes red — that is the point.
 *
 * `scripts/test-http.mjs` starts the production server once per scenario with
 * `CONTENT_SCENARIO=<name>` and runs the whole suite with
 * `TEST_HTTP_SCENARIO=<name>`, so the same test body proves both sides of a
 * gate: the scenario where the route is open and the one where it is closed.
 */

export type ScenarioName =
  | "p1"
  | "p2"
  | "p3"
  | "p1-gates-closed"
  | "p1-recrutement"
  | "p1-portfolio"
  | "p1-hero-image"
  | "p1-realisations-one"
  | "p1-realisations-same-domaine"
  | "p1-realisations-media"
  | "p1-realisations-filter"
  | "p1-chantiers-en-cours"
  | "p1-chantiers-mixte"
  | "p1-presence-map"
  | "p1-presence-map-single-domain"

export const SCENARIO_NAMES: readonly ScenarioName[] = [
  "p1",
  "p2",
  "p3",
  "p1-gates-closed",
  "p1-recrutement",
  "p1-hero-image",
  "p1-portfolio",
  "p1-realisations-one",
  "p1-realisations-same-domaine",
  "p1-realisations-media",
  "p1-realisations-filter",
  "p1-chantiers-en-cours",
  "p1-chantiers-mixte",
  "p1-presence-map",
  "p1-presence-map-single-domain",
]

export const SCENARIO: ScenarioName = (() => {
  const name = (process.env.TEST_HTTP_SCENARIO ?? "p1").trim() || "p1"
  if (!SCENARIO_NAMES.includes(name as ScenarioName)) {
    throw new Error(
      `Unknown TEST_HTTP_SCENARIO "${name}". The orchestrator only starts the known scenarios: ${SCENARIO_NAMES.join(", ")}.`
    )
  }
  return name as ScenarioName
})()

export interface ExpectedNavItem {
  readonly label: string
  readonly href: string
}

/** One opening rendered inline on `/carrieres` (forms doc §4.2). */
export interface ExpectedJobOpening {
  /** Record slug — no public detail route exists while it is gated. */
  readonly slug: string
  readonly title: string
  readonly contractType: string
  readonly location: string
  /** A distinctive fragment of the card summary. */
  readonly summary: string
  /** The French rendering of `postedAt` (a date, never a countdown). */
  readonly postedOn: string
}

/** Careers application channel state and inline listings for one scenario. */
export interface ScenarioCareers {
  /** F-113 gate: may `recrutement@` be published and CVs invited? */
  readonly mailboxLive: boolean
  /** The real CNDP reference required by the live notice (never blank). */
  readonly authorization?: { readonly number: string; readonly date: string }
  /** Openings that must render inline, in order (`featured` first). */
  readonly openings: readonly ExpectedJobOpening[]
  /** Approved metadata description for this gate state (SEO doc §3.3). */
  readonly description: string
  /** Titles of job records that must never render (closed or past closing date). */
  readonly hiddenOpenings: readonly string[]
}

export interface ScenarioExpectation {
  readonly name: ScenarioName
  /** Desktop row + drawer navigation, CDC order (tier-dependent). */
  readonly navigation: readonly ExpectedNavItem[]
  /** Footer/drawer utility links that exist in this scenario. */
  readonly utilities: readonly ExpectedNavItem[]
  /** Domains whose gate is open (routes expected 200). */
  readonly publishedDomains: readonly string[]
  /** Domains whose gate is closed (routes expected 404). */
  readonly gatedDomains: readonly string[]
  /** Built routes expected to return 200 in this scenario. */
  readonly openRoutes: readonly string[]
  /** Closed routes expected to return the 404 page. */
  readonly gatedRoutes: readonly string[]
  /** Exact sitemap paths, absolute path part (`""` is the homepage). */
  readonly sitemapPaths: readonly string[]
  /** Carrières gate state and inline listings. */
  readonly careers: ScenarioCareers
  /**
   * Homepage hero state of this corpus: `true` when the content carries a
   * rights-cleared documentary image, `false` for the typographic fallback
   * (the launch state — no licensed photograph exists yet, #23).
   */
  readonly heroImage: boolean
  /**
   * True when the scenario publishes at least one completed Réalisation: the
   * homepage then takes state B (tiles first). Ongoing Chantiers en cours do
   * NOT flip this flag (#156/#162): a Chantier en cours alone keeps the
   * homepage in state A while still rendering its conditional band.
   */
  readonly hasPublishedRealisations: boolean
  /** The published Réalisation state the index and fiches must render (#158). */
  readonly realisations: ScenarioRealisations
}

/** One expected published Réalisation card (fixture corpus, trame §5). */
export interface ExpectedRealisation {
  readonly slug: string
  readonly title: string
  /** Domain slug and its full Domaine d'activité title. */
  readonly domaine: string
  readonly domaineTitre: string
  /** Maître d'ouvrage name, shown when the record carries one. */
  readonly maitreOuvrage: string
  readonly lieu: string
  readonly annee: number
  readonly scope: string
  /** Whether a rights-cleared cover renders for this record in this scenario. */
  readonly media: boolean
  /** Number of rights-cleared gallery images the fiche renders (0 = omitted). */
  readonly gallery: number
  /** The three existing body fields, under the display labels of #156. */
  readonly contexte: string
  readonly solution: string
  readonly resultats: string
}

/**
 * One expected ongoing Chantier en cours (#156/#162): synthetic and anonymous,
 * no client name, no result and no testimonial. `annee` is the start year.
 */
export interface ExpectedOngoing {
  readonly slug: string
  readonly title: string
  readonly domaine: string
  readonly domaineTitre: string
  readonly lieu: string
  readonly annee: number
  readonly scope: string
  /** Optional evidenced completion year; never rendered as a public date. */
  readonly expectedCompletion?: number
}

/** The Réalisations part of the scenario state matrix (#158/#162). */
export interface ScenarioRealisations {
  /** Published completed Réalisations, featured first then newest (the seam order). */
  readonly published: readonly ExpectedRealisation[]
  /**
   * Published ongoing Chantiers en cours, newest first (#156/#162): the band
   * order. The homepage shows the first two; the index shows all of them.
   */
  readonly ongoing: readonly ExpectedOngoing[]
  /** Domain slugs that receive a filter tab: only at two completed Domaines or more. */
  readonly tabs: readonly string[]
}

/** The five P1 rubriques — CDC order, Accueil first. */
const P1_NAVIGATION: readonly ExpectedNavItem[] = [
  { label: "Accueil", href: "/" },
  { label: "À propos", href: "/a-propos" },
  { label: "Domaines d’activité", href: "/domaines-activite" },
  { label: "Réalisations", href: "/realisations" },
  { label: "Contact", href: "/contact" },
]

/** The six P1 domains (IA §Domaines d'activité, owner decision 2026-12-27). */
const P1_DOMAINS = [
  "electricite-reseaux",
  "eclairage",
  "energies-renouvelables",
  "fourniture-integration-solutions-techniques",
  "froid-climatisation",
  "maintenance-renovation",
] as const

/** No domain is code-gated: all six publish through the normal decision. */
const GATED_DOMAINS: readonly string[] = []

/** The five P1 rubriques' routes. */
const P1_ROUTES = P1_NAVIGATION.map((item) => item.href)

/**
 * The legal utility pages are P1 pages delivered by #28; an email-first contact
 * page must link the privacy policy, so they are published in every scenario.
 */
const LEGAL_ROUTES = [
  "/mentions-legales",
  "/politique-de-confidentialite",
] as const

/**
 * Carrières is a footer-only utility page (IA §Navigation): it is part of the
 * footer from P1 on and never enters the desktop row or the drawer's main
 * navigation.
 */
const CAREERS_ROUTE = "/carrieres"
const CAREERS_UTILITY: ExpectedNavItem = {
  label: "Carrières",
  href: CAREERS_ROUTE,
}

/** Published utilities in registry order: Carrières (#27), then legal (#28). */
const UTILITIES: readonly ExpectedNavItem[] = [
  CAREERS_UTILITY,
  { label: "Mentions légales", href: "/mentions-legales" },
  {
    label: "Politique de confidentialité",
    href: "/politique-de-confidentialite",
  },
]

/** Approved Carrières metadata title (SEO doc §3.3, one brand suffix). */
export const CAREERS_TITLE = "Carrières et offres d’emploi — HAY2010"

/**
 * Approved metadata descriptions (SEO doc §3.3). The live description invites
 * a spontaneous application, so it is a gated claim until F-113 opens; the
 * pending description only points at the openings and the contact route.
 */
export const CAREERS_DESCRIPTION_PENDING =
  "Découvrez les offres d’emploi de HAY2010, entreprise d’électricité, d’éclairage et d’énergies renouvelables à Rabat, et comment nous contacter."
export const CAREERS_DESCRIPTION_LIVE =
  "Rejoignez HAY2010, entreprise d’électricité, d’éclairage et d’énergies renouvelables à Rabat. Consultez nos offres et envoyez votre candidature spontanée."

/**
 * The owner-published fixture openings, in render order: `featured` first, then
 * `postedAt` descending (forms doc §4.2). The third fixture record is past its
 * closing date and must stay hidden even when published.
 */
export const CAREERS_OPENINGS: readonly ExpectedJobOpening[] = [
  {
    slug: "electricien-hta-bt",
    title: "Électricien HTA-BT",
    contractType: "CDI",
    location: "Rabat",
    summary: "Raccordement, pose et mise en service de réseaux HTA-BT",
    postedOn: "2 novembre 2026",
  },
  {
    slug: "chef-de-chantier-eclairage-public",
    title: "Chef de chantier éclairage public",
    contractType: "CDI",
    location: "Rabat",
    summary: "Encadrement des équipes de pose",
    postedOn: "10 novembre 2026",
  },
]

/** A published record whose closing date is past — never an opening (§4.2). */
export const CAREERS_EXPIRED_OPENING_TITLE = "Technicien CFO/CFA"
export const CAREERS_EXPIRED_OPENING_SLUG = "technicien-cfo-cfa"

/**
 * Approved fixed behaviour strings — forms doc §4.9. Hardcoded here (not
 * imported from the implementation) so the suite fails if the wording drifts.
 */
export const CAREERS_EMPTY_STATE = "Aucune offre n’est ouverte pour le moment."
export const CAREERS_PENDING_LINE =
  "Les candidatures ne sont pas ouvertes sur ce site pour le moment."
export const CAREERS_PENDING_CTA =
  "Une question sur nos offres ? Écrivez-nous à contact@hay2010.ma."
export const CAREERS_SPONTANEOUS_TITLE = "Candidature spontanée"
export const CAREERS_SPONTANEOUS_BODY_FRAGMENT =
  "Envoyez-nous votre CV et une courte présentation"
export const CAREERS_LIVE_CTA = "Postuler par e-mail"
export const CAREERS_NOTICE_FRAGMENT =
  "Les candidatures sont reçues à l’adresse indiquée sur cette page."

/** The CNDP reference the F-113 simulation publishes (fictitious on purpose). */
const SIMULATED_AUTHORIZATION = {
  number: "F113-SIMULATION",
  date: "01/01/2027",
} as const

/** F-113 closed: questions to contact@ only, no CV invitation (§4.4). */
const CAREERS_PENDING: ScenarioCareers = {
  mailboxLive: false,
  openings: [],
  hiddenOpenings: [],
  description: CAREERS_DESCRIPTION_PENDING,
}

/** F-113 closed but the owner published openings: still no CV invitation. */
const CAREERS_PENDING_WITH_OPENINGS: ScenarioCareers = {
  mailboxLive: false,
  openings: CAREERS_OPENINGS,
  hiddenOpenings: [CAREERS_EXPIRED_OPENING_TITLE],
  description: CAREERS_DESCRIPTION_PENDING,
}

/** F-113 granted: careers mailbox, spontaneous applications and the notice. */
const CAREERS_LIVE: ScenarioCareers = {
  mailboxLive: true,
  authorization: SIMULATED_AUTHORIZATION,
  openings: CAREERS_OPENINGS,
  hiddenOpenings: [CAREERS_EXPIRED_OPENING_TITLE],
  description: CAREERS_DESCRIPTION_LIVE,
}

const domainPath = (slug: string) => `/domaines-activite/${slug}`

/**
 * Slugs that must never open in any scenario. The published fiche family opens
 * on the first published case study (completed or ongoing); an unpublished
 * slug resolves to the branded 404. `/realisations/en-cours` is not a route:
 * #156/#162 adds no new route for ongoing work, so that URL stays 404 in every
 * scenario.
 */
export const GATED_CASE_STUDY_ROUTES = [
  "/realisations/projet-non-publie",
  "/realisations/en-cours",
] as const

/** The three published sample Réalisations of the p1-portfolio corpus. */
export const P1_PORTFOLIO_PROJECT_ROUTES = [
  "/realisations/eclairage-public-rabat-sale-2024",
  "/realisations/postes-transformation-kenitra-2023",
  "/realisations/cfo-cfa-casablanca-2024",
] as const

/**
 * The four fixture Réalisations (content/fixtures/site.ts) and the facts the
 * served index and fiches must show (#156 "Réalisations index / Fiche").
 */
const REALISATION_ECLAIRAGE: ExpectedRealisation = {
  slug: "eclairage-public-rabat-sale-2024",
  title: "Rénovation de l’éclairage public",
  domaine: "eclairage",
  domaineTitre: "Éclairage",
  maitreOuvrage: "Maître d’ouvrage public",
  lieu: "Rabat-Salé-Kénitra",
  annee: 2024,
  scope:
    "Remplacement de 320 luminaires et mise en service de 12 armoires de commande.",
  media: false,
  gallery: 0,
  contexte:
    "Le réseau d’éclairage présentait des pannes récurrentes et une consommation élevée.",
  solution:
    "Étude photométrique, remplacement des luminaires par des LED et reprise des armoires de commande.",
  resultats:
    "Un éclairage homogène, une maintenance simplifiée et une consommation maîtrisée.",
}

const REALISATION_TEMARA: ExpectedRealisation = {
  slug: "eclairage-public-temara-2022",
  title: "Rénovation de l’éclairage public à Témara",
  domaine: "eclairage",
  domaineTitre: "Éclairage",
  maitreOuvrage: "Collectivité locale",
  lieu: "Témara",
  annee: 2022,
  scope: "Remplacement de 180 luminaires et reprise des armoires de commande.",
  media: false,
  gallery: 0,
  contexte:
    "Le réseau d’éclairage de plusieurs quartiers présentait des pannes récurrentes.",
  solution:
    "Diagnostic du réseau, remplacement des luminaires et reprise des armoires de commande.",
  resultats:
    "Un réseau homogène et une maintenance simplifiée pour la collectivité.",
}

const REALISATION_POSTES: ExpectedRealisation = {
  slug: "postes-transformation-kenitra-2023",
  title: "Deux postes de transformation à Kénitra",
  domaine: "electricite-reseaux",
  domaineTitre: "Électricité & réseaux",
  maitreOuvrage: "Collectivité locale",
  lieu: "Kénitra",
  annee: 2023,
  scope:
    "Fourniture, pose et raccordement de deux postes MT/BT pour un nouveau quartier.",
  media: false,
  gallery: 0,
  contexte:
    "Le quartier ne disposait pas du raccordement nécessaire à sa mise en service.",
  solution:
    "Génie civil, pose des postes, raccordement HTA et essais de mise en service.",
  resultats:
    "Deux postes livrés et raccordés, prêts pour le raccordement des abonnés.",
}

const REALISATION_CFO_CFA: ExpectedRealisation = {
  slug: "cfo-cfa-casablanca-2024",
  title: "Distribution CFO/CFA d’un bâtiment tertiaire",
  domaine: "electricite-reseaux",
  domaineTitre: "Électricité & réseaux",
  maitreOuvrage: "Client privé",
  lieu: "Casablanca",
  annee: 2024,
  scope:
    "Tableaux, câblage et mise en service de la distribution électrique d’un immeuble de bureaux.",
  media: false,
  gallery: 0,
  contexte:
    "Une distribution à reprendre sans interrompre l’exploitation du bâtiment.",
  solution:
    "Phasage des coupures, pose des tableaux et reprise des câblages CFO/CFA.",
  resultats:
    "Une installation conforme, documentée et réceptionnée par le maître d’ouvrage.",
}

/**
 * The synthetic ongoing Chantiers en cours of content/fixtures/site.ts, newest
 * first (`publishedAt` descending: 2026-12-01, 2026-11-15, 2026-10-01).
 */
const ONGOING_ECLAIRAGE: ExpectedOngoing = {
  slug: "renovation-eclairage-public-rabat-en-cours",
  title: "Rénovation de l’éclairage public — chantier en cours",
  domaine: "eclairage",
  domaineTitre: "Éclairage",
  lieu: "Rabat-Salé-Kénitra",
  annee: 2026,
  scope:
    "Remplacement de luminaires et reprise des armoires de commande, chantier en cours.",
  expectedCompletion: 2027,
}

const ONGOING_CFO_CFA: ExpectedOngoing = {
  slug: "distribution-electrique-batiment-en-cours",
  title: "Distribution électrique d’un bâtiment tertiaire — chantier en cours",
  domaine: "electricite-reseaux",
  domaineTitre: "Électricité & réseaux",
  lieu: "Casablanca",
  annee: 2026,
  scope:
    "Phasage des coupures, pose des tableaux et reprise des câblages CFO/CFA.",
}

const ONGOING_HTA: ExpectedOngoing = {
  slug: "renforcement-reseau-hta-kenitra-en-cours",
  title: "Renforcement d’un réseau HTA — chantier en cours",
  domaine: "electricite-reseaux",
  domaineTitre: "Électricité & réseaux",
  lieu: "Kénitra",
  annee: 2025,
  scope:
    "Reprise des liaisons HTA et essais de mise en service, chantier en cours.",
}

/** The ongoing band order of the mixed scenario: newest first, all three. */
const MIXTE_ONGOING: readonly ExpectedOngoing[] = [
  ONGOING_ECLAIRAGE,
  ONGOING_CFO_CFA,
  ONGOING_HTA,
]

/** The two completed Réalisations of the mixed scenario (two Domaines → tabs). */
const MIXTE_REALISATIONS: readonly ExpectedRealisation[] = [
  REALISATION_ECLAIRAGE,
  REALISATION_CFO_CFA,
]

/**
 * The mixed scenario's tab order follows the completed Réalisations' Domaines
 * only (Domaines registry order): the third Domaine carries an ongoing record
 * only, so it never becomes a tab (#156/#162).
 */
const MIXTE_TABS = ["electricite-reseaux", "eclairage"] as const

/** The three p1-portfolio titles, featured first then newest. */
const PORTFOLIO_REALISATIONS: readonly ExpectedRealisation[] = [
  REALISATION_ECLAIRAGE,
  REALISATION_POSTES,
  REALISATION_CFO_CFA,
]

/**
 * Tab order follows the Domaine registry order
 * (electricite-reseaux → eclairage).
 */
const PORTFOLIO_TABS = [
  "electricite-reseaux",
  "eclairage",
] as const

/** No published Réalisation: the launch state and every non-project scenario. */
const NO_PUBLISHED_REALISATIONS: ScenarioRealisations = {
  published: [],
  ongoing: [],
  tabs: [],
}

/** The fiche path of one expected published Réalisation. */
const fichePath = (realisation: { readonly slug: string }) =>
  `/realisations/${realisation.slug}`

/** Sitemap: published rubriques with a page document + published domains. */
function sitemapPathsFor(
  pageRoutes: readonly string[],
  domains: readonly string[]
): readonly string[] {
  return [
    ...pageRoutes.map((route) => (route === "/" ? "" : route)),
    ...domains.map(domainPath),
  ]
}

type BaseScenarioName =
  | "p1"
  | "p2"
  | "p3"
  | "p1-gates-closed"
  | "p1-recrutement"
  | "p1-portfolio"

const BASE_EXPECTATIONS: Readonly<
  Record<BaseScenarioName, ScenarioExpectation>
> = {
  /*
   * P1 launch state: five nav items, six domains, the Carrières utility page
   * and the legal utilities published (#27/#28). No opening is confirmed by the
   * owner, so the page renders its honest empty state; the F-113 careers channel
   * stays closed and no CV is invited.
   */
  p1: {
    name: "p1",
    navigation: P1_NAVIGATION,
    utilities: UTILITIES,
    publishedDomains: [...P1_DOMAINS],
    gatedDomains: [...GATED_DOMAINS],
    openRoutes: [
      ...P1_ROUTES,
      ...LEGAL_ROUTES,
      CAREERS_ROUTE,
      ...P1_DOMAINS.map(domainPath),
    ],
    gatedRoutes: [
      ...GATED_DOMAINS.map(domainPath),
      "/moyens-et-competences",
      "/references-et-partenaires",
      "/actualites",
      ...GATED_CASE_STUDY_ROUTES,
    ],
    sitemapPaths: sitemapPathsFor(
      [...P1_ROUTES, ...LEGAL_ROUTES, CAREERS_ROUTE],
      [...P1_DOMAINS]
    ),
    careers: CAREERS_PENDING,
    heroImage: false,
    hasPublishedRealisations: false,
    realisations: NO_PUBLISHED_REALISATIONS,
  },

  /*
   * Homepage state B (#157): the P1 launch plus the three published sample
   * Réalisations of content/fixtures/scenarios/p1-portfolio.ts. The homepage
   * switches to its projects-first order and the fiche family is open.
   */
  "p1-portfolio": {
    name: "p1-portfolio",
    navigation: P1_NAVIGATION,
    utilities: UTILITIES,
    publishedDomains: [...P1_DOMAINS],
    gatedDomains: [...GATED_DOMAINS],
    openRoutes: [
      ...P1_ROUTES,
      ...LEGAL_ROUTES,
      CAREERS_ROUTE,
      ...P1_DOMAINS.map(domainPath),
      ...P1_PORTFOLIO_PROJECT_ROUTES,
    ],
    gatedRoutes: [
      ...GATED_DOMAINS.map(domainPath),
      "/moyens-et-competences",
      "/references-et-partenaires",
      "/actualites",
      ...GATED_CASE_STUDY_ROUTES,
    ],
    sitemapPaths: sitemapPathsFor(
      [
        ...P1_ROUTES,
        ...LEGAL_ROUTES,
        CAREERS_ROUTE,
        ...P1_PORTFOLIO_PROJECT_ROUTES,
      ],
      [...P1_DOMAINS]
    ),
    careers: CAREERS_PENDING,
    heroImage: false,
    hasPublishedRealisations: true,
    realisations: {
      published: PORTFOLIO_REALISATIONS,
      ongoing: [],
      tabs: [...PORTFOLIO_TABS],
    },
  },

  /*
   * P2 gate simulation: the scenario policy opens the P2 rubriques and all
   * five domains, but Moyens and Références have no page document in the
   * fixture corpus. Their Publication decision therefore names the missing
   * required page document: they are NOT public, so they stay out of the
   * navigation and the sitemap (a nuanced page must not leave an empty link;
   * SEO §6.2) and their route answers 404. The owner-published openings
   * simulate the populated Carrières state while F-113 stays closed.
   */
  p2: {
    name: "p2",
    navigation: P1_NAVIGATION,
    utilities: UTILITIES,
    publishedDomains: [...P1_DOMAINS, ...GATED_DOMAINS],
    gatedDomains: [],
    openRoutes: [
      ...P1_ROUTES,
      ...LEGAL_ROUTES,
      CAREERS_ROUTE,
      ...[...P1_DOMAINS, ...GATED_DOMAINS].map(domainPath),
    ],
    gatedRoutes: [
      "/moyens-et-competences",
      "/references-et-partenaires",
      "/actualites",
      ...GATED_CASE_STUDY_ROUTES,
    ],
    sitemapPaths: sitemapPathsFor(
      [...P1_ROUTES, ...LEGAL_ROUTES, CAREERS_ROUTE],
      [...P1_DOMAINS, ...GATED_DOMAINS]
    ),
    careers: CAREERS_PENDING_WITH_OPENINGS,
    heroImage: false,
    hasPublishedRealisations: false,
    realisations: NO_PUBLISHED_REALISATIONS,
  },

  /*
   * P3 gate simulation: the scenario policy opens Actualités too, but it still
   * has no page document, so the Publication decision is not public: it stays
   * out of the navigation and the sitemap until its page and route ship, and
   * the route answers 404. Carrières keeps the populated openings and the
   * F-113-closed channel from p2; the documentless P2 rubriques stay not public.
   */
  p3: {
    name: "p3",
    navigation: P1_NAVIGATION,
    utilities: UTILITIES,
    publishedDomains: [...P1_DOMAINS, ...GATED_DOMAINS],
    gatedDomains: [],
    openRoutes: [
      ...P1_ROUTES,
      ...LEGAL_ROUTES,
      CAREERS_ROUTE,
      ...[...P1_DOMAINS, ...GATED_DOMAINS].map(domainPath),
    ],
    gatedRoutes: [
      "/moyens-et-competences",
      "/references-et-partenaires",
      "/actualites",
      ...GATED_CASE_STUDY_ROUTES,
    ],
    sitemapPaths: sitemapPathsFor(
      [...P1_ROUTES, ...LEGAL_ROUTES, CAREERS_ROUTE],
      [...P1_DOMAINS, ...GATED_DOMAINS]
    ),
    careers: CAREERS_PENDING_WITH_OPENINGS,
    heroImage: false,
    hasPublishedRealisations: false,
    realisations: NO_PUBLISHED_REALISATIONS,
  },

  /*
   * Gate regression: the P1 launch state with one P1 rubrique (À propos) and
   * one P1 domain (Éclairage) closed. Their routes exist and return 200
   * under p1, so a failure here proves the gate itself drove the 404. Carrières
   * stays open like p1 but publishes no opening: the honest empty state.
   */
  "p1-gates-closed": {
    name: "p1-gates-closed",
    navigation: [P1_NAVIGATION[0], P1_NAVIGATION[2], P1_NAVIGATION[3], P1_NAVIGATION[4]],
    utilities: UTILITIES,
    publishedDomains: [
      "electricite-reseaux",
      "energies-renouvelables",
      "fourniture-integration-solutions-techniques",
      "froid-climatisation",
      "maintenance-renovation",
    ],
    gatedDomains: ["eclairage"],
    openRoutes: [
      "/",
      "/domaines-activite",
      "/realisations",
      "/contact",
      ...LEGAL_ROUTES,
      CAREERS_ROUTE,
      domainPath("electricite-reseaux"),
      domainPath("energies-renouvelables"),
      domainPath("fourniture-integration-solutions-techniques"),
      domainPath("froid-climatisation"),
      domainPath("maintenance-renovation"),
    ],
    gatedRoutes: [
      "/a-propos",
      domainPath("eclairage"),
      ...GATED_DOMAINS.map(domainPath),
      ...GATED_CASE_STUDY_ROUTES,
    ],
    sitemapPaths: sitemapPathsFor(
      [
        "/",
        "/domaines-activite",
        "/realisations",
        "/contact",
        ...LEGAL_ROUTES,
        CAREERS_ROUTE,
      ],
      [
        "electricite-reseaux",
        "energies-renouvelables",
        "fourniture-integration-solutions-techniques",
        "froid-climatisation",
        "maintenance-renovation",
      ]
    ),
    careers: CAREERS_PENDING,
    heroImage: false,
    hasPublishedRealisations: false,
    realisations: NO_PUBLISHED_REALISATIONS,
  },

  /*
   * F-113-granted simulation (forms doc §2.3 "Public launch, F-113 ready"):
   * P1 plus the careers mailbox live and owner-published openings. The CNDP
   * reference is fictitious: it proves the page publishes `recrutement@`,
   * invites CVs by e-mail and renders the approved notice only with a real
   * number and date — never a blank `n°`.
   */
  "p1-recrutement": {
    name: "p1-recrutement",
    navigation: P1_NAVIGATION,
    utilities: UTILITIES,
    publishedDomains: [...P1_DOMAINS],
    gatedDomains: [...GATED_DOMAINS],
    openRoutes: [
      ...P1_ROUTES,
      ...LEGAL_ROUTES,
      CAREERS_ROUTE,
      ...P1_DOMAINS.map(domainPath),
    ],
    gatedRoutes: [
      ...GATED_DOMAINS.map(domainPath),
      "/moyens-et-competences",
      "/references-et-partenaires",
      "/actualites",
      ...GATED_CASE_STUDY_ROUTES,
    ],
    sitemapPaths: sitemapPathsFor(
      [...P1_ROUTES, ...LEGAL_ROUTES, CAREERS_ROUTE],
      [...P1_DOMAINS]
    ),
    careers: CAREERS_LIVE,
    heroImage: false,
    hasPublishedRealisations: false,
    realisations: NO_PUBLISHED_REALISATIONS,
  },
}

export const EXPECTATIONS: Readonly<Record<ScenarioName, ScenarioExpectation>> =
  {
    ...BASE_EXPECTATIONS,

    /*
     * #23 hero image state: the P1 launch gates with a cleared documentary image
     * supplied through the content seam (see content/fixtures/scenarios/
     * p1-hero-image.ts). No licensed photograph exists at launch, so this
     * test-only corpus is how the image path is proven; `p1` keeps the
     * typographic fallback.
     */
    "p1-hero-image": {
      ...BASE_EXPECTATIONS.p1,
      name: "p1-hero-image",
      heroImage: true,
    },

    /*
     * #158 one-published state: one typographic fiche, one Domaine only, so
     * the filter tabs must not render.
     */
    "p1-realisations-one": {
      ...BASE_EXPECTATIONS.p1,
      name: "p1-realisations-one",
      openRoutes: [
        ...BASE_EXPECTATIONS.p1.openRoutes,
        fichePath(REALISATION_ECLAIRAGE),
      ],
      sitemapPaths: [
        ...BASE_EXPECTATIONS.p1.sitemapPaths,
        fichePath(REALISATION_ECLAIRAGE),
      ],
      hasPublishedRealisations: true,
      realisations: {
        published: [REALISATION_ECLAIRAGE],
        ongoing: [],
        tabs: [],
      },
    },

    /*
     * #158 one-Domaine state with two published records: the tabs key on two
     * Domaines, not two records (none here), and each fiche has one related
     * published fiche in the same Domaine.
     */
    "p1-realisations-same-domaine": {
      ...BASE_EXPECTATIONS.p1,
      name: "p1-realisations-same-domaine",
      openRoutes: [
        ...BASE_EXPECTATIONS.p1.openRoutes,
        fichePath(REALISATION_ECLAIRAGE),
        fichePath(REALISATION_TEMARA),
      ],
      sitemapPaths: [
        ...BASE_EXPECTATIONS.p1.sitemapPaths,
        fichePath(REALISATION_ECLAIRAGE),
        fichePath(REALISATION_TEMARA),
      ],
      hasPublishedRealisations: true,
      realisations: {
        published: [REALISATION_ECLAIRAGE, REALISATION_TEMARA],
        ongoing: [],
        tabs: [],
      },
    },

    /*
     * #158 cleared-media state: two Domaines so the tabs render; one record
     * carries a rights-cleared cover and two cleared gallery images, the other
     * carries a cover whose right is still pending (it must stay unseen).
     */
    "p1-realisations-media": {
      ...BASE_EXPECTATIONS.p1,
      name: "p1-realisations-media",
      openRoutes: [
        ...BASE_EXPECTATIONS.p1.openRoutes,
        fichePath(REALISATION_POSTES),
        fichePath(REALISATION_CFO_CFA),
      ],
      sitemapPaths: [
        ...BASE_EXPECTATIONS.p1.sitemapPaths,
        fichePath(REALISATION_POSTES),
        fichePath(REALISATION_CFO_CFA),
      ],
      hasPublishedRealisations: true,
      realisations: {
        published: [
          REALISATION_POSTES,
          { ...REALISATION_CFO_CFA, media: true, gallery: 2 },
        ],
        ongoing: [],
        tabs: [],
      },
    },

    /*
     * Browser filter-reset state: two sample Réalisations in Éclairage public
     * (Rabat-Salé and Témara) and one in Installations électriques (CFO/CFA).
     * The three-record size matches the homepage's featured-first cap, so the
     * existing homepage assertions hold; ?domaine=eclairage keeps two
     * cards so the browser gate can scroll before switching tabs. Expectations
     * follow the provider order: featured first, then newest publishedAt.
     */
    "p1-realisations-filter": {
      ...BASE_EXPECTATIONS.p1,
      name: "p1-realisations-filter",
      openRoutes: [
        ...BASE_EXPECTATIONS.p1.openRoutes,
        fichePath(REALISATION_ECLAIRAGE),
        fichePath(REALISATION_CFO_CFA),
        fichePath(REALISATION_TEMARA),
      ],
      sitemapPaths: [
        ...BASE_EXPECTATIONS.p1.sitemapPaths,
        fichePath(REALISATION_ECLAIRAGE),
        fichePath(REALISATION_CFO_CFA),
        fichePath(REALISATION_TEMARA),
      ],
      hasPublishedRealisations: true,
      realisations: {
        published: [REALISATION_ECLAIRAGE, REALISATION_CFO_CFA, REALISATION_TEMARA],
        ongoing: [],
        tabs: ["electricite-reseaux", "eclairage"],
      },
    },

    /*
     * #162 one-Chantier-en-cours-only state: no completed Réalisation (the
     * homepage stays state A and the index keeps its fallback) plus one
     * published ongoing record, which alone renders the band and opens its
     * fiche. No tab exists; the sitemap keeps the published ongoing fiche.
     */
    "p1-chantiers-en-cours": {
      ...BASE_EXPECTATIONS.p1,
      name: "p1-chantiers-en-cours",
      openRoutes: [
        ...BASE_EXPECTATIONS.p1.openRoutes,
        fichePath(ONGOING_ECLAIRAGE),
      ],
      sitemapPaths: [
        ...BASE_EXPECTATIONS.p1.sitemapPaths,
        fichePath(ONGOING_ECLAIRAGE),
      ],
      hasPublishedRealisations: false,
      realisations: {
        published: [],
        ongoing: [ONGOING_ECLAIRAGE],
        tabs: [],
      },
    },

    /*
     * #162 completed plus ongoing state: two completed Réalisations in two
     * Domaines (tab switch present) and three ongoing Chantiers en cours. The
     * homepage stays state B and caps its newest-first ongoing band at two;
     * the index shows all three above the completed grid; tabs and ?domaine=
     * key on the completed set only.
     */
    "p1-chantiers-mixte": {
      ...BASE_EXPECTATIONS.p1,
      name: "p1-chantiers-mixte",
      openRoutes: [
        ...BASE_EXPECTATIONS.p1.openRoutes,
        ...MIXTE_REALISATIONS.map((realisation) => fichePath(realisation)),
        ...MIXTE_ONGOING.map((ongoing) => fichePath(ongoing)),
      ],
      sitemapPaths: [
        ...BASE_EXPECTATIONS.p1.sitemapPaths,
        ...MIXTE_REALISATIONS.map((realisation) => fichePath(realisation)),
        ...MIXTE_ONGOING.map((ongoing) => fichePath(ongoing)),
      ],
      hasPublishedRealisations: true,
      realisations: {
        published: MIXTE_REALISATIONS,
        ongoing: MIXTE_ONGOING,
        tabs: [...MIXTE_TABS],
      },
    },

    /*
     * #228 Carte de présence state: mapped completed Réalisations across two
     * Domaines (with cleared/pending per-street photos, LineString + Point
     * traces, and one Mode anonymisé entry), plus an un-opted-in completed
     * Réalisation and a published Chantier en cours that MUST stay excluded
     * from the map and Liste des implantations.
     */
    "p1-presence-map": {
      ...BASE_EXPECTATIONS.p1,
      name: "p1-presence-map",
      openRoutes: [
        ...BASE_EXPECTATIONS.p1.openRoutes,
        fichePath(REALISATION_ECLAIRAGE),
        fichePath(REALISATION_POSTES),
        fichePath(REALISATION_CFO_CFA),
        fichePath(REALISATION_TEMARA),
        fichePath(ONGOING_ECLAIRAGE),
      ],
      sitemapPaths: [
        ...BASE_EXPECTATIONS.p1.sitemapPaths,
        fichePath(REALISATION_ECLAIRAGE),
        fichePath(REALISATION_POSTES),
        fichePath(REALISATION_CFO_CFA),
        fichePath(REALISATION_TEMARA),
        fichePath(ONGOING_ECLAIRAGE),
      ],
      hasPublishedRealisations: true,
      realisations: {
        published: [
          { ...REALISATION_ECLAIRAGE, media: true, gallery: 1 },
          {
            ...REALISATION_POSTES,
            maitreOuvrage: "",
            media: false,
            gallery: 0,
          },
          { ...REALISATION_CFO_CFA, media: true, gallery: 1 },
          REALISATION_TEMARA,
        ],
        ongoing: [ONGOING_ECLAIRAGE],
        tabs: [...PORTFOLIO_TABS],
      },
    },

    /*
     * #229 Carte de présence single-domain state: two mapped completed
     * Réalisations (three traces) strictly inside Éclairage so domain
     * filter pills remain hidden while Accueil auto-fit and Contact's
     * « Voir nos réalisations sur la carte » button activate.
     */
    "p1-presence-map-single-domain": {
      ...BASE_EXPECTATIONS.p1,
      name: "p1-presence-map-single-domain",
      openRoutes: [
        ...BASE_EXPECTATIONS.p1.openRoutes,
        fichePath(REALISATION_ECLAIRAGE),
        fichePath(REALISATION_TEMARA),
      ],
      sitemapPaths: [
        ...BASE_EXPECTATIONS.p1.sitemapPaths,
        fichePath(REALISATION_ECLAIRAGE),
        fichePath(REALISATION_TEMARA),
      ],
      hasPublishedRealisations: true,
      realisations: {
        published: [REALISATION_ECLAIRAGE, REALISATION_TEMARA],
        ongoing: [],
        tabs: [],
      },
    },
  }

export const scenario: ScenarioExpectation = EXPECTATIONS[SCENARIO]

/** Route that no page defines — used to observe the router's 404 document. */
export const UNKNOWN_ROUTE = "/cette-page-n-existe-pas"
