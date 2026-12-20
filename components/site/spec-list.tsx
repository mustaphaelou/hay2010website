import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * A label/value definition list (the `specs` Bloc, ADR-0009 §4).
 *
 * The list renders approved facts only — no counter, no invented figure, no
 * decorative metric table. Labels are sentence case (Tesla-like), not tracked
 * uppercase eyebrows.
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
    rule: "border-line-strong",
    label: "text-subtle",
    value: "text-ink",
  },
  ink: {
    rule: "border-surface/20",
    label: "text-surface/65",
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
        items.length === 4
          ? "grid gap-x-8 gap-y-6 sm:grid-cols-2"
          : "grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3",
        className
      )}
    >
      {items.map((item, index) => (
        <div
          key={`${item.label}-${index}`}
          data-slot="spec-item"
          className={cn("border-bs pbs-3.5", colors.rule)}
        >
          <dt className={cn("text-meta", colors.label)}>{item.label}</dt>
          <dd className={cn("mbs-1.5 text-copy font-medium tabular-nums", colors.value)}>
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}
