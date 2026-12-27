/**
 * The content model's runtime declaration: the total block-kind inventory and
 * the contract the fixture corpus and every gate scenario satisfy.
 *
 * `./types` stays the zero-import, zero-runtime-value leaf so the Payload CLI
 * can reach it. This module is its sibling and adds the two facts the type-only
 * leaf cannot hold. It imports the leaf with `import type` only and has no
 * runtime imports, so the development seed can load it outside the Next.js
 * graph and the Payload CLI graph never evaluates it.
 *
 * The fixture corpus is code at this boundary (#93): `content/fixtures/*.ts`
 * are default exports declared with `satisfies FixtureCorpus` /
 * `satisfies FixtureScenario`, so a corpus typo has one named place to break.
 */
import type {
  ActualiteDocument,
  CareersChannel,
  CaseStudyDocument,
  CaseStudyMapItem,
  ContentBlock,
  DomainDocument,
  JobOpening,
  MediaId,
  MediaRecord,
  PageDocument,
  PublishState,
  RubriqueKey,
  Tier,
} from "./types"

/**
 * Every block kind the content model carries, in `ContentBlock` order.
 *
 * The tuple is total in both directions: `satisfies` rejects a name the union
 * no longer declares, and the assertion below rejects a union member this list
 * forgot. Adding a kind is therefore exactly one compile error here — the
 * inventory is the checklist every Trame renderer is audited against, not a
 * renderer binding.
 */
export const CONTENT_BLOCK_KINDS = [
  "hero",
  "intro",
  "presentation",
  "prestations",
  "methods",
  "domaines",
  "reperes",
  "engagements",
  "credentials",
  "contact-cta",
  "sections",
  "steps",
] as const satisfies readonly ContentBlock["kind"][]

/** The kind literals the inventory declares. */
type InventoriedKind = (typeof CONTENT_BLOCK_KINDS)[number]

/**
 * The other direction of the assertion. `Exclude` is `never` only when the
 * tuple names every union member; a kind added without joining the inventory
 * leaves it non-empty, the annotation resolves to `never`, and `true` is not
 * assignable — the one error that sends the author here.
 */
// Compile-time only: the initializer is the assertion, never a runtime value.
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- type-level guard
const _everyKindIsInventoried: Exclude<
  ContentBlock["kind"],
  InventoriedKind
> extends never
  ? true
  : never = true

/**
 * A page document as the corpus stores it: the seam shape without its `key`.
 * The corpus keys pages by rubrique, so the map key already carries it.
 * Exported so the corpus modules and the seed share one derivation.
 */
export type FixturePageDocument = Omit<PageDocument, "key">

/**
 * A job record as the corpus stores it: the seam's opening record plus the two
 * corpus-only fields. `status` and `featured` are publication state, so they
 * never leave the seam — the provider strips them before returning a
 * `JobOpening`.
 */
export interface FixtureJob extends JobOpening {
  /** Whether the role is still open; the publish gate is a separate decision. */
  readonly status: "open" | "closed"
  /** Eligible for the featured-first card ordering (the CMS `featured` flag). */
  readonly featured?: boolean
}

/** The documents every fixture scenario shares. */
export interface FixtureCorpus {
  /** Keyed by rubrique; a page with no document is simply absent. */
  readonly pages: Readonly<Partial<Record<RubriqueKey, FixturePageDocument>>>
  readonly domains: readonly DomainDocument[]
  readonly actualites: readonly ActualiteDocument[]
  readonly jobs: readonly FixtureJob[]
  readonly media: readonly MediaRecord[]
  /** Case-study records; the active scenario decides which are published. */
  readonly projects: readonly CaseStudyDocument[]
}

/**
 * One gate scenario: the publish state of every rubrique, domaine, project and
 * job opening, plus the simulated F-113 careers channel state and the test-only
 * hooks. Everything here is gate data, never copy — a scenario opens or closes
 * a gate, it does not write the page.
 *
 * Entries stay optional on purpose: a scenario that omits a key fails closed
 * exactly as the provider does today.
 */
export interface FixtureScenario {
  readonly tier: Tier
  /** Rubrique gates, typed by the union so a typo names itself. */
  readonly rubriques: Readonly<Partial<Record<RubriqueKey, PublishState>>>
  /** Domaine gates, keyed by the document slug. */
  readonly domains: Readonly<Record<string, PublishState>>
  /** Case-study gates, keyed by the document slug. */
  readonly projects?: Readonly<Record<string, PublishState>>
  /** Job gates, keyed by the document slug. */
  readonly jobs?: Readonly<Record<string, PublishState>>
  readonly careers?: CareersChannel
  /**
   * Test-only content variant (#23): the cleared media id a page's hero must
   * carry in this corpus. Scenarios are gate maps; this single hook exists
   * because no licensed hero photograph exists at launch, so the image path is
   * proven by the `p1-hero-image` corpus instead of by the launch fixture. The
   * launch scenarios omit it and render the typographic fallback.
  */
  readonly heroMedia?: Readonly<Partial<Record<RubriqueKey, MediaId>>>
  /**
   * Test-only project media variant (#158): the cover and gallery media ids a
   * project carries in this corpus. Like `heroMedia`, it exists because no
   * photograph is cleared at launch: the scenarios prove the cleared-image
   * path and the rights gate without putting unlicensed photography in the
   * launch fixture. The provider attaches these ids to the project record;
   * `getMedia` still applies the media-rights gate, so an uncleared id yields
   * no image at all.
   */
  readonly projectMedia?: Readonly<
    Record<
      string,
      {
        readonly cover?: MediaId
        readonly gallery?: readonly MediaId[]
      }
    >
  >
  /** Test-only media records supplied by the scenario; the rights gate decides. */
  readonly media?: readonly MediaRecord[]
  /**
   * Test-only Carte de présence variant (#228): attaches `showOnMap`,
   * `mapItems[]`, and optional anonymisation (`omitClientName`) to a project
   * record without mutating the shared launch corpus.
   */
  readonly projectMap?: Readonly<
    Record<
      string,
      {
        readonly showOnMap: boolean
        readonly mapItems?: readonly CaseStudyMapItem[]
        readonly omitClientName?: boolean
      }
    >
  >
}
