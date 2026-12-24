/**
 * Fixture provider — the default content source for development, the build
 * gate and the whole HTTP test strategy (spec: "Testing Decisions").
 *
 * It imports the type-checked corpus tracked in `content/fixtures/`:
 * - `site.ts` holds the documents (pages, domains, actualités, media, projects);
 * - `scenarios/<name>.ts` holds every publish gate for one site state.
 *
 * The scenario is selected by `CONTENT_SCENARIO` (default `p1`). Scenarios are
 * data, never `if` branches in components: opening or closing a gate is a
 * corpus edit. No database, no network, no filesystem access at request time —
 * the corpus is imported statically so it is bundled with the server build.
 *
 * `lib/content/model.ts` declares the model this corpus must satisfy: the total
 * block-kind inventory and the `FixtureCorpus` / `FixtureScenario` contracts.
 * The corpus modules are code, declared with `satisfies`, so the imports below
 * are checked into that contract rather than trusted into it.
 */
import siteFixture from "@/content/fixtures/site"
import p1Scenario from "@/content/fixtures/scenarios/p1"
import p2Scenario from "@/content/fixtures/scenarios/p2"
import p3Scenario from "@/content/fixtures/scenarios/p3"
import p1GatesClosedScenario from "@/content/fixtures/scenarios/p1-gates-closed"
import p1RecrutementScenario from "@/content/fixtures/scenarios/p1-recrutement"
import p1HeroImageScenario from "@/content/fixtures/scenarios/p1-hero-image"
import p1PortfolioScenario from "@/content/fixtures/scenarios/p1-portfolio"
import p1RealisationsOneScenario from "@/content/fixtures/scenarios/p1-realisations-one"
import p1RealisationsSameDomaineScenario from "@/content/fixtures/scenarios/p1-realisations-same-domaine"
import p1RealisationsMediaScenario from "@/content/fixtures/scenarios/p1-realisations-media"
import p1RealisationsFilterScenario from "@/content/fixtures/scenarios/p1-realisations-filter"
import p1ChantiersEnCoursScenario from "@/content/fixtures/scenarios/p1-chantiers-en-cours"
import p1ChantiersMixteScenario from "@/content/fixtures/scenarios/p1-chantiers-mixte"

import { CAREERS_CHANNEL_CLOSED } from "@/lib/content/conditioned"
import { mediaRightsCleared } from "@/lib/content/media-rights"
import {
  scenarioActualitePublicationPolicy,
  scenarioDomainePublicationPolicy,
  scenarioOffreEmploiPublicationPolicy,
  scenarioRealisationPublicationPolicy,
  scenarioRubriquePublicationPolicy,
  type PublicationPolicy,
  type ScenarioDomaineGate,
  type ScenarioGate,
  type ScenarioRealisationGate,
  type ScenarioRubriqueGate,
} from "@/lib/content/publication-decision"
import type { PublicationPolicySet } from "@/lib/content/publication-policies"
import { readRuntimeConfig } from "@/lib/runtime-config"
import { DOMAINE_KEYS } from "@/lib/site/domaine-registry"
import { RUBRIQUE_REGISTRY } from "@/lib/site/rubrique-registry"
import type {
  FixtureCorpus,
  FixtureJob,
  FixtureScenario,
} from "@/lib/content/model"
import type {
  ActualiteSnapshot,
  ActualiteCandidate,
  CareersChannel,
  CaseStudyDocument,
  CaseStudyImage,
  ClientLogo,
  ContentSource,
  DomaineSnapshot,
  DomainDocument,
  DomainSlug,
  JobOpening,
  JobOpeningCandidate,
  MediaRecord,
  OffreEmploiSnapshot,
  PageDocument,
  PublishState,
  RealisationFamilySnapshot,
  RealisationSnapshot,
  RubriqueSnapshot,
  RubriqueKey,
} from "@/lib/content/types"

/**
 * The scenarios the fixture provider accepts. Keeping the map explicit means
 * a mistyped `CONTENT_SCENARIO` fails loudly instead of silently serving the
 * launch state — a gate test must never pass against the wrong corpus.
 */
