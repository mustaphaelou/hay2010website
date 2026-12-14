# tesla.com — structure, typography and design research

**Last updated:** 2026-12-12
**Companion (2026-12-13):** [block vocabulary, card anatomy and minimal UI/UX](tesla-layout-blocks-and-minimal-ui.md). Its §9 corrects six figures in this file — hero height, CTA count, the homepage modules, reveal timing, the highlighted-card shadow and the number of rendered sizes. Read those corrections before quoting a figure below.
**Scope guard:** Read-only inspiration research for HAY2010. No Tesla copy, image, code or font file is reproduced or added to the repo. Tesla's typeface is proprietary and is **not** proposed for shipping. Figures below come from Tesla-served HTML, CSS and font binaries, or from dated captures of those files; where the live site blocked access, the archived page is cited and its snapshot date is recorded.

## TL;DR

- Tesla's current typeface is **Universal Sans Display / Universal Sans Text**, a proprietary Family Type family designed by Briton Smith — not Gotham. The WOFF2 files are 38 KB subsets (511 glyphs, Latin + some Greek), five weights per cut, `font-display: swap`, no font preload. HAY2010 cannot ship it; Poppins stays unless the owner reopens the brand contract.
- The design is a **flat, image-led catalogue**, not a long marketing essay: 56 px sticky white header, five centred nav items plus three icon actions, a 100 svh full-bleed hero, then product tiles. No card shadows, 0–4 px radii, one electric-blue accent.
- The type is **smaller and tighter than HAY2010's**: 14/20 body, 12/18 legal, 48/56–64/64 display at weight 500, line-height 1.0–1.17, tracking 0. The premium feel comes from restraint and production value, not giant type.
- Layout: 12-column grid, 1060 px default container (1824 px max variant), 24/36 px gutters, 48/40/24 px default section padding, 75 ch text measure, 100 svh hero.
- Transferable: hierarchy, white space, sticky header, 100 svh hero, the eyebrow → headline → lead → CTA section header, one accent, flat surfaces, reduced-motion discipline. Not transferable: the proprietary font, 14 px body, mega-menu, one-product funnel, near-textless pages, one-row footer and photography HAY2010 does not yet have.

## 1. Evidence and dead ends

- **Live site blocked.** On 2026-12-12 `https://www.tesla.com/`, `/model3`, `/energy`, `/shop` and `shop.tesla.com` all returned Akamai `403 Access Denied` to both `curl` (with browser headers) and headless Chromium. No live page or asset could be read from this network.
- **Primary evidence used instead:** dated Wayback captures of Tesla HTML/CSS, Tesla-hosted WOFF2 binaries from `digitalassets.tesla.com`, and one rendered-DOM/text capture (urlscan.io, 2025-11-21) with its screenshot [S10][S11]. All source URLs in §Sources returned HTTP 200 when re-fetched on 2026-12-12.
- **2026 nav caveat.** The 2026 header is a client-rendered shell (`<div id="mega-menu"></div>`); the shell's menu bundle is not retrievable from the archive. The last successful rendered capture is **2025-11-21** [S10][S11]. The 2026 pages still sell the same vehicle/energy/charging product set, but the **five top-level labels are carried over from that capture and are not independently verified for 2026**. The nav table below is dated accordingly.
- **`/models` is not an index.** It returns the Model S page (“Model S - Luxury Electric Sedan”) [S5]. Tesla's vehicle index is the homepage tile grid, not `/models`.
- **`/shop` is a separate host** (`shop.tesla.com`) and was also blocked; `/account` is `auth.tesla.com`. Neither is described here.
- **Font evidence** was obtained by decompressing the WOFF2 Brotli stream and parsing the `name`, `maxp` and `OS/2` tables with a local Node script (the script is scratch-only, not in the repo).

## 2. Structure and information architecture

### 2.1 Global header and mega-menu

The header is 56 px tall, solid white, sticky to the top at every breakpoint, with the Tesla wordmark left, the primary nav centred and three icon-only actions right. There is no text “Support / Account” pair and no header CTA; the commercial CTAs live in the hero and tiles. The menu is a full **mega-menu**, not a plain dropdown: product cards with dual “Learn / Order” links plus grouped link columns [S10][S11].

| # | Top-level label | Mega-menu contents (rendered 2025-11-21) |
|---|---|---|
| 1 | **Vehicles** | Product cards: Model S, Model 3, Model Y, Model X, Cybertruck (each Learn / Order). Inventory (New / Pre-Owned). Links: Full Self-Driving (Supervised), Current Offers, Demo Drive, Trade-in, Vehicle Safety Report, Pre-Owned, Features, Help Me Charge, Help Me Choose, Compare, Safety, Fleet, Semi, Roadster, Robotaxi. |
| 2 | **Energy** | Product cards: Solar Panels, Solar Roof, Powerwall, Megapack (Learn / Order). Links: Schedule a Consultation, Why Solar, Incentives, Support, Partner with Tesla, Commercial, Utilities. |
| 3 | **Charging** | Cards: Charging, Home Charging, Supercharging, Wall Connector for Business, Supercharger for Business. Links: Help Me Charge, Charging Calculator, Charging With NACS, Supercharger Voting, Host a Supercharger. |
| 4 | **Discover** | Resources: Demo Drive, Insurance, Current Offers, Learn, Video Guides, Customer Stories, Events, Safety. Location Services: Find Us, Find a Collision Center, Find a Certified Installer. Company: About, Careers, Investor Relations. |
| 5 | **Shop** | Charging, Vehicle Accessories, Apparel, Lifestyle. |

