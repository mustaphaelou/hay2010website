/**
 * Réalisations — the published case-study helpers (portfolio prototype).
 *
 * The seam owns the records; this module owns the route shape, the featured
 * selection, the ongoing Chantier en cours selection and the metadata the fiche
 * needs. Like `lib/site/domaines.ts`, it never imports a provider: every read
 * goes through `getContentSource()`, so a fixture build and the CMS share one
 * door.
 *
 * The fiche family is no longer a code-owned constant: it opens on the first
 * published project (`getPublishedCaseStudies().length > 0`), which is the
 * strategy's post-2026-11-28 rule (`docs/content/realisations-strategy.md`).
 *
 * #156/#162: the seam now returns completed Réalisations and ongoing Chantiers
 * en cours together. `status: "ongoing"` is a project being delivered, never a
 * Réalisation; absent means completed. Completed surfaces use the completed
 * selection and the band uses the newest-first ongoing selection.
 */
import { getContentSource } from "@/lib/content"
import type {
  CaseStudyDocument,
  MediaRecord,
} from "@/lib/content/types"
import {
  resolvePageSeo,
  TITLE_PHRASE_MAX,
  type PageSeo,
} from "@/lib/seo"

/** Route prefix of the fiche pages (code-owned). */
export const REALISATIONS_ROUTE = "/realisations"

/** Canonical route of one fiche. */
export function getProjectPath(slug: string): string {
  return `${REALISATIONS_ROUTE}/${slug}`
}

/** Published projects, `featured` first then newest (the seam orders them). */
export async function getPublishedCaseStudies(): Promise<
  readonly CaseStudyDocument[]
> {
  const source = await getContentSource()
  return source.listPublishedCaseStudies()
}

/** A published project by slug, or `null` when the gate is closed/unknown. */
export async function getPublishedCaseStudy(
  slug: string
): Promise<CaseStudyDocument | null> {
  const source = await getContentSource()
  return source.getPublishedCaseStudy(slug)
}

/** Is this record an ongoing Chantier en cours? Absent means completed. */
export function isOngoingCaseStudy(project: CaseStudyDocument): boolean {
  return project.status === "ongoing"
}

/** Completed Réalisations only, preserving the seam order (featured first, then newest). */
export function selectCompletedCaseStudies(
  projects: readonly CaseStudyDocument[]
): readonly CaseStudyDocument[] {
  return projects.filter((project) => !isOngoingCaseStudy(project))
}

/** Newest first by `publishedAt`; a deterministic slug tie-break (and no date last). */
function compareOngoingByNewest(
  a: CaseStudyDocument,
  b: CaseStudyDocument
): number {
  const byDate = (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "")
  if (byDate !== 0) return byDate
  return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0
}

/**
 * Ongoing Chantiers en cours only, newest first (`publishedAt` descending,
 * slug tie-break), optionally capped. `featured` is the completed homepage
 * order and never influences this band (#156/#162).
 */
export function selectOngoingCaseStudies(
  projects: readonly CaseStudyDocument[],
  limit?: number
): readonly CaseStudyDocument[] {
  const sorted = projects
    .filter(isOngoingCaseStudy)
    .slice()
    .sort(compareOngoingByNewest)
  if (limit === undefined) return sorted
  return sorted.slice(0, Math.max(0, limit))
}

/** The homepage featured selection: the first `limit` completed Réalisations. */
export async function getFeaturedCaseStudies(
  limit = 3
): Promise<readonly CaseStudyDocument[]> {
  const projects = await getPublishedCaseStudies()
  return selectCompletedCaseStudies(projects).slice(0, limit)
}

/** Published completed Réalisations, in seam order (featured first, then newest). */
export async function getCompletedCaseStudies(): Promise<
  readonly CaseStudyDocument[]
> {
  const projects = await getPublishedCaseStudies()
  return selectCompletedCaseStudies(projects)
}

/**
 * Published Chantiers en cours, newest first, optionally capped (the homepage
 * passes 2; the index shows every ongoing record).
 */
export async function getOngoingCaseStudies(
  limit?: number
): Promise<readonly CaseStudyDocument[]> {
  const projects = await getPublishedCaseStudies()
  return selectOngoingCaseStudies(projects, limit)
}

/** The body keys of a fiche, in the decided order (#156 "Fiche Réalisation"). */
export type ProjectBodyKey = "challenge" | "solution" | "results"

