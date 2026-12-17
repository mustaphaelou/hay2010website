# HAY2010 — Tesla-reference redesign: build plan

**Status:** accepted, 2026-12-14; amended by #156 and tickets #157 and #159 implemented the homepage Bloc Trame and the Domaines d’activité pages — the build record for [ADR-0007](../adr/0007-tesla-reference-trame.md) and [the trame specification](trame-reference-tesla.md); it executes them. Where this plan still says 100 svh, #156's 85 svh at ≥768 px and 90 svh below supersedes it. The §3/§6 file map records the original 2026-12-14 work order; where a planned module name differs (`PageBand`, `SectionHeader`, `CtaBand`, `layout.ts`, `home-realisations.tsx`, `home-proof.tsx`, etc.), the accepted implementation names in [the trame specification](trame-reference-tesla.md) and the code are authoritative.
**Baseline:** `main` @ `b084c82`, plus ADR-0007, the trame specification, the two research dossiers and this plan, merged by ticket #134.
**Companions:** [Tesla structure, type and design](../research/tesla-com-structure-type-and-design.md) · [Tesla layout, blocks and cards](../research/tesla-layout-blocks-and-minimal-ui.md) · [the trame specification](trame-reference-tesla.md) · [portfolio prototype](../analysis/portfolio-homepage-spec.md).
**Scope:** the public frontend: tokens, shared shell, header, footer, and every template. Not the Payload admin, not the palette, not the typeface, not the content rules, and not the Phase 2/3 rubriques. The one schema change is the flagged ongoing-project state in §5.3.
**Purpose:** turn "look like Tesla" into a page grammar, a block vocabulary and a file-by-file work order that this repo can execute without re-litigating the direction in every pull request.

---

## 0. How to read this

Four labels carry every decision:

| Label | Meaning |
|---|---|
| **KEEP** | The current code already implements the decision; do not repaint it. |
| **RESHAPE** | Same content, same route, new composition or surface. |
| **NEW** | A file or primitive that does not exist yet. |
| **DELETE** | Removed with its tests rewritten, never removed to make a page pass. |

Decisions already made elsewhere are referenced, not re-derived:

- the palette, badge, Poppins and "proof before decoration" rule are owned by [Référentiel éditorial §8](referentiel-editorial.md) and [brand direction](../brand/brand-direction.md) §2;
- the changed type tokens, the solid header and the page grammar are owned by [the trame specification](trame-reference-tesla.md);
- what may be claimed, named or shown is owned by the [Registre des faits](../company/facts-register.md) and the [Réalisations strategy](../content/realisations-strategy.md);
- the current two-homepage arrangement is a prototype switch (`PORTFOLIO_HOMEPAGE`) that ADR-0007 retires. This plan is the execution of that retirement, not a third variant.

---

## 1. What Tesla does that reads as "clean"

The research dossiers measure the site from Tesla-served HTML, CSS and font binaries. The useful finding is not a colour or a font: it is a **small number of repeating compositional moves, executed with almost no interface chrome**.

