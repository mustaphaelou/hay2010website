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
  actualiteSubject,
  evaluatePublication,
  type PublicationBlocker,
  type PublicationDecision,
  type PublicationFamily,
  type PublicationSubject,
} from "./publication-decision"
import type { PublicationPolicySet } from "./publication-policies"
import type { PublicationSubjectRef } from "./publication-rules"
import { semanticSubjectFor } from "./publication-subject"
import { RUBRIQUE_REGISTRY } from "../site/rubrique-registry"
import type {
  ActualiteCandidate,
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
  RubriqueKey,
  RubriqueSnapshot,
} from "./types"

export { createPublicationRules, getPublicationRules } from "./publication-rules"
export type {
  PublicationRules,
  PublicationSubjectRef,
} from "./publication-rules"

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

/** State-aware Publication reader over raw snapshot facts and documents. */
export interface PublicationReader {
  read<R extends PublicationSubjectRef>(
    subject: R,
    options?: { readonly asOf?: Date }
  ): Promise<PublicationReadOutcome<FamilyDocumentMap[R["family"]]>>
  list<F extends PublicationFamily>(
    family: F,
    options?: { readonly asOf?: Date }
  ): Promise<readonly FamilyDocumentMap[F][]>
}

type ContentSourceResolver = () => Promise<ContentSource>

interface ReadInvariantInput {
  readonly subject: PublicationSubject
  readonly policy: PublicationPolicySet[PublicationFamily]
  readonly state: Parameters<typeof evaluatePublication>[0]["state"]
  readonly asOf: Date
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

/**
 * Synchronous compatibility evaluation for the legacy `decideActualite`
 * export of `lib/site/actualites.ts`. The required-content rule stays in this
 * module (derived from the candidate document, never from an adapter flag);
 * state-aware listing callers must use `list("actualite")` instead.
 */
export function evaluateActualiteCandidate(
  candidate: ActualiteCandidate,
  asOf: Date = new Date()
): PublicationDecision {
  return evaluatePublication({
    subject: actualiteSubject(candidate.slug),
    policy: getPublicationPolicySet().actualite,
    state: {
      hasPublishedRevision: candidate.hasPublishedRevision,
      hasRequiredContent: hasRequiredActualiteContent(candidate),
    },
    asOf,
  })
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

function filterBlock(
  block: ContentBlock,
  allowed: (link: ContentLink) => boolean
): ContentBlock {
  switch (block.kind) {
    case "hero": {
      const links = block.links.filter(allowed)
      return links.length === block.links.length
        ? block
        : { ...block, links }
    }
    case "intro":
    case "credentials":
    case "contact-cta": {
      if (!block.link || allowed(block.link)) return block
      const { link: removed, ...rest } = block
      void removed
      return rest as ContentBlock
    }
    default:
      return block
  }
}

function blockHasRubriqueLink(block: ContentBlock): boolean {
  switch (block.kind) {
    case "hero":
      return block.links.some((link) => rubriqueKeyForHref(link.href) !== null)
    case "intro":
    case "credentials":
    case "contact-cta":
      return (
        block.link !== undefined &&
        rubriqueKeyForHref(block.link.href) !== null
      )
    default:
      return false
  }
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
    family: F,
    load: (source: ContentSource) => Promise<FamilySnapshotMap[F]>
  ): Promise<FamilySnapshotMap[F]> {
    return memoize(familyPromises, family, async () => {
      const source = await resolveSource()
      return load(source)
    }) as Promise<FamilySnapshotMap[F]>
  }

  type FamilySnapshotMap = {
    readonly rubrique: readonly RubriqueSnapshot[]
    readonly domaine: readonly DomaineSnapshot[]
    readonly realisation: RealisationFamilySnapshot
    readonly actualite: readonly ActualiteSnapshot[]
    readonly "offre-emploi": readonly OffreEmploiSnapshot[]
  }

  function rubriqueSnapshots(): Promise<readonly RubriqueSnapshot[]> {
    return familySnapshot("rubrique", (source) => source.readRubriqueSnapshots())
  }
  function domaineSnapshots(): Promise<readonly DomaineSnapshot[]> {
    return familySnapshot("domaine", (source) => source.readDomaineSnapshots())
  }
  function realisationSnapshots(): Promise<RealisationFamilySnapshot> {
    return familySnapshot("realisation", (source) =>
      source.readRealisationSnapshots()
    )
  }
  function actualiteSnapshots(): Promise<readonly ActualiteSnapshot[]> {
    return familySnapshot("actualite", (source) =>
      source.readActualiteSnapshots()
    )
  }
  function offreSnapshots(): Promise<readonly OffreEmploiSnapshot[]> {
    return familySnapshot("offre-emploi", (source) =>
      source.readOffreEmploiSnapshots()
    )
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
      document: await filterHiddenLinks(document),
    }
  }

