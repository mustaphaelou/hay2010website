import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

/**
 * The one button of the site (brand direction §2.4, trame §3): four variants —
 * `primary`, `secondary`, `ghost` and `link` — at two sizes, `md` (44 px) and
 * `sm` (36 px). Colour context is the `tone` prop, not a variant: `default`
 * (paper), `inverse` (ink and navy bands), `on-accent` (orange band), plus the
 * two context-specific treatments the current pages still need — `hero` (the
 * Accueil hero's lifted primary pill, with its semibold navy label, wide
 * shadow and former `lg` geometry) and the header's temporary `glass` /
 * `glass-inverse`. `square` is the 44 px square icon control the header's two
 * triggers use; it is a shape treatment, not a third size. The set is
 * shadcn's `Button` primitive retuned to the brand rather than a parallel
 * component, so every CTA on the site shares one focus ring, one press
 * response and one set of heights.
 *
 * Differences from the stock base-maia button, all deliberate:
 * - `rounded-full`: §2.4 says pills are the only fully rounded shape, and the
 *   stock `rounded-4xl` is not actually full at every height;
 * - no `outline-none`: the stock class sets `outline-style: none`, which erased
 *   the site-wide `:focus-visible` ring. The ring is drawn by `globals.css` in
 *   `currentColor`; a variant that paints its own surface picks a colour that
 *   contrasts with the page behind it;
 * - a named transition list instead of a blanket one, at the 150 ms press
 *   budget: colour, background, border, shadow, opacity and the press scale
 *   all use the brand `--ease-out` curve, so the ghost/link variants'
 *   `active:opacity-70` fades instead of snapping, and the trailing
 *   `data-icon="inline-end"` arrow gets its own 2 px nudge from `globals.css`,
 *   guarded by `prefers-reduced-motion`;
 * - two sizes only: `md` 44 px (the pointer target the drawer already assumed)
 *   and `sm` 36 px, with a label that may wrap instead of a `nowrap` that can
 *   push the page sideways when the CMS supplies a long one.
 *
 * `data-variant`, `data-tone` and `data-size` are rendered so a served page can
 * be tested and audited for the API value it chose without reading the class
 * list.
 */
const buttonVariants = cva(
  "group/button relative inline-flex max-w-full shrink-0 items-center justify-center gap-2 rounded-full border border-transparent bg-clip-padding text-sm font-medium transition-[color,background-color,border-color,box-shadow,opacity,scale] duration-150 ease-out select-none [-webkit-tap-highlight-color:transparent] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // Filled pill; the tone paints it and its hover field.
        primary: "motion-safe:active:scale-[0.97]",
        // 1 px outline pill; the tone sets the rim and its hover.
        secondary: "motion-safe:active:scale-[0.97]",
        // Transparent control whose tone decides the hover fill and tint.
        ghost: "",
        // Underlined text link with an arrow (§2.4).
        link: "underline underline-offset-4 active:opacity-70",
      },
      // The surface the control sits on. A tone never adds a variant; it only
      // supplies the colour context (and the two pre-#136 exceptions).
      tone: {
        default: "",
        inverse: "",
        "on-accent": "",
        hero: "",
        glass: "",
        "glass-inverse": "",
      },
      size: {
        md: "min-h-11 gap-2 px-6",
        sm: "min-h-9 gap-1.5 px-4",
      },
      // The header's two square controls. This is a shape, not a size: the
      // 44 px height comes from `md`, the square box and zero inline padding
      // make it icon-only.
      square: {
        true: "size-11 px-0",
      },
    },
    compoundVariants: [
      // PRIMARY — ink pill, white label, orange hover with ink label (§2.2:
      // never white on orange). The ring is drawn outside the pill.
      {
        variant: "primary",
        tone: "default",
        class:
          "bg-primary text-primary-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-primary",
      },
      // Paper pill on the ink and navy bands.
      {
        variant: "primary",
        tone: "inverse",
        class:
          "bg-card text-card-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-card",
      },
      // Orange band (§2.2: never white on orange, never an orange field on an
      // orange field): ink at rest, white surface with ink label on hover.
      {
        variant: "primary",
        tone: "on-accent",
        class:
          "bg-primary text-primary-foreground hover:bg-card hover:text-card-foreground focus-visible:outline-primary",
      },
      // The Accueil hero's primary pill: lifted off the navy stage by one wide
      // soft shadow, semibold label, navy text, and the former `lg` geometry.
      // The hero look and size now live in this tone so no `hero` variant, no
      // `lg` size and no call-site restyle is needed (#135).
      {
        variant: "primary",
        tone: "hero",
        class:
          "min-h-12 gap-2 bg-card px-7 font-semibold text-navy shadow-[0_20px_50px_rgb(0_0_0/0.35)] hover:bg-accent hover:text-navy focus-visible:outline-card",
      },

      // SECONDARY — the 1 px outline pill (§2.4).
      {
        variant: "secondary",
        tone: "default",
        class:
          "border-border text-foreground hover:border-foreground focus-visible:outline-primary",
      },
      // The same outline pill on ink and navy bands, where a paper rim is
      // invisible: a surface rim that firms up on hover.
      {
        variant: "secondary",
        tone: "inverse",
        class:
          "border-surface/50 text-surface hover:border-surface focus-visible:outline-surface",
      },
      {
        variant: "secondary",
        tone: "on-accent",
        class:
          "border-primary text-primary-foreground hover:border-card hover:text-card-foreground focus-visible:outline-primary",
      },

      // GHOST — transparent control, no rim on paper; the two glass tones are
      // the pre-#136 header controls drawn on its capsule
      // (docs/build/glass-header.md), a hairline rim and, over the hero, a
      // translucent fill that thickens on hover. `glass` reads in ink on the
      // paper routes; `glass-inverse` reads in surface over the navy hero.
      {
        variant: "ghost",
        tone: "default",
        class: "hover:bg-muted hover:text-foreground active:opacity-70",
      },
      {
        variant: "ghost",
        tone: "inverse",
        class:
          "text-surface hover:bg-surface/10 hover:text-surface active:opacity-70",
      },
      {
        variant: "ghost",
        tone: "on-accent",
        class:
          "text-primary-foreground hover:bg-primary/10 hover:text-primary-foreground active:opacity-70",
      },
      {
        variant: "ghost",
        tone: "glass",
        class:
          "border-ink/10 text-ink hover:border-ink/25 hover:bg-ink/5 focus-visible:outline-ink active:opacity-80 motion-safe:active:scale-[0.97]",
      },
      {
        variant: "ghost",
        tone: "glass-inverse",
        class:
          "border-surface/15 bg-surface/10 text-surface hover:border-surface/35 hover:bg-surface/20 focus-visible:outline-surface active:opacity-80 motion-safe:active:scale-[0.97]",
      },

      // LINK — underlined text link with an arrow (§2.4), and its ink-band
      // counterpart where a paper label and rule read.
      {
        variant: "link",
        tone: "default",
        class: "text-foreground decoration-border hover:decoration-foreground",
      },
      {
        variant: "link",
        tone: "inverse",
        class: "text-surface decoration-surface/40 hover:decoration-surface",
      },
      {
        variant: "link",
        tone: "on-accent",
        class:
          "text-primary-foreground decoration-primary-foreground/40 hover:decoration-primary-foreground",
      },
    ],
    defaultVariants: {
      variant: "primary",
      tone: "default",
      size: "md",
    },
  }
)

function Button({
  className,
  variant = "primary",
  tone = "default",
  size = "md",
  square = false,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      data-variant={variant}
      data-tone={tone}
      data-size={size}
      className={cn(buttonVariants({ variant, tone, size, square, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
