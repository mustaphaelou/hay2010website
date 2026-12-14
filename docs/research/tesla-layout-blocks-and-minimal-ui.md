# tesla.com — block vocabulary, card anatomy and minimal UI/UX grammar

**Last updated:** 2026-12-13
**Scope guard:** Read-only inspiration research for HAY2010. No Tesla copy, image, code, font file or stylesheet is reproduced or added to this repository; the only quoted strings are short UI labels (`Order Now`, `Learn More`) used as evidence. Every figure below was read from Tesla-served HTML/CSS or from a dated Wayback capture of it; each claim carries a numbered source, and every source URL in §Sources was fetched by this agent on 2026-12-13 with the HTTP status recorded here. Where a value could not be verified, the text says so.

This file is the **compositional companion** to [the existing dossier](tesla-com-structure-type-and-design.md) (2026-12-12), which owns the typeface, type scale, palette, header, footer, photography and the first transfer map. This file does **not** re-derive those; it goes one level deeper into *how pages are assembled from blocks*, *how a single card is built*, and *what the minimalism is made of in measurable terms*. It is written against [ADR-0007](../adr/0007-tesla-reference-trame.md) and [the trame spec](../spec/trame-reference-tesla.md), which already decided to take Tesla's page rhythm and typographic restraint while keeping HAY2010's palette, badge, light theme and proof-before-decoration rule.

## TL;DR

- Tesla's pages are **not hand-built layouts**; they are a JSON component tree. `/model3` is 30 `<script type="application/json">` modules of which 27 are the same AEM component (`tesla_flex_module_v2`) differentiated by a `templateName` string and a grid descriptor. The whole vocabulary is **19 template names** (§2.1) — that is the entire page grammar.
- The grid is **data, not CSS**: every module carries `gridCols`/`gridRows`/`gridColGap` (12 / 1 / 24) and a `containerList` of named containers with `columnStart`/`columnEnd`/`rowStart`/`rowEnd`, each with `desktop`/`tablet`/`mobile`/`landscape`/`ultraWide` overwrites [S2][S13]. Section CSS is then pure custom-property plumbing with no component-specific rules.
- Track count **changes** at breakpoints: **12 desktop → 8 tablet → 2 mobile** (`tabletConfigOverwrite.gridCols: 8`, `mobileConfigOverwrite.gridCols: 2`) [S2][S3]. Gaps stay 24 px. This is not "same grid, fewer spans".
- The canonical text block is a **10-of-12 measure**: media `1..13` (full bleed) and copy `column 2..12`, i.e. 83 % of the grid, with no card wrapper [S2].
- **Card anatomy, measured**: `.tds-card` = `#f4f4f4` fill, **4 px radius**, `padding: 16 px`, `overflow: hidden`, `transition: background-color .33s ease`, **no box-shadow** — except `.tds-card--highlighted`, which does carry `0 8px 16px #0000001f` [S15]. `tcl-card-v2` = 4 px radius, 24 px inline padding (0 below 1200), media fixed at 270 px (horizontal) or 200 px tall (vertical) [S13].
- **The card grid collapses to full-bleed square rows on phones**: `@media (max-width:599px){.tcl-card-grid{grid-template-columns: none} … --tcl-card-grid-item--border-radius:0}` [S13]. Radius and gutter are switched off, not merely reduced.
- **Two CTAs is the default, not one.** Across 189 button groups in the payloads of six pages, **188 hold exactly two buttons** (primary + `highContrast`), one holds a single button. The product tile pairs `Order Now` with `Learn More` [S1][S2].
- **Headlines are short and body copy is one sentence.** Measured over 91 headlines: median **19 characters**, maximum **52**. Over 63 body paragraphs: median **168 characters**, maximum 542 [S2][S3][S4][S5][S6].
- **Motion is nearly absent by policy**: the 250 KB TCL component sheet declares **20 distinct `:hover` selectors in total**, and none targets a card, tile or hero [S13]. Reveals are `opacity 0 → 1` with `translateY(16px)` over `.8s`; media zoom-on-hover is `scale(1.1)` over `.3s` and opt-in per block [S13].
- **Autoplay is configured, not decorative**: the homepage hero is `carouselType: "stacked"` with `autorotationDelay: 10` s; the Model 3 hero uses `5` s [S1][S2]. Height is `80vh` desktop / **`90vh` mobile** on the homepage, `85vh` (83 small-desktop, 90 ultrawide) on Model 3 — not the 100 svh the summary implies (§9 corrects the dossier).

## 1. Evidence base and access

| # | Fact | 2026-12-13 observation |
|---|---|---|
| — | `https://www.tesla.com/` to `curl` with a desktop Chrome UA, `Accept`, `Accept-Language` | **403**, 365 B body — unchanged from the dossier's 2026-12-12 reading [S16] |
| — | Wayback captures of `www.tesla.com/` after 2026-08-15 | 3.3–4.6 KB records, i.e. the crawler archived **the 403 page**; the last usable homepage capture is **2026-08-15** [S17] |
| — | urlscan.io search, last 100 scans of the homepage | **all `status: 403`**; the DOM endpoint now answers 403 without an API key [S18] |
| — | `assets-tcl.tesla.com/tcl-react/1.22.3/tcl-react.umd.css` (live) | **403**; retrieved from Wayback instead [S13] |
| — | `www.tesla.com/assets/css/*.css` (live) | **403**; retrieved from Wayback [S15] |
| — | `digitalassets.tesla.com/.../Universal-Sans-Display-Medium.woff2` (live) | **200**, 38,020 B — asset host is *not* blocked (not used for any claim here) |