Right-side actions in the rendered capture are three **icons**: help, locale and account [S11]. This is the “nav gives way to utility” moment — not a single CTA.

Behaviour, from CSS [S7]:

- Header height token: `--tds-site-header--height: var(--tds-size--7x)` = **56 px**.
- `section:has(> .tds-site-header-wrapper) { position: sticky; top: 0; z-index: 1000; }` at all widths.
- Mega panel: top sheet at ≥1200 px (max 90 dvh, slides from `translateY(-96px)`), full-screen panel on small screens (100 dvh). Transition `0.5s cubic-bezier(0.5, 0, 0, 0.75)` with a backdrop.
- Page body classes on the 2026 homepage: `tds-menu-header--sticky-without-slide--desktop`, `tds-site-header--white-background--desktop`, `tds-menu-header-transparent--light` — the header is sticky without a hide-on-scroll slide, white by default, with a transparent-over-light variant [S1].

### 2.2 Homepage section sequence

The 2026 homepage is a **catalogue grid**, not a linear narrative. It opens with a three-slide hero carousel and then tiles for each product. The hero plus eight commercial tiles detected in the payload are below [S1]:

| Order | Module | Copy / offer | CTA |
|---|---|---|---|
| 1 | Hero carousel | “Introducing Model Y L Premium — Three Rows, Six Seats”; then Model 3 “1.99% APR Available”; then Model Y “0.99% APR Available” | “Order Now” + “Learn More” |
| 2 | Feature card | “Full Self-Driving (Supervised) — Makes every drive easier. Subscribe for $99/mo.” | Learn / subscribe |
| 3 | Vehicle tiles | Model 3, Model Y, Cybertruck | Order Now / Learn More |
| 4 | CPO tile | “Certified Pre-Owned — Fully inspected, refurbished and road ready…” | View Inventory |
| 5 | Energy tiles | Solar Panels, Powerwall, Megapack, Solar Roof | Order Now / Learn More |
| 6 | Charging map | “Find Your Charge” network map | Find Us |
| 7 | Legal rich text | Price, subscription and destination-fee disclaimers | — |

Hero typography is an AEM preset `f48l56w500` (48 px / 56 px, weight 500) for the headline, `f20l28w400` for the subhead, `body` (14/20) and `caption` (12/18) for the fine print; the hero grid is **12 columns × 2 rows**, with headings centred across the top and the CTA/tab row at the bottom, 32 px inline padding and 48/32 px block padding [S1].

### 2.3 Page archetypes and their rhythm

| Archetype | Example | Section rhythm | CTA pattern |
|---|---|---|---|
| **Catalogue homepage** | `/` | Hero carousel → feature card → vehicle tiles → CPO → energy tiles → charging map → legal | Two CTAs on hero; one per tile |
| **Vehicle / model page** | `/model3`, `/modely` | 100 svh hero → “Meet Model 3” header group (eyebrow, H1, subhead, 20 px lead) → in-page trim/tab selector → alternating `basic_section` (short copy + full-bleed image), `basic_section_with_info_card_group` (2–4 cards), `text-with-media-media-at-end` → safety / FSD → repeat for Premium / Performance / L trims → specs / compare | One primary “Design Yours” in each hero |
| **Energy hub** | `/energy` | Full-bleed hero → two CTAs → showcase galleries (image tiles) → product cards; very little body copy | “Get a Solar Quote” + “Speak With a Tesla Advisor” |
| **Support hub** | `/support` | Search → trending topics → left sidebar taxonomy (Vehicles, Energy, Features and Charging, Service and Collision Repair, Tesla Account) → content cards → footer | Search / contact options, not buy |
| **Legal index** | `/legal` | H2 index: Privacy, Legal, Additional Resources; link hub, no H1 | Links only |
| **Company** | `/about` | H1 “About Us” → “The Future is Sustainable” → “Join Us” | Careers / mission links |
| **Shop / account** | `shop.tesla.com`, `auth.tesla.com` | Not captured — separate hosts, blocked | Unverified |

The repeated vehicle-page unit is the **section header group**: small eyebrow → headline → one-line subhead → 20/28 lead → optional CTA, centred on white or over a full-bleed image. Then an image-led section, then a card group. The page is long (31 JSON config blocks on Model 3, 38 on Model Y) and repeats the same rhythm for each trim [S2][S3].

### 2.4 Footer

Tesla has **no column footer**. The footer is a single centred meta row, 14/20, weight 500, low-contrast grey, with 4 px mobile / 8 px desktop vertical padding per item [S6][S7][S10]:

`Tesla © 2025 · Privacy & Legal · Vehicle Recalls · Contact · News · Get Updates · Locations · Learn`

The year is dynamic; the capture happens to read 2025. The support page (whose footer still reads 2024) carries the same eight links, so the taxonomy is stable; only the year changes [S6][S10]. There is no newsletter, no social row, no sitemap and no address. It is deliberately a legal/utility strip, not an institutional footer.

### 2.5 Mobile nav, sticky elements and sub-nav

