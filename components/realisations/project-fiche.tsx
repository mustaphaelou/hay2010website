import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Image from "next/image"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import type { CaseStudyDocument, MediaRecord } from "@/lib/content/types"

const SHELL = "mx-auto max-w-page px-gutter"

/** The three body sections of a fiche, in the decided order. */
const BODY_SECTIONS = [
  ["challenge", "Contexte"],
  ["solution", "Solution"],
  ["results", "Résultats"],
] as const

/**
 * One Réalisation fiche (portfolio prototype).
 *
 * The page is read top-to-bottom: breadcrumb, title block with the approved
 * facts, the cleared cover when one exists, the three body sections, the
 * gallery, then the contact CTA. Media is optional everywhere: without a
 * cleared cover the fiche is typographic, and without a gallery the section is
 * omitted rather than filled with an empty frame.
 */
export function ProjectFiche({
  project,
  cover,
  gallery,
  domainTitles,
}: {
  readonly project: CaseStudyDocument
  readonly cover: MediaRecord | null
  readonly gallery: readonly MediaRecord[]
  /** Domain slug → CDC title, for the tags (only published domains). */
  readonly domainTitles: Readonly<Record<string, string>>
}) {
  const domains = (project.domains ?? [])
    .map((slug) => domainTitles[slug])
    .filter((title): title is string => Boolean(title))
  const body = project.body ?? {}

  return (
    <article>
      <nav aria-label="Fil d’Ariane" className="border-bs border-line bg-surface">
        <div className={`${SHELL} py-4`}>
          <ol className="flex flex-wrap items-center gap-2 text-sm text-body">
            <li>
              <Link href="/" className="hover:text-ink">
                Accueil
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <Link href="/realisations" className="hover:text-ink">
                Réalisations
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="text-ink">
              {project.title}
            </li>
          </ol>
        </div>
      </nav>

      <header className="bg-surface">
        <div
          className={`${SHELL} grid gap-10 py-section md:grid-cols-12 md:gap-8`}
        >
          <div className="md:col-span-7">
            <p className="text-label text-copper uppercase">{project.service}</p>
            <h1 className="mbs-4 max-w-[20ch] text-display text-balance text-ink">
              {project.title}
            </h1>
            <p className="mbs-6 max-w-[52ch] text-lead text-body">
              {project.scope}
            </p>
          </div>

          <dl className="grid content-start gap-6 md:col-span-4 md:col-start-9">
            <div className="border-bs border-line pbs-3">
              <dt className="text-meta text-body uppercase">
                Maître d’ouvrage
              </dt>
              <dd className="mbs-2 text-copy font-medium text-ink">
                {project.clientName ?? "Communicable sur demande"}
              </dd>
            </div>
            <div className="border-bs border-line pbs-3">
              <dt className="text-meta text-body uppercase">Lieu</dt>
              <dd className="mbs-2 text-copy font-medium text-ink">
                {project.location}
              </dd>
            </div>
            <div className="border-bs border-line pbs-3">
              <dt className="text-meta text-body uppercase">Année</dt>
              <dd className="mbs-2 text-copy font-medium text-ink tabular-nums">
                {project.year}
              </dd>
            </div>
            {domains.length > 0 ? (
              <div className="border-bs border-line pbs-3">
                <dt className="text-meta text-body uppercase">Domaines</dt>
                <dd className="mbs-2 text-copy font-medium text-ink">
                  {domains.join(", ")}
                </dd>
              </div>
            ) : null}
          </dl>
        </div>
      </header>

      {cover?.src ? (
        <div className="bg-surface">
          <div className={`${SHELL} pbe-section`}>
            <Image
              src={cover.src}
              alt={cover.alt}
              width={cover.width ?? 1920}
              height={cover.height ?? 1080}
              sizes="(min-width: 1440px) 90rem, 100vw"
              priority
              className="w-full object-cover"
            />
          </div>
        </div>
      ) : null}

      <section aria-labelledby="fiche-recit" className="bg-background">
        <div className={`${SHELL} grid gap-10 py-section md:grid-cols-12`}>
          <h2
            id="fiche-recit"
            className="text-label text-copper uppercase md:col-span-3"
          >
            Le projet
          </h2>
          <div className="flex flex-col gap-10 md:col-span-8 md:col-start-5">
            {BODY_SECTIONS.map(([key, label]) => {
              const text = body[key]
              if (!text) return null
              return (
                <div key={key} className="border-bs border-line pbs-5">
                  <h3 className="text-heading text-ink">{label}</h3>
                  <p className="mbs-3 max-w-[58ch] text-copy text-body">
                    {text}
                  </p>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {gallery.length > 0 ? (
        <section aria-labelledby="fiche-galerie" className="bg-surface">
          <div className={`${SHELL} py-section`}>
            <h2
              id="fiche-galerie"
              className="text-label text-copper uppercase"
            >
              Galerie
            </h2>
            <ul className="mbs-8 grid gap-6 md:grid-cols-2">
              {gallery
                .filter((image) => Boolean(image.src))
                .map((image, index) => (
                <li key={`${image.id}-${index}`}>
                  <Image
                    src={image.src as string}
                    alt={image.alt}
                    width={image.width ?? 1200}
                    height={image.height ?? 800}
                    sizes="(min-width: 768px) 50vw, 100vw"
                    className="w-full object-cover"
                  />
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <section aria-labelledby="fiche-contact" className="bg-orange text-ink">
        <div
          className={`${SHELL} flex flex-col gap-8 py-section md:flex-row md:items-center md:justify-between`}
        >
          <div>
            <h2
              id="fiche-contact"
              className="max-w-[24ch] text-title-sm text-balance"
            >
              Un projet similaire&nbsp;? Parlons-en.
            </h2>
            <p className="mbs-4 max-w-[48ch] text-copy">
              Décrivez-nous votre besoin&nbsp;: nous répondons sur le périmètre,
              la méthode et les délais.
            </p>
          </div>
          <Button
            render={<Link href="/contact" />}
            nativeButton={false}
            variant="primary"
            tone="on-accent"
            className="w-fit"
          >
            Nous contacter
            <HugeiconsIcon
              icon={ArrowRight02Icon}
              strokeWidth={1.4}
              data-icon="inline-end"
            />
          </Button>
        </div>
      </section>

      <div className="bg-surface">
        <div className={`${SHELL} py-10`}>
          <Button
            render={<Link href="/realisations" />}
            nativeButton={false}
            variant="link"
          >
            Toutes les réalisations
            <HugeiconsIcon
              icon={ArrowRight02Icon}
              strokeWidth={1.4}
              data-icon="inline-end"
            />
          </Button>
        </div>
      </div>
    </article>
  )
}
