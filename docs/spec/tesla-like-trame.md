# The Tesla-like trame — tokens, shell, templates, gates

**Status:** accepted, 2026-12-19; the implementation record for [ADR-0009](../adr/0009-tesla-like-redesign.md), amended 2026-12-23 by [ADR-0012](../adr/0012-image-led-card-system.md) for the image-led card system. Supersedes [the old ADR-0007 trame](trame-reference-tesla.md) and the visual values of [the old build plan](tesla-redesign-plan.md).
**Authority:** ADR-0009 (as amended by ADR-0012) amends ADR-0002's identity clauses for the web trame only. Structure, vocabulary, evidence gates, the publication decision and the badge ownership rules remain in force. HAY2010 remains a French-first, proof-led B2B contractor site.
**Non-goal:** copying Tesla. No Universal Sans, no Tesla image, code, logo, copy or asset is used. No e-commerce funnel, mega-menu or autoplay is introduced; the only carousel is the approved HAY2010 card rail, which advances only on a visitor's command.

**Amended 2026-12-20.** After the owner asked to push the site further toward Tesla.com's design, UI, UX and components, every published Domaine d’activité detail page opens on a full-bleed product hero. It reuses the original `DomainVisual` scene on the ink field, the display-weight title and approved summary, the content-owned contact action and, only when a related Réalisations band will render, a secondary jump link to that band. The hero keeps the one-H1 band contract and the fixed band sequence. It adds no photograph and no claim.

**Amended 2026-12-23 by [ADR-0012](../adr/0012-image-led-card-system.md).** The owner approved the first image-led card sample after reviewing its desktop and mobile screenshots, then asked for it to be rolled out across the rest of the project. `FeatureCard` and the native-scroll `CardCarousel` replace every flat tile grid and text-only info card on the public site. Cards fill their rounded frame with artwork or a rights-cleared cover, carry the overlaid eyebrow/title/short line and paired actions, and move in one native horizontal rail with arrows and dots on desktop and swipe plus dots on mobile. `DomainCardCarousel`, `ProjectCardCarousel` and `EngagementCardCarousel` are the only card compositions. The old `Tile`, `TileGrid`, `ProjectTile`, `DomainTiles` and `InfoCardGroup` primitives and their CSS are retired. The proof band moves to `paper`; the closing Contact CTA remains the only ink band among the homepage bands.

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
| Image-led card corner | `--radius-card` | `0.5rem` (8 px) |
| Hero | `--spacing-hero` | `max(35rem, 90svh)` below 48 rem; `max(38rem, 80svh)` from 48 rem |

Light theme only. Hover uses a fine-pointer capability query. A 2 px focus outline at 2 px offset is global; `prefers-reduced-motion` disables motion while content stays visible. No content shadow; gradients exist only as media scrims and inside the declaration-only illustrations. Controls stay at 4 px corners; image-led cards use the slightly rounded 8 px `--radius-card`.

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

**Footer** — borderless white Tesla-style footer on `--color-surface` with zero borders or internal dividers, declared as an inline-size container (`@container`). Above the navigation sits a quiet 12 px fine-print identity strip (44 px badge, registered address, cleared experience line, un-underlined public mailbox `contact@hay2010.ma`). Below it, a semantic `<nav aria-label="Pied de page">` wraps a `<ul>` starting with the legal copyright line (plain text) followed by all published navigation + utilities at 12 px weight 500, switching at `@container (min-width: 37.5rem)` (600 px) from a centered vertical column on phones to one centered horizontal row on desktop. Every interactive link keeps a 44 px minimum touch target with `row-gap: 0` on `<nav>`, no fixed bottom sticky bar, no extra internal link, no phone/social/newsletter and no gated address.

## 4. Components and templates

