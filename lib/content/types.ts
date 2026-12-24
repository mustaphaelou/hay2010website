/**
 * The content seam's domain types — the contract between rendering code and
 * the content source (fixture corpus today, embedded Payload CMS from #29).
 *
 * Rendering code (pages, header, footer, sitemap, metadata) only ever sees
 * these types. The shape is trame-oriented rather than CMS-oriented on
 * purpose: page tickets write blocks, #29/#30 translate Payload documents into
 * the same blocks, and no renderer renegotiates the union.
 *
 * Invariants the provider must keep (docs/build/content-seam.md):
 * - content sources supply state facts and documents, never the policy verdict:
 *   the pure Publication decision (`lib/content/publication-decision.ts`) owns
 *   public presence (ADR-0008);
 * - for a rubrique, `getPublishState` only answers whether a **Published
 *   revision** exists and `getPage` supplies the document — a document may
 *   exist while the decision is not public;
 * - for a Réalisation, `getCaseStudyPublishState` answers whether that
 *   record's **Published revision** exists, `getCaseStudy` supplies the
 *   candidate document and `hasPublishedCaseStudy` is the family fact of the
 *   first-published-Réalisation rule; none of them is a verdict;
 * - for a Domaine, `getDomainPublishState` is the Published-revision fact and
 *   `getDomain` supplies the document at the source's stored revision; a
 *   document may exist while the decision is not public;
 * - the candidate listings are not verdicts: every public surface filters
 *   through the Publication decision (`lib/site/rubriques.ts`,
 *   `lib/site/domaines.ts`, `lib/site/projects.ts`) so navigation, footer,
 *   sitemap and internal links cannot disagree;
 * - candidate listings (jobs, actualités) carry state facts only and never a
 *   verdict: the site layer filters every candidate through the Publication
 *   decision;
 * - an unknown Domaine slug is validated against the code-owned registry
 *   before any content-source read and is never a decision subject;
 * - media is only returned when its rights are cleared.
 */

/** Delivery tier of a rubrique — code-owned (docs/content/information-architecture.md). */
export type Tier = "P1" | "P2" | "P3"

/**
 * Stable keys of the eight CDC rubriques plus the P1 utility pages.
 * Keys are code-owned identifiers: they never change with copy edits.
 */
export type RubriqueKey =
  | "accueil"
  | "a-propos"
  | "domaines-activite"
  | "realisations"
  | "moyens-et-competences"
  | "references-et-partenaires"
  | "actualites"
  | "contact"
  | "carrieres"
  | "mentions-legales"
  | "politique-de-confidentialite"

/**
 * Publication state of a rubrique or document.
 *
 * For a rubrique, `published` is the state fact "a Published revision exists"
 * (never the policy verdict). Production providers return state only; the
 * optional `reason` carries a fixture scenario's own test-only message (the
 * fixture adapter passes it to the scenario policy). The pure Publication
 * decision owns every production blocker message, and no reason is rendered on
 * the public site.
 */
export interface PublishState {
  readonly published: boolean
  readonly reason?: string
}

/** Route slug of a domaine d'activité, e.g. `eclairage-public`. */
export type DomainSlug = string

/** Identifier of a media record in the content source. */
export type MediaId = string

/** An internal link rendered from a content block. */
export interface ContentLink {
  readonly label: string
  readonly href: string
}

/** A labelled item: prestations, engagement rows, capability rows. */
export interface LabelledItem {
  readonly label: string
  readonly description?: string
}

/** A titled item: method blocks, values, quality commitments. */
export interface TitledItem {
  readonly title: string
  readonly body?: string
}

/** A fact pair: repères (only facts cleared by the facts register). */
export interface FactItem {
  readonly label: string
  readonly value: string
}

/** Homepage opening block (docs/homepage/README.md §3.1). */
export interface HeroBlock {
  readonly kind: "hero"
  readonly headline: string
  readonly tagline?: string
  /** Media id for the licensed hero; omitted → typographic fallback. */
  readonly mediaId?: MediaId
  readonly links: readonly ContentLink[]
}