  function rubriqueState(snapshot: RubriqueSnapshot) {
    return {
      hasPublishedRevision: snapshot.hasPublishedRevision,
      hasRequiredPageDocument: snapshot.document !== null,
    }
  }
  function domaineState(snapshot: DomaineSnapshot) {
    return {
      hasPublishedRevision: snapshot.hasPublishedRevision,
      hasRequiredPageDocument: snapshot.document !== null,
    }
  }
  function realisationState(
    snapshot: { readonly hasPublishedRevision: boolean; readonly document: CaseStudyDocument | null },
    family: RealisationFamilySnapshot
  ) {
    return {
      hasPublishedRevision: snapshot.hasPublishedRevision,
      hasRequiredPageDocument: snapshot.document !== null,
      hasPublishedFamilyMember: family.hasPublishedCaseStudy,
    }
  }
  function actualiteState(snapshot: ActualiteSnapshot) {
    return {
      hasPublishedRevision: snapshot.hasPublishedRevision,
      hasRequiredContent: hasRequiredActualiteContent(snapshot.document),
    }
  }
  function offreState(snapshot: OffreEmploiSnapshot) {
    return {
      hasPublishedRevision: snapshot.hasPublishedRevision,
      openingStatus: snapshot.openingStatus,
      ...(snapshot.closingAt !== undefined
        ? { closingAt: snapshot.closingAt }
        : {}),
    }
  }

