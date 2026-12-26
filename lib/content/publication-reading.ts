/**
 * The deepened Publication reading seam (#203/#205).
 *
 * One deep, injectable module owns all state-aware publication reading over
 * the raw `ContentSource` snapshots: subject validation, uniform `unknown`
 * outcomes, state-fact mapping, the Actualité required-content rule, structural
 * non-leakage, invariant enforcement, render-pass memoisation and hidden-link
 * filtering. The pure `publication-decision.ts` module still owns the verdict;
 * this seam assembles its inputs and projects its outcome.
 *
 * Two entry points are exposed:
 * - `createPublicationReader(sourceOrResolver, policySet)` for direct tests and
 *   callers that inject a source and policy set (zero process-wide cache);
 * - `getPublicationReader()` bound to React `cache()` for one render pass,
 *   lazily resolving the active content source and policy set. Nothing is
 *   cached across requests.
 */
import { cache } from "react"

import { getContentSource, getPublicationPolicySet } from "@/lib/content"

import {
  evaluatePublication,
  type PublicationBlocker,
  type PublicationFamily,
  type PublicationStateSnapshot,
  type PublicationSubject,
} from "./publication-decision"
import type { PublicationPolicySet } from "./publication-policies"
import {
  semanticSubjectFor,
  type PublicationSubjectRef,
} from "./publication-subject"
import { RUBRIQUE_REGISTRY } from "../site/rubrique-registry"
import type {
  ActualiteDocument,
  ActualiteSnapshot,
  CaseStudyDocument,
  ContentBlock,
  ContentLink,
  ContentSource,
  DomainDocument,
  DomaineSnapshot,
  JobOpening,
  OffreEmploiSnapshot,
  PageDocument,
  RealisationFamilySnapshot,
  RealisationSnapshot,
  RubriqueKey,
  RubriqueSnapshot,
} from "./types"

/** The public document type each content family hands back on a public read. */
export interface FamilyDocumentMap {
  readonly rubrique: PageDocument
  readonly domaine: DomainDocument
  readonly realisation: CaseStudyDocument
  readonly actualite: ActualiteDocument
  readonly "offre-emploi": JobOpening
}

/**
 * Outcome of a state-aware Publication read.
 *
 * Structural non-leakage: `document` exists only on `public`; `not-public`
 * carries its ADR-0008 blockers and no document; `unknown` carries neither.
 */
export type PublicationReadOutcome<T> =
  | { readonly status: "public"; readonly document: T }
  | { readonly status: "not-public"; readonly blockers: readonly PublicationBlocker[] }
  | { readonly status: "unknown" }

/**
 * Options for a state-aware read or list.
 *
 * `asOf` defaults to the call-time clock. `filterHiddenLinks` defaults to true:
 * a URL-only projection such as the sitemap can set it to false so a Rubrique
 * snapshot failure cannot hide a healthy family whose documents link to a
 * Rubrique. The family's own read errors still propagate unchanged.
 */
export interface PublicationReadOptions {
  readonly asOf?: Date
  readonly filterHiddenLinks?: boolean
}

/** State-aware Publication reader over raw snapshot facts and documents. */
export interface PublicationReader {
  read<R extends PublicationSubjectRef>(
    subject: R,
    options?: PublicationReadOptions
  ): Promise<PublicationReadOutcome<FamilyDocumentMap[R["family"]]>>
  list<F extends PublicationFamily>(
    family: F,
    options?: PublicationReadOptions
  ): Promise<readonly FamilyDocumentMap[F][]>
}

type ContentSourceResolver = () => Promise<ContentSource>

interface ReadInvariantInput {
  readonly subject: PublicationSubject
  readonly policy: PublicationPolicySet[PublicationFamily]
  readonly state: Parameters<typeof evaluatePublication>[0]["state"]
  readonly asOf: Date
  readonly filterHiddenLinks: boolean
}

function subjectLabel(subject: PublicationSubject): string {
  return subject.family === "rubrique" ? subject.key : subject.slug
}

