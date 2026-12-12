/**
 * Réalisations — code-owned qualifications position (ticket #24).
 *
 * The page is credentials-led: it states what HAY2010 can prove and may show
 * (docs/content/realisations-strategy.md §1–§2), never a portfolio the company
 * cannot evidence. The qualification position is code-owned because it is a
 * compliance decision rather than an editorial choice.
 *
 * The approved ONEE agréments wording now lives in the conditioned-element
 * module (`lib/content/conditioned.ts`) with the two certificate requirements
 * and no recorded Preuve: eligibility is derived from recorded evidence
 * (ADR-0002, ADR-0005), never from a flag in this file. While nothing is
 * eligible — the Phase 1 state — the page prints `QUALIFICATIONS_POSITION`
 * instead: an honest statement of what is verifiable today, with no agrément,
 * certification or "entreprise agréée" claim and no placeholder. The section
 * title is code-owned too, so an owner cannot name a gated element in a
 * heading while it is closed.
 *
 * The published-project gate is not in this module: `/realisations/{slug}`
 * opens on the first published project (strategy §7.5, re-baselined
 * 2026-11-28), and each record still carries its client permission,
 * rights-cleared cover and people releases. While no project is published the
 * route family returns 404 and appears in no navigation, footer, sitemap or
 * internal link (content-seam §5).
 */

/**
 * Honest qualification position while no conditioned qualification is eligible.
 *
 * It states the policy (only verifiable qualifications are shown) and the
 * current status (none is published on this page yet), then routes the visitor
 * to the reference request where the up-to-date position is communicated. It
 * deliberately names no authority, no certification and no agrément: the
 * gated wording stays out of every published page until the recorded Preuves
 * make it eligible. Code-owned so an editorial edit cannot turn it into a
 * claim.
 */
export const QUALIFICATIONS_POSITION: readonly string[] = [
  "Nous ne présentons que des qualifications vérifiables\u00a0: rien n’est affiché que l’entreprise ne puisse justifier.",
  "Aucune qualification ne figure sur cette page à ce jour. L’état à jour des qualifications est communiqué sur demande, avec les références.",
]
