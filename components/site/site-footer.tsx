import Link from "next/link"

import { SiteLogo } from "@/components/site/site-logo"
import { COMPANY, CONTACT_MAILTO } from "@/lib/site/company"
import {
  getPublishedNavigation,
  getPublishedUtilities,
} from "@/lib/site/rubriques"

/**
 * Borderless Tesla-style two-layer footer adapted to HAY2010's duties
 * (ADR-0009 §5).
 *
 * A pure white band with zero borders or internal dividers, using whitespace
 * and 12 px typography alone: a quiet fine-print identity strip (44 px badge,
 * registered address, cleared experience line, un-underlined public mailbox),
 * above a semantic `<nav aria-label="Pied de page">` → `<ul>` starting with
 * the legal line followed by every published rubrique and utility link. Below
 * 37.5 rem (600 px) on its own inline-size container, the link list stacks
 * into a centered vertical column; from 37.5 rem up it sits on a centered
 * horizontal row. No fixed bottom bar, phone, social icon, newsletter or gated
 * address is added.
 */
export async function SiteFooter() {
  const navigation = await getPublishedNavigation()
  const utilities = await getPublishedUtilities()
  const allLinks = [...navigation, ...utilities]

  return (
    <footer className="@container bg-surface text-subtle">
      <div className="mx-auto flex max-w-page flex-col items-center px-gutter pbs-10 pbe-4 text-center text-meta @min-[37.5rem]:pbs-12 @min-[37.5rem]:pbe-5">
        <div className="flex flex-col items-center gap-y-2 @min-[37.5rem]:flex-row @min-[37.5rem]:flex-wrap @min-[37.5rem]:justify-center @min-[37.5rem]:gap-x-5 @min-[37.5rem]:gap-y-0">
          <SiteLogo size="sm" />
          <address className="not-italic text-subtle">
            {COMPANY.registeredAddress.replace(" — ", "\u00A0—\u00A0")}
          </address>
          <p className="text-subtle">{COMPANY.experienceLine}</p>
          <a
            href={CONTACT_MAILTO}
            className="inline-flex min-h-11 items-center rounded-[var(--radius-control)] font-medium text-subtle transition-[color,opacity] duration-150 ease-out hover:text-ink focus-visible:outline-electric active:opacity-70"
          >
            {COMPANY.email}
          </a>
        </div>
      </div>

      <nav
        aria-label="Pied de page"
        className="mx-auto flex w-full max-w-[87rem] justify-center gap-y-0 px-gutter pbs-2 pbe-10 @min-[37.5rem]:pbs-0 @min-[37.5rem]:pbe-8"
      >
        <ul className="m-0 flex list-none flex-col items-center gap-x-3.5 gap-y-0 p-0 text-meta @min-[37.5rem]:flex-row @min-[37.5rem]:flex-wrap @min-[37.5rem]:justify-center">
          <li className="inline-flex min-h-11 items-center text-center font-medium text-subtle">
            {COMPANY.legalLine}
          </li>
          {allLinks.map((item) => (
            <li key={item.key}>
              <Link
                href={item.href}
                className="inline-flex min-h-11 items-center rounded-[var(--radius-control)] text-center font-medium text-subtle transition-[color,opacity] duration-150 ease-out hover:text-ink focus-visible:outline-electric active:opacity-70"
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </footer>
  )
}
