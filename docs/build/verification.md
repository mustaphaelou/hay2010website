# Verification — the HTTP suite and the card browser gate

> **Read this first if** you are changing the HTTP suite, the card system, a gate or the merge gate — start at §The one command, §The browser gate (cards) and §Merge gate.
> **Sections:**
> The one command · The browser gate (cards) · Merge gate · Reading CI failures · Scenarios · What the suites assert ·
> Gate semantics and why there is a `proxy.ts` · What the suite cannot see (browser-only) · Lab audit · Files · Extending it (later tickets)

The site has **two required verification seams**, both building the production
app themselves and both aggregated by `CI required`:

1. the **browser-free HTTP suite** — `npm test` builds the production app once,
   serves it per fixture scenario and asserts what a visitor or a crawler
   receives (status, headers, HTML). No component tests, no browser;
2. the **card-system browser gate** ([ADR-0013](../adr/0013-required-card-browser-gate.md)) —
   `npm run test:browser` builds the production app once, serves its own
   scenario matrix and drives Chromium and WebKit through the card behaviour
   and 200 % text that HTTP cannot see, including deterministic Linux visual
   baselines. It is a separate required CI job (`browser`), so `npm test` stays
   browser-free for every other ticket.

## The one command

```bash
TEST_HTTP_PORT=3120 npm test
```

From a clean checkout (no `node_modules`, no `.next`):

```bash
npm ci
TEST_HTTP_PORT=3120 npm test
```

`TEST_HTTP_PORT` is required for parallel work: each worktree uses its own
port (`31NN`), never 3000. Without it the runner defaults to 3100.

### What the command does

`scripts/test-http.mjs` builds the production app **once** and varies only the
runtime environment:

