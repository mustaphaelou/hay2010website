# Card system rollout — browser audit record

**Date:** 2026-12-23
**Status:** record — historical release evidence for [ADR-0012](../../adr/0012-image-led-card-system.md); superseded as the release requirement on 2026-12-23 by the required browser gate ([ADR-0013](../../adr/0013-required-card-browser-gate.md))
**Scope:** production build served by `next start`; local Chrome 159 through `playwright-core`; axe-core 4.14.

The rollout replaces the flat tile grids and text-only info cards on every public card surface with one `FeatureCard` + native `CardCarousel` pair. See the [decision record](../../adr/0012-image-led-card-system.md), the [trame specification](../../spec/tesla-like-trame.md) and the [rollout review board](./rollout/overview.png).

## Results

| Pass | Fixture scenario | Routes | Checks | axe |
|---|---|---|---:|---:|
| Main surfaces | `p1-chantiers-mixte` | `/`, `/domaines-activite`, `/realisations`, `/domaines-activite/eclairage-public`, `/realisations/eclairage-public-rabat-sale-2024` | **44/44**, 0 findings | 0 violations on 10 page audits (desktop + mobile) |
| Related cards | `p1-realisations-same-domaine` | `/domaines-activite/eclairage-public`, `/realisations/eclairage-public-rabat-sale-2024` | **18/18**, 0 findings (one single-card rail correctly skipped touch swipe) | 0 violations |
| Five domains / missing summaries | `p3` | `/`, `/domaines-activite` | **19/19**, 0 findings | 0 violations |

> The related-card pass's touch-swipe check is skipped on the fiche because its related band has one card: a single-card carousel renders no arrows, dots or draggable rail by design.

The complete HTTP suite (non-CMS) was also green across **all 12 fixture scenarios** on the same production build: each scenario passed its full suite (769–804 passing tests, with only scenario-inapplicable tests skipped). The gate and scenario definitions live in `docs/build/verification.md`; `rollout-audit.json` records this browser pass's metadata.

## What the browser audit exercises

- **Card anatomy at 1440 px, 390 px and in a 320/360/390/768/1024/1280/1440 width sweep:** every `FeatureCard` has a title, artwork or cleared image filling the card, copy and actions inside the rounded `--radius-card` frame, 44 px minimum actions, zero border, zero shadow, and no page-level horizontal overflow.
- **Desktop carousel behaviour on every multi-card rail:** next arrow, previous arrow, each dot, disabled next arrow at the last slide, focusable native track, `Home`, `End`, and `ArrowLeft`. Arrow labels carry the carousel name; the region label differs from its outer section so axe `landmark-unique` passes.
- **Mobile touch:** a real CDP touch gesture moves the first multi-card rail from slide 1 to slide 2; arrows are hidden below 768 px; dots stay 32 × 44 px targets and navigate.
- **Motion:** reduced-motion context gives `scroll-behavior: auto`, instant arrow navigation and `transform: none` on hover, with a zero-duration artwork transition.
- **Accessibility:** full-page axe scan at desktop and mobile sizes on every audited route; no violations. Focusable tracks, named controls, heading order and ARIA wiring are also covered by `tests/http/cards.test.ts` and the page suites.
- **Content truth:** no new copy was invented. Project eyebrows are the records' own facts (`En cours` on ongoing work), descriptions are the approved scopes, proof cards carry the approved engagement bodies, and every button is a real internal route. Cleared covers render only from the media seam; pending-rights covers fall back to original HAY2010 vector art.

## Evidence

- [rollout-audit.json](./rollout-audit.json) — main pass (44/44).
- [rollout-audit-related.json](./rollout-audit-related.json) — related-card pass (18/18).
- [rollout-audit-p3.json](./rollout-audit-p3.json) — five-domain pass (19/19).
- [overview.png](./rollout/overview.png) — desktop review board (Accueil cards, engagement proof band, Domaine and Réalisation indexes).
- [accueil-realisations.png](./rollout/accueil-realisations.png), [accueil-chantiers.png](./rollout/accueil-chantiers.png), [accueil-preuve-securite.png](./rollout/accueil-preuve-securite.png), [domaines-activite-desktop.png](./rollout/domaines-activite-desktop.png), [realisations-desktop.png](./rollout/realisations-desktop.png), [realisations-mobile.png](./rollout/realisations-mobile.png) — full-resolution production captures from the `p1-chantiers-mixte` build.

## Reproduce

Start the already-built production app with a fixture scenario and point the audit script at it:

```bash
CONTENT_SOURCE=fixture CONTENT_SCENARIO=p1-chantiers-mixte SITE_ENV=production \
  FORMS_ENABLED=false NEXT_PUBLIC_SERVER_URL=https://hay2010.ma \
  npm run start -- -p 3100 -H 127.0.0.1

node scripts/audit/cards.mjs \
  --base-url http://localhost:3100 \
  --scenario p1-chantiers-mixte \
  --routes '/,/domaines-activite,/realisations,/domaines-activite/eclairage-public,/realisations/eclairage-public-rabat-sale-2024' \
  --out docs/analysis/cards/rollout-audit.json
```

This browser pass is release evidence, not a second merge gate; `npm test` remains the browser-free HTTP suite.


## Superseded by the required browser gate (2026-12-23)

This manual audit was release evidence, not a merge gate. The owner asked how to
make the card system *fully verifiable*, and the approved plan landed as the
required `browser` CI job: `npm run test:browser` builds its own production
artefact, serves its own fixture scenarios, drives Chromium 161 and WebKit 27.2,
and asserts card anatomy, controls, 200 % text reflow, worst-case contrast,
cleared/pending cover provenance, filter reset, multi-carousel isolation, the
site-wide sitemap crawl and deterministic Linux visual baselines. See
[ADR-0013](../../adr/0013-required-card-browser-gate.md) and
[verification.md](../../build/verification.md) §The browser gate (cards).

The JSON and PNG files under this directory stay as the historical record of
the rollout review. They are no longer the release requirement, and
`scripts/audit/cards.mjs` is retained only as the manual tool that produced
them; do not cite its output as gate evidence.
