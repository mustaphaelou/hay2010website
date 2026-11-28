# Home page — CSS, component and accessibility audit

Status: **applied on the working tree** (2026-11-28). This is a review, not a
gate: `npm test` stays the single acceptance suite and was not weakened.

The changes are registered, with the clause each one touches and the numbers the
owner is being asked to accept, in
[`docs/build/change-request-homepage-css.md`](./change-request-homepage-css.md).

Scope: the Accueil route `/` — the seven CDC sections of the trame — plus the
chrome it renders on every page (header, mobile drawer, footer) and the shared
files the fixes touch: `app/(frontend)/globals.css`,
`components/ui/button.tsx`, `components/ui/separator.tsx` and `.prettierrc`.

| Item | Value |
| --- | --- |
| Audited tree | `main` @ `24510bb` + this working tree |
| Next.js | 16.4.6 (App Router, Turbopack dev and `next build`) |
| Tailwind CSS | 4.3.4 (`@theme`, `@custom-variant`, logical utilities) |
| Browser | Chrome for Testing **159.0.8154.6** (`chrome-headless-shell`, Playwright 1.65.1) |
| Accessibility scanner | `axe-core` 4.14.x (repository devDependency) |
| Viewports | 1440 × 900, 768 × 1024, 390 × 844 at DPR 2 |
| Fixture scenario | `p1` (launch state) and `p1-hero-image` (the photograph path) |

The audit mixed three passes: reading the served stylesheet, measuring the
rendered document in the browser (overflow, computed sizes, hit areas, focus
rings, hover/press/motion states), and scanning with `axe-core` over
`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa` and `best-practice`.

**Baseline before the fixes:** `axe-core` returned **0 violations** at 1440 and
390. The defects below are the ones a scanner does not see — focus contrast,
paint order, text behaviour under real content, hit areas and motion policy.

---

## 1. Findings

Severity is what a visitor loses: **P0** breaks the page or a core a11y rule,
**P1** degrades a documented brand or accessibility rule, **P2** is structure
and maintainability with a visible symptom.

| # | Sev | Finding | Evidence | Status |
| --- | --- | --- | --- | --- |
| F1 | P0 | Keyboard focus was invisible on every ink surface | 2 px `#111217` ring on `#111217` | fixed |
| F2 | P0 | CMS copy could widen the page and force a horizontal scroll | a long unbreakable title took `scrollWidth` from 375 to 812 at 390 px | fixed |
| F3 | P0 | A photograph in the hero was not veiled | with `p1-hero-image` the photo painted over the veil | fixed |
| F4 | P1 | Touch devices kept hover states | `hover:` compiled to `@media (hover: hover)` only | fixed |
| F5 | P1 | Reduced motion was enforced by a global `0.01 ms` nuke | `*{animation-duration:.01ms!important}` | fixed |
| F6 | P1 | The type scale was ~20 ad-hoc `clamp()`s, with 14 px body copy | `text-[clamp(42px,6.4vw,92px)]`, `text-[10.5px]`, `text-[14px]` | fixed |
| F7 | P2 | Section rhythm and gutters were breakpoint ladders | `py-16 md:py-24`, `px-5 md:px-10`, `min-h-[560px] md:… lg:…` | fixed |
| F8 | P2 | The repères band was a 4-column grid holding 6 facts | a 4 + 2 hole at 1440 | fixed |
| F9 | P2 | Space came from margins, and offsets from physical properties | `space-y-5`, `mt-*` chains, `border-t`, `top-0` | fixed |
| F10 | P2 | The drawer locked the page with a script and no scrollbar gutter | `document.body.style.overflow` | fixed |
| F11 | P2 | The current nav item was signalled by colour alone, and targets were 20 px | `#111217` vs `#5E6067` at 13 px | fixed |
| F12 | P2 | Five hand-rolled CTA variants and three inline icons | five CTA sites | fixed |
| F13 | P3 | `npm run format` failed on every file | `.prettierrc` pointed at `app/globals.css` | fixed |
| F14 | P3 | The stylesheet carried utilities extracted from Markdown prose | `transition-property: …` in the served CSS | fixed |

