import Link from "next/link"
import type { ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/**
 * Image-led feature card.
 *
 * The visual fills the whole card and the copy sits on a legibility scrim, so
 * a card reads as one composed surface rather than a picture above a panel.
 * The title and one short line stay in the content source; the two actions are
 * real links with the shared Button behaviour (44 px targets, visible focus,
 * motion-safe press feedback). The first action is the solid primary, the
 * second the light secondary. There is no border, shadow, lift or whole-card
 * overlay link competing with the buttons.
 */
export interface FeatureCardAction {
  readonly label: string
  readonly href: string
  /** Visual weight. Defaults to the solid primary action. */
  readonly emphasis?: "primary" | "secondary"
  /** Context for repeated labels, e.g. « Découvrir le domaine : Éclairage public ». */
  readonly ariaLabel?: string
}

export interface FeatureCardProps {
  /** Small quiet line at the top of the card, e.g. « Domaine d’activité · 01 ». */
  readonly eyebrow?: string
  readonly title: string
  /** One short supporting sentence. Omitted when the content source has none. */
  readonly description?: string
  /** Decorative illustration or a rights-cleared fill image. */
  readonly visual: ReactNode
  readonly actions?: readonly FeatureCardAction[]
  /** Heading level matching the surrounding outline. */
  readonly headingLevel?: 2 | 3
  readonly className?: string
}

export function FeatureCard({
  eyebrow,
  title,
  description,
  visual,
  actions = [],
  headingLevel = 3,
  className,
}: FeatureCardProps) {
  const Heading = headingLevel === 2 ? "h2" : "h3"
  const shownActions = actions.slice(0, 2)

  return (
    <article data-slot="feature-card" className={cn("feature-card", className)}>
      <div data-slot="feature-card-media" className="feature-card__media">
        {visual}
      </div>
      <div
        data-slot="feature-card-scrim"
        aria-hidden="true"
        className="feature-card__scrim"
      />
      <div data-slot="feature-card-content" className="feature-card__content">
        {eyebrow ? (
          <p
            data-slot="feature-card-eyebrow"
            className="feature-card__eyebrow text-label"
          >
            {eyebrow}
          </p>
        ) : null}

        <div data-slot="feature-card-copy" className="feature-card__copy">
          <Heading
            data-slot="feature-card-title"
            className="feature-card__title text-title"
          >
            {title}
          </Heading>

          {description ? (
            <p
              data-slot="feature-card-description"
              className="mbs-2.5 max-w-[44ch] text-copy text-surface/85 md:mbs-3 md:text-lead"
            >
              {description}
            </p>
          ) : null}

          {shownActions.length > 0 ? (
            <div
              data-slot="feature-card-actions"
              className="feature-card__actions"
            >
              {shownActions.map((action) => {
                const isPath = action.href.startsWith("/")
                const emphasis =
                  action.emphasis === "secondary" ? "secondary" : "primary"
                const shared = {
                  nativeButton: false,
                  variant: emphasis,
                  tone: "inverse",
                  "aria-label": action.ariaLabel,
                } as const

                return isPath ? (
                  <Button
                    key={`${action.href}-${action.label}`}
                    render={<Link href={action.href} />}
                    {...shared}
                    className="w-full text-center whitespace-normal [overflow-wrap:anywhere] md:w-auto md:min-w-48 lg:min-w-[12.5rem]"
                  >
                    {action.label}
                  </Button>
                ) : (
                  <Button
                    key={`${action.href}-${action.label}`}
                    render={<a href={action.href} />}
                    {...shared}
                    className="w-full text-center whitespace-normal [overflow-wrap:anywhere] md:w-auto md:min-w-48 lg:min-w-[12.5rem]"
                  >
                    {action.label}
                  </Button>
                )
              })}
            </div>
          ) : null}
        </div>
      </div>
    </article>
  )
}
