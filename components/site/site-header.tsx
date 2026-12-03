import { SiteNavigation } from "@/components/site/site-navigation"
import { CONTACT_MAILTO, COMPANY } from "@/lib/site/company"
import {
  getPublishedNavigation,
  getPublishedUtilities,
} from "@/lib/site/rubriques"

/**
 * Site header:
 * - On `/`: absolute overlay over the full-screen navy hero (tea-sarl layout):
 *   white stencil badge on the left, frosted-glass pill navigation centered on
 *   desktop, contact pill + glass drawer trigger on the right.
 * - On every other route: sticky solid-white bar, 76 px high, 52 px full-colour
 *   badge linking home, horizontal rubrique row from 1024 px, full-screen
 *   drawer below.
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