/** Short company introduction with the link to À propos. */
export interface IntroBlock {
  readonly kind: "intro"
  readonly paragraphs: readonly string[]
  readonly link?: ContentLink
}

/** Domain page first block: presentation and needs. */
export interface PresentationBlock {
  readonly kind: "presentation"
  /** Section heading (CDC trame wording), content-owned. */
  readonly title?: string
  readonly paragraphs: readonly string[]
}

/** Domain page: confirmed prestations (never an unverified capability). */
export interface PrestationsBlock {
  readonly kind: "prestations"
  readonly title?: string
  readonly items: readonly LabelledItem[]
}

/** Domain page: methods, means and competences. */
export interface MethodsBlock {
  readonly kind: "methods"
  readonly title?: string
  readonly items: readonly TitledItem[]
}

/** Homepage: the published domain blocks, rendered from the seam. */
export interface DomainesBlock {
  readonly kind: "domaines"
  readonly title?: string
}

/** Homepage: "repères" band, cleared facts only. */
export interface ReperesBlock {
  readonly kind: "reperes"
  readonly items: readonly FactItem[]
}

/** Homepage: text-only engagements (qualité, sécurité, délais). */
export interface EngagementsBlock {
  readonly kind: "engagements"
  readonly items: readonly TitledItem[]
}

/**
 * Réalisations: the references block of the credentials-led page.
 *
 * `statement` is the approved `Références sur demande.` wording; `body` the
 * settled fallback sentence; `items` what a reference request covers. No card
 * data exists in this block: anonymized reference cards are not published at
 * launch (realisations strategy §2.3, DEV-001).
 */
export interface CredentialsBlock {
  readonly kind: "credentials"
  readonly title?: string
  readonly statement: string
  /** Optional supporting paragraph (homepage teaser, fallback wording). */
  readonly body?: string
  readonly items: readonly LabelledItem[]
  readonly link?: ContentLink
}

/** A call to the cleared contact channel. */
export interface ContactCtaBlock {
  readonly kind: "contact-cta"
  readonly title: string
  readonly body?: string
  readonly link?: ContentLink
}

/** An ordered sequence of steps, e.g. « Ce qui se passe ensuite ». */
export interface StepsBlock {
  readonly kind: "steps"
  readonly title?: string
  readonly items: readonly TitledItem[]
}

/** Generic titled prose sections (À propos, legal pages, careers intro). */
export interface SectionsBlock {
  readonly kind: "sections"
  readonly title?: string
  readonly items: readonly TitledItem[]
}

/**
 * A job opening rendered inline on `/carrieres` (forms doc §4.2).
 *
 * There is no detail route at launch: the slug identifies the record for the
 * content source (#30's jobs collection) and must never become a public URL
 * while `JobPosting` and `/carrieres/{slug}` stay forbidden (§4.8).
 */
export interface JobOpening {
  readonly slug: string
  /** Job title, e.g. « Électricien HTA-BT ». */
  readonly title: string
  /** Contract type: `CDI`, `CDD`, `Stage` or `Alternance`. */
  readonly contractType: string
  /** Work location; the default is the registered base, `Rabat`. */
  readonly location: string
  readonly department?: string
  readonly experience?: string
  /** Two-to-three-line summary shown on the opening row. */
  readonly summary: string
  /** ISO date (`YYYY-MM-DD`); rendered as a date, never as a countdown. */
  readonly postedAt?: string
  /** ISO closing date; a record past it is not an opening any more. */
  readonly closingAt?: string
}

/**
 * Candidate offre d'emploi with its publication state facts (#169).
 *
 * The content source never decides public presence and never pre-filters: the
 * site listing (`lib/site/careers.ts`) asks the Publication decision with
 * these facts. `hasPublishedRevision` is the stored **Published revision**
 * (never a newer draft); `openingStatus` and `closingAt` are the record
 * conditions the decision evaluates.
 */
export interface JobOpeningCandidate extends JobOpening {
  readonly hasPublishedRevision: boolean
  readonly openingStatus: "open" | "closed"
}

