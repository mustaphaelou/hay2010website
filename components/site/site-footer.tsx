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
      <div className="mx-auto max-w-page px-gutter py-12">
        <div className="flex flex-col items-center gap-8 text-center">
          <div className="flex flex-col items-center gap-3">
            <SiteLogo size="sm" />
            <div className="flex flex-col items-center gap-1 text-sm">
              <p className="font-medium text-ink">{COMPANY.brand}</p>
              <address className="max-w-[48ch] not-italic text-subtle">
                {COMPANY.registeredAddress.replace(" — ", "\u00A0—\u00A0")}
              </address>
              <a
                href={CONTACT_MAILTO}
                className="mbs-1 inline-flex min-h-9 w-fit items-center font-medium text-ink underline decoration-1 decoration-line-strong underline-offset-4 transition-[color,text-decoration-color,opacity] duration-150 ease-out hover:decoration-ink hover:decoration-2 active:opacity-70"
              >
                {COMPANY.email}
              </a>
            </div>
          </div>

          <nav
            aria-label="Pied de page"
            className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1 text-sm"
          >
            {allLinks.map((item) => (
              <Link
                key={item.key}
                href={item.href}
                className="inline-flex min-h-11 items-center font-medium text-subtle transition-[color,opacity] duration-150 ease-out hover:text-ink active:opacity-70 sm:min-h-9"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="mbs-8 flex flex-col items-center gap-2 border-bs border-line pbs-6 text-center text-xs text-subtle sm:flex-row sm:justify-between sm:text-start">
          <p>{COMPANY.legalLine}</p>
          <p>
            {COMPANY.base} · {COMPANY.experienceLine}
          </p>
        </div>
      </div>
    </footer>
  )
}