function memoize<T>(
  cacheMap: Map<string, Promise<T>>,
  key: string,
  load: () => Promise<T>
): Promise<T> {
  const existing = cacheMap.get(key)
  if (existing) return existing
  const promise = Promise.resolve().then(load)
  cacheMap.set(key, promise)
  promise.then(
    () => undefined,
    () => {
      if (cacheMap.get(key) === promise) cacheMap.delete(key)
    }
  )
  return promise
}

function hasRequiredActualiteContent(document: ActualiteDocument | null): boolean {
  return (
    document !== null &&
    document.title.trim().length > 0 &&
    document.blocks.length > 0
  )
}

type FamilySnapshotMap = {
  readonly rubrique: readonly RubriqueSnapshot[]
  readonly domaine: readonly DomaineSnapshot[]
  readonly realisation: RealisationFamilySnapshot
  readonly actualite: readonly ActualiteSnapshot[]
  readonly "offre-emploi": readonly OffreEmploiSnapshot[]
}

type FamilyCandidate<F extends PublicationFamily> = F extends "rubrique"
  ? RubriqueSnapshot
  : F extends "domaine"
    ? DomaineSnapshot
    : F extends "realisation"
      ? RealisationSnapshot
      : F extends "actualite"
        ? ActualiteSnapshot
        : OffreEmploiSnapshot

interface FamilyDescriptor<F extends PublicationFamily> {
  readonly read: (source: ContentSource) => Promise<FamilySnapshotMap[F]>
  readonly entries: (
    snapshot: FamilySnapshotMap[F]
  ) => readonly FamilyCandidate<F>[]
  readonly identity: (candidate: FamilyCandidate<F>) => string
  readonly subject: (candidate: FamilyCandidate<F>) => PublicationSubject | null
  readonly state: (
    candidate: FamilyCandidate<F>,
    snapshot: FamilySnapshotMap[F]
  ) => PublicationStateSnapshot
  readonly document: (candidate: FamilyCandidate<F>) => FamilyDocumentMap[F] | null
}

/**
 * One descriptor per content family: where its snapshot comes from, how an
 * entry is identified and validated, how its state facts are derived from the
 * raw snapshot, and which document it produces. `read` and `list` share these
 * descriptors instead of carrying five parallel branches.
 */
const FAMILY_DESCRIPTORS: {
  readonly [F in PublicationFamily]: FamilyDescriptor<F>
} = {
  rubrique: {
    read: (source) => source.readRubriqueSnapshots(),
    entries: (snapshots) => snapshots,
    identity: (snapshot) => snapshot.key,
    subject: (snapshot) =>
      semanticSubjectFor({ family: "rubrique", key: snapshot.key }),
    state: (snapshot) => ({
      hasPublishedRevision: snapshot.hasPublishedRevision,
      hasRequiredPageDocument: snapshot.document !== null,
    }),
    document: (snapshot) => snapshot.document,
  },
  domaine: {
    read: (source) => source.readDomaineSnapshots(),
    entries: (snapshots) => snapshots,
    identity: (snapshot) => snapshot.slug,
    subject: (snapshot) =>
      semanticSubjectFor({ family: "domaine", slug: snapshot.slug }),
    state: (snapshot) => ({
      hasPublishedRevision: snapshot.hasPublishedRevision,
      hasRequiredPageDocument: snapshot.document !== null,
    }),
    document: (snapshot) => snapshot.document,
  },
  realisation: {
    read: (source) => source.readRealisationSnapshots(),
    entries: (snapshot) => snapshot.candidates,
    identity: (candidate) => candidate.slug,
    subject: (candidate) =>
      semanticSubjectFor({ family: "realisation", slug: candidate.slug }),
    state: (candidate, snapshot) => ({
      hasPublishedRevision: candidate.hasPublishedRevision,
      hasRequiredPageDocument: candidate.document !== null,
      hasPublishedFamilyMember: snapshot.hasPublishedCaseStudy,
    }),
    document: (candidate) => candidate.document,
  },
  actualite: {
    read: (source) => source.readActualiteSnapshots(),
    entries: (snapshots) => snapshots,
    identity: (snapshot) => snapshot.slug,
    subject: (snapshot) =>
      semanticSubjectFor({ family: "actualite", slug: snapshot.slug }),
    state: (snapshot) => ({
      hasPublishedRevision: snapshot.hasPublishedRevision,
      hasRequiredContent: hasRequiredActualiteContent(snapshot.document),
    }),
    document: (snapshot) => snapshot.document,
  },
  "offre-emploi": {
    read: (source) => source.readOffreEmploiSnapshots(),
    entries: (snapshots) => snapshots,
    identity: (snapshot) => snapshot.slug,
    subject: (snapshot) =>
      semanticSubjectFor({ family: "offre-emploi", slug: snapshot.slug }),
    state: (snapshot) => ({
      hasPublishedRevision: snapshot.hasPublishedRevision,
      openingStatus: snapshot.openingStatus,
      ...(snapshot.closingAt !== undefined
        ? { closingAt: snapshot.closingAt }
        : {}),
    }),
    document: (snapshot) => snapshot.document,
  },
}