/**
 * Careers application channel — the F-113 gate (forms doc §4.4).
 *
 * `recrutement@hay2010.ma` is an approved but gated channel: it may not be
 * published, nor may the page invite CVs, before the CNDP F-113 authorization
 * covers the mailbox (facts register §2.3/§3). The switch is data, not code:
 * the fixture provider reads it from a scenario, the CMS provider (#29/#30)
 * keeps it code-owned deployment configuration and never lets the admin open
 * it (content model §3/§5.1).
 */
export interface CareersChannel {
  /** True only when F-113 covers `recrutement@hay2010.ma`. */
  readonly recruitmentMailboxLive: boolean
  /**
   * The real CNDP authorization reference. Required while the mailbox is live:
   * the notice renders only with a real number and date, never a blank `n°`
   * (forms doc §4.9). Absent means the channel fails closed.
   */
  readonly authorization?: {
    readonly number: string
    readonly date: string
  }
}

/**
 * Every block the fixed trames can render. A block is optional: an absent
 * block is omitted, never replaced by a placeholder (spec rule DEV-006).
 */
export type ContentBlock =
  | HeroBlock
  | IntroBlock
  | PresentationBlock
  | PrestationsBlock
  | MethodsBlock
  | DomainesBlock
  | ReperesBlock
  | EngagementsBlock
  | CredentialsBlock
  | ContactCtaBlock
  | SectionsBlock
  | StepsBlock

/** A page document, addressed by its rubrique key. */
export interface PageDocument {
  readonly key: RubriqueKey
  /**
   * Document title used by the page h1 / metadata (decided French copy).
   * Optional while a page only has its route: page tickets #22–#28 add it.
   */
  readonly title?: string
  /**
   * Meta description, 120–160 characters (SEO doc §3). Added by the page
   * ticket that writes the copy; #32 wires it into the metadata system.
   */
  readonly description?: string
  /**
   * The owner's metadata title from the CMS SEO group, without the brand
   * suffix. The rubrique-page module uses it as the SEO phrase when present;
   * when absent the route keeps its document-heading or code-owned phrase.
   * Absent in the launch corpus.
   */
  readonly metadataTitle?: string
  /** Blocks in render order; the renderer omits anything absent. */
  readonly blocks: readonly ContentBlock[]
}

/** A domaine d'activité document (route `/domaines-activite/{slug}`). */
export interface DomainDocument {
  readonly slug: DomainSlug
  /** Full CDC title, e.g. « Éclairage public ». */
  readonly title: string
  /** One-line presentation used by the domain index (added by #22). */
  readonly summary?: string
  /** Meta description, 120–160 characters (added by the domain page ticket). */
  readonly description?: string
  readonly blocks: readonly ContentBlock[]
}

/** A published actualité (P3; the model exists, the corpus is empty at P1). */
export interface ActualiteDocument {
  readonly slug: string
  readonly title: string
  /** ISO date of publication, when the content source records one. */
  readonly publishedAt?: string
  readonly blocks: readonly ContentBlock[]
}

/**
 * Candidate Actualité with its publication state facts (#169).
 *
 * `hasPublishedRevision` is the stored **Published revision** (never a newer
 * draft); `hasRequiredContent` is the required-content condition fact. The
 * content source supplies these facts; the Publication decision owns the
 * family gate and the verdict.
 */
export interface ActualiteCandidate extends ActualiteDocument {
  readonly hasPublishedRevision: boolean
  readonly hasRequiredContent: boolean
}

/**
 * One rights-cleared image of a named case study (content model §5 `projects`
 * gallery item). Only cleared media may be referenced; the provider applies
 * the rights gate before a record leaves the seam.
 */
export interface CaseStudyImage {
  readonly mediaId: MediaId
  readonly alt: string
  readonly caption?: string
}