### F1 — Invisible focus on the ink bands (P0)

`@layer base` drew the one focus ring in brand ink, so it vanished on the hero,
the domain band, the engagements band and the footer — and passed `axe-core`,
which cannot see outline contrast.

Fix: the ring is drawn in `currentColor` (`outline: 2px solid currentColor;
outline-offset: 2px`, the brand's 2 px / 2 px decision), so it is light on ink
and dark on paper. Components that paint their own surface override the
*colour*, never the ring: the filled pill uses `outline-primary`, the paper pill
on the hero uses `outline-card`, the underlined links keep `currentColor`.
`Button` no longer ships `outline-none` — that class sets `outline-style: none`
and would have erased the ring on all five CTAs.

Verified: with each of the seven interactive sites focused, the ring is visible in
the screenshot (nav row on white, hero pill and secondary link on ink, domain
row on ink, footer link on ink, CTA pill on orange).

### F2 — Long CMS text widened the page (P0)

Nothing in the reset set `overflow-wrap` or `min-inline-size`, and the 12-column
intro grid plus the domain rows are flex/grid children. Replacing a domain title
with a 43-character unbreakable word pushed `document.scrollWidth` from 375 to
**812** at a 390 px viewport: a horizontal scrollbar and text outside the page.

Fix: the root carries `overflow-wrap: break-word`, and every box gets
`min-inline-size: 0` (`foundations` "The reset", added together with the existing
Tailwind preflight). Same injection after: `scrollWidth` 375, no overflowing
element.

### F3 — Paint order in the hero stack (P0)

The hero was rebuilt as one grid stack instead of three absolutely positioned
layers (`layout.md` "Stack layers with grid"). The rewrite first shipped with
the veil as a plain grid item, and it was invisible: a replaced element
(`<img>`) paints after the *backgrounds* of the blocks that follow it in the
DOM, so the photograph covered the veil however late the veil sat. Only the
`p1-hero-image` scenario shows it — with the typographic fallback there is no
image to hide the defect.

Fix: the veil and the copy carry `position: relative`, which puts them in the
positioned phase above the replaced content, in DOM order. Verified against the
photograph path: the copy side is veiled, the light side keeps the image.

### F4 — Hover outlived the pointer (P1)

Tailwind 4 emits `@media (hover: hover)` for `hover:`, so a tap on a touch
screen could leave a hover state stuck (and shadcn primitives inherit it).

Fix: `@custom-variant hover` in `globals.css` rewrites the variant to
`(hover: hover) and (pointer: fine)`. Verified in the served stylesheet (no
plain `(hover: hover)` block remains) and by hovering: the arrow slides 4 px on
a fine pointer and not at all under `prefers-reduced-motion: reduce`.

### F5 — Motion was disabled after the fact (P1)

The stylesheet ended with the common `*, ::before, ::after` rule forcing every
duration to `0.01 ms`. It is a blunter instrument than the intent: it does not
remove motion, it makes it a single frame, and it strips the colour transitions
that are not motion at all.

Fix: the hero keeps its opt-in declarations under
`prefers-reduced-motion: no-preference` plus an explicit `animation: none` under
`reduce`; the global nuke is gone. `tests/http/homepage.test.ts` already asserts
exactly this shape, and still passes.

### F6 — One type scale instead of twenty clamps (P1)

The page repeated fluid maths per heading: `clamp(42px, 6.4vw, 92px)` for the
h1, `clamp(30px,4vw,54px)` for the h2, `clamp(28px,3.4vw,46px)` for the CTA,
`clamp(30px,3.6vw,48px)` for the statement, `clamp(20px,2.6vw,32px)` for the
intro lead — every one bounded in `px`, several with a bare `vw` preferred
value. A `vw`-only preferred value ignores the reader's font-size setting and
does not grow with zoom (WCAG 1.4.4), and the maths cannot be changed in one
place.

Fix: eight `--text-*` tokens in `@theme`, with `rem` bounds and a
`rem + vw` preferred value, plus Tailwind's `--text-*--line-height`,
`--letter-spacing` and `--font-weight` so one utility carries the whole role.

| Utility | Range (390 → 1440 px) | Line-height | Tracking | Weight |
| --- | --- | --- | --- | --- |
| `text-display` | 42 → 92 | 0.94 | −0.035em | 300 |
| `text-title` | 30 → 54 | 1.02 | −0.03em | 300 |
| `text-title-sm` | 28 → 46 | 1.05 | −0.03em | 300 |
| `text-lead` | 20 → 32 | 1.3 | −0.02em | 300 |
| `text-heading` | 18 → 20 | 1.2 | −0.01em | 500 |
| `text-copy` | 15 → 17 | 1.6 | 0 | 400 |
| `text-label` | 10.5 | 1.2 | 0.2em | 600 |
| `text-meta` | 10.5 | 1.4 | 0.18em | 500 |

The ends are the values in `docs/brand/brand-direction.md` §2.3 at 390 and
1440 px, so the scale is the approved one — the ranges just interpolate
instead of stepping. Every bound is in `rem`, so all of it follows the reader's
font size. `text-copy` lifts the 14 px summaries and commitments to the 15 px
floor (§2.3 "Body text never below 15 px").

### F7 — Rhythm as tokens (P2)

`--spacing-section`, `--spacing-gutter`, `--spacing-hero`, `--container-page`
and `--header-height` replace the ladders. They generate `py-section`,
`px-gutter`, `max-w-page` and `min-h-hero` through Tailwind's theme namespaces,
so a section is one class longer than before, not shorter — but the value lives
in one place and moves continuously.

| Token | Value | Before |
| --- | --- | --- |
| `--spacing-section` | 64 → 112 px | `py-16 md:py-24` |
| `--spacing-gutter` | 20 → 40 px | `px-5 md:px-10`, hero `px-5 md:px-10` |
| `--spacing-hero` | 560 → 720 px | `min-h-[560px] md:min-h-[640px] lg:min-h-[720px]` |
| `--header-height` | 76 px | `h-[76px]` (also `scroll-padding-block-start`) |
| `--container-page` | 1440 px | `max-w-[1440px]` ×7 |

The header and the scroll offset now read the same token: `html` gets
`scroll-padding-block-start: var(--header-height)`, which was missing, so an
in-page anchor could land under the sticky bar.

### F8 — Six facts, four columns (P2)

The repères band rendered six facts in `sm:grid-cols-2 lg:grid-cols-4`: at 1440
the last row held two cards and two holes. It is now 2 / 3 columns — two clean
rows at every width — and `tabular-nums` keeps the values from shifting.

### F9 — Space between siblings, and logical properties (P2)

The intro's `space-y-5` became a flex column with `gap-5`; every `mt-*`,
`pt-*`, `border-t` and `top-0` became `mbs-*`, `pbs-*`, `border-bs` and
`inset-bs-0` (Tailwind 4.3.4 emits the block-axis utilities; verified in the
compiled CSS). `overflow-hidden` on the hero became `overflow-clip`: nothing
scrolls it, and the Ken Burns scale is clipped without creating a scroll
container.

### F10 — Drawer scroll lock without a script (P2)

`SiteNavigation` wrote `document.body.style.overflow = "hidden"` on open and
restored it on close, with no scrollbar gutter — so on a platform with a classic
scrollbar the page shifted when it locked.

Fix: `html:has(dialog:modal) { overflow: hidden }` and
`scrollbar-gutter: stable` on `:root`. The effect and its cleanup are gone; the
native dialog still owns focus, Escape and inertness. Measured: main column
width 885 px before and while open, `html` overflow `hidden` only while open,
focus inside the dialog, Escape closes and returns focus to the trigger.

### F11 — Current section is visible, and targets are 44 px (P2)

`aria-current="page"` was set, and the label only changed from `#5E6067` to
`#111217` at 13 px. The row item now carries a 1 px rule under its label, and
the drawer item is copper (`#9A5A15`, 5.04:1 on paper) — the attribute stays for
screen readers, the rule is for everyone else.

The same pass fixed the pointer targets: the row links were 20 px tall and the
text CTAs 25 px, while the drawer trigger was already 44 px. Row links get
`py-1.5` (32 px) and every button a 44 px default height, so the site's most
tapped controls no longer sit under the 24 px floor of WCAG 2.5.8 — the
horizontal spacing exception was the only thing keeping them legal before.

### F12 — ShadCN elements instead of hand-rolled markup (P2)

Every CTA on the page was a bespoke `<Link>` with its own padding, radius and
hover colour, and the drawer icons were three inline SVGs.

| Site | Before | After |
| --- | --- | --- |
| Hero primary / secondary | 2 hand-rolled links | `Button variant="inverse"` / `"link-inverse"` |
| Intro "À propos" | hand-rolled link | `Button variant="link"` |
| Réalisations CTA | hand-rolled pill | `Button variant="outline"` |
| Contact CTA | hand-rolled pill | `Button variant="default"` |
| Drawer trigger / close | hand-rolled `<button>` + inline SVG | `Button size="icon"` + Hugeicons |
| Intro rule | `<div class="h-px w-10">` | `Separator` |

`Button` is still the shadcn primitive from `components/ui/button.tsx`; it now
carries the brand's four shapes (§2.4: ink pill, paper pill, outline pill,
underlined link, plus the ink-band link), 44 px default height, press feedback
inside `motion-safe`, a named transition list instead of `transition-all`, and
the focus ring above. Icons are Hugeicons at the brand's 1.4 stroke (§2.6), with
`data-icon` so the button owns their size.

