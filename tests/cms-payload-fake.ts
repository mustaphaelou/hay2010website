/**
 * Minimal in-memory Payload fake for the database-free ContentSource contract.
 *
 * It implements only the Local API subset the CMS content provider calls:
 * `find`, `findGlobal` and `findByID`. The stored main records are the
 * **Published revision**; newer drafts live beside them and are only returned
 * when a caller asks for `draft: true`. A saved draft therefore never replaces
 * the live row unless the caller explicitly asks for draft preview.
 *
 * Domaine slug filters validate the code-owned Postgres enum values and throw
 * the same kind of enum error Postgres would, so tests prove the adapter's
 * defensive unknown-slug guard runs before any query.
 */
import type { Payload } from "payload"

import { DOMAINE_KEYS } from "../lib/site/domaine-registry"

export type FakeDocument = Record<string, unknown> & {
  id?: number | string
  _status?: string
}

export interface FakePayloadOptions {
  readonly globals?: Readonly<Record<string, FakeDocument>>
  readonly collections?: Readonly<Record<string, readonly FakeDocument[]>>
}

export interface FakeReadCall {
  readonly kind: "find" | "findGlobal" | "findByID"
  readonly args: Readonly<Record<string, unknown>>
}

export interface FakePayload {
  readonly payload: Payload
  /** Reads performed through the fake, in call order. */
  readonly calls: readonly FakeReadCall[]
  setGlobal(slug: string, doc: FakeDocument | null): void
  setGlobalDraft(slug: string, doc: FakeDocument | null): void
  setCollection(collection: string, docs: readonly FakeDocument[]): void
  addDocument(collection: string, doc: FakeDocument): void
  setDocumentDraft(
    collection: string,
    id: number | string,
    doc: FakeDocument | null
  ): void
  failReads(error: unknown): void
  clearReadFailure(): void
  resetCalls(): void
  callCount(): number
}

interface WhereCondition {
  readonly equals?: unknown
  readonly in?: readonly unknown[]
}

type FakeWhere = Readonly<Record<string, WhereCondition | undefined>>

interface FakeFindArgs {
  readonly collection: string
  readonly where?: FakeWhere
  readonly limit?: number
  readonly pagination?: boolean
  readonly sort?: string | readonly string[]
  readonly draft?: boolean
  readonly [key: string]: unknown
}

interface FakeFindGlobalArgs {
  readonly slug: string
  readonly draft?: boolean
  readonly [key: string]: unknown
}

interface FakeFindByIDArgs {
  readonly collection: string
  readonly id: number | string
  readonly draft?: boolean
  readonly disableErrors?: boolean
  readonly [key: string]: unknown
}

interface GlobalStore {
  main?: FakeDocument
  draft?: FakeDocument
}

interface CollectionStore {
  main: FakeDocument[]
  drafts: Map<string, FakeDocument>
}

const DOMAINE_SLUGS: ReadonlySet<string> = new Set(
  DOMAINE_KEYS.map((entry) => entry.slug)
)

function clone<T>(value: T): T {
  return structuredClone(value)
}

function matchesWhere(doc: FakeDocument, where: FakeWhere | undefined): boolean {
  if (!where) return true
  for (const [field, condition] of Object.entries(where)) {
    if (!condition) continue
    const value = doc[field]
    if ("equals" in condition && condition.equals !== value) return false
    if (
      "in" in condition &&
      Array.isArray(condition.in) &&
      !condition.in.includes(value)
    ) {
      return false
    }
  }
  return true
}

function sortDocuments(
  docs: readonly FakeDocument[],
  sort: string | readonly string[] | undefined
): FakeDocument[] {
  const keys = sort === undefined ? [] : Array.isArray(sort) ? sort : [sort]
  if (keys.length === 0) return [...docs]
  return [...docs].sort((left, right) => {
    for (const rawKey of keys) {
      const descending = rawKey.startsWith("-")
      const key = descending ? rawKey.slice(1) : rawKey
      const a = left[key]
      const b = right[key]
      if (a === b) continue
      let comparison: number
      if (a === undefined || a === null) comparison = 1
      else if (b === undefined || b === null) comparison = -1
      else comparison = (a as string | number) < (b as string | number) ? -1 : 1
      return descending ? -comparison : comparison
    }
    return 0
  })
}

function validateDomaineEnum(args: FakeFindArgs): void {
  if (args.collection !== "domaines") return
  const slugFilter = args.where?.slug
  if (!slugFilter) return
  const candidates: unknown[] = []
  if ("equals" in slugFilter) candidates.push(slugFilter.equals)
  if ("in" in slugFilter && Array.isArray(slugFilter.in)) {
    candidates.push(...slugFilter.in)
  }
  for (const candidate of candidates) {
    if (typeof candidate !== "string" || !DOMAINE_SLUGS.has(candidate)) {
      throw new Error(
        `invalid input value for enum "enum_domaines_slug": "${String(candidate)}"`
      )
    }
  }
}