/**
 * A named case study — the `/realisations/{slug}` detail record (a completed
 * Réalisation, or `status: "ongoing"` for an ongoing Chantier en cours).
 *
 * Its public presence is the one Publication decision's answer
 * (`lib/content/publication-decision.ts`): the record's stored Published
 * revision, its required page document and the family rule — the detail
 * family opens at the first published Réalisation (a completed record or an
 * ongoing Chantier en cours), never at a project-count threshold.
 *
 * The fields mirror the decided publish rules, so the permission gates are
 * structural: `clientName` appears only with a signed client authorisation,
 * `gallery`/`cover` only with rights-cleared media, a quote only with written
 * consent. An anonymized card has no detail page and is never modelled here.
 */
export interface CaseStudyDocument {
  readonly slug: string
  readonly title: string
  /**
   * Public status mapped from the CMS `projectStatus` (#156/#162): `ongoing`
   * is a Chantier en cours, never a Réalisation. Absent or `completed` is a
   * published completed Réalisation.
   */
  readonly status?: "completed" | "ongoing"
  /**
   * Optional completion year (CMS `expectedCompletion`), only for an ongoing
   * record backed by a dated engagement evidence. Never rendered as a
   * progress claim or an unverified date.
   */
  readonly expectedCompletion?: number
  /** One of the four launch services (the card's service label). */
  readonly service: string
  /**
   * Domain slugs the work belongs to (the CMS `services` relation). Used by the
   * index filters and the fiche's domain tags; optional for anonymous records.
   */
  readonly domains?: readonly DomainSlug[]
  /**
   * Eligible for the homepage selection (the CMS `featured` flag). The seam
   * orders featured records first, then the newest published ones.
   */
  readonly featured?: boolean
  /** Region by default; a city only when it does not identify the client. */
  readonly location: string
  readonly year: number
  /** Buyer name; present only with a signed client authorisation. */
  readonly clientName?: string
  /** One-line scope of the works. */
  readonly scope: string
  /** Approved case-study body. */
  readonly body?: {
    readonly challenge?: string
    readonly solution?: string
    readonly results?: string
  }
  /** Rights-cleared cover; absent for a typographic anonymized card. */
  readonly cover?: CaseStudyImage
  /** Rights-cleared gallery; never a placeholder frame. */
  readonly gallery?: readonly CaseStudyImage[]
  readonly relatedProjects?: readonly ContentLink[]
  /** ISO date of publication, when the content source records one. */
  readonly publishedAt?: string
}

/** Permission state of a media asset (content model §7). */
export interface MediaRights {
  readonly status: "cleared" | "pending" | "revoked"
  readonly basis:
    "company-owned" | "purchased" | "licensed" | "authorised" | "unknown"
  readonly permissionReference?: string
  readonly peoplePresent: boolean
  readonly releaseStatus: "cleared" | "pending" | "not-required"
  readonly clientMarks: boolean
  readonly clientPermission?: boolean
  readonly trademarkPermission?: boolean
}

/** A media record. Only cleared records are returned by the seam. */
export interface MediaRecord {
  readonly id: MediaId
  readonly src?: string
  /**
   * The largest stored derivative (the collection's `hero` size, 1920 px wide),
   * when one exists. The full-bleed hero renders it as-is instead of asking the
   * Next image optimizer for a resized copy: the optimizer's cache keeps serving
   * withdrawn bytes after a revocation (ADR-0004), so media must not pass
   * through it. Falls back to `src` when the upload was smaller than that size.
   */
  readonly srcLarge?: string
  readonly alt: string
  /** Optional French caption, shown with the photo when it is itself evidence. */
  readonly caption?: string
  /** Photographer or source credit, shown with the photo. */
  readonly credit?: string
  readonly width?: number
  readonly height?: number
  readonly rights: MediaRights
}

/**
 * One active Logo client of the Accueil trust strip (#68/#69, ADR-0003).
 *
 * A purely operational record: unlike `MediaRecord` it carries no rights gate —
 * ADR-0003 deliberately exempts `client-logos` from the ADR-0002 evidence
 * workflow. It is never wrapped in a `ContentBlock`: the band is seam data like
 * the domain set, not an editorial block of the page document.
 */
export interface ClientLogo {
  readonly id: string
  /** Exact company name: the only label, used as the image `alt` text. */
  readonly name: string
  /** Public URL of the uploaded SVG/PNG/WebP (served as uploaded, no resizing). */
  readonly logoUrl: string
}

