import Link from "next/link"

import { SiteLogo } from "@/components/site/site-logo"
import { SiteNavigation } from "@/components/site/site-navigation"
import { CONTACT_MAILTO, COMPANY } from "@/lib/site/company"
import {
  getPublishedNavigation,
  getPublishedUtilities,
} from "@/lib/site/rubriques"

/**
 * Site header (brand direction §2.4, homepage README §3.2): sticky solid-white
 * bar, 76 px high, 52 px badge linking home, horizontal rubrique row from
 * 1024 px, full-screen drawer below.
 *
 * The item list is derived from the rubrique registry through the content
 * seam, so a closed gate disappears from the row, the drawer and the footer at
 * once. No dropdowns, no separate contact button (spec decision).
 *
 * The height and the page gutters are tokens shared with `globals.css`
 * (`--header-height`, `--spacing-gutter`), so `scroll-padding-block-start` and
 * the sticky offset can never drift from the rendered bar.
 *
 * The badge link presses with a small scale (#59), guarded by `motion-safe`: a
 * transform never changes layout, and `prefers-reduced-motion: reduce` gets the
 * link back without motion.
 */
export async function SiteHeader() {
  const navigation = await getPublishedNavigation()
  const utilities = await getPublishedUtilities()

  return (
    <header className="sticky inset-bs-0 z-40 border-be border-line bg-surface">
      <div className="mx-auto flex h-[var(--header-height)] max-w-page items-center justify-between gap-8 px-gutter">
        <Link
          href="/"
          aria-label="HAY2010 — accueil"
          className="flex shrink-0 items-center transition-[scale] duration-150 ease-out motion-safe:active:scale-[0.97]"
        >
          <SiteLogo priority />
        </Link>

        <div className="flex items-center gap-8">
          <SiteNavigation
            items={navigation}
            utilities={utilities}
            contactEmail={COMPANY.email}
            contactMailto={CONTACT_MAILTO}
            base={COMPANY.base}
          />
        </div>
      </div>
    </header>
  )
}
