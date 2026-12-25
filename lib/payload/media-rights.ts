/**
 * Media rights — the "no image on published content until its permission is
 * recorded" rule (content model §7, ticket #29).
 *
 * Three independent layers, on purpose:
 *
 * 1. `validateMediaRights` (media `beforeChange`): a media record cannot be
 *    saved as `cleared` unless the evidence is coherent — a rights reference,
 *    a signed release when people are identifiable, client AND trademark
 *    permission when client marks are visible;
 * 2. `publishedMediaRightsHook` (the referencing collection's `beforeValidate`,
 *    applied here to `pages.cover`): publishing a document whose upload is not
 *    cleared is rejected with a validation error. It merges `originalDoc` with
 *    the incoming update because an update payload is a *delta*: a
 *    `_status: 'published'` PATCH carries no cover field at all, and an upload
 *    relation arrives as an id, not a populated document;
 * 3. the content adapter (lib/content/providers/cms.ts) only returns cleared
 *    media, and the media collection's public read access filters anonymous
 *    reads to `rightsStatus: cleared`, so a revocation hides the image on the
 *    next render even if a hook missed a path.
 *
 * The visibility rule itself — "this image may appear on the public site" — is
 * defined once, at the seam level (`lib/content/media-rights.ts`). Raw Payload
 * `media` row normalisation, verdict delegation and save-time problem mapping
 * live in `lib/payload/media-eligibility.ts`; this module only wires the
 * Payload save and publish hooks around `evaluatePayloadMediaRights`.
 */
import { Forbidden, ValidationError } from "payload"
import type {
  CollectionBeforeChangeHook,
  CollectionBeforeValidateHook,
  GlobalBeforeChangeHook,
  GlobalBeforeValidateHook,
  PayloadRequest,
} from "payload"

import { userRole } from "../../access/roles"
import {
  evaluatePayloadMediaRights,
  type MediaSaveProblem,
  type PayloadMediaRightsRow,
} from "./media-eligibility"

/** Throw a Payload `ValidationError` for coherent rights evidence. */
function throwRightsProblems(problems: readonly MediaSaveProblem[]): void {
  if (!problems.length) return
  throw new ValidationError({
    errors: problems.map((problem) => ({ message: problem.message, path: problem.field })),
  })
}

/** `media` beforeChange: no incoherent `cleared` record can be saved. */
export const validateMediaRights: CollectionBeforeChangeHook = ({ data, originalDoc }) => {
  const merged: PayloadMediaRightsRow = {
    ...((originalDoc ?? {}) as unknown as PayloadMediaRightsRow),
    ...((data ?? {}) as unknown as PayloadMediaRightsRow),
  }
  throwRightsProblems(evaluatePayloadMediaRights(merged).saveProblems)
  return data
}

/** Resolve an upload relation value (id or populated document) to rights values. */
export async function resolveMediaValue(
  value: unknown,
  req: PayloadRequest
): Promise<PayloadMediaRightsRow | null> {
  if (value === null || value === undefined || value === "") return null

  if (typeof value === "object") {
    const document = value as Record<string, unknown>
    if (typeof document.rightsStatus === "string") return document as PayloadMediaRightsRow
    const id = document.id
    if (id === undefined || id === null) return null
    return resolveMediaValue(id, req)
  }

  if (typeof value !== "number" && typeof value !== "string") return null

  const media = await req.payload.findByID({
    collection: "media",
    id: value,
    depth: 0,
    disableErrors: true,
    overrideAccess: true,
    req,
  })
  return (media ?? null) as PayloadMediaRightsRow | null
}

interface PublishedMediaCheck {
  readonly data?: Record<string, unknown> | null
  readonly originalDoc?: Record<string, unknown> | null
  readonly req: PayloadRequest
  /**
   * Upload fields of the referencing document. Top-level names (`cover`) and
   * dotted array paths with a `*` segment (`gallery.*.image`) are supported, so
   * an upload nested in an array is gated exactly like a top-level one.
   */
  readonly uploadFields: readonly string[]
}

/** Read every value a dotted field path points at (`*` expands array items). */
function readPathValues(record: Record<string, unknown>, path: string): unknown[] {
  const segments = path.split(".")
  let values: unknown[] = [record]

  for (const segment of segments) {
    const next: unknown[] = []
    for (const value of values) {
      if (segment === "*") {
        if (Array.isArray(value)) next.push(...value)
        continue
      }
      if (value === null || value === undefined) continue
      if (typeof value !== "object") continue
      next.push((value as Record<string, unknown>)[segment])
    }
    values = next
  }

  return values.filter((value) => value !== null && value !== undefined && value !== "")
}

/**
 * Reject publishing a document whose upload fields are not rights-cleared.
 *
 * The effective status is read from the merged record, because a publish PATCH
 * sends only `_status`: `data._status` alone is not the stored status, and
 * `data[field]` alone is empty on updates — the naive check silently publishes
 * uncleared media (verified in #29 research).
 */
