import Link from "next/link"

import { SiteLogo } from "@/components/site/site-logo"
import { COMPANY, CONTACT_MAILTO } from "@/lib/site/company"
import {
  getPublishedNavigation,
  getPublishedUtilities,
} from "@/lib/site/rubriques"

/**
 * Compact meta-row footer — Tesla's legal strip adapted to HAY2010's duties
 * (ADR-0009 §6).
 *
 * The old four-column navy footer disappears. This one is a quiet white band
 * with the badge, the registered address and the public mailbox, then one
 * wrapping row of the published rubriques and utility pages, then a small
 * legal line. It still carries every obligation the old footer did: all
 * published navigation and utility links come from the same seam, the address
 * and mailbox come from the facts register, and no phone, social icon,
 * newsletter or gated address is added.
 */
export async function SiteFooter() {
  const navigation = await getPublishedNavigation()
  const utilities = await getPublishedUtilities()
  const allLinks = [...navigation, ...utilities]

  return (
    <footer className="border-bs border-line bg-surface text-body">
      <div className="mx-auto max-w-page px-gutter py-10">
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div className="flex items-start gap-4">
            <SiteLogo size="sm" />
            <div className="flex flex-col gap-1 text-sm">
              <p className="font-medium text-ink">{COMPANY.brand}</p>
              <address className="max-w-[34ch] not-italic text-subtle">
                {COMPANY.registeredAddress}
              </address>
              <a
                href={CONTACT_MAILTO}
                className="w-fit font-medium text-ink underline decoration-line-strong underline-offset-4 transition-colors duration-150 ease-out hover:decoration-ink active:opacity-70"
              >
                {COMPANY.email}
              </a>
            </div>
          </div>

          <nav
            aria-label="Pied de page"
            className="flex max-w-[36rem] flex-wrap gap-x-6 gap-y-1 text-sm"
          >
            {allLinks.map((item) => (
              <Link
                key={item.key}
                href={item.href}
                className="inline-flex min-h-8 items-center text-subtle transition-colors duration-150 ease-out hover:text-ink active:opacity-70"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="mbs-8 flex flex-col gap-2 border-bs border-line pbs-5 text-xs text-subtle sm:flex-row sm:items-center sm:justify-between">
          <p>{COMPANY.legalLine}</p>
          <p>
            {COMPANY.base} · {COMPANY.experienceLine}
          </p>
        </div>
      </div>
    </footer>
  )
}
