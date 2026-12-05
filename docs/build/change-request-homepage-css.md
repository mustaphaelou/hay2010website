# Change request — homepage CSS and component pass

This register records every change of the 2026-11-28 homepage pass, in two
classes: **repairs**, which restore a rule the approved documents already state
or fix a defect, and **decisions**, which change a value or a treatment those
documents name. Only the decisions need an acknowledgement; the repairs are
listed so the register is complete.

Companion report: [`docs/build/homepage-css-audit.md`](./homepage-css-audit.md)
— the findings, the evidence and the measurements.

Authority: `docs/brand/brand-direction.md` §2.3 (type), §2.4 (layout and
components), §2.5 (imagery), §2.6 (icons), §2.7 (motion);
`docs/homepage/README.md` §3.1–§3.2 (the approved variant A decisions);
the CDC trame through `docs/spec/`.

Status: **applied on the working tree, uncommitted**, against `main` @ `bd98040`.
`npm test` (six scenarios), `npm run typecheck` and `npm run lint` pass on this
tree; no test was changed by this pass.

**This pass adds no row to the retired CDC deviation register.** The CDC's structure is
untouched: the seven sections keep their order, their headings, their copy and
their gates, no route is added or removed, and the palette, the facts register,
the legal copy and the SEO metadata are unchanged. What this pass changes is
technique, plus a handful of numeric values *inside* the ranges §2.3/§2.4 give.
CR-101 is the one row that could be read as touching a documented value rather
than a technique — if the structeur reads §2.3's clamp as the literal value,
CR-101 belongs in the deviation register instead of here.

---

## 1. Repairs — applied, no sign-off needed

| ID | Clause at stake, or defect | Evidence | Fix in this tree |
|---|---|---|---|
| CR-001 | §2.4 "Focus: 2 px visible ring, 2 px offset" (`brand-direction.md:115`) | The ring was `2px solid var(--color-ink)`; on `#111217` it is the background. Focused nav on paper showed a ring; the hero secondary link, the domain rows and the footer links had no ring in the screenshot. `axe-core` cannot see it. | Ring drawn in `currentColor`, with a variant colour where the surface is painted (`outline-primary` on the ink pill, `outline-card` on the paper pill). `Button` no longer emits `outline-none`, which sets `outline-style: none`. On paper the ring now follows the text colour — ink for a heading or a CTA, the body grey for a nav link — which keeps it at or above 5.8:1 against the page. |
| CR-002 | Long CMS copy must not widen the page | A 43-character unbreakable domain title took `document.scrollWidth` from 375 to **812** at a 390 px viewport | `overflow-wrap: break-word` on `:root` and `min-inline-size: 0` on every box. Same injection now measures 375, no overflowing element. |
| CR-003 | The hero veil must sit over the photograph (§2.5) | On the `p1-hero-image` scenario the photo painted over the veil: a replaced `<img>` paints after the backgrounds of blocks that follow it, so a static grid item stays underneath | `position: relative` on the veil and the copy, which puts them in the positioned phase above the replaced content, in DOM order |
| CR-004 | Hover states belong to hover-capable pointers | `hover:` compiled to `@media (hover: hover)` only, so a tap could leave a hover state stuck — on the page's own links and inside every shadcn primitive | `@custom-variant hover` compiles the variant to `(hover: hover) and (pointer: fine)` |
| CR-005 | §2.7 reduced motion disables the hero animations (`brand-direction.md:139–141`) | The stylesheet also forced every animation *and transition* to `0.01 ms` through `*`, which is not what the clause asks and strips colour transitions that are not motion | Hero motion stays opt-in under `no-preference`, with an explicit `animation: none` under `reduce`; the global override is gone. The suite's `homepage.test.ts` assertion still passes. |
| CR-006 | §2.3 "Body text never below 15 px" (`brand-direction.md:108`) | Domain summaries and the engagements body were 14 px | `text-copy` (15–17 px between 390 and 1440). The rows and columns grow by a line-height; see the page-height note under CR-103. |
| CR-007 | The repères band must not show a hole | Six facts in `lg:grid-cols-4` produced a 4 + 2 row at 1440 | 2 / 3 columns: two clean rows at every width |
| CR-008 | Space between siblings belongs to the parent | `space-y-5` on the intro, `mt-*`/`pt-*`/`border-t`/`top-0` throughout | Flex column with `gap`, and the block-axis logical properties (`mbs-`, `pbs-`, `border-bs`, `inset-bs-0`). Tailwind 4.3.4 emits them; verified in the built CSS. |
| CR-009 | The drawer must not shift the page when it opens | The lock was a script writing `body.style.overflow`, with no scrollbar gutter | `html:has(dialog:modal) { overflow: hidden }` + `scrollbar-gutter: stable`; the effect and its cleanup are deleted. Measured: main column 885 px before and while open, Escape closes and returns focus. |
| CR-010 | The shipped stylesheet must carry only rules the markup uses | Tailwind's content detection scanned the Markdown docs, so prose compiled to classes — including an invalid `transition-property: …` from a `transition-[…]` written in a code comment | `@source not "../../docs"` and `@source not "../../.scratch"`; the comment reworded. 1.1 kB of dead rules and both bogus declarations leave the build; every real utility, the ring and the hover query remain. |
| CR-011 | `npm run format` must run | `prettier-plugin-tailwindcss` pointed at `app/globals.css`, which no longer exists → `ENOENT` on every file | `.prettierrc` → `app/(frontend)/globals.css`; the changed files were formatted with the plugin's class sorting |

