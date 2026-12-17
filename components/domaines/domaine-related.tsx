import type { CaseStudyDocument, MediaRecord } from "@/lib/content/types"
import { getProjectPath } from "@/lib/site/projects"

import { Band } from "@/components/site/band"
import { SectionBand } from "@/components/site/section-band"
import { Tile, TileGrid } from "@/components/site/tile"

/** The related band's code-owned claim, within the #156 copy budget. */
export const RELATED_REALISATIONS_CLAIM = "Réalisations dans ce domaine"

/**
 * The related Réalisations band of a Domaine d'activité (#156/#159).
 *
 * Up to three published Réalisations whose `domaines` relation names this
 * Domaine, rendered with the shared `TileGrid`/`Tile` grammar of #157. No
 * match → the whole band is omitted by the caller and by this guard: never an
 * empty grid, never a placeholder. The selection and cover resolution happen
 * in the route through the content seam (`getRelatedCaseStudies`).
 */
export function DomaineRelated({
  projects,
  covers,
}: {
  readonly projects: readonly CaseStudyDocument[]
  /** One resolved cover per project, in the same order (`null` → typographic). */
  readonly covers: readonly (MediaRecord | null)[]
}) {
  if (projects.length === 0) return null

  return (
    <Band tone="surface" labelledBy="domaine-realisations">
      <SectionBand
        id="domaine-realisations"
        eyebrow="Réalisations"
        claim={RELATED_REALISATIONS_CLAIM}
        size="title-sm"
      />
      <TileGrid className="mbs-10">
        {projects.map((project, index) => {
          const cover = covers[index] ?? null
          const meta = [
            project.clientName,
            project.location,
            String(project.year),
          ]
            .filter(Boolean)
            .join(" · ")

          return (
            <li key={project.slug} className="bg-surface">
              <Tile
                href={getProjectPath(project.slug)}
                title={project.title}
                meta={meta}
                description={project.scope}
                cover={
                  cover?.src
                    ? {
                        src: cover.src,
                        srcLarge: cover.srcLarge,
                        alt: cover.alt,
                        width: cover.width,
                        height: cover.height,
                      }
                    : null
                }
                fallback={
                  <>
                    <span className="text-label text-surface/60 uppercase">
                      {project.service}
                    </span>
                    <span className="text-title-sm text-surface/90">
                      {project.year}
                    </span>
                  </>
                }
                ctaLabel="Voir la réalisation"
              />
            </li>
          )
        })}
      </TileGrid>
    </Band>
  )
}