/**
 * Uniform raw publication snapshot of one rubrique (or Page utilitaire): the
 * stored **Published revision** fact and the raw page document. It is never a
 * Publication decision and never carries filtered links; the reader owns the
 * verdict and hidden-link filtering.
 */
export interface RubriqueSnapshot {
  readonly key: RubriqueKey
  readonly hasPublishedRevision: boolean
  readonly document: PageDocument | null
}

/**
 * Uniform raw publication snapshot of one Domaine d'activité: the stored
 * **Published revision** fact and the raw domain document (with unfiltered
 * links). It is never a Publication decision or a verdict.
 */
export interface DomaineSnapshot {
  readonly slug: DomainSlug
  readonly hasPublishedRevision: boolean
  readonly document: DomainDocument | null
}

/**
 * One candidate Réalisation record in the family snapshot: the stored
 * **Published revision** fact and the raw candidate document. Not a verdict.
 */
export interface RealisationSnapshot {
  readonly slug: string
  readonly hasPublishedRevision: boolean
  readonly document: CaseStudyDocument | null
}

/**
 * The Réalisation family snapshot. `candidates` holds the whole family in
 * canonical order, or only the narrowed record when a slug was supplied;
 * `hasPublishedCaseStudy` is always the whole-family fact (a completed
 * Réalisation or ongoing Chantier en cours with a Published revision exists),
 * so a single-slug read still carries the first-published-member fact.
 */
export interface RealisationFamilySnapshot {
  readonly candidates: readonly RealisationSnapshot[]
  readonly hasPublishedCaseStudy: boolean
}

/**
 * Uniform raw publication snapshot of one Actualité: the stored Published
 * revision fact and the raw document. Required-content eligibility is derived
 * by the Publication reader from the document, never stored here.
 */
export interface ActualiteSnapshot {
  readonly slug: string
  readonly hasPublishedRevision: boolean
  readonly document: ActualiteDocument | null
}

/**
 * Uniform raw publication snapshot of one offre d'emploi: the stored Published
 * revision fact, the raw opening document, and the opening/closing record
 * facts. The Publication reader evaluates them with its explicit date.
 */
export interface OffreEmploiSnapshot {
  readonly slug: string
  readonly hasPublishedRevision: boolean
  readonly document: JobOpening | null
  readonly openingStatus: "open" | "closed"
  readonly closingAt?: string
}

/**
 * The only door between rendering code and content (spec: "Single content
 * seam"). Fixture and CMS providers implement exactly this interface.
 */