**Button.** `variant: primary | secondary | ghost | link` × `tone: default | inverse | on-accent | hero` × `size: md 44 px | sm 36 px`, plus `square`. 4 px corners, 4 px radius tokens, no hero shadow. Primary is `--color-electric` with white text and `--color-electric-hover` hover; secondary is flat white with a solid 2 px ink border and ink inversion on light bands, or a high-contrast white field on inverse/dark media. Filled/outline actions carry no trailing vector arrow (a leading utility icon such as the Contact copy control may stay); text links and rows carry the trailing vector arrow. Small link/CTA text on light surfaces uses `--color-electric-deep` for AA contrast on `--color-paper`. `data-variant`, `data-tone`, `data-size`, `data-square` remain observable. Focus 2 px / 2 px, press 0.97 under motion-safe, 150 ms named transitions.

**Input.** Filled control (`surface: paper | white`, default `paper`) exposing `data-slot="input"` and `data-surface`. Minimum height 44 px (`min-h-11`), 4 px `--radius-control` corners, `1rem` (16 px) mobile font size stepping down to `0.875rem` (14 px) at `sm:` (`40rem`) to avoid iOS Safari auto-zoom on focus. On white canvases, `surface="paper"` uses a `--color-paper` fill with a transparent rest border and `--color-line-strong` hover hairline (under fine-pointer hover); on grey `paper` bands, `surface="white"` uses a `--color-surface` fill with a `--color-input` rest border and `--color-subtle` hover hairline. Both variants draw a solid `--color-ink` focus border alongside the global 2 px / 2 px `:focus-visible` outline in `--color-electric`, keep disabled controls on `--color-paper` at 60 % opacity, and switch `aria-invalid` fields to `--color-destructive`.

**SectionBand.** Sentence-case label, centred claim, centred proof, at most one action. `align` defaults to `center`. Claim uses `line-clamp-3 md:line-clamp-2` and a 22ch-informed measure; claims stay short.

**Band tones.** `surface` (white), `paper` (`#f4f4f4`), `ink` (`#171a20` with white text). No orange band. The proof band uses paper; closing CTAs use ink and their primary buttons use the electric/inverse treatment.

**Content primitives.** `FeatureCard` and `CardCarousel` are the one card pair. `FeatureCard`: full-bleed artwork or cleared cover beneath top/bottom/lower-left legibility scrims, quiet eyebrow, title, one short supporting line, and one or two real links (solid electric primary and light white secondary, both 44 px targets, side-by-side on desktop and phones with automatic stacking under enlarged text); `--radius-card` (8 px), no border, shadow, lift or competing overlay link; a ~16:9 minimum height from 64 rem (`clamp(32rem, 40cqi, 36.25rem)`, growing whenever enlarged copy needs it), portrait swipe card with a clean next-card peek below; artwork eases 2.5% on a fine pointer, and only under `prefers-reduced-motion: no-preference`. `CardCarousel`: full-bleed native `overflow-x` center-snapped scroll rail, focusable keyboard track (`←` / `→` / `Home` / `End`), peeking adjacent cards on both desktop and phones, 44 px frosted rounded-square arrow controls shown from 48 rem (hidden when disabled at rail boundaries), 32 × 44 px dot targets around 10 px marks at every width, centered single-card rail with no controls, no autoplay, no transform-driven slides; smooth scroll and press transitions are motion-gated and reduced-motion gives instant navigation. `DomainCardCarousel`, `ProjectCardCarousel` and `EngagementCardCarousel` are its three composition wrappers. `SpecList`: sentence-case labels, hairline top rule. `RowList` (careers openings, 404, supporting rows): numerals `shrink-0 whitespace-nowrap` so 390 px never breaks `01` vertically. `TabSwitch`: grey 4 px segmented container, white active segment, full-width stacked on phones. The retired `InfoCardGroup`, `DomainTiles`, `Tile` and `TileGrid` primitives are deleted.

**Homepage.** Same content-driven orders and conditional bands as #156/#162 (state A / state B, ongoing Chantiers en cours), but: hero full-bleed visual with centred claim and paired actions (contact/quote first as electric primary, proof route as white secondary); logo strip; intro centred; Domaines card carousel (`DomainCardCarousel`); completed Réalisation card carousel in state B (`ProjectCardCarousel`); conditional Chantiers en cours card carousel; paper proof band with spec list and the three engagement cards (`EngagementCardCarousel`, each with its original decorative scene, Contact primary and Réalisations secondary); « Références sur demande » fallback; closing ink contact band. Hero is single and static.