Consequence: **all structural evidence is dated 2026-07-13 → 2026-11-10**, and there is no rendered-DOM capture newer than **2025-11-21**. Every "as rendered" statement is therefore marked, and §9 lists what needs a live check.

## 2. Block vocabulary

### 2.1 The two content models

Tesla ships two block systems, and they have different vocabularies:

| Model | Where | Unit | How a block is identified |
|---|---|---|---|
| **Flex module** (client-rendered) | `/`, `/model3`, `/modely`, `/cybertruck`, `/careers`, `/megapack`, `/models` | one `tesla_flex_module_v2` per band | `templateName` + `gridCols`/`gridRows` in the JSON [S1][S2] |
| **Layout builder** (server-rendered AEM) | `/about`, `/legal`, `/charging`, article pages | one `block-inline-block*` per band | Drupal/AEM block class name [S8][S9][S10] |

The flex vocabulary — **19 template names** observed across 122 parsed modules [S1][S2][S3][S4][S5][S6][S11]:

`hero` · `hero_carousel_slide` · `hero_with_badge_group` · `homepage_hero_carousel_slide` · `homepage_hero_xs_header_carousel_slide` · `section_header_group` · `basic_section` · `basic_section_sub` · `basic_section_centered` · `basic_section_with_info_card_group` · `basic_section_with_badge_group` · `basic_section_sub_two_items` · `text-with-media` · `text-with-media-media-at-end` · `tab_switch_slide` · `tab_switch_selector_slide` · `product_card_carousel_slide` · `info_card_carousel_slide` · `FSDCard`

The layout-builder vocabulary [S8][S9][S10]: `hero` · `banner-header` · `rich-text` · `image` · `video` · `gallery` · `carousel-v` · `text-on-media` · `media-banner` · `button-group`.

**Read that as a constraint, not a catalogue.** There is no "testimonial block", no "logo wall", no "pricing table", no "FAQ block" on marketing pages, no "CTA banner" with its own design. Four ideas — media, copy, a small card group, a tab selector — cover the site, and the rest is *ordering*.

### 2.2 Anatomy of each block

Geometry is `columnStart..columnEnd` on the 12-track desktop grid; `—` means the container inherits the module's full width. Copy limits are measured character counts (§2.3). CTA counts are from the payload.

| Block (`templateName`) | What it contains | Alignment / geometry | Media ratio | Block padding | Copy limit | CTA | Chosen instead of |
|---|---|---|---|---|---|---|---|
| `hero` | headline, 1–3 subheads, CTA group, disclaimer | centred; copy `3..-3` (8 cols); top pad **120 px** | full-bleed background | `paddingBlockStart 120`, `BlockEnd 48`, inline 48 | headline median 19, max 52 ch | 2 | single-slide equivalent of `hero_carousel_slide` |
| `hero_carousel_slide` | media + scrim + header/subheader lines + CTA + disclaimer | copy `3..-3`, rows `2..-2`; CTA row anchored `row -1` | full-bleed; `viewport 85` (ultrawide 90, small-desktop 83) | inline 48 → tablet 36 → mobile 24 | headline ≤ 52 ch | 2 | used when the page has one product and wants a full screen |
| `homepage_hero_carousel_slide` | same slots, `gridRows: 2` | copy spans the two rows | full-bleed; **`viewport 80`, mobile 90** | mobile 24 | ≤ 52 ch | 2 | the 8-row hero is for product pages; the homepage flattens it |
| `section_header_group` | eyebrow → headline → subhead → description → CTA | copy `2..12`, **centred**; no media | — | fit-content | eyebrow ~15 ch, headline ≤ 52, description ≤ 542 | 0 or 2 | used as the "chapter opener" between media blocks |
| `basic_section` | media, headline, description, CTA | media **`1..13`** (full bleed), copy **`2..12`**, stacked | intrinsic, `object-fit: cover` | fit-content | description median 168 ch | 0–2 | the workhorse; image then text |
| `basic_section_sub` | same, media **inset** `2..12` | media and copy both `2..12`, copy pad-top 24 | intrinsic | fit-content | as above | 0–2 | when the image should not touch the viewport edge |
| `basic_section_centered` | same, copy centred | media `1..13`, copy `2..12` centred | intrinsic | fit-content | as above | 0–2 | for a single sentence that must read as a statement |
| `basic_section_with_info_card_group` | media, headline, description, **2–4 info cards**, CTA | media `1..13`; copy + cards `2..12` | intrinsic | fit-content | card header ≤ 5 words; card body 1 sentence | 0–2 | when the claim needs three parallel proofs |
| `text-with-media` | media **left**, copy **right** (3 cols) | media `2..9`, copy `9..12` | intrinsic | 12 px mobile inline | description ≤ 168 ch | 0–2 | the only asymmetric split in the set |
| `text-with-media-media-at-end` | copy **left** (3 cols), media **right** | copy `2..5`, media `5..12` | intrinsic | as above | as above | 0–2 | mirrored rhythm after a `text-with-media` |
| `tab_switch_slide` | model tabs, headings, badge group, disclaimer | headings `3..-3`; headers `3..7`; badges `7..-3`; disclaimer `3..-3`; headings `marginBlockEnd 256` | background media behind | inline 24, top 48/64 | tab label 1–2 words | 0 | the in-page trim switcher (§2.5) |
| `product_card_carousel_slide` | image + scrim, eyebrow, title, price line, 2 CTAs | **1 col × 3 rows**, padding 40 | card-sized, 3 per row | 32–40 | eyebrow ~5 words, title 2–3 words | 2 | the homepage catalogue rail |
| `info_card_carousel_slide` | one info card per slide | 1×1 | — | — | as info card | 0 | mobile fallback for the card group |

### 2.3 Measured copy lengths (the real editorial contract)