---

## 2. Decisions — applied, acknowledgement wanted

The measured column compares what ships with the value the approved document
states, at the four widths this pass used (390, 768, 1024, 1440).

| ID | Clause at stake | What ships | Measured effect | Basis and recommendation |
|---|---|---|---|---|
| CR-101 | §2.3 type table, e.g. Display/hero `clamp(42px, 6.4vw, 92px)` (`brand-direction.md:97–104`) | Eight `--text-*` tokens; each interpolates **linearly between the two ends of its §2.3 row** (390 → 1440), bounds in `rem`, preferred value `rem + vw` | Display: 42 / **60** / **72.2** / 92 px (row: 42 / 49.2 / 65.5 / 92). Title: 30 / **38.6** / **44.5** / 54 (row: 30 / 30.7 / 41 / 54). Title-sm, lead, copy, heading behave the same way — the ends match, the middle is larger | The recorded formulas bound in `px` and place the whole preferred value in bare `vw`: a `vw` does not follow the reader's font-size setting and *shrinks in CSS pixels as the page is zoomed* (WCAG 1.4.4). Linear interpolation keeps both approved ends. It also fixes a real artefact: the recorded display formula holds 42 px until 656 px wide. **Recommend keep.** Restoring the literal curve is one `clamp()` per token if the owner reads §2.3 as a curve rather than as two ends. |
| CR-102 | §2.4 "page margins 20 px mobile / 40 px desktop" (`brand-direction.md:112`) | `--spacing-gutter` ramps 20 → 40 px between 390 and 1024 | 20 / **31.9** / 40 / 40 px. The build used 40 px from 768 | One fluid value instead of `px-5 md:px-10`. The desktop end is unchanged from `lg`; the tablet margin is 8 px narrower than before. **Recommend keep**, or move the knee to 768 if the tablet margin must stay 40 (`clamp(1.25rem, 5.3vw, 2.5rem)` reaches 40 at 755 px). |
| CR-103 | §2.4 "Section rhythm 80–112 px" (`brand-direction.md:113`) | `--spacing-section` ramps 64 → 112 px, and each section uses it once | 64 / **80** / **92.2** / **112** px. The build used 64 / 96 / 96 / 96 | Every value is inside the clause. Sections gain 16 px at 1440 and lose 16 px at 768; with CR-006 the document is 3,756 → 4,025 px at 1440 (+7 %) and 4,876 → 4,977 px at 390 (+2 %). **Recommend keep.** |
| CR-104 | §2.4 buttons (`brand-direction.md:115`), `README.md:85` (the three button shapes) and `README.md:78` ("the white pill must carry ink text") | The shadcn `Button` carries the brand's shapes: ink pill, paper pill (`inverse` — the "white pill" with an ink label, used on the ink hero), 1 px outline pill, underlined link, and the same link on ink (`link-inverse`). 44 px minimum height, `rounded-full`, labels may wrap, press scale 0.97 inside `motion-safe` over a 200 ms transition | Pills render identically at 44 px (`rounded-4xl` was already clamped to half the height); a wrapped label grows the pill instead of widening the page | New: the **press scale**, which §2.7 does not describe — the button loses the browser tap highlight, so it needs a press response of its own. **Recommend keep**; drop the scale if §2.7 is meant to be exhaustive. |
| CR-105 | §2.4 header (`brand-direction.md:116`); no clause fixes the row's size | Labels 14 px (was 13), 32 px tall targets, a 1 px rule under the current item, copper current item in the drawer | `aria-current` alone only moved the label from `#5E6067` to `#111217` at 13 px | The attribute is not a sighted cue (WCAG 2.4.7) and 20 px targets sat below the 24 px floor of WCAG 2.5.8, legal only through the spacing exception. **Recommend keep.** |
| CR-106 | §2.5 "Dark gradient overlay on the copy side to hold contrast" (`brand-direction.md:127`) | One layer of two `color-mix(in oklch, …)` gradients (vertical 100 → 72 → 0 %, horizontal 94 / 86 / 74 / 32 %), instead of a flat 45 % ink wash stacked under a second gradient | Under a bright photograph the copy side is darker than before and the far right keeps more light; the headline is legible across its full 1,026 px | The two stacked washes compounded unpredictably over an image (45 % flat behind a gradient whose middle was already translucent). Tuned against a synthetic frame: the licensed photograph is not available (`p1-hero-image` is a fixture URL that does not ship). **Recommend keep and re-tune when the frame exists.** |
| CR-107 | No clause; typography technique | `text-wrap: balance` on the five display headings only; `pretty` inherited everywhere else | At 390 px the h1 now breaks "Éclairage public / et électrification / à Rabat" (was "… à / Rabat"). At 1440 px the break is unchanged. | Balancing globally broke "e-mail" across lines on `/contact` ("Ce que votre e-" / "mail doit contenir"), so the reset keeps `pretty` and display headings opt in. **Recommend keep.** |
| CR-108 | §2.6 iconography — 24 px grid, 1.4 px stroke (`brand-direction.md:133`) | Domain-row arrows and the drawer trigger/close are Hugeicons at `strokeWidth 1.4` instead of text arrows (`→`) and inline SVGs. A domain row is one link whose overlay covers the row, so its accessible name is the domain name, not the name plus the summary | The `→` glyph is replaced by a drawn arrow; the row's focus ring moves from the title to the row | The text arrow carried a font-dependent shape and no stroke width; the row previously read "01 Éclairage public Les travaux…" as the link name. **Recommend keep.** |