| # | Pattern | What Tesla does | Why it reads minimal | Adopted for HAY2010 |
|---|---|---|---|---|
| 1 | **Stacked full-bleed modules** | The page is a sequence of full-width bands, one idea each: hero, image band, card group, specs. Not a page inside a card. | Nothing competes for the frame; the next band is the only navigation. | Yes. Every band is full-bleed; the content sits in one 1440 px shell. |
| 2 | **Section header group** | Eyebrow → headline → one-line subhead → short lead → optional CTA, as one unit. Tesla centres the group; its workhorse `basic_section` copy sits start-aligned in a 10-column measure. | The reader learns where they are in four lines, then scans. | Yes, as a shared `SectionHeader`; HAY2010 keeps it start-aligned (the label rail is the site's grammar) and reserves the centred gesture for the hero. Deliberate deviation, §9. |
| 3 | **Tiles, not cards** | Product tiles are image fields with copy above or below; no border, no shadow, 4 px radius. Two link models: the card grid wraps the whole card in one link, while the product tile holds one or two CTAs — never both. | Chrome is removed, so the image and the name carry the hierarchy. | Yes, as a `Tile` with one whole-tile link and a visual footer label (not a second link); two states: rights-cleared image or a typographic navy field. |
| 4 | **A 12-column grid with a narrow content container** | 12 columns, ~1060 px default container, 24/36 px gutters, 48/40/24 px section padding, 75 ch text measure, 80–90 vh homepage hero. | Lines stay readable and the white space is regular, not improvised. | Partly. HAY2010 keeps its 1440 px page and 20/40 px gutters; copy is capped at 52–62 ch. See §9 Q3. |
| 5 | **Few type sizes, low display weight** | 14/20 body, 12/18 legal, 48–64 px display at weight 500, tracking 0, line-height 1.0–1.17. | The calm comes from *small* type and few steps, not from giant type. | Yes, scaled to Poppins: 40→64 px display at 400, 30→44 title, 20→24 lead, 15→17 body (trame §1). |
| 6 | **One accent, one dark surface** | White/black/one blue; the accent appears on actions, not on decoration. | Colour stops being information and becomes a signal. | Yes. Orange is the final CTA band and the single accent; navy is the hero/media field; ink is one proof band per page. |
| 7 | **Motion as feedback** | Hero media, a slow fade, sufficient. Interface motion is small; no scroll-jacking, no entrance animation per section. | The page feels still, so the content feels certain. | Yes. Hover/focus/press only; no carousel; Ken Burns only when a real photograph exists, off under reduced motion. |
| 8 | **Quiet chrome** | Solid white sticky header, five centred labels, utility icons right, no header CTA, single meta-row footer. | The header disappears until needed. | Partly. Solid sticky 76 px bar with the CTA kept (a B2B site needs the call); the mega-menu and icon-only utility cluster are not copied. |
| 9 | **Subtraction as the method** | Badges are rare (product-specific groups only), no decorative rules, no card shadows, no icon rows, no gradients beyond the image scrim. | Every element that survives is doing work. | Yes, with HAY2010's exceptions: the badge, pills for actions, hairlines. |

The HAY2010 translation in one sentence: **Tesla's cleanliness is a composition rule (one band, one idea) plus a subtraction rule (no card chrome), not a colour scheme.** That is why this plan can keep the navy palette, the Poppins family, the badge and the orange accent and still read as the requested direction.

**Evidence note.** The measurements come from dated Wayback captures of Tesla-served HTML/CSS and font binaries. Live `tesla.com` returned Akamai `403` on both research dates; the dossiers record every snapshot date and status. Treat the block grammar as stable and the exact pixel values as dated. The [layout dossier](../research/tesla-layout-blocks-and-minimal-ui.md) §9 corrects six claims in the earlier [structure dossier](../research/tesla-com-structure-type-and-design.md) — hero height, CTA count, homepage modules, reveal timing, highlighted-card shadow and the number of rendered sizes — and this plan follows the corrected figures.

### 1.1 Tesla's block inventory, mapped to what this repo will build

| Tesla block | What it is on the page | HAY2010 equivalent | Fate |
|---|---|---|---|
| Full-bleed hero | 80–90 vh configured, one claim, two actions, media or flat field | `HomeHero` | RESHAPE |
| Section header group | Eyebrow → claim → subhead → lead → optional action | `SectionHeader` | NEW |
| Media band with overlay copy | Full-bleed image, copy on a scrim | Fiche cover and domain opener only when a cleared photo exists | NEW, conditional |
| Tile grid | 2–3–4 up, no card chrome, whole tile links | `Tile` + hairline grid | NEW |
| Product switcher / sub-nav | In-page tab row, active state, never sticky; becomes a full-width vertical list below 600 px | Réalisations domain filter | RESHAPE |
| Spec / stat rows | Label-value pairs in 2–3 columns | `SpecList` (repères, fiche meta, contact) | NEW |
| Split text + media | Copy on one side, image on the other, alternating; Tesla's 3-column copy is too narrow for French prose | Fiche body, À propos chapters | RESHAPE (5/7 or 4/8) |
| Info card group | 2–4 filled cards, one sentence each, no link | Proof band as `SpecList` + engagement list | RESHAPE (hairlines, not boxes) |
| Accordion / FAQ | Disclosure list for dense support content | None: no FAQ content exists and none is invented | REJECT |
| Map / locator | Store or charger map | None: the address is gated and there is no live map | REJECT |
| Legal fine print | Dense small print at the page foot | Legal pages and the CTA disclaimers | KEEP |
| Footer meta row | One centred row of legal and utility links | Institutional four-zone footer | RESHAPE |

### 1.2 What is deliberately not copied

| Tesla pattern | Why not |
|---|---|
| Universal Sans, `#3e6ae1`, monochrome palette | Proprietary font cannot ship; the blue sits inside the badge blue; the palette is the brand.
| Mega-menu with product cards and dual Learn/Order links | HAY2010 sells six capabilities through proof, not a catalogue; five Phase 1 rubriques fit a plain row.
| Autoplaying hero carousel | Three offers competing above the fold; motion without a content reason; bad for LCP and reduced motion.
| 14 px body, near-textless pages | Fails the site's readability baseline and an institutional buyer's need for proof.
| Image-led pages as the *only* register | No cleared photograph exists at launch; the design must be complete in type first and improve when media lands.
| One-row footer with no institutional identity | Address, legal identity and utility links are obligations for a Moroccan SARL.
| Product-funnel hierarchy (one hero product) | HAY2010 has three published domaines and a set of completed works; the page has to show a portfolio, not one SKU.

---

## 2. The design contract

### 2.1 The three content pillars

The site exists to answer three questions in this order. Every template maps to one of them.

| Pillar | Question | Home | Index | Detail |
|---|---|---|---|---|
| **Ce que nous faisons** | Can they do my work? | Domain rows band | `/domaines-activite` | `/domaines-activite/[slug]` |
| **Ce que nous avons livré** | Have they done it before? | 3 tiles + fallback | `/realisations` | `/realisations/[slug]` |
| **Ce que nous construisons maintenant** | Are they active and credible today? | ongoing band (conditional) | `/realisations` ongoing band | same fiche, `En cours` state |

The first two exist. The third does not exist in the content model; §5.3 proposes it explicitly and marks the decision, rather than smuggling "en cours" into a card label.

### 2.2 What changes, layer by layer

| Layer | Current | Target | Owner |
|---|---|---|---|
| **Surface** | White/paper, ink bands, floating glass header, one lift-shadowed CTA, card borders | White/paper + one ink proof band + navy hero + orange CTA. No glass, no shadows, no card borders. Hairlines where a surface changes. | This plan + trame §2 |
| **Rhythm** | Mixed: some 7-section pages, some long single-column pages, hero is sometimes 100 svh and sometimes not | One grammar: header band → bands → closing CTA. Hero is `min-block-size: max(35rem, 85svh)` at ≥768 px and `max(35rem, 90svh)` below (trame §4). One idea per band. | Trame §4 |
| **Type** | 92 px/300 display, −0.035 em; four display-ish sizes | 64 px/400 display, −0.01 em; 44/36 title; 24 lead; body unchanged. Weight 300 is dropped from the font request. | Trame §1 |
| **Density** | Copy is CMS-driven and sometimes runs long; section labels plus rules plus numerals plus arrows | Each band ≤ 80 words; one primary action (at most one text link); one lead of ≤ 2 lines; section labels and one hairline, no ticks or dots. | This plan |
| **Motion** | Ken Burns + rise; glass blur; hover lifts; marquee; slow transitions | Feedback only: 150–200 ms colour/opacity/translate, arrow nudge, no image zoom, no lift/shadow, no carousel, no entrance animations. | Trame §2 + this plan |
| **Photography** | Rights-gated; typographic navy fallback | Same gate; every tile has a media slot and a typographic state, so clearing a photo changes the pixels, not the layout. | ADR-0004 + strategy §6 |

### 2.3 Non-negotiables

1. **Palette.** Ink `#111217`, paper `#F7F6F1`, surface `#FFFFFF`, body `#5E6067`, line `#DEDDD5`, orange `#E97425`, copper `#9A5A15`, navy `#0F203F`, badge blue `#3E4D9C`. No new hex.
2. **Typeface.** Poppins 400/500/600, self-hosted. No second family; no display face.
3. **Badge.** The supplied artwork, unchanged, paper chip in the footer.
4. **Proof rules.** No invented project, no placeholder image, no client name/logo without its Preuve; the empty states are part of the design.
5. **Hairlines and pills.** Pills are the only fully rounded shape; hairlines are the only separator; no cards with shadows.
6. **Light theme.** No dark mode.
7. **No visual claim in a colour alone.** `En cours` is a word, not an orange dot.

### 2.4 The "media-ready" requirement

Tesla's look is carried by photography. HAY2010 has none cleared at launch. The design must therefore satisfy both states without a layout change:

- every **Tile** reserves a 3:2 field; with a cleared image it renders `next/image` with explicit dimensions; without one it renders the navy typographic panel (domain + year), not a grey box;
- every **Fiche** reserves the cover slot; without a cover the header band closes into the body prose, with no gap;
- the hero is the same grid cell whether it holds an image or the flat navy field;
- no component may condition its spacing, grid or type on the presence of an image. Only the pixels change.

This is the difference between a redesign that works now and one that only works after a photoshoot.

---

## 3. The block system

Six primitives carry every page. They live in `components/site/` because they are trame, not shadcn widgets; each owns its appearance, and call sites pass layout and content only. `Button` stays in `components/ui/` and is cleaned up in PR 2.

Tesla reaches its 19 template names with one generic renderer over typed payloads. HAY2010 already has a typed content model (`ContentBlock`) but a **code-owned trame order**, so a generic `<PageBlocks>` switch would not let the owner reorder bands — it would only add indirection. The six primitives plus the route compositions in §4 are the equivalent discipline: a small vocabulary, applied in a fixed order. The unit that matters is the vocabulary, not the switch.

| Primitive | File | API (summary) | Replaces | Used by |
|---|---|---|---|---|
| `PageBand` | `components/site/page-band.tsx` (NEW) | `tone: surface \| paper \| ink \| navy \| accent`; `size: tight \| section \| hero`; `bleed`; `labelledBy`; `as` | the repeated `mx-auto max-w-page px-gutter py-section` strings in every renderer | every template |
| `SectionHeader` | `components/site/section-header.tsx` (NEW) | `eyebrow`, `title`, `lead`, `actions`, `tone: light \| dark`, `level: h1 \| h2 \| h3`, `align: start \| center` | hand-built intro blocks in eight files | every page opener and every band header |
| `Tile` | `components/site/tile.tsx` (NEW) | `href`, `media`, `meta`, `title`, `description`, `status`, `priority`, `mediaState: image \| type` | `components/realisations/project-card.tsx` markup; future domain tiles | home, `/realisations`, fiche suggestions, domain pages |
| `RowList` | `components/site/row-list.tsx` (NEW) | `items: { href, index, title, summary }[]`, `tone: light \| dark`, `numbered` | duplicated rows in `home-sections.tsx` (`HomeDomaines`) and `domaine-list.tsx` | home, `/domaines-activite`, careers openings |
| `SpecList` | `components/site/spec-list.tsx` (NEW) | `items: { label, value, href? }[]`, `columns: 2 \| 3`, `tone` | repères `dl`, fiche meta `dl`, contact address block | home proof band, fiche, contact |
| `CtaBand` | `components/site/cta-band.tsx` (NEW) | `title`, `body`, `action: { href, label }`, `tone: accent \| ink` | `HomeContactCta`, `AProposContactCta`, the orange band in `realisations-page.tsx` | every template closing band |

### 3.1 Composition rules (the part that makes it look like Tesla)

1. **One band, one idea.** A band carries a header and one content type: a row list, a tile grid, a prose split, or a spec list. Never two content types side by side to fill a column (the label rail and its prose are one prose block).
2. **One primary action per band, plus at most one secondary text link.** Tesla's default is a pair (primary + `highContrast`); HAY2010 keeps the same hierarchy but its secondary is a text link, and a tile is itself the link so it carries no second CTA.
3. **Four type levels per band, maximum.** Label, title, lead, body — Tesla's header group uses exactly four slots. No fifth size, no italic, no second weight for emphasis.
4. **Left-aligned, except the hero.** Tesla centres the homepage claim and left-aligns every content page. HAY2010 already does this; the rule is now explicit.
5. **Dark-band budget.** At most one `ink` band on the conversion pages (home, réalisations, domaines), plus the navy hero (when present), the orange CTA and the footer. À propos keeps its chapter alternation, as the trame requires; two adjacent dark bands are still forbidden. This is what removes the current "every other section is ink" zebra.
6. **Accent budget.** Orange appears on: the final CTA band, the header CTA, and one state word. Copper — not orange — carries section labels on paper; orange labels are allowed on ink. Never as body text, never as a second decorative colour.
7. **No card chrome.** A tile has no border, no shadow and 0 radius (Tesla uses 4 px; HAY2010's separation is the hairline grid, so the radius is another subtraction). Separation comes from a 1 px hairline grid (`gap-px` over `bg-line`) or from the image edge.
8. **Copy ceilings.** A section lead ≤ 2 lines at 1440 px; a band ≤ 80 words; a tile description ≤ 3 lines (clamped); a claim ≤ 2 lines at 1440 px and ≤ 3 at 390 px (trame §4).
9. **No decorative furniture.** No 40 px rule ticks, no status dots, no numbered eyebrows unless the number is information (it is in a row list). The `01 —` section index stays only where it helps scanning (long pages), never in the hero.
10. **The whole target is one link.** Tiles and rows use the existing `::after` overlay + `:has(a:focus-visible)` pattern; the arrow is the affordance, `aria-hidden`.

### 3.2 Tile anatomy (the Tesla card, translated)

| Part | Spec |
|---|---|
| Field | 3:2, full tile width, `bg-navy`, image `object-cover` with explicit dimensions; typographic state carries domain label (top) and year (bottom) in `text-label`/`text-title-sm`. |
| Body | `p-5 sm:p-6`, surface, no border. |
| Meta | `text-meta text-body uppercase`: client label (only when cleared) · location · year, or `En cours · <start year>`; a status word, never a colour-only dot. |
| Title | `text-heading text-ink`, max 2 lines; the anchor is the title and its `::after` covers the tile — one `<a>`, no nested links. |
| Description | `text-copy text-body`, max 3 lines, `line-clamp-3`. |
| Footer | the label `Voir la réalisation` + 1.4-stroke arrow inside the same link (an affordance, not a second link), 44 px hit; no pill. The arrow translates 2 px on hover. |
| Grid | 3-up at ≥1024, 2-up at ≥640, 1-up below; 1 px hairline gaps; no outer border. |
| Hover | arrow `translate-x-0.5` + optional 150 ms surface tint on a fine pointer; no image zoom, no lift, no shadow, no border change. Tesla declares no card hover at all; this is the minimum feedback a whole-tile link needs (Q12). |
| Focus | 2 px ring at 2 px offset on the tile, via `:has(a:focus-visible)`. |
| Reduced motion | No arrow translate, no tint; the link still changes colour. |

### 3.3 Copy budgets, calibrated on Tesla's own payloads

Tesla's blocks enforce length: the claim, lead and body are short because the layout makes longer copy break. The measured medians and maxima over 91 headlines and 63 paragraphs are a better calibration than an adjective like "concise".

| Slot | Tesla median | Tesla max | HAY2010 target |
|---|---:|---:|---|
| Claim (H1/H2) | 19 characters | 52 | ≤ 52 characters, two lines at 1440 px |
| Eyebrow | ~15 characters | — | HAY2010's 10.5 px uppercase label, ≤ 32 characters |
| Lead / subhead | 29 characters | 125 | one clause, ≤ 2 lines at `--measure-lead` |
| Body | 168 characters | 542 | one short paragraph per band, ≤ 80 words |
| Tile title | 15 characters | — | one noun phrase, ≤ 2 lines |
| Tile description | — | — | ≤ 3 lines, clamped |

The budgets are review criteria, not runtime truncation. A CMS field that overflows is an editorial problem; clamping it hides the problem and loses the sentence.

---

## 4. Page compositions

Each route opens with **one header band** — eyebrow, one claim, one proof line, optionally one CTA — then bands. The header band is `PageBand` + `SectionHeader`; it is never a decorative hero on a content page.

### 4.1 `/` — Accueil

Two content states, one component tree. The order changes with the evidence, per [the trame](trame-reference-tesla.md) §4; the band count does not.

**State A — zero published Réalisations (launch)**

```
[header: solid, sticky, 76 px]
1  Hero (navy, 85/90 svh)    eyebrow · H1 · proof line · 2 actions
2  Client logos (optional)   monochrome marks on surface, no heading, no marquee ≤ 8
3  Intro (surface)           label rail "Qui sommes-nous" · lead · 2 paragraphs · À propos
4  Domain rows (paper)       H2 · 3 full-width numbered rows
5  Proof (ink)               repères 3×2 spec grid · 3 engagements
6  Réalisations fallback     "Références sur demande." · body · request CTA
7  Contact CTA (orange)      claim · one line · pill
[footer: ink]
```

**State B — one or more published Réalisations**

```
1  Hero
2  Client logos (optional)
3  Réalisations choisies     3 tiles (or fewer) · "Toutes les réalisations" link
4  Chantiers en cours        only when ongoing records exist; 2 compact tiles
5  Intro
6  Domain rows
7  Proof (ink)
8  Contact CTA (orange)
```

**Homepage, band by band — current → target**

| Band | Current (2026-12-13) | Target |
|---|---|---|
| Hero | `HomeHero`: floating glass header over navy, badge pill with orange dot, arbitrary `clamp()` H1, atmosphere glow, 100 svh | Solid header above a navy stage, plain eyebrow, `text-display` H1, approved proof line, two actions, flat navy + one radial, 85/90 svh |
| Client logos | Navy-deep marquee band, uppercase "Ils nous font confiance" heading | Paper band, no visible heading, ink-grey static marks |
| Intro | Left label + 40 px tick + prose, 3/12 rail | `SectionHeader` label rail without the tick; lead + two paragraphs; À propos text link |
| Domaines | Ink band with numbered rows, small summaries | Paper band with numbered rows, `text-title-sm` titles, `text-copy` summaries |
| Repères + engagements | Two separate sections (paper spec grid, ink engagement list) | One ink proof band: 3×2 spec grid + three engagements |
| Réalisations | Portfolio: bordered cards; institutional: large empty left column | Tile grid on a hairline grid, or a compact fallback statement |
| Contact CTA | Orange band, `text-title-sm` | Orange band, `text-title` |

Why the flip: with no work to show, the first question is "can they do my work?", so the domaines lead. From the first published Fiche, the proof leads, as the owner chose in the portfolio prototype; the intro then follows the tiles as the company behind the work, instead of competing with the hero. Both orders are asserted in `tests/http/homepage.test.ts`.

**Home-specific changes**

- **Hero**: remove the glass-pill eyebrow (`inline-flex … rounded-full border … backdrop-blur-xs`), the orange dot and the `text-[clamp(…)]` arbitrary size; use `text-label` for the eyebrow, `text-display` for the H1, `text-lead` for the proof line; two actions (primary pill + underlined link). The proof line is the approved `Plus de 10 ans d'expérience · Rabat — Maroc`, never a new claim. The hero is `min-block-size: max(35rem, 85svh)` at ≥768 px and `max(35rem, 90svh)` below ([trame §4](trame-reference-tesla.md)); no scroll cue is needed. It is one static hero: no carousel, no image zoom, no entrance animation (#156).
- **Hero fallback**: flat `--color-navy` field, one soft radial to `--color-navy-deep` at the lower edge, no glow blobs, no badge-blue atmosphere. Delete `.accueil-hero-atmosphere` and its pseudo-element.
- **Client logos**: no heading text (`Ils nous font confiance` is a claim-shaped label; the band becomes an image row with an `aria-label`). Static wrap up to 8 marks; retire the marquee and `components/ui/marquee.tsx` if no other use remains. Marks render at 60–70 % ink on paper, not white on navy, so the page has one dark band fewer.
- **Domain rows**: move off `bg-ink` onto `bg-paper`; keep the numbered row list but enlarge the title to `text-title-sm` and the summary to `text-copy`; one hairline above the list and between rows; arrow right. When the number of published domaines reaches six (Phase 2), the same component can switch to a 3×2 tile grid — a component option, not a new page.
- **Réalisations**: 3 tiles, no bordered cards; the fallback becomes a `SectionHeader` + one paragraph + one link, on surface, with no giant empty column.
- **Proof band**: one ink band. `SpecList` 3 columns × 2 rows for the repères; the three engagements as a 3-column list with a label and one sentence each; no counters, no icons, no numerals unless they are the index.
- **Contact CTA**: unchanged content, new measure and type; the title at `text-title` (not `text-title-sm`), body at `text-copy`, one ink pill on orange with ink label.

The proof band merges what the institutional renderer kept in two sections (repères and engagements) into the portfolio prototype's single "Ce que nous garantissons" surface. This is the plan's reconciliation of [trame §4](trame-reference-tesla.md) with the approved prototype: one ink surface, one label, two content groups, no second dark band. If the owner prefers them separate, split the band without changing either group's anatomy.

### 4.2 `/realisations` — the index

```
[header band]  eyebrow "Réalisations" · H1 · lead · optional "Demander nos références"
[ongoing]      only when ongoing records exist: H2 "Chantiers en cours" · 2-up tiles
[completed]    H2 "Réalisations livrées" · filter tabs (≥2 domaines) · 3-up tile grid
[empty]        "Références sur demande." statement + request CTA (no grid)
[CTA]          orange contact band
```

- **Filter tabs** become a typographic row: `Tous` + domain names, 14 px, 44 px targets, active = ink text + 2 px underline, inactive = body text; one hairline under the row. Below 640 px the row becomes a full-width stacked list of buttons, which is Tesla's measured behaviour for the tab selector, not a horizontal scroller. They remain server-side links (`?domaine=`) and appear only from two domaines, as today.
- **Why not pills**: a pill is the action shape on this site. Using it for a filter makes two different jobs look the same; Tesla's product switcher is typographic, not pill-shaped. This is a visible change from the current prototype and is flagged in §9 Q5.
- **Ongoing band**: same `Tile` with a status word; no progress bar, no percentage, no "75 % complete".
- **Grid**: `gap-px bg-line` hairline grid; each tile surface; no outer frame; 3/2/1 columns.
- **Empty state**: the existing honest fallback, restyled as a header band + one paragraph; no ghost tiles.

### 4.3 `/realisations/[slug]` — the fiche

```
[breadcrumb]  Accueil / Réalisations / <title>, 14 px, hairline bottom
[header band] eyebrow (domaine) · H1 · scope lead · meta SpecList right rail
[cover]       full-bleed 16:9 (max 80 svh) only when rights-cleared; else no slot at all
[body]        Contexte · Solution · Résultats, label rail 3/12 + prose 7/12, no cards
[gallery]     2-up at ≥768, 1-up below, captions + credit; omitted when empty
[related]     up to 3 other fiches from the same domaine (only when published)
[CTA]         "Un projet similaire ? Parlons-en." orange band
```

- The meta rail is a `SpecList`, not a stack of bordered boxes: `Maître d'ouvrage` (or `Communicable sur demande`), `Lieu`, `Année` or `Année de démarrage`, `Statut` only when ongoing, `Domaines`.
- The body is prose, not three cards; the label rail is `text-label text-copper`.
- The gallery uses the same 3:2 / 4:3 ratio as the tile field; no masonry, no full-screen lightbox at P1.
- A fiche with no cover is complete: the header band closes directly into the body, and the related/CTA bands still hold the page.

### 4.4 `/domaines-activite` — the index

```
[header band] eyebrow "Domaines d'activité" · H1 · lead
[rows]        numbered full-width rows, 1 px hairlines, summary ≤ 2 lines, arrow
[CTA]         optional; only if the content carries one
```

Same `RowList` as the homepage, on paper. No card grid, no icons. The index is the clearest Tesla-like page: a taxonomy of rows with big type and a single arrow.

### 4.5 `/domaines-activite/[slug]` — the domain page

```
[header band] eyebrow "Domaine d'activité" · H1 · lead
[presentation] label rail "Présentation et besoins" · prose 62 ch
[prestations]  numbered rows: 01 · label · one-sentence description
[methods]      label rail "Méthode, moyens et compétences" · prose or spec list
[related]      "Réalisations dans ce domaine" — up to 3 tiles, only published projects, computed
[CTA]          orange contact band
```

The related band is **NEW** and content-computed, not a new CMS block: the route already reads the published domain, and `getPublishedCaseStudies()` is filtered by `domains`. It closes the loop "what we do → what we delivered" without a schema change. If no project matches, the band is omitted — never an empty grid.

### 4.6 `/a-propos`

```
[header band] eyebrow "À propos" · H1 · lead · proof line
[chapters]    identity, activité et périmètre, mission/vision/valeurs, qualité/sécurité
[proof]       6 spec items (experience, base, métier, réseaux, postes, CFO/CFA)
[CTA]         orange contact band
```

The ink/paper alternation stays (trame §4), but chapters use the label rail + prose grammar, not bespoke cards. The 40 px rule tick is removed. The gérant line stays plain prose.

### 4.7 `/contact`, `/carrières`, legal, 404

| Route | Target |
|---|---|
| `/contact` | Header band + a large `mailto:` as the primary action (the email address at `text-title-sm`, not a card) + `SpecList` for the cleared contact details (Siège social, Base, Courriel — facts register §3.1) + the law 09-08 notice. No form, no map, no social. |
| `/carrières` | Header band + openings as `RowList` (title, contract, place, date) + application section per the F-113 gate. No cards, no `Postuler` button while the gate is closed. |
| Mentions légales / Politique | Header band + numbered prose in a 62 ch column; the identity block stays a `dl`; no tiles. |
| 404 | Header band + one sentence + `RowList` of published rubriques. No illustration. |

### 4.8 Header and footer

**Header** — solid white, sticky at every route, edge-to-edge, `--header-height: 4.75rem`; container 1440 + gutter; badge left, centred nav (container-query switch at 64 rem), CTA right, drawer trigger below; one hairline appears on `[data-scrolled]`; active Rubrique is a paper pill with navy text, **no shadow**. Delete: the glass capsule, the scrim, `--header-inset`, `--shadow-lens`, `--shadow-cta`, the hero-overlay variant, the `glass`/`glass-inverse` Button variants, the white stencil-on-navy logo tone, and the `isScrolled` overlay skip. Keep: `@container` mechanics, native `<dialog>` drawer, `<noscript>` fallback, focus return, body scroll lock, control contrast in forced-colours.

**Footer** — ink, four zones on one rhythm: brand + claim, Rubriques, Informations, Siège + contact; 14 px links with 36–44 px targets; hairline between the zones and the meta row; meta row `© 2026 SOCIETE HAY 2010 — Tous droits réservés` + legal links. No newsletter, no social icons, no phone. The badge is the paper chip. The current four-column grid survives; the labels go from `text-label` to a quieter `text-meta` (still uppercase) so the footer stops shouting.

---

## 5. The three pillars, including ongoing projects

### 5.1 Ce que nous faisons — domaines

Existing and honest: three published Domaines at P1, six canonical. The redesign only changes the row anatomy and the tone. No new claim, no icon set, no "nos expertises" grid.

### 5.2 Ce que nous avons livré — réalisations

Existing progressive model ([strategy §1](../content/realisations-strategy.md)):
- 0 published → the fallback statement + request CTA, no grid, no ghost card;
- 1+ published → tiles and fiches; filters from two domaines;
- images only when the media right is cleared; otherwise the typographic tile.

The redesign adds no threshold and no count. It makes the empty state a deliberate composition instead of the current large empty left column.

### 5.3 Ce que nous construisons maintenant — ongoing projects

**The gap.** `CaseStudyDocument`, `collections/Projects.ts` and the fixtures have no status: every record is implicitly completed. The site therefore cannot answer "what are you building now" without inventing a claim, which the governance forbids.

**The proposal.** One status field (plus an optional, evidenced completion year) and one publish rule, not a second collection:

| Change | Detail |
|---|---|
| `collections/Projects.ts` | New `projectStatus` select (the name avoids Payload's own `_status`): `livre` (default) / `en-cours`, required, indexed, admin label "Statut". New optional `expectedCompletion` number (year only), label "Livraison prévue", with the admin description "Uniquement une échéance contractuelle attestée". |
| `lib/content/types.ts` | `CaseStudyDocument.status?: "completed" \| "ongoing"` (mapped from `projectStatus`); `expectedCompletion?: number`. Absent = completed, so old records and fixtures stay valid. |
| `lib/payload/project-eligibility.ts` | For `en-cours`: the same `evidenceReference` (bon de commande or OS, not only a procès-verbal de réception); `results` is optional; `expectedCompletion` requires its date reference in the admin note; no percentage field exists, so no progress is publishable. |
| `lib/content/providers/cms.ts` + fixtures | Map `projectStatus`/`expectedCompletion` (`toCaseStudyStatus` in `lib/payload/project-eligibility.ts`); the fixture corpus carries three synthetic ongoing records, unpublished in every pre-#162 scenario and published only by `p1-chantiers-en-cours` and `p1-chantiers-mixte` (#162). |
| `lib/site/projects.ts` | `getOngoingCaseStudies(limit?)` (newest first, slug tie-break), `getCompletedCaseStudies()` and the pure `selectOngoingCaseStudies` / `selectCompletedCaseStudies`; `getFeaturedCaseStudies()` stays completed-only so the homepage proof is not a construction site. |
| Rendering | Home band "Chantiers en cours" (newest first, max 2) after the completed tiles in state B or after the fallback in state A; index band above the completed grid (all ongoing, unfiltered by `?domaine=`); fiche `Statut` → `En cours` and `Année de démarrage` in the header meta; no `Résultats` section for an ongoing record even when the body has text. |
| Docs | [strategy §3](../content/realisations-strategy.md), [content model §5](../content/content-model.md), [facts register](../company/facts-register.md) get the ongoing evidence rule in the same PR. |
| Migration | `npm run migrate:create`, regenerate `payload-types.ts`, update `tests/cms/schema.test.ts`, the fixture corpus and the parity matrix. |

**What may never appear on an ongoing card:** a completion percentage, a progress bar, an unverified date, a client name without the written authorisation, a result or a testimonial. The status is a word and a year, nothing more.

**If the owner rejects the schema change:** the band is omitted and the pillar is served by the Phase 3 Actualité format `Chantier`, whose editorial rules already exist. The redesign still ships; it simply cannot show ongoing work at P1. This is the fallback, not a silent substitute.

**Decision needed** (see §9 Q6): approve the field + evidence rule, or defer to Actualités.

### 5.4 What the owner must supply

The composition is complete in type, but the following inputs are what make it a company-profile site rather than a template. None of them can be invented by the build.

| Input | Needed for | Minimum |
|---|---|---|
| Cleared photographs | Hero, tile covers, fiche gallery | 1 hero (16:9 + 4:5 crop) and 3 project covers, each with its Preuve; zero is an accepted launch state |
| Completed Réalisations | Home tiles, index, fiches | 3 records with title, domaine, location, year, scope, evidence reference and Mode (anonymisé or nominatif) |
| Ongoing projects | Ongoing band and fiche status | 1–2 records with the ongoing evidence (bon de commande or OS), no results, no progress figure |
| Domain summaries | Rows and domain pages | 1–2 approved sentences per published domaine |
| Client logos | Logo band | Only marks with the separate logo authorisation; the band is omitted otherwise |
| Proof facts | Repères and engagements | The existing approved set; no new metric without a Preuve |

If the photographs never arrive, the typographic states ship as the final design. If the projects never arrive, the fallback statement ships. Neither gap blocks the redesign.

---

## 6. File-by-file implementation map

Paths are relative to the repository root. "PR" refers to §7. `→` means "replaced by".

### 6.1 Tokens and shared shell — PR 1

| File | Action | Detail |
|---|---|---|
| `app/(frontend)/globals.css` | RESHAPE | Replace the four display/title/lead tokens (L105–123) with the trame values; delete `--header-inset` (L162), `--shadow-lens` (L169–173), `--shadow-cta` (L176–178); add `--measure-lead: 52ch` and `--measure-copy: 62ch`; redefine `--spacing-hero` (L146) to `max(35rem, 90svh)` below 768 px and `max(35rem, 85svh)` from 768 px (trame §4) — it is declared today but never used (`home-hero.tsx` uses `min-h-svh`), which is doc drift the build should end. |
| `app/(frontend)/globals.css` | DELETE | `.accueil-hero-atmosphere` (L946–987) and its pseudo-element; the hero fallback becomes flat navy + one radial. |
| `app/(frontend)/globals.css` | RESHAPE | Consolidate `[data-slot="domain-row"]` (L998–1040) and `[data-slot="domaines-index-row"]` (L1095–1140) into one `[data-slot="row-list"]` hover/focus block. |
| `components/site/layout.ts` | NEW | `SHELL`, `BAND`, `MEASURE_LEAD`, `MEASURE_COPY` constants; every renderer imports these instead of redefining them. |
| `components/site/page-band.tsx` | NEW | `PageBand`; owns tone surfaces and section padding; no page passes surface classes. |
| `components/site/section-header.tsx` | NEW | `SectionHeader` with `eyebrow/title/lead/actions`, `level`, `tone`, `align`; caps the claim by line count (two lines at 1440 px, three at 390 px), not by a character count, and the lead at `--measure-lead`. |
| `components/site/spec-list.tsx` | NEW | `SpecList`; replaces the repères, fiche meta and contact address `dl`s. |
| `components/site/row-list.tsx` | NEW | `RowList`/`Row`; replaces `HomeDomaines` markup and `DomaineList`. |
| `components/site/cta-band.tsx` | NEW | `CtaBand`; replaces `HomeContactCta`, `AProposContactCta` and the realisations-page orange band. |
| `components/site/tile.tsx` | NEW | `Tile`; two media states, hairline-grid friendly, whole-tile link. |
| `components/realisations/trame.tsx` | RESHAPE | Keep `CtaLink` and `SectionIndex`; delete `SHELL`/`BAND` in favour of `layout.ts`. |
| `components/home/home-sections.tsx` | RESHAPE | Split into `home-intro.tsx`, `home-domaines.tsx`, `home-reperes.tsx`, `home-engagements.tsx`; each uses the primitives. Delete the file. |
| `components/domaines/domaine-list.tsx` | DELETE → `RowList` | The index uses the shared row list. |
| `components/realisations/project-card.tsx` | DELETE → `Tile` | The tile replaces the card; call sites updated in PR 3/4. |
| `lib/site/fonts.ts` | RESHAPE | Drop weight `"300"` (unused after the type change); keep 400/500/600. |
| `docs/brand/brand-direction.md` | RESHAPE | §2.3 table and §2.4 buttons/header numbers, in the same PR that makes them true (ADR-0002 rule). |
| `tests/http/identity-contract.test.ts` | NEW (type half) | Served-CSS contract for the scale: display ceiling `4rem`, weight 400, tracking no tighter than −0.01em. The header half of the same file lands with PR 2. |
| `tests/http/shell.test.ts` | RESHAPE | Assert the header band grammar and the solid header on every page; keep the skip-link/z-index assertions. |

### 6.2 Header — PR 2

| File | Action | Detail |
|---|---|---|
| `components/site/site-navigation.tsx` | RESHAPE | Remove `overlay` and `useScrolled(enabled)` branches; always sticky solid, `data-header-variant="solid"`, `data-scrolled` on the wrapper, tone `color`; delete the glass wrapper and `shadow-lens`; active pill paper/navy, no shadow. Keep `@container` queries, drawer, `<noscript>`, focus return. |
| `components/site/site-header.tsx` | RESHAPE | Comment and props: no overlay variant; the same header on every route. |
| `components/ui/button.tsx` | RESHAPE | Collapse to `variant: primary \| secondary \| ghost \| link` × `tone: default \| inverse \| on-accent`; sizes `md` 44 / `sm` 36 / `icon` 44 (the header's square controls). The colour-specific variants (`hero`, `inverse`, `on-accent`, `outline-inverse`, `link-inverse`, `glass`, `glass-inverse`) become tones; `destructive`, `lg` and the hero shadow are deleted. Update 23 call sites. |
| `components/site/contact-copy-button.tsx` | CHECK | If it uses a deleted variant, move it to `ghost`/`secondary`; behaviour unchanged. |
| `app/(frontend)/globals.css` | DELETE | `.site-header-scrim`, `.site-header-glass` + `::before`/`::after`, the `@supports` fallback, the `prefers-reduced-transparency` block; add `[data-scrolled]` hairline; adapt `prefers-contrast: more`. |
| `tests/http/header.test.ts` | RESHAPE | Keep the container-query contract; add: solid surface, no backdrop-filter, sticky on `/`, 76 px, hairline only after scroll, no overlay/absolute header; drawer unchanged. |
| `tests/http/identity-contract.test.ts` | EXTEND | The header half: sticky solid surface, no `backdrop-filter`, `--header-height: 4.75rem`. |
| `scripts/audit/header.mjs` | RESHAPE | Selectors and screenshots for the solid bar; width matrix unchanged. |
| `docs/build/header-css-audit.md` | SUPERSEDE | Mark the glass audit historical and record the solid-bar audit (new file or a dated section). |
| `docs/build/glass-header.md` + `docs/build/glass-header/` | SUPERSEDE | Keep the dated record and its screenshots; mark them historical in the header PR. The mechanics that survive live in the header test. |

### 6.3 Homepage merge — PR 3

| File | Action | Detail |
|---|---|---|
| `app/(frontend)/page.tsx` | RESHAPE | One renderer; remove `isPortfolioHomepageEnabled` and `PortfolioHomePage`; fetch `getFeaturedCaseStudies`, `listOngoingCaseStudies` (or `[]`), domains, logos, hero media; pass a single `HomePage`. |
| `components/home/home-page.tsx` | RESHAPE | The merged composition of §4.1; explicit two-state order; all bands via primitives. |
| `components/home/portfolio-home-page.tsx` | DELETE | Retired with the flag; no third variant. |
| `components/home/home-selected-projects.tsx` | RESHAPE → `home-realisations.tsx` | Tile grid + fallback; heading "Réalisations choisies"; link to the index. |
| `components/home/home-credibility.tsx` | RESHAPE → `home-proof.tsx` | One ink band: `SectionHeader` + `SpecList` (repères) + engagements list. |
| `components/home/home-hero.tsx` | RESHAPE | Pill removed, type tokens, flat navy fallback, two actions, `min-block-size: max(35rem, 85svh)` at ≥768 px and `max(35rem, 90svh)` below via `--spacing-hero` instead of `min-h-svh`; image path unchanged (rights-gated, `unoptimized`, explicit dimensions); the Ken Burns and entrance animations are deleted for the single static hero (#156). |
| `components/home/home-client-logos.tsx` | RESHAPE | Surface/paper band, ink-grey marks, no heading, static wrap ≤ 8; marquee only if the owner insists on > 8 marks. |
| `components/home/home-sections.tsx` | DELETE | Replaced by the split files above. |
| `lib/site/homepage-variant.ts` | DELETE | No product flag. |
| `lib/runtime-config.ts` | RESHAPE | Remove `PORTFOLIO_HOMEPAGE` (L56), its doc (L117–120), parser (L268–270) and output (L385); update `tests/runtime-config.test.ts`. |
| `tests/http/homepage.test.ts` | RESHAPE | Assert the two orders, one renderer, the fallback, the tiles, the proof band, the CTA, the logo band conditional, the hero fallback; remove the CDC seven-section assumptions that no longer hold. |
| `tests/architecture.test.ts` | RESHAPE | Add a guard that no `PORTFOLIO_HOMEPAGE` or homepage-variant import remains. |
| `docs/analysis/portfolio-homepage-spec.md`, `portfolio-prototype-review.md` | SUPERSEDE | Add a one-line status at the top: superseded by ADR-0007 and this plan; keep the record. |

### 6.4 Content pages — PR 4

| File | Action | Detail |
|---|---|---|
| `app/(frontend)/realisations/page.tsx` | RESHAPE | Remove the flag branch; read ongoing/completed, active domain; one `ProjectIndex`. |
| `components/realisations/project-index.tsx` | RESHAPE | Header band, ongoing band, typographic tabs, hairline tile grid, fallback, CTA. |
| `components/realisations/project-card.tsx` | DELETE | `Tile` handles both media states. |
| `components/realisations/project-fiche.tsx` | RESHAPE | Header band, `SpecList` meta, full-bleed cover, prose label rails, gallery, related, CTA. |
| `components/realisations/realisations-page.tsx` | DELETE | The institutional renderer loses to the merged index. |
| `components/domaines/domaine-index.tsx` | RESHAPE | `PageBand` + `SectionHeader` + `RowList`; no bespoke article wrapper. |
| `components/domaines/domaine-list.tsx` | DELETE | Replaced by `RowList`. |
| `components/domaines/domaine-page.tsx` | RESHAPE | Header band, section label rails, associated-réalisations tiles. |
| `app/(frontend)/domaines-activite/[slug]/page.tsx` | RESHAPE | Fetch published projects for the domain; pass to the renderer; no schema change. |
| `lib/site/projects.ts` | RESHAPE | `listOngoingCaseStudies`, `listCompletedCaseStudies`, `getRelatedCaseStudies(domain, limit)`; keep the existing media helpers. |
| `components/realisations/qualifications-section.tsx` | RESHAPE (shell only) | It is the honest qualifications position; only its outer shell moves to `PageBand`, its content is untouched. |
| `app/(frontend)/a-propos/page.tsx` + `app/(frontend)/a-propos/sections.tsx` | RESHAPE | Header band + chapters on the shared grammar; remove the tick; keep the code-owned proof rail. |
| `tests/http/realisations.test.ts` | RESHAPE | Tiles, fallback, tabs, ongoing band (absent when none), fiche sections, status, no fabricated proof; keep the banned-claims assertions. |
| `tests/http/domaines.test.ts` | RESHAPE | Add the associated-réalisations band conditional (present with a published project, absent otherwise). |
| `tests/http/a-propos.test.ts` | RESHAPE | Header band grammar and the removed decorative tick. |
| `docs/content/realisations-strategy.md` | RESHAPE | Ongoing rules (§5.3) if approved; otherwise no change. |

### 6.5 Utility pages and footer — PR 5

| File | Action | Detail |
|---|---|---|
| `components/site/contact-page.tsx` | RESHAPE | Header band, large mailto action, `SpecList`, notice; keep the CNDP logic untouched. |
| `components/careers/careers-page.tsx` | RESHAPE | Header band + `RowList` openings; keep the F-113 gate and the applied-notice branches. |
| `components/site/legal-document.tsx` | RESHAPE | Header band + 62 ch prose; keep the focusable table region. |
| `components/site/not-found-content.tsx` | RESHAPE | Header band + `RowList` of published rubriques; no generic "retour à l'accueil" duplicate. |
| `components/site/site-footer.tsx` | RESHAPE | Four zones, hairline, meta row, paper-chip badge; no new links. |
| `tests/http/contact.test.ts`, `carrieres.test.ts`, `legal.test.ts`, `not-found.test.ts` | RESHAPE | Header band + the unchanged gates and notices. |

### 6.6 Ongoing projects — PR 6 (optional, gated)

Files in §5.3: `collections/Projects.ts`, `lib/content/types.ts`, `lib/content/providers/cms.ts`, `content/fixtures/site.ts`, `content/fixtures/scenarios/p1-portfolio.ts`, `lib/payload/project-eligibility.ts`, `payload-types.ts`, `migrations/*`, `lib/site/projects.ts`, the three renderers, `tests/cms/schema.test.ts`, `tests/http/realisations.test.ts`, the strategy/content-model/facts docs.

---

## 7. Delivery sequence

Six pull requests, in this order. PR 0 is the docs decision; PR 6 is optional.

| PR | Scope | Why here | Hard-to-reverse? |
|---|---|---|---|
| **0** — done in #134 | Accept ADR-0007; merge the two research dossiers and this plan; set the trame spec status to accepted | The direction must be recordable before code | No |
| **1** | Tokens + shared shell (`PageBand`, `SectionHeader`, `SpecList`, `RowList`, `Tile`, `CtaBand`, `layout.ts`); font weight drop; brand §2.3/§2.4 amended; identity-contract test | Every later PR consumes the primitives; doing it after the pages would repaint them twice | No |
| **2** | Solid header, button variants, glass deletion, header audit/test | The header is the most visible single change and the most entangled CSS; isolate it | No (the glass code is deleted, but it is in git) |
| **3** | Homepage merge; retire `PORTFOLIO_HOMEPAGE`, `portfolio-home-page.tsx`, `homepage-variant.ts`; rewrite the homepage suite | The page that sets the grammar; once merged, the two-renderer split is gone | **Yes** — the prototype renderer and flag are deleted |
| **4** | Réalisations index/fiche, domaines index/page, À propos; associated projects; suite rewrite | Depends on the tile/row/header primitives and the home grammar | No |
| **5** | Contact, carrières, legal, 404, footer | The long tail that must match the new grammar | No |
| **6** | Ongoing projects: field, evidence, migration, bands, fiche status, docs, tests | Needs its own approval and a content decision; can ship after the redesign | Yes (schema) |

**If the build starts today, start with PR 1 in this order:** the four type tokens and the font-weight drop (one file, one visual diff) → `PageBand` + `SectionHeader` (the grammar every page will read) → `Tile` (the only genuinely new component with two media states) → `SpecList` + `RowList` + `CtaBand` (they replace duplicated markup) → the identity-contract test. Do not start with the homepage: it consumes all six primitives, and building it first would repaint it twice.

**Per-PR gate (all of them):**

```bash
npm run lint
npm run typecheck
TEST_HTTP_PORT=3120 npm test
node scripts/audit/audit.mjs        # axe, CLS, overflow, screenshots
node scripts/audit/header.mjs       # PR 2 and any header-adjacent change
```

Acceptance: `npm test` green; axe 0 at 1440 and 390; CLS < 0.1; no horizontal overflow at 1280 and 1440; one `h1` per page; focus visible on every new surface; the drawer still opens without JS; reduced motion respected; no console errors.

**Test discipline.** No test is deleted to make a page pass. A test that contradicts a decision is rewritten in the same PR and cites the ADR clause in its comment, exactly as the trame spec §6 requires.

**Doc discipline.** Brand numbers change with the code that makes them true; audit documents record a date and a tree, and are not rewritten in place. Screenshots under `docs/analysis/screens/` are refreshed per template when its PR lands.

---

## 8. Guardrails the redesign must not break

### 8.1 Accessibility

- **Contrast**: white/navy 16.17:1, ink/paper 17.29:1, body/paper 5.8:1, copper/paper 5.04:1, ink/orange 6.23:1. A scrim over a photo must keep the copy at ≥ 4.5:1; measure the darkest and lightest crop, not the average.
- **Focus**: 2 px ring at 2 px offset on every surface, including image tiles and the ink band. The tile ring is drawn by `:has(a:focus-visible)`, never removed.
- **Targets**: 44 px minimum for every link and button; 36 px only for the dense footer meta row if it still meets WCAG 2.2 target-size spacing.
- **Semantics**: one `h1`, sections with `aria-labelledby`, `<dl>` for specs, `<ol>` for rows, the whole tile one link, one accessible name per link.
- **Zoom**: 200 % text and 400 % reflow at 1280 px; no clipped hero, no horizontal scroll.
- **Motion**: `prefers-reduced-motion` removes the arrow nudge, the Ken Burns and the drawer link stagger; content is visible immediately.
- **Forced colours / reduced transparency**: the solid header needs no special path, which is one reason the glass is going.

### 8.2 Performance

- Drop weight 300 from the Poppins request (one fewer font file).
- Delete `backdrop-filter` from the header: the blur is the most expensive paint on every scroll.
- Hero: one image, explicit dimensions, `eager`/`fetchpriority="high"`, `unoptimized` for the rights reason (ADR-0004), no carousel, no video; the `max(35rem, 85svh)` / `max(35rem, 90svh)` hero bounds the largest paint.
- No new client JavaScript: tabs stay server-side links, the drawer is the only client component, the logo band is CSS-only.
- Budgets: LCP < 2.5 s on mobile 4G, CLS < 0.1, INP < 200 ms. Measure the `p1` and `p1-portfolio` builds.

### 8.3 SEO and content

- No route, canonical, title pattern or JSON-LD change. The redesign is composition, not URL churn.
- The homepage H1 stays `Éclairage public et électrification à Rabat`; the hero's proof line is approved copy.
- Empty states stay indexable and honest: a page saying "Références sur demande" is complete.
- The sitemap keeps listing only published rubriques, domaines and fiches; ongoing records are published fiches, so they are included only when published.
- No new claim enters through interface copy. `Chantiers en cours` is a label for a status the record carries, not a claim the code invents.

### 8.4 Content operations

- The Administrateur still publishes without a deployment; the redesign adds no hard-coded project, domain, name or figure.
- A domain/project gate still removes the item from the row list, the grid, the fiche route, the sitemap and the navigation at once.
- The new `status` field, if approved, is the only schema change; it is a select and a year, not free text.

---

## 9. Risks and open decisions

### 9.1 Where HAY2010 deliberately differs from Tesla

The direction is a reference, not a clone. These differences are decided by the brand contract, the evidence rules or the content the site actually has; they should not be "fixed" later by a contributor who reads the Tesla dossier as a spec.

| Difference | Tesla | HAY2010 | Why |
|---|---|---|---|
| Accent colour | Electric blue `#3e6ae1` | Orange `#E97425` + copper labels | The blue sits inside the badge blue; the palette is the brand. |
| Typeface | Universal Sans | Poppins 400/500/600 | Proprietary font cannot ship; the family is fixed by the contract. |
| Body size | 14/20 | 15–17 px | Readability baseline for French institutional prose. |
| Section header | Centred `section_header_group` | Start-aligned label rail; hero centred | Longer French claims and the site's editorial grammar. |
| Grid | 12 → 8 → 2 tracks | 12 tracks → one column below 768 | The components' spans are authored for 12; the 8-track tablet would be a rewrite for little gain. |
| Card radius | 4 px | 0 | The hairline grid is the separator; the radius is one more subtraction. |
| Card hover | None declared | Arrow nudge, optional 150 ms tint | A whole-tile link needs feedback; the image does not zoom. |
| Action pair | 188/189 button groups hold two | Hero: primary + text link. Bands: one primary. Tile: one whole-tile link | There is no "Order" action to pair with "Learn"; the second destination is a text link. |
| Footer | Single meta row | Four institutional zones | Legal identity, address, utility pages. |
| Container | ~1060 px | 1440 px page, 52–62 ch copy measure | The header, footer and bands are built on 1440; the measure does the readability work. |

### 9.2 Open decisions

| # | Question | Recommendation | Why it matters |
|---|---|---|---|
| **Q1** | Accept ADR-0007? | Yes, with this plan as its build record | Without it, the two-homepage split and the glass header remain "approved by accident" |
| **Q2** | Display at 64 px/400 or closer to Tesla's 48–56 px/500? | 64 px/400 (trame §1) | Poppins 400 at 64 px reads optically like a narrow grotesque at 500; going smaller weakens the page's only large gesture |
| **Q3** | Keep the 1440 px page or move to Tesla's ~1060 px container? | Keep 1440; cap copy at 52–62 ch | A narrower container would change the header, footer and every band for a marginal gain; the measure is what protects readability |
| **Q4** | Move the domain rows off ink to paper? | Yes | It removes the zebra and buys the one-ink-band budget; the rows are more legible on paper |
| **Q5** | Filter tabs: pills or typographic underline? | Underline | Pills are the action shape; filters are navigation. It also removes six pills from the busiest page |
| **Q6** | Approve the ongoing-project field + evidence rule? | Yes, shipped as PR 6 after the redesign | The pillar cannot exist honestly without it; the fallback (Actualités `Chantier`) delays it to Phase 3 |
| **Q7** | Client logo band: keep the marquee? | Static wrap ≤ 8; no heading | Motion for motion's sake, and the launch corpus carries zero marks; a static row is cheaper and calmer |
| **Q8** | Retire `PORTFOLIO_HOMEPAGE` in PR 3? | Yes | The flag is a prototype switch, not a product; keeping it means maintaining two grammars |
| **Q9** | Refresh the screenshots and audit docs in each PR? | Yes | The repo's evidence culture depends on dated captures, not memory |
| **Q10** | What if no photography is ever cleared? | The typographic system ships as the final design, not a waiting room | Tesla's look would be incomplete without images, but the proof-first rule forbids stock; the type-led composition must stand on its own |
| **Q11** | Section headers: start-aligned or Tesla's centred group? | Start-aligned except the hero | The label rail carries the institutional tone; centring every band would fight the 12-column editorial grid |
| **Q12** | Card hover: none (Tesla) or arrow nudge? | Arrow nudge only, `motion-safe` | The tile is one large target; a 2 px arrow move is feedback, an image zoom is decoration |
| **Q13** | Adopt Tesla's 12 → 8 → 2 track collapse? | 12 → 1 below 768 for this pass | Re-spanning every component for 8 tracks is a rewrite with no visible gain at 768–1024 px |

Known doc drift to fix during the work: `CaseStudyDocument`'s comment still says the family opens at "three approved case studies" and cites `CASE_STUDIES_LIVE`; both were retired by the 2026-11-28 strategy. Fix it in PR 4, not in a docs-only PR, so the comment and the code agree.

---

## 10. Definition of done

- [x] ADR-0007 accepted; trame spec status updated; this plan linked from it.
- [ ] The four size tokens and the font-weight drop are live; `docs/brand/brand-direction.md` §2.3/§2.4 match the code.
- [ ] One header everywhere: solid, sticky, 76 px, hairline on scroll, no glass, no overlay, drawer and container queries intact.
- [ ] One homepage renderer; `PORTFOLIO_HOMEPAGE`, `homepage-variant.ts`, `portfolio-home-page.tsx` and the legacy sections file are gone.
- [ ] Every public template opens with a header band and follows the band grammar; no card borders, no shadows, no decorative ticks/dots.
- [ ] Tiles and rows are whole-target links with visible focus and reduced-motion-safe hover.
- [ ] `/domaines-activite/[slug]` shows its published réalisations, or nothing.
- [ ] `/realisations` shows ongoing and completed states honestly, or the approved fallback.
- [ ] Ongoing projects: approved, migrated, rendered, documented — or explicitly deferred with the Actualités fallback recorded.
- [ ] `npm test` green, axe 0, CLS < 0.1, no overflow at 1280/1440, 200 % text pass.
- [ ] Test rewrites cite the ADR clause; no test deleted for a page.
- [ ] Screenshots refreshed for every touched template; audit docs dated.

---

## Appendix A — the type-token changes

From [the trame specification](trame-reference-tesla.md) §1, reproduced here for the build. Four size tokens change; the font request also loses weight 300. Everything else on the scale is unchanged.

| Token | After | Ends 390 → 1440 |
|---|---|---|
| `--text-display` | `clamp(2.5rem, 1.9429rem + 2.2857vw, 4rem)`, 1.02, 400, −0.01em | 40 → 64 px |
| `--text-title` | `clamp(1.875rem, 1.55rem + 1.3333vw, 2.75rem)`, 1.06, 400, −0.015em | 30 → 44 px |
| `--text-title-sm` | `clamp(1.75rem, 1.5643rem + 0.7619vw, 2.25rem)`, 1.08, 400, −0.015em | 28 → 36 px |
| `--text-lead` | `clamp(1.25rem, 1.1571rem + 0.381vw, 1.5rem)`, 1.4, 400, −0.01em | 20 → 24 px |
| `--text-copy` | unchanged | 15 → 17 px |

Unchanged: `--text-heading` (18–20/500), `--text-label` (10.5/600/0.2em), `--text-meta` (10.5/500/0.18em), `--spacing-gutter`, `--spacing-section` (64→112), `--container-page` (90rem), `--header-height` (4.75rem). `--spacing-hero` is redefined to `max(35rem, 90svh)` below 768 px and `max(35rem, 85svh)` from 768 px (trame §4; #156).

## Appendix B — component inventory

| Current | Target | Fate |
|---|---|---|
| `components/home/home-page.tsx` | merged homepage | RESHAPE |
| `components/home/portfolio-home-page.tsx` | — | DELETE |
| `components/home/home-hero.tsx` | hero | RESHAPE |
| `components/home/home-sections.tsx` | intro / domaines / repères / engagements | SPLIT |
| `components/home/home-selected-projects.tsx` | réalisations band | RESHAPE |
| `components/home/home-credibility.tsx` | proof band | RESHAPE |
| `components/home/home-client-logos.tsx` | logo band | RESHAPE |
| `components/realisations/project-card.tsx` | `Tile` | DELETE → NEW |
| `components/realisations/project-index.tsx` | index | RESHAPE |
| `components/realisations/realisations-page.tsx` | — | DELETE |
| `components/realisations/project-fiche.tsx` | fiche | RESHAPE |
| `components/realisations/trame.tsx` | `CtaLink`, `SectionIndex` | RESHAPE |
| `components/domaines/domaine-list.tsx` | `RowList` | DELETE → NEW |
| `components/domaines/domaine-index.tsx` | index | RESHAPE |
| `components/domaines/domaine-page.tsx` | domain page | RESHAPE |
| `components/site/site-navigation.tsx` | solid header | RESHAPE |
| `components/site/site-footer.tsx` | footer | RESHAPE |
| `components/ui/button.tsx` | 4 variants × 3 tones × 2 sizes | RESHAPE |
| `components/ui/marquee.tsx` | — (if the logo band goes static) | DELETE |
| `components/ui/separator.tsx` | — (if the tick is removed) | CHECK |

## Appendix C — approved copy used by the redesign

Only these strings enter the new composition; everything else is CMS content:

- `Plus de 10 ans d’expérience` · `Rabat — Maroc` (facts register §2.2)
- `Références sur demande.` and the request wording (strategy §1)
- `Éclairage public et électrification à Rabat` (homepage H1, SEO §8.3)
- the six canonical domain titles
- the legal line `© 2026 SOCIETE HAY 2010 — Tous droits réservés`
- the section labels already code-owned: `Qui sommes-nous`, `Nos domaines d’activité`, `Repères`, `Nos engagements`, `Réalisations`.

New interface labels proposed by this plan, all code-owned and reviewable in the PR: `Chantiers en cours`, `Réalisations livrées`, `Statut`, `Livraison prévue`, `En cours`, `Année de démarrage`, `Voir la réalisation`, `Voir le chantier`, `Toutes les réalisations`.