From every non-empty `component_*` slot in the five product/careers payloads [S2][S3][S4][S5][S6]:

| Slot | n | min | median | max | Reading |
|---|---:|---:|---:|---:|---|
| `header_line1` (the claim) | 91 | 7 | **19** | **52** | 3–6 words; 52 ch is the hard ceiling seen |
| `subheader_line1` (the lead) | 18 | 11 | 29 | 125 | one clause |
| `description_line1` (body) | 63 | 52 | **168** | **542** | one sentence, occasionally two |
| `heading1` (card title) | 7 | — | 15 | — | noun phrase |
| `disclaimer_line1` | 1 | — | 66 | — | legal, 12 px |

The ceiling is structural: at 48/56 a 52-character headline is two lines inside `2..12`; the card title's 15 characters is exactly what fits a 3-up tile at 270 px media width. Tesla is not writing short by taste alone — the blocks enforce it.

### 2.4 Page sequences (what order Tesla actually uses)

| Page | Sequence | Modules |
|---|---|---|
| `/` (2026-08-15) | hero carousel (3 slides) → single hero slide → `FSDCard` → product cards (5: Model Y L, Model 3, Model Y, Cybertruck, CPO) → product cards (4 energy) | 4 modules, **no map, no legal module** [S1] |
| `/model3` | hero carousel (3) → tab switch (trim selector) → 8 `basic_section`/`basic_section_sub` → `specs` → 100vh media → … → `specs` → … → `specs` | 30 modules, **3 spec tables**, one tab switch [S2] |
| `/modely` | same rhythm, 33 flex modules + 3 specs + 1 specs table | [S3] |
| `/careers` | 12 flex modules, one `tab_carousel` | [S5] |
| `/energy` | **different renderer**: `tcl-hero` ×4, `tcl-carousel-banner` ×4, `tcl-glue-gallery-advanced-v2` ×2, empty `tcl-showcase-navigation` (JS-filled) | [S7] |
| `/legal` | 26 `rich-text` + 3 `image` + 1 `media-banner` | [S9] |

The rhythm that matters for HAY2010: **hero → one selector → alternating media/copy bands, with a spec table every ~6 bands**. The selector appears once, near the top, and never recurs.

### 2.5 The in-page sub-nav (the one everyone remembers)

Two implementations, both in `tcl-carousel__tab-switch` [S13]:

| Property | Segmented control | Selector (button row) |
|---|---|---|
| Container | height **52 px** (72 with sub-labels), `background: container-alt`, 4 px radius, **4 px padding**, grid of N equal columns | transparent, no height, `gap 8 px`, wraps, centred |
| Item | **44 px** tall, 4 px radius, `17/20 500` ≥1200, `14/20 500` below, `min-width 199 px` ≥1200 | 1 px hairline border, 4 px radius, `16 px` padding, `14 px` label |
| Selected | filled with `background-dialog` (white) | grey fill + `grey-30` border + high-contrast label |
| Mobile (<600) | — | becomes a **vertical list**: `flex-direction: column`, item `inline-size: 100%`, label left-aligned, `max-width 450 px` |
| Sticky? | **No.** No `position: sticky` in its rule set. The TCL sheet's sticky rules target the comparison-table `thead`/footer, the side nav, the fixed-bg/parallax layers and mobile carousel content — never the tab switch | same |

That confirms the dossier §2.5 ("the trim selector is an in-page tab component and is not sticky") and sharpens it: **the sub-nav becomes a stacked list of full-width buttons on a phone**, not a horizontal scroller.

### 2.6 Blocks Tesla does *not* have on marketing pages

| Absent block | Where it actually lives | Evidence |
|---|---|---|
| Accordion / FAQ | only the support theme: `.tcl-theme--support .tcl-accordion__*`; zero `<details>` on `/`, `/model3`, `/about`, `/legal`, `/support` | [S13][S8][S9][S12] |
| Map / locator | not a page block at all; the charging page has **no iframe, no map embed**, only links | [S10] |
| Comparison table | exists (`tcl-comparison-table`) with a **sticky `thead`** and a sticky footer, but is a rare, page-level component | [S13] |
| Gallery | `block-inline-blockgallery` on `/about` only; full-bleed image + `section-header-group`, component padding authored inline as `80 / 48 / 64 px` | [S8] |
| Legal fine print | `component_disclaimer_line1` inside the hero (12 px), or a `rich-text` band — never a boxed callout | [S2][S9] |

## 3. Card / tile anatomy

Three distinct card objects exist. They are not variants of one component.

### 3.1 The image tile (homepage catalogue card)

| Property | Value | Source |
|---|---|---|
| Container | `templateName: product_card_carousel_slide`, **1 column × 3 rows**, card padding 40 px | [S1] |
| Surface | image fills the tile; text sits on a scrim | [S1] |
| Scrim | `"scrim": "black"` on the vehicle tiles; `white` is the most common value site-wide (164 vs 66 black) | [S1][S2] |
| Eyebrow | `component_title1`, e.g. a 5-word category line | [S1] |
| Title | `component_heading1`, 2–3 words | [S1] |
| Descriptor | `component_heading2`, a price or a one-line offer (`Starting at $61,990`) | [S1] |
| Radius | 4 px (`--tcl-border-radius` = `--tds-size--1x`) | [S13] |
| Shadow | none | [S13] |
| CTAs | **2 pills**: primary + `highContrast`, 252 px wide each, 16 px gap, 16 px top margin; `100 %` width each below 600 when there are two | [S13] |
| Whole-tile link? | **No** for this tile — the CTAs are the links | [S1] |
| Hover | none declared | [S13] |

### 3.2 The info card (`infoCardGroup`, 2–4 per group)

