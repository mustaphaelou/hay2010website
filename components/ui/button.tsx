import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

/**
 * The one button of the site (brand direction §2.4): ink pill, outline pill and
 * underlined text link, plus the inverse and elevated hero pills, the outline
 * pill in both tones, the accent-surface pill used on the orange bands, and the
 * two glass controls the header draws on its capsule. The set is shadcn's
 * `Button` primitive retuned to the brand rather than a parallel component, so
 * every CTA on the site shares one focus ring, one press response and one set
 * of heights.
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
 * - 44 px minimum height, the pointer target the drawer already assumed, and a
 *   label that may wrap instead of a `nowrap` that can push the page sideways
 *   when the CMS supplies a long one.
 *
 * `data-variant` is rendered so a served page can be tested and audited for the
 * variant it chose without reading the class list.
 */
const buttonVariants = cva(
  "group/button relative inline-flex max-w-full shrink-0 items-center justify-center gap-2 rounded-full border border-transparent bg-clip-padding text-sm font-medium transition-[color,background-color,border-color,box-shadow,opacity,scale] duration-150 ease-out select-none [-webkit-tap-highlight-color:transparent] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // Ink pill, white label, orange hover with ink label (§2.2: never white
        // on orange). The ring is drawn outside the pill, on the paper page.
        default:
          "bg-primary text-primary-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-primary motion-safe:active:scale-[0.97]",
        // Paper pill on the ink hero: ink label, orange hover with ink label.
        inverse:
          "bg-card text-card-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-card motion-safe:active:scale-[0.97]",
        // The Accueil hero's primary pill: the inverse pill lifted off the navy
        // stage by one wide soft shadow, with a semibold label. The label stays
        // navy — the hero's structural colour, not the page ink — and the hover
        // is orange with a navy label (§2.2: never white on orange).
        hero: "bg-card font-semibold text-navy shadow-[0_20px_50px_rgb(0_0_0/0.35)] hover:bg-accent hover:text-navy focus-visible:outline-card motion-safe:active:scale-[0.97]",
        // The pill for an orange band (§2.2: never white on orange, never an
        // orange field on an orange field): ink at rest, white surface with ink
        // label on a fine pointer, and an ink ring that reads on orange.
        "on-accent":
          "bg-primary text-primary-foreground hover:bg-card hover:text-card-foreground focus-visible:outline-primary motion-safe:active:scale-[0.97]",
        // Secondary 1 px outline pill (§2.4).
        outline:
          "border-border text-foreground hover:border-foreground focus-visible:outline-primary motion-safe:active:scale-[0.97]",
        // The same outline pill on the ink and navy bands, where a paper rim is
        // invisible: a surface rim that firms up on hover.
        "outline-inverse":
          "border-surface/50 text-surface hover:border-surface focus-visible:outline-surface motion-safe:active:scale-[0.97]",
        // The header's two controls, drawn on the glass capsule
        // (docs/build/glass-header.md): a hairline rim and, over the hero, a
        // translucent fill that thickens on hover. `glass` reads in ink on the
        // paper routes; `glass-inverse` reads in surface over the navy hero.
        glass:
          "border-ink/10 text-ink hover:border-ink/25 hover:bg-ink/5 focus-visible:outline-ink active:opacity-80 motion-safe:active:scale-[0.97]",
        "glass-inverse":
          "border-surface/15 bg-surface/10 text-surface hover:border-surface/35 hover:bg-surface/20 focus-visible:outline-surface active:opacity-80 motion-safe:active:scale-[0.97]",
        ghost: "hover:bg-muted hover:text-foreground active:opacity-70",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:outline-destructive motion-safe:active:scale-[0.97]",
        // Underlined text link with an arrow (§2.4).
        link: "text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground active:opacity-70",
        // The same link on the ink bands, where a paper label and rule read.
        "link-inverse":
          "text-surface underline decoration-surface/40 underline-offset-4 hover:decoration-surface active:opacity-70",
      },
      size: {
        default: "min-h-11 gap-2 px-6",
        sm: "min-h-9 gap-1.5 px-4",
        lg: "min-h-12 gap-2 px-7",
        icon: "size-11",
        "icon-sm": "size-9",
        "icon-lg": "size-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      data-variant={variant}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
