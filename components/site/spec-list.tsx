import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * A label/value definition list (the `specs` Bloc, #156).
 *
 * The list renders approved facts only — no counter, no invented figure, no
 * decorative metric table. It is the shared shape for the homepage repères,
 * the fiche metadata and the contact details.
 */
export interface SpecListItem {
  readonly label: string
  readonly value: ReactNode
}

export type SpecListTone = "light" | "ink"

const TONE: Record<
  SpecListTone,
  { readonly rule: string; readonly label: string; readonly value: string }
> = {
  light: {
    rule: "border-line",
    label: "text-body",
    value: "text-ink",
  },
  ink: {
    rule: "border-surface/20",
    label: "text-surface/60",
    value: "text-surface",
  },
}

export function SpecList({
  items,
  tone = "light",
  className,
}: {
  readonly items: readonly SpecListItem[]
  readonly tone?: SpecListTone
  readonly className?: string
}) {
  const colors = TONE[tone]

  return (
    <dl
      data-slot="spec-list"
      data-tone={tone}
      className={cn(
        "grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3",
        className
      )}
    >
      {items.map((item, index) => (
        <div
          key={`${item.label}-${index}`}
          data-slot="spec-item"
          className={cn("border-bs pbs-3", colors.rule)}
        >
          <dt className={cn("text-meta uppercase", colors.label)}>
            {item.label}
          </dt>
          <dd className={cn("mbs-2 text-copy font-medium", colors.value)}>
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}