- **Mobile:** the header collapses to wordmark + hamburger; the menu is a full-screen panel (`100%` width, `100dvh`, `border-radius: 0`) with the same mega-menu content, closing to a top sheet at ≥1200 px [S7]. The mobile panel was verified in CSS, not visually captured.
- **No persistent secondary “Models / Inventory” bar observed.** The trim selector is an in-page tab component and is not sticky in the CSS. The only sticky navigation verified is the global header. The design system includes a sticky sidenav variant (`tds-sidenav--sticky`), but the support page's sidebar was not verified as one [S6][S7].
- **Permanent CTA:** a `tcl-permanent-cta` section is present but hidden initially; the page JS reveals it after a scroll threshold. Its mobile animation is 0.25 s [S1][S7].
- **Cookie consent:** the 2025 capture shows a bottom bar with title, explanation and “Accept / Reject” buttons; it is injected by a separate cookie-banner script, so its exact positioning CSS is **unverified** [S10][S11].

## 3. Layout system

| Token | Value | Evidence |
|---|---|---|
| Default content container | **1060 px** max width, `margin-inline: auto` | [S7] |
| Container variants | 530 / 742 / 954 / **1824 px** | [S7] |
| Section max width | **2560 px** (`tcl-section--constrained`) | [S7] |
| Page gutter | **24 px** < 600 px; **36 px** ≥ 600 px | [S7] |
| Grid | **12 columns**; spacious layouts use a 10-column main at ≥900 px (`grid-column: 2/12`); 5/7, 30/70, 50/50 splits | [S7] |
| Section padding, default | **48 px** desktop / **40 px** tablet / **24 px** mobile | [S1] |
| Section padding, emphatic | up to **80–120 px** top | [S2] |
| Hero height | `min-height: 100svb`; `height: calc(100svh - top-banner)`; heading at 16 vh desktop / 18 vh mobile; CTA at bottom with 32 px padding | [S7] |
| Text measure | **75 ch** (`--tds-ui-max-paragraph-width`, section copy `max-width: 75ch`) | [S7] |
| Header height | **56 px** | [S7] |
| Breakpoints | **600 / 900 / 1200 / 1440 / 1800 px** (mobile <600, tablet 600–899, desktop 900–1199, wide 1200–1439, large 1440+) | [S7] |
| Media ratios | **16:9, 21:9, 4:3, 1:1, 3:4, 9:16** | [S7] |
| Hero image crops | 600 w mobile / 768 w tablet / 1200 w desktop, `object-fit: cover`, `fetchpriority=high`, `loading=eager` | [S4] |

The grid is built from named areas over 12 tracks; child widths are percentage-based (halves use `calc(45% - 13.2px)`, for example), not fixed pixel columns. Content is centred by `margin-inline: auto` on containers and by a centred flex column in the hero. Full-bleed media is a separate layer behind the centred copy; inset text sits in the 1060 px container. The result is a strong alternation of **full-bleed image** and **narrow centred text**, with very little in between.

## 4. Typography

### 4.1 The typeface: Universal Sans Display / Text (proprietary)

The 2026 CSS uses two working Universal Sans cuts: `"Universal Sans Display"` for headings and `"Universal Sans Text"` for body/UI; the Text binary's typographic family is `"Universal Sans"` [S7][S8][S9]. The `name` table of the Tesla-hosted `Universal-Sans-Display-Medium.woff2` reads:

| Field | Value |
|---|---|
| Family (nameID 1) | **Universal Sans Display Medium** |
| Typographic family (nameID 16) | **Universal Sans Display** |
| Subfamily (nameID 2 / 17) | Regular / **Medium** |
| Copyright | **© 2022 Family Type Pty Ltd. All rights reserved.** |
| Designer | **Briton Smith** |
| Manufacturer | **Family Type** |
| Version | **2.007; ttfautohint (v1.8.4)** |
| Trademark | “Universal Sans is a trademark of Family Type LTD” |
| Licence | Family Type EULA; `https://universalsans.com` |

Source: [S8]; same fields in the Text Regular binary [S9]. The foundry describes Universal Sans as an award-winning **configurable commercial typeface platform** designed by Briton Smith for Family Type, licensed per configuration — not an open-source font [S12][S13]. Tesla's exact configuration and whether it is exclusive are **not stated in the binary**; treat that as unverified.

This is a **neo-grotesque with geometric details**: low stroke contrast, tall caps (cap height 0.704 em), moderate x-height (0.498 em Display / 0.492 em Text), fairly closed apertures and tight default spacing. Each web file is a **511-glyph subset** (38,020 bytes Display Medium; 38,332 bytes Text Regular) with Latin plus some Greek, no Cyrillic — not the full family.

**No Gotham is referenced by the 2026 CSS.** The historical “Tesla uses Gotham” claim is out of date for this build; the only families used for Tesla's own marketing type are Universal Sans, Blender TSL (Cyber/replicant theme), Hyperspace Race (special products), CT Speed and Fira Code (monospace); Noto is the international fallback [S7][S14].

### 4.2 Loading strategy

