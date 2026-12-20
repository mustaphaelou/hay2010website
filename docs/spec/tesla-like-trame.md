# The Tesla-like trame — tokens, shell, templates, gates

**Status:** accepted, 2026-12-19; the implementation record for [ADR-0009](../adr/0009-tesla-like-redesign.md). Supersedes [the old ADR-0007 trame](trame-reference-tesla.md) and the visual values of [the old build plan](tesla-redesign-plan.md).
**Authority:** ADR-0009 amends ADR-0002's identity clauses for the web trame only. Structure, vocabulary, evidence gates, the publication decision and the badge ownership rules remain in force. HAY2010 remains a French-first, proof-led B2B contractor site.
**Non-goal:** copying Tesla. No Universal Sans, no Tesla image, code, logo, copy or asset is used. No e-commerce funnel, mega-menu, carousel or autoplay is introduced.

**Amended 2026-12-20.** After the owner asked to push the site further toward Tesla.com's design, UI, UX and components, every published Domaine d’activité detail page opens on a full-bleed product hero. It reuses the original `DomainVisual` scene on the ink field, the display-weight title and approved summary, the content-owned contact action and, only when a related Réalisations band will render, a secondary jump link to that band. The hero keeps the one-H1 band contract and the fixed band sequence. It adds no photograph and no claim.

## 1. Tokens

| Role | Token | Value |
|---|---|---|
| Ink / headline | `--color-ink` | `#171a20` |
| Body | `--color-body` | `#393c41` |
| Subtle / secondary | `--color-subtle` | `#5c5e62` |
| Page surface | `--color-surface` | `#ffffff` |
| Quiet panel / card | `--color-paper` | `#f4f4f4` |
| Hairline | `--color-line` / `--color-line-strong` | `#e2e3e3` / `#d0d1d2` |
| Electric accent | `--color-electric` | `#3e6ae1` (white text 4.82:1) |
| Electric hover / deep | `--color-electric-hover` / `--color-electric-deep` | `#3457b1` / `#2e4994` |
| Content container | `--container-page` | `66.25rem` (1060 px) |
| Fluid gutter | `--spacing-gutter` | `clamp(1.25rem, 0.6rem + 2.6vw, 2.25rem)` (20 → 36 px) |
| Section rhythm | `--spacing-section` | `clamp(3rem, 2.2rem + 2.5vw, 5rem)` (48 → 80 px) |
| Header | `--header-height` | `3.5rem` (56 px) |
| Corner | `--radius-control` / `--radius` | `0.25rem` (4 px) |
| Hero | `--spacing-hero` | `max(35rem, 90svh)` below 48 rem; `max(38rem, 80svh)` from 48 rem |

Light theme only. Hover uses a fine-pointer capability query. A 2 px focus outline at 2 px offset is global; `prefers-reduced-motion` disables motion while content stays visible. No content shadow; gradients exist only as media scrims and inside the declaration-only illustrations.

## 2. Type

**Inter**, SIL OFL, self-hosted via `next/font/google`, weights 400 / 500 / 600, `display: swap`. It replaces Poppins and stands in for the *tone* of Tesla's proprietary Universal Sans; it is never described as that face.

| Role | Token | Size (390 → 1440 px) | Leading | Weight | Tracking |
|---|---|---|---|---|---|
| Display / hero | `--text-display` | `clamp(3rem, 2.2rem + 2.9vw, 4rem)` (48 → 64) | 1.05 | 500 | −0.01em |
| H2 / title | `--text-title` | `clamp(1.75rem, 1.35rem + 1.4vw, 3rem)` (28 → 48) | 1.12 | 500 | −0.01em |
| H3 / title-sm | `--text-title-sm` | `clamp(1.5rem, 1.3rem + 0.8vw, 2.25rem)` (24 → 36) | 1.15 | 500 | −0.01em |
| Lead | `--text-lead` | `clamp(1.125rem, 1.05rem + 0.3vw, 1.25rem)` (18 → 20) | 1.4 | 400 | 0 |
| Body | `--text-copy` | `clamp(0.9375rem, 0.9rem + 0.2vw, 1rem)` (15 → 16) | 1.5 | 400 | 0 |
| Card title | `--text-heading` | `clamp(1.125rem, 1.08rem + 0.19vw, 1.25rem)` (18 → 20) | 1.3 | 500 | 0 |
| Label / eyebrow | `--text-label` | 14 px | 1.3 | 500 | 0; sentence case |
| Meta / caption | `--text-meta` | 12 px | 1.5 | 400 | 0 |

Body never drops below 15 px. Labels are never the sole carrier of meaning. The hero H1 is never line-clamped (a long French query phrase must stay visible); section claims keep the line clamp (three lines below 48 rem, two from 48 rem).

## 3. Shell

**Header** — 56 px sticky, edge-to-edge solid white; 44 px supplied badge at the start; flat published rubriques centred at a `@container (min-width: 64rem)` switch; desktop utility mail icon; drawer trigger below 64 rem. No permanent CTA, no glass, no shadow. One 1 px `--color-line` hairline appears after scroll via `[data-scrolled]`; `prefers-contrast: more` keeps an ink edge. The active rubrique is a `--color-paper` rectangle with ink text.

**Drawer** — native `<dialog>`, full-screen white panel, 44 px controls, sentence-case two-line-safe links, published utilities and cleared mailto, close on Escape/button, focus returns to trigger, CSS scroll lock, safe-area padding, 240 ms enter / 160 ms exit under `no-preference` with the 35 ms link stagger, no-JS fallback at `@container (width < 64rem)`.