| Property | Value |
|---|---|
| Container | `.tcl-info-card-group`: `display:flex`, column gap **24 px**, row gap **12 px**; **switches to `flex-direction: column` below 1200 px** |
| Card | `.tcl-info-card`: radius 4 px, `flex-basis: 100%`, inline padding **24 px** (12 px <600) |
| Variants | `--filled` (grey `#f4f4f4`), `--bordered` (**1 px `rgba(0,0,0,.2)`**), `--transparent` (no padding, no fill) |
| Content rhythm | `padding-block: 32 px 48 px` (24/40 <1200); icon → 16 px gap; eyebrow → 4 px gap; description → 8 px gap |
| Content model | `icon`, `eyebrow` (empty in every observed instance), `header`, `headerSubtext`, `description`, `descriptionLine2`, `descriptionLine3` |
| Observed copy | header 2–5 words (`Phone Key`, `Pet Mode`, `Sentry Mode`, `Load Up`); description exactly **one sentence**, ~50–140 ch |
| Group sizes | **2, 3 or 4** — all three occur on `/modely` |
| Link | none by default; the group is evidence, not navigation |

This is the single most transferable card for HAY2010: it is a *proof* object, not a *product* object.

### 3.3 The horizontal media card (`tcl-card-v2` / `tcl-card-grid__item`)

| Property | Value | Source |
|---|---|---|
| Fill | `--tds-theme-background-container` = `#f4f4f4`; `#f4f4f4` again in the grey scrim | [S13][S15] |
| Radius | 4 px | [S13] |
| Inline padding | 24 px card, **0 below 1200** | [S13] |
| Content padding | 32 px block / 24 px inline (24 px block below 1200) | [S13] |
| Media box | **270 px** wide in `--horizontal` (media height = content height); **200 px** tall in `--vertical` (`flex-direction: column-reverse`) | [S13] |
| Card-grid item media | 144×108 default, **128×96 below 900**; 192 wide (medium), 224 wide (large); icon-as-image 32 px | [S13] |
| Text clamp | `.tcl-card-grid__item-content-block-description--clamped` → `line-clamp: 2` | [S13] |
| Whole-card link | **Yes** in the grid: `.tcl-card-grid__item-link { cursor:pointer; display:flex }` wraps the card | [S13] |
| Nested links | only when the card has a CTA group (then the wrapper is not used) | [S13] |
| Card max width | `75ch + 2 × 16 px` (`--tds-card--width`) | [S15] |

Two link models coexist and must not be mixed: **whole-tile link** (grid item) or **tile with one/two CTAs** (`tcl-card-v2`, image tile). A tile that is both a link and holds links does not occur.

### 3.4 States (the measurable part of "interaction minimalism")

| State | Behaviour | Source |
|---|---|---|
| Hover, card | **none** | [S13] |
| Hover, tile | **none** | [S13] |
| Hover, media (`--zoom-on-hover`, opt-in) | `transform: scale(1.1)`, `transition: transform .3s ease-in-out`, parent `overflow: hidden` | [S13] |
| Hover, button | background swap, `transition: background-color .33s ease` | [S13][S15] |
| Focus | global `:not(input):focus-visible { outline: var(--tds-outline--focus) }` = **2 px solid**, `outline-offset: 2px` | [S15] |
| Tap targets | button **40 px** (`--tds-height--pill`), tab **44 px**, mini button 28 px, large 48 px, header icon buttons 32 px | [S15][S13] |
| Disabled | `.tds--disabled`; opacity only | [S15] |

The absence of a card hover state is a decision, not an omission: with 20 hover rules in 250 KB of component CSS, hover has to be *argued for* to exist.

### 3.5 How a card degrades at mobile widths

| At | Change | Source |
|---|---|---|
| <1200 | `tcl-card-v2` loses its 24 px inline padding; info-card group becomes a **column**; content padding 32/48 → 24/40 | [S13] |
| <900 | horizontal card media 144×108 → **128×96** | [S13] |
| <600 | card grid `grid-template-columns: none` (one column), **radius 0**, asset radius 0; two CTAs go full width | [S13] |
| <600 | media tile keeps its 4 px radius (it is a media element, not a grid item) | [S13] |

## 4. Minimalism as a system, not a vibe

Each rule below is tied to a number that can be re-measured.

| # | Rule | Measurable observation | Source |
|---|---|---|---|
| 1 | **Few type sizes** | 11–14 typography presets are referenced per page, but they resolve to ~9 rendered sizes (12, 14, 17, 20, 22, 28, 48, 56, 64). The token scale has 14 steps; marketing uses two thirds of it | [S2][S3][S5][S15] |
| 2 | **One heading weight** | every heading preset is `w500`; `w400` is reserved for leads/body; `w700` exists only in the Cyber/replicant themes | [S2][S15] |
| 3 | **One accent, semantic colours only** | `--tds-theme-primary` resolves to `blue-30 #3e6ae1`; the whole TCL sheet hardcodes **20 literal hex values**, of which the saturated ones are the blue ramp (`#3e6ae1`, `#3457b1`, `#2e4994`) plus red/green/yellow status colours | [S13][S15] |
| 4 | **No shadow on content** | `--tds-box-shadow--medium: 0 8px 16px #0000001f` is used by `tds-card--highlighted`, modals and popovers only; content cards carry no shadow | [S15] |
| 5 | **Radius is 4 px or 0** | `--tds-border-radius--card: 4px`, `--tds-border-radius--pill: 4px`; 0 in the Cyber theme and on mobile card grids | [S15][S13] |
| 6 | **Borders are hairlines** | `--tds-border-width--hairline: 1px`, used for dividers, table rows and the bordered info card (`rgba(0,0,0,.2)`); secondary buttons are the only 3 px outline | [S15][S13] |
| 7 | **Image is content** | the hero, `basic_section` and every product tile are an image with text on it; the copy container never has a background of its own | [S1][S2] |
| 8 | **Near-textless bands** | media bands carry a headline (median 19 ch) and one sentence (median 168 ch); no eyebrow + kicker + caption stack | [S2] |
| 9 | **One action per band, two per surface** | 188 of 189 button groups are a **pair** (primary + secondary) inside one hero/tile; a band never carries two *competing* primary actions | [S1][S2] |
| 10 | **Whitespace is a step, not a ratio** | block padding is 8 px-quantised: 0/8/16/24/32/40/48/56/64/80/88/104/120/128/144; the common steps are 24, 48, 80, 120, 128 | [S2][S3] |
| 11 | **Deliberately absent** | no badges on marketing blocks (badge groups exist only on Cybertruck and the trim selector), no icon set beyond 24 px line icons in utilities, no charts, no decorative gradients (gradients are scrims only) | [S1][S15] |
| 12 | **Alignment is binary** | every container is either `center` or start-aligned at the same left edge (`column 2`); there is no third alignment | [S2][S5] |