| Property | Value |
|---|---|
| Families declared | Universal Sans Display and Universal Sans Text, 5 weights each: **100, 300, 400, 500, 700** |
| Files | 10 WOFF2 for Universal Sans (plus 41 other `@font-face` rules for Noto/Arabic/Hebrew/Thai/Fira/Hyperspace) |
| `font-display` | **`swap`** |
| Subsetting | Latin + some Greek baked into each file; no Cyrillic; **no `unicode-range`** on Universal Sans |
| Preload | **None** — zero `<link rel="preload">` and zero `woff2` references in the homepage HTML |
| Fallback stack | `-apple-system, Arial, sans-serif` after the custom family |
| Typical page cost | 400 + 500 = **≈76 KB** for the two most-used weights; 700 only where needed |

Source: [S7][S1]. The absence of preload is a deliberate trade: the page avoids a font request on the critical path, but the first paint uses the fallback until the swap (a visible FOUT on slow connections).

Representative rule (all ten Universal Sans files follow the same pattern):

```css
@font-face {
  font-display: swap;
  font-family: Universal Sans Display;
  font-style: normal;
  font-weight: 500;
  src: url(https://digitalassets.tesla.com/tesla-design-system/raw/upload/static/fonts/universal-sans-2/web/display/Universal-Sans-Display-Medium.woff2) format("woff2");
}
```

### 4.3 Type scale

Values are **font-size / line-height** in px, from the TDS tokens, AEM typography presets and the component CSS [S1][S2][S7]. “Desktop” means the large-screen value (≥600 px for the base type scale; ≥900 px for the layout switch), not a separate design system.

| Role | Desktop | Mobile (<600 px) | Weight | Tracking | Case |
|---|---|---|---|---|---|
| **Hero H1 — vehicle page** | **64 / 64** (1.00) | **56 / 64** (1.14) | 500 | 0 | Sentence |
| **Hero H1 — homepage** | **48 / 56** (1.17) | 48 / 56 authored preset (no separate mobile preset found; base H1 fallback 28/36) | 500 | 0 | Sentence |
| **Section H1** (“Meet Model 3”) | **48 / 56** (1.17) | **28 / 36** (1.29) | 500 | 0 | Sentence |
| **Section H2** | **28 / 36** (1.29) | **24 / 28** (1.17) | 500 | 0 | Sentence |
| **H3** | **24 / 28** (1.17) | **20 / 28** (1.40) | 500 | 0 | Sentence |
| **Card title / H4** | **20 / 28** (1.40) | **17 / 20** (1.18) | 500 | 0 | Sentence |
| **Lead / subhead** | **20 / 28** (1.40) | **20 / 28** (1.40) | 400 | 0 | Sentence |
| **Body** | **14 / 20** (1.43) | 14 / 20 | 400 | 0 | Sentence |
| **Eyebrow / label** (eyebrow-20 class) | **17 / 24** (1.41) | 17 / 24 | 400 | **−0.4 px** | Sentence |
| **Hero eyebrow** (H3 variant) | **24 / 28** | **20 / 28** | 500 | 0 | Sentence |
| **Button** | **14 / 1.2** | 14 / 1.2 | 500 | 0 | Sentence |
| **Nav** | **14 / 20** | 14 / 20 | 500 | 0 | Sentence |
| **Footer** | **14 / 20** | 14 / 20 | 500 | 0 | Sentence |
| **Legal / caption** | **12 / 18** (1.50) | 12 / 18 | 400 | 0 | Sentence |
| **Mega-menu product labels** | ~12–14 px, authored **UPPERCASE** (exact size unverified; menu CSS not archived) | same | 500 | 0 | Uppercase |

The CSS defines 15 size tokens (10–80 px), but the marketing roles above collapse to roughly **eight working sizes**: 12, 14, 17, 20, 24, 28, 48 and 56/64. That is the scale's real discipline.

### 4.4 Tracking and hierarchy discipline

- **No negative tracking on big type.** The heading token is `--tds-heading--letter-spacing: 0`; the only non-zero tracking values in the whole 551 KB CSS are `−0.4px` on the 17/23 px eyebrow classes and `+0.1em` on the replicant uppercase button variant [S7]. The type looks tight because Universal Sans is drawn tight, not because of CSS.
- **One weight for headings.** H1–H4 are all **500**. There is no 600/700 weight in the marketing heading scale; 700 is declared for the Cyber theme and small labels.
- **Leading tightens as size grows:** 1.00 at 64 px, 1.17 at 48 px, 1.29 at 28 px, 1.43 at 14 px. This is the main reason the page reads “engineered” rather than “editorial”.
- **Uppercase is rare:** only authored mega-menu product labels (and the replicant button variant). French accents and long labels would make a broader uppercase system risky for HAY2010.
- **Small type is real:** 14 px body and 12 px legal are below HAY2010's 15–17 px body floor. Tesla carries it with high contrast (#393C41 on white = 11.07:1) and short copy; it would be a poor fit for French B2B paragraphs.

### 4.5 Open-source alternatives (do not claim equivalence)

If the owner wants Tesla's *tone* rather than Poppins, these are the credible OFL starting points. None is “the same” as Universal Sans; each needs testing at 14/20 and 48/56 with French accents.

| Alternative | Licence | Why it is close | What differs |
|---|---|---|---|
| **Inter** | SIL OFL | Neutral neo-grotesque, variable, excellent at 14–20 px; closest overall colour and x-height behaviour | More open apertures, less geometric; reads more “UI” than “engineered display” |
| **Instrument Sans** | SIL OFL | Contemporary grotesque with tighter spacing and a little character; works as display + text | More character; less invisible in dense tables and small UI |
| **Geist Sans** | SIL OFL | Technical, geometric-leaning grotesque with a precise, product-design tone | More geometric and cooler than Universal Sans; less warmth in long text |

