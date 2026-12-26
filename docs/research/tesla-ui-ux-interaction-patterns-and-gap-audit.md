# tesla.com — interactive UI/UX patterns and HAY2010 gap audit

**Last updated:** 2026-12-25
**Audited commit:** `efab8ca` (`feat/showcase-card-carousel`)
**Companions:** [structure, typography and design](tesla-com-structure-type-and-design.md) (2026-12-12) · [block vocabulary, card anatomy and minimal UI/UX](tesla-layout-blocks-and-minimal-ui.md) (2026-12-13)
**Scope guard:** Read-only inspiration research for HAY2010. No Tesla copy, image, code, font file or stylesheet is reproduced or added to this repository. Only short UI labels (e.g., `Order Now`, `Learn More`) and CSS class/token identifiers are quoted as primary evidence. No code, test, spec or ADR was modified to produce this record.

This report extends the two earlier dossiers from *static layout and typography* into **interactive UI and UX mechanics** — header sheets, forms, configurator split layouts, sticky actions, overlays, feedback primitives, account sign-in minimalism and touch ergonomics — and audits HAY2010's current implementation at `efab8ca` against [ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md), [ADR-0009](../adr/0009-tesla-like-redesign.md), [ADR-0011](../adr/0011-espace-client.md), [ADR-0012](../adr/0012-image-led-card-system.md), [ADR-0013](../adr/0013-required-card-browser-gate.md) and [the Tesla-like trame specification](../spec/tesla-like-trame.md).

## TL;DR

