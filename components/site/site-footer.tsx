import Link from "next/link"
import type { ReactNode } from "react"

import { SiteLogo } from "@/components/site/site-logo"
import { COMPANY, CONTACT_MAILTO } from "@/lib/site/company"
import {
  getPublishedNavigation,
  getPublishedUtilities,
} from "@/lib/site/rubriques"
import { cn } from "@/lib/utils"

/**
 * Ink footer (brand direction §2.4): four-column grid, paper-chip badge, the
 * registered address and the public mailbox from the facts register, legal
 * line at the bottom. No phone, recruitment mailbox, newsletter or social
 * icons while those facts stay gated (facts register §2.3).
 *
 * Links come from the same published set as the header, so a closed gate
 * disappears here too. Carrières and the legal pages appear automatically once
 * #27/#28 publish them in the fixture corpus; until then the utility column is
 * omitted rather than rendered empty.
 *
 * Every list is a flex column whose rhythm comes from the links themselves, not
 * from a stack of `space-y-*` margins: the links carry the vertical padding
 * that gives them a 32 px tap target (#59), and the list start offset absorbs
 * the first link's padding so the visible text positions are unchanged.
 */
const LABEL = "text-label text-surface/50 uppercase"

/** One footer link list: a rule label and the published entries. */
function FooterList({
  label,
  children,
}: {
  readonly label: string
  readonly children: ReactNode
}) {
  return (
    <div>
      <p className={LABEL}>{label}</p>
      <ul className="mbs-3.5 flex flex-col">{children}</ul>
    </div>
  )
}

export async function SiteFooter() {
  const navigation = await getPublishedNavigation()
  const utilities = await getPublishedUtilities()
  const hasUtilities = utilities.length > 0

  return (
    <footer className="bg-ink text-surface">
      <div className="mx-auto grid max-w-page gap-10 px-gutter py-16 sm:grid-cols-2 lg:grid-cols-4 lg:py-20">
        <div
          className={cn(
            "sm:col-span-2",
            hasUtilities ? "lg:col-span-1" : "lg:col-span-2"
          )}
        >
          <SiteLogo chip />
          <p className="mbs-6 max-w-[32ch] text-sm leading-relaxed text-surface/70">
            {COMPANY.experienceLine}
          </p>
        </div>

        <FooterList label="Rubriques">
          {navigation.map((item) => (
            <li key={item.key}>
              <Link
                href={item.href}
                className="flex items-center py-1.5 text-sm font-medium text-surface/80 transition-[color,opacity] duration-150 ease-out hover:text-surface active:text-surface active:opacity-70"
              >
                {item.label}
              </Link>
            </li>
          ))}
        </FooterList>

        {hasUtilities ? (
          <FooterList label="Informations">
            {utilities.map((item) => (
              <li key={item.key}>
                <Link
                  href={item.href}
                  className="flex items-center py-1.5 text-sm font-medium text-surface/80 transition-[color,opacity] duration-150 ease-out hover:text-surface active:text-surface active:opacity-70"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </FooterList>
        ) : null}

        <div className="flex flex-col gap-8">
          <div>
            <p className={LABEL}>Siège social</p>
            <p className="mbs-5 max-w-[28ch] text-sm leading-relaxed text-surface/80">
              {COMPANY.registeredAddress}
            </p>
          </div>
          <div>
            <p className={LABEL}>Contact</p>
            <a
              href={CONTACT_MAILTO}
              className="mbs-2 -mbe-3 flex min-h-11 items-center text-sm font-medium text-surface underline decoration-surface/30 underline-offset-4 transition-[color,text-decoration-color,opacity] duration-150 ease-out hover:decoration-surface active:opacity-70"
            >
              {COMPANY.email}
            </a>
          </div>
        </div>
      </div>

      <div className="border-bs border-surface/15">
        <div className="mx-auto max-w-page px-gutter py-6">
          <p className="text-xs text-surface/50">{COMPANY.legalLine}</p>
        </div>
      </div>
    </footer>
  )
}
