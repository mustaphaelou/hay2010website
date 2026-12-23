# HAY2010 — Brand direction and asset plan

> **Read this first if** you are changing the header, a button or the type scale. **Amended 2026-12-19 by [ADR-0009](../adr/0009-tesla-like-redesign.md):** the operative palette, type scale, header, footer, button geometry, imagery policy and composition now live in [the Tesla-like trame specification](../spec/tesla-like-trame.md). Where this document below conflicts with that spec (navy/orange/copper colours, Poppins, pills, 1440 px container, 76 px header, four-column navy footer, "no generated scene" hero rule), ADR-0009 and the spec govern. The badge rules in §2.1, the ownership and photography-rights obligations, the Registre des faits gates and the legal/editorial duties remain in force. The paragraphs below are kept as history. **Amended 2026-12-23 by [ADR-0012](../adr/0012-image-led-card-system.md):** public card surfaces now use the approved image-led `FeatureCard` and native `CardCarousel` system (`--radius-card: 1rem`), the proof band is paper, and the old Tile / DomainTiles / InfoCardGroup primitives are retired; those clauses live in the trame spec §4–§6.
> **Sections:** 1 The decision · 2 Identity system (2.1 Logo · 2.2 Palette · 2.3 Typography ·
> 2.4 Layout and components · 2.5 Imagery · 2.6 Iconography · 2.7 Motion · 2.8 Consistency) ·
> 3 Asset checklist · 4 Placeholder-only · 5 Photography production brief · 6 Sequence and launch gates ·
> 7 Handoffs · 8 Administrateur and owner actions · 9 Prototype provenance · 10 Amendment log