## 3. Explicitly not in this change request

- **The CDC trame.** Section order, section headings, the code-owned labels, the
  published-copy gates and the JSON-LD are untouched. No route, no sitemap entry,
  no fixture corpus, no content-source interface changed.
- **The palette.** The seven brand values stay hex; every derived colour (hero
  veil, drawer backdrop) uses `color-mix(in oklch, …)`. Light theme only, no
  `dark:` class is ever set.
- **The component library choice.** `Button` and `Separator` are the shadcn
  elements added; `Sheet`, `Card`, `Badge` and the registry's blocks were
  considered and rejected — reasons in the audit, §2. No new UI dependency.
- **The acceptance suite.** No test changed. One existing assertion
  (`/outline:\s*2px/` in `tests/http/shell.test.ts`) is why the ring is exactly
  2 px rather than the `max(2px, 0.08em)` form good-css prefers.
- **The other pages.** `/contact`, `/a-propos`, `/realisations`,
  `/domaines-activite` inherit the reset, the ring, the hover query and the
  tokens; they keep their own type sizes and rhythm for now.

## 4. Open questions to settle

1. **CR-101 — curve or ends?** Keeping the linear interpolation changes tablet
   sizes by up to +11 px; restoring the recorded `clamp()` is one line per token
   but puts a bare `vw` back into every heading and shrinks type under zoom.