export async function enforcePublishedMediaRights({
  data,
  originalDoc,
  req,
  uploadFields,
}: PublishedMediaCheck): Promise<void> {
  if (!data) return

  const merged: Record<string, unknown> = { ...(originalDoc ?? {}), ...data }
  if (merged._status !== "published") return

  const errors: Array<{ message: string; path: string }> = []

  for (const field of uploadFields) {
    for (const value of readPathValues(merged, field)) {
      const media = await resolveMediaValue(value, req)
      if (!media) {
        errors.push({ message: "Média introuvable.", path: field })
        continue
      }
      if (!evaluatePayloadMediaRights(media).eligibility.eligible) {
        errors.push({
          message:
            "Image sans droits enregistrés : la publication est bloquée tant que sa permission n’est pas « cleared ».",
          path: field,
        })
      }
    }
  }

  if (errors.length) throw new ValidationError({ errors })
}

/** Build the referencing collection's `beforeValidate` hook. */
export function publishedMediaRightsHook(
  uploadFields: readonly string[]
): CollectionBeforeValidateHook {
  return async ({ data, originalDoc, req }) => {
    await enforcePublishedMediaRights({
      data: data as Record<string, unknown> | undefined,
      originalDoc: originalDoc as Record<string, unknown> | undefined,
      req,
      uploadFields,
    })
    return data
  }
}

/** Build the global's `beforeValidate` hook (same gate as collections). */
export function publishedGlobalMediaRightsHook(
  uploadFields: readonly string[]
): GlobalBeforeValidateHook {
  return async ({ data, originalDoc, req }) => {
    await enforcePublishedMediaRights({
      data: data as Record<string, unknown> | undefined,
      originalDoc: originalDoc as Record<string, unknown> | undefined,
      req,
      uploadFields,
    })
    return data
  }
}

/**
 * Editor publish lock (content model §4: the editor creates and edits drafts,
 * never publishes).
 *
 * `updateContent` is only a Where, and Payload resolves it with
 * `getLatestCollectionVersion` / `getLatestGlobalVersion`, which re-key it onto
 * `version._status` + `latest=true` (3.94.2 `versions/getLatest*.js`). A
 * published row that carries a newer draft version therefore satisfies the
 * constraint, and a PATCH without `?draft=true` then writes the **stored** row,
 * refilling `_status` from that draft version (`fields/hooks/beforeValidate`).
 * The same re-keying means `originalDoc._status` is the version's status, not
 * the row's, so this lock must never decide on it: the wrapper reads the stored
 * row and passes its `_status` in.
 *
 * The invariant is that an editor write can neither publish nor unpublish:
 * writing a document that is not stored as a draft is refused, and so is any
 * write that would change a draft's status. `Forbidden` is what the REST layer
 * turns into a 403.
 *
 * The rule is shared by collections and globals (#30's page globals are
 * publishable singletons), so the core is a plain function with two thin typed
 * wrappers.
 */
export function enforceEditorPublishLock({
  data,
  req,
  storedStatus,
}: {
  data?: Record<string, unknown> | null
  req: PayloadRequest
  /**
   * `_status` of the stored main row (not a version). `undefined` when no row
   * exists yet (a create, or a global never saved): nothing to unpublish, so the
   * write is allowed as long as it does not target `published`.
   */
  storedStatus?: unknown
}): void {
  // `userRole` is the one role normaliser (access/roles.ts): it also fails closed
  // for a deactivated account, which the collection predicates already refuse.
  if (userRole(req.user) !== "editor") return

  const target = data?._status
  // Publishing is never the editor's to do, whatever the write mode.
  if (target === "published") throw new Forbidden(req.t)
  // An existing document may only be written while the stored row is still a
  // draft, and the write must keep it one: the access Where cannot tell a
  // pending draft version from a draft document.
  if (
    storedStatus !== undefined &&
    (storedStatus !== "draft" || (target !== undefined && target !== "draft"))
  ) {
    throw new Forbidden(req.t)
  }
}

/**
 * `_status` of the stored row behind `load`.
 *
 * `load` reads the main table (`db.findOne` / `db.findGlobal`), never a version:
 * that is the whole point of the lock, and the cast keeps the untyped database
 * row from being mistaken for a Payload document.
 */
async function storedStatusOf(
  load: () => Promise<Record<string, unknown> | null | undefined>
): Promise<unknown> {
  const stored = await load()
  return (stored as { _status?: unknown } | null | undefined)?._status
}

/**
 * Collection hook: the editor only ever writes a stored draft.
 *
 * The stored `_status` is read from the main table, because `originalDoc` is the
 * latest *version* Payload resolved for the access check.
 */
export const preventEditorPublish: CollectionBeforeChangeHook = async ({
  collection,
  data,
  originalDoc,
  req,
}) => {
  const id = (originalDoc as { id?: number | string } | null | undefined)?.id
  const storedStatus =
    userRole(req.user) === "editor" && id !== undefined && id !== null
      ? await storedStatusOf(() =>
          req.payload.db.findOne({
            collection: collection.slug,
            req,
            where: { id: { equals: id } },
          })
        )
      : undefined
  enforceEditorPublishLock({
    data: data as Record<string, unknown> | undefined,
    req,
    storedStatus,
  })
  return data
}

/** Global hook: the same lock for the publishable page singletons. */
export const preventEditorPublishGlobal: GlobalBeforeChangeHook = async ({
  data,
  global,
  req,
}) => {
  const storedStatus =
    userRole(req.user) === "editor"
      ? await storedStatusOf(() =>
          req.payload.db.findGlobal({ slug: global.slug, req })
        )
      : undefined
  enforceEditorPublishLock({
    data: data as Record<string, unknown> | undefined,
    req,
    storedStatus,
  })
  return data
}
