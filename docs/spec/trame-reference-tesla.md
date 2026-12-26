# The Tesla-reference trame — tokens, page grammar, gates

**Status:** **superseded by [the Tesla-like trame](tesla-like-trame.md) and [ADR-0009](../adr/0009-tesla-like-redesign.md) (2026-12-19)**; retained as history, not to be implemented. It was accepted 2026-12-14, amended by spec #156, and was the implementation record for the superseded ADR-0007. The file-by-file execution order of the earlier pass is the [redesign build plan](tesla-redesign-plan.md).
**Authority:** the palette, photography and "Poppins" stay owned by [Référentiel éditorial §8](referentiel-editorial.md); the numbers below amend [brand direction](../brand/brand-direction.md) §2.3 (type) and §2.4 (layout and components: header geometry and button API), each in the pull request that makes the claim true. [ADR-0007](../adr/0007-tesla-reference-trame.md) amends [ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md)'s identity clauses for the web trame only; it does not supersede ADR-0002.
**Non-goal:** copying Tesla. No Universal Sans, no `#3e6ae1`, no mega-menu, no one-product funnel, no 14 px body, no image-led composition before a photograph is cleared.

---

## 1. Type scale

Five tokens change — the four text tokens in the table below and the hero measure in §4; everything else on the scale is deliberately untouched. Ends are the values at 390 px and 1440 px, and every `clamp` keeps its bounds in `rem` and its preferred value as `rem + vw` so a reader's font size still scales. The before column is the current shared token layer (`app/(frontend)/globals.css` L104–146), and each expression resolves to its stated end at both widths.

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

