import Link from "next/link"

import { cn } from "@/lib/utils"

/**
 * The typographic tab switch (the `tab_switch` Bloc, ADR-0009 §4).
 *
 * Tesla's segmented control: a light-grey container with 4 px padding, 4 px
 * radius, equal full-width items on a phone and a wrapping row above 640 px.
 * Still real server-side `?domaine=` links with `aria-current="page"`; the
 * active segment is a white flat field, never an ink underline.
 */
export interface TabSwitchItem {
  readonly href: string
  readonly label: string
  readonly current: boolean
}

export function TabSwitch({
  items,
  label,
  className,
}: {
  readonly items: readonly TabSwitchItem[]
  /** Accessible name of the filter landmark (e.g. « Filtrer par domaine »). */
  readonly label: string
  readonly className?: string
}) {
  return (
    <nav
      aria-label={label}
      data-slot="tab-switch"
      className={cn(
        "mx-auto w-full rounded-[var(--radius-control)] bg-paper p-1 sm:w-fit",
        className
      )}
    >
      <ul className="flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:justify-center">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={item.current ? "page" : undefined}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-[var(--radius-control)] px-4 text-sm font-medium text-body transition-[color,background-color,opacity,scale] duration-150 ease-out [-webkit-tap-highlight-color:transparent] hover:text-ink aria-[current=page]:bg-surface aria-[current=page]:text-ink aria-[current=page]:ring-1 aria-[current=page]:ring-line active:opacity-75 motion-safe:active:scale-[0.98] sm:w-auto"
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
