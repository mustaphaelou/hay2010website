# Header — one navbar, container-query switches

> **Surface superseded 2026-12-12 (glass pass).** The solid bar and the navy
> pill are gone: the header is now one floating glass capsule
> (`components/site/site-navigation.tsx`, `.site-header-glass` in
> `app/(frontend)/globals.css`), with a masked scroll-edge blur and an opaque
> "lens" on the current rubrique. Every mechanism this record verifies is
> untouched — the `@container` switches, the CTA label and pad, the arrow
> transition, the press opacities and the no-JS fallback all still hold, and
> `tests/http/header.test.ts` still passes unchanged.

Status: **applied on the working tree** (2026-12-12), on `integ/conditioned-element`
atop `b46b5ce`. This is verification evidence, not a gate: `npm test` stays the
single HTTP suite, and the browser pass below is not wired into it.

Scope: the `good-css` pass on the shared navbar —
`components/site/site-navigation.tsx`, `components/site/site-header.tsx` and
`app/(frontend)/globals.css`. It makes the bar one three-column grid on every
route, replaces the `sm:` / `lg:` viewport ladders with `@container` queries on
the header itself, moves the CTA leading pad onto one `clamp()` token, names
`translate` in the arrow transition, and keeps press opacity outside the
reduced-motion block. The surface treatment at the time followed the page —
frosted glass over the Accueil hero, navy pill elsewhere (since replaced by the
glass capsule above) — but structure, labels, active state and hit areas no
longer differ by route.

| Item | Value |
| --- | --- |
| Audited tree | `integ/conditioned-element` @ `b46b5ce` + this working tree (the navbar change is uncommitted) |
| Next.js | 16.4.6 (App Router, Turbopack build and `next start`) |
| Tailwind CSS | 4.3.4 (`@container`, `@5xl`, `@[40rem]`, logical utilities) |
| Browser | Opera (Chromium **159.0.8154.34**) launched by `playwright-core` 1.65.1 |
| Accessibility scanner | `axe-core` 4.14.1, header scope, `wcag2a/wcag2aa/wcag21a/wcag21aa` |
| Fixture scenario | `p1` (launch state) |
| Width matrix | 320, 375, 639, 640, 768, 1023, 1024, 1280, 1440 × `/`, `/a-propos`, `/contact`, a 404 URL |

## 0. Step 0 — the HTTP gate on a production build

The handoff's Step 0 is the merge-gate check: `npm test` builds the production
app once and serves it, and the three `shell.test.ts` CSS assertions that fail
against `next dev` must pass on that bundle. It ran in an isolated copy of the
tree (`/tmp/hay2010-gate` — the working tree synced, `node_modules` cloned)
because the owner's `next dev` owns `.next` in the main checkout:

```bash
TEST_HTTP_PORT=3131 npm test
```

Result: **exit 0** — one hermetic build, all six fixture scenarios green:
**22 test files, 332 passed / 1 skipped** per scenario (`p1-gates-closed`:
314 passed / 19 skipped). The three failures were dev-only formatting
artefacts; no assertion was weakened.

The branch was then rebased onto `main` (`cc27179`), where the upstream tickets
add their own suites, and the gate was re-run on that tree: **exit 0**, 23 test
files, **394 passed / 1 skipped** per scenario (`p1-gates-closed`: 376 / 19).
The header code is identical to the audited tree; only the gate's test count
grows.

## 1. The acceptance contract

Locked before any assertion was written. Every claim names the check that can
see it — a browser-free contract test in the merge gate, or a measured browser
pass — so a green run cannot be vacuous.

| Claim | Browser-free check (`tests/http/header.test.ts`) | Browser check (`scripts/audit/header.mjs`) |
| --- | --- | --- |
| Inline nav at ≥ 64 rem of header width; trigger below | `@container (min-width: 64rem)` holds the nav `display: flex` and the trigger `display: none`; no `@media` rule at 64 rem controls either | computed `display` at every matrix width, expected from the header's measured inline size |
| CTA label switches at 40 rem of header width | `@container (min-width: 40rem)` holds the two label states; no 40 rem `@media` rule controls them | visible label state at 639/640; `Contact` at 390, `Nous contacter` at 640 |
| 200 % text still switches to the drawer | the query is on the header width, not the viewport, and no `sm:`/`lg:` nav rule remains | root `font-size: 32px`; nav hidden and trigger visible at 1024/1280/1440, row not wider than the header |
| CTA pad is fluid 16 → 20 px | `--spacing-header-cta` is the clamp and the CTA `padding-inline-start` reads it | computed `padding-inline-start` at 390 and 1440 |
| Arrow nudge animates on `translate` | the arrow's `transition-property` names `translate`, 150 ms, under `no-preference` and nowhere under `reduce` | hover: a `CSSTransition` whose `transitionProperty` is `translate` and duration is 150 ms; settled `2px -2px` |
| Press feedback under reduce | `:active` opacity rules exist outside the reduced-motion block, and not inside it | `reducedMotion: "reduce"` + mousedown: opacity 0.9 (CTA), 0.8 (badge/trigger), 0.9 (current rubrique), `scale: none` |
| No layout drift | — | no item overlap and no horizontal overflow at each matrix point; header screenshots at 1440 and 390 |
| The no-JS fallback follows the same switch | `<noscript>` block is `@container (width < 64rem)` | JS disabled: `<dialog>` is `display: block; position: static` at 390, `display: none` at 1440, and still a static block at 1440 with a 32 px root |