const SCENARIOS: Readonly<Record<string, FixtureScenario>> = {
  p1: p1Scenario,
  p2: p2Scenario,
  p3: p3Scenario,
  "p1-gates-closed": p1GatesClosedScenario,
  "p1-recrutement": p1RecrutementScenario,
  // Test-only hero image corpus (#23): the launch state plus one cleared hero
  // media record, proving the image path without shipping unlicensed imagery.
  "p1-hero-image": p1HeroImageScenario,
  // Portfolio prototype corpus: the launch state plus three sample projects,
  // all published, so cards and fiches can be reviewed before the owner's
  // document is imported. The records carry no real client name and no photo.
  "p1-portfolio": p1PortfolioScenario,
  // #158 Réalisations state matrix: one published project (no tabs), two
  // same-Domaine projects (no tabs, related fiches), and a two-Domaine corpus
  // with a cleared cover/gallery plus an uncleared cover that must stay unseen.
  "p1-realisations-one": p1RealisationsOneScenario,
  "p1-realisations-same-domaine": p1RealisationsSameDomaineScenario,
  "p1-realisations-media": p1RealisationsMediaScenario,
  // Browser filter-reset corpus: four sample projects in three Domaines so one
  // filtered tab keeps two cards to scroll before the tab switch.
  "p1-realisations-filter": p1RealisationsFilterScenario,
  // #162 Chantiers en cours states: one ongoing record only (homepage stays
  // state A) and completed plus three ongoing records (homepage state B, band
  // capped at two, index shows all three).
  "p1-chantiers-en-cours": p1ChantiersEnCoursScenario,
  "p1-chantiers-mixte": p1ChantiersMixteScenario,
}

/** The shared corpus: checked against `FixtureCorpus` by the module itself. */
const SITE: FixtureCorpus = siteFixture

const RUBRIQUE_KEY_SET: ReadonlySet<RubriqueKey> = new Set(
  RUBRIQUE_REGISTRY.map((entry) => entry.key)
)

const DOMAINE_KEY_SET: ReadonlySet<string> = new Set(
  DOMAINE_KEYS.map((entry) => entry.slug)
)

/** Resolved once per server process; scenarios never change at request time. */
let resolvedScenario: FixtureScenario | null = null

function getScenario(): FixtureScenario {
  if (resolvedScenario) return resolvedScenario

  // Runtime Config normalises `CONTENT_SCENARIO` (trimmed, `p1` default);
  // membership of the known scenarios stays local to this provider.
  const name = readRuntimeConfig().content.scenario
  const scenario = SCENARIOS[name]
  if (!scenario) {
    throw new Error(
      `Unknown CONTENT_SCENARIO "${name}". Known scenarios: ${Object.keys(SCENARIOS).join(", ")}.`
    )
  }

  resolvedScenario = scenario
  return scenario
}

function toPageDocument(key: RubriqueKey): PageDocument | null {
  const page = SITE.pages[key]
  if (!page) return null
  return {
    key,
    title: page.title,
    description: page.description,
    metadataTitle: page.metadataTitle,
    blocks: page.blocks,
  }
}

/**
 * Apply the scenario's test-only hero media hook, if any (#23).
 *
 * Only the `heroMedia` entry of the active scenario changes a document; every
 * other scenario returns the shared corpus untouched, so the launch build keeps
 * the typographic fallback.
 */
function withScenarioHeroMedia(
  key: RubriqueKey,
  page: PageDocument
): PageDocument {
  const mediaId = getScenario().heroMedia?.[key]
  if (!mediaId) return page
  return {
    ...page,
    blocks: page.blocks.map((block) =>
      block.kind === "hero" ? { ...block, mediaId } : block
    ),
  }
}

function toDomainDocument(slug: string): DomainDocument | null {
  const domain = SITE.domains.find((candidate) => candidate.slug === slug)
  if (!domain) return null
  // Domain documents are copy-only: no media record is attached on this path.
  return {
    slug: domain.slug,
    title: domain.title,
    summary: domain.summary,
    description: domain.description,
    blocks: domain.blocks,
  }
}

/** Cards render `featured` first, then the most recently posted (§4.2). */
function compareJobs(a: FixtureJob, b: FixtureJob): number {
  if (Boolean(a.featured) !== Boolean(b.featured)) return a.featured ? -1 : 1
  return (b.postedAt ?? "").localeCompare(a.postedAt ?? "")
}

/** Case studies render `featured` first, then the newest published. */
function compareProjects(a: CaseStudyDocument, b: CaseStudyDocument): number {
  if (Boolean(a.featured) !== Boolean(b.featured)) return a.featured ? -1 : 1
  return (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "")
}