Poppins is a **geometric sans** with circular bowls and a friendly tone — further from Universal Sans than any of the three above. Swapping Poppins is a brand-contract change (see §8), not a font-file substitution.

## 5. Visual language

### 5.1 Palette

Tesla's marketing surface is **white, near-black and grey, with one electric blue**. There is no warm accent and no second saturated hue. Hex values are from the CSS tokens [S7]; contrast ratios are computed against white.

| Token | Hex | Where it is used | Contrast |
|---|---|---|---|
| Grey 10 / headline | `#171A20` | H1–H4, high-contrast text | **17.43:1** |
| Grey 20 / body | `#393C41` | Body copy, nav, default text | **11.07:1** |
| Grey 30 / low contrast | `#5C5E62` | Footer, captions, secondary labels | **6.50:1** |
| Grey 35 | `#8E8E8E` | Disabled / hairline on dark | 3.28:1 (not for body) |
| Grey 50 / border | `#D0D1D2` | Hairlines, dividers, table borders | — |
| Grey 60 / border low | `#E2E3E3` | Quieter dividers | — |
| Grey 70 / surface | `#F4F4F4` | Cards, inset panels | — |
| White | `#FFFFFF` | Page background, reversed text | — |
| Black | `#000000` | Dark full-bleed bands, Cyber theme | 21:1 |
| Blue 30 / primary | `#3E6AE1` | Primary “Order Now” button, key links | **4.82:1** with white |
| Blue 20 / hover | `#3457B1` | Primary hover | 6.68:1 with white |
| Blue 10 / deep | `#2E4994` | Pressed / deep accent | — |
| Red 20 | `#ED4E3B` | Error only | — |
| Green | `#12BB00` | Success only | — |
| Yellow | `#FBB01B` | Warning only | — |

The blue button at **4.82:1** passes WCAG AA for normal text, but with almost no headroom. The low-contrast grey at 12 px still passes (6.50:1); the failure risk is not contrast but **size**.

### 5.2 Surfaces, edges, buttons, icons

- **No card shadows.** `.tds-card` uses a flat `#F4F4F4` background, `border-radius: 4px` (or `0` in the Cyber theme) and `overflow: hidden`; box-shadows are reserved for modals/popovers and a few inset form states [S7].
- **Borders are hairline dividers, not decoration.** 1 px lines separate rows and sections; cards are defined by their fill, not by an outline. Secondary buttons are the one outlined control.
- **Radii are small:** buttons and cards 4 px, pills 4 px (not fully rounded), Cyber theme 0. HAY2010's pill buttons are a different gesture.
- **Buttons:** 40 px tall (`--tds-height--pill`), **4 px block / 24 px inline padding**, 14 px/1.2, weight 500, min-width 204 px, 4 px radius, 3 px border for secondary; primary `#3E6AE1` with white text, hover `#3457B1`; secondary transparent with a high-contrast border and an inverted fill on hover; focus is a **2 px outline** with 2 px offset [S7].
- **Icons:** 24 px grid, **1.5 px stroke**, round caps/joins, inline SVG sprite, `currentColor`; filled variants exist for media controls. Header actions are icon-only 32 px buttons; their accessible names are **unverified** because the header is client-rendered [S1][S7].
- **Links:** always underlined via a 1 px box-shadow that thickens on hover to 2 px; `:focus-visible` gets the 2 px outline [S7].
- **No decorative gradients** on marketing surfaces; gradients are scrims over media (20% height, black-to-transparent) and translucent overlay surfaces.

### 5.3 Photography and video

- **Full-bleed, cinematic, one subject.** The hero image is a 16:9 or 21:9 vehicle/environment shot with the car isolated at large scale and generous negative space; the headline sits over the sky/road, not in a card [S11].
- **Three crops per hero:** 600 w mobile, 768 w tablet, 1200 w desktop, served from `digitalassets.tesla.com` with `f_auto,q_auto`; `object-fit: cover`; hero `fetchpriority=high` + `loading=eager`, below-fold media lazy [S4].
- **Video is configured, not hard-coded:** the AEM media config sets `autoplay_on_desktop:1` for most modules, `loop_video:0` for most, `show_video_controls:1`, and separate poster images per breakpoint; the actual `<video>` element (and its `muted`/`playsinline` attributes) is JS-rendered, so those attributes are **unverified** [S1].
- **No captions in the hero.** Captions/credits appear only in editorial and legal contexts; the hero is image + headline + CTA [S11].
- **Alternation:** white section with centred type → full-bleed image section → grey info-card group → white section. Dark bands are **pure black `#000`**, not navy; light bands are white; cards are `#F4F4F4`. The product is shown at scale, isolated, with the environment doing the emotional work.

## 6. Motion and interaction

