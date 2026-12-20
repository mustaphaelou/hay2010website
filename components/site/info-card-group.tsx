import { cn } from "@/lib/utils"

/**
 * The information-card group (ADR-0009 §4, keeping the `info_card_group`
 * Bloc). Tesla's filled info card, adapted to HAY2010: a light grey 4 px
 * surface, 24 px padding, a short heading and one short sentence. No border,
 * no shadow. On a near-black band the cards switch to a quiet translucent
 * surface so the dark proof band keeps its hierarchy.
 */
export interface InfoCard {
  readonly title: string
  readonly body?: string
}

export type InfoCardTone = "light" | "ink"

const TONE: Record<
  InfoCardTone,
  { readonly card: string; readonly title: string; readonly body: string }
> = {
  light: {
    card: "bg-paper",
    title: "text-ink",
    body: "text-body",
  },
  ink: {
    card: "border border-surface/12 bg-surface/[0.06]",
    title: "text-surface",
    body: "text-surface/75",
  },
}

export function InfoCardGroup({
  items,
  tone = "light",
  className,
}: {
  readonly items: readonly InfoCard[]
  readonly tone?: InfoCardTone
  readonly className?: string
}) {
  const colors = TONE[tone]
  const columns =
    items.length >= 4
      ? "sm:grid-cols-2 lg:grid-cols-4"
      : "sm:grid-cols-2 lg:grid-cols-3"

  return (
    <ul
      data-slot="info-card-group"
      data-tone={tone}
      className={cn("grid grid-cols-1 gap-6", columns, className)}
    >
      {items.map((item) => (
        <li
          key={item.title}
          data-slot="info-card"
          className={cn(
            "flex flex-col rounded-[var(--radius-control)] p-6 sm:p-7",
            colors.card
          )}
        >
          <h3 className={cn("text-heading", colors.title)}>{item.title}</h3>
          {item.body ? (
            <p className={cn("mbs-2.5 max-w-[42ch] text-copy", colors.body)}>
              {item.body}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  )
}
