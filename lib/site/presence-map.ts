import { getContentSource } from "@/lib/content"
import { mediaRightsCleared } from "@/lib/content/media-rights"
import { getPublicationReader } from "@/lib/content/publication-reading"
import type {
  CaseStudyDocument,
  CaseStudyImage,
  DomainDocument,
  MediaId,
  MediaRecord,
} from "@/lib/content/types"
import {
  isGeometryMatchingType,
  validateMapGeometry,
} from "@/lib/map/geometry"
import {
  buildDirectionsUrl,
  OPENSTREETMAP_COPYRIGHT_URL,
  type HeadquartersLocation,
  type MapCoordinates,
  type PresenceMapLocation,
  type PresenceMapPhoto,
} from "@/lib/map/types"
import { COMPANY, HQ_COORDINATES } from "@/lib/site/company"
import { getPublishedDomains } from "@/lib/site/domaines"
import {
  getProjectPath,
  getPublishedCaseStudies,
  isOngoingCaseStudy,
} from "@/lib/site/projects"

export {
  buildDirectionsUrl,
  OPENSTREETMAP_COPYRIGHT_URL,
  type HeadquartersLocation,
  type MapCoordinates,
  type PresenceMapLocation,
  type PresenceMapPhoto,
}

const DEFAULT_PHOTO_WIDTH = 1600
const DEFAULT_PHOTO_HEIGHT = 1067
const DEFAULT_DOMAIN_FALLBACK_SLUG = "projet"

/**
 * Code-owned Rabat Siège social location fed to the Carte de présence on
 * Accueil and Contact. Future CMS tickets (#230) may pass an Administrateur
 * override through the same seam.
 */
export function getHeadquartersLocation(
  override: MapCoordinates | null = null
): HeadquartersLocation {
  const coordinates = override ?? HQ_COORDINATES
  return {
    id: "siege-social",
    kind: "headquarters",
    title: "Siège social — HAY2010",
    shortLabel: "Siège social à Rabat",
    address: COMPANY.registeredAddress,
    email: COMPANY.email,
    coordinates: { lng: coordinates.lng, lat: coordinates.lat },
    directionsUrl: buildDirectionsUrl(coordinates),
  }
}

/**
 * Resolve the Rabat Siège social marker from the published `contact` page
 * document's optional `hqCoordinates` override, falling back to the
 * code-seeded Hay Er-Riad coordinates when unset or unpublished.
 */
export async function getHeadquartersLocationFromContact(): Promise<HeadquartersLocation> {
  const outcome = await getPublicationReader().read({
    family: "rubrique",
    key: "contact",
  })
  const override =
    outcome.status === "public"
      ? (outcome.document.hqCoordinates ?? null)
      : null
  return getHeadquartersLocation(override)
}

function toClearedPhoto(
  image: CaseStudyImage,
  mediaById: ReadonlyMap<MediaId, MediaRecord | null>
): PresenceMapPhoto | null {
  const media = mediaById.get(image.mediaId) ?? null
  if (!media || !mediaRightsCleared(media.rights)) return null
  const src = media.src?.trim()
  if (!src) return null
  const caption = image.caption?.trim() || media.caption?.trim() || undefined
  return {
    id: media.id,
    src,
    alt: image.alt.trim() || media.alt,
    ...(caption ? { caption } : {}),
    ...(media.credit ? { credit: media.credit } : {}),
    width: media.width ?? DEFAULT_PHOTO_WIDTH,
    height: media.height ?? DEFAULT_PHOTO_HEIGHT,
  }
}

function collectClearedPhotos(
  images: readonly CaseStudyImage[] | undefined,
  mediaById: ReadonlyMap<MediaId, MediaRecord | null>
): readonly PresenceMapPhoto[] {
  if (!images || images.length === 0) return []
  const seen = new Set<string>()
  const cleared: PresenceMapPhoto[] = []
  for (const image of images) {
    const photo = toClearedPhoto(image, mediaById)
    if (!photo || seen.has(photo.id)) continue
    seen.add(photo.id)
    cleared.push(photo)
  }
  return cleared
}