| Element | Behaviour | Duration / easing | Evidence |
|---|---|---|---|
| Sticky header | Stays at top; white background; z-index 1000 | — | [S7] |
| Mega-menu panel | Top sheet (desktop) / full-screen (mobile), backdrop | **0.5 s** `cubic-bezier(0.5, 0, 0, 0.75)` | [S7] |
| Button hover | Background swaps to darker blue; secondary inverts | **0.33 s ease** | [S7] |
| Link hover | Underline thickens 1 px → 2 px; colour to high contrast | **0.33 s** `cubic-bezier(0.5,0,0,0.75)` | [S7] |
| Nav item hover | Background container alt, colour to high contrast | **0.33 s ease** | [S7] |
| Scroll reveal | 40 px up + fade to 0; only ≥600 px; badges stagger via delay | **0.5 s** `cubic-bezier(0.455, 0.03, 0.515, 0.955)` + **0.15 s** delay | [S7] |
| Speedometer badge | Needle/numbers animate on reveal | **1.733 s** `cubic-bezier(0.77, 0, 0.175, 1)` | [S7] |
| Permanent CTA | Hidden until scroll threshold; slide/fade in | **0.25 s** | [S7] |
| Reduced motion | `*, :after, :before { animation: none !important; transition: none !important; }` | — | [S7] |

No parallax, no scroll-snapping and no pinned sections on the homepage: the body classes include `tcl-parallax-effect--off` and `tcl-homepage-no-scroll-snapping` [S1]. The page is a normal vertical scroll with sticky header and in-page reveals. The mega-menu's keyboard behaviour (focus trap, Escape, arrow keys) is **unverified** because the menu bundle is not archived.

## 7. Trade-offs

### 7.1 Performance

Measured on the archived HTML (raw / gzip -9), before CSS, JS, fonts and images:

| Page | Raw HTML | Gzip HTML |
|---|---:|---:|
| Homepage | 1,186,473 B | **365,818 B** |
| Model 3 | 1,390,690 B | **384,895 B** |
| Model Y | 1,463,057 B | **390,409 B** |
| Energy | 1,046,209 B | **356,356 B** |
| Model S (`/models`) | 1,519,452 B | **388,970 B** |
| Support | 139,544 B | **29,172 B** |

- The marketing pages are **client-rendered from large JSON payloads**: 11 external scripts on the homepage, and the TCL React bundle alone is **1,590,159 B raw / 486,957 B gzip** [S1][S7]. The support page is server-rendered and an order of magnitude lighter.
- Fonts are efficiently subset (38 KB × 2–3 used) but **not preloaded**; images are responsive and format-negotiated (`f_auto,q_auto`), with eager hero and lazy below-fold media [S1][S4][S7].
- This is the honest cost of the look: the visual simplicity is bought with a large app shell, a big JSON config and art-directed media. A small B2B site copying the surface without the asset pipeline would get the weight without the polish.

### 7.2 Accessibility

- **Strong:** text contrast (11.07:1 body, 6.50:1 captions, 4.82:1 primary button), visible 2 px focus outlines on links/buttons/nav items, global `prefers-reduced-motion` kill switch, 24 px icons inside 32 px icon-only buttons, semantic footer nav.
- **Weak / fair criticism:** body copy is **14 px** and legal text **12 px**, both small for long reading; the measure is **75 ch**, longer than the 45–65 ch comfortable range; the homepage/model server HTML contains **no `<h1>`** (headings are visual classes rendered client-side), and the entire nav is JS-only — with JS disabled there is no navigation [S1][S2]. Whether hydration inserts a semantic H1 is **unverified**. The mega-menu's keyboard path and focus order are also unverified.
- **Hover-only?** Not entirely: links are always underlined and buttons have focus rings, so the minimal style does not rely on hover alone. The icon-only header actions are the main discoverability cost.

## 8. What transfers to HAY2010

Judged against the current contract in [brand direction](../brand/brand-direction.md) and [Référentiel éditorial §8](../spec/referentiel-editorial.md): Poppins 300 display, navy `#0F203F`, white, light grey `#F4F6F9`, orange `#E97425` as sole accent, light theme only, hairline rules, no card shadows, French-first, proof before decoration, 76 px header with 52 px badge, 5 flat Phase 1 links, 4-column navy footer.