**Scrim as the only "decoration":** gradients exist solely to make text legible over media — `linear-gradient(to top, transparent, black|white)`, sized **10 / 20 / 30 / 60 %** of the media height, with an opacity multiplier, start or end, vertical by default and horizontal on request [S13]. That is the entire visual-effects budget.

## 5. Responsive grammar

### 5.1 The numbers

| Layer | Desktop | Tablet | Mobile | Source |
|---|---|---|---|---|
| Module grid tracks | **12** | **8** (`gridCols: 8`) | **2** (`gridCols: 2`) | [S2][S3] |
| Track gap | **24 px** | 24 | 24 | [S2] |
| Container inline padding | 48 px | 36 px | 24 px | [S2] |
| Layout-builder gutter | 36 px | 36 px | 24 px / 12 px | [S15] |
| Card grid columns | `repeat(N, 1fr)`, N = 2/3/4 | same until 900 | **1**, radius 0 | [S13] |
| Info card group | row | **column (<1200)** | column | [S13] |
| Tab selector | row, 199 px min | row, 14 px label | **column, full width** | [S13] |
| Hero height | 80 / 85 / 100 vh | — | **90 vh** (homepage) | [S1][S2] |

### 5.2 Reflow per block

| Block | Desktop | Tablet | Mobile |
|---|---|---|---|
| `basic_section` | media full-bleed, copy 10 cols | same, 8 tracks, inline 36 | same, 2 tracks, inline 24 |
| `text-with-media` | media 7 cols / copy 3 cols | stacked | stacked, inline 24 |
| `text-with-media-media-at-end` | copy 3 / media 7 | stacked | stacked |
| `hero` | copy 8 cols centred, 120 px top | centred | centred, 24 px inline |
| `product_card_carousel` | 3-up freeflow rail | 2–3-up | 1-up, radius 0 |
| `info_card_group` | 2–4 across | **stacked** | stacked |
| `specs table` | 10 columns ≥1200, 8 below | 8 | **2**, padding 80 → 104 px |
| `comparison table` | fixed layout, sticky first column | scroll | scroll |

### 5.3 What stays fixed

- **Gutter between cards**: 24 px at every width (`column-gap`/`row-gap: var(--tds-size--3x)`).
- **Radius on media**: 4 px, including on mobile, where the *card grid* loses it but media keeps it.
- **Media `object-fit: cover`** and its 3 art-directed crops (desktop / portrait / mobile), selected by `<source media="…">` — the ratio changes, the crop point does not [S8].
- **Type scale steps**: sizes change at 600/900/1200 as discrete overrides (`"typography":"h1"` + `"desktopConfigOverwrite":{"typography":"f48l56w500"}`), **not** fluid `clamp()`. 69 nodes use that exact pair [S2].

### 5.4 Type on small screens

Mobile is a *different preset*, not a scaled one. The semantic presets are mobile-first (`h1` 28/36, `h2` 24/28, `h3` 20/28, `h4` 17/20, body 14/20, caption 12/18) and the desktop override lifts them (`f48l56w500` etc.) [S15][S2]. Side effect worth knowing: 124 nodes carry a desktop-sized preset **with no mobile override**, so a 48 px headline can stay 48 px on a 390 px screen (§9).

## 6. Motion and interaction minimalism

| Element | Behaviour | Timing | Source |
|---|---|---|---|
| Hero carousel | auto-rotates when configured (`stacked`), manual controls otherwise | `autorotationDelay` **10 s** (home) / **5 s** (model3) | [S1][S2] |
| Carousel dots | 12 px **squares**, 4 px radius, unselected `opacity: .5` | — | [S13] |
| Carousel arrows | white 75 % pill, `backdrop-filter: blur(4px)`, `0 4px 4px #00000040`, inset 48 px, top 40 % | — | [S13] |
| Media reveal | `opacity 0 → 1`, `translateY(16px) → 0` | **.8 s** `ease-in-out` | [S13] |
| Media zoom (opt-in) | `scale(1 → 1.1)` | **.3 s** `ease-in-out` | [S13] |
| Button hover | background colour swap | **.33 s** `ease` | [S15] |
| Mega-menu sheet | `translateY(-96px)` → 0 | **.5 s** `cubic-bezier(.5,0,0,.75)` | dossier §6 |
| Permanent CTA (mobile) | `showCta` / `hideCta` keyframes | **.25 s**, only under `prefers-reduced-motion: no-preference` | [S15] |
| Showcase down-arrow | infinite bounce | **2 s** loop | [S15] |
| Active chapter tab | media cross-fade `opacity` | **.3 s** `ease-out` | [S13] |