/**
 * Pure projection turning published case studies into map-ready
 * `PresenceMapLocation[]` records.
 *
 * Guarantees enforced here regardless of caller or provider:
 * - Chantiers en cours (`status === "ongoing"`) are strictly excluded;
 * - un-opted-in Réalisations (`!showOnMap`) are strictly excluded;
 * - every geometry is validated against `Point` / `LineString` /
 *   `MultiLineString` and matched to its trace `type`;
 * - every photograph (street-specific, cover, gallery) passes through the
 *   single `mediaRightsCleared` predicate;
 * - street-specific cleared photos take priority, falling back to the
 *   Réalisation's cleared cover + gallery, then `[]` (DomainVisual fallback).
 */
export async function buildPresenceMapLocations(
  projects: readonly CaseStudyDocument[],
  domains: readonly DomainDocument[],
  getMedia: (id: MediaId) => Promise<MediaRecord | null>
): Promise<readonly PresenceMapLocation[]> {
  const eligibleProjects = projects.filter(
    (project) =>
      !isOngoingCaseStudy(project) &&
      project.showOnMap === true &&
      Array.isArray(project.mapItems) &&
      project.mapItems.length > 0
  )

  if (eligibleProjects.length === 0) return []

  const domainTitles = new Map(domains.map((domain) => [domain.slug, domain.title]))

  const uniqueMediaIds = new Set<MediaId>()
  for (const project of eligibleProjects) {
    if (project.cover?.mediaId) uniqueMediaIds.add(project.cover.mediaId)
    for (const item of project.gallery ?? []) {
      uniqueMediaIds.add(item.mediaId)
    }
    for (const trace of project.mapItems ?? []) {
      for (const photo of trace.photos ?? []) {
        uniqueMediaIds.add(photo.mediaId)
      }
    }
  }

  const mediaById = new Map<MediaId, MediaRecord | null>()
  await Promise.all(
    [...uniqueMediaIds].map(async (id) => {
      mediaById.set(id, await getMedia(id))
    })
  )

  const locations: PresenceMapLocation[] = []

  for (const project of eligibleProjects) {
    const primaryDomainSlug = project.domains?.[0] ?? DEFAULT_DOMAIN_FALLBACK_SLUG
    const domainLabel =
      (project.domains ?? [])
        .map((slug) => domainTitles.get(slug))
        .find((label): label is string => Boolean(label)) ?? project.service

    const projectFallbackImages: CaseStudyImage[] = [
      ...(project.cover ? [project.cover] : []),
      ...(project.gallery ?? []),
    ]
    const fallbackPhotos = collectClearedPhotos(projectFallbackImages, mediaById)

    const items = project.mapItems ?? []
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index]
      const validation = validateMapGeometry(item.geometry)
      if (!validation.valid) continue
      if (!isGeometryMatchingType(validation.geometry, item.type)) continue

      const streetPhotos = collectClearedPhotos(item.photos, mediaById)
      const photos = streetPhotos.length > 0 ? streetPhotos : fallbackPhotos
      const traceId = item.id?.trim() || `trace-${index + 1}`
      const trimmedLabel = item.label?.trim()
      const trimmedClient = project.clientName?.trim()

      locations.push({
        id: `${project.slug}:${traceId}`,
        slug: project.slug,
        href: getProjectPath(project.slug),
        title: project.title,
        ...(trimmedLabel ? { traceLabel: trimmedLabel } : {}),
        domainSlug: primaryDomainSlug,
        domainLabel,
        location: project.location,
        year: project.year,
        ...(trimmedClient ? { clientName: trimmedClient } : {}),
        scope: project.scope,
        type: item.type,
        ...(item.precision ? { precision: item.precision } : {}),
        geometry: validation.geometry,
        centroid: validation.centroid,
        bounds: validation.bounds,
        photos,
      })
    }
  }

  return locations
}

/**
 * Default server reader for the Carte de présence on Accueil and Contact.
 * Reads published case studies, published domains, and cleared media strictly
 * through the existing content seam (no 9th method on `ContentSource`).
 */
export async function getPresenceMapLocations(): Promise<
  readonly PresenceMapLocation[]
> {
  const source = await getContentSource()
  const [projects, domains] = await Promise.all([
    getPublishedCaseStudies(),
    getPublishedDomains(),
  ])
  return buildPresenceMapLocations(projects, domains, (id) =>
    source.getMedia(id)
  )
}
