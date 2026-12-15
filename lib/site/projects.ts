/**
 * Réalisations — the published case-study helpers (portfolio prototype).
 *
 * The seam owns the records; this module owns the route shape, the featured
 * selection and the metadata the fiche needs. Like `lib/site/domaines.ts`, it
 * never imports a provider: every read goes through `getContentSource()`, so a
 * fixture build and the CMS share one door.
 *
 * The fiche family is no longer a code-owned constant: it opens on the first
 * published project (`getPublishedCaseStudies().length > 0`), which is the
 * strategy's post-2026-11-28 rule (`docs/content/realisations-strategy.md`).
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

/** The homepage selection: the first `limit` published projects. */
export async function getFeaturedCaseStudies(
  limit = 3
): Promise<readonly CaseStudyDocument[]> {
  const projects = await getPublishedCaseStudies()
  return projects.slice(0, limit)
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
  const base = `Réalisation HAY2010 : ${project.title} à ${project.location}, ${project.year}. ${project.scope}`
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