/**
 * Attach the scenario's test-only project media to a record (#158). The ids
 * are scenario data, not page copy; `getMedia` below still applies the media
 * rights gate, so a pending id resolves to no image.
 */
function withScenarioProjectMedia(
  project: CaseStudyDocument
): CaseStudyDocument {
  const variant = getScenario().projectMedia?.[project.slug]
  if (!variant) return project
  const image = (mediaId: string): CaseStudyImage => ({
    mediaId,
    alt:
      getScenario().media?.find((candidate) => candidate.id === mediaId)?.alt ??
      "",
  })
  return {
    ...project,
    ...(variant.cover ? { cover: image(variant.cover) } : {}),
    ...(variant.gallery ? { gallery: variant.gallery.map(image) } : {}),
  }
}

/**
 * Every candidate case study of the corpus, in display order. Presence only:
 * a scenario's gate map is its test-only policy and the Publication decision
 * filters this list — the fixture provider never returns a verdict.
 */
function candidateProjects(): readonly CaseStudyDocument[] {
  return [...SITE.projects].sort(compareProjects).map(withScenarioProjectMedia)
}

/** Strip the record's internal state before it leaves the seam. */
function toJobOpening(job: FixtureJob): JobOpening {
  return {
    slug: job.slug,
    title: job.title,
    contractType: job.contractType,
    location: job.location,
    department: job.department,
    experience: job.experience,
    summary: job.summary,
    postedAt: job.postedAt,
    closingAt: job.closingAt,
  }
}