**Footer** — compact white meta-row: 44 px badge, registered address, public mailbox (one mailto), one wrapping row of all published navigation + utilities, legal line, cleared base/experience line. No extra internal link, no phone/social/newsletter, no gated address.

## 4. Components and templates

**Button.** `variant: primary | secondary | ghost | link` × `tone: default | inverse | on-accent | hero` × `size: md 44 px | sm 36 px`, plus `square`. 4 px corners, 4 px radius tokens, no hero shadow. Primary is `--color-electric` with white text and `--color-electric-hover` hover; secondary is flat white with a hairline rim and ink inversion on light bands, or a high-contrast white field on inverse/dark media. Filled/outline actions carry no trailing vector arrow (a leading utility icon such as the Contact copy control may stay); links/rows/tiles carry the trailing vector arrow. Small link/CTA text on light surfaces uses `--color-electric-deep` for AA contrast on `--color-paper`. `data-variant`, `data-tone`, `data-size`, `data-square` remain observable. Focus 2 px / 2 px, press 0.97 under motion-safe, 150 ms named transitions.

**SectionBand.** Sentence-case label, centred claim, centred proof, at most one action. `align` defaults to `center`. Claim uses `line-clamp-3 md:line-clamp-2` and a 22ch-informed measure; claims stay short.

**Band tones.** `surface` (white), `paper` (`#f4f4f4`), `ink` (`#171a20` with white text). No orange band. Closing CTAs and the proof band use ink; primary buttons on them use the electric/inverse treatment.

**Content primitives.** `InfoCardGroup`: filled 4 px cards, 24 px padding, 24 px gap; dark tone uses a quiet translucent surface. `SpecList`: sentence-case labels, hairline top rule. `RowList` (careers openings, 404, supporting rows): numerals `shrink-0 whitespace-nowrap` so 390 px never breaks `01` vertically. `TabSwitch`: grey 4 px segmented container, white active segment, full-width stacked on phones. `DomainTiles`: shared by the homepage and `/domaines-activite`; 4:3 original vector scene on ink, title, summary (not clipped so published copy stays readable), electric « Découvrir », one whole-tile link. `Tile`/`TileGrid`: flat `--color-paper` 4 px cards, 24 px grid gap (1 / 2 / 3 columns), 3:2 media, whole-tile link, dark typographic fallback with original grid art when no cleared cover; no border, shadow or lift, arrow-only fine-pointer nudge.

**Homepage.** Same content-driven orders and conditional bands as #156/#162 (state A / state B, ongoing Chantiers en cours), but: hero full-bleed visual with centred claim and paired actions (contact/quote first as electric primary, proof route as white secondary); logo strip; intro centred; Domaines tile catalogue; one near-black proof band with spec list and filled info cards; « Références sur demande » fallback; closing near-black contact band. Hero is single and static.

**Other templates.** `/a-propos`: centred display header, ink/paper chapters, proof specs, near-black closing CTA. `/domaines-activite`: centred display header + `DomainTiles`. Domaine detail pages: full-bleed `DomaineHero` on the `ink` field with the original `DomainVisual` scene, centred display title, approved summary, the contact action from the page's own `contact-cta` block and a « Voir les réalisations » jump link only when the related band exists → presentation (surface) → prestations (paper) → methods → conditional related tiles → conditioned claims → dark closing CTA. `/realisations`: centred display header, conditional ongoing band, segmented `TabSwitch` at two Domaines, tile grid or approved fallback, dark closing CTA. Fiche: breadcrumb → header + meta specs → cleared cover → text_with_media body → gallery → related tiles → closing CTA. `/contact`, `/carrieres`, legal and 404 keep their required content and gates, restyled with the new tokens and centred section bands.

## 5. Imagery

No cleared HAY2010 photograph exists. The imagery path is **original illustrative vector art authored for this site**:

- `HomeHeroVisual` — a dusk avenue of public-lighting masts, horizon glow, skyline and network pylons. Decorative, `aria-hidden`, no animation, no network request. Shown only when no cleared hero photograph is supplied by the seam.
- `DomainVisual` — one stylised motif per Domaine (lighting, electrical panel, lattice network, solar field, equipment stack; neutral grid for an unknown slug). Used inside `DomainTiles` and as the full-bleed hero stage of its detail page, behind an ink readability gradient.
- The cleared-photo content path is unchanged: a rights-cleared hero `<Image>` still replaces the illustration; a cleared cover replaces the project tile fallback. No stock, generated photo, client logo, or copied Tesla image is used. The illustrations are never captioned as photographs or as proof of real work.

## 6. Gates

Every change in this direction must pass `npm run typecheck`, `npm run lint` and `npm test`. From the served stylesheet/markup: the palette and Inter tokens match ADR-0009; header sticky `var(--color-surface)` with no backdrop-filter, `--header-height: 3.5rem`, 44 px badge, no header CTA, scroll hairline; display ceiling 64 px at weight 500, tracking −0.01em; hero measure `max(35rem, 90svh)` below 48 rem and `max(38rem, 80svh)` from 48 rem; `--radius` / `--radius-control` 4 px; no legacy `--color-navy`, `--color-orange`, `--color-copper` tokens; no Poppins. A Domaine detail page opens on a `data-slot="domain-hero-stage"` reading `--spacing-hero`, with one decorative `domain-hero-visual` SVG and no `<img>`, and its hero action carries the content-owned `/contact` link plus `#domaine-realisations` only when that band exists. Rendered checks at 390, 1280 and 1440 px: no horizontal overflow, axe 0 WCAG A/AA violations, one H1, keyboard skip/drawer/Escape/focus-return paths, reduced-motion instant content, CLS < 0.1. Repo success does not update the live `hay2010.ma` host.
