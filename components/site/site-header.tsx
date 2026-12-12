import { SiteNavigation } from "@/components/site/site-navigation"
import { CONTACT_MAILTO, COMPANY } from "@/lib/site/company"
import {
  getPublishedNavigation,
  getPublishedUtilities,
} from "@/lib/site/rubriques"

/**
 * Site header — the same navbar on every page: 52 px badge linking home, the
 * rubrique pill navigation centered on desktop, the « Nous contacter » CTA and,
 * while the bar is narrower than 64 rem, the full-screen drawer trigger.
 *
 * The only thing that changes between routes is the surface it sits on: over
 * the full-screen navy hero of `/` the bar is an absolute overlay with the
 * white stencil badge and a frosted-glass pill; elsewhere it is a sticky
 * solid-white bar (76 px) with the full-colour badge and a navy pill.
 *
 * The item list is derived on the server from the rubrique registry through the
 * content seam, so a closed gate disappears from the row, the CTA, the drawer
 * and the footer at once. `SiteNavigation` renders the `<header>` element
 * directly so `<header>` stays a direct child of `<body>` (preserving the
 * implicit ARIA `banner` landmark role).
 */
export async function SiteHeader() {
  const navigation = await getPublishedNavigation()
  const utilities = await getPublishedUtilities()

  return (
    <SiteNavigation
      items={navigation}
      utilities={utilities}
      contactEmail={COMPANY.email}
      contactMailto={CONTACT_MAILTO}
      base={COMPANY.base}
    />
  )
}
