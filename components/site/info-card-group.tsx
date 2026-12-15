import { cn } from "@/lib/utils"

/**
 * The information-card group (the `info_card_group` Bloc, #156).
 *
 * Two to four short cards in a hairline group — no fill, radius or shadow.
 * One column below 640 px, two at tablet, three or four at desktop.
 */
export interface InfoCard {
  readonly title: string
  readonly body?: string
}

export type InfoCardTone = "light" | "ink"

const TONE: Record<
  InfoCardTone,
  { readonly rule: string; readonly title: string; readonly body: string }
> = {
  light: {
    rule: "border-line",
    title: "text-ink",
    body: "text-body",
  },
  ink: {
    rule: "border-surface/20",
    title: "text-surface",
    body: "text-surface/70",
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
      className={cn("grid grid-cols-1 gap-x-8 gap-y-8", columns, className)}
    >
      {items.map((item) => (
        <li
          key={item.title}
          data-slot="info-card"
          className={cn("border-bs pbs-4", colors.rule)}
        >
          <h3 className={cn("text-heading", colors.title)}>{item.title}</h3>
          {item.body ? (
            <p className={cn("mbs-2 max-w-[40ch] text-copy", colors.body)}>
              {item.body}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  )
}