### F13 — `npm run format` was broken (P3)

`.prettierrc` pointed `tailwindStylesheet` at `app/globals.css`, which no longer
exists (the stylesheet is `app/(frontend)/globals.css`), so
`prettier-plugin-tailwindcss` threw `ENOENT` on every file. One line, and the
changed files were formatted with the plugin's class sorting.

### F14 — Utilities extracted from documentation (P3)

Tailwind's automatic content detection scans every text file in the repository,
Markdown included. The build docs quote class names as prose (`transition-all`,
`text-[clamp(…)]`), so the served stylesheet carried rules for classes no
element carries — and a `transition-[…]` written inside a code comment compiled
to `transition-property: …`, which no browser can use.

Fix: `@source not "../../docs"` and `@source not "../../.scratch"` in
`globals.css`, and the comment reworded. The built stylesheet loses 1.1 kB of
dead rules and both bogus declarations; every real utility (`text-display`,
`px-gutter`, `py-section`, `min-h-hero`, `max-w-page`, `border-bs`), the focus
ring and the capability-gated hover are still present.


---

## 2. What was deliberately not built from scratch, and what was not adopted

**Adopted from shadcn:** `Button` (retuned, see F12) and `Separator` (added with
the CLI). Both are source files in `components/ui/`, so the project owns them.

