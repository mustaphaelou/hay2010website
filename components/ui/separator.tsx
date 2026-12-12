"use client"

import { Separator as SeparatorPrimitive } from "@base-ui/react/separator"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

/**
 * A rule on the site. `default` is the hairline `--color-line`; `ink` is the
 * solid tick the Accueil intro draws, and exists so a page picks a named tone
 * instead of repainting the primitive with `className`.
 */
const separatorVariants = cva("", {
  variants: {
    variant: {
      default: "bg-border",
      ink: "bg-ink",
    },
  },
  defaultVariants: {
    variant: "default",
  },
})

function Separator({
  className,
  variant = "default",
  orientation = "horizontal",
  ...props
}: SeparatorPrimitive.Props & VariantProps<typeof separatorVariants>) {
  return (
    <SeparatorPrimitive
      data-slot="separator"
      data-variant={variant}
      orientation={orientation}
      className={cn(
        "shrink-0 data-horizontal:h-px data-horizontal:w-full data-vertical:w-px data-vertical:self-stretch",
        separatorVariants({ variant }),
        className
      )}
      {...props}
    />
  )
}

export { Separator, separatorVariants }
