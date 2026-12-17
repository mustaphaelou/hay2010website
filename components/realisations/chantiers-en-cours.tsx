import { ProjectTile } from "@/components/realisations/project-tile"
import { Band } from "@/components/site/band"
import { SectionBand } from "@/components/site/section-band"
import { TileGrid } from "@/components/site/tile"
import type {
  CaseStudyDocument,
  DomainDocument,
  MediaRecord,
} from "@/lib/content/types"

/** Public band label (#156/#162) — code-owned interface copy. */
export const CHANTIERS_EN_COURS_LABEL = "Chantiers en cours"

/**
 * The conditional « Chantiers en cours » band (#156/#162), shared by the
 * homepage and the `/realisations` index.
 *
 * It composes the existing Blocs — `Band`, `SectionBand`, `TileGrid` and
 * `ProjectTile` — over ongoing records only; it is not a new content-block
 * kind and it creates no route. The caller picks the position (after the
 * completed tiles in homepage state B, after the fallback in state A, above
 * the completed grid on the index) and passes the resolved covers. With no
 * ongoing record the band renders nothing — never an empty grid.
 */
export function ChantiersEnCours({
  id,
  projects,
  covers,
  domains,
  priority = false,
}: {
  /** Unique claim-heading id, referenced by the band's aria-labelledby. */
  readonly id: string
  /** Ongoing Chantiers en cours, newest first (the caller caps the homepage at 2). */
  readonly projects: readonly CaseStudyDocument[]
  /** One resolved cover per ongoing record, in the same order. */
  readonly covers: readonly (MediaRecord | null)[]
  readonly domains: readonly DomainDocument[]
  readonly priority?: boolean
}) {
  if (projects.length === 0) return null
  const domainTitles = new Map(
    domains.map((domain) => [domain.slug, domain.title])
  )

  return (
    <Band tone="surface" labelledBy={id}>
      <SectionBand
        id={id}
        eyebrow="Réalisations"
        claim={CHANTIERS_EN_COURS_LABEL}
      />
      <TileGrid className="mbs-10">
        {projects.map((project, index) => (
          <li key={project.slug} className="flex bg-surface">
            <ProjectTile
              project={project}
              cover={covers[index] ?? null}
              domainTitles={domainTitles}
              priority={priority && index === 0}
            />
          </li>
        ))}
      </TileGrid>
    </Band>
  )
}
