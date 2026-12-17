# Header — the solid bar, with container-query switches

Status: **record**, regenerated 2026-12-14 for ticket #136 (ADR-0007, trame §2).
It supersedes the glass-pass note that headed this file on 2026-12-12; the
glass-capsule design record and its screenshots stay in
[`glass-header.md`](./glass-header.md) as history (`superseded`). This is
verification evidence, not a gate: `npm test` stays the single HTTP suite and
the browser pass below is not wired into it.

| Item | Value |
| --- | --- |
| Audited tree | `ticket/136-solid-bar` @ `b9e4d21c4e7dfc4d592279e80309723b582a1702` (dirty: `false`) |
| Next.js | 16.5.1 (App Router, Turbopack build and `next start`) |
| Tailwind CSS | 4.3.5 (`@container`, `@5xl`, `@[40rem]`, logical utilities) |
| Browser | Google Chrome (Chromium **159.0.8154.59**) launched by `playwright-core` 1.66.0 |
| Accessibility scanner | `axe-core` 4.14.1, header scope, `wcag2a/wcag2aa/wcag21a/wcag21aa` |
| Fixture scenario | `p1` (launch state) |
| Width matrix | 320, 375, 639, 640, 768, 1023, 1024, 1280, 1440 × `/`, `/a-propos`, `/contact`, a 404 URL |
| Run | `2026-12-14T22:10:27Z` on port 3136 (Chrome debug port 9136) |

## 1. The acceptance contract

Every claim names the check that can see it — a browser-free contract test in
the merge gate, or a measured browser pass — so a green run cannot be vacuous.

