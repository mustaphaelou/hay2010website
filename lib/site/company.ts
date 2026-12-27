/**
 * Code-owned company identity — only facts cleared by
 * docs/company/facts-register.md §2 belong here.
 *
 * The identity block stays in code: it is never CMS-editable (SEO metadata
 * doc §3.1, legal pages doc). #21's content seam reads content, not identity.
 */
export const COMPANY = {
  brand: "HAY2010",
  legalName: "SOCIETE HAY 2010",
  /** Public general mailbox (facts register §2.3). */
  email: "contact@hay2010.ma",
  /** Registered seat (facts register §2.1) — one string, register wording. */
  registeredAddress: "Local N° 21, Hay El Manzeh, Hay Er-Riad, Rabat — Maroc",
  base: "Rabat — Maroc",
  /** Approved experience line, no founding year (facts register §2.2). */
  experienceLine: "Plus de 10 ans d’expérience",
  /**
   * Direction line, name and title only (facts register §2.1/§5.3). It is a
   * cleared claim, so it is code-owned like the rest of the identity block:
   * never CMS-editable. No photo, quote, biography or dedicated page.
   */
  gerantLine: "Gérant\u00a0: Rahhal Essamlali",
  /** Footer legal line, fixed wording (brand direction §2.4). */
  legalLine: "© 2026 SOCIETE HAY 2010 — Tous droits réservés",
} as const

/**
 * Code-seeded Hay Er-Riad, Rabat Siège social coordinates (owner confirmation
 * 2026-12-27 from `https://maps.app.goo.gl/EnnssPhqnLhjVv747` — `Hay 2010`,
 * ADR-0014). Adjustable by the Administrateur in the back office via the
 * `contact` global override without redeploying (#230/#231).
 */
export const HQ_COORDINATES = {
  lng: -6.8954046,
  lat: 33.9729412,
} as const

export const CONTACT_MAILTO = `mailto:${COMPANY.email}` as const

/**
 * Careers mailbox — approved (facts register §2.3) but published only once the
 * CNDP F-113 authorization covers it. The gate is decided by
 * `lib/content/conditioned.ts`; this constant is the address it publishes, kept
 * here with the other contact channels so the site layer and the `jobs`
 * collection cannot drift.
 */
export const RECRUITMENT_EMAIL = "recrutement@hay2010.ma" as const