  async function filterHiddenLinks<T extends FamilyDocumentMap[PublicationFamily]>(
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
      const snapshots = await rubriqueSnapshots()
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
          state: rubriqueState(snapshot),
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

  async function read<R extends PublicationSubjectRef>(
    subject: R,
    options?: { readonly asOf?: Date }
  ): Promise<PublicationReadOutcome<FamilyDocumentMap[R["family"]]>> {
    const asOf = options?.asOf ?? new Date()
    const semantic = semanticSubjectFor(subject)
    if (!semantic) return { status: "unknown" }

    switch (semantic.family) {
      case "rubrique": {
        const snapshots = await rubriqueSnapshots()
        const snapshot = snapshots.find(
          (candidate) => candidate.key === semantic.key
        )
        if (!snapshot) return { status: "unknown" }
        return evaluateToOutcome(
          {
            subject: semantic,
            policy: policySet.rubrique,
            state: rubriqueState(snapshot),
            asOf,
          },
          snapshot.document
        ) as Promise<PublicationReadOutcome<FamilyDocumentMap[R["family"]]>>
      }
      case "domaine": {
        const snapshots = await domaineSnapshots()
        const snapshot = snapshots.find(
          (candidate) => candidate.slug === semantic.slug
        )
        if (!snapshot) return { status: "unknown" }
        return evaluateToOutcome(
          {
            subject: semantic,
            policy: policySet.domaine,
            state: domaineState(snapshot),
            asOf,
          },
          snapshot.document
        ) as Promise<PublicationReadOutcome<FamilyDocumentMap[R["family"]]>>
      }
      case "realisation": {
        const family = await realisationSnapshots()
        const candidate = family.candidates.find(
          (entry) => entry.slug === semantic.slug
        )
        if (!candidate) return { status: "unknown" }
        return evaluateToOutcome(
          {
            subject: semantic,
            policy: policySet.realisation,
            state: realisationState(candidate, family),
            asOf,
          },
          candidate.document
        ) as Promise<PublicationReadOutcome<FamilyDocumentMap[R["family"]]>>
      }
      case "actualite": {
        const snapshots = await actualiteSnapshots()
        const snapshot = snapshots.find(
          (candidate) => candidate.slug === semantic.slug
        )
        if (!snapshot) return { status: "unknown" }
        return evaluateToOutcome(
          {
            subject: semantic,
            policy: policySet.actualite,
            state: actualiteState(snapshot),
            asOf,
          },
          snapshot.document
        ) as Promise<PublicationReadOutcome<FamilyDocumentMap[R["family"]]>>
      }
      case "offre-emploi": {
        const snapshots = await offreSnapshots()
        const snapshot = snapshots.find(
          (candidate) => candidate.slug === semantic.slug
        )
        if (!snapshot) return { status: "unknown" }
        return evaluateToOutcome(
          {
            subject: semantic,
            policy: policySet["offre-emploi"],
            state: offreState(snapshot),
            asOf,
          },
          snapshot.document
        ) as Promise<PublicationReadOutcome<FamilyDocumentMap[R["family"]]>>
      }
    }
  }

  async function listRubriques(
    asOf: Date
  ): Promise<readonly PageDocument[]> {
    const snapshots = await rubriqueSnapshots()
    const documents: PageDocument[] = []
    for (const snapshot of snapshots) {
      const subject = semanticSubjectFor({
        family: "rubrique",
        key: snapshot.key,
      })
      if (!subject) continue
      const outcome = await evaluateToOutcome(
        {
          subject,
          policy: policySet.rubrique,
          state: rubriqueState(snapshot),
          asOf,
        },
        snapshot.document
      )
      if (outcome.status === "public") documents.push(outcome.document)
    }
    return documents
  }

  async function listDomaines(asOf: Date): Promise<readonly DomainDocument[]> {
    const snapshots = await domaineSnapshots()
    const documents: DomainDocument[] = []
    for (const snapshot of snapshots) {
      const subject = semanticSubjectFor({
        family: "domaine",
        slug: snapshot.slug,
      })
      if (!subject) continue
      const outcome = await evaluateToOutcome(
        {
          subject,
          policy: policySet.domaine,
          state: domaineState(snapshot),
          asOf,
        },
        snapshot.document
      )
      if (outcome.status === "public") documents.push(outcome.document)
    }
    return documents
  }

  async function listRealisations(
    asOf: Date
  ): Promise<readonly CaseStudyDocument[]> {
    const family = await realisationSnapshots()
    const documents: CaseStudyDocument[] = []
    for (const candidate of family.candidates) {
      const subject = semanticSubjectFor({
        family: "realisation",
        slug: candidate.slug,
      })
      if (!subject) continue
      const outcome = await evaluateToOutcome(
        {
          subject,
          policy: policySet.realisation,
          state: realisationState(candidate, family),
          asOf,
        },
        candidate.document
      )
      if (outcome.status === "public") documents.push(outcome.document)
    }
    return documents
  }

  async function listActualites(
    asOf: Date
  ): Promise<readonly ActualiteDocument[]> {
    const snapshots = await actualiteSnapshots()
    const documents: ActualiteDocument[] = []
    for (const snapshot of snapshots) {
      const subject = semanticSubjectFor({
        family: "actualite",
        slug: snapshot.slug,
      })
      if (!subject) continue
      const outcome = await evaluateToOutcome(
        {
          subject,
          policy: policySet.actualite,
          state: actualiteState(snapshot),
          asOf,
        },
        snapshot.document
      )
      if (outcome.status === "public") documents.push(outcome.document)
    }
    return documents
  }

  async function listOffres(asOf: Date): Promise<readonly JobOpening[]> {
    const snapshots = await offreSnapshots()
    const documents: JobOpening[] = []
    for (const snapshot of snapshots) {
      const subject = semanticSubjectFor({
        family: "offre-emploi",
        slug: snapshot.slug,
      })
      if (!subject) continue
      const outcome = await evaluateToOutcome(
        {
          subject,
          policy: policySet["offre-emploi"],
          state: offreState(snapshot),
          asOf,
        },
        snapshot.document
      )
      if (outcome.status === "public") documents.push(outcome.document)
    }
    return documents
  }

  async function list<F extends PublicationFamily>(
    family: F,
    options?: { readonly asOf?: Date }
  ): Promise<readonly FamilyDocumentMap[F][]> {
    const asOf = options?.asOf ?? new Date()
    switch (family) {
      case "rubrique":
        return (await listRubriques(asOf)) as unknown as readonly FamilyDocumentMap[F][]
      case "domaine":
        return (await listDomaines(asOf)) as unknown as readonly FamilyDocumentMap[F][]
      case "realisation":
        return (await listRealisations(asOf)) as unknown as readonly FamilyDocumentMap[F][]
      case "actualite":
        return (await listActualites(asOf)) as unknown as readonly FamilyDocumentMap[F][]
      case "offre-emploi":
        return (await listOffres(asOf)) as unknown as readonly FamilyDocumentMap[F][]
      default:
        return []
    }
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
