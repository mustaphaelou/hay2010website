# Use a Buffer-style CMS-driven marquee for homepage client logos

Status: accepted (2026-12-28). Amends the static 8-mark `bg-paper` **Logo client** wrap introduced in [ADR-0009](0009-tesla-like-redesign.md) / #156. [ADR-0003](0003-operational-client-logos-without-cms-evidence-gate.md) and the fail-closed empty state stay unchanged.

The homepage previously capped `HomeClientLogos` at eight static marks on `bg-paper` with no heading and no motion. To match the owner's minimalist Buffer-style reference while keeping a single source of truth managed by the **Administrateur** in Payload CMS, we unified the strip inside `components/home/home-client-logos.tsx` using shadcn/ui primitives (`Separator` and `@magicui/marquee`):

- **Single CMS-driven band (`client-logos`).** No hardcoded client list or static wordmark fallback is rendered on the homepage; when zero active marks exist, the section is omitted completely so the hero runs straight into the next band.
- **Buffer-style header and surface.** On pure white (`bg-surface`, `#ffffff`) with a bottom hairline (`border-be border-line`), two shadcn `Separator` rules flank the sober, count-free caption *« La confiance des acteurs publics et privés »*.
- **Adaptive layout, no 8-mark cap.** One to three active logos render as a calm centred static row; four or more active logos render all active marks in an infinite horizontal shadcn `Marquee` (`repeat={2}`, surface edge fades, pause on fine-pointer hover/focus-within).
- **Opt-in motion and accessibility.** Tracks stay stationary unless `prefers-reduced-motion: no-preference`. Cloned tracks carry `aria-hidden="true"`. Under `prefers-reduced-motion: reduce`, clones and edge fades are hidden and the unique set centres and wraps.
- **Monochrome parity.** Marks stay standard `<img>` elements (`h-8 md:h-10`, `max-w-[140px]`, `object-contain`, `brightness-0`, `opacity-60` → `hover:opacity-100` on fine pointers, no inversion). `LogoPreview`, `app/(payload)/custom.scss`, and `LogoGuidelines` mirror `#ffffff` and `opacity: 0.6` 1:1.

**Considered options.** (a) Keep #156's static 8-mark wrap on `bg-paper` — rejected because the owner chose the Buffer-style scrolling monochrome strip on white with no 8-mark cap. (b) Keep a separate hardcoded static references section alongside `HomeClientLogos` — rejected because two stacked client bands duplicate CMS-managed assets and bypass `docs/company/facts-register.md`.

**Consequences.** `components/ui/marquee.tsx` returns as a shadcn `@magicui/marquee` primitive while the retired portfolio switch remains forbidden in `tests/architecture.test.ts`. `GLOSSARY.md` needs no edit because its **Logo client** definition already describes the operational homepage strip without implementation details.
