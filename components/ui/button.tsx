import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

/**
 * The one button of the site — Tesla-like geometry (ADR-0009 §4).
 *
 * Four variants (`primary`, `secondary`, `ghost`, `link`), two sizes
 * (`md` 44 px, `sm` 36 px) and the colour-context `tone` prop. The API is the
 * one the trame closed in ADR-0007; only its geometry and palette move:
 *
 * - 4 px corners, never a pill (`rounded-[var(--radius-control)]`);
 * - the primary is Tesla's electric blue with a white label and the darker
 *   blue hover; secondary is a flat white field with a hairline rim that
 *   inverts to ink on hover, and flips to a white field on dark imagery;
 * - no hero drop shadow: the button separates itself by colour and contrast,
 *   not elevation;
 * - the 44 px pointer target, 2 px focus ring with 2 px offset, 0.97 press
 *   scale under `motion-safe`, and the 150 ms named colour transition stay.
 *
 * `data-variant`, `data-tone`, `data-size` and `data-square` expose the chosen
 * API values to the HTTP suite without reading class lists.
 */
const buttonVariants = cva(
  "group/button relative inline-flex max-w-full shrink-0 items-center justify-center gap-2 rounded-[var(--radius-control)] border border-transparent bg-clip-padding text-sm font-medium transition-[color,background-color,border-color,box-shadow,opacity,scale] duration-150 ease-out select-none [-webkit-tap-highlight-color:transparent] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        primary: "motion-safe:active:scale-[0.97]",
        secondary: "motion-safe:active:scale-[0.97]",
        ghost: "motion-safe:active:scale-[0.97]",
        link: "underline decoration-1 underline-offset-4 hover:decoration-2 active:opacity-70",
      },
      tone: {
        default: "",
        inverse: "",
        "on-accent": "",
        hero: "",
      },
      size: {
        md: "min-h-11 gap-2 px-6",
        sm: "min-h-9 gap-1.5 px-4",
      },
      square: {
        true: "size-11 px-0",
      },
    },
    compoundVariants: [
      // PRIMARY — electric blue, white label, darker blue hover, deep press.
      {
        variant: "primary",
        tone: "default",
        class:
          "bg-electric text-surface hover:bg-electric-hover active:bg-electric-deep focus-visible:outline-electric",
      },
      {
        variant: "primary",
        tone: "inverse",
        class:
          "bg-electric text-surface hover:bg-electric-hover active:bg-electric-deep focus-visible:outline-surface",
      },
      {
        variant: "primary",
        tone: "on-accent",
        class:
          "bg-electric text-surface hover:bg-electric-hover active:bg-electric-deep focus-visible:outline-surface",
      },
      {
        variant: "primary",
        tone: "hero",
        class:
          "min-h-12 gap-2 bg-electric px-8 text-surface hover:bg-electric-hover active:bg-electric-deep focus-visible:outline-surface",
      },

      // SECONDARY — flat white field, crisp architectural rim. On light bands
      // it inverts cleanly to ink on hover; on dark bands it is the crisp white
      // button Tesla pairs with the electric-blue primary.
      {
        variant: "secondary",
        tone: "default",
        class:
          "border-ink/25 bg-surface text-ink hover:border-ink hover:bg-ink hover:text-surface active:bg-ink/90 active:text-surface focus-visible:outline-electric",
      },
      {
        variant: "secondary",
        tone: "inverse",
        class:
          "bg-surface text-ink hover:bg-surface/90 active:bg-surface/80 focus-visible:outline-surface",
      },
      {
        variant: "secondary",
        tone: "on-accent",
        class:
          "bg-surface text-ink hover:bg-surface/90 active:bg-surface/80 focus-visible:outline-surface",
      },

      // GHOST — transparent utility control (header icon, drawer trigger).
      {
        variant: "ghost",
        tone: "default",
        class: "hover:bg-ink/5 hover:text-ink active:opacity-80",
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
          "text-surface hover:bg-surface/10 hover:text-surface active:opacity-70",
      },

      // LINK — underlined text link with the trailing vector arrow.
      {
        variant: "link",
        tone: "default",
        class:
          "text-ink decoration-line-strong hover:decoration-ink focus-visible:outline-electric",
      },
      {
        variant: "link",
        tone: "inverse",
        class: "text-surface decoration-surface/40 hover:decoration-surface",
      },
      {
        variant: "link",
        tone: "on-accent",
        class: "text-surface decoration-surface/40 hover:decoration-surface",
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
      data-square={square ? "true" : undefined}
      className={cn(buttonVariants({ variant, tone, size, square, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