1. removes `.next` and runs `next build` under a hostile, Coolify-like build
   environment — `CONTENT_SOURCE=cms` with blank `DATABASE_URL`,
   `PAYLOAD_SECRET`, `BETTER_AUTH_SECRET`, the OAuth provider variables and
   `NEXT_PUBLIC_SERVER_URL`. The build must succeed with no database: every
   public route is request-time (#80), so `next build` never reads a content
   provider, a database or the site origin;
2. refuses to start if the port already answers HTTP (never test an unknown
   server);
3. for each fixture scenario (`p1`, `p2`, `p3`, `p1-gates-closed`,
   `p1-recrutement`, `p1-hero-image`, `p1-portfolio`, the four
   `p1-realisations-*` states (including the browser filter scenario) and the
   two `p1-chantiers-*` states), starts
   **that same build** with
   `next start` on `127.0.0.1:$TEST_HTTP_PORT`, setting
   `CONTENT_SOURCE=fixture CONTENT_SCENARIO=<scenario>`;
4. polls `/` until the server answers (60 s cap) and fails with the captured
   server stderr if it will not start;
5. runs `vitest run --config vitest.config.ts` with
   `TEST_HTTP_BASE_URL=http://127.0.0.1:$TEST_HTTP_PORT` and
   `TEST_HTTP_SCENARIO=<scenario>`;
6. always stops the server (SIGTERM, SIGKILL after 5 s), then moves to the next
   scenario;
7. boots the same build once per runtime origin and asserts the canonical link,
   `sitemap.xml` and `robots.txt` follow `NEXT_PUBLIC_SERVER_URL` — without a
   rebuild;
8. boots it once with `CONTENT_SOURCE=cms` and no database, asserting
   `/api/health` fails closed (configuration error, no silent fixture
   fallback) — the CMS acceptance harness covers the working CMS source;
9. boots it with `SITE_ENV=staging` and asserts the baseline security headers,
   a fresh report-only CSP nonce per request, staging `X-Robots-Tag: noindex,
   nofollow` and the static-asset header set;
10. boots it with `SITE_ENV=staging CLIENT_PORTAL_SOURCE=fixture` and runs
    `tests/http/espace-client-fixture.test.ts`;
11. starts the loopback Odoo JSON-2 fake (`scripts/odoo-test-server.mjs`,
    spawned through `scripts/odoo-test-process.mjs`), boots
    `CLIENT_PORTAL_SOURCE=odoo` (production) with the validated connection and
    runs `tests/http/espace-client-odoo.test.ts`;
12. boots `CLIENT_PORTAL_SOURCE=odoo` with a missing `ODOO_API_KEY` — a
    portal-local configuration issue — and asserts every `/espace-client` route
    and `/api/client-auth/*` request answers 404 with no client cookie and no
    public link while the public site still serves 200;
13. boots an unknown `CLIENT_PORTAL_SOURCE` and `fixture` with
    `SITE_ENV=production` — global Runtime Config failures — and asserts portal
    page renders fail closed through the app error boundary (HTTP 500, no portal
    content/cookie), portal/auth APIs answer 404, the public site answers 500
    and `/api/health` reports 503 with `checks.config=error`;
14. exits with the first failure's status.

`SKIP_BUILD=1` reuses the existing `.next` and runs a single scenario
(`TEST_HTTP_SCENARIO`, default `p1`) — for fast iteration only, never the gate.

The build is the production build: what the suite asserts is the artefact that
deploys, not a dev-server rendering. One build serves every scenario, content
source and origin, so the assertions prove the artifact is content- and
origin-agnostic instead of baking the expected answer into it.

## The browser gate (cards)

```bash
TEST_BROWSER_PORT=3140 npm run test:browser
```

[ADR-0013](../adr/0013-required-card-browser-gate.md) records the decision. The
gate is a separate required CI job (`browser`, `CI required`) and never part of
`npm test`.

### What the command does

`scripts/test-browser.mjs` owns the whole run; `scripts/browser/` holds the
suite, the metrics/contrast/axe/visual helpers and the committed test media
fixtures.

1. refuses to start if `TEST_BROWSER_PORT` (default `3140`) already answers
   HTTP — it never tests against an unknown server;
2. removes `.next` and runs `next build` **once** under the same hostile
   Coolify-like build environment as the HTTP gate (`CONTENT_SOURCE=cms`,
   blank database/secrets/origin);
3. for each browser-matrix scenario, starts **that same build** with `next
   start` on `127.0.0.1:$TEST_BROWSER_PORT` and an explicit runtime
   environment (`CONTENT_SOURCE=fixture`, `CONTENT_SCENARIO=<scenario>`,
   production, forms off), then stops it when the scenario is done;
4. launches the installed `playwright-core` engines — **Chromium 161** and
   **WebKit 27.2** (Playwright 1.66.1) — with a fresh context per check. Every
   non-local request is aborted and recorded; same-origin only is part of the
   assertion (self-hosted fonts, scripts, styles and imagery);
5. writes `browser-artifacts/report.json` and, for a failing check, its
   screenshot, page HTML, network log, axe JSON and (where tracing is on)
   Playwright trace under `browser-artifacts/failures/`;
6. runs every check to completion, then exits non-zero if any check failed
   (the report lists every failure); CI always uploads `browser-artifacts/`
   (failure evidence; on a pass only the report).

Local iteration switches (never the gate): `BROWSER_SKIP_BUILD=1` reuses
`.next`; `BROWSER_SCENARIOS=p3` and `BROWSER_ENGINES=chromium` narrow the
matrix; `BROWSER_GREP=resize-200,contrast` filters check ids. `SKIP_BUILD` for
the HTTP suite is unrelated.

### Scenario matrix

| Scenario | Routes in the browser gate |
| --- | --- |
| `p1-chantiers-mixte` | `/`, `/domaines-activite`, `/realisations`, `/domaines-activite/eclairage-public`, `/realisations/eclairage-public-rabat-sale-2024` |
| `p1-realisations-same-domaine` | related band on `/domaines-activite/eclairage-public`, the single-card related band on `/realisations/eclairage-public-rabat-sale-2024` |
| `p3` | `/`, `/domaines-activite`, `/realisations` plus the site-wide sitemap crawl on every published page at 1440 and 390 px |
| `p1-realisations-media` | `/realisations`, `/realisations/cfo-cfa-casablanca-2024` (cleared cover + gallery), `/realisations/postes-transformation-kenitra-2023` (pending-right fallback) |
| `p1-realisations-filter` | `/realisations` (three cards, tabs), `?domaine=eclairage-public` (two cards), `?domaine=installations-electriques` (single card), `/domaines-activite/eclairage-public` (two-card related band) |

`p1-realisations-filter` is a browser-only fixture scenario: three existing
sample Réalisations are published so one filtered tab keeps two cards, letting
the filter-reset check scroll before switching the real `?domaine=` links. It
adds no route, copy, photograph or claim; `p1` remains the zero-project launch
corpus.

### What the gate asserts

- **Card anatomy at 1440 and 390 px, Chromium and WebKit:** every `FeatureCard`
  has one title, decorative SVG (`aria-hidden`) or a cleared `<img>` with alt
  filling the card, 1–2 actions with primary first, 44 px targets, no border or
  shadow, rounded frame, copy/actions inside the card and no clipped content.
  One slide holds exactly one card; every carousel is a `region` with
  `aria-roledescription="carrousel"`, unique track ids and wired `aria-controls`.
- **Controls and keyboard:** desktop arrows, every dot, disabled boundary
  states, focusable track with `Home`, `End`, `ArrowLeft`, `ArrowRight` and
  return to offset 0; a single-card rail renders no arrows, dots or tab stop.
  Mobile styles hide the arrows, dots stay 32 × 44 px. Chromium performs a real
  CDP touch swipe; WebKit checks native `scroll-snap`/`overflow-x`, dot taps and
  that a native `scrollTo` syncs the dot. No autoplay: no rail moves without
  input. Reduced motion: `scroll-behavior: auto`, zero transitions, no artwork
  hover transform, immediate arrow movement. Fine-pointer hover scales the
  artwork by 1.025 and returns to rest; a touch tap leaves no stuck scale.
- **Layout at 100 %:** a 320/360/390/768/1024/1280/1440 px width sweep on every
  matrix route — no page horizontal overflow, card anatomy, arrows hidden below
  768 and visible from 768, no clipped card content.
- **200 % text resize:** `document.documentElement.style.fontSize = '32px'` at
  320, 390, 640, 768, 1024, 1200 and 1440 px on every matrix route (plus
  WebKit on `/` and `/realisations`). No horizontal page overflow, no visible
  element outside the layout viewport (excluding the rail's own slides),
  no clipped card content, no action-label overflow. The fixes: the arrow
  gutter step is bounded by the real room, the 16:9 card ratio is a
  `56.25cqi` minimum instead of a fixed height, and card/hero/action groups wrap.
- **Worst-case contrast, from rendered pixels:** a pure-white SVG is injected
  into every card's real full-bleed media slot, the copy is hidden and the
  scrim-over-white is screenshotted. Text colour is resolved to sRGB (including
  `color-mix(… transparent)` alpha) and the worst pixel behind every eyebrow,
  title, description and action is measured: AA 4.5:1 normal, 3:1 large. The
  strengthened scrim passes on Chromium desktop/mobile and WebKit. axe runs on
  every route in both engines; violations fail, and every `color-contrast`
  incomplete inside a FeatureCard must map to one of the probed slots (an
  unreviewed card node fails). axe color-contrast incompletes outside cards
  (page chrome, hero copy) are counted and sampled in the report but are not
  asserted by this gate.
- **Cleared/pending media provenance:** the cleared cover and two gallery URLs
  of `p1-realisations-media` are fulfilled by committed, clearly labelled
  abstract test SVGs through a test-only route interception — no fake
  real-project photograph, no new public fixture. The pending-rights URL is
  never mapped: requesting or rendering it fails. The cleared card/fiche show
  `<img>` with alt text and loaded gallery images; the pending card keeps the
  original vector art with no `<img>`, and the pending fiche renders no cover
  or gallery. No console errors, 404s or external requests.
- **Filter reset:** on `/realisations` scroll the three-card rail to slide 3,
  click the real Éclairage public tab, assert the filtered two-card rail starts
  at card 1 (active dot 0, offset 0); switch to the single-card tab (no
  controls), return to Tous and filter again — every result starts at card 1.
- **Multi-carousel isolation:** the homepage's four rails share unique ids and
  wired controls; arrows on rail 1/2 and `End` on the last rail move only that
  rail.
- **Vertical scroll and site-wide invariants:** a wheel over the rail scrolls
  the page; a touch gesture inside the rail does too (Chromium). The `p3`
  sitemap crawl visits every published page at 1440 and 390 px: HTTP 200, no
  non-local request or resource, loaded self-hosted fonts, no broken eager
  image, no retired tile/info-card selector, every card inside a native
  carousel slide, no card media painted through CSS `url()`, and the expected
  card count per surface (8 on `/`, 5 on `/domaines-activite`, 0 elsewhere).

### Visual baselines

Deterministic screenshots of focused regions (one carousel or one card) live
in `tests/browser/baselines/*.png` and cover: homepage domain/completed/ongoing/
engagement rails, domain index, a domain without summary, Réalisations index and
ongoing band, the filtered result, related bands (multi and single card),
cleared-cover and pending-fallback media, desktop and mobile. Capture uses the
pinned environment only: Chromium 161 in the Playwright 1.66.1 noble image tag
and digest shared by `.github/workflows/ci.yml` and
`scripts/browser/Dockerfile`; fixed clock (`2026-01-15T12:00:00Z`), reduced
motion, animations disabled, `fr-FR`, `Africa/Casablanca`, DPR 1. Comparison
allows ±12/255 per channel and at most 0.05 % differing pixels; a mismatch
saves the actual and a red-marked diff under `browser-artifacts/snapshots/`.

**Update policy.** Refresh baselines only inside the pinned Linux image and
commit the reviewed PNGs:

```bash
npm run test:browser:baselines
```

It builds `scripts/browser/Dockerfile` (same Playwright image digest as CI),
runs the whole browser suite with `UPDATE_BROWSER_BASELINES=1` and writes
`tests/browser/baselines/`. A baseline change is a reviewed change like code;
never hand-edit a PNG. On macOS/Linux outside the image, `npm run test:browser`
checks all behaviour and skips only the pixel comparison (the report lists the
skipped snapshots); set `BROWSER_REQUIRE_VISUALS=1` to force the comparison
locally, and `BROWSER_SKIP_VISUALS=1` never applies in CI.

### Honest limits

The gate proves Chromium and WebKit on Linux in Playwright's emulated mobile
contexts. It does **not** run real iOS Safari or Android Chrome, does not
simulate WebKit touch-momentum (WebKit checks native scroll-snap, dots and
native scrolling; Chromium performs the CDP touch swipe), and does not replace
human sign-off for taste, « inspired by Tesla but original » judgement, or
image/copy rights provenance. axe color-contrast incompletes outside cards are
reported, not asserted. See [ADR-0013](../adr/0013-required-card-browser-gate.md).

## Merge gate

Every ticket merges only when the following passes from its worktree **and**
the required CI jobs (`verify`, `browser`, `cms`, `docs`, `secrets`;
`CI required` aggregates them) pass:

```bash
npm run typecheck && npm run lint && npm test
# card browser gate: Chromium + WebKit + Linux visual baselines
npm run test:browser   # or npm run test:browser:baselines to refresh the pinned Linux baselines
```

The HTTP suite must pass from an empty `.next`; `npm test` builds it itself.
`npm run test:browser` likewise builds the production app itself (the
`browser` CI job runs it inside the pinned Playwright image on
`ubuntu-24.04-arm`). A local macOS run without Playwright browsers can use
Docker: `docker build -f scripts/browser/Dockerfile -t hay2010-browser-gate .`
then run the same command in the image with the worktree mounted, or simply
`npm run test:browser:baselines` for the full Linux run.

## Reading CI failures

`gh run view … --log-failed` needs a writable cache; `npm run ci:log -- --job <id> --log-failed`
runs the same command with `XDG_CACHE_HOME` under `TMPDIR`. The wrapper writes only under `TMPDIR` and reads no secret.

A docs-only pull request skips `verify`, `browser`, `cms` and `image`, but
`Docs integrity` still runs and is part of `CI required`. The `browser` job
runs beside `verify` (needs only `changes`) inside the pinned Playwright image;
its failure artifacts (`browser-artifacts/`) are uploaded even when a check
fails.

## Scenarios

> **Baseline note (#46):** the scenarios below describe the **shipping Phase 1
> application**; #46 is a documentation pass only — no runtime assertion, route,
> slug or fixture changed. The authoritative baseline is now **nine Rubriques /
> six Domaines d'activité** with the canonical slug `/references-partenaires`
> ([Référentiel éditorial](../spec/referentiel-editorial.md) §3/§5,
> [ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md)).
> The counts below are the shipped fixture scenarios, not the new baseline.

`content/fixtures/scenarios/<name>.ts` is a gate map (which rubriques and
domains are open), not code. `tests/http/scenarios.ts` holds the matching
expectations derived from the IA, the SEO sitemap rule and the CDC tiers as they
were decided when those fixtures shipped — the tiers are a historical input,
not the current structural authority — so fixture data and the spec cannot drift
silently.

| Scenario | Public shape | What it proves |
| --- | --- | --- |
| `p1` | 5 rubriques, 3 domains, Carrières and the legal utility pages published | launch state: open routes 200, gated routes/domains 404, sitemap = published set; Carrières empty state, F-113 closed (questions to `contact@`, no CV invitation). The legal pages are P1 pages (#28) so the contact and careers notices can link the privacy policy |
| `p2` | 5 rubriques, 5 domains | the scenario policy opens Moyens + Références and all five Domaine gates, but the two P2 rubriques have no page document in the fixture corpus: the Publication decision keeps them out of nav/footer/sitemap and their routes answer 404; the two newly opened domains make all five domain routes 200; owner-published openings render while F-113 stays closed |
| `p3` | 5 rubriques, 5 domains | the scenario policy also opens Actualités, but it has no page document either: the Publication decision keeps it out of nav/footer/sitemap and `/actualites` answers 404; all five Domaine routes stay 200, Carrières keeps the p2 openings and F-113 stays closed |
| `p1-gates-closed` | P1 minus À propos and Éclairage public | closing a gate removes it from every surface and makes its existing route 404; Carrières stays open with its empty state |
| `p1-recrutement` | P1 plus the F-113 channel live | the careers mailbox is published, CVs are invited by e-mail and the approved notice renders with a (fictitious) CNDP reference; never a production corpus |
| `p1-hero-image` | P1 launch state plus a cleared hero photograph in the corpus | the homepage image path (#23): the hero renders the supplied documentary image with explicit dimensions and alt, while `p1` proves the typographic fallback because no licensed photograph exists at launch |
| `p1-portfolio` | P1 plus three published sample Réalisations in three Domaines | homepage state B (#157) and the Réalisations index/fiche Trame (#158): hairline tile grid, the tab switch at three Domaines, typographic tiles without a cleared cover, metadata and sitemap |
| `p1-realisations-one` | P1 plus one published Réalisation | one-Domaine state: no filter tab; the fiche is complete without a cover, gallery or related fiches |
| `p1-realisations-same-domaine` | P1 plus two published Réalisations in the same Domaine | the tab switch keys on two Domaines, not two records: no tab; each fiche has one related published fiche |
| `p1-realisations-media` | P1 plus two published Réalisations in two Domaines, one cleared cover with a two-image gallery and one pending-right cover | rights gating: only cleared media renders on the tile and fiche; captions and credits, 2-up gallery; the pending cover stays unseen |
| `p1-realisations-filter` | P1 plus three published sample Réalisations in two Domaines (two in Éclairage public) | browser filter-reset state: `?domaine=eclairage-public` keeps two cards to scroll before the tab switch; adds no route, copy or photograph |
| `p1-chantiers-en-cours` | P1 plus one synthetic ongoing Chantier en cours and no completed Réalisation | #156/#162: homepage stays state A with the conditional « Chantiers en cours » band after the fallback; index shows the band above the fallback; the ongoing fiche says « En cours » and omits Résultats; no tab; sitemap keeps the published ongoing fiche; `/realisations/en-cours` is 404 |
| `p1-chantiers-mixte` | P1 plus two completed Réalisations in two Domaines and three synthetic ongoing Chantiers en cours in three Domaines | #156/#162: homepage state B keeps completed tiles first and caps the newest-first ongoing band at two; the index shows all three above the completed grid; tabs and `?domaine=` key on completed Réalisations only and never filter the ongoing band; related fiches exclude ongoing records; no percentage, progress bar, unverified date, result or testimonial renders |

The same test bodies run in every scenario, so a gate is always observed from
both sides: `p1` asserts `/a-propos` 200 and present; `p1-gates-closed` asserts
404 and absent.

## What the suites assert

The HTTP acceptance suites read the served document only (status, headers,
HTML). They never import a component and never assert class names or call
order.

`tests/http/shell.test.ts` (#20, extended by #21)

- canonical document: `lang="fr"`, one `<header>` banner, one `<main>`
  (`#contenu`, focusable) and one `<footer>` contentinfo, skip link first;
- French metadata: HAY2010 title and the approved positioning description,
  within the SEO length bounds;
- homepage shell: the one banner/main/contentinfo pair surrounds the homepage
  trame, with the page `h1` under the one `<main>`;
- published rubriques only: the header row follows the scenario's published set
  in CDC order; the footer links come from the same set; no undeclared or gated
  internal link;
- footer identity: badge, registered address, `contact@hay2010.ma`, legal line;
  no phone, social, newsletter or recruitment mailbox;
- privacy surface: no form control, no analytics script or API marker, no
  consent banner, no tracking cookie in `Set-Cookie`;
- brand styling (ADR-0009): white/grey/near-black + electric-blue palette
  tokens, retired navy/orange/copper UI tokens absent, shadcn semantic mapping,
  self-hosted Inter preloaded and embedded (Poppins absent), 4 px radius,
  visible keyboard focus (2 px ring, 2 px offset), reduced-motion protection,
  light theme only.

`tests/http/header.test.ts` (one-navbar `good-css` pass, amended by ADR-0009)

- the header is its own `inline-size` container;
- the flat rubrique row and drawer-trigger switch is a
  `@container (min-width: 64rem)` block (nav `display: flex`, trigger
  `display: none`), and no `@media` rule at 64 rem controls either element — a
  positive and a negative assertion, so the viewport ladder cannot come back;
- no permanent header CTA: the only header Button is the ghost square drawer
  trigger, and a quiet desktop mail utility links the Contact rubrique;
- press opacity for the badge, current rubrique and trigger lives outside the
  reduce query;
- the solid bar is 3.5 rem (56 px) through `--header-height`, sticky, opaque
  `--color-surface` with no backdrop-filter, and the one 1 px `--color-line`
  hairline appears only with `[data-scrolled]`;
- `prefers-contrast: more` keeps an ink edge on the solid bar;
- the `<noscript>` drawer fallback is `@container (width < 64rem)`.

The tests read declarations *inside* the at-rule block that scopes them
(`atRuleBlocks` / `containerBlocks`) and normalise the production minifier's
whitespace, so they pass against both `next dev` and `next start` formatting.
See [`header-css-audit.md`](./header-css-audit.md) for the contract, the
browser measurements and the red run on the old code.

`tests/http/navigation.test.ts` (#21)

- desktop row = exactly the scenario's items in CDC order, flat (no dropdown
  triggers, no nested list);
- `aria-current="page"` on exactly the current section for an inner page
  (domain children mark their parent section);
- drawer: native `<dialog>`, button trigger with `aria-expanded="false"` and
  `aria-controls` pointing at the dialog, closed by default (inert), a close
  button, the same items as the row, the cleared mailto — and no gated link;
- footer links = published navigation + utilities;
- no gated URL in any link rendered by the route matrix or the 404 page.

`tests/http/gates.test.ts` (#21)

- every open rubrique/domain route returns 200 and a canonical document;
- every closed route returns **the same** 404 document as an unknown URL (same
  heading, nav, main links, footer links) with status 404 — not a redirect and
  not a hollow shell;
- the sitemap lists exactly the published, built set (absolute apex URLs) and
  never a gated or unbuilt route, `/en` or `/admin`;
- closed entries are absent from desktop nav, drawer, footer and document
  links; closing a domain also 404s its route.

`tests/http/not-found.test.ts` (#21)

- unknown URL: 404 status, French document, one canonical shell, `noindex`;
- links back to every published main rubrique (derived from the registry);
- no gated rubrique suggested.

`tests/http/homepage.test.ts` (#23)

- the seven CDC sections render once each, in the decided order: hero → intro →
  domain blocks → repères → réalisations teaser → engagements → contact CTA,
  each section labelled by its own heading; one `h1`, the SEO query phrase;
- hero: the typographic ink fallback when the corpus carries no licensed image
  (no `img`/`picture`/`figure`/video, approved positioning line, CTAs to
  Réalisations and Contact); in the `p1-hero-image` corpus, exactly one supplied
  documentary image with French alt, intrinsic `width`/`height` (no layout
  shift) and no remote/stock URL;
- domain blocks link exactly the scenario's published domain pages in CDC order
  and never a gated domain or a non-domain route; the intro links À propos only
  while that gate is open;
- repères: only the cleared facts (experience line, Rabat base, the four
  approved service words) — no invented counts, percentage, financial figure,
  ranking, certification or founding year, and no ONEE wording;
- réalisations teaser: `Références sur demande` fallback + approved supporting
  line, link to `/realisations`, no project cards, detail links or photography;
- engagements are text-only (qualité, sécurité, délais) with no equipment or
  certification claim; no careers teaser, no news teaser, no video band and no
  selected-project cards;
- the last section is the contact CTA, phrased as the decided question and
  linking only the published `/contact`;
- hero motion is guarded by `prefers-reduced-motion` (animation only under
  `no-preference`, disabled under `reduce`);
- unique title (the homepage `title.absolute`) and 120–160 character
  description, one apex canonical, unique against the other built pages; no
  form, analytics or consent surface; no placeholder copy.

`tests/http/domaines.test.ts` (#22)

- the index serves a canonical document and links exactly the published domains
  in CDC order; a gated domain is absent from the list, the links and the copy;
- each published domain page renders the Trame in order (header band →
  presentation and needs → prestations → methods/means/competences → related
  Réalisations when a published completed match exists → contact CTA), with
  named prestations and CFO/CFA / postes de transformation in their own domain;
- the related « Réalisations dans ce domaine » band is present (up to three
  shared tiles) in `p1-portfolio` and omitted in `p1` — never an empty grid;
  the CDC photo block stays absent, not a placeholder;
- no ONEE agrément wording on any published page while the certificate gate is
  closed, and no Solaire vocabulary while the P2 domains are gated;
- the index and the three domain pages each carry a unique title, description
  and canonical apex URL without a trailing slash.

`tests/http/en-reserved.test.ts` (#21)

- `/en` returns 404 (no redirect, no route);
- French routes stay prefix-free (`/fr` 404, `/` 200);
- no hreflang alternates and no English document language at P1.

`tests/http/a-propos.test.ts` (#25)

- the page serves a French document with one `h1`, the approved positioning
  line, the approved experience line and the exact gérant line;
- the required trame sections render once each, in the decided order:
  activité et périmètre → mission/vision/values → qualité/sécurité/conformité,
  each `h2` labelling its own section landmark;
- the four cleared launch services and the Rabat base render, with no national
  coverage claim;
- gated material is absent: no founding year or other history claim, no
  agrément/certification wording, no gated solaire domain, no team/org-chart or
  quote block, no photograph and no employee name (the gérant line is the only
  person named, exactly once);
- no link to the shipping, now-retired `/references-et-partenaires` URL while
  that Phase 2 Rubrique is unpublished (the page keeps a documented extension
  point that renders the shipping link only when the rubrique is published _and_
  has a page document); the authoritative canonical slug under ADR-0002 and
  [Référentiel éditorial](../spec/referentiel-editorial.md) §3/§5 is
  `/references-partenaires` — runtime unchanged by #46, with the follow-up
  implementation spec to translate it;
- unique title and description across the scenario's published routes, within
  the SEO length bounds; no form, analytics, consent banner or tracking cookie;
  no placeholder copy.
  `tests/http/contact.test.ts` (#26)

- one canonical French document with one `h1` (`Contact`), served with 200;
- the primary action is the cleared mailbox as a bare `mailto:`; no other or
  private mailbox is linked;
- the registered address renders verbatim from the code-owned identity block
  (postal `<address>` markup);
- no gated channel leaks: no `tel:` link, phone, opening hours, map/iframe or
  social profile at P1 (facts register §2.3); the content model carries no
  channel block, so clearing one is a deliberate model change (block kind,
  inventory entry and renderer), not a content-data edit;
- no form control, no browser storage hook, no analytics script or API marker,
  no tracking cookie, no consent banner, no `Set-Cookie`;
- the privacy policy is linked and the code-owned short law 09-08 notice is
  present, with **no** CNDP declaration while no receipt exists;
- the page states what is and is not collected, explains what to put in an
  email and what happens next (ordered steps);
- no gated claim (ONEE/agrément, founding year, client, RC/ICE), no invented
  response time or free-quote promise;
- metadata: unique French title and 120–170 character description, unique
  against the other built pages of the scenario.
`tests/http/legal.test.ts` (#28)

- `/mentions-legales` carries the exact facts-register identity block and the
  approved §4.2 sections, with no publication director, host line, phone,
  representative or blank CNDP field;
- `/politique-de-confidentialite` carries the §4.3 copy: controller identity,
  processing register (2.1–2.6), recipients, transfers, the §5.3 retention
  table and the §5.4 rights procedure at `donnees@hay2010.ma`; §2.6 Espace
  client discloses the linked-account OAuth tokens and session identifier/IP
  address/user agent/expiry with purpose and retention;
- cookies are §7 of the policy (anchor `#cookies`, launch-state table including
  the two client Better Auth cookies with issuer/purpose/lifetime, no banner,
  no analytics paragraph) and there is no separate `/cookies` route;
- both pages render no form, banner, analytics or tracking cookie, declare a
  self-referencing canonical and unique title/description, and are linked from
  the footer of every published page and of the 404 document;
- the identity and approved copy are code-owned (`lib/legal/`), absent from the
  content corpus, and never read through the content seam.

`tests/http/espace-client-disabled.test.ts` (#186)

- in every fixture scenario the committed default is `disabled`: every
  `/espace-client` route and `/api/client-auth/*` / `/api/espace-client/*`
  answers 404 with no client cookie and `noindex`/`no-store` headers;
- `/espace-client` is absent from the sitemap and homepage links.

`tests/http/espace-client-fixture.test.ts` (#185/#186)

- the dedicated `CLIENT_PORTAL_SOURCE=fixture` (staging) phase keeps the portal
  out of the sitemap, redirects anonymous requests (307, private headers),
  renders the French sign-in page with no sign-up and the last-used-method
  display, refuses sign-up (403), returns the unified 401 for unknown/wrong/
  inactive sign-in, and sets the hardened session/last-used cookies;
- signed-in Org A sees its sorted dossiers, detail and shared documents;
  unshared, revoked, foreign and malformed document/dossier identifiers return
  404; downloads return exact bytes with `no-store`/`noindex`/`nosniff` and
  refuse POST/PUT/DELETE (405); Org B is symmetric; empty and unavailable
  organisations render distinct states; a forged staff cookie is ignored;
  sign-out revokes immediately; five failed attempts lock the account.

`tests/http/espace-client-odoo.test.ts` (#185/#186)

- the dedicated `CLIENT_PORTAL_SOURCE=odoo` (production) phase runs against the
  loopback Odoo 19+/20 JSON-2 fake and proves the enabled portal is absent from
  the sitemap and public navigation/footer, anonymous reads redirect (307) or
  answer 401 on download, public sign-up is refused (403, no cookie), and an
  uninvited e-mail gets the unified 401 with no client cookie;
- Org A sees only Odoo dossiers in `updatedAt` order, detail shared documents
  only, exact shared-document bytes and safe download headers; unshared,
  revoked, foreign, malformed and returned-ID-mismatched identifiers answer 404
  with no Odoo URL/API key/database/attachment leak; `POST`/`PUT`/`DELETE`
  downloads answer 405; Org B is symmetric; empty organisation and upstream
  failure/503 are distinct.

`tests/client-portal-source.contract.ts`, `tests/client-portal-odoo.test.ts`
(non-HTTP contract suites)

- every `ClientPortalSource` provider passes the shared read-only contract:
  organisation scoping, three dossier kinds sorted by `updatedAt`, shared-only
  documents, foreign/malformed identifiers, missing vs empty documents and
  `ClientPortalUnavailableError` with no fixture fallback;
- the Odoo provider also maps the JSON-2 projection (naive UTC to ISO `Z`),
  validates the bearer key/`X-Odoo-Database`/JSON content type/`User-Agent`,
  rejects malformed identifiers before any RPC, rejects mismatched returned
  dossier IDs exactly and treats malformed upstream rows as unavailable, checks
  `size_bytes` against decoded attachment bytes, suppresses secret leaks, and
  resolves only a complete validated Odoo connection from Runtime Config.

`tests/http/realisations.test.ts` (#158)

- `/realisations` is the single Trame: header band → completed tile grid (or
  the approved `Références sur demande.` fallback) → closing near-black CTA
  (ADR-0009); the retired credentials-led bands and qualifications block are gone;
- both publication states: the zero-published fallback has no grid or
  placeholder, the published grid has one shared `Tile` per record in seam
  order with a whole-tile link named by the title and one focus ring; the grid
  is 3/2/1 columns (≥1024 / ≥640 / below) on the served CSS;
- tab switch: only at two Domaines with published Réalisations (never at zero
  or one), real `?domaine=` links, one `aria-current`, an ink underline in the
  served CSS, 44 px targets, full-width stacked below 640 px; filtering is
  server-side and an unknown query never empties the grid;
- the fiche fixed order (breadcrumb → header band with meta SpecList → cleared
  cover → Contexte / Solution / Résultats text-with-media → gallery → related
  published fiches → CTA), with a caption and credit on every cleared gallery
  image, and no empty gallery, related band or cover placeholder; related
  fiches come only from the published same-Domaine set; unpublished or unknown
  fiche slugs serve the branded 404;
- rights gating: covers and gallery images render only through the media rights
  seam; a pending cover is absent from the tile and fiche; no client, logo,
  quote or amount evidence, no gated claim wording, form, tracking surface or
  placeholder;
- metadata stays the decided index title and description with one canonical
  URL and the existing structured data; the sitemap lists exactly the published
  fiches; the index shell and tab links never expose an unpublished fiche.

`tests/http/carrieres.test.ts` (#27)

- `/carrieres` serves a canonical French document with one `h1` (`Carrières`)
  and is linked from the footer of every published page, while never appearing
  in the desktop row or the drawer's primary navigation;
- openings render inline from the content source, in the decided order
  (`featured` first, then `postedAt` descending); a record past its closing date
  never renders and no card links into a `/carrieres/{slug}` detail route;
- the honest empty state renders when no role is open — never a placeholder;
- the F-113 email gate: until the CNDP authorization covers `recrutement@`,
  only `contact@` is published and the page never invites a CV, the spontaneous
  application section, a CNDP reference or a blank `n°`; once it opens, the
  careers mailbox, the CV-by-e-mail copy and the approved notice render with the
  real authorization number and date;
- no application form, input, upload, `JobPosting` structured data, phone,
  social profile, private mailbox or unverified claim renders anywhere on the
  page; metadata is the approved unique title/description for the current gate
  state.

`tests/http/seo.test.ts` (#32)

- every decided P1 route serves the approved `<title>` and 120–160 character
  description (SEO §3.3 adapted to the P1 routes); titles carry exactly one
  `— HAY2010` (homepage `title.absolute`, brand first) and are unique per
  scenario, as are descriptions;
- one absolute, apex, HTTPS, query-free, slash-free self-referencing canonical
  per page (homepage = the origin); full Open Graph/Twitter objects on every
  page (`fr_FR`, `og:site_name`, `summary_large_image`, 1200×630 image
  descriptor, no `twitter:site`/`creator`, no alternate locale);
- baseline head: `lang=fr`, index/follow + Googlebot hints, light scheme, paper
  theme colour, viewport-fit, format-detection off, no keywords/author/hreflang;
- the 404 document is noindex/nofollow with the French title and no canonical;
- no gated claim (ONEE/agrément/solaire/phone/old RC/figures/…) in the metadata
  of a published P1 page.

`tests/http/structured-data.test.ts` (#32)

- one native JSON-LD block per page, one parsed `@graph`, exactly one
  Organization and one WebPage node; WebSite only on the homepage (no
  `SearchAction`, no tagline);
- Organization carries only cleared facts (name, legal/alternate name, URL,
  `contact@`, registered seat, RC/ICE identifiers, four `knowsAbout`
  services); the WebPage subtype matches the page (`AboutPage`, `ContactPage`,
  `CollectionPage`, else `WebPage`), ids/url/name are stable and canonical;
- the type whitelist and the gated-type/gated-property denylists hold
  (`LocalBusiness`, `JobPosting`, `BreadcrumbList`, `Review`, `Service`,
  `Article`, `sameAs`, `logo`, `telephone`, `foundingDate`, …), no gated URL or
  claim appears in a graph, and a 404 carries no structured data.

`tests/http/og-card.test.ts` (#32)

- the default share card is served over HTTP as a real 1200×630 PNG under
  300 KB, on the same origin; every published page uses it as `og:image` and
  `twitter:image` with width/height/type metas; the 404 publishes no card.

`tests/http/robots.test.ts` (#32)

- production `/robots.txt`: allow public, disallow `/admin`, `/api/`, `/preview/`,
  absolute sitemap line, never the staging disallow-all and never blocking
  `/_next/`, `/og/`, the sitemap or the legacy paths; no public response carries
  the staging `X-Robots-Tag`; the advertised sitemap is served. Staging's
  disallow-all/noindex behaviour is covered by `scripts/check-ops.mjs`, not by
  this production-mode suite.

`tests/http/sitemap.test.ts` (#32)

- exactly the published, built set of the scenario (derived through the seam),
  one `urlset`, absolute apex HTTPS URLs without slash/query, every entry is the
  canonical 200 page it claims; no gated rubrique/domain, no
  `/realisations/{slug}` family, no `/en`/admin/API/preview/legacy or
  asset URL; no fake `lastmod`, `changefreq`, `priority` or image/video
  extension; crawlable (200, XML, no staging header, referenced by robots.txt).

`tests/http/legacy-urls.test.ts` (#32)

- table-driven SEO §7 map: every legacy equivalent (pages, service children,
  portfolio archive, file-path slashes) is a single-hop 301 to its decided new
  route, whose target returns 200; the old shortlink/search queries 301 to the
  homepage with the query dropped; demo posts/archives, portfolio records,
  members, taxonomies, author, feeds, WooCommerce, WP assets, the six old
  WordPress sitemap files (410 per the spec, not a 301), the sitemap
  stylesheet, filler page, pagination, search and `/blog/` are 410
  (no `Location`, noindex, minimal French HTML with a home link and no
  canonical); the other WP query parameters are 410 while tracking parameters
  render 200; case variants 301; every trailing-slash variant normalises
  permanently to the no-slash URL (gated routes still end on 404); no redirect
  target is gated or on `/en`/`/admin`/`/api`/`/preview`; `/api/health` and
  `/admin` are not intercepted; WP internals are 404.

`tests/architecture.test.ts` (structural guards, not HTTP; including the required browser-job topology, shared pinned Playwright digest and committed-baseline guard of ADR-0013)

- no file outside `lib/content/providers/` imports Payload — the CMS stays
  behind the adapter (#29 must keep this);
- only `lib/content/` imports a provider directly — rendering code goes through
  `getContentSource()`;
- exactly the six P1 rubrique pages obtain their page through
  `getPublishedRubriquePage()` (#38), whose gate runs inside the module; every
  other page keeps its explicit `requirePublishedRubrique()` /
  `requirePublishedDomain()` / `requirePublishedCaseStudy()` guard first;
- the rubrique registry has one definition: `lib/site/rubriques.ts` and the
  Payload `lib/payload/content-map.ts` both derive from the pure
  `lib/site/rubrique-registry.ts`, and no literal mirror may return;
- the public-media rights rule has one definition (`lib/content/media-rights.ts`)
  used by both providers and by the Payload publish hook;
- there is no root `app/layout.tsx` (the embedded Payload admin needs its own
  root layout) and `app/global-not-found.tsx` exists;
- one root domain glossary (`GLOSSARY.md`) carries the canonical labels, with no
  second legacy glossary (#46/#55);
- the Référentiel éditorial and ADR-0002 are tracked in the repository;
- the three retired CDC records explicitly name ADR-0002 as the superseding
  authority (a literal reference, not merely the word "superseded");
- every relative Markdown link in active docs resolves (#55);
- the runtime and the base images are pinned (#111): `package.json` declares
  `packageManager` and a bounded `engines`, `.nvmrc` carries the exact Node
  version resolved from the digest-pinned base image, every external Dockerfile
  and Compose image reference keeps its tag and adds a `sha256` digest, and both
  CI jobs read `.nvmrc` instead of a loose major.

These filesystem/documentation guards add no HTTP or runtime assertion; #46
kept them that way.

## Gate semantics and why there is a `proxy.ts`

A gated route returns the branded 404 page with a 404 status. In Next 16.4.x a
page-level `notFound()` responds 404 but its HTML body is an RSC bootstrap shell
(the UI is rendered client-side), which is not a real 404 document for a
crawler or a no-JS visitor. `proxy.ts` therefore rewrites closed routes to
`/_not-found` (the `global-not-found` document) before rendering; the six P1
rubrique pages obtain their page through `getPublishedRubriquePage()`, whose
render-side gate runs in the module, while every other page file keeps its
explicit `requirePublishedRubrique()` / `requirePublishedDomain()` guard.
See `docs/build/content-seam.md` §5.

Two negative checks keep this honest (run manually when touching the gate):

- remove `proxy.ts`, restart the server with `CONTENT_SCENARIO=p1-gates-closed`,
  run the suite → the three gate tests fail because closed routes stop serving
  the real 404 page;
- delete a published item from `getPublishedNavigation()` output (or close a
  gate in the fixture) → nav/footer/sitemap assertions fail.

## What the suite cannot see (browser-only)

The drawer's focus trap, Escape handling, scroll lock and focus return are
implemented with the native `<dialog>` element and verified structurally
(element types, ARIA wiring, closed/inert state, mirrored links). Executing
them requires a browser; #33's keyboard pass validates the interactive
behaviour on the built site.

The header contract is the same split: the CSS tests prove the container
mechanism cannot revert, and `scripts/audit/header.mjs` proves its consequences
in Chromium — computed `display` at 320–1440, item overlap, the 200 % text
switch, the arrow's `translate` transition, press opacity under `reduce`, the
no-JS drawer and a 0-violation axe scan on the header. Evidence is recorded in
[`p1-audit/header-results.json`](./p1-audit/header-results.json) and the
`header-*.png` screenshots; [`header-css-audit.md`](./header-css-audit.md)
records the measured values and the red run on the old implementation.

Container queries need Safari 16+; the site's floor is already there
(`:has()`, `@starting-style`), so no `@supports` fallback is added. The header
audit (`scripts/audit/header.mjs`) remains release evidence, not a merge gate.

The **card system** is different: after the ADR-0012 rollout its browser
behaviour stopped being manual evidence. The required `browser` job (§The
browser gate (cards)) owns card anatomy, carousel controls/keyboard/touch,
200 % text, worst-case contrast, cleared-cover provenance, filter reset,
multi-carousel isolation, the site-wide sitemap crawl and the deterministic
Linux visual baselines. `docs/analysis/cards/rollout-audit.md` is kept as a
historical record and is no longer the release requirement. The drawer's focus
trap, Escape, scroll lock and focus return are still covered structurally by
the HTTP/CSS suite and by the historical keyboard audit; they are not part of
the card browser gate.

### Lab audit

`node scripts/audit/lighthouse.mjs` is the lab performance audit (budgets: LCP < 2.5 s, CLS < 0.1, INP < 200 ms, mobile 4G). It serves one production fixture build with `next start` (never the dev server), launches our own cached Playwright Chromium on a DevTools port and attaches `npx lighthouse@13.6.0` to it with `--port` (this skips `chrome-launcher`). Lighthouse's default mobile preset measures LCP, CLS and TBT per route, three runs, median reported. INP cannot be measured locally: there is no field data and Lighthouse does not measure INP, so TBT is reported as the lab proxy and the limitation is stated in the report.

## Files

| File | Role |
| --- | --- |
| `scripts/test-http.mjs` | one hermetic build → serve per scenario/origin → test → clean up |
| `scripts/test-browser.mjs` | required card browser gate: hermetic build → own servers → Chromium + WebKit → report/artifacts |
| `scripts/browser/harness.mjs` · `suite.mjs` · `run.mjs` | build/server/browser launchers, per-check sessions + evidence, scenario matrix and special checks |
| `scripts/browser/dom.mjs` · `checks.mjs` · `contrast.mjs` · `axe.mjs` | served-DOM card metrics, carousel/pointer/keyboard/200 %/crawl checks, pixel-sampled worst-case contrast, axe review |
| `scripts/browser/visuals.mjs` · `Dockerfile` · `run-linux-baselines.sh` | focused snapshot definitions + sharp diff, pinned Playwright image, Linux baseline refresh |
| `tests/browser/baselines/*.png` | committed Chromium 161 Linux visual baselines |
| `tests/browser/fixtures/cleared-*.svg` | clearly labelled abstract test-only media for the cleared cover/gallery interception |
| `scripts/lib/hermetic-runtime-env.mjs` | shared hostile-build and runtime environment contract for both gates |
| `vitest.config.ts` | node environment, `tests/**/*.test.ts`, 20 s timeouts |
| `tests/http/helpers.ts` | fetch + parse + canonical-document/404/sitemap assertions |
| `tests/http/scenarios.ts` | spec-derived expected public shape per scenario |
| `tests/http/surfaces.ts` | link/nav/drawer/footer assertions |
| `tests/http/shell.test.ts` | #20 shell acceptance (scenario-aware) |
| `tests/http/header.test.ts` | one-navbar contract: container-query switches, no viewport ladder, fluid CTA pad, translate arrow, press opacity, no-JS fallback |
| `scripts/audit/header.mjs` | focused browser header pass: width matrix, 200 % text, arrow transition, reduced-motion press, no-JS drawer, axe; writes `p1-audit/header-results.json` |
| `tests/http/homepage.test.ts` | #23 homepage trame, hero states, cleared facts, exclusive teasers, motion guard, unique metadata |
| `tests/http/navigation.test.ts` | registry-driven nav, drawer, footer |
| `tests/http/gates.test.ts` | publication gates, internal-link and sitemap leaks |
| `tests/http/not-found.test.ts` | real 404 status/document/links back |
| `tests/http/en-reserved.test.ts` | `/en` reserved, French prefix-free |
| `tests/http/a-propos.test.ts` | #25 institutional trame, gated claims, unique metadata |
| `tests/http/domaines.test.ts` | #22 domain index, CDC trame pages, DEV-006 omissions, gated-domain/claim absence, unique metadata |
| `tests/http/legal.test.ts` | #28 legal pages: code-owned identity/copy, cookies, retention, rights, footer links, metadata |
| `tests/http/espace-client-disabled.test.ts` | #186 disabled Espace client default: every portal/auth route 404 with no cookie/noindex, absent from sitemap/home links |
| `tests/http/espace-client-fixture.test.ts` | #185/#186 fixture portal acceptance: auth, unified 401, cookie hardening, sitemap, dossier/document scoping, downloads, sign-out, lockout |
| `tests/http/espace-client-odoo.test.ts` | #185/#186 Odoo portal acceptance against loopback JSON-2 fake: scoping, shared-only documents, bytes, 404/503, mismatch fails closed, no Odoo leak |
| `tests/http/espace-client-helpers.ts` | shared Espace client HTTP sign-in helper and fixture password |
| `tests/client-portal-source.contract.ts` | shared `ClientPortalSource` behavioural contract (org scoping, read-only, identifiers, documents, upstream failure) |
| `tests/client-portal-odoo.test.ts` | #185 Odoo provider contract/mapping/fail-closed tests against the loopback fake |
| `tests/odoo-test-server.ts` | test control client for the loopback Odoo JSON-2 fake (requests, reset, queued responses, corrupt attachment, misreported dossier id) |
| `scripts/odoo-test-server.mjs` | loopback Odoo 19+/20 JSON-2 fake: validated headers, deterministic Org A/B/empty/unavailable corpus, test control surface |
| `scripts/odoo-test-process.mjs` | shared spawn/URL-parse/timeout/stop helper for the Odoo fake (used by `scripts/test-http.mjs` and `tests/odoo-test-server.ts`); declaration in `scripts/odoo-test-process.d.mts` |
| `scripts/odoo-test-fixtures.mjs` | shared Odoo fixture content literals (expected bytes) used by the fake and both Odoo test suites; declaration in `scripts/odoo-test-fixtures.d.mts` |
| `tests/http/realisations.test.ts` | #158 index/fiche Trame: both publication states, tab switch rules, tile link/focus, text-with-media, cleared media/gallery, related fiches, metadata/sitemap, gated 404 |
| `tests/http/carrieres.test.ts` | #27 Carrières: footer-only reachability, inline openings, F-113 email gate, no form/`JobPosting`, unique metadata |
| `tests/http/seo.test.ts` | #32 canonical URL policy, approved titles/descriptions, uniqueness/bounds, OG/Twitter, head baseline, 404 metadata, gated-claim denylist |
| `tests/http/structured-data.test.ts` | #32 one JSON-LD `@graph`, Organization/WebSite/WebPage types and ids, cleared facts, gated-type/property denylists |
| `tests/http/og-card.test.ts` | #32 served 1200×630 PNG share card as the default `og:image`/`twitter:image` |
| `tests/http/robots.test.ts` | #32 production robots rules, staging posture absent in production, sitemap advertised/served |
| `tests/http/sitemap.test.ts` | #32 exact published sitemap set, canonical 200 per entry, gated-URL guards, no fake `lastmod` |
| `tests/http/legacy-urls.test.ts` | #32 table-driven 301/410/case/query/trailing-slash legacy WordPress map, no gated target, `/api`/`/admin` untouched |
| `tests/architecture.test.ts` | seam/layout/legal-ownership guards: no direct CMS import, no root `app/layout.tsx`, exactly six rubrique pages through the module with every other page explicitly gated, one copy-rule definition, legal copy code-owned; documentation integrity guards (#46/#55): one root glossary with canonical labels, tracked Référentiel + ADR-0002, explicit ADR-0002 supersession on retired CDC records, relative Markdown links resolve; runtime/base-image pinning (#111): exact `packageManager`/`engines`/`.nvmrc`, digest-pinned Dockerfile and Compose images, CI reads `.nvmrc` |
| `scripts/generate-og-card.mjs` | #32 regenerates the committed typographic 1200×630 Open Graph card |

## Extending it (later tickets)

Keep extending the HTTP suite; do not add a second runner or component tests.
For #38 the architecture guard was rewritten, not merely extended (the six
module callers, every other page explicitly gated, and one copy-rule definition
under `app/`), while the HTTP suite stayed byte-identical as the proof that no
visitor-facing byte changed.

- **Page content** (#22–#28): add test files under `tests/http/` and assert the
  served trame (headings, blocks, links) for your routes; use
  `fetchPage`, `assertCanonicalDocument`, `textOf`. Import the expectations of
  `scenarios.ts` when the public shape changes.
- **New gated route families** (#24 and later): extend `resolveRouteGate()`
  (`lib/site/route-gate.ts`), add the route's render-side `requirePublished*()`
  guard, and add the closed paths to `gatedRoutes` in
  `tests/http/scenarios.ts`. #24's `/realisations/{slug}` family is the worked
  example: a policy declaration in `lib/content/publication-decision.ts` (state
  conditions: Published revision, required page document and the
  first-published family member), a route that calls
  `requirePublishedCaseStudy()` first, and `GATED_CASE_STUDY_ROUTES` asserted in
  every scenario.
- **New scenario**: JSON file + provider map + `SCENARIOS` in the orchestrator +
  expectations block. A browser-only state also goes in `BROWSER_MATRIX`
  (`scripts/browser/run.mjs`); `p1-realisations-filter` is the model.
- **New browser assertion / snapshot**: extend `scripts/browser/checks.mjs`
  or the snapshot list in `scripts/browser/visuals.mjs`, then refresh the
  baselines only inside the pinned image with `npm run test:browser:baselines`.
  A new Playwright version means updating the playwright-core pin, the image
  in both `ci.yml` and `scripts/browser/Dockerfile`, and the baselines together.
- **Legacy redirects/410s** (#32): fetch with `redirect: "manual"` (already the
  default in `fetchPage`) and assert status and `location`, or use the
  terminal-response helper in `tests/http/legacy-urls.test.ts` when the generic
  trailing-slash normalisation may add one permanent hop.
- **Share card** (#32): `npm run og:generate` regenerates
  `public/og/hay2010-default.png` from `scripts/generate-og-card.mjs` and the
  committed Poppins TTFs; commit the result. The suite asserts the served bytes.
- Keep tests deterministic and self-cleaning: no CMS, no Postgres, no network at
  test time, no shared server outside the orchestrator. Fonts are fetched once
  at build time by `next/font` and self-hosted from then on, so visitors and
  tests never contact Google.