const fixtureSource: ContentSource = {
  async readRubriqueSnapshots(
    key?: RubriqueKey
  ): Promise<readonly RubriqueSnapshot[]> {
    const keys =
      key === undefined
        ? RUBRIQUE_REGISTRY.map((entry) => entry.key)
        : RUBRIQUE_KEY_SET.has(key)
          ? [key]
          : []
    return keys.map((candidate) => {
      const page = toPageDocument(candidate)
      return {
        key: candidate,
        hasPublishedRevision: RUBRIQUE_KEY_SET.has(candidate),
        document: page ? withScenarioHeroMedia(candidate, page) : null,
      }
    })
  },

  async readDomaineSnapshots(
    slug?: DomainSlug
  ): Promise<readonly DomaineSnapshot[]> {
    if (slug !== undefined && !DOMAINE_KEY_SET.has(slug)) return []
    const slugs =
      slug === undefined ? DOMAINE_KEYS.map((entry) => entry.slug) : [slug]
    return slugs.map((candidate) => ({
      slug: candidate,
      hasPublishedRevision: DOMAINE_KEY_SET.has(candidate),
      document: toDomainDocument(candidate),
    }))
  },

  async readRealisationSnapshots(
    slug?: string
  ): Promise<RealisationFamilySnapshot> {
    const all = candidateProjects()
    const candidates: readonly RealisationSnapshot[] = (
      slug === undefined ? all : all.filter((project) => project.slug === slug)
    ).map((project) => ({
      slug: project.slug,
      hasPublishedRevision: SITE.projects.some(
        (candidate) => candidate.slug === project.slug
      ),
      document: project,
    }))
    return {
      candidates,
      hasPublishedCaseStudy: SITE.projects.length > 0,
    }
  },

  async readActualiteSnapshots(
    slug?: string
  ): Promise<readonly ActualiteSnapshot[]> {
    const actualites =
      slug === undefined
        ? SITE.actualites
        : SITE.actualites.filter((actualite) => actualite.slug === slug)
    return actualites.map((actualite) => ({
      slug: actualite.slug,
      hasPublishedRevision: true,
      document: actualite,
    }))
  },

  async readOffreEmploiSnapshots(
    slug?: string
  ): Promise<readonly OffreEmploiSnapshot[]> {
    return [...SITE.jobs]
      .sort(compareJobs)
      .filter((job) => slug === undefined || job.slug === slug)
      .map((job) => {
        const document = toJobOpening(job)
        return {
          slug: job.slug,
          hasPublishedRevision: true,
          document,
          openingStatus: job.status,
          closingAt: document.closingAt,
        }
      })
  },

  async getPublishState(key: RubriqueKey): Promise<PublishState> {
    // State fact only: the fixture corpus is the published revision (there is
    // no draft revision history). The scenario's gate map is a test-only
    // policy rule below, not this state fact.
    return { published: RUBRIQUE_KEY_SET.has(key) }
  },

  async getPage(key: RubriqueKey): Promise<PageDocument | null> {
    const page = toPageDocument(key)
    return page ? withScenarioHeroMedia(key, page) : null
  },

  async listPublishedDomains(): Promise<readonly DomainDocument[]> {
    // Candidate documents only. The scenario gate map is policy input to the
    // Publication decision, never a filter here: every public surface asks
    // that decision (lib/site/domaines.ts).
    return SITE.domains
      .map((domain) => toDomainDocument(domain.slug))
      .filter((domain): domain is DomainDocument => domain !== null)
  },

  async getDomainPublishState(slug: string): Promise<PublishState> {
    // State fact only: the fixture corpus is the published revision (there is
    // no draft revision history). The scenario's gate map is a test-only
    // policy rule below, not this state fact.
    return { published: DOMAINE_KEY_SET.has(slug) }
  },

  async getDomain(slug: string): Promise<DomainDocument | null> {
    // Document presence only; whether the Domaine is public is the
    // Publication decision's answer.
    return toDomainDocument(slug)
  },

  async listActualiteCandidates(): Promise<readonly ActualiteCandidate[]> {
    // Candidate records + state facts only: the site listing applies the
    // Publication decision and its code-owned family gate (#169). The fixture
    // corpus is the Published revision (there is no draft history). The P3
    // model exists from day one; the launch corpus is empty on purpose.
    return SITE.actualites.map((actualite) => ({
      slug: actualite.slug,
      title: actualite.title,
      publishedAt: actualite.publishedAt,
      blocks: actualite.blocks,
      hasPublishedRevision: true,
      hasRequiredContent:
        actualite.title.trim().length > 0 && actualite.blocks.length > 0,
    }))
  },

  async listJobOpeningCandidates(): Promise<readonly JobOpeningCandidate[]> {
    // Candidates + state facts, ordered for display. The fixture is the
    // Published revision (always true); the scenario gate is a test-only policy
    // (`getFixtureOffreEmploiPublicationPolicy`), and the opening state and
    // closing date are record conditions of the one decision (#169). No
    // pre-filtering here.
    return [...SITE.jobs]
      .sort(compareJobs)
      .map((job) => ({
        ...toJobOpening(job),
        hasPublishedRevision: true,
        openingStatus: job.status,
      }))
  },

  async getCareersChannel(): Promise<CareersChannel> {
    // Fail closed: a scenario that does not say the F-113 gate is open gets the
    // module's one closed state, and a live channel without its authorization
    // reference is not live (the site adapter re-checks, forms doc §4.9).
    return getScenario().careers ?? CAREERS_CHANNEL_CLOSED
  },

  async getMedia(id: string): Promise<MediaRecord | null> {
    // The scenario's test-only corpus wins, so a build can prove the hero image
    // path without putting unlicensed photography in the launch fixture (#23).
    const media =
      getScenario().media?.find((candidate) => candidate.id === id) ??
      SITE.media.find((candidate) => candidate.id === id)
    if (!media || !mediaRightsCleared(media.rights)) return null
    return media
  },

  async getClientLogos(): Promise<readonly ClientLogo[]> {
    // Fail closed: the fixture corpus, every scenario and the seed publish no
    // Logo client (#68/#69). A scenario must never invent client marks, so the
    // merge gate and a fresh database both render no trust strip at all.
    return []
  },

  async listCaseStudies(): Promise<readonly CaseStudyDocument[]> {
    // Candidate records only; the Publication decision filters the public set.
    return candidateProjects()
  },

  async getCaseStudy(slug: string): Promise<CaseStudyDocument | null> {
    return candidateProjects().find((project) => project.slug === slug) ?? null
  },

  async getCaseStudyPublishState(slug: string): Promise<PublishState> {
    // The fixture corpus is the Published revision (there is no draft revision
    // history). A scenario's gate map is its test-only policy, built below.
    return { published: SITE.projects.some((project) => project.slug === slug) }
  },

  async hasPublishedCaseStudy(): Promise<boolean> {
    // The corpus holds the Published revision of every case study; a scenario
    // policy decides whether the test corpus shows the family.
    return SITE.projects.length > 0
  },
}

/** The fixture implementation of the seam — a process-wide singleton. */
export function getFixtureContentSource(): ContentSource {
  return fixtureSource
}