/** One non-empty body section of a fiche. */
export interface ProjectBodySection {
  readonly key: ProjectBodyKey
  readonly text: string
}

/**
 * The body sections a fiche may show (#156/#162): an ongoing Chantier en cours
 * never shows a Résultats body, even when the record carries text — a result is
 * a completed-work claim. Missing sections stay omitted for any record.
 */
export function selectProjectBodySections(
  project: CaseStudyDocument
): readonly ProjectBodySection[] {
  const body = project.body ?? {}
  const keys: readonly ProjectBodyKey[] = isOngoingCaseStudy(project)
    ? ["challenge", "solution"]
    : ["challenge", "solution", "results"]
  return keys.flatMap((key) => {
    const text = body[key]
    return text ? [{ key, text }] : []
  })
}

/**
 * One gallery image after the seam read: the cleared media record plus the
 * project's French alt text and optional caption (falling back to the media
 * record's own caption, which the CMS carries too).
 */
export interface ResolvedCaseStudyGalleryImage extends MediaRecord {
  readonly alt: string
  readonly caption?: string
}

/** Rights-cleared media of one project, already filtered by the seam. */
export interface ResolvedCaseStudyMedia {
  readonly cover: MediaRecord | null
  readonly gallery: readonly ResolvedCaseStudyGalleryImage[]
}

/**
 * Resolve the project's cover and gallery through the media seam. Only cleared
 * media leaves the seam, so an un-cleared record renders as no image at all —
 * the card then uses its typographic panel and the fiche its text-only layout.
 */
export async function resolveCaseStudyMedia(
  project: CaseStudyDocument
): Promise<ResolvedCaseStudyMedia> {
  const source = await getContentSource()
  const gallery = project.gallery ?? []
  const [cover, resolvedGallery] = await Promise.all([
    project.cover
      ? source.getMedia(project.cover.mediaId).then((media) =>
          media
            ? { ...media, alt: project.cover?.alt.trim() || media.alt }
            : null
        )
      : Promise.resolve(null),
    Promise.all(
      gallery.map(async (image): Promise<ResolvedCaseStudyGalleryImage | null> => {
        const media = await source.getMedia(image.mediaId)
        if (!media) return null
        return {
          ...media,
          alt: image.alt.trim() || media.alt,
          caption: image.caption ?? media.caption,
        }
      })
    ),
  ])
  return {
    cover,
    gallery: resolvedGallery.filter(
      (image): image is ResolvedCaseStudyGalleryImage => image !== null
    ),
  }
}

/**
 * Resolve the rights-cleared cover of each project through the media seam, in
 * input order. A project without a cleared cover resolves to `null`; callers
 * keep the parallel `projects` / `covers` prop shape unchanged.
 */
export async function resolveCaseStudyCovers(
  projects: readonly CaseStudyDocument[]
): Promise<readonly (MediaRecord | null)[]> {
  return Promise.all(
    projects.map(async (project) => (await resolveCaseStudyMedia(project)).cover)
  )
}

/** A title phrase that fits the hard 65-character title bound. */
function projectPhrase(title: string): string {
  if (title.length <= TITLE_PHRASE_MAX) return title
  const cut = title.slice(0, TITLE_PHRASE_MAX)
  const lastSpace = cut.lastIndexOf(" ")
  return (lastSpace > 20 ? cut.slice(0, lastSpace) : cut).trim()
}

/**
 * A decided description inside the SEO hard bounds (100–170 characters). The
 * scope supplies the substance; the approved positioning fills a short one.
 */
function projectDescription(project: CaseStudyDocument): string {
  // #156/#162: an en-cours record is a Chantier en cours, never a Réalisation.
  const prefix = isOngoingCaseStudy(project)
    ? "Chantier en cours HAY2010"
    : "Réalisation HAY2010"
  const base = `${prefix} : ${project.title} à ${project.location}, ${project.year}. ${project.scope}`
  if (base.length < 100) {
    return `${base} Études, travaux et mise en service.`
  }
  if (base.length > 170) {
    return `${base.slice(0, 167).trimEnd()}…`
  }
  return base
}

/** Resolve one fiche's metadata record (canonical path, title, description). */
export function projectPageSeo(project: CaseStudyDocument): PageSeo {
  return resolvePageSeo({
    path: getProjectPath(project.slug),
    phrase: projectPhrase(project.title),
    description: projectDescription(project),
  })
}
