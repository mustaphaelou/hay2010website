# The Tesla-reference trame — tokens, page grammar, gates

**Status:** proposed, 2026-12-13 — the implementation record for [ADR-0007](../adr/0007-tesla-reference-trame.md). Nothing here is committed until the ADR is accepted. The file-by-file execution order is the [redesign build plan](tesla-redesign-plan.md).
**Authority:** the palette, photography and "Poppins" stay owned by [Référentiel éditorial §8](referentiel-editorial.md); the numbers below amend [brand direction](../brand/brand-direction.md) §2.3 (type), §2.5 (header) and §2.6 (buttons), each in the pull request that makes the claim true.
**Non-goal:** copying Tesla. No Universal Sans, no `#3e6ae1`, no mega-menu, no one-product funnel, no 14 px body, no image-led composition before a photograph is cleared.

---

## 1. Type scale

Five tokens change; everything else on the scale is deliberately untouched. Ends are the values at 390 px and 1440 px, and every `clamp` keeps its bounds in `rem` and its preferred value as `rem + vw` so a reader's font size still scales.

| Token | Before | After | Ends 390 → 1440 |
|---|---|---|---|
| `--text-display` | `clamp(2.625rem, 1.4643rem + 4.7619vw, 5.75rem)`, 0.94, 300, −0.035em | `clamp(2.5rem, 1.9429rem + 2.2857vw, 4rem)`, **1.02, 400, −0.01em** | 40 → 64 px |
| `--text-title` | `clamp(1.875rem, 1.3179rem + 2.2857vw, 3.375rem)`, 1.02, 300, −0.03em | `clamp(1.875rem, 1.55rem + 1.3333vw, 2.75rem)`, **1.06, 400, −0.015em** | 30 → 44 px |
| `--text-title-sm` | `clamp(1.75rem, 1.3321rem + 1.7143vw, 2.875rem)`, 1.05, 300, −0.03em | `clamp(1.75rem, 1.5643rem + 0.7619vw, 2.25rem)`, **1.08, 400, −0.015em** | 28 → 36 px |
| `--text-lead` | `clamp(1.25rem, 0.9714rem + 1.1429vw, 2rem)`, 1.3, 300, −0.02em | `clamp(1.25rem, 1.1571rem + 0.381vw, 1.5rem)`, **1.4, 400, −0.01em** | 20 → 24 px |
| `--text-copy` | `clamp(0.9375rem, 0.8911rem + 0.1905vw, 1.0625rem)`, 1.6 | unchanged | 15 → 17 px |
| `--text-heading` | `clamp(1.125rem, 1.0786rem + 0.1905vw, 1.25rem)`, 1.2, 500, −0.01em | unchanged | 18 → 20 px |
| `--text-label` | `0.65625rem`, 1.2, 600, 0.2em | unchanged | 10.5 px |
| `--text-meta` | `0.65625rem`, 1.4, 500, 0.18em | unchanged | 10.5 px |

Why weight 400 and not Tesla's 500: Poppins is a geometric face with circular bowls; at 64 px its 500 reads friendly and round, which is the one register an institutional contractor cannot afford. Poppins 400 at 64 px sits optically where a narrow grotesque at 500 does, and it keeps the family the contract fixes.

The **eyebrow stays uppercase at 10.5 px / 0.2 em**. Tesla's eyebrow is 17/24 sentence case; changing ours would mean re-deciding the label token, which this ADR does not do. It is the most visible remaining difference and the first candidate for a later ticket.

---

## 2. Header

