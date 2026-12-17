# Portfolio homepage — specification (prototype)

> **Superseded — 2026-12-15.** The portfolio prototype switch, its reader and its renderer are retired by [ADR-0007](../adr/0007-tesla-reference-trame.md), spec #156 and ticket #157. This file stays as a historical record.


**Status:** prototype for owner approval · **Flag:** `PORTFOLIO_HOMEPAGE=1` · **Date:** 2026-12-07
**Scope:** HAY2010 homepage, `/realisations` index, `/realisations/{slug}` fiches. Prototype runs on fixture content; the CMS read, the project import and the test rewrite land in the implementation phase after approval.

## 1. Decision record

| Decision | Outcome |
| --- | --- |
| Positioning | HAY2010 company portfolio: completed work is the proof, conversion first |
| Homepage order | Hero → client logos (when any) → **Réalisations choisies** → domains → credibility band → contact CTA |
| Hero | Approved positioning H1, navy typographic now; flagship-photo variant ready when a cleared image exists |
| Cards | Three editorial cards, optional 3:2 photo, client/year meta, title, domain tag, arrow; whole card one link |
| Selection | `featured` first, then newest published; fallback "Références sur demande" while none is published |
| Index | `/realisations` becomes the project index: intro, grid, domain tabs from two domains, contact CTA |
| Fiche | `/realisations/{slug}`: cover, named client, location/year, domains, scope, challenge, solution, results, stacked gallery, contact CTA |
| Gate | The family opens on the first published project; no code constant |
| Copy | Drafted here in French for one approval pass |
| Visual system | Unchanged tokens; composition and project media only |
| Tests | Rewritten to the portfolio trame in the implementation phase (the legacy suite still guards the flag-off build) |

## 2. Homepage composition

1. **Hero** — unchanged component: H1 "Éclairage public et électrification à Rabat", positioning subline, CTAs "Nos réalisations" and "Nous contacter". When a cleared project cover exists, the hero may show it behind the veil; no placeholder.
2. **Client logos** — unchanged conditional band; omitted when no mark is published.
3. **Réalisations choisies** — `h2` "Réalisations choisies", three cards, link "Toutes les réalisations" → `/realisations`. With zero published projects the section prints the approved fallback: "Références sur demande." + body + link, no cards.
4. **Nos domaines d’activité** — unchanged domain rows from the published set.
5. **Credibility band** — one ink band, `h2` "Ce que nous garantissons": a one-line company intro with the À propos link, three repères (Expérience, Base, Métier) and the three engagements (Qualité, Sécurité, Délais).
6. **Contact CTA** — unchanged orange band.

## 3. Card anatomy

- Media field 3:2: cleared photo (`next/image`, explicit dimensions) or a typographic navy panel carrying the service label and the year.
- Meta line: client label + year; title (`h3`) linked to the fiche; scope line; arrow.
- The `h3` anchor carries an inset overlay (`::after`) so the whole card is one target; the card shows the focus ring through `:has(a:focus-visible)`.
- Motion: 2 px lift on a fine pointer, disabled under `prefers-reduced-motion`.

## 4. Fiche anatomy

Breadcrumb (Accueil / Réalisations / title) · `h1` · meta (maître d’ouvrage, lieu, année, domaines) · cover when cleared · scope lead · Contexte / Solution / Résultats · Galerie (stacked images with captions) · CTA "Un projet similaire ? Parlons-en." → `/contact` · back link.

## 5. Data model

`CaseStudyDocument` gains `domains?: string[]` (CMS `services` → domaines) and `featured?: boolean` (CMS `featured`). The seam gains `listPublishedCaseStudies()` and `getPublishedCaseStudy(slug)`.

CMS fields used, already present in `collections/Projects.ts`: `title, slug, services, location, year, clientName, clientPermission(+Ref), scope, challenge, solution, results, cover, gallery, peopleRelease, featured, publishedAt`. Anonymous records keep no client name and no fiche.

## 6. Copy (French draft)

- Section: "Réalisations choisies" · link "Toutes les réalisations"
- Fallback: "Références sur demande." / "Nos références sont transmises sur demande, après accord des maîtres d’ouvrage."
- Credibility: "Ce que nous garantissons" · intro "HAY2010 est une entreprise d’électricité et d’éclairage public à Rabat. Nous réalisons des études et des travaux pour les collectivités et les entreprises." · link "À propos"
- Index: h1 from the page document ("Nos réalisations") · intro "Une sélection de chantiers réalisés pour des collectivités et des entreprises." · tabs "Tous" + domain names · empty state as the fallback above.
- Fiche labels: "Maître d’ouvrage", "Lieu", "Année", "Domaines", "Contexte", "Solution", "Résultats", "Galerie", CTA "Un projet similaire ? Parlons-en."

## 7. Prototype mechanics

- `PORTFOLIO_HOMEPAGE=1` switches the homepage and `/realisations` to the portfolio variant; the legacy renderers stay intact so the existing HTTP suite remains meaningful until the trame is approved.
- The fiche route is always wired to the published-project gate; the launch corpus has zero projects, so it still 404s under the default scenario.
- `content/fixtures/scenarios/p1-portfolio.ts` publishes three **sample** projects (clearly marked, no real client names, no photography) to prove cards and fiches. The real document replaces them at import.

## 8. Implementation phase (after approval)

1. Remove the flag; delete the legacy homepage/index renderers.
2. CMS read for projects + media covers/gallery through the seam; import script `scripts/seed-projects.ts`.
3. Rewrite `tests/http/homepage.test.ts` and `tests/http/realisations.test.ts`; add card/fiche assertions; update `tests/cms` indices and the parity matrix.
4. Publish checklist: projects as drafts → review → publish; then the live 404 fix from `docs/analysis/frontend-analysis-2026-12-05.md` §P0.