The 200 % claim is **header-only** on purpose: at a 32 px root the page content
still overflows (large display headings), so the audit asserts the header row
and the switch, never `document.scrollWidth === clientWidth` at page level.

Two checks extend the handoff's seven-row table rather than the claims: the
audit's no-overlap/no-overflow sweep (the last row) and the no-JS fallback. The
handoff gives no-JS a browser check in Step 3; its `<noscript>` block is the
same container query, so the contract test asserts it too. The CTA-presence
check exists because the old code shipped a CTA on the Accueil only — the label
claim is meaningless on a route with no CTA.

## 2. Browser-free contract (merge gate)

`tests/http/header.test.ts` (7 tests, run in every fixture scenario) reads the
served stylesheet and asserts the compiled mechanism at its semantic seam:
`header[data-header-variant]`, `nav[aria-label="Navigation principale"]`,
`button[aria-controls="menu-mobile"]`, the CTA carrying both label spans, and
the badge link. It asserts declarations the elements actually receive, not a
utility class list.

Helpers added to `tests/http/helpers.ts`:

- `atRuleBlocks(css, atRule)` / `containerBlocks(css)` — brace-counted at-rule
  bodies, so a declaration can be read **inside** the query that scopes it.
  `mediaBlocks` now delegates to the same parser;
- `withoutEnvironmentBlocks(css)` — the stylesheet minus every `@media` and
  `@container` block, for the "at rest" state (layered rules still apply);
- `elementStateDeclarations(css, element, ":active")` — the declarations a
  state rule gives an element. `elementDeclarations` cannot answer this: it
  matches a class plus *any* one pseudo-class, so `disabled:opacity-50` would
  otherwise win on stylesheet order over `active:opacity-80`.

Formatting is normalised before comparing (the production stylesheet is
minified, the dev one is not) and conditions are compared with whitespace
removed. This is the same false-negative class that made the three existing
`shell.test.ts` checks fail against `next dev`; the new tests pass against both
formats.

What it proves: the mechanism cannot silently revert to a `sm:` / `lg:` ladder
on the viewport — a positive `@container` assertion and a negative "no
64 rem / 40 rem `@media` rule controls these elements" assertion must both
hold. What it cannot prove: rendering, overlap, animation, focus or no-JS
behaviour. The browser pass owns those.

## 3. Browser pass — `scripts/audit/header.mjs`

The committed `scripts/audit/audit.mjs` is the #33 pass over an older tree;
running it here would replace evidence for a different commit. This focused
pass reuses `scripts/audit/lib.mjs` (`buildScenario`, `startServer`,
`writeJson`, `timestamp`, `CHROME_BIN`, `AXE_BIN`) and writes its own evidence,
so both records stay honest. It builds and serves a **production** build; the
dev server is never evidence.

```bash
CHROME_BIN=/Applications/Opera.app/Contents/MacOS/Opera \
  node scripts/audit/header.mjs
```

The switch is asserted against the header's **measured inline size**, because
the header is its own query container: a classic scrollbar (or any inset)
changes that size and the bar must follow it. On this Mac the scrollbar is an
overlay, so the measured header width equals the viewport width and the matrix
hits the thresholds exactly.

11/11 checks pass. Evidence:
[`p1-audit/header-results.json`](./p1-audit/header-results.json) and
`p1-audit/screens/header-{accueil,a-propos}-{1440,390}.png`. The JSON records
the audited commit and `dirty: true`, because the navbar change itself was still
uncommitted when the pass ran.

### Width matrix (`/`)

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

The same values hold on `/a-propos`, `/contact` and the 404 document. Across
all 36 route × width points no pair of visible items overlapped, and no
document exceeded its client width. The pad is one fluid token: the 1 rem floor
holds through 375 px, the 1.25 rem ceiling is reached at 1440 px (19.9984 px),
and the values between grow monotonically — no jump at the 640 px label switch.

### 200 % text

Root `font-size` doubled to 32 px after load; `rem` in the container query
scales with it (64 rem = 2048 px), which is the regression the change fixes.

| Width | Nav | Trigger | Header row scroll/client |
| --- | --- | --- | --- |
| 1024 | `none` | `flex` | 1024 / 1024 |
| 1280 | `none` | `flex` | 1280 / 1280 |
| 1440 | `none` | `flex` | 1440 / 1440 |

Measured on `/` and `/a-propos`; no overlap and no row overflow. This is the
claim that a viewport `lg:` ladder cannot make — see the red run below.

### Motion, reduced motion, no-JS, axe

- **Arrow**: hover runs three 150 ms transitions (background, colour, `translate`);
  the `translate` one settles at `2px -2px`. The old rule named `transform`, so
  this transition could not exist.