**Not adopted, with the reason:**

- **Registry blocks.** The `@shadcn` registry exposes 97 blocks; all of them are
  application shells — `dashboard-01`, `sidebar-01…16`, `login-01…05`,
  `signup-01…05`, and 70 `chart-*` examples. There is no marketing or homepage
  section (no hero, feature, pricing, footer block). Even if there were, the
  Accueil composition is a *trame* fixed by the cahier des charges and approved
  as variant A (`docs/homepage/README.md` §0), so substituting a registry block
  would be a recorded deviation, not a refactor.
- **`Sheet` for the mobile drawer.** `tests/http/navigation.test.ts` requires the
  drawer to be a native `<dialog>` (closed by default, `display: none`, inert),
  and the no-JS fallback depends on that markup: a base-ui dialog is a
  `<div role="dialog">` that only exists after hydration. The native dialog also
  gives focus trapping, Escape and inertness for free.
- **`Card`.** Brand direction §2.4: "No cards with shadows. Content is separated
  by 1 px rules, space and image crops." The domain list and the engagements are
  ruled lists, not cards. `Card` would have added a border, a radius and a
  background the design does not want — and `tests/http/homepage.test.ts` forbids
  `article` elements on this page.
- **`Badge`.** The section labels and the `01` indices are typographic micro
  labels, not status pills; the brand treats pills as CTAs only.