- **Previously unverified bundles resolved.** Unlike the 2026-12-12 and 2026-12-13 dossiers, this run retrieved Tesla's live `header.bundle.css` (`200`, 25,728 B) and `design-system/9.x/index.css` (`200`, 334,127 B) directly from `digitalassets.tesla.com`, plus Wayback CSS captures for the `/model3/design` configurator (`101,573 B` gz), `/drive` scheduling flow (`4,089 B` gz) and `auth.tesla.com` sign-in SPA (`42,770 B` gz) [S4]–[S9].
- **Tesla's interactive grammar is built from a small, consistent TDS layer.** Filled `#f4f4f4` inputs (`min-block-size: 40 px`, `12 px` inline indent, `4 px` radius, **16 px font below 600 px** to block iOS auto-zoom), `2 px solid #8e8e8e` focus outlines, `0.33 s` control transitions, `0.5 s cubic-bezier(0.5, 0, 0, 0.75)` overlays/sheets with `blur(4 px)` backdrops, and zero full-page spinner use in marketing content [S3]–[S5].
- **HAY2010 is already ahead of Tesla on several touch, accessibility and card-carousel details.** At `efab8ca`, HAY2010 ships 44 px minimum buttons/inputs (vs Tesla's 40 px), explicit `(hover: hover) and (pointer: fine)` gating, a native `<dialog>` drawer with `@starting-style` + safe-area insets + `<noscript>` fallback, shape-preserving skeletons (`DossierListSkeleton`), inline `role="status"` copy confirmation (`ContactCopyButton`), stacked mobile tables (`md:hidden`) and a keyboard-accessible `CardCarousel` with zero autoplay ([ADR-0012](../adr/0012-image-led-card-system.md)) [S1].
- **Five concrete, high-leverage UI/UX gaps remain:**
  1. **iOS input zoom & flat-input parity** (`components/ui/input.tsx`): `text-sm` (14 px) at all widths triggers iOS Safari zoom on `/espace-client/connexion` and any future `/contact` form; inputs also use bordered white rather than Tesla's filled `#f4f4f4` control surface.
  2. **Sign-in visual minimalism** (`components/client/client-sign-in-form.tsx`): wraps the form in a bordered white `Card` with lock eyebrow + header + description + footer divider, busier than `auth.tesla.com`'s borderless centered `_wrapper_cxc8f_1` layout.
  3. **Secondary button weight & focus-visible contrast on filled controls** (`components/ui/button.tsx`, `components/ui/input.tsx`): light-band secondary uses a subtle `1 px border-ink/25` rather than Tesla's crisper `#171a20` outline; `Input` omits `text-base sm:text-sm` and a unified filled focus transition.
  4. **In-page orientation on long Domaine/fiche pages** (`components/domaines/domaine-page.tsx`, `components/realisations/project-fiche.tsx`): no scroll-threshold sticky section/CTA bar (Tesla's `tcl-permanent-cta` / `.drive-sticky-bar` pattern) or sticky table header for longer Espace client lists.
  5. **Minor touch-target & doc-comment drift**: footer links drop to `36 px` (`sm:min-h-9`) above 640 px and the drawer mailto link has no `44 px` target; stale `ADR-0007` / `4.75 rem` / `orange CTA` comments linger in `app/(frontend)/globals.css`, `components/site/site-header.tsx` and `components/domaines/domaine-page.tsx`.
- **Patterns explicitly rejected:** mega-menu, transparent-over-hero header, full-screen spinner loader (`.tds-loader`), dark toast stack (`.tds-toast-container`), autoplay hero carousels, horizontal-only mobile comparison tables, e-commerce configurator/checkout chrome, hidden single-row legal footer, `14 px` body copy and proprietary Universal Sans.

## 1. Evidence base and access log

All fetches ran on **2026-12-25** using raw Wayback (`id_`) snapshots, Wayback CDX queries and unblocked `digitalassets.tesla.com` endpoints. Where a resource was gzip-compressed on disk, both raw and decompressed sizes are noted.

| Ref | Target | Snapshot / Date | HTTP | Bytes (raw / decoded) | Notes |
|---|---|---|---:|---:|---|
| [S1] | `assets-tcl.tesla.com/tcl-react/1.22.3/tcl-react.umd.css` | Wayback `2026-08-02` | `200` | 249,910 / 249,910 | 2,043 rules; card, tab-switch, specs/comparison tables, 0 `prefers-reduced-motion` rules |
| [S2] | `assets-tcl.tesla.com/tcl-react/1.26.11/tcl-react.umd.css` | Wayback `2026-09-01` | `200` | 291,388 / 291,388 | 2,320 rules; adds 5 `prefers-reduced-motion: reduce` rules vs 1.22.3 |
| [S3] | `www.tesla.com/assets/css/css_0JIGzqDC...css` (`delta=0&language=en`) | Wayback `2026-11-10` | `200` | 449,799 / 449,799 | 2,812 rules; full `--tds-*` token set, forms, modal, tooltip, toast, loader, stepper, tabs, header, accordion, permanent CTA |
| [S4] | `digitalassets.tesla.com/discovery-tesla-com/raw/upload/header.bundle.css` | Live `2026-12-25` | `200` | 25,728 / 25,728 | Resolves previously unverified `.dx-mega-menu*` grid, blur, slide and dark/light header tokens |
| [S5] | `digitalassets.tesla.com/tesla-design-system/raw/upload/design-system/9.x/index.css` | Live `2026-12-25` | `200` | 334,127 / 334,127 | Current TDS 9.x bundle referenced by `/drive`; confirms token stability and global reduced-motion kill switch |
| [S6] | `www.tesla.com/app-assets-configurator/app-find-my-tesla/dist/css/main.c6f57efc...min.css` | Wayback `2025-02-01` | `200` | 101,573 / gz | Configurator split-screen grid (`option-widget`, `aside-footer`, `tds-shell-footer`) |
| [S7] | `auth.tesla.com/assets/index-DVCZPtH_.css` | Wayback `2026-04-12` | `200` | 42,770 / 297,744 | Auth SPA stylesheet: TDS base + `_wrapper_cxc8f_1`, OTP, MFA factor picker, password checklist, fullscreen error |
| [S8] | `cua-test-drive-ui.tesla.com/assets/web-aKREqdpK.css` | Wayback `2025-02-23` | `200` | 4,089 / gz | `/drive` flow CSS: `.drive-sticky-bar`, `.select-with-image__asset`, `.splash-screen`, `.schedule__container` |
| [S9] | `www.tesla.com/sites/default/files/css/css_WR2kdehG...css` | Wayback `2026-08-01` | `200` | 2,649 / 10,952 | Support Drupal theme fragment (legacy datepicker/comments rules) |
| [S10] | `www.tesla.com/drive` | Wayback `2025-02-26` | `200` | 17,137 / 79,080 | HTML shell (`#drive-app-root`); confirms TDS 9.x + `header.bundle.css` + `web-aKREqdpK.css` |
| [S11] | `www.tesla.com/model3/design` | Wayback `2025-02-01` | `200` | 124,176 / 852,123 | Configurator HTML shell (`#root`, `coin-order coin-reloaded`) |
| [S12] | `www.tesla.com/modely/design` | Wayback `2025-01-14` | `200` | 682,206 / 682,206 | Alternate configurator HTML shell (`app-assets-coinorder`) |
| [S13] | `auth.tesla.com/` | Wayback `2026-04-12` | `200` | 594 / 1,200 | Minimal SPA shell (`<div id="root"></div>`, Akamai bot scripts) |
| [S14] | `www.tesla.com/solarpanels` | Wayback `2025-03-05` | `200` | 354,347 / 1,063,932 | Energy HTML (`tcl-specs-table`, `tcl-tab-list`, `tcl-permanent-cta`, `tcl-layout__aside`) |
| [S15] | `www.tesla.com/powerwall` | Wayback `2025-01-24` | `200` | 351,848 / 1,053,747 | Energy HTML (`tcl-specs-table`, `tcl-tab-list`, `tcl-permanent-cta`, `tcl-icon-table-tooltip`) |
| [S16] | `www.tesla.com/support` | Wayback `2026-08-13` | `200` | 139,544 / 139,544 | Server-rendered Drupal 7 support page (`#support-search-input`, legacy `.login-form`, `tds-site-header--dark`) |
| [S17] | Wayback CDX queries (`drive`, `model3/design`, `modely/design`, `auth.tesla.com`, `solarpanels`, `powerwall`, `support`) | `2025-01` → `2026-12` | `200` | 407–1,027 | Latest usable captures confirmed up to `2026-08-13` (`model3/design`, `support`, `auth.tesla.com`); `auth.tesla.com/en_us/oauth2/v1/authorize*` returned `503` ("Temporarily Offline") |

### Explicitly unverified (dead ends & runtime-only gaps)

- **Post-login Tesla Account dashboard DOM & CSS:** behind authentication and Akamai bot management; not retrievable from Wayback or public CDNs.
- **JS-rendered runtime states inside `/drive` and `/model3/design`:** both ship empty root containers (`#drive-app-root`, `#root`) [S10][S11]; exact DOM focus traps, ARIA live announcements, validation triggers and keyboard arrow-key handlers in React are **unverified**.
- **`auth.tesla.com/en_us/oauth2/v1/authorize*` CDX listing:** Wayback returned `503` ("Internet Archive: Temporarily Offline") [S17]; only the root `auth.tesla.com/` SPA shell and its CSS bundle were verified [S7][S13].
- **Header mega-menu JS behaviour:** `.dx-mega-menu*` CSS rules are now verified [S4], but Escape/focus-trap/hover-intent delay JS inside `header.bundle.js` was not executed or audited.
- **Live `www.tesla.com` pages:** unchanged from 2026-12-12/13 (Akamai `403` blocked).

## 2. Navigation, header and sheet UX

### Header bar and hero-overlay variants
- **Height & sticky mechanics:** `--tds-site-header--height: var(--tds-size--7x)` (**56 px**), `.tds-site-header--sticky { position: sticky; top: 0; }`, three-slot flex row (`.tds-align--start`, `.tds-align--center`, `.tds-align--end`) with `min-inline-size: 240 px` on the outer slots in `header.bundle.css` (adjusted to `230 px` for `fr_ch` / `it_ch` to accommodate longer Romance-language labels) [S3][S4].
- **Transparent-over-hero vs solid:** `header.bundle.css` defines `.tds-menu-header-transparent--dark` and `.tds-menu-header-transparent--light` (`position: absolute` on `#tds-site-header-wrapper`), swapping `--tds-nav-item--color` between `#171a20` and `#f4f4f4` / `#fff`, plus `--tds-pill--blur-color` (`hsla(0,0%,0%,0.05)` vs `hsla(0,0%,100%,0.2)`), and even mobile-inversion modifiers (`.tds-o-header--invert-on-mobile`) [S4]. On scroll-stuck internal headers, `.tds-site-header--internal.tds-site-header--sticky.tds-site-header--stuck` restores an opaque `var(--tds-theme-background)` [S3].
- **Hover state:** `.tds-site-nav-item.tds--hovered` and `.dx-nav-item-card:hover` apply `backdrop-filter: blur(16 px)` (`--tds-blur--button`) over `--tds-theme-background-container-alt` (`rgba(0,0,0,0.05)`) with `transition: color .33s ease, background-color .33s ease` [S3][S4].

### Mega-menu top-sheet & backdrop
- **Desktop (`≥1200 px`):** `.tds-site-header-panel` becomes a top sheet (`bottom: auto; max-block-size: 90dvh; transition: .5s cubic-bezier(0.5, 0, 0, 0.75)`), resting off-axis at `translateY(-96 px)` when closed; inner `.dx-mega-menu-panel-content` caps at `max-width: 1799 px`, centres horizontally and fades in with a staggered **0.2 s delay** (`.active { transition: opacity .3s ease .2s }`), while product cards translate from `translateY(-16 px)` to `0` over `.5s` [S3][S4].
- **Grid choreography:** 4-column product grid (`grid-column: 3/11`) or 3/4-column products + `1 px` vertical `.dx-mega-menu-panel-divider` (`grid-column: 9/10`) + secondary link list (`grid-column: 10/12`), with `count-1`, `count-2`, `count-3` column-recentering rules [S4].
- **Backdrop blur:** `.tds-site-header-panel[open] + .tds-modal-backdrop` (`display: block; z-index: 480; transition-delay: .25s`) animates `--tds-modal-backdrop--opacity: 0 → 0.3` and `backdrop-filter: blur(0) → blur(4px)` over `0.5s ease` [S3].

### Mobile full-screen sheet & sticky sidebar
- **Mobile (`<1200 px`):** `.tds-site-header-panel` fills `100% × 100dvh` (`border-radius: 0; z-index: 490`), hiding `.tds-modal-backdrop` completely (`display: none`) and using a dedicated header with `min-block-size: 80 px` plus back-chevron drill-down (`.dx-mega-menu-back`) [S3][S4].
- **Support/internal sidebar:** `.tds-sidenav--sticky` pins to `top: var(--tds-site-header--height)` with `max-block-size: calc(100vh - var(--tds-shell-header-height))`, `overflow-y: auto` and `200 px` inner width (plus padding); nested groups indent by `8 px` per level (`--tds-size--1x`, `--2x`, `--3x`), and `.tds-site-nav-items--vertical .tds-site-nav-item` uses `outline-offset: -2px` so keyboard focus rings are never clipped by `overflow-y` [S3].

### HAY2010 comparison
HAY2010 intentionally **rejects** both the mega-menu and transparent-over-hero header ([ADR-0009](../adr/0009-tesla-like-redesign.md), [Référentiel éditorial](../spec/referentiel-editorial.md)). Its `components/site/site-navigation.tsx` keeps a solid white 56 px sticky bar, scroll-activated `1 px` hairline (`[data-scrolled]`), flat `bg-paper` active chip, native `<dialog>` drawer (superior native top-layer/Escape/focus-return vs Tesla's custom `z-index: 1000000` dialog override), safe-area padding, `240 ms / 160 ms` transitions and `<noscript>` fallback. Two small details to note: desktop nav items extend their 36 px box to a 44 px hit area via `after:-inset-y-1`, whereas the drawer's inline `mailto:` link lacks `min-h-11`, and desktop footer links use `sm:min-h-9` (36 px).

## 3. Forms, consultation and configurator UX

### TDS form tokens & controls
Extracted verbatim from `tesla-ds-en.css` [S3] and cross-checked in `tds-9x.css` [S5]:

| Control / Property | Tesla TDS value | Source |
|---|---|---|
| Input container (`.tds-form-input--default`) | Filled `#f4f4f4` (`--tds-theme-background-container`), `4 px` radius (`--tds-border-radius--pill`), `min-block-size: 40 px` (`--tds-height--pill`), `padding: 0 12 px` (`--tds-form--indent`), inset `1 px` matching shadow | [S3] |
| Inside grey cards / dark modals | Auto-inverts input fill to `var(--tds-theme-background)` (white) or `--tds-theme-background-container-alt` so the field always contrasts with its parent | [S3] |
| Mobile font size (`≤599 px`) | `--tds-form-input--font-size: var(--tds-size--2x)` (**16 px**) — prevents iOS Safari zoom on focus; desktop inherits `14 px` | [S3] |
| Text / select / textarea | Transparent inner field (`appearance: none`), `font-weight: 500`, `text-overflow: ellipsis`; textarea `min-block-size: 120 px` (`calc(var(--tds-height--pill)*3)`), `resize: none` | [S3] |
| Labels & vertical gap | `--tds-form--gap: 24 px` between fields; `8 px` between label and input; label indented `12 px` to align with input text, colour `#5c5e62`, `font-weight: 500` | [S3] |
| Checkbox / radio (`.tds-form-input-choice`) | `24 × 24 px` visual box (`--tds-height--choice`), `1 px` inset border; checkbox `16 px` check + `2 px` radius (supports `:indeterminate`); radio `10 px` dot + full circle | [S3] |
| Option cards (`.tds-form-input--option`) | Card-style selectable radio/checkbox: checked state switches border to `3 px` (`--tds-border-width--large`) `--tds-theme-primary` (`#3e6ae1`) | [S3] |
| Toggle switch (`.tds-switch-toggle`) | `56 × 32 px` default (`--tds-size--7x × --4x`), `40 × 24 px` dense, optional built-in accessibility bar/circle glyphs (`--a11y-indicators`) | [S3] |
| Focus state | `:focus-within` sets `1 px` `--tds-theme-border` hairline; keyboard mode (`.tds--indicate-focus`) adds `outline: 2 px solid #8e8e8e` (`--tds-outline--focus`) | [S3] |
| Validation / error (`.tds-form--error`) | Sets `--tds-form-feedback--color` and `--tds-form-input--border-color` to `--tds-theme-secondary-negative` (`#b74134`, `red-10`); **hides helper text** and promotes `.tds-form-feedback-text` to `font-weight: 500`, start-aligned (`12 px`) | [S3] |

### Consultation & booking flow (`/drive`)
From `web-aKREqdpK.css` [S8]:
- **Layout grid:** `.drive-grid` centres flows via `.drive-grid__row--one-col` (`2/-2`), `--two-col` (`3/-3`) or `--three-col` (`4/-4`), collapsing to `1/-1` below `900 px`.
- **Two-column scheduling:** `.schedule__container` pairs equal columns (`flex: 1`, `24 px` gap) and reverses order on mobile (`flex-direction: column-reverse`) so selection precedes info.
- **Image crossfade on selection:** `.select-with-image__asset` transitions inactive options to `opacity: 0; filter: blur(8px); transform: scale(1.05)` and active to `opacity: 1; blur(0); scale(1)`.
- **Persistent sticky bottom bar:** `.drive-sticky-bar` docks to `bottom: 0` with `box-shadow: 0 -8px 8px #0000001a`, `padding: 16 px 48 px` desktop (`16 px 24 px` mobile), rounded top corners on mobile (`8 px`), sliding out with `transform: translateY(100%)` under `no-preference` and **fading via `opacity: 0` under `prefers-reduced-motion: reduce`** [S8].
- **Confirmation screen:** `.lead-capture-confirmation` centres a green checkmark icon (`--tds-color-green`), message and two action cards side-by-side on desktop (zero redirect).

### Configurator split-screen layout (`/model3/design`, `/modely/design`)
From `main.c6f57efc2366ec0c14a5.min.css` [S6]:
- **Desktop split grid:** `.option-widget` uses `grid-template: "main aside" 1fr / 9fr minmax(342px, 1fr)` (enterprise theme widens the aside to `minmax(432px, 1fr)`), with `48 px` column gap (`--tds-size-6x`) and `scroll-margin-top: var(--tds-shell-header-height)`.
- **Scrolling breathing room:** `.coin-order .group-container .aside-section:last-child { margin-block-end: 25vh }` prevents the final control from hiding behind the fixed bottom summary bar.
- **Fixed summary/CTA bar:** `.tds-shell-footer` (`--tds-shell-footer-height: 52 px`) anchors full-width at `bottom: 0` on mobile and `width: 75%` on desktop; `.coin-reloaded .aside-footer--container` pins a `495 px` bottom-right bar (`374 px` inner `.aside-footer`) with `9px 9px 0 0` top corners and subtle upward shadow (`0 -2px 8px 0 var(--footer-shadow)`), hiding via `translate3d(0, 100%, 0)` over `0.5 s` [S6].

### Mapping to HAY2010 surfaces
- **`/contact` (currently email-only; future Contact & Devis form per [contact-careers-forms.md](../forms/contact-careers-forms.md)):** HAY2010's planned Zod/Server Action + Turnstile + inline error summary + persistent `mailto:` fallback is safer and more accessible than Tesla's JS-only `/drive`. When the Administrateur activates the form post-F-211, adopt TDS's **filled `#f4f4f4` input surface** (auto-inverting to white inside `bg-paper` bands), **16 px mobile input font**, `24 px` vertical field rhythm, selectable card-style Domaine radios/checkboxes (matching `.tds-form-input--option`), and `12 px` start-aligned error text swapping helper copy rather than stacking both. Do **not** build a vehicle-style configurator split-screen for B2B quote requests — a single-column centred flow matches [contact-careers-forms.md](../forms/contact-careers-forms.md) §3.11.
- **`/carrieres`:** Remains email-only behind F-113; no form changes.
- **`/espace-client/connexion`:** Immediate consumer of `components/ui/input.tsx` today — the `14 px` mobile input zoom risk applies right now.

## 4. Product/service storytelling, specs and persistent actions

- **Hero metric/callout strips & badges:** Earlier dossiers established the hero rhythm and `hero_with_badge_group` structure; `tesla-ds-en.css` adds the stagger token `--tcl-badge-transition-delay: 0.15s` and `24 px` icon / `105 px` badge sizing [S3].
- **Chapter tab-switchers (`.tds-tab-list`):** Three distinct TDS modes verified in [S3]:
  1. **Segmented toggle (`.tds-tab-list--toggle`)**: `#0000000d` container, `4 px` padding, white active pill with `--tds-box-shadow--small`.
  2. **Underline tabs (`.tds-tab-list--underline`)**: `56 px` height (`--tds-size--7x`), `1 px` grey baseline, animated active bar (`.tds--animated-backdrop`) scaling from `scaleY(0)` over `0.3s ease`.
  3. **Vertical & dot tabs** (`.tds-tab-list--vertical`, `.tds-tab-list--dots` `12 px` indicators).
  - Note: in `tcl-1.26.11.css`, `.tcl-scrollable-tab-list:after, :before` received an explicit `prefers-reduced-motion: reduce { transition: none }` rule [S2].
- **Sticky comparison & specs tables (`tcl-comparison-table`, `tcl-specs-table-v2`):**
  - `.tcl-comparison-table__table-container-v2 thead.tcl-comparison-table__head` pins `position: sticky; top: var(--tcl-comparison-table__head--top, 0); z-index: 100; background-color: #fff`.
  - `.tcl-comparison-table__footer` is also `position: sticky; left: 0`.
  - `.tcl-specs-table-v2` switches grid tracks `10 desktop → 8 tablet → 2 mobile` with `80 px → 104 px` block padding [S1][S2].
- **Scroll-threshold persistent CTA (`.tcl-permanent-cta` / `.dx-permanent-cta-bar--desktop`):**
  - **Mobile:** fixed `bottom: 0`, `50 px` tall, `z-index: 50`, `showCta`/`hideCta` `0.25 s` keyframes gated inside `@media (prefers-reduced-motion: no-preference)`. Optional chevron opens `.permanent-cta--menu-overlay` (`backdrop-filter: blur(24px)`, `#2d2d2d66`, `max-height: 500px`) [S3].
  - **Desktop:** `.dx-permanent-cta-bar--desktop` uses `backdrop-filter: blur(24px); background-color: #2d2d2d66; color: #fff` with `200 px` button widths and title pinned left; TCL 1.26.11 also provides a light solid variant `.tcl-permanent-cta__bar--desktop` at `inset-block-start: 0` on `#f4f4f4` [S2][S3].
- **Scroll-snap showcase (`.tcl-showcase`):** Opt-in only (`.tcl-page--with-scroll-snapping`), setting `100vh × 100vw` screens at `≥900 px` and a `2 s` infinite bounce down-arrow (`.tcl-showcase__down-arrow`) [S3].

### HAY2010 comparison
- `components/site/tab-switch.tsx` matches `.tds-tab-list--toggle` cleanly (paper container, `4 px` padding, white active segment, stacked full-width `<640 px`) using server-side `?domaine=` `<Link>`s plus global `@view-transition { navigation: auto; }` — no client-state bug and works without JS.
- `components/site/spec-list.tsx` provides clean top-hairline `dl/dt/dd` grids with `tabular-nums`, tighter and better suited to B2B prose than Tesla's `104 px`-padded spec bands.
- `components/domaines/domaine-hero.tsx` already gives every Domaine detail page a full-bleed `ink` stage with paired actions (`#domaine-realisations` jump link when present). What it **lacks** is a scroll-threshold sticky section/CTA bar on long pages — though adding one must be evaluated carefully against [ADR-0009](../adr/0009-tesla-like-redesign.md) ("no permanent header CTA") so it appears only after scrolling past the hero.
- `components/site/card-carousel.tsx` (`ADR-0012`) already beats Tesla's older carousel CSS on keyboard support (`ArrowLeft`/`ArrowRight`/`Home`/`End`), `scroll-snap-type: x mandatory`, `32 × 44 px` dot targets and zero autoplay.

## 5. Account and portal UX

### Verified primary evidence (`auth.tesla.com`, 2026-04-12)
Because the post-login Tesla Account dashboard is strictly behind authentication (**unverified**), primary evidence comes from the `auth.tesla.com` sign-in SPA shell [S13] and its `297,744 B` CSS bundle [S7]:
- **Minimalist shell (`_wrapper_cxc8f_1`):** full-height flex column (`height: 100%; justify-content: space-between; align-items: center; padding: 2.5rem`), centred logo (`_logo_cxc8f_13`), **zero sidebar, zero marketing chrome, zero card border or drop shadow around the sign-in form**.
- **OTP & MFA patterns:** single-character filled `#f4f4f4` inputs (`40 × 40 px`, `4 px` radius, `16 px` gap in `_otp-form-container_kisep_25`, `1 px #5c5e62` focus border); selectable MFA factor rows (`_factorOption_151st_1`: `16 px` padding, `1 px #e2e3e3` border shifting to `--tds-color--blue40` when `_selected_151st_15`).
- **Live password checklist (`_container_uvgwb_1`):** compact `12 px` list transitioning smoothly (`0.2 s ease`) between neutral `#5c5e62`, met `#3e8914` and unmet `#bc1212` with `16 px` status icons.
- **Fullscreen error with copyable reference ID:** `_fullscreen-error_luu8a_1` centres a logo (`opacity: .3`), `1.5 rem` heading, short message and a pill-like `#f4f4f4` clickable reference chip (`border-radius: .75rem; padding: 8px 14px; word-break: break-all; cursor: pointer`).
- **Consent/scope error:** `.revoke-consent-screen` caps at `max-width: 432 px`.

### Unverified
- Post-login Tesla Account dashboard navigation, document/invoice tables, vehicle status cards, notification badges and empty states.

### Mapping to HAY2010's Espace client ([ADR-0011](../adr/0011-espace-client.md))
- **Sign-in (`components/client/client-sign-in-form.tsx`):** Functional, secure and strictly French-first (invite-only message, last-used-method badge, inline destructive `Alert`, social + email/password). Visually, however, wrapping the form inside a bordered white `Card` on `bg-paper` with a `LockIcon` eyebrow, `CardTitle`, `CardDescription`, `Separator` and `CardFooter` reads more like a standard SaaS dialog than Tesla's serene, borderless `auth.tesla.com` column.
- **Authenticated shell (`components/client/client-shell.tsx`):** Solid sidebar architecture (`w-72` on `lg:`, collapsible to compact org strip + `Dossiers` pill on mobile/tablet), read-only indicator, zero demo charts or fake KPIs. Good structural match for the unverified account portal intent.
- **Lists, documents & states (`app/(client)/espace-client/page.tsx`, `components/client/shared-documents-section.tsx`, `components/client/dossier-states.tsx`):** Strong responsive UX — desktop `Table` automatically converts to stacked `<ul>` cards on mobile (`md:hidden`), empty state provides clear organisation context + support mailto, error state fails closed with zero substitute data, and `DossierListSkeleton` uses calm shape-preserving pulses instead of a blocking spinner. Adding a clickable **reference ID chip** (or keeping `tabular-nums` copyability) on unavailable states would be a clean, minimal nod to `auth.tesla.com`'s error pattern.

## 6. Micro-interactions, feedback and touch ergonomics

| Pattern | Tesla primary CSS (`[S2]`, `[S3]`, `[S5]`) | HAY2010 current (`efab8ca`) | Assessment |
|---|---|---|---|
| **Modal / sheet** | `.tds-modal`: bottom-sheet `<600 px` (`min-block-size: 25vh`, `8 px` top radius), centred `≥600 px` (`16 px` radius), `0.5 s cubic-bezier(0.5, 0, 0, 0.75)` + `blur(4px)` backdrop; custom `dialog.tds-modal::backdrop { display: none !important }` | Native `<dialog>` drawer in `site-navigation.tsx` using `@starting-style`, `transition-behavior: allow-discrete`, `240 ms` open / `160 ms` close, `35 ms` link stagger, real `::backdrop`, safe-area insets | **HAY2010 is cleaner & faster** (native top-layer + shorter motion budget) |
| **Tooltip / popover** | `.tds-tooltip`: `#fff`, `4 px` radius, `--tds-box-shadow--medium` (`0 8px 16px #0000001f`), `24 px` padding, `8 px` Y-slide + fade over `0.5 s`, `max-inline-size: min(calc(100vw - 48px), 400px)` | None used on public site or portal | Good restraint — avoid hover tooltips on touch B2B pages |
| **Toast / snackbar** | `.tds-toast-container`: fixed top-centre (`top: 64 px; z-index: 1001; max-width: 432 px`), dark `#222` surface, `1 s` margin/opacity collapse | None; `ContactCopyButton` uses inline dual-layer `200 ms` opacity + `blur(2px)` crossfade + `role="status"` live region | **HAY2010 is better** (zero obscuring overlay, WCAG polite announcement) |
| **Alert / banner** | `.tds-banner`: full-width centred bar, `0.5 s` colour transition; `.tds-status-color--*` semantic + pastel tokens (`#02b028`, `#eb432f`, `#ffc107`, `#3e6be2`) | `components/ui/alert.tsx`: bordered inline grid with `role="alert"` (`destructive`) or `role="status"` (`default`), clean left-icon slot | Aligned; semantic success/warning tones are not yet defined (fine until needed) |
| **Loader / skeleton** | `.tds-loader`: absolute/fixed semitransparent scrim (`z-index: 1010`), rotating spinner + pulsing logo; **no skeleton CSS** in TDS 9.x or ds-en | `components/ui/skeleton.tsx` + `DossierListSkeleton`: shape-preserving `bg-line/70 motion-safe:animate-pulse` rows with `aria-busy="true"` | **HAY2010 is better** (avoids layout jump and full-screen blocking) |
| **Stepper** | `.tds-stepper`: vertical `<600 px`, horizontal `≥600 px` with `circle/text` grid, `complete` (`#12bb00`), `current`, `error` (`#b74134`), `disabled` | Static numbered `01/02/03` steps on `/contact` (`ContactSteps`); no interactive wizard needed yet | Appropriate for current non-wizard flows |
| **Button press & hover** | `40 px` tall, `min-width: 204 px`, `3 px` border on secondary, `0.33 s ease` colour/bg swap, **no press scale** | `44 px` tall (`min-h-11`), `4 px` radius, `150 ms` ease-out, `active:scale-[0.97]` (`motion-safe`), fine-pointer-only `hover:` custom variant | **HAY2010 feels snappier and safer on touch** |
| **Focus-visible ring** | Global `:not(input):focus-visible { outline: 2px solid #8e8e8e }` (grey, ~3.28:1 on white) | Global `:focus-visible { outline: 2px solid currentColor; outline-offset: 2px }` (high contrast on light, dark and electric surfaces) | **HAY2010 has stronger WCAG contrast** |
| **Reduced motion** | Global `*, :after, :before { animation: none !important; transition: none !important }` in `tds-9x.css` / `ds-en.css` [S3][S5]; TCL 1.26.11 added 5 explicit rules [S2] | Per-component `motion-safe:` / `prefers-reduced-motion` guards in `globals.css` (`scroll-behavior: auto`, drawer instant, arrow nudge off, card artwork scale off, copy blur off) | **HAY2010's targeted opt-in approach preserves non-motion state feedback** |

## 7. Current-state UI/UX gap audit against HAY2010 (`HEAD`: `efab8ca`)

### Bucket A — Already aligned (keep as-is)

| Area | HAY2010 file(s) | Status vs Tesla primary evidence |
|---|---|---|
| Core palette & tokens | `app/(frontend)/globals.css` | Exact match: `#171a20`, `#393c41`, `#5c5e62`, `#ffffff`, `#f4f4f4`, `#e2e3e3`, `#d0d1d2`, `#3e6ae1`, `#3457b1`, `#2e4994`; `4 px` controls, `8 px` cards |
| Sticky solid 56 px header + active chip | `components/site/site-navigation.tsx`, `components/site/site-header.tsx` | Matches 56 px height, centred flat nav, no permanent CTA, utility mail icon, scroll hairline (`[data-scrolled]`) |
| Mobile full-screen drawer | `components/site/site-navigation.tsx`, `app/(frontend)/globals.css` | Exceeds Tesla: native `<dialog>`, `@starting-style`, `35 ms` link stagger, safe-area insets, `<noscript>` fallback |
| Image-led `FeatureCard` & `CardCarousel` | `components/site/feature-card.tsx`, `components/site/card-carousel.tsx`, `app/(frontend)/globals.css` | Exceeds Tesla dossiers: native center scroll-snap, peek, 44 px frosted arrows, 32×44 px dots, keyboard nav, 2.5% fine-pointer artwork zoom, no autoplay ([ADR-0012](../adr/0012-image-led-card-system.md)) |
| Segmented filter control | `components/site/tab-switch.tsx` | Mirrors `.tds-tab-list--toggle`: `bg-paper p-1`, white active pill, stacked full-width `<640 px`, server-side `?domaine=` links |
| Spec lists & row lists | `components/site/spec-list.tsx`, `components/site/row-list.tsx` | Sentence-case labels, hairline top rules, `tabular-nums`, whole-row link overlay, `shrink-0 whitespace-nowrap` numerals |
| Hero stages | `components/home/home-hero.tsx`, `components/domaines/domaine-hero.tsx` | Full-bleed `ink` stage (`90svh` mobile / `80svh` desktop), paired electric primary + white secondary CTAs, static (no autoplay) |
| Tactile copy confirmation | `components/site/contact-copy-button.tsx` | Zero-shift dual-layer `200 ms` crossfade, polite `role="status"` live region, clipboard selection fallback |
| Button primitives & focus | `components/ui/button.tsx`, `app/(frontend)/globals.css` | 44 px targets, `active:scale-[0.97]`, `150 ms` ease-out, fine-pointer-only `hover:`, `currentColor` 2 px focus ring |
| Portal responsive tables & states | `app/(client)/espace-client/page.tsx`, `components/client/shared-documents-section.tsx`, `components/client/dossier-states.tsx` | Converts desktop `Table` to stacked mobile list (`md:hidden`), calm skeleton loading, fail-closed `Alert` errors |

### Bucket B — High-leverage UI/UX gaps fitting HAY2010 constraints

| Gap | Exact HAY2010 file(s) | Tesla primary reference | Impact & constraint fit |
|---|---|---|---|
| **Mobile input `14 px` zoom risk & bordered style** | `components/ui/input.tsx` | `.tds-form-input--default`: `#f4f4f4` fill, `16 px` font `≤599 px`, `12 px` padding [S3] | **High.** Right now `/espace-client/connexion` uses `text-sm` (14 px) on mobile, triggering iOS Safari zoom. Switch to `text-base sm:text-sm` and evaluate filled `bg-paper` surface (keeping `min-h-11` and strong focus ring). |
| **Sign-in screen visual density** | `components/client/client-sign-in-form.tsx`, `components/client/client-shell.tsx` | `auth.tesla.com` `_wrapper_cxc8f_1`: borderless centred column, generous padding, zero box chrome [S7] | **Medium.** Remove bordered `Card` chrome (keep all ADR-0011 invite-only, last-used-method and privacy notices verbatim) for calmer sign-in minimalism. |
| **Light-band secondary button rim contrast** | `components/ui/button.tsx` | `.tds-btn--secondary`: crisp `3 px` (`--tds-border-width--large`) `#171a20` border [S3] | **Medium.** Current `border-ink/25` reads soft beside `#3e6ae1` primary; tightening to `border-ink` (`1.5–2 px`) sharpens the Tesla-like contrast without changing the Button API. |
| **No scroll-threshold sticky CTA / section bar on long Domaine & fiche pages** | `components/domaines/domaine-page.tsx`, `components/realisations/project-fiche.tsx` | `.tcl-permanent-cta__bar` / `.drive-sticky-bar` (revealed only after scrolling past hero, motion-gated) [S2][S3][S8] | **Medium.** Useful on long B2B pages once content grows, *provided* it never duplicates the header and stays hidden above the fold (check against ADR-0009 "no permanent header CTA"). |
| **Missing `bg-paper` vs `bg-surface` auto-contrast rule on inputs & cards** | `components/ui/input.tsx`, `components/ui/card.tsx` | TDS auto-flips `.tds-form-input--default` fill between `#f4f4f4` (on white) and `#fff` (inside grey cards) [S3] | **Low–Medium.** Needed once `/contact` activates the post-F-211 form across alternating `surface`/`paper` bands. |
| **Sticky `thead` on portal desktop tables** | `components/ui/table.tsx` | `.tcl-comparison-table__table-container-v2 thead { position: sticky; top: 0; z-index: 100; background: #fff }` [S1][S2] | **Low.** Minimal value for 1–5 rows, helpful if Odoo dossier/document lists grow beyond one viewport. |
| **Minor `36 px` desktop/drawer touch targets** | `components/site/site-footer.tsx`, `components/site/site-navigation.tsx` | All interactive TDS pill/tab controls ≥40–44 px [S3] | **Low.** Footer links drop to `sm:min-h-9` (36 px); drawer inline `mailto:` anchor has no `min-h-11` wrapper. |
| **Stale `ADR-0007` / `4.75 rem` / `orange CTA` code comments** | `app/(frontend)/globals.css` (lines 245, 332–341), `components/site/site-header.tsx` (lines 9–17), `components/domaines/domaine-page.tsx` (line 154) | — | **Low (hygiene).** Comments contradict actual `3.5rem` (56 px) ADR-0009 implementation; clean up when touching those files. |
| **Future form UX readiness (post-F-211)** | `docs/forms/contact-careers-forms.md`, `/contact` | TDS `.tds-form-input--option` (selectable Domaine cards) & `.tds-form--error` helper/error swap [S3] | **Future.** Keep email-only until Administrateur files F-211; build form with filled inputs, `16 px` mobile font, option cards or styled select, and inline error summary. |
| **Optional `CardCarousel` desktop peek / section chapter tabs** | `components/domaines/domaine-page.tsx` | `.tcl-carousel__tab-switch` (underline/segmented tabs) [S1][S3] | **Low / conditional.** Only worthwhile if a Domaine ever splits multi-equipment sub-chapters; today's vertical band sequence is clearer for B2B buyers. |

### Bucket C — Patterns explicitly NOT to mimic

| Tesla pattern | Why HAY2010 must reject it |
|---|---|
| **5-item mega-menu with product cards & 40+ links** | Violates [Référentiel éditorial](../spec/referentiel-editorial.md) Phase 1 flat-link contract and buries proof pages; overflows in French. |
| **Transparent-over-hero header** | Explicitly retired by [ADR-0009](../adr/0009-tesla-like-redesign.md) and [tesla-like-trame.md](../spec/tesla-like-trame.md) §3 (solid white bar everywhere). |
| **Full-screen spinner loader (`.tds-loader`)** | Blocks the viewport and increases perceived wait; HAY2010's `DossierListSkeleton` is calmer and CLS-safe. |
| **Floating dark toast stack (`.tds-toast-container`)** | Covers top-of-viewport navigation and can miss screen-reader focus; inline `Alert` + `ContactCopyButton` `role="status"` are better. |
| **Autoplaying hero carousel (5–10 s)** | Explicitly prohibited by [ADR-0009](../adr/0009-tesla-like-redesign.md) and [ADR-0012](../adr/0012-image-led-card-system.md); hides B2B proof claims. |
| **Scroll-snap marketing showcase (`.tcl-page--with-scroll-snapping`)** | Hijacks keyboard/wheel reading on proof-heavy French B2B pages. |
| **Configurator split-screen / checkout funnel** | HAY2010 sells six engineering/public-works capabilities with documentary proof, not one SKU with trim pricing. |
| **Horizontal-scroll-only mobile comparison table** | HAY2010's stacked `md:hidden` mobile cards for dossiers/documents are far easier to scan on 390 px phones. |
| **One-row legal-only footer** | Drops required registered address, mailbox and institutional/utility taxonomy ([ADR-0009](../adr/0009-tesla-like-redesign.md) §5). |
| **`14 px` body copy, `12 px` UI text & `75 ch` measure** | Fails HAY2010's `15–16 px` body floor and French B2B readability requirements. |
| **Universal Sans font & Tesla photography** | Proprietary commercial font (Family Type EULA) and copyrighted imagery; violates licence and Preuve documentaire rules. |
| **Global `* { transition: none !important }` reduced-motion rule** | Strips useful non-motion feedback (colour/focus/active states); keep HAY2010's targeted `motion-safe:` opt-in guards. |

## 8. Prioritized UI/UX recommendations

Ranked by user-perceived "Tesla feel" & usability gain versus effort and governance impact:

| Priority | Action | Target files | Effort | Governance |
|---:|---|---|---|---|
| **P1** | Fix iOS Safari focus-zoom (`text-base sm:text-sm`) on `Input`, and switch default control to filled `bg-paper` with crisp `focus-visible` border + ring (auto-white inside `bg-paper` containers) | `components/ui/input.tsx`, `app/(frontend)/globals.css` | Small | Pure UI/UX polish (ADR-0009 aligned) |
| **P2** | Calm down `ClientSignInForm`: drop the bordered outer `Card` chrome on `bg-paper` in favour of a borderless centred column (`max-w-sm`/`max-w-md`) inspired by `auth.tesla.com`, keeping **all** ADR-0011 invite-only, last-method and privacy copy intact | `components/client/client-sign-in-form.tsx`, `components/client/client-shell.tsx` | Small | Pure UI/UX polish (check ADR-0011 privacy copy) |
| **P3** | Sharpen light-band `Button` `variant="secondary"` outline contrast (e.g. `border-ink` at `1.5 px` or `2 px` vs faint `border-ink/25`) to match TDS secondary authority | `components/ui/button.tsx` | Tiny | Pure UI/UX polish (verify card browser gate baselines per [ADR-0013](../adr/0013-required-card-browser-gate.md)) |
| **P4** | Ensure `44 px` touch target on the drawer `mailto:` link and check whether desktop footer links should stay `36 px` or align to `44 px`; clean stale `ADR-0007` / `4.75 rem` / `orange CTA` comments | `components/site/site-navigation.tsx`, `components/site/site-footer.tsx`, `components/site/site-header.tsx`, `app/(frontend)/globals.css`, `components/domaines/domaine-page.tsx` | Tiny | Pure hygiene / a11y polish |
| **P5** | Add optional copyable error reference chip on Espace client unavailable state (only when a real server correlation id exists — never invent one) | `components/client/dossier-states.tsx` | Small | Pure UI/UX polish |
| **P6** | Add sticky `thead` to `components/ui/table.tsx` (`bg-surface`/`bg-paper` opaque header) for future long Odoo dossier/document lists | `components/ui/table.tsx` | Small | Pure UI/UX polish |
| **P7** | *(Conditional, post-F-211)* Build the `/contact` Contact & Devis form using TDS filled inputs, `16 px` mobile font, selectable Domaine option cards (`.tds-form-input--option` pattern) and error/helper text swap | Future `/contact` form components | Medium | Governed by F-211 back-office gate ([contact-careers-forms.md](../forms/contact-careers-forms.md)) |
| **P8** | *(Optional owner decision)* Scroll-threshold bottom/top contextual CTA bar (`tcl-permanent-cta` / `.drive-sticky-bar`) on long Domaine detail pages, hidden while hero is in view | `components/domaines/domaine-page.tsx`, new client bar | Medium | **Needs ADR-0009 clarification** (confirms scroll-revealed CTA bar does not violate "no permanent header CTA") |

## 9. Sources

### Tesla primary sources (fetched 2026-12-25)

- **[S1]** TCL React stylesheet `1.22.3`, Wayback `2026-08-02 20:44:46` — `200`, 249,910 B — https://web.archive.org/web/20260802204446id_/https://assets-tcl.tesla.com/tcl-react/1.22.3/tcl-react.umd.css
- **[S2]** TCL React stylesheet `1.26.11`, Wayback `2026-09-01 07:09:21` — `200`, 291,388 B — https://web.archive.org/web/20260901070921id_/https://assets-tcl.tesla.com/tcl-react/1.26.11/tcl-react.umd.css
- **[S3]** Tesla design-system CSS aggregate (`delta=0&language=en`), Wayback `2026-11-10 07:08:19` — `200`, 449,799 B — https://web.archive.org/web/20261110070819id_/https://www.tesla.com/assets/css/css_0JIGzqDCb16kgrGwGGF07s-Zknvf9cUrOGFwdG4yjSQ.css?delta=0&language=en&theme=tesla_frontend
- **[S4]** Tesla header/mega-menu bundle (`header.bundle.css`), live `digitalassets.tesla.com` — `200`, 25,728 B — https://digitalassets.tesla.com/discovery-tesla-com/raw/upload/header.bundle.css
- **[S5]** Tesla Design System `9.x` stylesheet, live `digitalassets.tesla.com` — `200`, 334,127 B — https://digitalassets.tesla.com/tesla-design-system/raw/upload/design-system/9.x/index.css
- **[S6]** Tesla Model 3 configurator CSS (`main.c6f57efc2366ec0c14a5.min.css`), Wayback `2025-02-01 05:15:29` — `200`, 101,573 B gz — https://web.archive.org/web/20250201051529id_/https://www.tesla.com/app-assets-configurator/app-find-my-tesla/dist/css/main.c6f57efc2366ec0c14a5.min.css
- **[S7]** Tesla Auth SPA CSS (`index-DVCZPtH_.css`), Wayback `2026-04-12 14:46:18` — `200`, 42,770 B gz / 297,744 B decoded — https://web.archive.org/web/20260412144618id_/https://auth.tesla.com/assets/index-DVCZPtH_.css
- **[S8]** Tesla Demo Drive CSS (`web-aKREqdpK.css`), Wayback `2025-02-23 02:53:46` — `200`, 4,089 B gz — https://web.archive.org/web/20250223025346id_/https://cua-test-drive-ui.tesla.com/assets/web-aKREqdpK.css
- **[S9]** Tesla Support Drupal CSS fragment, Wayback `2026-08-01 13:13:27` — `200`, 2,649 B gz / 10,952 B decoded — https://web.archive.org/web/20260801131327id_/https://www.tesla.com/sites/default/files/css/css_WR2kdehGlmdKhfS6P434wJ5Gp4TmLPTluFNqpBpvyZM.css
- **[S10]** Tesla `/drive` HTML shell, Wayback `2025-02-26 11:33:06` — `200`, 17,137 B gz / 79,080 B decoded — https://web.archive.org/web/20250226113306id_/https://www.tesla.com/drive
- **[S11]** Tesla `/model3/design` HTML shell, Wayback `2025-02-01 05:15:29` — `200`, 124,176 B gz / 852,123 B decoded — https://web.archive.org/web/20250201051529id_/https://www.tesla.com/model3/design
- **[S12]** Tesla `/modely/design` HTML shell, Wayback `2025-01-14 23:13:13` — `200`, 682,206 B — https://web.archive.org/web/20250114231313id_/https://www.tesla.com/modely/design
- **[S13]** Tesla `auth.tesla.com/` HTML SPA shell, Wayback `2026-04-12 15:10:56` — `200`, 594 B gz / 1,200 B decoded — https://web.archive.org/web/20260412151056id_/https://auth.tesla.com/
- **[S14]** Tesla `/solarpanels` HTML, Wayback `2025-03-05 19:02:40` — `200`, 354,347 B gz / 1,063,932 B decoded — https://web.archive.org/web/20250305190240id_/https://www.tesla.com/solarpanels
- **[S15]** Tesla `/powerwall` HTML, Wayback `2025-01-24 12:27:59` — `200`, 351,848 B gz / 1,053,747 B decoded — https://web.archive.org/web/20250124122759id_/https://www.tesla.com/powerwall
- **[S16]** Tesla `/support` HTML, Wayback `2026-08-13 05:19:54` — `200`, 139,544 B — https://web.archive.org/web/20260813051954id_/https://www.tesla.com/support
- **[S17]** Wayback CDX API queries for `drive`, `model3/design`, `modely/design`, `auth.tesla.com`, `solarpanels`, `powerwall`, `support` — `200` (note: `auth.tesla.com/en_us/oauth2/v1/authorize*` returned `503` Temporarily Offline)

### HAY2010 codebase primary sources (`efab8ca`, `feat/showcase-card-carousel`)

- Shell & styling: `app/(frontend)/globals.css`, `components/site/site-header.tsx`, `components/site/site-navigation.tsx`, `components/site/site-footer.tsx`, `components/site/band.tsx`, `components/site/section-band.tsx`
- Homepage & heroes: `components/home/home-page.tsx`, `components/home/home-hero.tsx`, `components/home/home-sections.tsx`, `components/home/engagement-card-carousel.tsx`, `components/domaines/domaine-hero.tsx`
- Cards, tabs, specs & detail pages: `components/site/feature-card.tsx`, `components/site/card-carousel.tsx`, `components/site/tab-switch.tsx`, `components/site/spec-list.tsx`, `components/site/row-list.tsx`, `components/site/basic-section.tsx`, `components/site/text-with-media.tsx`, `components/domaines/domain-card-carousel.tsx`, `components/domaines/domaine-page.tsx`, `components/realisations/project-card-carousel.tsx`, `components/realisations/project-index.tsx`, `components/realisations/project-fiche.tsx`
- Forms & UI primitives: `components/site/contact-page.tsx`, `components/site/contact-copy-button.tsx`, `components/careers/careers-page.tsx`, `components/ui/button.tsx`, `components/ui/input.tsx`, `components/ui/label.tsx`, `components/ui/alert.tsx`, `components/ui/badge.tsx`, `components/ui/card.tsx`, `components/ui/separator.tsx`, `components/ui/skeleton.tsx`, `components/ui/table.tsx`
- Espace client: `app/(client)/espace-client/page.tsx`, `app/(client)/espace-client/connexion/page.tsx`, `app/(client)/espace-client/dossiers/[id]/page.tsx`, `components/client/client-shell.tsx`, `components/client/client-sign-in-form.tsx`, `components/client/client-sign-out-button.tsx`, `components/client/dossier-states.tsx`, `components/client/shared-documents-section.tsx`

---

*Method note:* All temporary downloads and Python parsing scripts were kept strictly outside the repository in the agent scratch directory. Only short UI labels and CSS selector/token identifiers appear above; no Tesla asset, stylesheet block or proprietary font was copied into the repository.
