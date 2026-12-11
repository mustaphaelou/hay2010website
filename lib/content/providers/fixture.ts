/**
 * Fixture provider — the default content source for development, the build
 * gate and the whole HTTP test strategy (spec: "Testing Decisions").
 *
 * It reads a JSON corpus tracked in `content/fixtures/`:
 * - `site.json` holds the documents (pages, domains, actualités, media);
 * - `scenarios/<name>.json` holds every publish gate for one site state.
 *
 * The scenario is selected by `CONTENT_SCENARIO` (default `p1`). Scenarios are
 * data, never `if` branches in components: opening or closing a gate is a JSON
 * edit. No database, no network, no filesystem access at request time — the
 * corpus is imported statically so it is bundled with the server build.
 *
 * `lib/content/model.ts` declares the model this corpus must satisfy: the total
 * block-kind inventory and the `FixtureCorpus` / `FixtureScenario` contracts.
 * The corpus is still plain JSON (#93 converts it to type-checked modules), so
 * the imports below are trusted into that contract at this boundary.
 */
import siteFixture from "@/content/fixtures/site.json"
import p1Scenario from "@/content/fixtures/scenarios/p1.json"
import p2Scenario from "@/content/fixtures/scenarios/p2.json"
import p3Scenario from "@/content/fixtures/scenarios/p3.json"
import p1GatesClosedScenario from "@/content/fixtures/scenarios/p1-gates-closed.json"
import p1RecrutementScenario from "@/content/fixtures/scenarios/p1-recrutement.json"
import p1HeroImageScenario from "@/content/fixtures/scenarios/p1-hero-image.json"
import p1PortfolioScenario from "@/content/fixtures/scenarios/p1-portfolio.json"

import { mediaRightsCleared } from "@/lib/content/media-rights"
import { readRuntimeConfig } from "@/lib/runtime-config"
import type {
  FixtureCorpus,
  FixtureJob,
  FixtureScenario,
} from "@/lib/content/model"
import type {
  ActualiteDocument,
  CareersChannel,
  CaseStudyDocument,
  ClientLogo,
  ContentSource,
  DomainDocument,
  JobOpening,
  MediaRecord,
  PageDocument,
  PublishState,
  RubriqueKey,
} from "@/lib/content/types"

/**
 * The scenarios the fixture provider accepts. Keeping the map explicit means
 * a mistyped `CONTENT_SCENARIO` fails loudly instead of silently serving the
 * launch state — a gate test must never pass against the wrong corpus.
 */
const SCENARIOS: Readonly<Record<string, FixtureScenario>> = {
  p1: p1Scenario as unknown as FixtureScenario,
  p2: p2Scenario as unknown as FixtureScenario,
  p3: p3Scenario as unknown as FixtureScenario,
  "p1-gates-closed": p1GatesClosedScenario as unknown as FixtureScenario,
  "p1-recrutement": p1RecrutementScenario as unknown as FixtureScenario,
  // Test-only hero image corpus (#23): the launch state plus one cleared hero
  // media record, proving the image path without shipping unlicensed imagery.
  "p1-hero-image": p1HeroImageScenario as unknown as FixtureScenario,
  // Portfolio prototype corpus: the launch state plus three sample projects,
  // all published, so cards and fiches can be reviewed before the owner's
  // document is imported. The records carry no real client name and no photo.
  "p1-portfolio": p1PortfolioScenario as unknown as FixtureScenario,
}

/** The corpus is trusted build data: JSON modules are typed at this boundary. */
const SITE = siteFixture as unknown as FixtureCorpus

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

/** A job record still counts as an opening today (forms doc §4.2). */
function isJobStillOpen(job: FixtureJob, now: number): boolean {
  if (job.status !== "open") return false
  if (!job.closingAt) return true
  const closing = Date.parse(`${job.closingAt}T23:59:59Z`)
  return Number.isFinite(closing) && closing >= now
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

/** The published case studies of the active scenario, in display order. */
function publishedProjects(): readonly CaseStudyDocument[] {
  const gates = getScenario().projects ?? {}
  return (SITE.projects ?? [])
    .filter((project) => gates[project.slug]?.published === true)
    .sort(compareProjects)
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
  async getPublishState(key: RubriqueKey): Promise<PublishState> {
    return (
      getScenario().rubriques[key] ?? {
        published: false,
        reason: "Rubrique inconnue du scénario.",
      }
    )
  },

  async listPublishedRubriques(): Promise<readonly RubriqueKey[]> {
    const rubriques = getScenario().rubriques
    return Object.keys(rubriques)
      .filter((key) => rubriques[key as RubriqueKey]?.published === true)
      .map((key) => key as RubriqueKey)
  },

  async getPage(key: RubriqueKey): Promise<PageDocument | null> {
    const page = toPageDocument(key)
    return page ? withScenarioHeroMedia(key, page) : null
  },

  async listPublishedDomains(): Promise<readonly DomainDocument[]> {
    const domains = getScenario().domains
    return SITE.domains
      .filter((domain) => domains[domain.slug]?.published === true)
      .map((domain) => toDomainDocument(domain.slug))
      .filter((domain): domain is DomainDocument => domain !== null)
  },

  async getDomain(slug: string): Promise<DomainDocument | null> {
    if (getScenario().domains[slug]?.published !== true) return null
    return toDomainDocument(slug)
  },

  async getActualites(): Promise<readonly ActualiteDocument[]> {
    // The P3 model exists from day one; the launch corpus is empty on purpose.
    return SITE.actualites.map((actualite) => ({
      slug: actualite.slug,
      title: actualite.title,
      publishedAt: actualite.publishedAt,
      blocks: actualite.blocks,
    }))
  },

  async getOpenJobs(): Promise<readonly JobOpening[]> {
    // Two filters compose, exactly like the CMS will: the publish gate (may this
    // record be public?) and the opening state (is the role still open?). The
    // launch corpus publishes no role; the "owner content" simulation scenarios
    // publish the drafted fixtures.
    const gates = getScenario().jobs ?? {}
    const now = Date.now()
    return SITE.jobs
      .filter(
        (job) => gates[job.slug]?.published === true && isJobStillOpen(job, now)
      )
      .sort(compareJobs)
      .map(toJobOpening)
  },

  async getCareersChannel(): Promise<CareersChannel> {
    // Fail closed: a scenario that does not say the F-113 gate is open gets the
    // questions-only state, and a live channel without its authorization
    // reference is not live (the page re-checks, forms doc §4.9).
    return getScenario().careers ?? { recruitmentMailboxLive: false }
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

  async listPublishedCaseStudies(): Promise<readonly CaseStudyDocument[]> {
    // A project record renders only when the active scenario publishes it:
    // the launch corpus (p1) publishes none, so the homepage keeps the
    // approved fallback and the fiche family stays closed.
    return publishedProjects()
  },

  async getPublishedCaseStudy(slug: string): Promise<CaseStudyDocument | null> {
    return publishedProjects().find((project) => project.slug === slug) ?? null
  },
}

/** The fixture implementation of the seam — a process-wide singleton. */
export function getFixtureContentSource(): ContentSource {
  return fixtureSource
}