**What never animates:** cards, tiles, rows, tables, the header (sticky, no hide-on-scroll), and page transitions. There is no page-transition system, no view-transition, no parallax on the homepage (`tcl-parallax-effect--off`), no scroll-snap (`tcl-homepage-no-scroll-snapping`) — although a scroll-snap *showcase* exists in the system for other pages (`--tcl-showcase-screen-block-size: 100vh`).

**Reduced motion:** one base rule, `@media (prefers-reduced-motion: reduce){ *,:after,:before{ animation:none!important; transition:none!important } }`, in the design-system sheet [S15]. The TCL component sheet contains **zero** `prefers-reduced-motion` rules [S13] — the kill switch works because it is global and `!important`, not because components opt in. Copy the *behaviour*, not the mechanism: in Tailwind, gate motion with `motion-safe:`.

## 7. Transfer map

Verdicts are against HAY2010's contract: French B2B contractor, proof-before-decoration, navy/white/orange, 76 px header with badge, 5 flat links, 4-column footer.

| Tesla pattern | Verdict | Why |
|---|---|---|
| `section_header_group` (eyebrow → claim → proof line → CTA) | **Transferable** | Already the ADR-0007 grammar. Tesla's version proves the four-slot discipline and the ≤52-character claim. |
| 100 vh full-bleed hero, 2 pills | **With modification** | Keep the full-viewport typographic hero; drop to one primary + one text link, because HAY2010 has no transaction to start. |
| Autoplaying hero carousel (5–10 s) | **Not transferable** | Rotating three claims hides two of them and gives the page a pulse a proof-led site cannot justify. Static hero. |
| `basic_section` (full-bleed image, 10-col copy) | **With modification** | Excellent rhythm, but it is image-first. Use only once a photograph is cleared; until then the same block with a navy field and no media. |
| `basic_section_sub` (inset image) | **Transferable** | Works without a hero image; the inset keeps the page from feeling like a template. |
| `text-with-media` 7/3 split | **With modification** | 3 columns ≈ 300 px at 1440 is too narrow for French B2B paragraphs. Use 5/7 or 4/8 and keep Tesla's *asymmetry*, not its ratio. |
| Info card group, 2–4, filled | **Transferable** | The best fit on the site: moyens, certifications, garanties, repères. Keep 2-up at tablet instead of Tesla's column collapse. |
| Product tile with image + 2 CTAs | **Not transferable as-is** | HAY2010 has no product to order and no photography. Its equivalent is a *domaine* row: title, one proof line, one link, no image. |
| Whole-tile link (grid item) | **Transferable** | One target per tile, large hit area, no nested-link ambiguity. |
| Tab selector / segmented control | **With modification** | Usable as the Réalisations filter at two Domaines (already the ADR rule); Tesla's 199 px minimum does not survive French labels — allow wrapping. |
| Comparison table with sticky head | **With modification** | Good for a prestations × domaines matrix; must become a card list below 600 px, since Tesla's version scrolls horizontally. |
| Specs table | **With modification** | Fiche technique per domaine is plausible; Tesla's 104 px block padding is too airy for a 12-row table. |
| Chapter selector (`vertical-carousel-v2--card`) | **Not transferable** | Requires a media library per chapter. |
| Gallery block | **With modification** | Only with cleared site photography; otherwise it becomes an empty promise. |
| Accordion (support theme) | **With modification** | Legitimate for méthode/qualité long-form, not as a marketing FAQ. |
| Map / locator | **Not transferable** | No map block exists on Tesla marketing pages, and HAY2010 has one site. |
| Mega-menu | **Not transferable** | Already rejected in the dossier and ADR-0007. |
| Footer meta row | **Not transferable** | HAY2010's footer carries legal identity and institutional links. |
| Scroll-snap showcase | **Not transferable** | Fights the reading pattern of a proof site and breaks keyboard scroll expectations. |

## 8. How this should change the HAY2010 build