/**
 * The fixture's test-only scenario policy, built from the active scenario's
 * gate map. Only this adapter supplies it (ADR-0008): a scenario can close a
 * rubric (the scenario's own reason is the staff-facing wording) or open a
 * later-phase rubric without weakening the production policy. The shared
 * state conditions still apply: a scenario-open rubrique needs its Published
 * revision and its page document from the state snapshot.
 */
export function getFixtureRubriquePublicationPolicy(): PublicationPolicy {
  const scenario = getScenario()
  const gates: Partial<Record<RubriqueKey, ScenarioRubriqueGate>> = {}
  for (const [key, state] of Object.entries(scenario.rubriques)) {
    gates[key as RubriqueKey] = state?.published === true
      ? { open: true }
      : { open: false, message: state?.reason }
  }
  return scenarioRubriquePublicationPolicy(gates)
}

/**
 * The fixture's test-only Réalisation scenario policy, built from the active
 * scenario's project gate map. Only this adapter supplies it (ADR-0008): a
 * scenario gate closes its slug (or, with no gated member, the whole family)
 * so the database-free proxy can serve the branded 404; a scenario-published
 * member still passes the shared state conditions.
 */
export function getFixtureRealisationPublicationPolicy(): PublicationPolicy {
  const scenario = getScenario()
  const gates: Partial<Record<string, ScenarioRealisationGate>> = {}
  for (const [slug, state] of Object.entries(scenario.projects ?? {})) {
    gates[slug] = state?.published === true
      ? { open: true }
      : { open: false, message: state?.reason }
  }
  return scenarioRealisationPublicationPolicy(gates)
}

/**
 * The fixture's test-only Domaine scenario policy, built from the active
 * scenario's gate map. Only this adapter supplies it (ADR-0008): a scenario
 * can open all five Domaine slugs (p2/p3 simulate a later phase, including the
 * two code-gated ones) or close a scenario domain with its own reason, without
 * weakening the production code-owned gate. The shared state conditions still
 * apply: the fixture corpus is the Published revision and supplies the
 * required page document.
 */
export function getFixtureDomainePublicationPolicy(): PublicationPolicy {
  const scenario = getScenario()
  const gates: Partial<Record<string, ScenarioDomaineGate>> = {}
  for (const [slug, state] of Object.entries(scenario.domains)) {
    gates[slug] = state?.published === true
      ? { open: true }
      : { open: false, message: state?.reason }
  }
  return scenarioDomainePublicationPolicy(gates)
}

/**
 * The fixture's test-only Actualités family policy (#169). A fixture scenario
 * opens the later phase through the `actualites` rubrique gate; every other
 * scenario closes the family as a code rule. The Published-revision and
 * required-content conditions stay shared, and only the fixture adapter ever
 * supplies this policy.
 */
export function getFixtureActualitePublicationPolicy(): PublicationPolicy {
  const gate = getScenario().rubriques.actualites
  return scenarioActualitePublicationPolicy(
    gate?.published === true
      ? { open: true }
      : {
          open: false,
          ...(gate?.reason ? { message: gate.reason } : {}),
        }
  )
}

/**
 * The fixture's test-only offre d'emploi policy (#169): the scenario's job
 * gate map closes its subjects as code rules. The Published-revision, opening
 * and closing-date conditions stay shared and come from the candidate's state
 * facts.
 */
export function getFixtureOffreEmploiPublicationPolicy(): PublicationPolicy {
  const gates: Record<string, ScenarioGate> = {}
  for (const [slug, state] of Object.entries(getScenario().jobs ?? {})) {
    gates[slug] =
      state?.published === true
        ? { open: true }
        : { open: false, ...(state?.reason ? { message: state.reason } : {}) }
  }
  return scenarioOffreEmploiPublicationPolicy(gates)
}

/**
 * The fixture adapter's one scenario policy-set builder: the five family
 * policies built from the active scenario's gate maps. Only this adapter and
 * the content-seam entry point may reference it (ADR-0008) — a scenario can
 * simulate a later phase or a closed gate without weakening production.
 */
export function getFixturePublicationPolicySet(): PublicationPolicySet {
  return {
    rubrique: getFixtureRubriquePublicationPolicy(),
    domaine: getFixtureDomainePublicationPolicy(),
    realisation: getFixtureRealisationPublicationPolicy(),
    actualite: getFixtureActualitePublicationPolicy(),
    "offre-emploi": getFixtureOffreEmploiPublicationPolicy(),
  }
}
