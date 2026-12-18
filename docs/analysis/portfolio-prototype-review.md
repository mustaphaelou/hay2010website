# Portfolio homepage — prototype review

> **Superseded — 2026-12-15.** The portfolio prototype switch, its reader and its renderer are retired by [ADR-0007](../adr/0007-tesla-reference-trame.md), spec #156 and ticket #157. This file stays as a historical record.


**Date:** 2026-12-07 · **Spec:** [`portfolio-homepage-spec.md`](portfolio-homepage-spec.md)
**Switch:** `PORTFOLIO_HOMEPAGE=1` · **Corpus:** `CONTENT_SOURCE=fixture CONTENT_SCENARIO=p1-portfolio`

## What to look at

| Route | Screenshot |
| --- | --- |
| `/` | [`accueil-desktop.jpg`](screens/portfolio/accueil-desktop.jpg) · [`accueil-mobile.jpg`](screens/portfolio/accueil-mobile.jpg) |
| `/realisations` | [`realisations-desktop.jpg`](screens/portfolio/realisations-desktop.jpg) · [`realisations-mobile.jpg`](screens/portfolio/realisations-mobile.jpg) |
| `/realisations/eclairage-public-rabat-sale-2024` | [`fiche-desktop.jpg`](screens/portfolio/fiche-desktop.jpg) · [`fiche-mobile.jpg`](screens/portfolio/fiche-mobile.jpg) |

Run it locally:

```bash
CONTENT_SOURCE=fixture CONTENT_SCENARIO=p1-portfolio PORTFOLIO_HOMEPAGE=1 \
  npx next start -p 3101
```

Without `PORTFOLIO_HOMEPAGE=1` the approved institutional homepage and index render unchanged; the legacy HTTP suite keeps guarding that build.

## What was built

- **Data:** `CaseStudyDocument` gains `domains` and `featured`; the seam gains `listPublishedCaseStudies()` / `getPublishedCaseStudy()`; three sample projects live in `content/fixtures/site.ts`, published only by `p1-portfolio`; the sitemap lists published fiches.
- **Gate:** the old code-owned family flag is gone. `/realisations/{slug}` opens on the first published project (`lib/site/route-gate.ts`, `lib/site/gates.ts`); the fixture gate closes the family while the corpus is empty, and CMS mode resolves the record at render time.
- **Homepage:** `PortfolioHomePage` — hero → client logos → **Réalisations choisies** (three cards, fallback when empty) → domains → **Ce que nous garantissons** (one-line intro, three repères, three engagements) → contact CTA. New: `ProjectCard`, `HomeSelectedProjects`, `HomeCredibility`.
- **Index:** `ProjectIndex` — h1, short intro, server-side `?domaine=` tabs from two domains, grid, contact CTA.
- **Fiche:** `ProjectFiche` — breadcrumb, title block with client/location/year/domains, optional cover, Contexte/Solution/Résultats, optional gallery, contact CTA. Metadata is built by `projectPageSeo()`; the metadata pass never calls `notFound()`, so a missing record renders the server-side branded 404.
- **Prototype switch:** `PORTFOLIO_HOMEPAGE` is read through `lib/runtime-config.ts` (the architecture guard forbids direct environment reads) and exposed as `portfolioHomepage`.

## Verification

- `npm run typecheck` — clean.
- `npm run lint` — clean.
- `npm run build` — production build succeeds; all routes stay request-time (`ƒ`).
- Browser pass (Chromium 159, Playwright): `/`, `/realisations`, `/realisations/{slug}` at 1440 and 390 — one `h1` each, three cards on the homepage and index, **zero axe WCAG 2.0/2.1 A/AA violations**, no console errors, no horizontal overflow (scrollWidth 1425 ≤ 1440, 375 ≤ 390).
- HTTP suite on the flag-off build: **324 passed, 1 skipped**, one architecture failure (direct environment read) found and fixed; the architecture and runtime-config suites now pass 86/86.

## Known limits of the prototype

1. **Synthetic content.** The three projects carry generic client labels ("Maître d’ouvrage public", "Collectivité locale", "Client privé") and no photography — they exist to prove the layout, not to be published. The owner's document replaces them at import.
2. **CMS read is stubbed.** `lib/content/providers/cms.ts` returns `[]` / `null` until the import script and the media mapping ship; the live CMS deployment therefore keeps the approved fallback.
3. **No automated tests for the portfolio variant yet.** The legacy suite guards the flag-off build; the variant was verified in the browser. The implementation phase rewrites the homepage/index tests to the new trame and adds card/fiche assertions.
4. **Admin copy (resolved).** `collections/Projects.ts` and the dashboard no longer describe the family as closed; #170 moved the admin rules to the Publication decision (ADR-0008).
5. **Design note.** The full-height hero pushes the first card below the fold on desktop; if the work should peek above the fold, reduce the hero to ~85 svh or add a scroll cue.

## Implementation phase (after approval)

1. Remove the prototype switch and the legacy homepage/index renderers.
2. Implement the CMS project read (cover/gallery through the media seam) and `scripts/seed-projects.ts` (dry-run, idempotent upsert by slug, `clientPermissionRef`/`internalReference` carried from the owner's document).
3. Rewrite `tests/http/homepage.test.ts`, `tests/http/realisations.test.ts`, the CMS section indices and the parity matrix; add the portfolio assertions.
4. Apply the publish checklist and the live 404 fix from [`frontend-analysis-2026-12-05.md`](frontend-analysis-2026-12-05.md) §P0.
