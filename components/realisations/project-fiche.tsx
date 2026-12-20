import Image from "next/image"
import Link from "next/link"

import { HomeContactCta } from "@/components/home/home-sections"
import { ProjectTile } from "@/components/realisations/project-tile"
import { Band } from "@/components/site/band"
import { SectionBand } from "@/components/site/section-band"
import { SpecList } from "@/components/site/spec-list"
import { TextWithMedia } from "@/components/site/text-with-media"
import { TileGrid } from "@/components/site/tile"
import type {
  CaseStudyDocument,
  ContactCtaBlock,
  DomainDocument,
  MediaRecord,
} from "@/lib/content/types"
import {
  isOngoingCaseStudy,
  selectProjectBodySections,
  type ResolvedCaseStudyGalleryImage,
} from "@/lib/site/projects"

/** Display label and anchor id of each fiche body section (#156). */
const BODY_SECTIONS = {
  challenge: { label: "Contexte", id: "fiche-contexte" },
  solution: { label: "Solution", id: "fiche-solution" },
  results: { label: "Résultats", id: "fiche-resultats" },
} as const

const RELATED_TITLE = "Réalisations dans ce domaine"

/** The fiche has no page document: its closing CTA is the approved fixed copy. */
const FICHE_CONTACT_CTA: ContactCtaBlock = {
  kind: "contact-cta",
  title: "Un projet similaire\u00a0? Parlons-en.",
  body: "Décrivez-nous votre besoin\u00a0: nous répondons sur le périmètre, la méthode et les délais.",
  link: { label: "Nous contacter", href: "/contact" },
}

/**
 * One Réalisation fiche on the Bloc Trame (#156/#158), also serving an
 * ongoing Chantier en cours (#162).
 *
 * The fixed code-owned order: breadcrumb → header band with the meta spec list
 * → the cleared cover (absent without a cleared right) → Contexte / Solution /
 * Résultats as `text_with_media` → the cleared gallery (omitted when empty) →
 * related published fiches of the same Domaine → closing call to action. The
 * fiche never renders an image the media seam did not clear and never shows a
 * placeholder for an absent band.
 *
 * An ongoing record adds `Statut` → « En cours » to the header metadata, labels
 * its start year `Année de démarrage`, and never renders a Résultats body even
 * when the record carries result text. No progress figure or date is invented.
 */