export interface ContentSource {
  /**
   * Rubrique snapshots in canonical registry (CDC) order, or one narrowed
   * subject when a key is supplied. An unregistered key yields `[]`. Each
   * snapshot carries the stored Published-revision fact and the raw page
   * document with unfiltered ContentLinks; it never carries a verdict.
   */
  readRubriqueSnapshots(key?: RubriqueKey): Promise<readonly RubriqueSnapshot[]>
  /**
   * Domaine snapshots in canonical CDC order, or one narrowed subject when a
   * slug is supplied. An unknown or malformed slug is rejected against the
   * code-owned registry BEFORE any storage query and yields `[]`. Each snapshot
   * carries the stored Published-revision fact and the raw domain document
   * with unfiltered ContentLinks; it never carries a verdict.
   */
  readDomaineSnapshots(slug?: DomainSlug): Promise<readonly DomaineSnapshot[]>
  /**
   * The Réalisation family snapshot: candidates in canonical order (featured
   * first, then newest), narrowed when a slug is supplied, plus the
   * whole-family first-published-member fact. An unknown slug yields no
   * candidate while keeping the family fact. Never a verdict.
   */
  readRealisationSnapshots(slug?: string): Promise<RealisationFamilySnapshot>
  /**
   * Actualité snapshots in candidate order, or one narrowed subject when a
   * slug is supplied. Stores the Published-revision fact and the raw document;
   * required-content eligibility is derived by the reader, never by an
   * adapter.
   */
  readActualiteSnapshots(slug?: string): Promise<readonly ActualiteSnapshot[]>
  /**
   * Offre d'emploi snapshots in canonical order (featured first, then
   * `postedAt` descending), or one narrowed subject when a slug is supplied.
   * Each snapshot carries the stored Published-revision fact, the raw opening
   * document and the opening/closing record facts; it never pre-filters or
   * decides public presence.
   */
  readOffreEmploiSnapshots(slug?: string): Promise<readonly OffreEmploiSnapshot[]>
  /**
   * State fact for a rubrique: does the source hold a **Published revision**?
   * It is not a verdict — ask the Publication decision with the other facts.
   */
  getPublishState(key: RubriqueKey): Promise<PublishState>
  /**
   * Page document by rubrique key at the **Published revision**; a page that
   * is not public may still have a document. Its presence is the state fact
   * for the required-page-document condition.
   */
  getPage(key: RubriqueKey): Promise<PageDocument | null>
  /**
   * Candidate Domaine documents in the source's CDC order. This is not a
   * verdict: every public surface filters through the Publication decision
   * (`lib/site/domaines.ts`). The source supplies documents, not gate reasons.
   */
  listPublishedDomains(): Promise<readonly DomainDocument[]>
  /**
   * State fact for a Domaine: does the source hold a **Published revision**?
   * It is not a verdict — ask the Publication decision with the other facts.
   * An unknown slug is validated before any CMS query.
   */
  getDomainPublishState(slug: DomainSlug): Promise<PublishState>
  /**
   * Domaine document by slug at the source's stored revision; `null` when it
   * has none. Presence is the required-page-document state fact — a document
   * may exist while the decision is not public. An unknown slug is validated
   * before any CMS query.
   */
  getDomain(slug: DomainSlug): Promise<DomainDocument | null>
  /**
   * Candidate Actualité documents with their state facts (#169). Not a
   * verdict: `lib/site/actualites.ts` filters every candidate through the
   * Publication decision. Empty while no CMS Actualité read exists.
   */
  listActualiteCandidates(): Promise<readonly ActualiteCandidate[]>
  /**
   * Candidate offre d'emploi records with their state facts, ordered
   * `featured` first, then `postedAt` descending (forms doc §4.2). Not a
   * verdict and never pre-filtered: `lib/site/careers.ts` asks the Publication
   * decision for the Published revision, the opening state and the closing
   * date (with the caller's explicit date).
   */
  listJobOpeningCandidates(): Promise<readonly JobOpeningCandidate[]>
  /** F-113 careers application channel state; fails closed when unknown. */
  getCareersChannel(): Promise<CareersChannel>
  /** A media record whose rights are cleared; `null` otherwise. */
  getMedia(id: MediaId): Promise<MediaRecord | null>
  /**
   * Active Logos client of the Accueil trust strip, in display order (`_order`
   * ascending). `[]` in fixture mode and on a fresh database: the launch corpus
   * publishes no mark, so the band is omitted rather than placeholdered.
   */
  getClientLogos(): Promise<readonly ClientLogo[]>
  /**
   * Candidate case-study records — completed Réalisations and ongoing
   * Chantiers en cours, `featured` first then newest (#156/#162). A candidate
   * list is not a verdict: every public surface filters it through the
   * Publication decision (`lib/site/projects.ts`). Callers select the
   * completed/ongoing subset through the same module.
   */
  listCaseStudies(): Promise<readonly CaseStudyDocument[]>
  /**
   * One candidate case-study document by slug, whatever its publication state;
   * `null` when the source has no such record. Presence only — never a verdict.
   */
  getCaseStudy(slug: string): Promise<CaseStudyDocument | null>
  /**
   * State fact for one Réalisation: does the source hold its **Published
   * revision**? It is not a verdict — ask the Publication decision.
   */
  getCaseStudyPublishState(slug: string): Promise<PublishState>
  /**
   * State fact for the first-Réalisation family rule: does a published
   * case study exist (completed Réalisation or ongoing Chantier en cours)?
   * It is not a verdict — ask the Publication decision.
   */
  hasPublishedCaseStudy(): Promise<boolean>
}
