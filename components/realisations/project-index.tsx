import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"

import { ProjectCard } from "@/components/realisations/project-card"
import { RealisationsQualifications } from "@/components/realisations/qualifications-section"
import { Button } from "@/components/ui/button"
import type { EligibleConditionedElement } from "@/lib/content/conditioned"
import type {
  CaseStudyDocument,
  ContactCtaBlock,
  CredentialsBlock,
  DomainDocument,
  MediaRecord,
  PageDocument,
} from "@/lib/content/types"

import { HomeContactCta } from "@/components/home/home-sections"

const SHELL = "mx-auto max-w-page px-gutter"

/**
 * `/realisations` — the project index (portfolio prototype).
 *
 * A short intro, the published grid, domain tabs once at least two domains have
 * published work, and the contact CTA. The institutional credentials sections
 * of the legacy page are not rendered here; their approved statements live on
 * the fiche and on À propos until the owner decides where they belong.
 *
 * Filtering is server-side: the page reads `?domaine=<slug>` and passes the
 * filtered set, so the tabs work without client JavaScript and every tab is a
 * real, indexable URL.
 */
export function ProjectIndex({
  page,
  projects,
  covers,
  domains,
  activeDomain,
  contactCta,
  fallback,
  qualifications,
}: {
  readonly page: PageDocument
  readonly projects: readonly CaseStudyDocument[]
  readonly covers: readonly (MediaRecord | null)[]
  readonly domains: readonly DomainDocument[]
  /** Selected domain slug from `?domaine=`, or `null` for the full set. */
  readonly activeDomain: string | null
  readonly contactCta: ContactCtaBlock | null
  readonly fallback: CredentialsBlock | null
  /**
   * The route's selection of the conditioned elements eligible on this page:
   * the portfolio renders the same section as the institutional page, so the
   * honest position cannot disappear from the prototype.
   */
  readonly qualifications: readonly EligibleConditionedElement[]
}) {
  const projectDomains = [
    ...new Set(projects.flatMap((project) => project.domains ?? [])),
  ]
  const tabs = domains.filter((domain) =>
    projectDomains.includes(domain.slug)
  )
  const showTabs = tabs.length >= 2 && projects.length > 0

  return (
    <>
      <section aria-labelledby="realisations-titre" className="bg-surface">
        <div className={`${SHELL} py-section`}>
          <p className="text-label text-copper uppercase">Réalisations</p>
          <h1
            id="realisations-titre"
            className="mbs-4 max-w-[16ch] text-display text-balance text-ink"
          >
            {page.title ?? "Nos réalisations"}
          </h1>
          <p className="mbs-6 max-w-[52ch] text-lead text-body">
            Une sélection de chantiers réalisés pour des collectivités et des
            entreprises.
          </p>
        </div>
      </section>

      <section aria-labelledby="realisations-liste" className="bg-background">
        <div className={`${SHELL} py-section`}>
          <h2 id="realisations-liste" className="sr-only">
            Toutes les réalisations
          </h2>

          {showTabs ? (
            <nav aria-label="Filtrer par domaine" className="mbe-10">
              <ul className="flex flex-wrap gap-2">
                <li>
                  <Link
                    href="/realisations"
                    aria-current={activeDomain === null ? "page" : undefined}
                    className="inline-flex min-h-11 items-center rounded-full border border-line px-5 text-sm font-medium text-ink transition-colors duration-150 ease-out hover:border-ink aria-[current=page]:border-ink aria-[current=page]:bg-ink aria-[current=page]:text-surface"
                  >
                    Tous
                  </Link>
                </li>
                {tabs.map((domain) => (
                  <li key={domain.slug}>
                    <Link
                      href={`/realisations?domaine=${domain.slug}`}
                      aria-current={
                        activeDomain === domain.slug ? "page" : undefined
                      }
                      className="inline-flex min-h-11 items-center rounded-full border border-line px-5 text-sm font-medium text-ink transition-colors duration-150 ease-out hover:border-ink aria-[current=page]:border-ink aria-[current=page]:bg-ink aria-[current=page]:text-surface"
                    >
                      {domain.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}

          {projects.length > 0 ? (
            <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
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
            <div className="grid gap-8 md:grid-cols-12">
              <p className="max-w-[18ch] text-title text-balance text-ink md:col-span-4">
                {fallback?.statement ?? "Références sur demande."}
              </p>
              <div className="md:col-span-7 md:col-start-6">
                {fallback?.body ? (
                  <p className="max-w-[52ch] text-copy text-body">
                    {fallback.body}
                  </p>
                ) : null}
                <Button
                  render={<Link href="/contact" />}
                  nativeButton={false}
                  variant="default"
                  className="mbs-8"
                >
                  Nous contacter
                  <HugeiconsIcon
                    icon={ArrowRight02Icon}
                    strokeWidth={1.4}
                    data-icon="inline-end"
                  />
                </Button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Fixed Trame position: after the project list, before the closing
          band. The institutional page renders the same component. */}
      <RealisationsQualifications claims={qualifications} />

      {contactCta ? <HomeContactCta block={contactCta} /> : null}
    </>
  )
}
