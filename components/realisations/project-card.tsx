import { ArrowUpRight01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Image from "next/image"
import Link from "next/link"

import type { CaseStudyDocument, MediaRecord } from "@/lib/content/types"
import { getProjectPath } from "@/lib/site/projects"

/**
 * One published Réalisation, as a card (portfolio prototype).
 *
 * Two media states, never a third:
 * - a rights-cleared cover, rendered through `next/image` with explicit
 *   dimensions (zero layout shift);
 * - no cover, in which case the 3:2 field is a typographic navy panel carrying
 *   the service and the year — the site never ships a stock or placeholder
 *   photograph (Registre des faits, ADR-0002).
 *
 * The card is one link: the `h3` anchor carries an inset `::after` overlay, so
 * the whole card is clickable while a screen reader announces one link. The
 * focus ring is drawn on the card through `:has(a:focus-visible)`, and the
 * lift is opt-in motion (disabled under `prefers-reduced-motion`).
 */
export function ProjectCard({
  project,
  cover = null,
  priority = false,
}: {
  readonly project: CaseStudyDocument
  readonly cover?: MediaRecord | null
  readonly priority?: boolean
}) {
  const client = project.clientName ?? "Maître d’ouvrage"

  return (
    <article
      data-slot="project-card"
      className="group/card relative flex w-full flex-col overflow-hidden border border-line bg-surface transition-[transform,border-color] duration-200 ease-out motion-safe:hover:-translate-y-0.5 hover:border-ink/30 has-[a:focus-visible]:outline has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-ink"
    >
      <div className="relative aspect-[3/2] overflow-hidden bg-navy text-surface">
        {cover?.src ? (
          <Image
            src={cover.src}
            alt={cover.alt}
            width={cover.width ?? 1200}
            height={cover.height ?? 800}
            sizes="(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw"
            priority={priority}
            className="size-full object-cover transition-transform duration-500 ease-out motion-safe:group-hover/card:scale-[1.02]"
          />
        ) : (
          <div className="flex size-full flex-col justify-between bg-linear-to-br from-navy to-navy-deep p-5">
            <span className="text-label text-surface/60 uppercase">
              {project.service}
            </span>
            <span className="text-title-sm text-surface/90">
              {project.year}
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <p className="text-meta text-body uppercase">
          {client} · {project.location}
        </p>

        <h3 className="mbs-3 text-heading text-ink">
          <Link
            href={getProjectPath(project.slug)}
            className="after:absolute after:inset-0 after:content-['']"
          >
            {project.title}
          </Link>
        </h3>

        <p className="mbs-2 text-copy text-body">{project.scope}</p>

        <span className="mbs-6 mt-auto inline-flex items-center gap-2 pt-2 text-sm font-medium text-ink">
          Voir la réalisation
          <HugeiconsIcon
            icon={ArrowUpRight01Icon}
            strokeWidth={1.4}
            data-icon="inline-end"
            className="transition-transform duration-150 ease-out motion-safe:group-hover/card:translate-x-0.5"
          />
        </span>
      </div>
    </article>
  )
}
