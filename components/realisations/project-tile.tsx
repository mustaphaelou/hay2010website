import { Tile } from "@/components/site/tile"
import type { CaseStudyDocument, MediaRecord } from "@/lib/content/types"
import { getProjectPath, isOngoingCaseStudy } from "@/lib/site/projects"

/**
 * One published case study as a `tile_grid` tile (#156/#158/#162).
 *
 * The shared `Tile` owns the whole-tile link, the 3:2 field, the navy
 * typographic fallback and the arrow; this module only maps the record's
 * approved facts (Domaine d'activité, maître d'ouvrage when it is publishable,
 * year) and its cleared cover. It replaces the retired `ProjectCard`.
 *
 * An ongoing Chantier en cours carries the visible status word « En cours » in
 * its meta line and the CTA « Voir le chantier » — never « Réalisation ».
 */
export function ProjectTile({
  project,
  cover = null,
  domainTitles,
  priority = false,
}: {
  readonly project: CaseStudyDocument
  readonly cover?: MediaRecord | null
  /** Domain slug → full Domaine title, from the published set only. */
  readonly domainTitles: ReadonlyMap<string, string>
  readonly priority?: boolean
}) {
  const labels = (project.domains ?? [])
    .map((slug) => domainTitles.get(slug))
    .filter((title): title is string => Boolean(title))
  const ongoing = isOngoingCaseStudy(project)
  const facts = [labels[0], project.clientName, String(project.year)]
    .filter(Boolean)
    .join(" · ")
  const meta = ongoing ? (
    <>
      <span data-slot="tile-status">En cours</span>
      {facts ? ` · ${facts}` : null}
    </>
  ) : (
    facts
  )

  return (
    <Tile
      href={getProjectPath(project.slug)}
      title={project.title}
      meta={meta}
      ctaLabel={ongoing ? "Voir le chantier" : "Voir la réalisation"}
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
          <span className="text-title-sm text-surface/90">{project.year}</span>
        </>
      }
      priority={priority}
    />
  )
}