export function ProjectFiche({
  project,
  cover,
  gallery,
  domains,
  related,
  relatedCovers,
}: {
  readonly project: CaseStudyDocument
  /** The rights-cleared cover, or `null` (typographic fiche). */
  readonly cover: MediaRecord | null
  /** Rights-cleared gallery images, with their caption and credit. */
  readonly gallery: readonly ResolvedCaseStudyGalleryImage[]
  /** The published Domaines d'activité, for the metadata labels. */
  readonly domains: readonly DomainDocument[]
  /** Other published fiches of the same Domaine, at most three. */
  readonly related: readonly CaseStudyDocument[]
  /** One resolved cover per related fiche, in the same order. */
  readonly relatedCovers: readonly (MediaRecord | null)[]
}) {
  const domainTitles = new Map(
    domains.map((domain) => [domain.slug, domain.title])
  )
  const projectDomains = (project.domains ?? [])
    .map((slug) => domainTitles.get(slug))
    .filter((title): title is string => Boolean(title))
  const ongoing = isOngoingCaseStudy(project)
  const bodySections = selectProjectBodySections(project).map((section) => ({
    ...section,
    ...BODY_SECTIONS[section.key],
  }))
  const clearedGallery = gallery.filter((image) => Boolean(image.src))

  const metaItems = [
    {
      label: "Maître d’ouvrage",
      value: project.clientName ?? "Communicable sur demande",
    },
    { label: "Lieu", value: project.location },
    {
      label: ongoing ? "Année de démarrage" : "Année",
      value: String(project.year),
    },
    ...(ongoing ? [{ label: "Statut", value: "En cours" }] : []),
    {
      label: "Domaines",
      value: projectDomains.length > 0 ? projectDomains.join(", ") : "Non précisé",
    },
  ]

  return (
    <article>
      <nav
        aria-label="Fil d’Ariane"
        data-slot="breadcrumb"
        className="border-be border-line bg-surface"
      >
        <div className="mx-auto max-w-page px-gutter py-4">
          <ol className="flex flex-wrap items-center gap-2 text-sm text-subtle">
            <li>
              <Link
                href="/"
                className="transition-colors duration-150 ease-out hover:text-ink active:opacity-70"
              >
                Accueil
              </Link>
            </li>
            <li aria-hidden="true" className="text-line-strong">/</li>
            <li>
              <Link
                href="/realisations"
                className="transition-colors duration-150 ease-out hover:text-ink active:opacity-70"
              >
                Réalisations
              </Link>
            </li>
            <li aria-hidden="true" className="text-line-strong">/</li>
            <li aria-current="page" className="font-medium text-ink">
              {project.title}
            </li>
          </ol>
        </div>
      </nav>

      <Band tone="surface" labelledBy="fiche-titre">
        <SectionBand
          id="fiche-titre"
          level={1}
          size="display"
          eyebrow={
            projectDomains[0] ?? (ongoing ? "Chantier en cours" : "Réalisation")
          }
          claim={project.title}
          proof={project.scope}
        />
        <SpecList className="mbs-10" items={metaItems} />
      </Band>

      {cover?.src ? (
        <Band tone="surface">
          <div
            data-slot="fiche-cover"
            className="overflow-clip rounded-[var(--radius-control)]"
          >
            <Image
              src={cover.srcLarge ?? cover.src}
              alt={cover.alt}
              width={cover.width ?? 1600}
              height={cover.height ?? 900}
              sizes="(min-width: 1440px) 90rem, 100vw"
              priority
              unoptimized
              className="w-full object-cover"
            />
          </div>
        </Band>
      ) : null}

      {bodySections.map((section, index) => (
        <TextWithMedia
          key={section.key}
          id={section.id}
          eyebrow={String(index + 1).padStart(2, "0")}
          claim={section.label}
          tone={index % 2 === 0 ? "paper" : "surface"}
          size="title-sm"
        >
          <p>{section.text}</p>
        </TextWithMedia>
      ))}

      {clearedGallery.length > 0 ? (
        <Band tone="surface" labelledBy="fiche-galerie">
          <SectionBand
            id="fiche-galerie"
            size="title-sm"
            eyebrow="Photographies"
            claim="Galerie"
          />
          <ul
            data-slot="gallery"
            className="mbs-10 grid grid-cols-1 gap-8 md:grid-cols-2"
          >
            {clearedGallery.map((image, index) => (
              <li key={`${image.id}-${index}`}>
                <figure className="flex flex-col gap-3">
                  <div className="overflow-clip rounded-[var(--radius-control)]">
                    <Image
                      src={image.src as string}
                      alt={image.alt}
                      width={image.width ?? 1200}
                      height={image.height ?? 800}
                      sizes="(min-width: 768px) 50vw, 100vw"
                      unoptimized
                      className="w-full object-cover"
                    />
                  </div>
                  {image.caption || image.credit ? (
                    <figcaption className="text-meta text-body">
                      {image.caption ? (
                        <span data-slot="gallery-caption">{image.caption}</span>
                      ) : null}
                      {image.caption && image.credit ? " · " : null}
                      {image.credit ? (
                        <span data-slot="gallery-credit">{image.credit}</span>
                      ) : null}
                    </figcaption>
                  ) : null}
                </figure>
              </li>
            ))}
          </ul>
        </Band>
      ) : null}

      {related.length > 0 ? (
        <Band tone="paper" labelledBy="fiche-liees">
          <SectionBand
            id="fiche-liees"
            eyebrow="Réalisations"
            claim={RELATED_TITLE}
          />
          <TileGrid className="mbs-10">
            {related.map((other, index) => (
              <li key={other.slug} className="flex bg-surface">
                <ProjectTile
                  project={other}
                  cover={relatedCovers[index] ?? null}
                  domainTitles={domainTitles}
                />
              </li>
            ))}
          </TileGrid>
        </Band>
      ) : null}

      <HomeContactCta block={FICHE_CONTACT_CTA} />
    </article>
  )
}
