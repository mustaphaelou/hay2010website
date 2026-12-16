import Link from "next/link"

import { cn } from "@/lib/utils"

/**
 * The typographic tab switch (the `tab_switch` Bloc, #156).
 *
 * Server-side filter links: real `?domaine=` URLs with `aria-current` on the
 * active tab, not a client control. The active state is an ink underline; the
 * list is a full-width stack below 640 px and a row from `sm` up. Each link is
 * a 44 px target at rest, so long French domain names never require sideways
 * scrolling.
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
      className={cn("border-be border-line", className)}
    >
      <ul className="flex flex-col sm:flex-row sm:flex-wrap">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={item.current ? "page" : undefined}
              className="inline-flex min-h-11 w-full min-w-11 items-center border-be-2 border-transparent px-2 text-sm font-medium text-body hover:text-ink aria-[current=page]:border-ink aria-[current=page]:text-ink sm:w-auto"
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