- **A `clamp()`-driven `auto-fit` grid for the repères.** The fact count is known
  and small; `auto-fit` would leave a hole in any row that is not divisible by
  the column count, which is the bug being fixed.
- **OKLCH for the seven brand colours.** They are the approved palette with
  recorded contrast ratios (§2.2); converting them would move approved numbers
  for no visual change. Everything *derived* from them (the hero veil, the drawer
  backdrop) is mixed with `color-mix(in oklch, …)`, so no second hard-coded
  colour exists.

## 3. Verification

| Check | Result |
| --- | --- |
| `npm run typecheck` | pass |
| `npm run lint` | pass |
| `npm test` — six fixture scenarios, each from a clean `next build` | all six pass: `p1`, `p2`, `p3`, `p1-recrutement`, `p1-hero-image` at 201 passed / 1 skipped, `p1-gates-closed` at 189 / 13 |
| `axe-core` at 1440 and 390 (WCAG 2.0/2.1/2.2 A + AA, best-practice) | 0 violations, before and after |
| Unbreakable 43-character CMS title, summary and intro lead at 390 | no overflow (was `scrollWidth` 812) |
| Focus ring, six interactive sites | visible on paper, ink and orange |
| Hover | `(hover: hover) and (pointer: fine)` only; arrow translates 4 px on a fine pointer, 0 px under `reduce` |
| Press | `scale: 0.97` inside `motion-safe` |
| Reduced motion | hero `animation-name: none`; no global duration override |
| Drawer | opens, focus moves in, page width unchanged (885 → 885), Escape closes and returns focus |
| Served stylesheet | no plain `(hover: hover)` block, no `transition-property: all`, no `0.01 ms` override, no declaration from prose (1.1 kB removed) |

After the last change (F14, CSS only) the full suite was re-run against the `p1`
build: 201 passed / 1 skipped. The other five groups had passed on the same tree
minutes earlier; F14 removes rules no template references.

Reproduce the browser half:

```bash
npm run dev -- --port 3210
# then, with the same Chromium, load http://localhost:3210/ at 1440 / 768 / 390
```

Note for anyone repeating this: `next dev` only hydrates the client when the
page is loaded from `localhost`. Loading it from `127.0.0.1` makes Next block
the dev resources (`allowedDevOrigins`), the drawer trigger stops responding,
and it looks like a regression in the navigation.

## 4. Left for follow-up

- **The other pages.** They share `globals.css` and therefore the reset, the
  focus ring, the capability-gated hover and the tokens, but they still carry
  their own sizes (`/contact` body at 14 px, `/a-propos` section headings), their
  own `space-y-*` stacks and their own `py-*` rhythm. Moving them onto the same
  tokens is a per-page ticket, not a homepage change.
- **`text-box: trim-both cap alphabetic`** on pill labels would make the pill's
  optical padding exact (Chrome 133 / Safari 18.2). It needs a `span` around the
  label of every button that carries an icon, so it wants a decision on the
  button anatomy first.
- **The hero veil is tuned against a stand-in.** `p1-hero-image` serves a fixture
  URL that is not shipped; the gradient stops were checked against a synthetic
  dusk frame. Re-check the four stops once a licensed 2400 px frame exists — the
  brief asks for dark negative space on the copy side, which may allow a lighter
  veil.
- **`scrollbar-gutter: stable`** reserves 15 px on platforms with classic
  scrollbars (headless Chromium, Windows, Linux). It is what makes the drawer
  lock shift-free; on a page that always scrolls it costs nothing.
- **Container queries** for the domain rows are not needed at one column count;
  they would be the move if the list ever sits in a narrower slot.