| Tesla pattern | Fits HAY2010? | Why / what to adapt |
|---|---|---|
| **56 px sticky white header, wordmark left, nav centred, icons right** | **Partial** | The sticky, solid, quiet header is right. But HAY2010's 52 px badge needs the 76 px header; do not shrink to 56 px. Keep the badge, 5 links and one CTA; drop the icon-only utility cluster. |
| **Five-item mega-menu with product cards and 40+ links** | **No (Phase 1)** | The Référentiel locks five flat links and no dropdowns in Phase 1. A mega-menu would overflow in French and bury the proof pages. If Phase 2 adds institutional Rubriques, group them under **À propos**, not a Tesla-style catalogue. |
| **100 svh full-bleed hero, centred H1, two CTAs** | **Yes, adapted** | This maps directly to HAY2010's navy typographic hero: 100 svh, centred Poppins headline, one primary “Demander un devis” and one secondary “Nos réalisations”. Use a real photograph only when the Administrateur has cleared it; otherwise keep the flat navy field. |
| **Display at 48/56–64/64, weight 500, leading 1.0–1.17** | **Partial** | The *hierarchy* transfers; the exact weight conflicts with the locked Poppins 300 display. Test a smaller display range (48–64 px) and slightly tighter leading inside the existing Poppins 300 contract; changing to 500 is an owner/ADR decision, not a local tweak. |
| **14/20 body, 12/18 legal, 75 ch measure** | **No** | HAY2010's contract sets 15–17 px body and 45–65 ch. Tesla's small type works for short English marketing copy; French B2B paragraphs and legal text need the larger floor. Keep HAY2010's sizes. |
| **Monochrome + one electric blue; flat cards; 0–4 px radii; no shadows** | **Partial** | The discipline is already close: HAY2010 has hairlines, no shadows and one accent. Keep navy/white/grey + orange, not blue. Do not adopt Tesla's 4 px radius if the HAY2010 pill button is already the system gesture; consistency beats mimicry. |
| **Full-bleed 16:9/21:9 photography with a dark scrim** | **Only with real photos** | HAY2010 has no cleared documentary photography yet. The navy typographic hero is the honest launch state; a stock or generated “Tesla-like” image would violate the Preuve documentaire rule. Commission the photo brief first. |
| **One product per page, one “Design Yours / Order Now” CTA** | **No** | Tesla sells a configurable product with a transaction. HAY2010 sells six capabilities, public-works proof and qualifications. The site needs domain pages, réalisations, moyens and contact — a single funnel would misrepresent the business. |
| **Section-header pattern: eyebrow → H1 → subhead → 20 px lead → CTA** | **Yes** | The strongest transferable component. Use it on each Domaine d'activité page and on Réalisations: one clear claim, one proof line, one next step. Keep the eyebrow French and sentence case, not uppercase tracking. |
| **Scroll reveal (500 ms, 40 px, only ≥600 px) + global reduced-motion kill** | **Yes, tuned** | Adopt the reduced-motion kill switch and one subtle reveal. HAY2010's motion contract is 200–300 ms for UI, so use 250–300 ms, not Tesla's 500 ms, and never animate every section. |
| **One-row compact footer** | **No** | HAY2010's contract requires a navy 4-column footer with the badge, legal line and institutional links. Tesla's footer is a legal strip for a consumer brand; HAY2010's footer is part of the proof architecture. |
| **Near-textless energy/showcase page** | **No** | Tesla can sell a Powerwall with a photograph and a quote button. HAY2010 must explain scope, method, means and evidence; a textless page would fail the editorial contract and the B2B buyer. |

### Honest conflicts

1. **The font cannot ship in this project.** Universal Sans is a paid commercial Family Type configuration (EULA, `universalsans.com`); the repo's self-hosted, OFL Poppins setup cannot carry the proprietary WOFF2. Poppins is OFL and stays. If the owner wants the Tesla *tone*, the lawful lever is an open neo-grotesque (Inter / Instrument Sans / Geist), not the Tesla file — and that is a brand change, not a swap.
2. **Tesla's pages are photography-led; HAY2010's are proof-led.** Tesla's near-textless confidence depends on commissioned car/energy imagery. HAY2010 has no cleared hero yet; its equivalent is the navy typographic hero plus real site photography once the Administrateur clears it. Copying the layout before the imagery exists will read as empty, not premium.
3. **Tesla sells one hero product; HAY2010 sells a capability and a track record.** Tesla's funnel is “configure → order”. HAY2010's is “understand the scope → trust the proof → request a quote”. The navigation, page count and CTA logic should follow the second, not the first.
4. **Tesla's scale is smaller than HAY2010's.** Tesla's body is 14 px and its marketing display presets top out at 64 px; HAY2010's current display runs to 92 px and body 15–17 px. Tesla's taste is *restraint*, not *bigness*. The transferable move may be to **reduce** HAY2010's display size and increase weight slightly — but that touches the locked Poppins 300 scale and needs an owner decision.
5. **Tesla's chrome is consumer-minimal.** No 4-column footer, no institutional links in the footer, no address, no phone. HAY2010's credibility depends on the institutional footer, legal identity and contact route. Do not import the minimal footer.

**If you take only three things:** (1) the **section-header rhythm** — eyebrow, one claim, one proof line, one CTA; (2) the **100 svh centred hero with a single accent and a flat surface**; (3) the **discipline of few sizes, no shadows, hairlines and a global reduced-motion switch**. These fit the existing navy/white/orange/Poppins contract without importing Tesla's font, funnel or photography.

## Sources

All sources retrieved **2026-12-12** (Africa/Casablanca). Wayback URLs are the archived snapshots used for the figures; the snapshot timestamp is in the URL. `[S7]` is a long AEM clientlib URL and is reproduced in full.