| Claim (trame §2 / #136) | Browser-free check (`tests/http/identity-contract.test.ts`, `tests/http/header.test.ts`) | Browser check (`scripts/audit/header.mjs`) |
| --- | --- | --- |
| Solid, edge-to-edge bar on `--color-surface`; no glass | header `background-color` is exactly `var(--color-surface)` with no `background-image`, and sticky on `/`, `/a-propos`, `/contact`; glass classes, `--header-inset`, `--shadow-lens`, `--shadow-cta`, `hero-overlay` and the reduced-transparency block are absent from the served CSS | computed `background-color: rgb(255, 255, 255)`, `background-image: none`, `backdrop-filter: none`, 0 glass nodes at all 36 matrix points |
| Sticky on every route, the homepage hero included | `position: sticky` on the homepage too, with `data-header-variant="solid"` and no `hero-overlay` branch | `position: sticky`, `top: 0` at rest and after scroll on `/` and `/a-propos` at 390/1440 |
| 4.75 rem (76 px) tall | `--header-height: 4.75rem` and the content row `height: var(--header-height)` | header box 76 px at every matrix point and after the scroll state, at rest and at 200 % text |
| Hairline only after scroll | the only hairline rule is `header[data-header-variant="solid"][data-scrolled]::after`, 1 px, `var(--color-line)`; the rest state has no border/shadow and no `data-scrolled`; the contrast path is still served | `::after` content `none` at rest; after scroll content `""`, height `1px`, width = header width, `rgb(222, 221, 213)`; absent again after scrolling back; header stays 76 px and top 0 |
| Flat paper active Rubrique | container-query tests unchanged; active link class reads the paper surface | computed background `rgb(247, 246, 241)`, navy text `rgb(15, 32, 63)`, `box-shadow: none` at every non-404 matrix point |
| Container switches and fluid CTA pad survive | `@container (min-width: 64rem)` nav/trigger and `@container (min-width: 40rem)` CTA label, no matching `@media` ladder; `--spacing-header-cta` clamp | 36/36 matrix points: nav/trigger follow the header's measured width; CTA label and pad follow; see §4 |
| 200 % text still switches to the drawer | the queries are on the header width, not the viewport | root 32 px: nav `none`, trigger `flex`, row = viewport at 1024/1280/1440, no overlap |
| Focus ring, skip link and focus order | skip link is the document's first focusable (canonical shell suite); focus ring comes from the global `:focus-visible` | keyboard order skip link → header controls in DOM order → main; 2 px solid ring, 2 px offset on every step; drawer traps focus, Escape returns it to the trigger |
| The no-JS fallback survives | `<noscript>` block is `@container (width < 64rem)` | JS disabled: dialog is block/static at 390; `none` at 1440; block/static again at 1440 with a 32 px root |
| No overflow, no CLS | — | no item overlap and no horizontal overflow at every matrix point (incl. 1280 and 1440); CLS 0 before and after the scroll state at 390/1440 |
| axe stays clean | — | 0 header violations on `/` and `/a-propos` at 390 and 1440 |

## 2. Browser-free contract (merge gate)

The header half of `tests/http/identity-contract.test.ts` (ADR-0007, trame §2/§6)
reads the served stylesheet and fails if the bar becomes translucent again or
its height changes: header `background-color` must be the literal
`var(--color-surface)` (a `color-mix` tint or any `background-image` fails),
`position` must be `sticky`, no `backdrop-filter` (or `-webkit-` prefixed form)
may sit on the header or any descendant, the glass hooks may not be served, and
`--header-height` must be `4.75rem`. This is the contract that #136 adds because
`e946589` replaced the ratified solid bar with the glass capsule without a test
turning red.

`tests/http/header.test.ts` adds the solid-bar contract at the same HTTP seam:

- the same `solid` sticky bar on `/`, `/a-propos` and `/contact` — no
  `data-header-variant="hero-overlay"` branch, no absolute overlay;
- `background-color: var(--color-surface)`, no `backdrop-filter`, no glass pane;
- the glass classes (`site-header-glass`, `site-header-scrim`), the deleted
  tokens (`--header-inset`, `--shadow-lens`, `--shadow-cta`), the hero-overlay
  selector and the reduced-transparency block are absent from the served CSS;
- the content row's height is `var(--header-height)` (4.75rem token);
- the only hairline rule is keyed on `[data-scrolled]`, is 1 px and uses
  `var(--color-line)`, while the first paint has no `data-scrolled`, no border
  and no bar shadow;
- the `prefers-contrast: more` path is still served and keeps its ink outline.

All four existing container-query contract tests (inline-size container, 64 rem
nav/trigger switch, 40 rem CTA label switch, no viewport ladder), the fluid CTA
pad, the translate arrow nudge, the press opacities and the no-JS fallback
assertions are unchanged and still green. No assertion was deleted to make a
page pass.

## 3. Browser pass — `scripts/audit/header.mjs`

The focused pass reuses `scripts/audit/lib.mjs` (`buildScenario`, `startServer`,
`writeJson`, `timestamp`, `CHROME_BIN`, `AXE_BIN`), builds and serves a
**production** build (never the dev server) and writes its own evidence so both
records stay honest:

```bash
CHROME_BIN="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  AUDIT_HTTP_PORT=3136 AUDIT_DEBUG_PORT=9136 \
  node scripts/audit/header.mjs
```

**15/15 checks pass** (the 11 container-query checks kept from the previous
record, one new solid-bar matrix check, one active-pill check, one scroll-state
check and one focus check). Evidence:

- [`p1-audit/header-results.json`](./p1-audit/header-results.json) — every
  measured value and per-check findings (`pass: true`);
- `p1-audit/screens/header-{accueil,a-propos}-{1440,390}.png` — the solid bar on
  the homepage and an inner page, at rest.

### Solid bar and the scroll hairline

Measured with computed style on `/` and `/a-propos` at 390 and 1440: the header
is `position: sticky`, 76 px tall, `rgb(255, 255, 255)` background with
`background-image: none` and `backdrop-filter: none`; it sits at `top: 0` both
at rest and after `window.scrollTo(0, 600)`. At rest
`getComputedStyle(header, "::after").content` is `none`. After scroll the
`[data-scrolled]` attribute is present and the hairline computes to
`content: ""`, `height: 1px`, width equal to the header (390/1440) and
`rgba(222, 221, 213)` → `rgb(222, 221, 213)` — `--color-line`. Scrolling back to
0 removes the attribute and the hairline again; the bar stays 76 px and never
moves (`top: 0`), so the state costs no layout shift (CLS 0 in both states).

On the homepage the hero stage starts at `top: 76` — the sticky bar's bottom —
and measures 900 px high in the 900 px viewport at both 390 and 1440: it is the
same `max(35rem, 100svh)` hero, now composed below the solid bar. The hero copy
starts at 317.5 px (390) / 330.66 px (1440), below the bar; the overlay-era
`--header-height` top padding is gone. The active Rubrique computes to a flat
paper pill: `background-color: rgb(247, 246, 241)`, `color: rgb(15, 32, 63)`,
`box-shadow: none`.

All 36 matrix points (9 widths × `/`, `/a-propos`, `/contact`, the 404 URL) have
a sticky 76 px white surface with no blur, no glass node, no overlap and no
horizontal overflow; the page's `scrollWidth` equals its `clientWidth` at 1280
and 1440 (and at every other width).

### Width matrix (`/`; the same values hold on the other three routes)

| Viewport / header width | Nav display | Trigger display | CTA label shown | CTA pad |
| --- | --- | --- | --- | --- |
| 320 | `none` | `flex` | `Contact` | 16.00 px |
| 375 | `none` | `flex` | `Contact` | 16.00 px |
| 639 | `none` | `flex` | `Contact` | 16.9466 px |
| 640 | `none` | `flex` | `Nous contacter` | 16.9504 px |
| 768 | `none` | `flex` | `Nous contacter` | 17.4381 px |
| 1023 | `none` | `flex` | `Nous contacter` | 18.4096 px |
| 1024 | `flex` | `none` | `Nous contacter` | 18.4134 px |
| 1280 | `flex` | `none` | `Nous contacter` | 19.3888 px |
| 1440 | `flex` | `none` | `Nous contacter` | 19.9984 px |

The switch is asserted against the header's **measured inline size**, because
the header is its own query container. On this Mac the scrollbar is an overlay,
so the measured header width equals the viewport and the matrix hits the
thresholds exactly. The pad is one fluid token: its 1 rem floor holds through
375 px, its 1.25 rem ceiling is reached at 1440 px (19.9984 px), and the values
grow monotonically through the 640 px label switch.

### 200 % text

Root `font-size` doubled to 32 px after load; `rem` in the container query
scales with it (64 rem = 2048 px). On `/` and `/a-propos`:

| Width | Nav | Trigger | Header row scroll/client |
| --- | --- | --- | --- |
| 1024 | `none` | `flex` | 1024 / 1024 |
| 1280 | `none` | `flex` | 1280 / 1280 |
| 1440 | `none` | `flex` | 1440 / 1440 |

No overlap and no row overflow; the bar stays 76 px at the default matrix (the
200 % text run is header-only for overflow, as before, because page-level
content still scales).

### Focus, no-JS, motion, axe

- **Focus order.** From the top of `/a-propos` at 1440: skip link → HAY2010
  badge → Accueil → À propos → Domaines d’activité → Réalisations → Contact →
  Nous contacter → main. At 390 the hidden inline nav is skipped: skip link →
  HAY2010 badge → Nous contacter → « Ouvrir le menu ». Every step is
  `:focus-visible` with a solid 2 px outline at 2 px offset and a visible box.
  Opening the drawer puts focus inside it (on its HAY2010 link); Escape closes
  it and returns focus to the trigger.
- **No-JS.** With JavaScript disabled the drawer is `display: block;
  position: static` at 390 with its 5 rubrique links in flow, and `display: none`
  at 1440; at 1440 with a 32 px root it is a static block again (5 links).
- **Motion.** Hovering the CTA runs three 150 ms transitions (background,
  colour, `translate`), with the arrow settling at `2px -2px`. With
  `reducedMotion: "reduce"`, press gives opacity 0.9 (CTA), 0.8 (badge), 0.9
  (current Rubrique), 0.8 (drawer trigger) and `scale: none` on all four.
- **axe-core.** 0 violations on the header at 390 and 1440, on `/` and
  `/a-propos` (12 passes each at mobile, 11 each at desktop).

## 4. Red run on the glass code

The contract tests were written before the implementation. On `5337413` — the
last glass-capsule tree — the p1 suite failed **5 new tests**: the solid sticky
bar is `absolute` on `/`; the glass classes, tokens and hero-overlay selector
are served; the row's `height` is not `var(--header-height)`; the
`[data-scrolled]` hairline rule does not exist; and the identity contract's
header half reads `position: absolute`. The identity contract's
`--header-height: 4.75rem` assertion passed on that tree, as expected: the token
was already 4.75rem and the drift was the material, not the height.

After the change the same suite is green: **32 test files, 560 passed / 1
skipped** in the p1 scenario (the same 1 skip as the previous records).

## 5. Limits

- **Support floor.** `@container` needs Safari 16+. The site already requires
  `:has()` and `@starting-style`, so the floor does not move; no
  `@supports not (container-type: inline-size)` fallback is added.
- **Pixel baselines** stay deferred (spec: Testing Decisions). The recorded
  screenshots are evidence, not a regression gate.
- **This audit is release evidence, not a merge gate.** `npm test` stays
  browser-free; the header contract tests are the part that can block a merge.
- **Scrollbars.** The switch is asserted against the header width. On a
  platform with classic scrollbars the threshold is reached at a viewport
  ~15 px wider; that is the correct behaviour for a container query, and the
  evidence records the measured header width next to every state.
- **`prefers-contrast: more`** is asserted from the served CSS (the solid bar
  keeps its ink outline and ink hairline) but is not emulated in the Chromium
  pass.

## 6. Evidence and reproduction

| File | Role |
| --- | --- |
| `tests/http/identity-contract.test.ts` | served-CSS identity contract: type half + header half (sticky, solid surface, no backdrop-filter, 4.75rem) |
| `tests/http/header.test.ts` | browser-free solid-bar contract + the unchanged container-query, pad, arrow, press and no-JS contract |
| `tests/http/helpers.ts` | `atRuleBlocks` / `containerBlocks` / `withoutEnvironmentBlocks` / `elementStateDeclarations` |
| `scripts/audit/header.mjs` | focused browser pass: matrix, solid bar/hairline, 200 % text, focus, arrow, reduce, no-JS, axe, screenshots |
| `docs/build/p1-audit/header-results.json` | measured values and per-check findings (`pass: true`) |
| `docs/build/p1-audit/screens/header-*.png` | header at 1440 and 390 on `/` and `/a-propos` |
| `docs/build/glass-header.md` | historical glass design record (`superseded`) |

```bash
# merge gate, with the new contract tests
TEST_HTTP_PORT=3136 npm test

# the browser pass (production build; Google Chrome on this Mac)
CHROME_BIN="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  AUDIT_HTTP_PORT=3136 AUDIT_DEBUG_PORT=9136 node scripts/audit/header.mjs
```
