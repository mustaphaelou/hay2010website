import Link from "next/link"

import { DomainVisual } from "@/components/site/domain-visual"
import { SectionBand } from "@/components/site/section-band"
import { Button } from "@/components/ui/button"
import type { ContentLink, DomainDocument } from "@/lib/content/types"

/**
 * Domaine d’activité hero — the full-bleed product stage (ADR-0009 §5,
 * amended 2026-12-20).
 *
 * The stage reuses the original, decorative `DomainVisual` scene for this
 * Domaine behind a dark readability gradient, so it invents no photograph and
 * no claim. Copy stays on the shared `SectionBand` grammar at the display
 * scale; the actions come only from links the page already owns: the
 * `contact-cta` block's link and, when a related Réalisations band renders, a
 * jump to it. The band is the hero's only `<section>`; `SectionBand` stays a
 * header group, not a nested section.
 */
const HERO_BUTTON_CLASS = "min-h-12 w-full justify-center sm:w-auto sm:min-w-52"

export function DomaineHero({
  domain,
  contactLink,
  relatedHref,
}: {
  readonly domain: DomainDocument
  readonly contactLink: ContentLink | null
  readonly relatedHref: string | null
}) {
  const action =
    contactLink || relatedHref ? (
      <div className="flex w-full flex-col flex-wrap items-stretch justify-center gap-3 sm:w-auto sm:max-w-full sm:flex-row sm:items-center sm:gap-4">
        {contactLink ? (
          <Button
            render={<Link href={contactLink.href} />}
            nativeButton={false}
            variant="primary"
            tone="hero"
            className={HERO_BUTTON_CLASS}
          >
            {contactLink.label}
          </Button>
        ) : null}
        {relatedHref ? (
          <Button
            render={<a href={relatedHref} />}
            nativeButton={false}
            variant="secondary"
            tone="inverse"
            className={HERO_BUTTON_CLASS}
          >
            Voir les réalisations
          </Button>
        ) : null}
      </div>
    ) : undefined

  return (
    <section
      data-slot="band"
      data-tone="ink"
      aria-labelledby="domaine-titre"
      className="relative overflow-clip bg-ink text-surface"
    >
      <div
        data-slot="domain-hero-stage"
        className="relative grid [min-block-size:var(--spacing-hero)]"
      >
        <div
          aria-hidden="true"
          data-slot="domain-hero-visual"
          className="pointer-events-none absolute inset-0 overflow-clip"
        >
          <DomainVisual slug={domain.slug} />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-linear-to-b from-ink/75 via-ink/35 to-ink/85"
          />
        </div>

        <div
          data-slot="domain-hero-copy"
          className="relative mx-auto flex w-full max-w-page flex-col items-center justify-center px-gutter pbs-12 pbe-16 text-center lg:pbs-16 lg:pbe-20"
        >
          <SectionBand
            id="domaine-titre"
            eyebrow="Domaine d’activité"
            claim={domain.title}
            proof={domain.summary}
            level={1}
            size="display"
            tone="dark"
            className="w-full [&>[data-slot=section-band-action]]:w-full"
            action={action}
          />
        </div>
      </div>
    </section>
  )
}
