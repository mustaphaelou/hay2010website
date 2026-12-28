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

/**
 * Code-owned contact-page notice — the short law 09-08 notice the email route
 * must render even when no form exists.
 *
 * Decisions: docs/legal/analytics-consent-legal-pages.md §4.5 (approved short
 * notice) and docs/forms/contact-careers-forms.md §3.11. It is developer-only:
 * the owner cannot edit it in the CMS (docs/content/content-model.md §3), because
 * it carries legal information and, once issued, the CNDP receipt. The approved
 * wording lives here rather than in the content corpus for the same reason the
 * legal identity does — a typo in it is a legal risk, not an editorial choice.
 *
 * The CNDP sentence renders only when a real receipt reference exists
 * (`CONTACT_CNDP_REFERENCE`). At P1 no filing exists, so the sentence is absent:
 * no blank « n° … », no « en cours », no invented declaration.
 */
export const CONTACT_NOTICE = {
  title: "Données personnelles",
  /** Approved short notice, minus the conditional CNDP sentence. */
  processing:
    "Vos données sont traitées par SOCIETE HAY 2010 pour répondre à votre demande. Elles sont destinées aux services concernés et à nos prestataires techniques, et conservées 12 mois après le dernier échange. Vous pouvez exercer vos droits à donnees@hay2010.ma.",
  /**
   * What the site itself does not collect. True of the P1 build and stated
   * plainly so the page is honest about the email-only route: the mail client
   * sends the message, the site stores nothing and measures nothing.
   */
  noCollection:
    "Le site ne comporte ni formulaire de contact, ni base de données des messages, ni mesure d’audience\u00a0: aucun message n’y est stocké et aucun cookie de suivi n’est déposé.",
} as const

/**
 * CNDP receipt for the contact/quote processing (F-211, see #14).
 *
 * `null` until the declaration is filed and a real receipt exists. The notice
 * renders the declaration sentence only when both fields are filled, so the
 * page can never publish a blank reference. Flipping this constant is the whole
 * change when the receipt lands — no layout or content edit.
 */
export const CONTACT_CNDP_REFERENCE: { number: string; date: string } | null = null
