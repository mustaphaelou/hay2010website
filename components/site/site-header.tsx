import { SiteNavigation } from "@/components/site/site-navigation"
import { CONTACT_MAILTO, COMPANY } from "@/lib/site/company"
import {
  getPublishedNavigation,
  getPublishedUtilities,
} from "@/lib/site/rubriques"

/**
 * Site header — the same navbar on every page: 44 px badge linking home, the
 * flat published rubriques centred on desktop, a quiet desktop utility mail
 * icon linking `/contact` (no permanent CTA) and, while the bar is narrower
 * than 64 rem, the full-screen drawer trigger.
 *
 * The bar is the same on every route, the full-screen ink hero of `/`
 * included: sticky, edge to edge, 3.5 rem (56 px) tall via `--header-height`,
 * solid --color-surface with the full-colour badge; no route gets a separate
 * overlay or glass variant (ADR-0009 §3, trame §3).
 *
 * The item list is derived on the server from the rubrique registry through the
 * content seam, so a closed gate disappears from the row, the utility icon,
 * the drawer and the footer at once. `SiteNavigation` renders the `<header>`
 * element directly so `<header>` stays a direct child of `<body>` (preserving
 * the implicit ARIA `banner` landmark role).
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
