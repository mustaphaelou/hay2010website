# Navbar — the glass capsule

Status: **superseded 2026-12-14** — historical design record of the glass pass
(applied 2026-12-12, `e946589`). Ticket #136 / ADR-0007 / trame §2 returned the
solid edge-to-edge 76 px bar; do not implement anything on this page. The
current record is [`header-css-audit.md`](./header-css-audit.md); the contract
is `tests/http/header.test.ts`.

Scope: `components/site/site-navigation.tsx` and `.site-header-glass` /
`.site-header-scrim` in `app/(frontend)/globals.css`. The solid white bar with
its 1 px bottom rule is gone; the bar is now one floating capsule, inset
`--header-inset` from the viewport edge, with the page running underneath it.

## The material

One pane, built from five layers, each with a job:

| Layer | Value | Why |
| --- | --- | --- |
| Tint | `color-mix(in oklch, surface 58%, transparent)`, 78 % once scrolled | The pane has to be read through, but never so thin that ink labels lose their ground |
| Light | white gradient 0.42 → 0.12 | Reads as a top-lit slab rather than a flat fill |
| Refraction | `backdrop-filter: blur(20px) saturate(180%)` | Content behind is blurred *and* its colour lifted, the way thick glass behaves |
| Rim | masked 1 px gradient ring (`::before`) | A bright top edge that fades through the flanks and catches again at the bottom — the edge of a material, not a border |
| Sheen | one soft radial in the upper start corner (`::after`, `z-index: -1`) | Light comes from one side, so the pane is not evenly flat |

Two tints, one material: white glass on paper routes, a navy tint over the
Accueil hero (`[data-header-variant="hero-overlay"]`), where the badge switches
to the white stencil.

The selected rubrique is the **one opaque control inside the glass** — a white
"lens" (`--shadow-lens`), never a second translucent layer stacked on the first.

## State

`useScrolled()` adds `data-scrolled` to the header after 4 px of scroll: the
pane thickens from 58 % to 78 % and its shadow deepens over 240 ms. One passive
listener, one `requestAnimationFrame` at a time, one attribute; every value
lives in CSS. The overlay header on the Accueil scrolls away with its hero and
never tracks.

`.site-header-scrim` covers the outer inset with a **masked backdrop blur** — no
colour. A paper-tinted scrim turns into a white band the moment a navy section
scrolls under it; a blur has nothing to clash with. The filter only exists once
the page has moved.

## Preferences

| Query | Behaviour |
| --- | --- |
| `prefers-reduced-transparency: reduce` | Opaque surface (navy over the hero), gradient and blur removed |
| `prefers-contrast: more` | Opaque surface, no blur, a defined rim |
| `@supports not (backdrop-filter)` | 94 % tint so labels keep their contrast without a blur |
| `prefers-reduced-motion: reduce` | Unchanged: nothing here moves. Only colour and shadow transition, and the press opacity/scale stay opt-in as before |

## Verification

- `npm test` (one production build, six fixture scenarios): exit 0. The launch
  scenario runs **394 passed / 1 skipped**; the gate, the seven header contract
  tests included, is unchanged and green in every scenario.
- axe-core over the header at 1440, at rest and over the ink band: **0
  violations**.
- Root `font-size: 32px` at 1024: nav hidden, trigger visible, header row
  1024 / 1024 (no overflow), bar 200 px tall.
- Reduced transparency and more contrast emulated through CDP: the fallbacks
  compute to an opaque surface with `backdrop-filter: none`.

Screenshots (1440 × 900 and 390 × 844, 2× device pixels, production build):
[`navbar-accueil-1440.png`](./glass-header/navbar-accueil-1440.png),
[`navbar-a-propos-1440.png`](./glass-header/navbar-a-propos-1440.png),
[`navbar-a-propos-scrolled-1440.png`](./glass-header/navbar-a-propos-scrolled-1440.png),
[`navbar-a-propos-390.png`](./glass-header/navbar-a-propos-390.png),
[`navbar-a-propos-scrolled-390.png`](./glass-header/navbar-a-propos-scrolled-390.png).

## Limits

- The material is verified in Chromium. Safari's `backdrop-filter` corner
  clipping is assumed, not measured.
- The mobile drawer stays an opaque full-screen sheet on purpose: a
  full-viewport blur is the one glass surface that can cost frames on a
  mid-range phone, and a full-screen menu does not need to show the page behind
  it.