/** Build a fake Payload client plus its seed/control helpers. */
export function createFakePayload(options: FakePayloadOptions = {}): FakePayload {
  const globals = new Map<string, GlobalStore>()
  for (const [slug, doc] of Object.entries(options.globals ?? {})) {
    globals.set(slug, { main: clone(doc) })
  }
  const collections = new Map<string, CollectionStore>()
  for (const [name, docs] of Object.entries(options.collections ?? {})) {
    collections.set(name, { main: docs.map((doc) => clone(doc)), drafts: new Map() })
  }
  const calls: FakeReadCall[] = []
  let failure: { readonly error: unknown } | null = null

  function record(kind: FakeReadCall["kind"], args: object): void {
    calls.push({ kind, args: clone(args) as Record<string, unknown> })
  }

  function throwIfFailing(): void {
    if (failure) throw failure.error
  }

  function collectionStore(collection: string): CollectionStore {
    let store = collections.get(collection)
    if (!store) {
      store = { main: [], drafts: new Map() }
      collections.set(collection, store)
    }
    return store
  }

  const client = {
    async find(rawArgs: FakeFindArgs): Promise<Record<string, unknown>> {
      record("find", rawArgs)
      throwIfFailing()
      validateDomaineEnum(rawArgs)
      const store = collections.get(rawArgs.collection)
      if (!store) {
        return { docs: [], totalDocs: 0, totalPages: 1, page: 1 }
      }
      let docs = store.main.filter((doc) => matchesWhere(doc, rawArgs.where))
      if (rawArgs.draft === true) {
        docs = docs.map((doc) => {
          const draft = store.drafts.get(String(doc.id))
          return draft ? { ...doc, ...draft } : doc
        })
      }
      docs = sortDocuments(docs, rawArgs.sort)
      if (typeof rawArgs.limit === "number" && rawArgs.limit > 0) {
        docs = docs.slice(0, rawArgs.limit)
      }
      return {
        docs: docs.map((doc) => clone(doc)),
        totalDocs: docs.length,
        totalPages: 1,
        page: 1,
      }
    },

    async findGlobal(rawArgs: FakeFindGlobalArgs): Promise<unknown> {
      record("findGlobal", rawArgs)
      throwIfFailing()
      const stored = globals.get(rawArgs.slug)
      if (!stored) return null
      const recordToReturn =
        rawArgs.draft === true ? (stored.draft ?? stored.main) : stored.main
      return recordToReturn ? clone(recordToReturn) : null
    },

    async findByID(rawArgs: FakeFindByIDArgs): Promise<unknown> {
      record("findByID", rawArgs)
      throwIfFailing()
      const store = collections.get(rawArgs.collection)
      const doc = store?.main.find(
        (candidate) => String(candidate.id) === String(rawArgs.id)
      )
      if (!store || !doc) {
        if (rawArgs.disableErrors === true) return null
        throw new Error(
          `Fake Payload: ${rawArgs.collection} document ${String(rawArgs.id)} not found.`
        )
      }
      if (rawArgs.draft === true) {
        const draft = store.drafts.get(String(doc.id))
        return clone(draft ? { ...doc, ...draft } : doc)
      }
      return clone(doc)
    },
  } as unknown as Payload

  return {
    payload: client,
    calls,
    setGlobal(slug, doc) {
      const existing = globals.get(slug) ?? {}
      globals.set(slug, { ...existing, main: doc ? clone(doc) : undefined })
    },
    setGlobalDraft(slug, doc) {
      const existing = globals.get(slug) ?? {}
      globals.set(slug, { ...existing, draft: doc ? clone(doc) : undefined })
    },
    setCollection(collection, docs) {
      const existing = collections.get(collection)
      collections.set(collection, {
        main: docs.map((doc) => clone(doc)),
        drafts: existing?.drafts ?? new Map(),
      })
    },
    addDocument(collection, doc) {
      collectionStore(collection).main.push(clone(doc))
    },
    setDocumentDraft(collection, id, doc) {
      const store = collectionStore(collection)
      if (doc) store.drafts.set(String(id), clone(doc))
      else store.drafts.delete(String(id))
    },
    failReads(error) {
      failure = { error }
    },
    clearReadFailure() {
      failure = null
    },
    resetCalls() {
      calls.length = 0
    },
    callCount() {
      return calls.length
    },
  }
}