- **Reduced motion**: with `reducedMotion: "reduce"`, press gives opacity 0.9
  (CTA), 0.8 (badge), 0.9 (current rubrique), 0.8 (drawer trigger) and
  `scale: none` on all four. The press state is visible to a touch visitor
  without motion.
- **No-JS**: with JavaScript disabled the drawer is `display: block;
  position: static` at 390 with its 5 rubrique links in flow, and
  `display: none` at 1440. At 1440 with a 32 px root it is a static block
  again — the fallback is the same container query, so an enlarged-text
  visitor without JS still gets the links.
- **axe-core**: 0 violations on the header at 390 and 1440, on `/` and
  `/a-propos` (12 passes at mobile, 11 at desktop).

## 4. Red run on the old code

The change is uncommitted, so the red run stashes the three application files
in an isolated copy of the tree, rebuilds, and runs the same checks against the
old `lg:` / `sm:` implementation. This is what makes the green run evidence
rather than a tautology.

**Contract suite: 6/7 fail on the old code.**

| Test | Old-code failure |
| --- | --- |
| inline-size container | `container-type` is `undefined` (no container) |
| 64 rem switch | `@container (min-width: 64rem)` block count is 0 |
| 40 rem label switch | `@container (min-width: 40rem)` block count is 0 |
| fluid CTA pad | `--spacing-header-cta` is absent |
| press opacity | `:active` opacity is `undefined` on the badge |
| no-JS fallback | the block is `@media (max-width: 1023px)`, not `@container (width < 64rem)` |

The arrow test passes on the old code, and that is honest: Tailwind 4's
`transition-transform` compiles to `transition-property: transform, translate,
scale, rotate`, so the old arrow already transitioned `translate` (the new rule
just names it explicitly, with the two colours). The handoff expected the old
rule to name `transform` alone; at Tailwind 4.3.4 it does not. The claim is
still asserted as a guard against removing the motion-safe transition.

**Browser pass: 6/11 fail on the old code.** The five that pass are the ones a
viewport ladder still gets right at the default root size (nav and trigger at
1024/640, the CTA label, no overlap at 16 px, the pad, axe) — which is exactly
why the container claims need the 200 % check and the second look.

| Check | Old-code result |
| --- | --- |
| inline-size container | `containerType: "normal"` at every route and width |
| CTA present | no CTA at all on `/a-propos`, `/contact`, the 404 (the old CTA was overlay-only); the home header has one |
| CTA label follows the header | the home header passes at 16 px; the routes without a CTA cannot show either label |
| CTA pad | passes where a CTA exists; the routes without one are covered by the CTA-presence failure |
| 200 % text | at 1024/1280/1440: nav `flex`, trigger `none`; on the Accueil the row overflows (1055 / 1024 at 1024 px, 1303 / 1280, 1458 / 1440) and nav overlaps CTA |
| arrow | no CTA on `/a-propos` to animate |
| reduced-motion press | badge opacity 1 (expected 0.8), current rubrique 0.7 (expected 0.9), trigger 1 (expected 0.8); CTA not measured on that route |
| no-JS fallback | at 1440 with a 32 px root the drawer stays `display: none` |

The 200 % row is the regression in one line: with a viewport ladder the inline
nav stays visible while the text grows, overlaps the CTA and pushes the row
past the header width.

## 5. Limits

- **Support floor.** `@container` needs Safari 16+. The site already requires
  `:has()` and `@starting-style`, so the floor does not move; no
  `@supports not (container-type: inline-size)` fallback is added. If a
  Safari 15.4–15.5 target appears, the fallback is the 64 rem media query
  plus its own assertion.
- **Pixel baselines** stay deferred (spec: Testing Decisions). The recorded
  screenshots are evidence, not a regression gate.
- **This audit is release evidence, not a merge gate.** `npm test` stays
  browser-free; the header contract tests are the part that can block a merge.
- **Scrollbars.** The switch is asserted against the header width. On a
  platform with classic scrollbars the threshold is reached at a viewport
  ~15 px wider; that is the correct behaviour for a container query, and the
  evidence records the measured header width next to every state.

## 6. Evidence and reproduction

| File | Role |
| --- | --- |
| `tests/http/header.test.ts` | browser-free contract: container switches, no viewport ladder, fluid pad, translate nudge, press opacity, no-JS fallback |
| `tests/http/helpers.ts` | `atRuleBlocks` / `containerBlocks` / `withoutEnvironmentBlocks` / `elementStateDeclarations` |
| `scripts/audit/header.mjs` | focused browser pass (matrix, 200 % text, arrow, reduce, no-JS, axe, screenshots) |
| `docs/build/p1-audit/header-results.json` | measured values and per-check findings (`pass: true`) |
| `docs/build/p1-audit/screens/header-*.png` | header at 1440 and 390 on `/` and `/a-propos` |

```bash
# merge gate, with the new contract tests
TEST_HTTP_PORT=3131 npm test

# the browser pass (production build; Opera on this Mac)
CHROME_BIN=/Applications/Opera.app/Contents/MacOS/Opera node scripts/audit/header.mjs
```