The fifth changed token is the hero measure. `--spacing-hero` goes from `clamp(35rem, 28.85rem + 25.24vw, 45rem)` — 35 → 45 rem (560 → 720 px) at 390 → 1440 px — to `max(35rem, 90svh)` below 768 px and `max(35rem, 85svh)` from 768 px: the 35 rem floor survives and the ceiling is the viewport height (§4, amended by #156).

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
| Kept | `container-type: inline-size`, `@container (min-width: 64rem)` nav/trigger switch, `@container (min-width: 40rem)` CTA label, `<dialog>` drawer, `<noscript>` fallback, `prefers-contrast` path, focus ring; `prefers-reduced-transparency` has nothing left to do once the surface is solid and is deleted with the glass |
| Deleted | `docs/build/glass-header.md` and its screenshots are superseded in the header PR |

---

## 3. Buttons

The API is `variant: primary | secondary | ghost | link` × `tone: default | inverse | on-accent | hero` × `size: md | sm` — four variants and two sizes, and no other value exists. `tone` is the colour context, not another variant: `default` on paper, `inverse` on the ink and navy bands, `on-accent` on an orange band, and `hero` for the Accueil hero's lifted primary pill (semibold navy label, wide shadow and its former 48 px geometry). The former `icon` size is the `square` treatment on `size="md"` (44 px square, zero inline padding) for the header's two controls; `destructive` and `lg` are deleted. Pills stay fully rounded; states are hover fill, `:active` scale 0.97 under `motion-safe`, focus 2 px ring at 2 px offset. `data-variant`, `data-tone` and `data-size` expose the chosen values to the HTTP suite and the browser audit. The sweep from the former twelve variants and six sizes to this API is recorded in the pull request body. The pre-#136 header's `glass` / `glass-inverse` tones are deleted with the glass capsule (§2, #136).

---

## 4. Page grammar

Every template opens with **one header band**: eyebrow, one claim, one proof line, optionally one call to action — then bands. Claims cap at two lines at 1440 px and three at 390 px. Section padding keeps `--spacing-section` (`64 → 112 px`). A hairline appears only where a band changes surface; no band gets a shadow or a card wrapper around its content.

**Bloc vocabulary (#156).** A Bloc is a renderer-level composition of existing content kinds, not a CMS block kind. The nine Blocs are `hero`, `section_header_group` (the shared `SectionBand` primitive), `basic_section`, `text_with_media`, `info_card_group`, `tab_switch`, `specs`, `gallery` and `tile_grid`. The band surface (`components/site/band.tsx`), the numbered row list and the closing call-to-action are shared supporting primitives, not extra Blocs. `basic_section` and `text_with_media` are the shared compositions in `components/site/basic-section.tsx` and `components/site/text-with-media.tsx`. No new content-block kind is introduced.

The hero becomes `min-block-size: max(35rem, 90svh)` below 768 px and `max(35rem, 85svh)` from 768 px, expressed through `--spacing-hero` so components keep reading one token. This supersedes #142's 100svh. The hero is single and static: no carousel, no image zoom, no entrance animation.

| Route | Template | Composition after |
|---|---|---|
| `/` | `components/home/home-page.tsx` | One renderer, two content-driven orders. **A (zero completed Réalisation):** hero → client logos (conditional) → intro → domaines rows → one ink proof band (repères specs + engagements info cards) → « Références sur demande » fallback → « Chantiers en cours » band when an ongoing record is published (#162) → contact CTA. **B (first completed Réalisation):** hero → client logos → réalisations tile grid → « Chantiers en cours » band when any → intro → domaines rows → proof band → contact CTA. Same fixed band count; logo and Chantiers en cours bands are conditional and omitted when empty |
| `/` (portfolio) | — | **Retired** — `PORTFOLIO_HOMEPAGE`, `lib/site/homepage-variant.ts` and `components/home/portfolio-home-page.tsx` are deleted (#157); there is one homepage renderer |
| `/a-propos` | `app/(frontend)/a-propos/sections.tsx` | Header band + chapters through the shared `text_with_media` / `basic_section` compositions (ink/paper alternation kept) + cleared proof `specs` list + contact CTA |
| `/carrieres` | `components/careers/careers-page.tsx` | Header band + shared `basic_section` chapters; openings as the numbered `RowList`; application band per the F-113 gate |
| `/contact` | `components/site/contact-page.tsx` | Header band → email-first mailto + copy fallback → guidance and next steps → `SpecList` of the cleared contact details (Siège social, Base, Courriel) → CNDP notice untouched |
| `/domaines-activite` | `components/domaines/domaine-index.tsx` | One paper band: header band (h1 claim + proof line) → numbered full-width rows — the shared `RowList`, no card grid, no icons, no invented action |
| `/domaines-activite/[slug]` | `components/domaines/domaine-page.tsx` | Header band → presentation → prestations → methods (shared `SpecList`) → « Réalisations dans ce domaine » tile grid (at most three, only published completed matches; omitted without one) → orange CTA band (#159) |
| `/realisations` | `components/realisations/project-index.tsx` | Header band → « Chantiers en cours » band above the completed grid when an ongoing record is published (#162) → completed `tile_grid` with `tab_switch` at two completed Domaines (or the approved fallback) → closing CTA (#158) |
| `/realisations/[slug]` | `components/realisations/project-fiche.tsx` | Breadcrumb → header band + meta `specs` → cleared cover → Contexte / Solution / Résultats as `text_with_media` → `gallery` → completed-only related fiches → closing CTA (#158). An `en-cours` fiche adds `Statut` → « En cours » and omits the Résultats body (#162) |
| `/mentions-legales`, `/politique-de-confidentialite` | `components/site/legal-document.tsx` | Header band + numbered 62 ch prose; focusable table region; no tiles |
| not-found | `components/site/not-found-content.tsx` | Header band + `RowList` of published rubriques; no illustration |

**Homepage order is content-driven (#156/#162):** with zero published completed Réalisation (state A) hero → client logos when present → intro → domaines rows → one ink proof band (repères as specs + engagements as an info-card group) → « Références sur demande » fallback → « Chantiers en cours » band when an ongoing record is published → contact CTA. From the first published completed Réalisation (state B) hero → client logos → réalisations tile grid → « Chantiers en cours » band when any → intro → domaines rows → proof band → contact CTA. The logo band and the Chantiers en cours band are the only conditional additions; the fixed band count is the same in both orders. The band shows ongoing records newest first, at most two, and an ongoing record alone never flips state A to the projects-first order. Both orders and the band are asserted from the served page in `tests/http/homepage.test.ts` (state A: `p1`; state B: `p1-portfolio`; ongoing states: `p1-chantiers-en-cours`, `p1-chantiers-mixte`).

**Domaine d'activité detail (#156/#159):** the related Réalisations band is content-computed, not a new content-block kind: the route reads the published domain and filters the seam's published case studies by `domains` (`selectRelatedCaseStudies`), at most three in seam order. A Domaine with no matching published completed Réalisation omits the band entirely — never an empty grid. The same scenario switch is asserted from the served page in `tests/http/domaines.test.ts`: `p1` has no published Réalisation (band absent), `p1-portfolio` has one per P1 Domaine (band present).

---

## 5. Réalisations

Governed by [the strategy](../content/realisations-strategy.md) re-baselined under #49 — this ADR only changes its composition:

- **0 published:** « Références sur demande. » with the references CTA. No empty grid, no placeholder tile.
- **1+ published:** typographic cards and fiches; the card carries domaine, maître d'ouvrage (Mode permitting) and year.
- **Images** appear only when the media right is cleared; the tile is a text card until then.
- **Filter tabs** appear at two Domaines with published Réalisations, never before.
- **Index (#158/#162):** one renderer, in the code-owned order header band →
  « Chantiers en cours » band only when an ongoing record is published → completed
  `tile_grid` (3-up ≥1024, 2-up ≥640, 1-up below, hairline gaps, whole-tile link
  named by the title) → closing CTA. The `tab_switch` is real `?domaine=` links
  with `aria-current`, an ink underline, 44 px targets and a full-width stacked
  list below 640 px; it exists only at two Domaines with published completed
  Réalisations and filters the completed grid only. With zero published
  completed records the approved « Références sur demande. » fallback replaces
  the grid; no empty grid or placeholder tile. The ongoing band shows every
  ongoing record, newest first, unfiltered by `?domaine=`.
- **Fiche (#158/#162):** breadcrumb → header band → meta `specs` (maître
  d'ouvrage, lieu, année — `Année de démarrage` for ongoing — statut when
  ongoing, domaines) → cleared cover → the body sections as `text_with_media`
  → `gallery` (2-up ≥768, 1-up below, captions and credits, no lightbox;
  omitted when empty) → related published completed fiches → closing CTA. An
  image renders only through the media-rights seam; an uncleared cover never
  reaches the server HTML. An `en-cours` fiche shows « En cours » as a word
  (`Statut` → « En cours ») and never renders the Résultats body, even when the
  record carries result text; no percentage, progress bar, unverified date,
  unauthorised client name, result or testimonial is shown. No new route:
  `/realisations/en-cours` stays 404.
- **Chantier en cours (#156/#162):** an `en-cours` record is not a Réalisation.
  It requires its engagement evidence (bon de commande, ordre de service or
  contrat — never a PV de réception); optional `expectedCompletion` is a year
  only, refused without that evidence or on a `livre` record, and never printed
  publicly. The public seam record carries `status?: "completed" | "ongoing"`
  (absent = completed); selection helpers keep it out of completed tiles,
  related fiches, filter tabs and the state switch.

---

## 6. Gates

Every PR in the sequence: `npm run typecheck` and `npm run lint` green; `npm test` green; axe 0 violations; CLS below 0.1; no horizontal overflow at 390, 1280 and 1440; measured on every template the PR touches.

The identity contract test (`tests/http/identity-contract.test.ts`) asserts, from the served stylesheet: header `position: sticky` with a solid surface background and **no** `backdrop-filter`; header height `4.75rem`; display ceiling `4rem` at weight 400; no display-level tracking below −0.01em; and the hero measure `max(35rem, 90svh)` below 768 px / `max(35rem, 85svh)` from 768 px. Any existing assertion that contradicts a decision here is rewritten to the new contract **and cites the ADR clause**; none is deleted to make a page pass.

Doc updates ride with their code: §2.3 with the token PR, §2.4 with the header and button PR, `docs/build/header-css-audit.md` with the header PR.

---

## 7. Out of scope

Photography commissioning and rights; content rewriting; the English Phase 2 layer; the Payload admin; Tesla's mega-menu, palette, typeface or motion timings. The visual Trame adds no CMS schema change: `projectStatus` and `expectedCompletion` (#156/#162) are the one approved content-model change, landed as their own later change.