1. **Model a page as an ordered list of typed blocks**, not as bespoke JSX per route: a discriminated union (`hero | headerBand | mediaBand | splitBand | cardGroup | tableBand | prose`) rendered by one `<PageBlocks>` switch. Tesla's 19 template names exist because the renderer is generic; HAY2010 needs ~7.
2. **Encode 12 → 8 → 2 tracks once**, in a container primitive, and let blocks declare spans as data. Do not write `grid-cols-12` per section; the tablet/mobile collapse is the part that breaks first.
3. **One `SectionHeader` with exactly four slots** (eyebrow, claim, proof line, CTA) and enforced budgets: claim ≤ 60 characters, proof ≤ 160. Tesla's measured medians (19 / 168) are the calibration, not a suggestion.
4. **One card primitive, two link modes**: either the whole card is a link, or the card contains a single CTA — never both. Flat surface, hairline or fill, no shadow, no hover lift; if a hover is added, it must be `motion-safe` and ≤ 200 ms.
5. **Keep the card grid's mobile behaviour**: 1 column, full-bleed, square corners below 640 px. It reads as content, not as a widget, and it removes a radius decision from every breakpoint.
6. **Cap the type roles at eight** and express breakpoint changes as tokens, not per-component overrides. Tesla's discipline is fewer *roles*, not smaller type.
7. **No autoplay, no carousel, no scroll-snap** unless the owner asks: they are the parts of Tesla's grammar that a B2B proof site cannot carry.
8. **Keep motion to two effects** (a media reveal and a hover state), both `motion-safe`, plus the global reduced-motion guard. Do not port Tesla's `.8s` reveal; 250–300 ms is the repo's motion contract.
9. **Media ratio is a prop per band**, with an art-directed mobile crop (`16:9` desktop, `1:1` or `3:4` mobile is Tesla's explicit override set) — not a global aspect on all images.
10. **No placeholder tiles.** Tesla never renders an empty card; the repo's "0 published → Références sur demande" rule is the same instinct and should stay.

## 9. Gaps, uncertainty and corrections to the dossier

### Corrections (say them plainly)

| Dossier claim | What the evidence shows |
|---|---|
| §2.2 "100 svh full-bleed hero" on the homepage | The homepage hero is `viewport 80` desktop, **90 on mobile**; `/model3` is 85 (83 small-desktop, 90 ultrawide); other heroes are 100. 100 svh is a CSS base, not the homepage's configuration [S1][S2]. |
| §2.2 "one CTA per tile" | Tiles carry **two** (primary + `highContrast`). 188 of 189 button groups hold exactly two buttons [S1][S2]. |
| §2.2 rows 6–7: charging map, then legal rich text, on the homepage | Neither is in the 2026-08-15 capture. The homepage is 4 modules: hero carousel (3) → single hero slide → `FSDCard` → 2 product-card rails (5 + 4). No `findus`, no map, no legal module [S1]. |
| §6 "scroll reveal: 40 px up, 0.5 s, ≥600 px" | Not present in the 2026-08/11 CSS retrieved here. The only reveal is `opacity 0→1` + `translateY(16px)` over **.8 s** on `.tcl-react-media-slide-in-animation` [S13]. The 40 px/0.5 s figure was not reproducible and should be treated as unverified. |
| §5.2 "no card shadows" | True for content, false for the system: `.tds-card--highlighted` uses `0 8px 16px #0000001f` (modals/popovers too) [S15]. |
| §4.3 "eight working sizes" | Nine to ten rendered sizes are in use (12, 14, 17, 20, 22, 28, 48, 56, 64) [S2][S3]. |

### Sharpened (not wrong, just less precise than the evidence)

- §2.5 "the trim selector is not sticky" — correct, and the reason is structural: the only sticky elements in the component sheet are the comparison-table head/footer, the side nav and the fixed-bg parallax [S13].
- §3 "12-column grid, 24/36 px gutters" — correct, and the grid **changes track count** to 8 and 2 at tablet/mobile rather than only re-spanning [S2].
- §2.1 header — correct; the header markup is client-rendered, so the 2026 label set remains unverified (unchanged from the dossier).

### Still unverified

1. **No rendered DOM after 2025-11-21.** urlscan has returned 403 for every homepage scan since; the DOM endpoint now needs an API key [S18]. Anything "as rendered" is dated.
2. **Hydrated heading levels.** Server HTML has **no `<h1>`** on `/` and `/model3`; the payload's `headingLevel` field is only ever `""` (110) or `"body"` (62), so the semantic tag is derived from the typography preset at hydration. Whether the result is an `<h1>` is unknown [S1][S2].
3. **`.f48l56w500` definition.** The preset classes are not in the four CSS bundles retrieved; their mobile behaviour is inferred from the absence of `mobileConfigOverwrite` on 124 nodes.
4. **Hover/focus added by React.** The CSS declares no card hover; a JS-added class could still change the surface.
5. **Carousel pause on hover/focus**, autoplay stop rules and `prefers-reduced-motion` interaction are JS behaviour, not in CSS.
6. **`/energy` uses a third renderer** (`tcl-hero`, `tcl-glue-gallery-advanced-v2`, `tcl-showcase-navigation`) that is only partly mapped here.
7. **Footer.** In server HTML it is an empty element (`<footer class="tcl-footer tds-scrim--black">`) filled by JS; the eight-link row in the dossier comes from the 2025-11-21 rendered capture only. The `tds-scrim--black` class on `/model3` also raises a question about whether the footer is light or dark on product pages — unverified.

## Open questions for the owner

1. **Which Tesla surface is the reference** — the catalogue homepage (image tiles, no prose) or a model page (alternating media bands, spec tables)? They are different grammars and only the second fits a company profile.
2. **Two CTAs or one per band?** Tesla's default is a pair. HAY2010's current contract is one primary plus a link. Which becomes the rule?
3. **Do we want a sticky in-page index** on long Domaine pages? Tesla does not have one outside comparison tables; if we add it, it is our invention, not a reference.
4. **Photography**: if one image is cleared, do we commit to `16:9` desktop / `1:1` mobile, or keep the typographic hero and use images only inside bands?
5. **Card hover**: none (Tesla) or a 150–200 ms surface change (current repo habit)? The two produce visibly different perceived speed.
6. **Comparison table**: do we have the data for a prestations × domaines matrix, or would it be a table of one row?
7. **Info cards on tablet**: Tesla stacks them below 1200 px. At 768 px, two-up would be denser and probably better for a B2B reader — do we deviate deliberately?
8. **Confirm no autoplay anywhere**, including the Réalisations filter transitions.

## Sources

All URLs were fetched by this agent on **2026-12-13** (Africa/Casablanca). Wayback URLs use the `id_` raw modifier; the snapshot timestamp is in the URL. Status is what `curl` reported on that fetch.

- **[S1]** Tesla homepage, Wayback snapshot **2026-08-15 20:00:28** — 1,186,473 B; 4 flex modules, hero 80/90 vh, `autorotationDelay: 10`, product-card content model, no `<h1>`, no map — https://web.archive.org/web/20260815200028id_/https://www.tesla.com/ — **200**
- **[S2]** Tesla Model 3, Wayback **2026-08-12 14:19:18** — 1,390,690 B; 27 `tesla_flex_module_v2` + 3 `specs`; `templateName` set, container geometry, 12/8/2 grid, `h1`→`f48l56w500` overrides — https://web.archive.org/web/20260812141918id_/https://www.tesla.com/model3 — **200**
- **[S3]** Tesla Model Y, Wayback **2026-07-13 07:06:19** — 1,463,063 B; 33 flex modules, info-card groups of 2/3/4, specs table — https://web.archive.org/web/20260713070619id_/https://www.tesla.com/modely — **200**
- **[S4]** Tesla Cybertruck, Wayback **2026-07-20 00:36:53** — 1,517,467 B; badge groups, replicant theme, alternate presets (`f22l30w500`) — https://web.archive.org/web/20260720003653id_/https://www.tesla.com/cybertruck — **200**
- **[S5]** Tesla Careers, Wayback **2026-08-13 06:41:11** — 1,173,006 B; 12 flex modules, one `tab_carousel` — https://web.archive.org/web/20260813064111id_/https://www.tesla.com/careers — **200**
- **[S6]** Tesla Megapack, Wayback **2026-07-19 10:33:29** — 1,142,245 B; 12 flex modules — https://web.archive.org/web/20260719103329id_/https://www.tesla.com/megapack — **200**
- **[S7]** Tesla Energy, Wayback **2026-12-12 00:33:52** — 1,046,201 B after gunzip; `tcl-hero` ×4, `tcl-carousel-banner`, `tcl-glue-gallery-advanced-v2`, empty `tcl-showcase-navigation` — https://web.archive.org/web/20261212003352id_/https://www.tesla.com/energy — **200** (served `Content-Encoding: gzip`)
- **[S8]** Tesla About, Wayback **2026-07-17 07:52:39** — 1,078,559 B; server-rendered layout builder, `block-inline-blockgallery`, `banner-header`, inline component padding 80/48/64 px, `<source media>` crops — https://web.archive.org/web/20260717075239id_/https://www.tesla.com/about — **200**
- **[S9]** Tesla Legal index, Wayback **2026-07-14 04:07:39** — 1,049,332 B; 26 `rich-text` + 3 `image` + 1 `media-banner`, no `<h1>` — https://web.archive.org/web/20260714040739id_/https://www.tesla.com/legal — **200**
- **[S10]** Tesla Charging, Wayback **2026-08-13 05:27:59** — 1,087,330 B; `hero`, `banner-header`, `text-on-media`, `rich-text`; **no iframe, no map embed** — https://web.archive.org/web/20260813052759id_/https://www.tesla.com/charging — **200**
- **[S11]** Tesla `/models`, Wayback **2026-08-13 21:15:08** — 1,519,457 B; `tesla_tab_carousel` + `tesla_specs_table` — https://web.archive.org/web/20260813211508id_/https://www.tesla.com/models — **200**
- **[S12]** Tesla Support, Wayback **2026-08-13 05:19:54** — 139,544 B; server-rendered, no `<details>`, support-theme accordion classes only — https://web.archive.org/web/20260813051954id_/https://www.tesla.com/support — **200**
- **[S13]** **TCL React component stylesheet 1.22.3** (the build `/model3` loads), Wayback **2026-08-02 20:44:46** — 249,910 B; card, card-grid, info-card, tab-switch, specs/comparison table, media gradient scrims, hover inventory, grid geometry — https://web.archive.org/web/20260802204446id_/https://assets-tcl.tesla.com/tcl-react/1.22.3/tcl-react.umd.css — **200**
- **[S14]** TCL React stylesheet **1.26.11**, Wayback **2026-09-01 07:09:21** — 291,388 B; cross-check of sticky selectors and card rules against 1.22.3 — https://web.archive.org/web/20260901070921id_/https://assets-tcl.tesla.com/tcl-react/1.26.11/tcl-react.umd.css — **200**
- **[S15]** Tesla design-system CSS aggregate (`delta=0`, `language=en`), Wayback **2026-11-10 07:08:19** — 449,799 B; `--tds-*` tokens, `.tds-card`, `.tds-btn`, focus, reduced-motion kill switch, accordion/support theme, showcase keyframes — https://web.archive.org/web/20261110070819id_/https://www.tesla.com/assets/css/css_0JIGzqDCb16kgrGwGGF07s-Zknvf9cUrOGFwdG4yjSQ.css?delta=0&language=en&theme=tesla_frontend — **200**
- **[S16]** Live `https://www.tesla.com/`, fetched **2026-12-13** with a desktop Chrome UA and browser `Accept`/`Accept-Language` headers — **403**, 365 B — documented block, not a source of claims
- **[S17]** Wayback CDX API query for `www.tesla.com/` 2026 captures — shows the last full-size homepage record at **2026-08-15** and every record after ~2026-10 at 3.3–4.6 KB (the archived 403 page) — http://web.archive.org/cdx/search/cdx?url=www.tesla.com/&output=json&filter=statuscode:200&from=20260101&to=20261213&fl=timestamp,length — **200**
- **[S18]** urlscan.io search API for `page.url:"https://www.tesla.com/"` — 45 results, the most recent 100 checked all `status: 403`; `https://urlscan.io/dom/<id>/` answered **403** without a key — https://urlscan.io/api/v1/search/?q=page.url%3A%22https%3A%2F%2Fwww.tesla.com%2F%22&size=100 — **200** (search), **403** (DOM endpoint)

---

*Method note:* live tesla.com and every Tesla CSS host returned 403 from this network on 2026-12-13, so the analysis was performed on Wayback-served HTML/CSS that returned 200. Values were read with a small scratch CSS tokenizer and a JSON parser over the AEM payloads (`<script type="application/json" data-info="react-data-…">`); no Tesla file was copied into the repository. Class names and custom-property names are quoted as evidence, not reproduced as code.