const RUBRIQUE_ROUTE_TO_KEY: ReadonlyMap<string, RubriqueKey> = new Map(
  RUBRIQUE_REGISTRY.map((entry) => [entry.href, entry.key] as const)
)

/**
 * Match a root-relative internal link to a code-owned Rubrique route.
 * Query and hash are ignored and trailing slashes normalised; anything else
 * (mailto:, http(s), protocol-relative, non-Rubrique paths) yields null and is
 * left untouched.
 */
function rubriqueKeyForHref(href: string): RubriqueKey | null {
  if (!href.startsWith("/") || href.startsWith("//")) return null
  const path = href.split(/[?#]/, 1)[0] ?? ""
  const normalised =
    path === "/" ? "/" : path.replace(/\/+$/, "")
  return RUBRIQUE_ROUTE_TO_KEY.get(normalised) ?? null
}

/** The links a block carries, across the four link-bearing block kinds. */
function blockLinks(block: ContentBlock): readonly ContentLink[] {
  switch (block.kind) {
    case "hero":
      return block.links
    case "intro":
    case "credentials":
    case "contact-cta":
      return block.link ? [block.link] : []
    default:
      return []
  }
}

function filterBlock(
  block: ContentBlock,
  allowed: (link: ContentLink) => boolean
): ContentBlock {
  if (blockLinks(block).every(allowed)) return block
  switch (block.kind) {
    case "hero": {
      return { ...block, links: block.links.filter(allowed) }
    }
    case "intro":
    case "credentials":
    case "contact-cta": {
      const { link: removed, ...rest } = block
      void removed
      return rest as ContentBlock
    }
    default:
      return block
  }
}

function blockHasRubriqueLink(block: ContentBlock): boolean {
  return blockLinks(block).some((link) => rubriqueKeyForHref(link.href) !== null)
}

function documentHasRubriqueLink(
  document: FamilyDocumentMap[PublicationFamily]
): boolean {
  if ("blocks" in document) {
    return document.blocks.some(blockHasRubriqueLink)
  }
  if ("relatedProjects" in document) {
    return (
      document.relatedProjects?.some(
        (link) => rubriqueKeyForHref(link.href) !== null
      ) ?? false
    )
  }
  return false
}

/**
 * Build a Publication reader over one `ContentSource` (or a lazy resolver) and
 * one policy set. Every snapshot family is read at most once per reader and
 * shared by `read`, `list` and hidden-link filtering; rejected promises are
 * evicted so a later retry can succeed. Nothing is shared between readers.
 */
export function createPublicationReader(
  sourceOrResolver: ContentSource | ContentSourceResolver,
  policySet: PublicationPolicySet
): PublicationReader {
  let resolvedSource: Promise<ContentSource> | null =
    typeof sourceOrResolver === "function" ? null : Promise.resolve(sourceOrResolver)
  const familyPromises = new Map<PublicationFamily, Promise<unknown>>()
  let publicRubriqueKeysPromise: Promise<ReadonlySet<RubriqueKey>> | null = null

  function resolveSource(): Promise<ContentSource> {
    if (resolvedSource) return resolvedSource
    const resolver = sourceOrResolver as ContentSourceResolver
    const promise = Promise.resolve().then(() => resolver())
    resolvedSource = promise
    promise.then(
      () => undefined,
      () => {
        if (resolvedSource === promise) resolvedSource = null
      }
    )
    return promise
  }

  function familySnapshot<F extends PublicationFamily>(
    family: F
  ): Promise<FamilySnapshotMap[F]> {
    return memoize(familyPromises, family, async () => {
      const source = await resolveSource()
      return FAMILY_DESCRIPTORS[family].read(source)
    }) as Promise<FamilySnapshotMap[F]>
  }

  async function evaluateToOutcome<T extends FamilyDocumentMap[PublicationFamily]>(
    input: ReadInvariantInput,
    document: T | null
  ): Promise<PublicationReadOutcome<T>> {
    const decision = evaluatePublication({
      subject: input.subject,
      policy: input.policy,
      state: input.state,
      asOf: input.asOf,
    })
    if (decision.status === "state-required") {
      throw new Error(
        `Publication invariant violated: the full ${input.subject.family} read for ` +
          `"${subjectLabel(input.subject)}" returned state-required despite a complete state snapshot.`
      )
    }
    if (decision.status === "not-public") {
      return { status: "not-public", blockers: decision.blockers }
    }
    if (document === null) {
      throw new Error(
        `Publication invariant violated: the ${input.subject.family} decision for ` +
          `"${subjectLabel(input.subject)}" is public but the raw document is missing.`
      )
    }
    return {
      status: "public",
      document: input.filterHiddenLinks
        ? await applyHiddenLinkFilter(document)
        : document,
    }
  }

  async function applyHiddenLinkFilter<T extends FamilyDocumentMap[PublicationFamily]>(
    document: T
  ): Promise<T> {
    if (!documentHasRubriqueLink(document)) return document
    const publicKeys = await publicRubriqueKeys()
    const allowed = (link: ContentLink): boolean => {
      const key = rubriqueKeyForHref(link.href)
      return key === null || publicKeys.has(key)
    }
    if ("blocks" in document) {
      return {
        ...document,
        blocks: document.blocks.map((block) => filterBlock(block, allowed)),
      }
    }
    if ("relatedProjects" in document && document.relatedProjects) {
      const relatedProjects = document.relatedProjects.filter(allowed)
      if (relatedProjects.length === document.relatedProjects.length) {
        return document
      }
      return { ...document, relatedProjects }
    }
    return document
  }

  async function publicRubriqueKeys(): Promise<ReadonlySet<RubriqueKey>> {
    if (publicRubriqueKeysPromise) return publicRubriqueKeysPromise
    const promise = (async () => {
      const snapshots = await familySnapshot("rubrique")
      const publicKeys = new Set<RubriqueKey>()
      for (const snapshot of snapshots) {
        const subject = semanticSubjectFor({
          family: "rubrique",
          key: snapshot.key,
        })
        if (!subject) continue
        const decision = evaluatePublication({
          subject,
          policy: policySet.rubrique,
          state: FAMILY_DESCRIPTORS.rubrique.state(snapshot, snapshots),
        })
        if (decision.status === "state-required") {
          throw new Error(
            `Publication invariant violated: the rubrique public set for "${snapshot.key}" ` +
              "returned state-required despite a complete state snapshot."
          )
        }
        if (decision.status === "public") publicKeys.add(snapshot.key)
      }
      return publicKeys
    })()
    publicRubriqueKeysPromise = promise
    promise.then(
      () => undefined,
      () => {
        if (publicRubriqueKeysPromise === promise) publicRubriqueKeysPromise = null
      }
    )
    return promise
  }

  async function evaluateCandidate<F extends PublicationFamily>(
    family: F,
    candidate: FamilyCandidate<F>,
    snapshot: FamilySnapshotMap[F],
    asOf: Date,
    filterHiddenLinks: boolean
  ): Promise<PublicationReadOutcome<FamilyDocumentMap[F]>> {
    const descriptor = FAMILY_DESCRIPTORS[family]
    const subject = descriptor.subject(candidate)
    if (!subject) return { status: "unknown" }
    return evaluateToOutcome(
      {
        subject,
        policy: policySet[family],
        state: descriptor.state(candidate, snapshot),
        asOf,
        filterHiddenLinks,
      },
      descriptor.document(candidate)
    )
  }

  async function readFromFamily<F extends PublicationFamily>(
    family: F,
    identity: string,
    asOf: Date,
    filterHiddenLinks: boolean
  ): Promise<PublicationReadOutcome<FamilyDocumentMap[F]>> {
    const descriptor = FAMILY_DESCRIPTORS[family]
    const snapshot = await familySnapshot(family)
    const candidate = descriptor
      .entries(snapshot)
      .find((entry) => descriptor.identity(entry) === identity)
    if (!candidate) return { status: "unknown" }
    return evaluateCandidate(
      family,
      candidate,
      snapshot,
      asOf,
      filterHiddenLinks
    )
  }

  async function readSemantic(
    semantic: PublicationSubject,
    asOf: Date,
    filterHiddenLinks: boolean
  ): Promise<PublicationReadOutcome<FamilyDocumentMap[PublicationFamily]>> {
    switch (semantic.family) {
      case "rubrique":
        return readFromFamily("rubrique", semantic.key, asOf, filterHiddenLinks)
      case "domaine":
        return readFromFamily("domaine", semantic.slug, asOf, filterHiddenLinks)
      case "realisation":
        return readFromFamily(
          "realisation",
          semantic.slug,
          asOf,
          filterHiddenLinks
        )
      case "actualite":
        return readFromFamily(
          "actualite",
          semantic.slug,
          asOf,
          filterHiddenLinks
        )
      case "offre-emploi":
        return readFromFamily(
          "offre-emploi",
          semantic.slug,
          asOf,
          filterHiddenLinks
        )
    }
  }

  async function read<R extends PublicationSubjectRef>(
    subject: R,
    options?: PublicationReadOptions
  ): Promise<PublicationReadOutcome<FamilyDocumentMap[R["family"]]>> {
    const asOf = options?.asOf ?? new Date()
    const filterHiddenLinks = options?.filterHiddenLinks !== false
    const semantic = semanticSubjectFor(subject)
    if (!semantic) return { status: "unknown" }
    return (await readSemantic(
      semantic,
      asOf,
      filterHiddenLinks
    )) as PublicationReadOutcome<FamilyDocumentMap[R["family"]]>
  }

  async function list<F extends PublicationFamily>(
    family: F,
    options?: PublicationReadOptions
  ): Promise<readonly FamilyDocumentMap[F][]> {
    const asOf = options?.asOf ?? new Date()
    const filterHiddenLinks = options?.filterHiddenLinks !== false
    const descriptor = FAMILY_DESCRIPTORS[family]
    const snapshot = await familySnapshot(family)
    const documents: FamilyDocumentMap[F][] = []
    for (const candidate of descriptor.entries(snapshot)) {
      const outcome = await evaluateCandidate(
        family,
        candidate,
        snapshot,
        asOf,
        filterHiddenLinks
      )
      if (outcome.status === "public") documents.push(outcome.document)
    }
    return documents
  }

  return { read, list }
}

/**
 * Runtime binding: one reader per React render pass (layout, navigation,
 * guards, metadata, page body and hidden-link filtering share its snapshot
 * promises). Outside a render pass React's `cache()` does not memoise, so
 * every call gets a fresh reader; nothing is cached across requests.
 */
export const getPublicationReader = cache(
  function getPublicationReader(): PublicationReader {
    return createPublicationReader(
      () => getContentSource(),
      getPublicationPolicySet()
    )
  }
)