**Other templates.** `/a-propos`: centred display header, ink/paper chapters, proof specs, near-black closing CTA; no cards. `/domaines-activite`: centred display header + `DomainCardCarousel` (same wrapper as Accueil). Domaine detail pages: full-bleed `DomaineHero` on the `ink` field with the original `DomainVisual` scene, centred display title, approved summary, the contact action from the page's own `contact-cta` block and a « Voir les réalisations » jump link only when the related band exists → presentation (surface) → prestations (paper) → methods → conditional related `ProjectCardCarousel` (up to three cards; omitted without a match) → conditioned claims → dark closing CTA. `/realisations`: centred display header, conditional ongoing `ProjectCardCarousel`, `TabSwitch` at two Domaines, completed `ProjectCardCarousel` or approved fallback, dark closing CTA; the server-side `?domaine=` filter remounts the rail so it starts at the first filtered card. Fiche: breadcrumb → header + meta specs → cleared cover → text_with_media body → gallery → related `ProjectCardCarousel` → closing CTA. `/contact`, `/carrieres`, legal and 404 keep their required content and gates, restyled with the new tokens and centred section bands; they gain no cards.

## 5. Imagery

No cleared HAY2010 photograph exists. The imagery path is **original illustrative vector art authored for this site**:

- `HomeHeroVisual` — a dusk avenue of public-lighting masts, horizon glow, skyline and network pylons. Decorative, `aria-hidden`, no animation, no network request. Shown only when no cleared hero photograph is supplied by the seam.
- `DomainVisual` — one stylised motif per Domaine (lighting, electrical panel, lattice network, solar field, equipment stack; neutral grid for an unknown slug). Used as the full-bleed visual on `DomainCardCarousel` and `ProjectCardCarousel` fallbacks, and as the hero stage of the Domaine detail page behind an ink readability gradient.
- `EngagementVisual` (inside `EngagementCardCarousel`) — original inspection, lockout/prevention and milestone scenes for the three Accueil engagement cards. Decorative, `aria-hidden`, no network request and no client evidence.
- The cleared-photo content path is unchanged: a rights-cleared hero `<Image>` still replaces the hero illustration; a cleared cover fills a `ProjectCardCarousel` card and replaces the Domaine-art fallback. No stock, generated photo, client logo, or copied Tesla image is used. The illustrations are never captioned as photographs or as proof of real work.

## 6. Gates

Every change in this direction must pass `npm run typecheck`, `npm run lint`, `npm test` and the required browser gate `npm run test:browser` (ADR-0013: Chromium 161 + WebKit 27.2, 200 % text, worst-case contrast, Linux visual baselines). From the served stylesheet/markup: the palette and Inter tokens match ADR-0009; header sticky `var(--color-surface)` with no backdrop-filter, `--header-height: 3.5rem`, 44 px badge, no header CTA, scroll hairline; display ceiling 64 px at weight 500, tracking −0.01em; hero measure `max(35rem, 90svh)` below 48 rem and `max(38rem, 80svh)` from 48 rem; `--radius` / `--radius-control` 4 px and `--radius-card` 0.5rem; no legacy `--color-navy`, `--color-orange`, `--color-copper` tokens; no Poppins. Every public card surface uses `FeatureCard` inside `CardCarousel`: full-bleed visual, scrim, overlaid title and line, one or two real actions, no retired `tile`/`domain-tile`/`info-card` DOM or CSS, native scroll-snap with arrows hidden below 48 rem, 44 px targets, focusable keyboard track and no autoplay; an empty or single card renders without empty controls, and an absent related band never renders a carousel. A Domaine detail page opens on a `data-slot="domain-hero-stage"` reading `--spacing-hero`, with one decorative `domain-hero-visual` SVG and no `<img>`, and its hero action carries the content-owned `/contact` link plus `#domaine-realisations` only when that band exists. Rendered checks at 390, 1280 and 1440 px: no horizontal overflow, axe 0 WCAG A/AA violations, one H1, keyboard skip/drawer/Escape/focus-return paths, reduced-motion instant content, CLS < 0.1. Repo success does not update the live `hay2010.ma` host.
