import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"

import { ProjectCard } from "@/components/realisations/project-card"
import { Button } from "@/components/ui/button"
import type {
  CaseStudyDocument,
  CredentialsBlock,
  MediaRecord,
} from "@/lib/content/types"

/** Section shell: the 1440 px page, the fluid gutter and the section rhythm. */
const SHELL = "mx-auto max-w-page px-gutter"

/**
 * Accueil — « Réalisations choisies » (portfolio prototype).
 *
 * With at least one published project the section is the portfolio's proof:
 * three cards, the newest/featured first, and one link to the full index. With
 * none it prints the approved `Références sur demande` fallback instead of an
 * empty grid — the honest state the owner's governance requires.
 */
export function HomeSelectedProjects({
  projects,
  covers,
  fallback,
}: {
  readonly projects: readonly CaseStudyDocument[]
  /** One resolved cover per project, in the same order (null when none). */
  readonly covers: readonly (MediaRecord | null)[]
  readonly fallback: CredentialsBlock | null
}) {
  const hasProjects = projects.length > 0

  return (
    <section aria-labelledby="accueil-realisations" className="bg-background">
      <div className={`${SHELL} py-section`}>
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
          <div>
            <p className="text-label text-copper uppercase">Réalisations</p>
            <h2
              id="accueil-realisations"
              className="mbs-3 max-w-[18ch] text-title text-balance text-ink"
            >
              Réalisations choisies
            </h2>
          </div>

          <Button
            render={<Link href="/realisations" />}
            nativeButton={false}
            variant="secondary"
            className="w-fit"
          >
            Toutes les réalisations
            <HugeiconsIcon
              icon={ArrowRight02Icon}
              strokeWidth={1.4}
              data-icon="inline-end"
            />
          </Button>
        </div>

        {hasProjects ? (
          <ul className="mbs-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {projects.map((project, index) => (
              <li key={project.slug} className="flex">
                <ProjectCard
                  project={project}
                  cover={covers[index] ?? null}
                  priority={index === 0}
                />
              </li>
            ))}
          </ul>
        ) : (
          <div className="mbs-10 grid gap-8 md:grid-cols-12">
            <p className="max-w-[16ch] text-title text-balance text-ink md:col-span-4">
              {fallback?.statement ?? "Références sur demande."}
            </p>
            <div className="md:col-span-7 md:col-start-6">
              {fallback?.body ? (
                <p className="max-w-[52ch] text-copy text-body">
                  {fallback.body}
                </p>
              ) : null}
              {fallback?.link ? (
                <Button
                  render={<Link href={fallback.link.href} />}
                  nativeButton={false}
                  variant="link"
                  className="mbs-8"
                >
                  {fallback.link.label}
                  <HugeiconsIcon
                    icon={ArrowRight02Icon}
                    strokeWidth={1.4}
                    data-icon="inline-end"
                  />
                </Button>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