- **[S1]** Tesla homepage, Wayback snapshot **2026-08-15** — hero/product JSON, AEM typography presets, section padding, 11 scripts, no `<h1>`, no font preload — https://web.archive.org/web/20260815200028/https://www.tesla.com/
- **[S2]** Tesla Model 3 page, Wayback snapshot **2026-08-12** — hero `f56l64w500` / desktop `f64l64w500`, “Design Yours”, 31 JSON config blocks, section-header `h1` + `f48l56w500` desktop, trim sequence — https://web.archive.org/web/20260812141918/https://www.tesla.com/model3
- **[S3]** Tesla Model Y page, Wayback snapshot **2026-07-13** — 38 JSON config blocks, same section rhythm, trim variants — https://web.archive.org/web/20260713070619/https://www.tesla.com/modely
- **[S4]** Tesla Energy page, Wayback snapshot **2026-12-12** — H1 “Power Everything”, two hero CTAs, showcase galleries, 600/768/1200 w hero crops, Product schema for Powerwall/Commercial/Utilities/Megapack — https://web.archive.org/web/20261212003352/https://www.tesla.com/energy
- **[S5]** Tesla `/models` page, Wayback snapshot **2026-08-11** — title “Model S - Luxury Electric Sedan”, trade-in banner, Model S hero (not an index) — https://web.archive.org/web/20260811202549/https://www.tesla.com/models
- **[S6]** Tesla Support page, Wayback snapshot **2026-08-13** — server-rendered search/trending/sidebar taxonomy and the compact footer list — https://web.archive.org/web/20260813051954/https://www.tesla.com/support
- **[S7]** Tesla design-system CSS aggregate (Greek locale build), Wayback snapshot **2026-10-09** — 51 `@font-face` rules, Universal Sans tokens, 56 px header, 1060 px container, 24/36 px gutters, section-padding variables, 75 ch measure, type scale, palette, buttons, focus, reduced motion, reveal/motion timings — https://web.archive.org/web/20261009095921id_/https://www.tesla.com/assets/css/css_-kcvV0Yz9hYT-WVCBL1EarjTIubBDcvWzssdA_t5ZLA.css?delta=0&language=el_gr&theme=tesla_frontend&include=eJx1k1tygzAMRTeUQiFtCKvRCFuAG2MztiBl95WhyUw78Z8f90rysYQxEoNxX6TYh1LFWOj7DNWlrlvozTcwdpbAO1gpbBAntBY0rUZRPGHWfHmHDp2jAN3CLG7jrHGUd5zb855upODhUI1khpHzls_mmUR560Ne2TQNqBEZFCOwB0t9Pu71vT4DG3n0EPwyHwA4FffK0jsN1-ZSiRhnqeRAFm8wkVuyhvbSgLstowPrFUqqSHaX5Bxtda0gxmVKrx3MgD2m-w06CgIWjNy9_pC7t1AJLOgDUVTBy_8plJdJSkGM2rgB7lL8LItcgPb8Cag1YGes4S0xTDpN8cZ-hhWDQcfp-JfW7AMHNAyrycdsgembU29NpA3C5LuE3aLTUQlNyFqbjz1_ZAyc6hf42pDbY6WCfH-EPMUtMk1lh5FOTNGiYPCOyelysL5D-_90wnCjPeaMw8Mz0YD7h5bP1WkxomCm4GJ59Hjx2-rWdAHD9kfxIP621sWT_lq_1A4yYmnWUK_oFOni_8FLVxqcYp-eTFjpzgldgiRTUPzZPfQ_t66UVw
- **[S8]** Tesla-hosted `Universal-Sans-Display-Medium.woff2` — name table: Family Type, Briton Smith, version 2.007, EULA — https://digitalassets.tesla.com/tesla-design-system/raw/upload/static/fonts/universal-sans-2/web/display/Universal-Sans-Display-Medium.woff2
- **[S9]** Tesla-hosted `Universal-Sans-Text-Regular.woff2` — same family/metadata, Text cut — https://digitalassets.tesla.com/tesla-design-system/raw/upload/static/fonts/universal-sans-2/web/text/Universal-Sans-Text-Regular.woff2
- **[S10]** urlscan.io rendered page capture of `https://www.tesla.com/`, **2025-11-21** — text content for the five top-level labels, mega-menu columns, footer links, cookie bar and locale panel — https://urlscan.io/result/019aa3c4-5f69-732f-be9e-604f6481703b/
- **[S11]** urlscan.io screenshot of the same **2025-11-21** capture (1600 × 1200) — white 56 px header, centred nav, blue “Order Now” + white “Learn More”, carousel dots, cookie bar — https://urlscan.io/screenshots/019aa3c4-5f69-732f-be9e-604f6481703b.png
- **[S12]** Family Type — Universal Sans typeface page — configurable commercial family, designed by Briton Smith, D&AD Black Pencil, licensing — https://www.familytype.co/typefaces/universal-sans
- **[S13]** Universal Sans — official platform/about page — “designed by Briton Smith for Family Type”, commercial licence, EULA — https://universalsans.com
- **[S14]** Tesla Cybertruck page, Wayback snapshot **2026-07-20** — `hero_with_badge_group`, “Order Now” + “Compare Models”, replicant theme classes present (Blender TSL / 0 radius defined in [S7]) — https://web.archive.org/web/20260720003653/https://www.tesla.com/cybertruck
- **[S15]** Tesla `/legal` page, Wayback snapshot **2026-07-14** — H2 index: Privacy, Legal, Additional Resources; no H1 — https://web.archive.org/web/20260714040739/https://www.tesla.com/legal
- **[S16]** Tesla `/about` page, Wayback snapshot **2026-07-17** — H1 “About Us”, H2 “The Future is Sustainable”, H2 “Join Us” — https://web.archive.org/web/20260717075239/https://www.tesla.com/about

---

*Method note:* the live site returned Akamai 403 from this network on 2026-12-12, so the dossier relies on dated first-party captures and Tesla-hosted binaries rather than live inspection. CSS values were read from the archived 551 KB design-system aggregate; JS-rendered values (mega-menu font sizes, video `muted`/`playsinline`, hydrated heading levels) are marked unverified. No Tesla asset was copied into the repository.