2. **CR-102 — where does the gutter knee sit?** 768 px (the build's old
   breakpoint) or 1024 px (the delivered ramp)?
3. **CR-106 — re-tune the veil** once a licensed frame exists; the stops were
   set against a synthetic dusk gradient.
4. **`text-box: trim-both cap alphabetic`** on pill labels (Chrome 133 /
   Safari 18.2) would make the pill's optical padding exact, but it needs a
   `span` around every icon-bearing label: it waits on CR-104's anatomy.
5. **Do the other pages adopt the tokens** in this ticket or a follow-up? They
   share the reset and the ring today, which is what makes the site consistent
   until they do.

## 5. Verification of the applied tree

Files touched (the blast radius of the pass):

| File | Role |
|---|---|
| `app/(frontend)/globals.css` | tokens, reset, focus ring, hover variant, drawer lock, hero motion and veil |
| `components/ui/button.tsx` | the brand's button, on the shadcn primitive |
| `components/ui/separator.tsx` | new — shadcn element for the intro rule |
| `components/home/home-hero.tsx`, `home-sections.tsx` | the seven sections recomposed on the tokens |
| `components/site/site-header.tsx`, `site-navigation.tsx`, `site-footer.tsx` | the shared chrome |
| `.prettierrc` | the Tailwind stylesheet path |
| `docs/build/homepage-css-audit.md` | new — the audit behind this register |

| Check | Result |
|---|---|
| `npm run typecheck`, `npm run lint` | pass |
| `npm test` — six fixture scenarios, each from a clean `next build` | all six pass (`p1`, `p2`, `p3`, `p1-recrutement`, `p1-hero-image`: 201 passed / 1 skipped; `p1-gates-closed`: 189 / 13) |
| `axe-core` at 1440 and 390, WCAG 2.0/2.1/2.2 A + AA + best-practice | 0 violations, before and after |
| Unbreakable CMS title at 390 | no overflow (was `scrollWidth` 812) |
| Focus ring, seven interactive sites | visible on paper, ink and orange |
| Drawer | opens, focus moves in, page width unchanged, Escape closes and returns focus |
| Reduced motion | hero `animation-name: none`, arrow translate 0 px, transitions intact |
| Built stylesheet | no plain `(hover: hover)`, no `transition-property: all`, no `0.01ms`, no declaration extracted from prose |

## 6. Exit criterion

A row leaves this register by (a) shipping as it stands, with the owner's
acknowledgement recorded beside it, (b) being changed per an open question and
re-verified, or (c) being declined with the reason recorded in a ticket or an
ADR. Rows are appended as decisions settle; the CDC register takes a row only if
CR-101 is read as a divergence.

## 7. How to re-check the evidence

```bash
# the clause the decisions are measured against
sed -n '97,104p;108p;112,116p;127p;133p;139,141p' docs/brand/brand-direction.md

# what the tree actually declares
grep -n "outline: 2px solid currentColor" "app/(frontend)/globals.css"
grep -n "@custom-variant hover" -A6 "app/(frontend)/globals.css"
grep -n "\-\-text-display\|--spacing-gutter\|--spacing-section\|@source not" "app/(frontend)/globals.css"

# the tokens at the four widths (format: name 390 768 1024 1440)
node -e 'const t=[["display",2.625,1.4643,4.7619,5.75],["title",1.875,1.3179,2.2857,3.375],["title-sm",1.75,1.3321,1.7143,2.875],["lead",1.25,0.9714,1.1429,2],["copy",0.9375,0.8911,0.1905,1.0625],["heading",1.125,1.0786,0.1905,1.25]];for(const [n,a,b,c,d] of t)console.log(n,[390,768,1024,1440].map(w=>Math.min(Math.max(a*16,b*16+c/100*w),d*16).toFixed(1)).join(" "))'

# the gate
rm -rf .next && TEST_HTTP_PORT=3120 npm test
```
