import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"

import { Button } from "@/components/ui/button"

/**
 * The Réalisations Trame primitives shared by the institutional page, the
 * portfolio index and the qualifications section.
 *
 * Layout and interaction are the site's, not any one page's: every band shares
 * the one shell (`max-w-page` + `px-gutter` + `py-section`) and the one type
 * scale (`text-*` tokens) set in `globals.css`, and every call to action is the
 * shared `Button` primitive rendered as a semantic link (#64). Nothing here is
 * a hand-rolled pill, and no `<button>` element can reach the `<main>`.
 */

/** Section shell: the 1440 px page, the fluid gutter and the section rhythm. */
export const SHELL = "mx-auto max-w-page px-gutter"

/** The 12-column band body shared by every editorial section. */
export const BAND = `${SHELL} grid gap-10 py-section md:grid-cols-12 md:gap-8`

type CtaVariant = NonNullable<React.ComponentProps<typeof Button>["variant"]>
type CtaTone = NonNullable<React.ComponentProps<typeof Button>["tone"]>

/** The trailing vector arrow of every CTA (§2.6: 1.4 px stroke). */
function CtaArrow() {
  return (
    <HugeiconsIcon
      icon={ArrowRight02Icon}
      strokeWidth={1.4}
      data-icon="inline-end"
    />
  )
}

/**
 * One call to action, always the shared `Button` primitive.
 *
 * `mailto:` and external URLs leave the site, so they stay real anchors; the
 * site's own routes go through the Next router. `nativeButton={false}` keeps
 * the rendered element an `<a>` — the page is anchor-only by contract.
 */
export function CtaLink({
  href,
  children,
  variant = "primary",
  tone = "default",
  className,
}: {
  readonly href: string
  readonly children: React.ReactNode
  readonly variant?: CtaVariant
  readonly tone?: CtaTone
  readonly className?: string
}) {
  const leavesSite = href.startsWith("mailto:") || href.startsWith("http")
  const content = (
    <>
      {children}
      <CtaArrow />
    </>
  )

  if (leavesSite) {
    return (
      <Button
        render={<a href={href} />}
        nativeButton={false}
        variant={variant}
        tone={tone}
        className={className}
      >
        {content}
      </Button>
    )
  }

  return (
    <Button
      render={<Link href={href} />}
      nativeButton={false}
      variant={variant}
      tone={tone}
      className={className}
    >
      {content}
    </Button>
  )
}

/** A decorative section index (`01`…), tabular so the numbers align. */
export function SectionIndex({
  value,
  tone,
}: {
  readonly value: string
  readonly tone: "copper" | "orange"
}) {
  return (
    <p
      aria-hidden="true"
      className={`text-label uppercase tabular-nums ${tone === "orange" ? "text-orange" : "text-copper"}`}
    >
      {value}
    </p>
  )
}