| Property | Decision |
|---|---|
| Height | `--header-height: 4.75rem` (76 px) — unchanged; the 52 px badge sets the floor |
| Placement | sticky, edge to edge; `--header-inset` (the capsule's 12 px) is deleted |
| Material | solid `--color-surface`; **no** `backdrop-filter`, no rim mask, no sheen, no shadow |
| Scroll state | one 1 px bottom hairline in `--color-line` appears on `[data-scrolled]` |
| Active Rubrique | `--color-paper` pill, navy text, no shadow — the glass "lens" and `--shadow-lens` are deleted |
| Kept | `container-type: inline-size`, `@container (min-width: 64rem)` nav/trigger switch, `@container (min-width: 40rem)` CTA label, `<dialog>` drawer, `<noscript>` fallback, `prefers-contrast`, `prefers-reduced-transparency` (now inert), focus ring |
| Deleted | `docs/build/glass-header.md` and its screenshots are superseded in the header PR |

---

## 3. Buttons

Four variants — primary, secondary, ghost, link — and two sizes, `md` 44 px and `sm` 36 px. Pills stay fully rounded; states are hover fill, `:active` scale 0.97 under `motion-safe`, focus 2 px ring at 2 px offset. The unused variants among the current twelve are deleted in the same PR, with a usage sweep recorded in the PR body.

---

## 4. Page grammar

Every template opens with **one header band**: eyebrow, one claim, one proof line, optionally one call to action — then bands. Claims cap at two lines at 1440 px and three at 390 px. Section padding keeps `--spacing-section` (`64 → 112 px`). A hairline appears only where a band changes surface; no band gets a shadow or a card wrapper around its content.

The hero becomes `min-block-size: max(35rem, 100svh)`, expressed through `--spacing-hero` so components keep reading one token.

| Route | Template | Composition after |
|---|---|---|
| `/` | `home-page.tsx` | Merged: hero (100 svh typographic) → client logos (conditional) → intro → domaines as full-width rows → repères as one proof band → réalisations → engagements → contact (full-bleed orange) |
| `/` (portfolio) | `portfolio-home-page.tsx` | **Retired** with `PORTFOLIO_HOMEPAGE` and `lib/site/homepage-variant.ts` |
| `/a-propos` | `a-propos/sections.tsx` | Header band + existing chapters; ink/paper alternation kept |
| `/carrieres` | `careers-page.tsx` | Header band + sections; openings stay a typographic list |
| `/contact` | `contact-page.tsx` | Header band + form; CNDP notice untouched |
| `/domaines-activite` | `domaine-index.tsx` | Header band + full-width rows |
| `/domaines-activite/[slug]` | `domaine-page.tsx` | Header band + sections + orange CTA band |
| `/realisations` | `realisations-page.tsx` | One renderer; progressive states (§5) |
| `/realisations/[slug]` | `project-fiche.tsx` | Breadcrumb → hero → récit → galerie (only when rights cleared) → CTA |
| `/mentions-legales`, `/politique-de-confidentialite` | `legal-document.tsx` | Header band + numbered prose; no tiles |
| not-found | `not-found-content.tsx` | Band + recovery links |

**Homepage order is content-driven:** with zero published Réalisations the order is hero → domaines → preuves → réalisations (« Références sur demande ») → engagements → contact; from the first published Fiche it becomes hero → réalisations → domaines → … Both orders are asserted, and the band count does not change.

---

## 5. Réalisations

Governed by [the strategy](../content/realisations-strategy.md) re-baselined under #49 — this ADR only changes its composition:

- **0 published:** « Références sur demande. » with the references CTA. No empty grid, no placeholder tile.
- **1+ published:** typographic cards and fiches; the card carries domaine, maître d'ouvrage (Mode permitting) and year.
- **Images** appear only when the media right is cleared; the tile is a text card until then.
- **Filter tabs** appear at two Domaines with published Réalisations, never before.

---

## 6. Gates

Every PR in the sequence: `npm test` green; axe 0 violations; CLS below 0.1; no horizontal overflow at 1280 and 1440; measured on every template the PR touches.

The identity contract test (`tests/http/identity-contract.test.ts`) asserts, from the served stylesheet: header `position: sticky` with a solid surface background and **no** `backdrop-filter`; header height `4.75rem`; display ceiling `4rem` at weight 400; no display-level tracking below −0.01em. Any existing assertion that contradicts a decision here is rewritten to the new contract **and cites the ADR clause**; none is deleted to make a page pass.

Doc updates ride with their code: §2.3 with the token PR, §2.5 and §2.6 with the header and button PR, `header-css-audit.md` with the header PR.

---

## 7. Out of scope

Photography commissioning and rights; content rewriting; CMS schema (frozen by #91); the English Phase 2 layer; the Payload admin; Tesla's mega-menu, palette, typeface or motion timings.