**Status:** re-baselined 2026-11-28 — ticket [#50](https://github.com/mustaphaelou/hay2010website/issues/50). The Direction A monochrome ink-and-paper palette and its 60–80 % desaturation rule are retired. The institutional navy-blue identity fixed in the [Référentiel éditorial](../spec/referentiel-editorial.md) (§8 *Identité visuelle*) and ratified by [ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md) is now the visual authority. Direction A prototype material is retained as provenance only (§9).
**Authority:** the Référentiel éditorial governs structure, editorial voice and visual identity; the [Registre des faits](../company/facts-register.md) governs what may be claimed or published; the root [domain glossary](../../GLOSSARY.md) fixes the vocabulary used here — Référentiel éditorial, Administrateur, Preuve documentaire, Élément conditionné, Rubrique, Page utilitaire, Domaine d'activité, Réalisation, Qualification, Moyen, Actualité, Phase 1 / Phase 2 / Phase 3.
**Chosen identity (current, ADR-0009):** white and light-grey surfaces, near-black ink, one electric-blue accent, a neutral grotesque web family (Inter, SIL OFL), 4 px corners and Tesla-like product-catalogue composition. The supplied badge stays unchanged. Until a cleared photograph exists, the hero and Domaine tiles use original HAY2010 vector illustrations, clearly decorative and never represented as photographs or real project evidence. The historical navy/orange/Poppins paragraphs below are superseded.
**Badge:** the owner-supplied HAY2010 badge is the brand mark. It is not redesigned. The traced vector v1 and its production rules are preserved unchanged in §2.1.
**Scope:** the website plus the shared tokens carried to the Phase 2 PDF brochure, email signatures and LinkedIn (§2.8). Stationery, signage, vehicle livery and a full identity manual remain out of scope. French is the root language; a human-translated English version is reserved for Phase 2, per the Référentiel éditorial ([#2](https://github.com/mustaphaelou/hay2010website/issues/2)).

---

## 1. The decision

Direction A was chosen by the owner on 2026-11-08. It established the durable discipline this document keeps: Poppins typography, airy spacing, hairline rules, no heavy card shadows, one accent, real-work photography, and adoption of the supplied HAY2010 badge in place of the prototype's proposed mark.

On 2026-11-28 the Référentiel éditorial and ADR-0002 re-based the structural and visual contract. The surface palette moves from ink `#111217` / paper `#F7F6F1` to institutional navy / white / light grey, and the 60–80 % desaturation rule is replaced by natural true-colour documentary photography. What survives is the discipline and the badge; what changes is the palette, the hero treatment and the photographic grade.

| Kept from Direction A | Replaced by the Référentiel éditorial |
|---|---|
| Poppins scale, airy spacing, hairline separators, no card shadows, light theme only | — (confirmed, unchanged) |
| Supplied badge, traced vector v1 and its production rules | — (confirmed, unchanged; never redrawn) |
| Orange as the single accent | Badge orange `#E97425` remains the sole accent; turquoise is excluded |
| Ink `#111217` / paper `#F7F6F1` surface pair | Deep navy `#0F203F` / white `#FFFFFF` / light grey `#F4F6F9` |
| "Logo blue is logo-only" | Badge blue `#3E4D9C` becomes a harmonising UI tone, never a second accent |
| 60–80 % desaturated monochrome photography | Natural true-colour documentary photography of real sites, night lighting, renewable equipment and fleet assets |
| Ink typographic hero fallback | Clean navy typographic hero fallback |

**Why the pivot.** The Référentiel éditorial defines a sober institutional B2B identity aligned with the company's existing badge. A monochrome editorial surface reads as a design studio; navy, white and grey read as the public-works and utilities contractor the site must present. The badge already supplies the navy-family blue and the orange accent, so the site and the mark now share one system rather than borrowing a provisional palette.

**The trade-off accepted.** The identity still depends on photography, but the photograph must be truthful rather than atmospheric: real HAY2010 work in its real colour. Until such a photograph exists and is cleared by the Administrateur, the navy typographic hero ships — no stock, no generated scene, no monochrome stand-in.

**Principles**

1. **Une seule palette, un seul accent.** Navy structures the page; orange marks the single point of emphasis. Turquoise and every second accent hue are excluded.
2. **Le vide fait partie du dessin.** Space, hairlines and a restrained type scale do the work that boxes and shadows usually do.
3. **La preuve avant la décoration.** Real sites, real work, captioned images with a recorded Preuve documentaire. No stock presented as a project, no client marks without permission.
4. **Le badge reste intact.** The mark has existing equity; this project productionises it (vector, variants, clearances), it does not redesign it.

---

## 2. Identity system

### 2.1 Logo — the supplied badge (production rules unchanged)

**The mark.** A blue building silhouette with two towers, an orange arc sweeping across it, a red point at the left, and the lettering `HAY` over `2010.Sarl` in white. It is a compact, 4:3 badge designed to work on a white page and on a vehicle/sign.

**What we received (2026-11-08).** A 500 × 500 transparent WebP (artwork bounds 448 × 335, placed with transparent padding). Exact colours sampled from the file:

| Element | Hex |
|---|---|
| Blue | `#3E4D9C` |
| Orange | `#E97425` |
| Red | `#DE212E` |
| Lettering | `#FFFFFF` |

The raster is compressed and only 500 px on the long edge. It is the reference. A **vector v1** was traced from it on 2026-11-08 — full-colour, white and ink SVGs in `public/brand/`. It is faithful at 468 px, 52 px and 32 px; it is not print-approved until a designer reviews the curves and lettering at 400 %.

**Do not redesign it in this project.** The mark has existing equity and appears on the company's site, documents and probably signage. The job here is to **productionise** it: vector redraw, clean edges, exact colours, variants. The vector v1 is that productionised form; the remaining work is review, favicon/app icons, the OG template and a print master. A redesign is a separate decision that needs the owner's brief. The palette pivot does not change the badge colours.

- **Header:** the badge at 52 px high, with no adjacent wordmark (the name is inside the badge). The header is solid white and 76 px high; the badge has 12 px of air above and below. Do not shrink below 44 px on desktop; at that size `2010.Sarl` stops being legible.
- **Footer:** full-colour badge on a light-grey `#F4F6F9` chip (8 px padding) on the navy footer, or a one-colour white stencil directly on navy when no chip is wanted. The prototype's paper chip is updated to the new light-grey surface; the stencil itself is unchanged.
- **One-colour version:** the white stencil is a traced vector (v1): the badge becomes white and the lettering/arc/point are transparent cut-outs so the background shows through. The same geometry serves as an ink version. Review the fine edges before print. Use the white stencil on navy surfaces; use the full-colour version on white or light grey.
- **Files:** the supplied composition is the lockup; do not invent a horizontal variant unless the owner asks. **Produced:** full-colour SVG, one-colour white SVG, one-colour ink SVG, and a trimmed raster fallback in `public/brand/` (see `public/brand/README.md`). **Remaining:** designer review of the traced curves, favicon crop, Apple touch icon, app icon, OG/social avatar template, and a print master.
- **Favicon:** the full badge at 16/32 px is too dense. Test a crop of the building + arc + `HAY` (without `2010.Sarl`) at 32 px, and a simplified 16 px reduction; do not ship a mush of the full badge.
- **`.Sarl` in the mark:** the badge includes the legal form. Keep it for v1; a web-only reduction without `.Sarl` would be cleaner at small sizes but changes the existing mark, so it is an owner decision, not a designer shortcut. The legal pages and footer legal line still use `SOCIETE HAY 2010` ([#3](https://github.com/mustaphaelou/hay2010website/issues/3)).
- **Ownership:** the owner supplied the file, but written confirmation is still needed that **SOCIETE HAY 2010** owns the artwork (or holds a licence from the designer). If a source AI/SVG/EPS/PDF exists, get it — do not redraw from the raster unless the source is lost.
- **Trademark:** an OMPIC search is advisable if the mark will be registered; it is not a launch blocker for web use.
- **Never reuse:** the Porto `ct-logo*.png` demo logo, or any “adapted” version of it. It is not a HAY2010 asset.

### 2.2 Palette — institutional navy

| Token | Hex | Use | Contrast check |
|---|---|---|---|
| Navy (primary) | `#0F203F` | Headings, header/footer and dark bands, hero fallback, primary buttons | 16.17:1 on white; 14.94:1 on light grey |
| Badge blue (harmonising tone) | `#3E4D9C` | Secondary surfaces, links, focus rings, button hover — the badge's own blue, not a new accent | 7.65:1 on white; 7.06:1 on light grey |
| White | `#FFFFFF` | Page background, reversed text on navy | — |
| Light grey surface | `#F4F6F9` | Alternate surfaces, chip behind the footer badge, quiet fills (no shadow) | — |
| Neutral ink | `#333A4A` | Body copy, secondary text | 11.38:1 on white; 10.51:1 on light grey |
| Near-black | `#111217` | Text on orange fields where navy is unavailable | 6.23:1 on orange |
| Badge orange (sole accent) | `#E97425` | One accent: CTA fill, point of light, small rule | Navy on orange 5.38:1 (AA); white on orange 3.00:1 — **never white text on orange** |
| Copper / dark orange | `#9A5A15` | Accessible small labels and links on white or light grey | 5.46:1 on white; 5.04:1 on light grey |
| Logo red | `#DE212E` | **Badge only** — the point | — |

Rules:

- **Navy is the structural colour; badge blue is its harmonising tone.** They are adjacent tones of one family, sampled from the existing mark, and never read as two competing brand colours. Red stays inside the badge.
- **Orange is the only accent.** Do not introduce turquoise, teal, cyan, green-blue, amber, or any second accent hue. The former provisional amber `#F2A33C` is retired.
- Orange on white/light grey is not a text colour (about 3.00:1 / 2.78:1). Use copper `#9A5A15` for small labels and links on light surfaces.
- On orange fields use navy (5.38:1) or near-black (6.23:1) text. White on orange (3.00:1) fails AA for normal text — never use it.
- All text pairs meet **WCAG 2.1 AA** (≥ 4.5:1 normal text, ≥ 3:1 large text). The focus indicator is a 2 px navy ring with 2 px offset (16.17:1 on white).
- Hairline rules are decorative separators paired with spacing, never the sole carrier of meaning (WCAG 1.4.1) and never relied on as an essential UI boundary without a second cue (1.4.11).
- **Light theme only in v1.** Do not ship a dark mode until the navy/photography treatment has been validated in it.

### 2.3 Typography

**Poppins** (SIL Open Font License), self-hosted through `next/font/google`: 400, 500, 600. Weight 300 was dropped from the web request with the trame (ADR-0007, trame §1): once the display moved from 300 to 400 no role used it. Retained from Direction A and confirmed by the Référentiel éditorial (§8). The brand's distinctiveness comes from scale, spacing and photography, not from a novelty face.

The badge's lettering is part of the supplied artwork. Do not recreate it in Poppins or “fix” its spacing; set the website type alongside it.

| Role | Token | Size / line-height | Weight | Tracking |
|---|---|---|---|---|
| Display / hero | `--text-display` | `clamp(2.5rem, 1.9429rem + 2.2857vw, 4rem)` (40 → 64 px) / 1.02 | 400 | `-0.01em` |
| H2 / title | `--text-title` | `clamp(1.875rem, 1.55rem + 1.3333vw, 2.75rem)` (30 → 44 px) / 1.06 | 400 | `-0.015em` |
| H3 / title-sm | `--text-title-sm` | `clamp(1.75rem, 1.5643rem + 0.7619vw, 2.25rem)` (28 → 36 px) / 1.08 | 400 | `-0.015em` |
| Lead | `--text-lead` | `clamp(1.25rem, 1.1571rem + 0.381vw, 1.5rem)` (20 → 24 px) / 1.4 | 400 | `-0.01em` |
| Heading / card title | `--text-heading` | 18–20 px / 1.2 | 500 | `-0.01em` |
| Body | `--text-copy` | 15–17 px / 1.6 | 400 | 0 |
| Label | `--text-label` | 10.5 px / 1.2, uppercase | 600 | `0.2em` |
| Meta / caption | `--text-meta` | 10.5 px / 1.4 | 500 | `0.18em` |

- Fallback stack: `ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`. Do not add a second display family.
- French typesetting: typographic apostrophes (`’`), non-breaking spaces before `: ; ? !` and inside `« »`, accented capitals. Line length 45–65 characters.
- Body text never below 15 px; labels are never the only carrier of meaning (WCAG 1.4.1).
- Claims cap at two lines at 1440 px and three at 390 px; the cap is a real line clamp, not an editorial note.
- The navy typographic hero fallback (§2.5) uses this same Poppins 400 scale; it does not introduce a display face or a monochrome ink treatment.

### 2.4 Layout and components

- 12-column grid, max width 1440 px, page margins 20 px mobile / 40 px desktop.
- Section rhythm 80–112 px; full-bleed **navy** bands break the white page. Orange is a thin accent rule or a single CTA fill, never a full band and never a second decorative colour.
- **No cards with shadows.** Content is separated by 1 px hairlines, space and image crops. Pills are the only fully rounded shape.
- **Buttons:** one shared `Button` primitive with exactly four variants — `primary`, `secondary`, `ghost`, `link` — and two sizes, `md` 44 px and `sm` 36 px. `primary` is the ink pill with white text (18.70:1); hover switches to the orange field with **ink** text (6.23:1) — never white on orange. `secondary` is the 1 px outline pill; `ghost` is the transparent hover-fill control; `link` is the underlined text link with a vector arrow. Colour context is a `tone`, not a variant: `default` on paper, `inverse` on the ink and navy bands, `on-accent` on the orange band (the ink pill flips to a white field with ink text on hover), plus the Accueil hero's lifted `hero` tone. The header's square 44 px controls use `size="md"` with the `square` shape, not an icon size. Focus: 2 px ring, 2 px offset; press: 0.97 scale under `motion-safe`; pills stay fully rounded.
- **Header:** solid white, sticky on every route (the Accueil hero included), 76 px, 52 px badge, five visible Phase 1 **Rubriques** and a CTA at the far right; the active Rubrique is a flat paper pill, and a 1 px `--color-line` hairline appears only once the page scrolls. No transparent-over-hero variant, no glass. In Phase 2 / Phase 3 the additional institutional Rubriques group into a lightweight dropdown under **À propos**, so the bar never overflows (Référentiel éditorial §3).
- **Footer:** navy, four columns, email only, legal line `© 2026 SOCIETE HAY 2010 — Tous droits réservés`. Badge on a light-grey chip or white stencil on navy. No phone, recruitment email, newsletter or social icons ([#3](https://github.com/mustaphaelou/hay2010website/issues/3)); unverified coordinates stay **Éléments conditionnés** until the Administrateur unlocks them.
- **Images:** full-bleed hero; 4:3 split blocks; 1 px hairline frames for documents and **Preuves documentaires**. Always with alt text; captions where the image is evidence.

### 2.5 Imagery — natural true-colour documentary

The 60–80 % desaturation rule of Direction A is **retired**. Authenticity, not mood, is the standard.

- **Treatment:** natural true colour. Honest white balance, no heavy grain, no HDR, no Instagram filter, no duotone (blue or otherwise), no monochrome grade. Skin tones stay natural if people appear. Night lighting — sodium/LED pools, lit masts against a dark sky — is kept as shot; it is not graded back to black and white.
- **Subjects:** real HAY2010 sites and work — public lighting at dusk and at night, masts and luminaires, cable trenches and jointing, transformer stations, CFO/CFA panel rooms, tools and cable details, teams in PPE; **renewable equipment** (solar panels, inverters, renewable installations) and **physical fleet assets** (company vehicles, lifting and earthmoving machinery, specialised tools). Fleet and equipment frames follow the glossary term **Moyen**: show only assets HAY2010 owns or genuinely mobilises.
- **Imagery guardrails:** **no stock photograph may be presented as a HAY2010 project or Réalisation.** No client names, logos or readable plates in frame; no identifiable worker without a signed release; no restricted infrastructure without written site authorisation (transformer stations are sensitive). Every published image requires its licence, model release, site authorisation or client permission to be recorded as a **Preuve documentaire** in the back-office media workflow before it can publish. The images currently on `hay2010.ma` are Porto demo stock — not licensed for HAY2010 and never usable here.
- **Hero:** one static, verified, true-colour photograph — 16:9 desktop and a 4:5 mobile crop — with a navy gradient overlay on the copy side to hold AA contrast. The hero is single and static: no carousel, no image zoom, no entrance animation ([#156](https://github.com/mustaphaelou/hay2010website/issues/156), amended brand direction). The hero photograph is published only once the **Administrateur** has uploaded it and cleared its rights.
- **Hero fallback (launch state):** a **clean navy typographic hero** — a flat `#0F203F` field with one soft radial toward `--color-navy-deep` at the lower edge, the same Poppins 400 headline in white, and no glow blobs or badge-blue atmosphere. No photograph, no generated scene, no stock, no monochrome stand-in. This is the fallback until the Administrateur uploads a verified hero photograph, not a permanent alternative; it is retired when that photograph goes live.
- **Alt text:** French, descriptive, no “image de…” prefixes; mention the place or operation only when verified against the Registre des faits.

### 2.6 Iconography

- 24 px grid, 1.4 px stroke, round caps and joins, `currentColor`. Four custom service icons (lamp, network, transformer, panel) plus eight utility glyphs (arrow, mail, pin, menu, close, chevron, external, phone-strike).
- Line icons only; no filled family, no icon font. Inline SVG so they inherit colour and stroke. Stroke uses navy or badge blue; orange is reserved for the single accent, not a decorative icon colour.
- The four service icons are brand assets and must be drawn once, exported as a set, and reused on home, `/domaines-activite` and the footer.

### 2.7 Motion

- Hero: single and static — no carousel, no image zoom, no entrance animation ([#156](https://github.com/mustaphaelou/hay2010website/issues/156), amended brand direction). No loop, no parallax, no scroll-jacking.
- Interface: 200–300 ms colour/opacity transitions on links and buttons. No entrance animations on every section.
- `prefers-reduced-motion: reduce` disables transitions and any remaining motion; content is visible immediately.
- Motion is feedback on interaction, not a layer on top of the content.

### 2.8 Consistency across media

The tokens in §2.2–§2.5 are one system; they do not vary per medium. Per the Référentiel éditorial (§8), they carry to the website, the brochure, email signatures and LinkedIn. Any change is an ADR-level decision, not a local variation.

| Medium | Application |
|---|---|
| **Website** (Phase 1 → Phase 2 → Phase 3) | Navy / white / light grey surfaces, badge blue as harmonising tone, orange as sole accent, Poppins, airy spacing, hairlines instead of card shadows, true-colour photography or the navy typographic hero, across every **Rubrique** and **Page utilitaire**. |
| **Phase 2 PDF brochure** | An institutional brochure uses the same palette, type scale, badge and true-colour imagery. It appears automatically on **À propos**, **Contact** and in the footer once the Administrateur uploads it, and stays completely hidden when absent — never a broken link or an empty slot (Référentiel éditorial §2, §10). |
| **Email signatures** | Badge full-colour on white or white stencil on a navy block; name and role in neutral ink or white; copper `#9A5A15` for small contact labels on light backgrounds; no orange text on white, no turquoise, no shadows, no second accent. |
| **LinkedIn** | Badge as avatar; profile/cover art navy with true-colour site photography only when rights are cleared as a **Preuve documentaire**, otherwise the navy typographic treatment; posts reuse the same palette, type and imagery guardrails — stock is never presented as HAY2010 work. |

---

## 3. Asset checklist

### 3.1 What we have

| Asset | State | Source |
|---|---|---|
| Référentiel éditorial, root domain glossary, ADR-0002 | Canonical authority | [`docs/spec/referentiel-editorial.md`](../spec/referentiel-editorial.md), [`GLOSSARY.md`](../../GLOSSARY.md), [`docs/adr/0002-referentiel-editorial-and-admin-evidence-governance.md`](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md) |
| Legal identity, address, email, approved claims | Confirmed | [`docs/company/facts-register.md`](../company/facts-register.md) |
| Nine Rubriques, three Pages utilitaires, six Domaines d'activité | Confirmed | Référentiel éditorial §3–§5; [#2](https://github.com/mustaphaelou/hay2010website/issues/2) |
| **HAY2010 logo — source + vector v1** | 500 × 500 transparent WebP, artwork 448 × 335, exact colours sampled; SVG v1 full-colour, white and ink | Owner, 2026-11-08; [`assets/hay2010-logo-source.webp`](assets/hay2010-logo-source.webp); `public/brand/*.svg` |
| **Logo web exports** | SVGs + trimmed full-colour raster fallback in `public/brand/` | Derived from the source; see `public/brand/README.md` |
| Domain `hay2010.ma` | Owned; DNS delegation broken | [#15](https://github.com/mustaphaelou/hay2010website/issues/15) |
| Next.js 16 repo, Tailwind 4, shadcn base-maia, Hugeicons | In place | current repo |
| Poppins licence | OFL, free to self-host | Google Fonts |
| Brand direction and institutional navy tokens | This document, under the Référentiel éditorial | #50, ADR-0002 |
| Prototype screenshots (A/B/C) | Historical reference only — Direction A screenshots do not show the current palette | [`docs/brand/assets/`](assets/) |

### 3.2 What we need

| Asset | Have | Need | Who provides | Gate |
|---|---|---|---|---|
| **Logo — vector master** | Vector v1 traced from the 500 px raster: full-colour, white, ink; **approved by the owner 2026-11-08** | Designer review/cleanup, print master | Brand designer/illustrator; build exports | Ownership confirmation still open |
| **Logo — variants** | Full-colour, white and ink SVGs | Favicon crop, Apple/app icons, social avatar, monochrome print | Designer; build exports | Approval before publication |
| **Logo — header/footer exports** | SVGs + 468 × 355 WebP fallback | Test at 44/52/56 px; raster only where SVG is not accepted | Build | Use SVG; do not upscale the raster |
| **Photography — hero** | Nothing | 1 verified true-colour night/dusk wide (≥2400 px) + 4:5 mobile crop + 16:9 OG crop | Commissioned photographer; Administrateur uploads | Licence + site authorisation + navy-overlay contrast test; navy typographic hero until cleared |
| **Photography — sections** | Nothing | 4–6 true-colour frames: intro, one per **Domaine d'activité**, plus renewable and fleet/**Moyen** details | Photographer / owner archive | Licence; releases for any person |
| **Photography — réalisations** | Nothing | 0–5 approved site photos; optional | Owner, with client permission | Written client permission; fallback `Références sur demande` |
| **Photography — careers** | Nothing | 0–2 team/site frames; optional | Photographer | Model releases |
| **Service icons** | Nothing | 4 custom line icons, 24 px | Design/build | — |
| **Utility icons** | Hugeicons installed | 8 glyphs, matched stroke | Build | Verify licence; prefer inline SVG |
| **Favicon / app icon** | Default Next.js icon | 16/32/48/180/512, tested with the badge crop | Build + designer | Vector source; no mush at 16 px |
| **Open Graph image** | Nothing | 1200×630 template, navy typographic or cleared true-colour photo | Build | Photo licence if used |
| **Page copy** | Approved facts + sample prototype copy | Final French copy for all launch pages | Build; Administrateur approves | Must follow the Registre des faits; no unlocked Élément conditionné |
| **ONEE agrément / Qualification** | Evidence on the ONEE list; certificate pending | Certificate scan and exact scope/dates | Owner; Administrateur files as Preuve documentaire | Publish only after the certificate is filed |
| **Image-rights register** | Nothing | Licence, model releases, site authorizations, client permissions | Administrateur + legal review | Before any photo is published |
| **Phone / recruitment email / social** | None | Omit; add only if confirmed | Owner | Éléments conditionnés until verified |
| **DNS / hosting** | Domain; broken delegation | Fix delegation; deploy target | [#7](https://github.com/mustaphaelou/hay2010website/issues/7), [#15](https://github.com/mustaphaelou/hay2010website/issues/15) | Launch |

### 3.3 Who does what

- **Administrateur:** files Preuves documentaires and confirms Éléments conditionnés in the back-office; uploads and clears photography (hero first); publishes validated content; maintains Qualifications, authorizations and media rights; supplies the ONEE certificate; approves final copy against the Registre des faits. None of this requires a code deployment (ADR-0002).
- **Owner (legal title-holder):** confirms ownership of the badge artwork; decides whether `.Sarl` stays in the web badge.
- **Brand designer/illustrator:** vector redraw review of the supplied badge, one-colour stencil, favicon reduction, social avatar; no redesign unless separately briefed.
- **Design/build:** page templates and navy tokens; logo exports and integration; photo brief and art direction; accessibility and contrast checks.
- **Photographer:** true-colour shoot, honest grading, deliver RAW + web crops, licence and releases.
- **Legal review:** release and licence wording; image rights under loi 09-08; site authorisation for infrastructure. Not legal advice — route through [#10](https://github.com/mustaphaelou/hay2010website/issues/10).
- **Hosting:** image optimisation and CDN per [#7](https://github.com/mustaphaelou/hay2010website/issues/7).

---

## 4. Placeholder-only — never publish as-is

| Item | Why | Replace with |
|---|---|---|
| The 500 px source raster used above 52 px | It is the reference, not the master; compressed | The SVG master; raster only as a fallback at ≤52 px |
| The traced curves used for print without review | Faithful at web sizes, not print-approved | Designer review/cleanup before print or large format |
| The navy typographic hero | The approved launch fallback, not final imagery | A verified true-colour hero photograph uploaded and cleared by the Administrateur |
| The gradient “photo” block in the specimen | A drawn placeholder, not a photograph | A real, cleared photograph or no image |
| Prototype copy (hero subline, section text) | Sample copy, not reviewed against the Registre des faits | Approved French copy |
| “Un portefeuille à documenter” block | Internal placeholder | `Références sur demande.` or approved **Réalisations** |
| Every image currently on `hay2010.ma` | Porto Construction demo assets; rights not established for HAY2010 | New photography or nothing |
| The Porto `ct-logo*.png` | Third-party demo logo | The supplied HAY2010 badge |
| **Any stock photo presented as a HAY2010 project** | Misrepresents a **Réalisation**; no Preuve documentaire | Owned/commissioned, cleared documentary photography |
| Direction A monochrome screenshots | Show the retired ink/paper palette and desaturated imagery | The navy tokens and true-colour direction in this document |

Staging may show a placeholder with a visible “visuel provisoire” tag. Production may not.

---

## 5. Photography production brief

**Goal:** 8–10 usable **true-colour** frames that prove HAY2010 builds and maintains real infrastructure, without naming clients or showing identifiable people without consent.

**Format:** two visits — one at night/dusk (hero and night-lighting atmosphere), one in daylight (details, renewable equipment and fleet assets). 2–3 authorised sites in Rabat / Rabat-Salé-Kénitra. PPE and escort required.

| # | Frame | Notes |
|---|---|---|
| 1 | Hero — wide night/dusk street with working public lighting | 16:9 and 4:5 crops; leave dark navy-space for the headline; no logos, no readable plates |
| 2 | Hero alternate — low angle on a mast/luminaire against sky | Tests the mark/light story on mobile |
| 3 | Intro — hands on a luminaire, mast base or cable joint | Release if a face is identifiable; prefer hands/back |
| 4 | Éclairage public — a lit row of poles at night | The most important service image; keep true colour |
| 5 | Réseaux HTA/BT — open trench with ducts/cable, or jointing | Shows the underground network; clean the frame |
| 6 | Postes de transformation — exterior or interior, authorised | Sensitive site: written authorisation first |
| 7 | CFO/CFA — panel room, breakers, labelling | No client name on labels |
| 8 | Renewable equipment — solar panels, inverters, renewable installation | Real HAY2010 scope only, per the Domaine d'activité Énergies renouvelables |
| 9 | Fleet / Moyen — company vehicle, lifting or earthmoving machinery | Owned or genuinely mobilised by HAY2010; no stock yard |
| 10 | Team — 2–3 workers in PPE, wide, doing something | Model releases; no staged handshakes; optional second frame for careers |

**Deliverables:** 2400 px long edge, sRGB JPEG (q90) + RAW/DNG; three crops per selected frame (16:9, 4:3, 4:5); contact sheet; French captions and alt text; a signed licence. Deliver in natural colour — no monochrome or heavy desaturation export.

**Licence and permissions:**

- Perpetual, worldwide, non-exclusive licence for website, social, OG, brochure, email and LinkedIn use; right to crop and retouch; no resale.
- A model release for every identifiable person (loi 09-08 image rights).
- Written site authorisation from the site owner/client; never photograph client logos, names or plates.
- Do not enter or photograph restricted installations without written authorisation.
- Record every licence, release and authorisation as a **Preuve documentaire** in the back-office image-rights register (Section 3.2) before publishing. No stock image may be filed as evidence of a HAY2010 project.

---

## 6. Sequence and launch gates

1. **Now:** owner sends the badge source file (AI/SVG/EPS/PDF) if it exists and confirms ownership; approve the vector redraw and the `.Sarl` decision; lock the navy tokens and their AA contrast.
2. **Week 1:** review and approve the traced vector; produce favicon/app icons; request photo quotes and site authorisations (lead time is the risk).
3. **Week 1–2:** build the navy tokens and components; start [#13](https://github.com/mustaphaelou/hay2010website/issues/13) with the **navy typographic hero fallback**.
4. **Week 2–3:** shoot in natural colour (night + daylight); selects and honest grading; test the navy text overlay on desktop and mobile.
5. **Week 3–4:** integrate images; write final copy against the Registre des faits; accessibility, contrast and performance QA.
6. **Launch:** only when the gates below pass and [#15](https://github.com/mustaphaelou/hay2010website/issues/15) has fixed the DNS.

**Launch gates**

- [ ] Navy palette tokens implemented with verified WCAG AA contrast; turquoise and every second accent hue absent.
- [ ] Badge unchanged in writing; vector master and variants delivered; no Porto asset remains in the repo or the site.
- [ ] Favicon tested at 16 px; no unreadable badge.
- [ ] Hero: navy typographic fallback approved, **or** a true-colour hero photograph uploaded and cleared by the Administrateur and tested with the headline.
- [ ] Every published photo is true-colour documentary; no 60–80 % desaturation filter, no stock presented as a HAY2010 project.
- [ ] Every published photo has a Preuve documentaire (licence); every identifiable person has a release; every site has an authorisation.
- [ ] No client name or logo without written permission; **Réalisations** fallback is in place.
- [ ] ONEE agrément appears only after its **Qualification** certificate is filed as a Preuve documentaire.
- [ ] No placeholder copy, stock photo, demo logo or “visuel provisoire” in production.
- [ ] Contrast, alt text and reduced-motion checks pass.
- [ ] Forms remain email-only until the Administrateur enters the CNDP F-211 receipt in the back-office (Référentiel éditorial §7.7).

---

## 7. Handoffs

All downstream implementation specifications derive from the Référentiel éditorial and ADR-0002; they inherit these tokens and the glossary vocabulary.

| Ticket | What it receives |
|---|---|
| [#13](https://github.com/mustaphaelou/hay2010website/issues/13) homepage prototype | Navy tokens, harmonising badge blue, 52 px badge in the header, section rhythm, navy typographic hero fallback, pill/button rules |
| [#5](https://github.com/mustaphaelou/hay2010website/issues/5) content model | Asset fields: image, alt, caption, credit, rights status, focal point, Élément conditionné gate; logo source/derivatives; palette tokens |
| [#6](https://github.com/mustaphaelou/hay2010website/issues/6) réalisations | True-colour photography only with cleared rights; stock never presented as a Réalisation; otherwise `Références sur demande` |
| [#10](https://github.com/mustaphaelou/hay2010website/issues/10) legal | Image rights and release wording; badge ownership; photo credits not required on page |
| [#11](https://github.com/mustaphaelou/hay2010website/issues/11) SEO | OG template (navy typographic or cleared true-colour photo), favicon, alt text; do not add `logo` to JSON-LD until ownership is confirmed |
| [#7](https://github.com/mustaphaelou/hay2010website/issues/7) hosting | Image sizes, formats, CDN/cache policy |
| [#15](https://github.com/mustaphaelou/hay2010website/issues/15) DNS | Canonical URL; keep MX records |

---

## 8. Administrateur and owner actions

1. **Owner — confirm badge ownership in writing** — that SOCIETE HAY 2010 owns the artwork, or holds a broad licence from the designer. A higher-resolution original is optional; the traced SVG v1 is the working master.
2. **Owner — vector v1 — approved 2026-11-08.** Keep `2010.Sarl` in the web badge for v1; revisit only if it proves illegible at 44–52 px on real screens.
3. **Owner — orange accent `#E97425` — approved 2026-11-08.** It is now the sole accent of the institutional palette; the earlier amber `#F2A33C` is retired and turquoise is excluded.
4. **Administrateur — nominate the sites and approve the photo brief/budget**, obtain authorisations (lead time is the risk), then **upload the verified hero photograph** and clear its rights. Until then, ship the navy typographic hero.
5. **Administrateur — file the ONEE certificate** as the Preuve documentaire for the agrément **Qualification** before it publishes.
6. **Administrateur — confirm the contact position**: email only; phone, hours, social profiles and recruitment mailbox remain Éléments conditionnés until verified.
7. **Administrateur — approve the final French copy** against the Registre des faits.
8. **Administrateur — file every image right** as a Preuve documentaire in the back-office media workflow before any photograph is published; never file stock as evidence of HAY2010 work.

---

## 9. Prototype provenance

- All three directions remain on branch `prototype/brand-direction`, `app/prototype/brand` (`?variant=a|b|c`), with screenshots in [`docs/brand/assets/`](assets/). These are historical: the Direction A screenshots show the retired ink/paper palette and the 60–80 % desaturated treatment, and are reference only for layout, spacing and type scale — not for colour or photography.
- The winning direction was A; B and C remain on the branch as rejected alternatives and as evidence of the comparison. The palette and imagery rules in §2.2 and §2.5 supersede Direction A's colour and image treatment under the Référentiel éditorial and ADR-0002.
- The prototype was first built with a proposed “two poles/cable/light” mark. After the owner supplied the real badge, the prototype header/footer/specimen were updated to the badge (52 px header, chip footer, one-colour specimen). The proposed mark is withdrawn.
- The supplied source is `docs/brand/assets/hay2010-logo-source.webp`; the vector v1 (full-colour, white, ink) was traced from it with VTracer on 2026-11-08. Web exports are in `public/brand/`, documented in `public/brand/README.md`.
- The prototype is throwaway: no tests, no persistence, no production copy. `main` keeps the decision, the source logo, the exports and the screenshots — not the prototype route.

---

## 10. Amendment log

| Date | Change | Reason |
|---|---|---|
| 2026-11-08 | Direction A chosen; proposed logo mark specified | Ticket #4 |
| 2026-11-08 | Supplied HAY2010 badge replaces the proposed mark; accent changes from amber `#F2A33C` to logo orange `#E97425`; logo production (vector/variants/ownership) added to the asset plan | Owner supplied the existing logo after the decision |
| 2026-11-08 | Vector v1 traced from the supplied raster (full-colour, white, ink); plan updated from “vector needed” to “review/approve the trace” | Owner has only the 500 px image; no source vector exists |
| 2026-11-08 | Owner approved vector v1, the orange accent `#E97425` and keeping `2010.Sarl`; ownership confirmation remains open | Sign-off after review |
| 2026-11-28 | Palette pivoted to institutional navy / white / light grey harmonised with the badge blue; badge orange sole accent with accessible copper, turquoise excluded; 60–80 % desaturation retired in favour of natural true-colour documentary photography including night lighting, renewable equipment and fleet assets; navy typographic hero fallback until the Administrateur uploads a verified photograph; cross-medium tokens for website, Phase 2 brochure, email signatures and LinkedIn; glossary vocabulary and ADR-0002 / Référentiel éditorial citations added | Ticket #50, under the Référentiel éditorial and ADR-0002 |
| 2026-12-14 | ADR-0007 trame: type scale moves to 64 px / weight 400, the header returns to the solid edge-to-edge 76 px bar with a scroll hairline, and the Button API closes at four variants, two sizes and the colour tones of §2.4 | Tickets #135, #136, #142 under ADR-0007 |
| 2026-12-19 | **ADR-0009 supersedes ADR-0007's visual system:** white/grey/near-black + electric blue, Inter, 48–64 px weight-500 display, 1060 px container, 56 px header without permanent CTA, 4 px rectangular controls, compact footer, centred section headers, product-style domain and Réalisation tiles, dark closing CTA, original illustrative vector art | Owner handoff: "make this website like Tesla design in everything" |
| 2026-12-23 | **ADR-0012 amends ADR-0009's card system:** image-led `FeatureCard` inside native-scroll `CardCarousel` with `--radius-card: 1rem`, 16:9 desktop / swipeable portrait mobile, overlaid title + short line + solid primary and light secondary actions, 2.5% artwork hover, arrows + dots on desktop, dots + swipe on mobile; proof band paper; old Tile/DomainTiles/InfoCardGroup retired | Owner approved sample and asked to apply it to the rest of the project |
